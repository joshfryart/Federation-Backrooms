// Per-deck baked indirect light ("GI grid") and contact occlusion, sampled by every lit material through one shared shader hook.
//
// Why a bake: the deck is lit by 3 pooled panel PointLights (the nearest panels) + a hemisphere fill; the light count can never change (a changed
// count recompiles every lit material), so rooms away from the player were lit by the flat hemisphere alone and nothing touching the floor had a
// contact cue once the torch (the only shadow caster) was off (Systems Nominal). The bake runs on the CPU while the lift rides to the next deck
// (js/main.js preDeckStep, a few ms per frame) and produces two small textures over the deck's XZ plane:
//   giOcc  (6 texels per 2.5 m tile, RGBA8): R floor-contact occlusion (walls + props: dark under and around furniture, at wall bases),
//          G wall/ceiling corner occlusion, B ceiling height / 8 m, A room exposure gain / 4 (ROOM_GI below: evens out how bright rooms read).
//   giIrr  (2 texels per tile, RGBA8, sqrt-encoded): RGB one diffuse bounce of ALL the deck's panel lights (tile line of sight, room colour,
//          spread through open space only), A local light level (0 = no panel near; it scales the hemisphere fill, so unlit stretches read darker).
// The shader part (GI_FRAG) runs after <lights_fragment_maps>: irradiance = (irradiance * occ * fill(level) + bounce * occ) * gain, direct light
// *= floor contact * gain, and the IBL (assets/env/lobby.exr) is occluded the same way, tinted toward the room's light colour, and gets the
// room's own bounce added as a local reflection probe (rough metal decks mirror the room, not the lobby). gain eases back to 1 as the power
// fails, so a blackout stays as dark as before; then a faint emergency-red bounce stands in (giFrame).
//
// No program is added: installGI() replaces Material.prototype.onBeforeCompile (a no-op by default) before anything compiles, so every built-in
// lit material (standard / physical / lambert / phong / toon) gets the same patched source and the same cache key as before; materials with their
// own onBeforeCompile are untouched unless they call giPatch(shader) themselves (exported for that). The uniforms are shared objects, so a new
// deck only swaps two textures. GI.on (set by the main scene's onBeforeRender, cleared after it) keeps it off in every other scene (viewmodel,
// portraits, talk close-up props...).
import * as THREE from 'three';
import { LOOK } from './look.js';   // the art style uniform (1 = cel + TV set, 0 = classic): CEL_FRAG below bands the lighting with it

export const GI_OCC_RES = 6, GI_IRR_RES = 2;   // texels per tile
const CEIL_MAX = 8, IRR_SCALE = 4, GAIN_MAX = 4, RAD_K = 1.0;   // giOcc.b = ceiling / CEIL_MAX, giOcc.a = room gain / GAIN_MAX; giIrr.rgb = sqrt(bounce / IRR_SCALE)
// Per room type (js/data.js ROOMS keys; '' = corridors and anything outside a room): gain = exposure gain baked into giOcc.a (all the room's
// reflected light, diffuse and specular, is multiplied by it; emissive is not), alb = how much of the panels' light the room's surfaces bounce
// (default 0.32, the old flat value; a type may set its own). Tuned with tools/shot-rooms.mjs (3 hulls, every room type, normal power) toward
// one band of mean frame luminance (TODO.md): the white clinical rooms (sickbay, laundry, washroom) get less, the dark-metal and small rooms more,
// corridors sit in the middle. Mood stays in the panel colour (js/world.js ROOM_LIGHT) and the grade (js/fx.js GRADES): engineering reads
// darker and warmer than sickbay. Each room's gain is then normalised by GI_NORM (its own panel light, measured in the bake).
export const ROOM_GI = {
  '': { gain: 0.59, alb: 0.32 },   // corridors
  airlock: { gain: 1.54 },
  arboretum: { gain: 2.49 },
  armory: { gain: 3.03 },
  atrium: { gain: 3.50 },
  bridge: { gain: 0.77 },
  brig: { gain: 1.60 },
  cargo: { gain: 1.30 },
  datacore: { gain: 1.75 },
  engineering: { gain: 1.45 },
  gym: { gain: 2.62 },
  holodeck: { gain: 0.96 },
  lab: { gain: 0.76 },
  laundry: { gain: 0.31 },
  lounge: { gain: 1.23 },
  mess: { gain: 1.00 },
  morgue: { gain: 0.50 },
  plant: { gain: 2.76 },
  quarters: { gain: 2.68 },
  readyroom: { gain: 1.30 },
  shuttlebay: { gain: 2.23 },
  sickbay: { gain: 0.75 },
  stores: { gain: 1.25 },
  transporter: { gain: 1.60 },
  washroom: { gain: 0.32 },
  workshop: { gain: 0.66 },
};
const roomGI = (t) => ({ ...ROOM_GI[''], ...ROOM_GI[t || ''] });
// per-room normalisation: gain *= clamp((ref / the room's mean direct panel light) ^ k, lo, hi)
export const GI_NORM = { ref: 6, k: 1.83, lo: 0.15, hi: 2 };
const blank = (() => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 64, 64]), 1, 1); t.needsUpdate = true; return t; })();
// x on/off (main scene only), y hemisphere fill where no panel is near (0..1), z bounce gain, w IBL room tint amount
export const GI = {
  u: {
    giIrr: { value: blank }, giOcc: { value: blank }, giBox: { value: new THREE.Vector4(1, 1, 0, 0) },
    giAmt: { value: new THREE.Vector4(0, 0.45, 1.3, 0.5) }, giTint: { value: new THREE.Color(1, 1, 1) },
  },
  enabled: true, world: null,
};

export const GI_PARS = /* glsl */`
uniform sampler2D giIrr; uniform sampler2D giOcc; uniform vec4 giBox; uniform vec4 giAmt; uniform vec3 giTint;
`;
export const GI_FRAG = /* glsl */`
#if defined( RE_IndirectDiffuse )
if ( giAmt.x > 0.5 ) {
  vec3 giW = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
  vec2 giUV = giW.xz * giBox.xy;
  vec4 giO = texture2D( giOcc, giUV ), giL = texture2D( giIrr, giUV );
  vec3 giN = inverseTransformDirection( geometryNormal, viewMatrix );
  float giCeil = giO.b * ${CEIL_MAX.toFixed(1)};
  float giFloor = mix( giO.r, 1.0, smoothstep( 0.02, 0.75, giW.y ) );
  float giAO = giFloor * mix( giO.g, 1.0, smoothstep( 0.0, 0.7, giCeil - giW.y ) );
  // the panels hang overhead, so what shades the floor from the bounce shades it from them too (the only contact shadow with the torch off)
  float giSh = mix( 1.0, giFloor, 0.9 );
  // room exposure gain (giOcc.a: all reflected light, diffuse and specular, direct and indirect; emissive is left alone), faded out with the power (giTint = light colour x power): emergency lamps and the torch in a blackout are not boosted
  float giG = mix( 1.0, giO.a * ${GAIN_MAX.toFixed(1)}, smoothstep( 0.15, 0.75, max( giTint.r, max( giTint.g, giTint.b ) ) ) );
  reflectedLight.directDiffuse *= giSh * giG; reflectedLight.directSpecular *= giSh * giG;
  vec3 giB = giL.rgb * giL.rgb * ${IRR_SCALE.toFixed(2)} * giTint * giAmt.z * ( 1.0 - 0.35 * max( giN.y, 0.0 ) );   // bounce reaches walls / undersides more than the lit floor
  float giLit = giL.a * giL.a;
  irradiance = ( irradiance * giAO * mix( giAmt.y, 1.0, giLit ) + giB * giAO ) * giG;
  iblIrradiance *= giAO * giG;
  #if defined( RE_IndirectSpecular )
    vec3 giC = giL.rgb / max( max( giL.r, max( giL.g, giL.b ) ), 1e-3 );
    // the room is what a rough metal floor / panel mirrors, not the lobby HDRI: add the baked room bounce as a local probe (the dark-metal decks of
    // engineering, cargo, plant and datacore were near black: their only light was the 0.3-strength lobby reflection). Ceilings get a third of
    // it (they face away from the lit floor), walls two thirds.
    radiance = ( radiance * mix( vec3( 1.0 ), giC, giAmt.w * smoothstep( 0.0, 0.25, giL.a ) ) * mix( 1.0, giAO, 0.8 ) + giB * giAO * ${RAD_K.toFixed(2)} * ( 0.65 + 0.35 * giN.y ) ) * giG;
  #endif
}
#endif
`;
// Cel shading in the material itself (the cel + TV set look, CFG.look), so it holds on every graphics level, not only where the post chain runs.
// After the lights (and the GI above) and the AO map, the diffuse light a surface gets is cut into soft bands: its irradiance (total diffuse over
// the albedo) is quantised in log2 steps, CEL_STEPS per stop, with a soft edge between bands, and CEL_KEEP of the smooth gradient stays so
// textures and faces keep their detail. Specular is left alone (the highlights stay crisp). uCel is the shared LOOK uniform: toggling the look
// in the pause menu costs no recompile. Every lit program gets it through giPatch (the shared prototype hook and the hand-written hooks alike).
export const CEL_STEPS = 1.0, CEL_KEEP = 0.05, CEL_SAT = 1.2;
// shadow bands lean toward this cool violet and lit bands toward this warm white (relative to the light's own colour)
export const CEL_SHADE = [0.84, 0.88, 1.24], CEL_LIT = [1.05, 1.0, 0.94];
// Drawn finish on rooms and objects (never on people: js/look.js drops their specular, and CEL_PEOPLE turns the dots off), all in world space so nothing swims over the picture:
//  dots   comic halftone where one light band meets the next, on a grid that doubles with distance (about the same size on screen everywhere)
//  metal  two slanted streaks of shine on upright metal, sliding as you walk past
export const CEL_ART = { value: new THREE.Vector4(1, 0, 1, 0.027) };
export const CEL_FRAG = /* glsl */`
if ( uCel > 0.001 ) {
  vec3 caW = ( ( vec4( geometryPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz, caN = inverseTransformDirection( nonPerturbedNormal, viewMatrix ), caA = abs( caN );
  float caD = max( vViewPosition.z, 0.3 ), caOn = step( 0.5, giAmt.x ) * uCel;
  vec3 celT = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  float celA = max( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ), 0.02 );
  float celE = dot( celT, vec3( 0.2126, 0.7152, 0.0722 ) ) / celA;
  if ( celE > 1e-4 ) {
    float celL = log2( celE ) * ${CEL_STEPS.toFixed(2)};
    float celQ = exp2( ( floor( celL ) + smoothstep( 0.46, 0.54, fract( celL ) ) ) / ${CEL_STEPS.toFixed(2)} );
    celQ = min( celQ, 1.3 );   // the brightest band is full paint colour: a lit wall never burns out to white or blooms, only lamps do
#ifndef CEL_PEOPLE
    { // halftone: dots of the darker band grow into the lighter one until they touch
      vec2 q = caA.y > 0.6 ? caW.xz : caA.x > caA.z ? caW.zy : caW.xy; float lv = log2( caD * uArt.w ), g = exp2( floor( lv ) );
      q = mat2( 0.7071, -0.7071, 0.7071, 0.7071 ) * q / g; float f2 = fract( celL ), r = 0.6 * smoothstep( 0.86, 0.54, f2 ) * step( 0.5, f2 ); float d = length( fract( q ) - 0.5 ), w = clamp( fwidth( q.x ) + fwidth( q.y ), 0.02, 0.5 );
      float dot1 = ( 1.0 - smoothstep( r - w, r + w * 0.3, d ) ) * step( 0.06, r ) * ( 1.0 - smoothstep( 0.3, 0.5, w ) ) * smoothstep( 0.006, 0.016, fwidth( celL ) / max( fwidth( q.x ) + fwidth( q.y ), 1e-4 ) * ( caA.y > 0.6 ? 0.45 : 1.0 ) );   // only across a real edge: where the light hardly changes the dots would spread into a big patch
      celQ = mix( celQ, celQ * 0.66, dot1 * uArt.x * caOn ); }
#endif
    float celS = mix( 1.0, celQ / celE, ${(1 - CEL_KEEP).toFixed(2)} * uCel );
    vec3 celT2 = mix( vec3( 1.0 ), mix( vec3( ${CEL_SHADE.join(', ')} ), vec3( ${CEL_LIT.map(v => v.toFixed(2)).join(', ')} ), smoothstep( -2.5, 1.0, log2( celE * celS ) ) ), uCel );
    reflectedLight.directDiffuse *= celS * celT2; reflectedLight.indirectDiffuse *= celS * celT2;
  }
  // what metal mirrors of the room gets the same hard steps (half a stop finer), and a highlight is a flat shape, not a glare
  float celR = dot( reflectedLight.indirectSpecular, vec3( 0.2126, 0.7152, 0.0722 ) );
  if ( celR > 1e-4 ) { float cl = log2( celR ) * 1.5; reflectedLight.indirectSpecular *= mix( 1.0, exp2( ( floor( cl ) + smoothstep( 0.44, 0.56, fract( cl ) ) ) / 1.5 ) / celR, 0.9 * uCel ); }
  float celH = dot( reflectedLight.directSpecular, vec3( 0.2126, 0.7152, 0.0722 ) );
  if ( celH > 1e-4 ) reflectedLight.directSpecular *= mix( 1.0, 0.34 * smoothstep( 0.22, 0.3, celH ) / celH, uCel );
  // night: with the power out the shadows are midnight blue, never plain black, so the drawing stays readable by its shapes
  reflectedLight.indirectDiffuse += ( 0.02 + diffuseColor.rgb ) * vec3( 0.020, 0.040, 0.115 ) * caOn * ( 1.0 - smoothstep( 0.1, 0.6, max( giTint.r, max( giTint.g, giTint.b ) ) ) );
#ifndef CEL_PEOPLE
  if ( caOn > 0.5 ) {
    if ( caN.y > 0.9 && caW.y < 0.12 ) reflectedLight.directSpecular *= 0.0;   // the deck mirrors the lamps themselves (js/lampart.js), not a round glare
#ifdef STANDARD
    reflectedLight.indirectSpecular *= mix( 0.15, 1.0, smoothstep( 0.1, 0.45, metalnessFactor ) );   // paint, tiles and plastic mirror next to nothing: their colours stay deep and their blacks black
    float me = max( smoothstep( 0.15, 0.3, metalnessFactor ), celShine ) * ( 1.0 - smoothstep( 0.3, 0.6, caA.y ) );
    if ( me > 0.0 ) {
      float al = ( caA.x > caA.z ? caW.z - cameraPosition.z * 0.55 : caW.x - cameraPosition.x * 0.55 ) + caW.y * 0.55, k = fract( al * 0.42 ), w = clamp( fwidth( al * 0.42 ), 0.002, 0.05 );
      float st = smoothstep( 0.1 - w, 0.1 + w, k ) * smoothstep( 0.26 + w, 0.26 - w, k ) + smoothstep( 0.31 - w, 0.31 + w, k ) * smoothstep( 0.35 + w, 0.35 - w, k );
      reflectedLight.indirectDiffuse += ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * st * me * 0.22 * uArt.z; reflectedLight.indirectSpecular *= 1.0 + 0.5 * st * me * uArt.z;
    }
#endif
  }
#endif
  // a little more colour in the light (the animated-series palette): saturation CEL_SAT around the light's own luminance
  vec3 celD = reflectedLight.directDiffuse, celI = reflectedLight.indirectDiffuse; float celK = 1.0 + ${(CEL_SAT - 1).toFixed(2)} * uCel;
  reflectedLight.directDiffuse = max( mix( vec3( dot( celD, vec3( 0.2126, 0.7152, 0.0722 ) ) ), celD, celK ), 0.0 );
  reflectedLight.indirectDiffuse = max( mix( vec3( dot( celI, vec3( 0.2126, 0.7152, 0.0722 ) ) ), celI, celK ), 0.0 );
}
`;
// The TV set wash where the post chain is off (Low graphics): the same magenta-from-the-top-left / teal-from-the-bottom-right tint and warm
// black lift that js/fx.js FinalPass puts on High, done per pixel in the main scene's lit materials instead. CEL_WASH.value: x = on (Low only,
// js/main.js setQuality), y / z = drawing buffer width / height (resize).
export const CEL_WASH = { value: new THREE.Vector3(0, 1920, 1080) };
export const WASH_FRAG = /* glsl */`
if ( uCel > 0.001 && uWash.x > 0.5 && giAmt.x > 0.5 ) {
  vec2 wUv = gl_FragCoord.xy / uWash.yz;
  float wm = smoothstep( 1.1, 0.0, length( wUv - vec2( 0.0, 1.0 ) ) ), wt = smoothstep( 1.1, 0.0, length( wUv - vec2( 1.0, 0.0 ) ) );
  outgoingLight *= mix( vec3( 1.0 ), vec3( 1.1, 0.93, 1.08 ), wm * 0.55 * uCel ) * mix( vec3( 1.0 ), vec3( 0.9, 1.05, 1.1 ), wt * 0.55 * uCel );
  outgoingLight += vec3( 0.014, 0.009, 0.016 ) * uCel;
}
// red alert (uArt.y): the paint box changes, two flat reds, a hot one where the lamps reach and a deep crimson everywhere else
if ( uArt.y > 0.01 && uCel > 0.001 && giAmt.x > 0.5 ) { float aL = dot( outgoingLight, vec3( 0.2126, 0.7152, 0.0722 ) ); outgoingLight = mix( outgoingLight, mix( outgoingLight, vec3( aL ), 0.35 ) * mix( vec3( 0.9, 0.17, 0.28 ), vec3( 1.25, 0.4, 0.3 ), smoothstep( 0.27, 0.31, aL ) ), uArt.y * uCel ); }
`;
// Ink signal for the outline pass (js/fx.js INK_GLSL): opaque lit materials leave log depth plus a facing term in the colour target's alpha, which
// nothing else reads (opaque materials do not blend). A flat or smoothly curved surface changes it linearly across the screen, so the pass's second
// difference is zero there and jumps at a silhouette, a crease or where two things touch: outlines from shape, not from texture, and no depth
// texture or extra pass for a phone to pay for. Main scene only (giAmt.x); unlit materials (screens, lamps) keep alpha 1 and get a line round them.
export const EDGE_FRAG = /* glsl */`
#ifdef OPAQUE
if ( uCel > 0.001 && giAmt.x > 0.5 ) { vec3 eGN = inverseTransformDirection( nonPerturbedNormal, viewMatrix ); gl_FragColor.a = 1.5 + 0.5 * log2( 1.0 + vViewPosition.z ) + 0.3 * dot( eGN, vec3( 0.55, 0.8, 0.3 ) ); }
#endif
`;
// the hook: patch a built-in lit material's shader (call it from your own onBeforeCompile; anything without <lights_fragment_maps> is left alone)
export function giPatch(shader) {
  if (!shader.fragmentShader.includes('#include <lights_fragment_maps>') || shader.fragmentShader.includes('uniform vec4 giAmt;')) return shader;
  Object.assign(shader.uniforms, GI.u); shader.uniforms.uCel = LOOK; shader.uniforms.uWash = CEL_WASH; shader.uniforms.uArt = CEL_ART;
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + GI_PARS + 'uniform float uCel; uniform vec3 uWash; uniform vec4 uArt; float celShine = 0.0;   // set by a material that wants the drawn shine (js/world.js envCompile)\n').replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + GI_FRAG)
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + CEL_FRAG).replace('#include <opaque_fragment>', WASH_FRAG + '#include <opaque_fragment>\n' + EDGE_FRAG);
  return shader;
}
let installed = false;
export function installGI() {
  if (installed) return; installed = true;
  // A light that adds exactly nothing here (switched off, or out of its range) is not worked out. The light count is fixed (seven point lights), but only one or
  // two reach any one spot, and three.js ran the full material for all seven at every pixel. Same picture: a skipped light's colour is exactly 0.
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight', 'if ( directLight.visible ) RE_Direct( directLight');
  // one shared function: Material.customProgramCacheKey() is onBeforeCompile.toString(), the same for every material that does not set its own
  THREE.Material.prototype.onBeforeCompile = function giOnBeforeCompile(shader) { giPatch(shader); };
}
// main scene only (the other scenes rendered with the same materials see giAmt.x = 0)
export function bindScene(scene) {
  scene.onBeforeRender = (r) => { GI.u.giAmt.value.x = GI.enabled && GI.world ? 1 : 0; keepAlpha(r, LOOK.value > 0 && GI.u.giAmt.value.x > 0); };
  scene.onAfterRender = (r) => { GI.u.giAmt.value.x = 0; keepAlpha(r, false); };
}
// While the main scene draws in the cel look, blended things (dust, smoke, glass, decals) leave the target's alpha alone: it holds the ink signal
// (EDGE_FRAG) of what is behind them, and a mote or a puddle must not get an outline. Done at the GL call so it covers every transparent material;
// the dummy setBlending makes three issue its next blend state again instead of trusting its cache.
let alphaKept = false; const KEEP_COL = new THREE.Color(0);
function keepAlpha(renderer, on) {
  if (on === alphaKept || !renderer?.state) return; const gl = renderer.getContext();
  if (!gl.__inkBlend) { const f = gl.blendFuncSeparate.bind(gl); gl.__inkBlend = true; gl.blendFuncSeparate = (s, d, sa, da) => alphaKept ? f(s, d, gl.ZERO, gl.ONE) : f(s, d, sa, da); }
  alphaKept = on; renderer.state.setBlending(THREE.CustomBlending, THREE.AddEquation, THREE.OneFactor, THREE.ZeroFactor, THREE.AddEquation, THREE.OneFactor, THREE.ZeroFactor, KEEP_COL, 0);
}
// per frame: ship light colour x power x alert (the same as the pooled panel lights). As the power fails (power under the 0.85 flicker floor) a
// faint emergency-red bounce takes over (the red lamps on the walls lighting the room a little): uniform only, same baked bounce field.
const EMERG_GI = new THREE.Color(1, 0.16, 0.08).multiplyScalar(0.025);
export function giFrame(col, power) { const off = Math.min(1, Math.max(0, 1 - power / 0.85)), t = GI.u.giTint.value.copy(col).multiplyScalar(power); t.r += EMERG_GI.r * off; t.g += EMERG_GI.g * off; t.b += EMERG_GI.b * off; }

// ---- bake ----
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
// three.js physically based point light falloff (js/rooms/_tall.js atten)
const atten = (d, decay, cutoff) => { const w = Math.max(0, 1 - (d / cutoff) ** 4); return w * w / Math.max(d ** decay, 0.01); };
// tile line of sight (walls block, props do not)
function losTiles(grid, W, H, ax, ay, bx, by) {
  let x = Math.floor(ax), y = Math.floor(ay); const tx = Math.floor(bx), ty = Math.floor(by), dx = bx - ax, dy = by - ay;
  const sx = Math.sign(dx), sy = Math.sign(dy), idx = Math.abs(1 / (dx || 1e-9)), idy = Math.abs(1 / (dy || 1e-9));
  let mx = (sx > 0 ? x + 1 - ax : ax - x) * idx, my = (sy > 0 ? y + 1 - ay : ay - y) * idy;
  for (let n = 0; n < 64; n++) {
    if (x === tx && y === ty) return true;
    if (mx < my) { mx += idx; x += sx; } else { my += idy; y += sy; }
    if (x < 0 || y < 0 || x >= W || y >= H || grid[y][x] === 1) return x === tx && y === ty && grid[y]?.[x] !== 1;
  }
  return false;
}
// a generator: yields between slices (main.js steps it a few ms per lift-ride frame); world.gi = { occ, irr, W, H } when done
export function* giBake(world, TS) {
  const W = world.W, H = world.H, grid = world.grid, R = GI_OCC_RES, OW = W * R, OH = H * R, ts = TS / R;
  // 1. occupancy: walls (whole tiles) and prop footprints (from the deck's meshes: anything standing on the floor with a small footprint)
  const wall = new Uint8Array(OW * OH), cover = new Float32Array(OW * OH);
  for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) { const c = grid[(y / R) | 0][(x / R) | 0]; if (c === 1) wall[x + y * OW] = 1; }
  world.group.updateMatrixWorld(true);
  const box = new THREE.Box3(), m = new THREE.Matrix4(), boxes = [];
  world.group.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.userData?.noAO) return; const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat || mat.transparent || mat.blending === THREE.AdditiveBlending || mat.isMeshBasicMaterial) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const gb = o.geometry.boundingBox; if (!gb || gb.isEmpty()) return;
    const n = o.isInstancedMesh ? o.count : 1;
    for (let i = 0; i < n; i++) {
      if (o.isInstancedMesh) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); } else m.copy(o.matrixWorld);
      box.copy(gb).applyMatrix4(m);
      const sx = box.max.x - box.min.x, sz = box.max.z - box.min.z, hgt = box.max.y - box.min.y;
      // standing on the floor (a cabinet, a pillar, a table leg) or overhanging it below 1.2 m (a table top, a bench seat, a bed): both shade the floor under them.
      // Floor plates, rugs and decals (flat at y 0) and anything big (room-wide merged meshes, floors, ceilings) are left out.
      if (box.min.y > 1.2 || box.max.y < 0.12 || sx * sz > 7 || sx > 4.2 || sz > 4.2 || (hgt < 0.03 && box.min.y < 0.1)) continue;
      const tx = Math.floor((box.min.x + box.max.x) / 2 / TS), ty = Math.floor((box.min.z + box.max.z) / 2 / TS); if (grid[ty]?.[tx] !== 0 && grid[ty]?.[tx] !== 2) continue;
      const s = world.under?.[tx + ty * W] && box.min.y > 1 ? 0.4 : box.min.y > 0.25 ? 0.95 - 0.3 * (box.min.y - 0.25) : Math.min(1, 0.75 + hgt * 0.5);
      boxes.push([box.min.x, box.min.z, box.max.x, box.max.z, s]);
    }
  });
  yield;
  for (const [x0, z0, x1, z1, s] of boxes) {
    const a = Math.max(0, Math.floor(x0 / ts)), b = Math.min(OW - 1, Math.floor(x1 / ts)), c = Math.max(0, Math.floor(z0 / ts)), d = Math.min(OH - 1, Math.floor(z1 / ts));
    for (let y = c; y <= d; y++) {
      const fz = Math.max(0, Math.min(z1, (y + 1) * ts) - Math.max(z0, y * ts)) / ts;
      for (let x = a; x <= b; x++) { const fx = Math.max(0, Math.min(x1, (x + 1) * ts) - Math.max(x0, x * ts)) / ts, v = s * Math.min(1, Math.sqrt(fx * fz) * 1.3), k = x + y * OW; if (cover[k] < v) cover[k] = v; }   // partial texels (legs, posts) by their coverage
    }
  }
  yield;
  // 2. occlusion from box-filtered neighbourhoods (summed-area tables): two radii for a soft falloff
  const sat = (src) => { const S = new Float32Array((OW + 1) * (OH + 1)); for (let y = 0; y < OH; y++) { let row = 0; for (let x = 0; x < OW; x++) { row += src[x + y * OW]; S[(x + 1) + (y + 1) * (OW + 1)] = S[(x + 1) + y * (OW + 1)] + row; } } return S; };
  const SW = sat(wall), SC = sat(cover);
  const boxAvg = (S, x, y, r) => { const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(OW, x + r + 1), y1 = Math.min(OH, y + r + 1); return (S[x1 + y1 * (OW + 1)] - S[x0 + y1 * (OW + 1)] - S[x1 + y0 * (OW + 1)] + S[x0 + y0 * (OW + 1)]) / ((x1 - x0) * (y1 - y0)); };
  const occ = new Uint8Array(OW * OH * 4);
  for (let y = 0; y < OH; y++) {
    for (let x = 0; x < OW; x++) {
      const k = x + y * OW, w1 = boxAvg(SW, x, y, 1), w2 = boxAvg(SW, x, y, 3), c1 = boxAvg(SC, x, y, 1), c2 = boxAvg(SC, x, y, 2);
      const wf = 0.6 * w1 + 0.4 * w2, cf = Math.max(cover[k], 0.55 * c1 + 0.45 * c2);
      const floorAO = Math.max(0.2, 1 - 0.62 * wf - 0.78 * cf), ceilAO = Math.max(0.45, 1 - 0.6 * wf);
      const tx = (x / R) | 0, ty = (y / R) | 0; let ch = world.ceilAt(tx, ty);
      if (grid[ty][tx] === 1) { ch = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (grid[ty + b]?.[tx + a] !== undefined && grid[ty + b][tx + a] !== 1) ch = Math.max(ch, world.ceilAt(tx + a, ty + b)); if (!ch) ch = 3.2; }
      occ[k * 4] = floorAO * 255; occ[k * 4 + 1] = ceilAO * 255; occ[k * 4 + 2] = Math.min(255, ch / CEIL_MAX * 255); occ[k * 4 + 3] = 255 / GAIN_MAX;
    }
    if ((y & 7) === 7) yield;
  }
  // 3. direct light of every panel at each irradiance texel (1 m up), tile line of sight, then one diffuse bounce spread through open space
  const IR = GI_IRR_RES, IW = W * IR, IH = H * IR, its = TS / IR, E = new Float32Array(IW * IH * 3), open = new Uint8Array(IW * IH);
  for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) open[x + y * IW] = grid[(y / IR) | 0][(x / IR) | 0] !== 1 ? 1 : 0;
  const buckets = new Map(), BK = 4;   // panels bucketed by 4x4 tiles
  for (const p of world.panels || []) { const k = Math.floor(p.x / TS / BK) + ',' + Math.floor(p.z / TS / BK); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(p); }
  const vis = new Map();
  for (let ty = 0; ty < H; ty++) {
    for (let tx = 0; tx < W; tx++) {
      if (grid[ty][tx] === 1) continue;
      const near = []; const bx = Math.floor(tx / BK), by = Math.floor(ty / BK);
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const l = buckets.get((bx + i) + ',' + (by + j)); if (l) near.push(...l); }
      vis.clear();
      for (let sy = 0; sy < IR; sy++) for (let sx = 0; sx < IR; sx++) {
        const ix = tx * IR + sx, iy = ty * IR + sy, px = (ix + 0.5) * its, pz = (iy + 0.5) * its, k = (ix + iy * IW) * 3;
        for (const p of near) {
          const dist = p.dist || 10, dx = p.x - px, dz = p.z - pz, dy = p.y - 1, d = Math.hypot(dx, dy, dz); if (d >= dist) continue;
          let v = vis.get(p); if (v === undefined) { v = losTiles(grid, W, H, px / TS, pz / TS, p.x / TS, p.z / TS) ? 1 : 0; vis.set(p, v); } if (!v) continue;
          const e = 7.5 * (p.mul || 1) * atten(d, 1.5, dist) * (0.5 + 0.5 * Math.max(0, dy / d)) * (p.flick ? 0.7 : 1), c = p.col || { r: 1, g: 1, b: 1 };
          E[k] += e * c.r; E[k + 1] += e * c.g; E[k + 2] += e * c.b;
        }
      }
    }
    if ((ty & 1) === 1) yield;
  }
  // room exposure gain (giOcc.a). Per room: its type's gain (ROOM_GI) x a partial normalisation of how much panel light the room gets (mean direct
  // light over its floor, E above: panel count, dead panels, tall ceilings, light colour) toward GI_NORM.ref, so one under-lit store room or a lounge
  // with a few dead tubes does not read black next to a bright lab. Corridors keep ROOM_GI[''] (they are the reference). Walls take their open
  // neighbours' gain (dilated a tile deep), then a half-tile box blur so a doorway is a soft ramp, not a step.
  const rmap = world.d?.room, rooms = world.d?.rooms || [], tileGain = new Float32Array(W * H).fill(roomGI('').gain), info = [];
  for (const r of rooms) {
    let sum = 0, n = 0;
    for (let y = r.y * IR; y < (r.y + r.h) * IR; y++) for (let x = r.x * IR; x < (r.x + r.w) * IR; x++) { const k = x + y * IW; if (!open[k]) continue; sum += lum(E[k * 3], E[k * 3 + 1], E[k * 3 + 2]); n++; }
    const est = n ? sum / n : 0, N = GI_NORM, g = Math.max(0.25, Math.min(GAIN_MAX - 0.05, roomGI(r.type).gain * Math.max(N.lo, Math.min(N.hi, Math.pow(N.ref / Math.max(est, 0.05), N.k)))));
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (rmap?.[y]?.[x] === r.type) tileGain[x + y * W] = g;
    info.push({ type: r.type, x: r.x, y: r.y, est: +est.toFixed(3), gain: +g.toFixed(3) });
  }
  const gainT = new Float32Array(OW * OH), has = new Uint8Array(OW * OH);
  for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) { const k = x + y * OW; if (wall[k]) continue; gainT[k] = tileGain[((x / R) | 0) + ((y / R) | 0) * W]; has[k] = 1; }
  for (let pass = 0; pass < R + 1; pass++) {
    const nh = has.slice(), ng = gainT.slice(); let any = false;
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
      const k = x + y * OW; if (has[k]) continue; let n = 0, sg = 0;
      if (x > 0 && has[k - 1]) { sg += gainT[k - 1]; n++; } if (x < OW - 1 && has[k + 1]) { sg += gainT[k + 1]; n++; } if (y > 0 && has[k - OW]) { sg += gainT[k - OW]; n++; } if (y < OH - 1 && has[k + OW]) { sg += gainT[k + OW]; n++; }
      if (n) { ng[k] = sg / n; nh[k] = 1; any = true; }
    }
    gainT.set(ng); has.set(nh); if (!any) break;
    yield;
  }
  for (let k = 0; k < OW * OH; k++) if (!has[k]) gainT[k] = 1;
  const SG = sat(gainT);
  for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) occ[(x + y * OW) * 4 + 3] = Math.min(255, Math.round(boxAvg(SG, x, y, R >> 1) / GAIN_MAX * 255));
  yield;
  // what the room's surfaces bounce (ROOM_GI alb), applied where the light lands, before it spreads
  for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) { const k = x + y * IW; if (!open[k]) continue; const a = roomGI(world.d?.room?.[(y / IR) | 0]?.[(x / IR) | 0]).alb; E[k * 3] *= a; E[k * 3 + 1] *= a; E[k * 3 + 2] *= a; }
  // diffuse through open texels only (a wall stops it), 6 passes of a 3x3 average
  let A = E, B = new Float32Array(E.length);
  for (let pass = 0; pass < 6; pass++) {
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
      const k = x + y * IW; if (!open[k]) { B[k * 3] = B[k * 3 + 1] = B[k * 3 + 2] = 0; continue; }
      let r = 0, g = 0, b = 0, n = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= IW || yy >= IH) continue; const q = xx + yy * IW; if (!open[q]) continue; const w = i || j ? 1 : 2; r += A[q * 3] * w; g += A[q * 3 + 1] * w; b += A[q * 3 + 2] * w; n += w; }
      B[k * 3] = r / n; B[k * 3 + 1] = g / n; B[k * 3 + 2] = b / n;
    }
    const t = A; A = B; B = t === E ? new Float32Array(E.length) : t;
    yield;
  }
  const irr = new Uint8Array(IW * IH * 4), lit = new Float32Array(IW * IH), ALB0 = ROOM_GI[''].alb;   // lit (the fill level) stays measured at the default albedo
  for (let k = 0; k < IW * IH; k++) {
    const r = A[k * 3], g = A[k * 3 + 1], b = A[k * 3 + 2];
    irr[k * 4] = Math.sqrt(Math.min(1, r / IRR_SCALE)) * 255; irr[k * 4 + 1] = Math.sqrt(Math.min(1, g / IRR_SCALE)) * 255; irr[k * 4 + 2] = Math.sqrt(Math.min(1, b / IRR_SCALE)) * 255;
    lit[k] = Math.min(1, lum(r, g, b) / ALB0 / 1.6); irr[k * 4 + 3] = Math.sqrt(lit[k]) * 255;
  }
  // walls take the values of the open space next to them (3 dilation passes), so a wall face samples its own room, not black
  for (let pass = 0; pass < 3; pass++) {
    const done = open.slice();
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
      const k = x + y * IW; if (open[k]) continue; let n = 0; const s = [0, 0, 0, 0];
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= IW || yy >= IH) continue; const q = xx + yy * IW; if (!open[q]) continue; for (let c = 0; c < 4; c++) s[c] += irr[q * 4 + c]; n++; }
      if (n) { for (let c = 0; c < 4; c++) irr[k * 4 + c] = s[c] / n; done[k] = 1; }
    }
    open.set(done);
  }
  const tex = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  world.gi = { occ: tex(occ, OW, OH), irr: tex(irr, IW, IH), W, H, props: boxes.length, rooms: info };
}
// finish (or run) the bake now and point the shared uniforms at this deck
export function giUse(world, TS, renderer = null) {
  if (!world.gi) { const it = world._giIt || giBake(world, TS); while (!it.next().done); }
  world._giIt = null; const g = world.gi;
  GI.u.giOcc.value = g.occ; GI.u.giIrr.value = g.irr; GI.u.giBox.value.set(1 / (g.W * TS), 1 / (g.H * TS), 0, 0); GI.world = world;
  if (renderer) { try { renderer.initTexture(g.occ); renderer.initTexture(g.irr); } catch { /* old three */ } }
}
// a few ms of the bake (lift ride); true while work is left
export function giStep(world, TS, ms) {
  if (world.gi) return false; const it = world._giIt || (world._giIt = giBake(world, TS)), end = performance.now() + ms;
  do { if (it.next().done) { world._giIt = null; return false; } } while (performance.now() < end);
  return true;
}
export function giDispose(world) { if (world?.gi) { world.gi.occ.dispose(); world.gi.irr.dispose(); if (GI.world === world) { GI.world = null; GI.u.giOcc.value = GI.u.giIrr.value = blank; } world.gi = null; } }
