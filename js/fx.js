import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { LOOK, CREW_TAG } from './look.js';   // the art style uniform shared with the crew programs (js/humans.js lookPatch)
import 'three/addons/postprocessing/ShaderPass.js';   // not used here: preloaded so js/talk.js's dynamic import of it (the talk depth-of-field pass) resolves from the module cache at boot, as before

// ---------------------------------------------------------------
// Post-processing (High quality). The chain is:
//   RenderPass (world, MSAA HalfFloat) -> [GTAO, opt-in] -> RenderPass (viewmodel) -> GameBloomPass -> [talk depth of field, js/talk.js] -> FinalPass (to the canvas)
// GameBloomPass is UnrealBloomPass with the highlight compression folded into its bright-pass and WITHOUT its last step (the additive copy of the
// bloom back over the scene buffer): it leaves the bloom in bloomTexture. FinalPass does in ONE full-screen pass what used to be three
// (CompressShader pass + FinalShader pass + OutputPass): highlight compression, bloom add, chromatic aberration, sharpening when the dynamic
// resolution scale is < 1, film grain, hurt / danger, the colour grade (per ship / per room table, GRADES below), S-curve, vignette, scanline,
// AgX tone mapping (the renderer's toneMapping, as OutputPass did), sRGB encode and a triangular dither. Net -3 full-screen passes a frame.
// ---------------------------------------------------------------
const COMP_GLSL = 'vec3 comp(vec3 x){ return mix(x, 1.6 + log2(max(x, vec3(1.6)) / 1.6) * 0.45, step(vec3(1.6), x)); }';   // soft highlight compression so a torch pressed against a wall can't send the bloom into orbit

// ---------------------------------------------------------------- colour grade table (pure data; node-testable)
// A grade = { lift: [r,g,b] shadow tint, gain: [r,g,b] highlight tint, sat, contrast (S-curve mix), expo (linear multiplier) }.
// BASE is the look the game always had (FinalShader split tone + S-curve). A ship layer (by hull class, js/ships.js CLASSES) and a room layer
// (by room type, js/gen.js) stack on top: tints and sat / expo multiply, contrast adds. Keep the deltas small: lights and materials carry the look,
// the grade only nudges it.
export const GRADE_BASE = Object.freeze({ lift: [0.9, 0.98, 1.1], gain: [1.07, 1.02, 0.9], sat: 1, contrast: 0.28, expo: 1 });
export const GRADES = {
  ship: {   // hull classes
    cairn: { gain: [1.02, 1.0, 0.97] },                                      // the old warm workhorses
    longhouse: { lift: [0.97, 1.0, 1.04], gain: [0.99, 1.0, 1.02], sat: 0.96 },   // long, cool, clinical
    cruller: { gain: [1.02, 1.01, 0.98], contrast: 0.03 },
    tandem: { lift: [1.02, 0.99, 0.98], sat: 0.95, contrast: 0.04 },          // grimy twin hulls
    plough: { lift: [0.98, 1.01, 1.02], sat: 1.03 },
    fredericton: { lift: [0.98, 1.0, 1.03], gain: [1.0, 1.01, 1.0], sat: 1.02 },   // the scout: cool and clean
  },
  room: {   // room types (the room the player stands in; corridors use the ship layer alone). One entry per type js/gen.js can put in d.rooms
    // (js/data.js ROOMS minus 'jefferies', which is carved into the tile map only): checkGrades() below, `node tools/shot-rooms.mjs --check`.
    // Exposure is the bake's job (js/gi.js ROOM_LIGHT_GAIN): expo stays 0.97..1.05 here. sat stays >= 0.9 so red-alert lamps, emergency
    // lamps and blood keep their red in every room (the colour-blind setting, body.cb, swaps UI colours only, not the 3D scene).
    bridge: { lift: [0.96, 0.99, 1.06], gain: [1.01, 1.0, 0.99], contrast: 0.04, sat: 1.04 },
    readyroom: { gain: [1.03, 1.0, 0.96] },
    engineering: { lift: [0.95, 0.99, 1.06], gain: [1.05, 1.0, 0.93], contrast: 0.06, sat: 1.04 },   // warm highlights over cool shadows: the darkest, warmest working room
    plant: { lift: [0.96, 1.0, 1.05], gain: [1.05, 1.0, 0.93], contrast: 0.06 },
    workshop: { gain: [1.03, 1.0, 0.95], contrast: 0.03 },
    sickbay: { lift: [0.98, 1.01, 1.03], gain: [0.98, 1.01, 1.03], sat: 0.93, expo: 1.02 },          // clean, cool, the brightest room
    morgue: { lift: [0.96, 1.0, 1.06], gain: [0.97, 1.0, 1.04], sat: 0.9, contrast: 0.02 },          // cold but not drained (was sat 0.75: alert lamps went brown)
    lab: { lift: [0.98, 1.0, 1.03], gain: [0.99, 1.01, 1.02], sat: 0.95 },
    arboretum: { lift: [0.98, 1.03, 0.98], gain: [1.02, 1.03, 0.95], sat: 1.08 },
    atrium: { lift: [0.98, 1.02, 0.99], gain: [1.03, 1.02, 0.95], sat: 1.05, contrast: -0.02 },     // the tall garden court: arboretum's green, a softer daylight
    holodeck: { sat: 1.06, contrast: -0.04, expo: 1.02 },
    mess: { gain: [1.04, 1.01, 0.95], sat: 1.04 },
    lounge: { gain: [1.05, 1.01, 0.93], sat: 1.03, contrast: -0.02 },
    quarters: { gain: [1.04, 1.01, 0.95], contrast: -0.03 },
    gym: { lift: [0.99, 1.0, 1.02], gain: [1.02, 1.01, 0.97], sat: 1.03, contrast: 0.03 },            // bright and punchy
    laundry: { lift: [0.99, 1.0, 1.02], gain: [1.02, 1.01, 0.98], sat: 0.96, contrast: -0.02 },       // steam-soft, a little flat
    washroom: { lift: [0.98, 1.0, 1.03], gain: [0.99, 1.01, 1.02], sat: 0.95, contrast: -0.01 },      // tiled, cool, clean
    transporter: { lift: [0.96, 0.99, 1.06], gain: [0.99, 1.0, 1.03], sat: 1.02, contrast: 0.03 },   // the pad's blue
    airlock: { lift: [0.97, 1.0, 1.04], gain: [1.02, 1.0, 0.97], sat: 0.95, contrast: 0.05 },         // bare steel, hazard paint holds its yellow
    brig: { lift: [0.96, 1.0, 1.05], sat: 0.92, contrast: 0.05 },
    armory: { lift: [0.97, 1.0, 1.04], sat: 0.92, contrast: 0.05 },
    cargo: { sat: 0.94, contrast: 0.04 },
    stores: { sat: 0.95, contrast: 0.03 },
    shuttlebay: { lift: [0.97, 1.0, 1.04], sat: 0.96 },
    datacore: { lift: [0.95, 1.0, 1.08], gain: [0.98, 1.0, 1.03], contrast: 0.05 },
  },
};
const v3mul = (a, b) => b ? [a[0] * b[0], a[1] * b[1], a[2] * b[2]] : a;
/** stack grade layers (partials) over BASE: tints / sat / expo multiply, contrast adds */
export function stackGrade(...layers) {
  const g = { lift: [...GRADE_BASE.lift], gain: [...GRADE_BASE.gain], sat: GRADE_BASE.sat, contrast: GRADE_BASE.contrast, expo: GRADE_BASE.expo };
  for (const L of layers) { if (!L) continue; g.lift = v3mul(g.lift, L.lift); g.gain = v3mul(g.gain, L.gain); g.sat *= L.sat ?? 1; g.contrast += L.contrast ?? 0; g.expo *= L.expo ?? 1; }
  return g;
}
/** the grade for a ship (object with .hull, or a hull key) and a room type (or null: corridor) */
export function gradeFor(ship, roomType = null) {
  const hull = typeof ship === 'string' ? ship : ship?.hull;
  return stackGrade(GRADES.ship[hull], roomType ? GRADES.room[roomType] : null);
}
/** node check (tools/shot-rooms.mjs --check): every room type the generator can place (js/data.js ROOMS keys minus 'jefferies', which never enters
 *  d.rooms) has a GRADES.room entry, no entry is dead, and every hull x room stack keeps expo in 0.97..1.05 and sat >= 0.85 */
export function checkGrades(ROOMS) {
  const types = Object.keys(ROOMS).filter(t => t !== 'jefferies'), room = Object.keys(GRADES.room);
  const missing = types.filter(t => !GRADES.room[t]), dead = room.filter(t => !ROOMS[t] || t === 'jefferies'), bad = [];
  for (const h of Object.keys(GRADES.ship)) for (const t of room) { const g = gradeFor(h, t); if (g.expo < 0.97 || g.expo > 1.05 || g.sat < 0.85) bad.push(`${h}/${t} expo ${g.expo.toFixed(3)} sat ${g.sat.toFixed(3)}`); }
  return { ok: !missing.length && !dead.length && !bad.length, missing, dead, bad };
}
/** blend grade a towards b by k (0..1) into out */
export function lerpGrade(a, b, k, out = {}) {
  const L = (x, y) => x + (y - x) * k; out.lift = [0, 1, 2].map(i => L(a.lift[i], b.lift[i])); out.gain = [0, 1, 2].map(i => L(a.gain[i], b.gain[i]));
  out.sat = L(a.sat, b.sat); out.contrast = L(a.contrast, b.contrast); out.expo = L(a.expo, b.expo); return out;
}
/** sharpen amount for a dynamic-resolution scale k (js/perfgov.js): 0 at native, up to 0.55 at half resolution */
export const sharpenFor = (k) => Math.max(0, Math.min(0.55, (1 - k) * 1.1));

// ---------------------------------------------------------------- bloom: compression in the bright-pass, no blend-back pass
const HIGHPASS_FRAG = `uniform sampler2D tDiffuse; uniform vec3 defaultColor; uniform float defaultOpacity, luminosityThreshold, smoothWidth; varying vec2 vUv;
  ${COMP_GLSL}
  void main(){ vec4 texel = texture2D(tDiffuse, vUv); texel.rgb = comp(clamp(texel.rgb, 0.0, 1000.0)); float v = luminance(texel.rgb);
    gl_FragColor = mix(vec4(defaultColor.rgb, defaultOpacity), texel, smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, v)); }`;
export class GameBloomPass extends UnrealBloomPass {
  constructor(...a) { super(...a); this.materialHighPassFilter.fragmentShader = HIGHPASS_FRAG; this.materialHighPassFilter.needsUpdate = true; }
  get bloomTexture() { return this.renderTargetsHorizontal[0].texture; }
  render(renderer, writeBuffer, readBuffer) {   // UnrealBloomPass.render minus the renderToScreen copy and the final additive blend (FinalPass adds bloomTexture)
    const q = this._fsQuad, oldAuto = renderer.autoClear; renderer.getClearColor(this._oldClearColor); this._oldClearAlpha = renderer.getClearAlpha();
    renderer.autoClear = false; renderer.setClearColor(this.clearColor, 0);
    this.highPassUniforms.tDiffuse.value = readBuffer.texture; this.highPassUniforms.luminosityThreshold.value = this.threshold;
    q.material = this.materialHighPassFilter; renderer.setRenderTarget(this.renderTargetBright); renderer.clear(); q.render(renderer);
    let input = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i]; q.material = m;
      m.uniforms.colorTexture.value = input.texture; m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX; renderer.setRenderTarget(this.renderTargetsHorizontal[i]); renderer.clear(); q.render(renderer);
      m.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture; m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY; renderer.setRenderTarget(this.renderTargetsVertical[i]); renderer.clear(); q.render(renderer);
      input = this.renderTargetsVertical[i];
    }
    const c = this.compositeMaterial; q.material = c; c.uniforms.bloomStrength.value = this.strength; c.uniforms.bloomRadius.value = this.radius; c.uniforms.bloomTintColors.value = this.bloomTintColors;
    renderer.setRenderTarget(this.renderTargetsHorizontal[0]); renderer.clear(); q.render(renderer);
    renderer.setClearColor(this._oldClearColor, this._oldClearAlpha); renderer.autoClear = oldAuto;
  }
}

// ---------------------------------------------------------------- ink outlines (cel look), shared by FinalPass (High) and LowInk (Low)
// Shape first: the alpha channel carries log depth + facing (js/gi.js EDGE_FRAG); where it jumps or turns is the line. A light colour
// edge is added for things that differ only in paint (stripes, uniforms). Nine taps spaced with the frame height so the line looks as
// thick on a phone as on a monitor. The line is a deep shade of what it is drawn on, not black.
// AgX greys bright colours out: after it, put the paint back (saturation, a little contrast round mid grey)
const POP_GLSL = 'vec3 celPop(vec3 c){ c = clamp(c, 0.0, 1.0); float l = dot(c, vec3(0.2126,0.7152,0.0722)); c = max(mix(vec3(l), c, 1.26), 0.0); c = pow(c, vec3(0.88)); return mix(c, c * c * (3.0 - 2.0 * c), 0.32) * 1.06; }';
// Weight of the lines on rooms and objects (1 = the thin line the crew keep). Outlines get the full weight, creases, seams and paint edges about a third of the
// extra; far things and small canvases get less. Crew pixels (alpha CREW_TAG lower, js/look.js) and everything within two taps of them stay at 1, and so
// does the inside of unlit things (alpha 1: screens, lamps). 9 reads a texel, + 16 only on the edge of a person; then up to 17 of the small mask (InkMask).
export const INK_WEIGHT = { value: 1.7 };
const INK_GLSL = `uniform float inkW;
  vec4 inkA(vec2 uv){ return texture2D(tDiffuse, uv); }
  vec3 inkC(vec4 s){ vec3 c = comp(clamp(s.rgb, 0.0, 1000.0)); float l = dot(c, vec3(0.299,0.587,0.114)); return vec3(log2(l + 0.06) * 0.45, (c.r - c.g) / (l + 0.06), (c.b - 0.5 * (c.r + c.g)) / (l + 0.06)); }
  // one texel with the crew tag taken out: 4x MSAA leaves a whole number of quarters of it, so the depth comes back exactly (it lies in 0.9 .. 4.9)
  vec4 inkT(vec2 p){ vec4 s = texture2D(tDiffuse, (p + 0.5) * texel); s.a += ${(CREW_TAG / 4).toFixed(1)} * clamp(ceil((0.9 - s.a) / ${(CREW_TAG / 4).toFixed(1)}), 0.0, 4.0); return s; }
  vec4 inkX(vec2 uv, vec2 o){   // the same filtered tap as inkA(uv + o * texel), o along one axis, made of untagged texels
    vec2 p = uv / texel - 0.5, ax = step(vec2(1e-4), abs(o)), q = mix(floor(p + 0.5), p + o, ax), i = floor(q + 1e-3); return mix(inkT(i), inkT(i + ax), clamp(dot(q - i, ax), 0.0, 1.0)); }
  // x: how much of this texel the line covers, y: x times how dark the line is
  vec2 ink(vec2 uv, vec4 m){
    float h = 0.0015 / texel.y, r = max(1.0, h), wt = (inkW - 1.0) * clamp(h, 0.6, 1.0) * step(1.02, m.a);
    vec2 t = texel * r, x1 = vec2(t.x, 0.0), y1 = vec2(0.0, t.y), x2 = vec2(t.x * 2.0, 0.0), y2 = vec2(0.0, t.y * 2.0);
    vec4 e = inkA(uv + x1), w = inkA(uv - x1), n = inkA(uv + y1), s = inkA(uv - y1); vec4 f = vec4(inkA(uv + x2).a, inkA(uv - x2).a, inkA(uv + y2).a, inkA(uv - y2).a);
    vec4 g = vec4(e.a, w.a, n.a, s.a), lo4 = min(f, g), hi4 = max(f, g); float lo = min(min(lo4.x, lo4.y), min(lo4.z, lo4.w)), hi = max(max(hi4.x, hi4.y), max(hi4.z, hi4.w));
    if (min(lo, m.a) < 0.9) {   // a person at or beside this pixel: the thin line
      wt = 0.0;
      if (max(hi, m.a) - min(lo, m.a) > 0.1) {   // on their edge: take the tag out texel by texel
        e = inkX(uv, vec2(r, 0.0)); w = inkX(uv, vec2(-r, 0.0)); n = inkX(uv, vec2(0.0, r)); s = inkX(uv, vec2(0.0, -r));
        f = vec4(inkX(uv, vec2(r * 2.0, 0.0)).a, inkX(uv, vec2(-r * 2.0, 0.0)).a, inkX(uv, vec2(0.0, r * 2.0)).a, inkX(uv, vec2(0.0, -r * 2.0)).a); g = vec4(e.a, w.a, n.a, s.a);
      }
      m.a += ${(CREW_TAG / 4).toFixed(1)} * clamp(ceil((0.9 - m.a) / ${(CREW_TAG / 4).toFixed(1)}), 0.0, 4.0);
    }
    float cover = 0.0, dark = 0.0;
    if (max(abs(f.x - f.y), abs(f.z - f.w)) > 0.04) {   // flat all round: nothing to work out
      // a line where the surface jumps or turns across the five taps, less the slope of the flatter side (a floor running away from the eye is not an edge)
      vec2 d2 = abs(f.xz - f.yw); vec4 sl = abs(f - g); vec2 st = smoothstep(vec2(0.04), vec2(0.2), d2 - 4.4 * min(sl.xz, sl.yw));
      // where in those taps the edge lies: how many of the five are on the far side of it. An edge texel holds a mix of both sides (4x MSAA), so this is finer than
      // a texel, and the line comes out as coverage of a band round the edge instead of whole texels in steps. Edges seen on both axes: distance to the slant
      vec2 J = f.xz - f.yw; J = mix(J, vec2(1e-3), step(abs(J), vec2(1e-3)));
      vec2 at = abs(clamp((f.xz - g.xz) / J, 0.0, 1.0) + clamp((f.xz - m.a) / J, 0.0, 1.0) + clamp((f.xz - g.yw) / J, 0.0, 1.0) - 1.5);   // 0 = through the middle of this pixel
      float hw = 1.7 + 0.3 * min(1.0, wt * 1.45) * smoothstep(3.2, 2.35, min(lo, m.a));   // half the band + half a texel: heavier on near outlines
      vec2 cv = clamp(hw - at, 0.0, 1.0); cover = st.x > st.y ? cv.x : cv.y; dark = max(st.x, st.y);
      if (min(st.x, st.y) > 0.3) cover = max(max(cv.x, cv.y), clamp(hw - at.x * at.y / max(length(at), 1e-3), 0.0, 1.0));
      // detail finer than the taps (the rims of a stack of plates, a seam a texel wide) can only come out as a scatter of dots: no line at all is cleaner
      vec2 hv = max(max(max(f.xz, f.yw), max(g.xz, g.yw)), vec2(m.a)) - min(min(min(f.xz, f.yw), min(g.xz, g.yw)), vec2(m.a)), tv = sl.xz + sl.yw + abs(m.a - g.xz) + abs(m.a - g.yw);
      vec2 bz = smoothstep(vec2(1.35), vec2(1.8), tv / max(hv, vec2(0.01))) * step(vec2(0.05), hv); dark *= 1.0 - max(bz.x, bz.y) * smoothstep(0.7, 0.5, max(hv.x, hv.y));
    }
    float paint = max(length(inkC(e) - inkC(w)), length(inkC(n) - inkC(s)));
    float far = smoothstep(3.9, 3.0, m.a);   // thins out down a long corridor instead of clotting
    dark *= 0.35 + 0.65 * far; paint = smoothstep(0.55, 1.0, paint) * 0.7;
    vec2 on = vec2(cover * smoothstep(0.08, 0.3, dark), smoothstep(0.08, 0.3, paint)); return vec2(max(on.x, on.y), max(on.x * dark, on.y * paint));
  }`;

// The lines are worked out once per texel of the scene target (InkMask), never per canvas pixel: under dynamic resolution (js/perfgov.js, every phone) the canvas is
// finer than the scene, and a pixel that fell between two texels read half a crew tag, which came out as speckle round people and dotted rails. R holds
// where a line is, G the same times how dark it is. The last pass draws the mask onto the canvas through a cubic filter and one threshold, which joins the
// steps into a smooth solid edge at the canvas's own resolution and drops lone dots.
const INKMASK_FRAG = `precision highp float; precision highp sampler2D;
  uniform sampler2D tDiffuse; uniform vec2 texel; varying vec2 vUv;
  ${COMP_GLSL}
  ${INK_GLSL}
  void main(){ gl_FragColor = vec4(ink(vUv, inkA(vUv)), 0.0, 1.0); }`;
// Second step, one stroke instead of dashes: find which way the line runs from the 3 x 3 texels round this one, then take the mean along it. A gap or a bead three
// texels long evens out into the line; nothing grows sideways. Where the texels show no direction (corners, grain) the mask stays as it is.
const INKPEN_FRAG = `precision highp float;
  uniform sampler2D tInk; uniform vec2 texel; varying vec2 vUv;
  vec2 k(vec2 o){ return texture2D(tInk, vUv + o * texel).rg; }
  void main(){
    if (k(vec2(-0.5)).r + k(vec2(0.5)).r + k(vec2(0.5, -0.5)).r + k(vec2(-0.5, 0.5)).r < 0.01) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }   // bare paper all round, most of the picture: four filtered taps see all nine texels
    vec2 m = k(vec2(0.0)); float a = k(vec2(-1.0, -1.0)).r, b = k(vec2(0.0, -1.0)).r, c = k(vec2(1.0, -1.0)).r, d = k(vec2(-1.0, 0.0)).r, f = k(vec2(1.0, 0.0)).r, g = k(vec2(-1.0, 1.0)).r, h = k(vec2(0.0, 1.0)).r, i = k(vec2(1.0, 1.0)).r;
    vec4 X = vec4(b - a + m.r - d, c - b + f - m.r, m.r - d + h - g, f - m.r + i - h), Y = vec4(d - a + m.r - b, m.r - b + f - c, g - d + h - m.r, h - m.r + i - f);   // slope in each of the four 2 x 2 cells
    float lone = smoothstep(1.3, 2.6, (a + b + c + d + f + g + h + i) / max(m.r, 0.05));   // a dot with next to nothing round it is no line: a seam too thin for the texels leaves a row of them
    float E = dot(X, X), G = dot(Y, Y), F = dot(X, Y), D = sqrt((E - G) * (E - G) + 4.0 * F * F), T = E + G;
    if (T > 0.02) {
      vec2 v = E > G ? vec2(-F * 2.0, E - G + D) : vec2(-(G - E + D), F * 2.0); v /= max(length(v), 1e-4);   // across the steepest way
      vec2 s = (k(v) + k(-v) + 2.0 * (k(2.5 * v) + k(-2.5 * v)) + m) / 7.0;
      m = mix(m, s, smoothstep(0.35, 0.7, D / T));
    }
    gl_FragColor = vec4(m * lone, 0.0, 1.0); }`;
const INKDRAW_GLSL = `uniform sampler2D tInk; uniform float inkSoft;
  vec3 inkOn(vec3 c, float k){ float l = dot(c, vec3(0.2126,0.7152,0.0722)); return mix(c, mix(vec3(l), c, 1.3) * 0.045 + vec3(0.006, 0.004, 0.012), k); }
  float inkDraw(vec2 uv){   // cubic B-spline in four filtered taps, then the threshold, about one canvas pixel soft
    vec2 p = uv / texel - 0.5, i = floor(p), f = p - i, f2 = f * f, f3 = f2 * f;
    vec2 w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, w3 = f3 / 6.0, a = w0 + w1, b = 1.0 - a;
    vec2 u0 = (i - 0.5 + w1 / a) * texel, u1 = (i + 1.5 + w3 / b) * texel;
    vec2 s = (texture2D(tInk, u0).rg * a.x + texture2D(tInk, vec2(u1.x, u0.y)).rg * b.x) * a.y + (texture2D(tInk, vec2(u0.x, u1.y)).rg * a.x + texture2D(tInk, u1).rg * b.x) * b.y;
    return smoothstep(0.4 - inkSoft, 0.4 + inkSoft, s.r) * min(1.0, 1.15 * s.g / max(s.r, 0.01)); }`;   // 1.15: pressed a little harder than the plain filter had it; at 1.35 the lines flickered more while the camera turned
export class InkMask {
  constructor() { ownRandom(() => {
    this.rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.uniforms = { tDiffuse: { value: null }, inkW: INK_WEIGHT, texel: { value: new THREE.Vector2(1, 1) } };
    this.material = new THREE.RawShaderMaterial({ name: 'InkMask', uniforms: this.uniforms, vertexShader: FINAL_VERT, fragmentShader: INKMASK_FRAG, depthTest: false, depthWrite: false });
    this.pen = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.penMaterial = new THREE.RawShaderMaterial({ name: 'InkPen', uniforms: { tInk: { value: this.rt.texture }, texel: this.uniforms.texel }, vertexShader: FINAL_VERT, fragmentShader: INKPEN_FRAG, depthTest: false, depthWrite: false });
    this._quad = new FullScreenQuad(this.material); this._penQuad = new FullScreenQuad(this.penMaterial); }); }
  // src: the scene target's texture, w x h texels
  render(renderer, src, w, h) {
    if (w !== this.rt.width || h !== this.rt.height) { this.rt.setSize(w, h); this.pen.setSize(w, h); }
    this.uniforms.tDiffuse.value = src; this.uniforms.texel.value.set(1 / w, 1 / h);
    renderer.setRenderTarget(this.rt); this._quad.render(renderer); renderer.setRenderTarget(this.pen); this._penQuad.render(renderer); return this.pen.texture;
  }
  dispose() { this.rt.dispose(); this.pen.dispose(); this.material.dispose(); this.penMaterial.dispose(); this._quad.dispose(); this._penQuad.dispose(); }
}
// half width of the threshold: the filtered mask climbs about 0.5 per scene texel, so this is about one canvas pixel (scene texels / canvas pixels = k)
const _inkV = new THREE.Vector2(), inkSoftFor = (k) => Math.min(0.24, Math.max(0.1, 0.2 * k));

// ---------------------------------------------------------------- the merged final pass
const FINAL_VERT = `precision highp float; uniform mat4 modelViewMatrix, projectionMatrix; attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FINAL_FRAG = `precision highp float; precision highp sampler2D;
  uniform sampler2D tDiffuse, tBloom; uniform float time, danger, hurt, calm, bloomOn, sharpen, dither, look; uniform vec2 res, texel;
  uniform vec3 gLift, gGain; uniform float gSat, gContrast, gExpo;
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  varying vec2 vUv;
  float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
  ${COMP_GLSL}
  vec3 src(vec2 uv){ return comp(clamp(texture2D(tDiffuse, uv).rgb, 0.0, 1000.0)); }
  ${POP_GLSL}
  ${INKDRAW_GLSL}
  void main(){
    vec2 d = vUv - 0.5; float r2 = dot(d,d);
    vec2 ca = d * (0.0006 + r2 * 0.007 + danger * 0.006 + hurt * 0.02) * (1.0 - calm * 0.8);
    float wob = sin(vUv.y * 40.0 + time * 1.7) * 0.0004 * (1.0 + danger * 2.0) * (1.0 - calm);
    vec2 uv = vUv + vec2(wob, 0.0);
    if (look > 0.5) uv = vUv;   // drawn, not filmed: no wobble, colour fringe, grain or scanlines in the cel look (hurt and danger still split the colours)
    vec4 m4 = texture2D(tDiffuse, uv); vec3 m = comp(clamp(m4.rgb, 0.0, 1000.0)), c = m; float film = 1.0 - look;
    if (look < 0.5 || danger + hurt > 0.01) c = vec3(src(uv + ca).r, m.g, src(uv - ca).b);
    if (sharpen > 0.001) {   // dynamic resolution below native: 4-tap unsharp mask, clamped to the local min / max (no halos round lamps)
      vec3 a = src(uv + vec2(texel.x, 0.0)), b = src(uv - vec2(texel.x, 0.0)), e = src(uv + vec2(0.0, texel.y)), f = src(uv - vec2(0.0, texel.y));
      vec3 mn = min(min(min(a, b), min(e, f)), m), mx = max(max(max(a, b), max(e, f)), m);
      c = clamp(c + (c - (a + b + e + f) * 0.25) * sharpen * 2.0, mn, mx);
    }
    c += texture2D(tBloom, vUv).rgb * bloomOn;
    float g = rnd(vUv * res + fract(time) * 100.0) - 0.5;
    c += g * 0.013 * (1.0 - calm) * film;
    float l = dot(c, vec3(0.299,0.587,0.114));
    c = mix(c, vec3(l), hurt * 0.5 + danger * 0.15);
    c = mix(vec3(dot(c, vec3(0.299,0.587,0.114))), c, gSat) * gExpo;
    float lg = dot(c, vec3(0.299,0.587,0.114));
    c = mix(c * gLift, c * gGain, smoothstep(0.08, 0.6, lg));
    vec3 cc = clamp(c, 0.0, 1.0); c = mix(c, cc * cc * (3.0 - 2.0 * cc) + (c - cc), gContrast); c = c * 0.97 + 0.006;   // S-curve on the LDR part only (values are still HDR here)
    c *= 1.0 - smoothstep(0.25, 0.95, r2 * 2.6) * (mix(0.55, 0.28, look) + danger * 0.3);
    c.r += danger * 0.08 * (1.0 - r2 * 2.0) + hurt * 0.25;
    c *= 1.0 - 0.012 * (1.0 - calm) * film * sin(vUv.y * res.y * 1.3);
    float inkK = 0.0;
    if (look > 0.001) {   // retro TV set: magenta wash from the top left, teal from the bottom right, a warm haze lifting the blacks
      float wm = smoothstep(1.1, 0.0, length(vUv - vec2(0.0, 1.0))), wt = smoothstep(1.1, 0.0, length(vUv - vec2(1.0, 0.0)));
      c *= mix(vec3(1.0), vec3(1.1, 0.93, 1.08), wm * 0.35 * look) * mix(vec3(1.0), vec3(0.9, 1.05, 1.1), wt * 0.35 * look);
      inkK = inkDraw(uv) * 0.97 * look;
    }
    // cel look: taking a hit is drawn, as in a comic panel: ink wedges driving in from the edge of the frame, redrawn eight times a second
    if (look > 0.5 && hurt > 0.03) { vec2 q = d * vec2(res.x / res.y, 1.0); float sa = atan(q.y, q.x) * 13.0, sk = floor(time * 8.0) * (1.0 - calm), si = floor(sa), sh = rnd(vec2(si, sk)), sr = length(q) * 1.25;
      float sl = 1.0 - min(hurt, 1.0) * (0.25 + 0.4 * sh), wd = clamp((sr - sl) * 1.6, 0.0, 0.48), e = min(13.0 * texel.y / max(sr, 0.05), 0.2);   // no derivatives in this pass (GLSL ES 1)
     
      float wdg = (1.0 - smoothstep(-e, e, abs(sa - si - 0.5) - wd)) * step(sl, sr); inkK = max(inkK, wdg * 0.96); }
    gl_FragColor = vec4(max(c, 0.0), 1.0);
    #ifdef LINEAR_TONE_MAPPING
      gl_FragColor.rgb = LinearToneMapping(gl_FragColor.rgb);
    #elif defined( REINHARD_TONE_MAPPING )
      gl_FragColor.rgb = ReinhardToneMapping(gl_FragColor.rgb);
    #elif defined( CINEON_TONE_MAPPING )
      gl_FragColor.rgb = CineonToneMapping(gl_FragColor.rgb);
    #elif defined( ACES_FILMIC_TONE_MAPPING )
      gl_FragColor.rgb = ACESFilmicToneMapping(gl_FragColor.rgb);
    #elif defined( AGX_TONE_MAPPING )
      gl_FragColor.rgb = AgXToneMapping(gl_FragColor.rgb);
    #elif defined( NEUTRAL_TONE_MAPPING )
      gl_FragColor.rgb = NeutralToneMapping(gl_FragColor.rgb);
    #endif
    if (look > 0.001) { gl_FragColor.rgb = mix(gl_FragColor.rgb, inkOn(celPop(gl_FragColor.rgb), inkK), look); }   // paint colour + ink, in display space
    #ifdef SRGB_TRANSFER
      gl_FragColor = sRGBTransferOETF(gl_FragColor);
    #endif
    // triangular dither (+-1 LSB of an 8-bit target) against banding in the dark gradients (fog, vignette, smoke); static in Calm mode
    vec2 q = gl_FragCoord.xy + fract(time * 7.0) * 61.0 * (1.0 - calm);
    gl_FragColor.rgb += (rnd(q) + rnd(q + 17.31) - 1.0) * dither;
  }`;
const TM_DEFINE = { [THREE.LinearToneMapping]: 'LINEAR_TONE_MAPPING', [THREE.ReinhardToneMapping]: 'REINHARD_TONE_MAPPING', [THREE.CineonToneMapping]: 'CINEON_TONE_MAPPING', [THREE.ACESFilmicToneMapping]: 'ACES_FILMIC_TONE_MAPPING', [THREE.AgXToneMapping]: 'AGX_TONE_MAPPING', [THREE.NeutralToneMapping]: 'NEUTRAL_TONE_MAPPING' };
export class FinalPass extends Pass {
  constructor() {
    super();
    this.uniforms = { tDiffuse: { value: null }, tBloom: { value: null }, bloomOn: { value: 1 }, time: { value: 0 }, danger: { value: 0 }, hurt: { value: 0 }, calm: { value: 0 },
      res: { value: new THREE.Vector2(1, 1) }, texel: { value: new THREE.Vector2(1, 1) }, sharpen: { value: 0 }, dither: { value: 1 / 255 }, look: { value: 1 }, tInk: { value: null }, inkSoft: { value: 0.2 }, toneMappingExposure: { value: 1 },
      gLift: { value: new THREE.Vector3(...GRADE_BASE.lift) }, gGain: { value: new THREE.Vector3(...GRADE_BASE.gain) }, gSat: { value: 1 }, gContrast: { value: GRADE_BASE.contrast }, gExpo: { value: 1 } };
    this.material = new THREE.RawShaderMaterial({ name: 'FinalPass', uniforms: this.uniforms, vertexShader: FINAL_VERT, fragmentShader: FINAL_FRAG, depthTest: false, depthWrite: false });
    this._fsQuad = new FullScreenQuad(this.material); this._key = null; this.inkMask = new InkMask();
  }
  render(renderer, writeBuffer, readBuffer) {
    const U = this.uniforms, img = readBuffer.texture.image; U.tDiffuse.value = readBuffer.texture; U.toneMappingExposure.value = renderer.toneMappingExposure;
    const w = Math.max(1, img?.width || readBuffer.width || 1), h = Math.max(1, img?.height || readBuffer.height || 1); U.texel.value.set(1 / w, 1 / h);
    if (U.look.value > 0.001) { U.tInk.value = this.inkMask.render(renderer, readBuffer.texture, w, h); U.inkSoft.value = inkSoftFor(this.renderToScreen ? h / renderer.getDrawingBufferSize(_inkV).y : 1); }
    const key = renderer.outputColorSpace + '|' + renderer.toneMapping + '|' + !!this.renderToScreen;   // rebuild defines as OutputPass did (tone map + sRGB only when drawing to the canvas)
    if (key !== this._key) {
      this._key = key; const D = this.material.defines = {};
      if (this.renderToScreen) { if (THREE.ColorManagement.getTransfer(renderer.outputColorSpace) === THREE.SRGBTransfer) D.SRGB_TRANSFER = ''; const t = TM_DEFINE[renderer.toneMapping]; if (t) D[t] = ''; }
      this.material.needsUpdate = true;
    }
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); if (!this.renderToScreen && this.clear) renderer.clear();
    this._fsQuad.render(renderer);
  }
  dispose() { this.material.dispose(); this._fsQuad.dispose(); this.inkMask.dispose(); }
}

// ---------------------------------------------------------------- Low quality ink (cel + TV set look)
// Low draws straight to the canvas, so the post chain's ink (FinalPass above) never ran there and props and walls had no outline. With the cel
// look on, Low now draws the scene (and the held tool) into one plain colour target and this pass copies it to the canvas with the same
// colour-aware ink, tone mapping and sRGB. It is the ink mask (js/fx.js InkMask) and one copy of 5 taps: no bloom, AO, bands or grade (the materials already band
// the light and add the TV wash on Low, js/gi.js). The classic look skips it and draws straight to the canvas as before.
const LOWINK_FRAG = `precision highp float; precision highp sampler2D;
  uniform sampler2D tDiffuse; uniform vec2 texel;   // toneMappingExposure is declared by tonemapping_pars_fragment
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  varying vec2 vUv;
  ${COMP_GLSL}
  ${POP_GLSL}
  ${INKDRAW_GLSL}
  void main(){
    vec4 m4 = texture2D(tDiffuse, vUv); float inkK = inkDraw(vUv) * 0.97;
    gl_FragColor = vec4(comp(clamp(m4.rgb, 0.0, 1000.0)), 1.0);
    #ifdef LINEAR_TONE_MAPPING
      gl_FragColor.rgb = LinearToneMapping(gl_FragColor.rgb);
    #elif defined( REINHARD_TONE_MAPPING )
      gl_FragColor.rgb = ReinhardToneMapping(gl_FragColor.rgb);
    #elif defined( CINEON_TONE_MAPPING )
      gl_FragColor.rgb = CineonToneMapping(gl_FragColor.rgb);
    #elif defined( ACES_FILMIC_TONE_MAPPING )
      gl_FragColor.rgb = ACESFilmicToneMapping(gl_FragColor.rgb);
    #elif defined( AGX_TONE_MAPPING )
      gl_FragColor.rgb = AgXToneMapping(gl_FragColor.rgb);
    #elif defined( NEUTRAL_TONE_MAPPING )
      gl_FragColor.rgb = NeutralToneMapping(gl_FragColor.rgb);
    #endif
    gl_FragColor.rgb = inkOn(celPop(gl_FragColor.rgb), inkK);
    #ifdef SRGB_TRANSFER
      gl_FragColor = sRGBTransferOETF(gl_FragColor);
    #endif
  }`;
// three draws Math.random for each uuid: made on a private stream so a seeded run's page stream stays what it was without this pass
function ownRandom(fn) { const R = Math.random; let s = 0x10f1e; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = R; } }
export class LowInk {
  constructor(renderer) { ownRandom(() => this._init(renderer)); }
  _init(renderer) {
    this.renderer = renderer; const s = renderer.getDrawingBufferSize(new THREE.Vector2()), aa = !!renderer.getContext().getContextAttributes?.()?.antialias;
    this.rt = new THREE.WebGLRenderTarget(Math.max(1, s.x), Math.max(1, s.y), { type: THREE.HalfFloatType, samples: aa ? 4 : 0 });   // keeps the canvas's own anti-aliasing
    this.uniforms = { tDiffuse: { value: this.rt.texture }, tInk: { value: null }, inkSoft: { value: inkSoftFor(1) }, texel: { value: new THREE.Vector2(1 / Math.max(1, s.x), 1 / Math.max(1, s.y)) }, toneMappingExposure: { value: 1 } };
    this.material = new THREE.RawShaderMaterial({ name: 'LowInk', uniforms: this.uniforms, vertexShader: FINAL_VERT, fragmentShader: LOWINK_FRAG, depthTest: false, depthWrite: false });
    this._quad = new FullScreenQuad(this.material); this._key = null; this.inkMask = new InkMask();
  }
  setSize() { const s = this.renderer.getDrawingBufferSize(this._sz || (this._sz = new THREE.Vector2())), w = Math.max(1, s.x), h = Math.max(1, s.y); if (w !== this.rt.width || h !== this.rt.height) this.rt.setSize(w, h); this.uniforms.texel.value.set(1 / w, 1 / h); }
  // draw the scene (and an optional overlay scene drawn on top with fresh depth, the held tool) through the ink to the canvas
  render(scene, camera, overlay = null) {
    const R = this.renderer, U = this.uniforms; this.setSize(); U.toneMappingExposure.value = R.toneMappingExposure;
    const key = R.outputColorSpace + '|' + R.toneMapping;
    if (key !== this._key) { this._key = key; const D = this.material.defines = {}; if (THREE.ColorManagement.getTransfer(R.outputColorSpace) === THREE.SRGBTransfer) D.SRGB_TRANSFER = ''; const tm = TM_DEFINE[R.toneMapping]; if (tm) D[tm] = ''; this.material.needsUpdate = true; }
    const prev = R.getRenderTarget(), ac = R.autoClear;
    R.setRenderTarget(this.rt); R.render(scene, camera);
    if (overlay) { R.autoClear = false; R.clearDepth(); R.render(overlay.scene, overlay.camera); R.autoClear = ac; }
    U.tInk.value = this.inkMask.render(R, this.rt.texture, this.rt.width, this.rt.height);
    R.setRenderTarget(null); this._quad.render(R); R.setRenderTarget(prev);
  }
  dispose() { this.rt.dispose(); this.material.dispose(); this._quad.dispose(); this.inkMask.dispose(); }
}

// Optional ground-truth ambient occlusion (High quality only, opt-in in the pause menu, and only on rung 0 of the js/perfgov.js ladder).
// The stock GTAOPass re-renders the scene with a MeshNormalMaterial override to get depth + normals; two changes for this game:
//  * glow geometry must not occlude: additive light cones, the torch beam, decals, smoke / dust / sparks are all transparent with depthWrite off,
//    so with the override material they would write depth and cast AO halos.  Those (and anything flagged userData.noAO) are hidden for that pass.
//  * the shadow map was already drawn by the main RenderPass this frame, so the normal pass must not redraw it (autoUpdate off for that render).
// No light is added or removed (a changed light count recompiles every shader); the pass runs at AO_RES of the post chain's resolution.
export const AO_RES = 0.5;
export function aoExcluded(o) {
  if (o.userData?.noAO || o.isSprite || o.isPoints || o.isLine) return true;
  const m = o.material; if (!m) return false;
  for (const x of Array.isArray(m) ? m : [m]) if (x.blending === THREE.AdditiveBlending || (x.transparent && x.depthWrite === false)) return true;
  return false;
}
class GameGTAOPass extends GTAOPass {
  setSize(w, h) { super.setSize(Math.max(1, Math.round(w * AO_RES)), Math.max(1, Math.round(h * AO_RES))); }
  _overrideVisibility() {
    const cache = this._visibilityCache;
    const walk = (o) => { if (!o.visible) return; if (aoExcluded(o)) { o.visible = false; cache.push(o); return; } const c = o.children; for (let i = 0; i < c.length; i++) walk(c[i]); };
    walk(this.scene);
  }
  render(renderer, writeBuffer, readBuffer, dt, mask) {
    const sm = renderer.shadowMap, au = sm.autoUpdate; sm.autoUpdate = false;
    try { super.render(renderer, writeBuffer, readBuffer, dt, mask); } finally { sm.autoUpdate = au; }
  }
}
// Whole texels only: 70 % of a phone's screen is 877.8 x 343.35, the GPU makes that 877 x 343, and every shader told "one texel = 1 / 877.8" drifted most of a
// texel off by the far side of the picture. The ink pass reads single texels, so its lines broke up.
class WholeComposer extends EffectComposer {
  setSize(w, h) {
    this._width = w; this._height = h; const W = Math.max(1, Math.floor(w * this._pixelRatio)), H = Math.max(1, Math.floor(h * this._pixelRatio));
    this.renderTarget1.setSize(W, H); this.renderTarget2.setSize(W, H); for (const p of this.passes) p.setSize(W, H);
  }
}
export class Post {
  constructor(renderer, scene, camera, overlay = null) {
    this.renderer = renderer; this.enabled = true;
    const size = renderer.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new WholeComposer(renderer, rt);
    const wp = new RenderPass(scene, camera); this.composer.addPass(wp); this.scenePasses = [wp];   // the passes that draw a scene (world, viewmodel): Talk.warm can skip them
    // AO goes between the world and the viewmodel overlay: the held tool is neither darkened nor casts AO onto the world
    this.ao = new GameGTAOPass(scene, camera, Math.max(1, size.x * AO_RES), Math.max(1, size.y * AO_RES), undefined, { radius: 0.45, distanceExponent: 1.5, thickness: 1, scale: 1, samples: 8, distanceFallOff: 1 }, { radius: 6, samples: 8 });
    this.ao.blendIntensity = 0.85; this.ao.enabled = false; this.aoWanted = false; this.aoAllowed = true;
    this.composer.addPass(this.ao);
    if (overlay) { const vp = new RenderPass(overlay.scene, overlay.camera); vp.clear = false; vp.clearDepth = true; this.composer.addPass(vp); this.scenePasses.push(vp); }   // first-person viewmodel
    this.bloom = new GameBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.5, 1.9);
    this.composer.addPass(this.bloom);
    this.final = new FinalPass(); this.final.uniforms.tBloom.value = this.bloom.bloomTexture;   // js/talk.js inserts its depth-of-field pass just before this one
    this.composer.addPass(this.final);
    this.renderer.toneMapping = THREE.AgXToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.grade = stackGrade(); this._gradeFrom = stackGrade(); this._gradeTo = this.grade; this._gradeK = 1; this._gradeDur = 0.8; this._gradeKey = ''; this._gradeT = 0; this.applyGrade(this.grade);
    this.baseRatio = renderer.getPixelRatio(); this.scale = 1; this.setSize(size.x, size.y);
  }
  // dynamic resolution (js/perfgov.js): the post chain renders at baseRatio * k and the final pass upscales onto the canvas, sharpening as k drops
  setScale(k) { if (Math.abs(k - this.scale) < 1e-3) return; this.scale = k; this.composer.setPixelRatio(this.baseRatio * k); this.final.uniforms.sharpen.value = sharpenFor(k); }
  // AO runs only when the player asked for it (pause menu, CFG.ao) AND the perf ladder allows it (js/perfgov.js applyLevel: rung 0 only)
  setAO(wanted) { this.aoWanted = !!wanted; this.ao.enabled = this.aoWanted && this.aoAllowed; }
  allowAO(ok) { this.aoAllowed = !!ok; this.ao.enabled = this.aoWanted && this.aoAllowed; }
  setCalm(v) { this.final.uniforms.calm.value = v ? 1 : 0; }   // accessibility: no grain / scanline / wobble, weaker aberration, static dither
  // the art style (pause menu, CFG.look): 'celtv' = cel shading with thin ink + the retro TV set wash (default), 'classic' = the earlier PBR look
  setLook(v) { const on = v !== 'classic'; this.final.uniforms.look.value = on ? 1 : 0; LOOK.value = on ? 1 : 0; this.bloom.strength = on ? 0.42 : 0.3; }
  setSize(w, h) { this.composer.setSize(w, h); this.final.uniforms.res.value.set(w, h); }
  // ---- colour grade. setGrade(grade | partial layer, { instant, dur }): blend to it over dur s (0.8 default). setGradeFor(ship, roomType, { mode }) looks it up in GRADES.
  applyGrade(g) { const U = this.final.uniforms; U.gLift.value.set(...g.lift); U.gGain.value.set(...g.gain); U.gSat.value = g.sat; U.gContrast.value = g.contrast; U.gExpo.value = g.expo; }
  setGrade(g, o = {}) {
    const to = g?.lift && g?.gain && g.sat != null ? g : stackGrade(g);
    this._gradeFrom = lerpGrade(this._gradeFrom, this._gradeTo, this._gradeK); this._gradeTo = to; this._gradeK = o.instant ? 1 : 0; this._gradeDur = o.dur ?? 0.8;
    if (o.instant) { this.grade = lerpGrade(to, to, 1); this.applyGrade(this.grade); }
  }
  setGradeFor(ship, roomType = null, o = {}) { const key = (ship?.hull || ship || '') + '|' + (roomType || '') + '|' + (o.mode || ''); if (key === this._gradeKey) return false; this._gradeKey = key; this.setGrade(gradeFor(ship, roomType, o), o); return true; }
  /** per-frame helper for main.js: the room the player stands in (world.d.rooms, tile maths of js/world.js), looked up at most 4x a second */
  gradeAt(world, x, z, ship, o = {}) {
    const t = performance.now(); if (t - this._gradeT < 250 || !world?.d || !ship) return; this._gradeT = t;
    const [tx, ty] = world.tile(x, z), r = world.d.rooms.find(r => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h);
    this.setGradeFor(ship, r?.type || null, o);
  }
  stepGrade(dt) { if (this._gradeK >= 1) return; this._gradeK = Math.min(1, this._gradeK + (dt > 0 ? dt : 0) / Math.max(1e-3, this._gradeDur)); const k = this._gradeK, e = k * k * (3 - 2 * k); this.grade = lerpGrade(this._gradeFrom, this._gradeTo, e, {}); this.applyGrade(this.grade); }
  render(dt, t, danger, hurt) {
    const U = this.final.uniforms; U.time.value = t; U.danger.value = danger; U.hurt.value = hurt; U.bloomOn.value = this.bloom.enabled ? 1 : 0; this.stepGrade(dt);
    this.composer.render(dt);
  }
}

// ---------------------------------------------------------------
// Soft lit point sprites (replace the 32 px canvas dot texture + PointsMaterial). One ShaderMaterial program for every particle set and the dust:
//  * the sprite is shaped in the fragment shader (no texture): a firm disc with a soft rim for droplets / sparks / motes, a gaussian puff with a little
//    per-particle value noise for steam / smoke (soft = 1);
//  * lit per particle in the vertex shader from the scene's own lights (ambient, hemisphere, point, spot = the torch; no shadows), so smoke glows
//    under a lamp and blood goes dark in a blackout. lit = 0 (sparks, additive; the dust keeps its own torch-cone shading) is the old unlit colour;
//  * per-particle alpha fade / size (aFx) from the CPU: puffs grow and fade in / out over their life, droplets fade over the last 0.15 s;
//  * the point size follows the height of the target actually drawn into (the post chain runs below native under dynamic resolution, where
//    PointsMaterial used the canvas height and drew them too big).
// Same program for all (lit / soft / opacity are uniforms): compiled by renderer.compile(scene) and drawn by main.js warmDraws like any other
// object in the scene, no new light, no light count change. Fog as PointsMaterial.
// ---------------------------------------------------------------
const PT_VERT = `#include <common>
  #include <fog_pars_vertex>
  #include <lights_pars_begin>
  uniform float size, scale, lit, soft, uCel, star;
  attribute vec2 aFx;
  varying vec3 vCol; varying float vA, vSeed;
  void main(){
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = aFx.y > 0.0 ? size * (1.0 + uCel * max(star, 0.0) * 2.0) * aFx.y * scale / max(0.05, -mvPosition.z) : 0.0;
    vec3 col = vec3(1.0);
    #ifdef USE_COLOR
      col = color.rgb;
    #endif
    vec3 L = vec3(1.0);
    if (lit > 0.0) {
      vec3 irr = ambientLightColor, p = mvPosition.xyz;
      #if NUM_HEMI_LIGHTS > 0
        for (int i = 0; i < NUM_HEMI_LIGHTS; i++) irr += mix(hemisphereLights[i].groundColor, hemisphereLights[i].skyColor, 0.6);
      #endif
      #if NUM_DIR_LIGHTS > 0
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) irr += directionalLights[i].color * 0.5;
      #endif
      #if NUM_POINT_LIGHTS > 0
        for (int i = 0; i < NUM_POINT_LIGHTS; i++) { vec3 lv = pointLights[i].position - p; irr += pointLights[i].color * getDistanceAttenuation(length(lv), pointLights[i].distance, pointLights[i].decay); }
      #endif
      #if NUM_SPOT_LIGHTS > 0
        for (int i = 0; i < NUM_SPOT_LIGHTS; i++) { vec3 lv = spotLights[i].position - p; float dl = length(lv);
          irr += spotLights[i].color * getSpotAttenuation(spotLights[i].coneCos, spotLights[i].penumbraCos, dot(lv / max(dl, 1e-4), spotLights[i].direction)) * getDistanceAttenuation(dl, spotLights[i].distance, spotLights[i].decay) * (1.0 + soft); }   // a lit puff scatters the beam forward
      #endif
      L = mix(vec3(1.0), min(irr * RECIPROCAL_PI, vec3(4.0)), lit);
    }
    vCol = col * L; vA = aFx.x; vSeed = fract(float(gl_VertexID) * 0.6180339);
    #include <fog_vertex>
  }`;
const PT_FRAG = `#include <common>
  #include <fog_pars_fragment>
  uniform float opacity, soft, uCel, star;
  varying vec3 vCol; varying float vA, vSeed;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
  void main(){
    vec2 p = gl_PointCoord * 2.0 - 1.0; float r2 = dot(p, p); if (r2 >= 1.0) discard;
    if (uCel > 0.5) {   // drawn: a puff is a cluster of round lobes in two flat tones with a dark edge, a spark a four-pointed star, a drop a disc with a glint
      vec3 c = vCol; float a = min(1.0, opacity * vA * 1.7), w = fwidth(p.x) + 1e-3;
      if (soft > 0.5) {
        float d = length(p) - 0.52, an = vSeed * 6.283; for (int i = 0; i < 5; i++) { float t = an + float(i) * 1.2566; d = min(d, length(p - 0.47 * vec2(cos(t), sin(t))) - 0.27 - 0.13 * fract(vSeed * 7.0 + float(i) * 0.37)); }
        if (d > 0.0) discard; a = min(1.0, opacity * vA * 2.2);
        float up = length(p + vec2(0.16, 0.2)) - 0.5; c *= mix(0.62, 1.12, smoothstep(w, -w, up)); c = mix(c, c * 0.3, smoothstep(-0.1 - w, -0.1 + w, d) * 0.55);
      } else if (star > 0.5) { vec2 q = abs(p); float s = q.x + q.y + 5.0 * sqrt(q.x * q.y); if (s > 0.95) discard; c *= mix(1.0, 2.0, step(s, 0.45)); }
      else if (star < -0.5) { if (r2 > 0.4) discard; a *= 0.3; }   // dust: a plain fleck
      else { if (r2 > 0.72) discard; c *= length(p + vec2(0.25, 0.28)) < 0.24 ? 1.9 : r2 > 0.5 ? 0.45 : 1.0; }
      if (a < 0.004) discard; gl_FragColor = vec4(c, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      return;
    }
    float a;
    if (soft > 0.5) { float n = vnoise(p * 2.3 + vSeed * 37.0) * 0.6 + vnoise(p * 4.7 - vSeed * 11.0) * 0.4; a = min(1.0, 2.4 * exp(-r2 * 2.2) * (1.0 - r2) * (0.55 + 0.9 * n)); }   // x2.4: about the old dot sprite's coverage, spread softer
    else a = 1.0 - smoothstep(0.3, 1.0, r2);
    a *= opacity * vA; if (a < 0.004) discard;
    gl_FragColor = vec4(vCol * (soft > 0.5 ? 1.0 : 1.0 + 0.25 * (1.0 - r2)), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;
const _ptV = new THREE.Vector2();
/** the shared particle material. o: { size, opacity, additive, lit (0..1), soft (0 | 1) } */
export function particleMaterial({ size = 0.08, opacity = 1, additive = false, lit = 1, soft = 0 } = {}) {
  const m = new THREE.ShaderMaterial({
    name: 'SoftParticles',
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, THREE.UniformsLib.fog, { size: { value: size }, scale: { value: 270 }, opacity: { value: opacity }, lit: { value: lit }, soft: { value: soft } }]),
    vertexShader: PT_VERT, fragmentShader: PT_FRAG, lights: true, fog: true, vertexColors: true, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  m.uniforms.uCel = LOOK; m.uniforms.star = { value: soft ? 0 : additive ? 1 : lit > 0 ? 0 : -1 };   // after the merge, which copies: the live look switch
  return m;
}
// the point scale follows the target being drawn into (canvas or the post chain's buffer, whichever size the dynamic resolution gave it)
function pointScale(renderer, scene, camera, geometry, material) { const t = renderer.getRenderTarget(); material.uniforms.scale.value = 0.5 * (t ? t.height : renderer.getDrawingBufferSize(_ptV).y); }
// ---------------------------------------------------------------
// Particles (blood, sparks, steam, smoke, water)
// ---------------------------------------------------------------
export class Particles {
  // o.lit: 0..1 (default: 0 for additive sets, 1 otherwise); o.soft: puffs (default for size >= 0.3: steam, smoke)
  constructor(scene, max, { size = 0.08, additive = false, opacity = 1, gravity = 9, drag = 0, lit, soft } = {}) {
    this.max = max; this.gravity = gravity; this.drag = drag; this.i = 0; this.soft = soft ?? size >= 0.3;
    this.pos = new Float32Array(max * 3).fill(-999); this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.life0 = new Float32Array(max).fill(1); this.fx = new Float32Array(max * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(this.fx, 2));
    this.points = new THREE.Points(g, particleMaterial({ size, opacity, additive, lit: lit ?? (additive ? 0 : 1), soft: this.soft ? 1 : 0 }));
    this.points.frustumCulled = false; this.points.onBeforeRender = pointScale; scene.add(this.points);
    this.onLand = null; this._colDirty = false;
  }
  add(x, y, z, vx, vy, vz, color, life) {
    const i = this.i = (this.i + 1) % this.max, k = i * 3;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; this.vel[k] = vx; this.vel[k + 1] = vy; this.vel[k + 2] = vz;
    this.col[k] = color.r; this.col[k + 1] = color.g; this.col[k + 2] = color.b; this.life[i] = this.life0[i] = Math.max(1e-3, life); this._colDirty = true;
  }
  update(dt) {
    const soft = this.soft, fx = this.fx;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { fx[i * 2 + 1] = 0; continue; }
      const k = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[k + 1] = -999; fx[i * 2 + 1] = 0; continue; }
      this.vel[k + 1] -= this.gravity * dt;
      if (this.drag) { const f = Math.max(0, 1 - this.drag * dt); this.vel[k] *= f; this.vel[k + 1] *= f; this.vel[k + 2] *= f; }
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.pos[k + 1] <= 0.02 && this.gravity > 0) {
        if (this.onLand) this.onLand(this.pos[k], this.pos[k + 2]);
        this.life[i] = 0; this.pos[k + 1] = -999; fx[i * 2 + 1] = 0; continue;
      }
      const L = this.life[i], u = 1 - L / this.life0[i];
      if (soft) { fx[i * 2] = Math.min(1, u / 0.15) * Math.min(1, (1 - u) / 0.4); fx[i * 2 + 1] = 0.6 + 0.8 * u; }   // a puff: fades in, swells, thins out
      else { fx[i * 2] = Math.min(1, L / 0.15); fx[i * 2 + 1] = 1; }
    }
    const a = this.points.geometry.attributes; a.position.needsUpdate = true; a.aFx.needsUpdate = true; if (this._colDirty) { a.color.needsUpdate = true; this._colDirty = false; }
  }
  clear() { this.life.fill(0); this.pos.fill(-999); this.fx.fill(0); this.points.geometry.attributes.aFx.needsUpdate = true; }
}

// ---------------------------------------------------------------
// Decals (blood, scorch, claw marks)
// ---------------------------------------------------------------
function tex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function blobs(g, s, n, spread, r0, r1, col) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, d = Math.random() * spread * Math.random(), r = r0 + Math.random() * (r1 - r0);
    const x = s / 2 + Math.cos(a) * d, y = s / 2 + Math.sin(a) * d;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col + '1)'); gr.addColorStop(0.7, col + '0.85)'); gr.addColorStop(1, col + '0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
}
function bloodTex(kind) {
  return tex(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    if (kind === 0) { blobs(g, s, 22, 36, 6, 22, 'rgba(90,5,5,'); blobs(g, s, 10, 50, 2, 5, 'rgba(110,8,8,'); }       // pool / splatter
    else if (kind === 1) {                                                                                           // radial splat with droplets
      blobs(g, s, 8, 12, 8, 14, 'rgba(100,6,6,');
      for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, len = 14 + Math.random() * 42; g.strokeStyle = 'rgba(95,5,5,0.9)'; g.lineWidth = 1 + Math.random() * 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(s / 2, s / 2); g.lineTo(s / 2 + Math.cos(a) * len, s / 2 + Math.sin(a) * len); g.stroke(); blobs(g, s, 1, 0, 2, 4, 'rgba(100,6,6,'); }
      for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, len = 30 + Math.random() * 30; const x = s / 2 + Math.cos(a) * len, y = s / 2 + Math.sin(a) * len; g.fillStyle = 'rgba(100,6,6,0.95)'; g.beginPath(); g.arc(x, y, 1 + Math.random() * 2.5, 0, 7); g.fill(); }
    } else if (kind === 3) {                                                                                         // wall drips
      blobs(g, s, 10, 22, 6, 14, 'rgba(95,5,5,');
      for (let i = 0; i < 6; i++) { const x = s / 2 + (Math.random() - 0.5) * 50, len = 25 + Math.random() * 70; g.strokeStyle = 'rgba(90,4,4,0.92)'; g.lineWidth = 2 + Math.random() * 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, s * 0.35); g.lineTo(x + (Math.random() - 0.5) * 4, s * 0.35 + len); g.stroke(); g.fillStyle = 'rgba(100,5,5,0.95)'; g.beginPath(); g.ellipse(x, s * 0.35 + len + 3, 3.5, 5.5, 0, 0, 7); g.fill(); }
    } else {                                                                                                         // smear / drag mark
      g.strokeStyle = 'rgba(85,5,5,0.9)'; g.lineCap = 'round';
      for (let i = 0; i < 5; i++) { g.lineWidth = 8 + Math.random() * 18; g.beginPath(); g.moveTo(10, s / 2 + (Math.random() - 0.5) * 30); g.bezierCurveTo(40, s / 2 + (Math.random() - 0.5) * 20, 80, s / 2 + (Math.random() - 0.5) * 20, s - 10, s / 2 + (Math.random() - 0.5) * 24); g.stroke(); }
      blobs(g, s, 6, 40, 3, 8, 'rgba(100,6,6,');
    }
  });
}
// The drawn look of a mark: the soft texture cut to a hard edge with a dark line round it. Blood (0) is one flat red with a lighter wet shape inside, a scorch (1) a
// ragged burnt star with a brown rim, claw marks (2) keep their strokes. Costs nothing extra: same texture read, same draw call; the classic look is untouched.
function drawnDecal(mat, kind) {
  mat.customProgramCacheKey = () => 'decal' + kind;
  mat.onBeforeCompile = (sh) => { sh.uniforms.uCel = LOOK; sh.fragmentShader = 'uniform float uCel;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    if (uCel > 0.5) { float da = diffuseColor.a;
      ${kind === 1 ? `vec2 dp = vMapUv * 2.0 - 1.0; float an = atan(dp.y, dp.x), dr = length(dp) + 0.13 * abs(fract(an * 2.2282) * 2.0 - 1.0) + 0.09 * abs(fract(an * 3.5014 + 0.3) * 2.0 - 1.0) + (0.5 - da) * 0.12, w = fwidth(length(dp)) + 0.012;
      diffuseColor.a = smoothstep(0.86 + w, 0.86 - w, dr) * 0.9; diffuseColor.rgb = mix(vec3(0.1, 0.045, 0.02), vec3(0.012, 0.01, 0.014), smoothstep(0.72 + w, 0.72 - w, dr)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.035, 0.045), smoothstep(0.34 + w, 0.34 - w, dr));` :
      kind === 2 ? `diffuseColor.a = smoothstep(0.35, 0.5, da);` :
      `float w = max(fwidth(da), 0.05); vec3 red = vec3(0.2, 0.004, 0.014); float wet = texture2D(map, vMapUv + vec2(0.035, -0.045)).a * texture2D(map, vMapUv - vec2(0.03, -0.02)).a;
      diffuseColor.a = smoothstep(0.42 - w, 0.42 + w, da) * 0.95; diffuseColor.rgb = mix(vec3(0.05, 0.0, 0.015), red, smoothstep(0.74 - w, 0.74 + w, da)); diffuseColor.rgb = mix(diffuseColor.rgb, red * 2.1, smoothstep(0.9, 0.97, da) * smoothstep(0.86, 0.94, wet) * step(0.55, fract(vMapUv.x * 3.0 + vMapUv.y * 2.0)));`} }`); };
}
export class Decals {
  constructor(scene) {
    this.scene = scene; this.sets = {};
    const mk = (name, map, cap) => {
      const mat = new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); drawnDecal(mat, name === 'scorch' ? 1 : name === 'claw' ? 2 : 0);
      const geo = new THREE.PlaneGeometry(1, 1);
      const im = new THREE.InstancedMesh(geo, mat, cap); im.count = 0; im.frustumCulled = false; im.receiveShadow = true;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im); this.sets[name] = { im, cap, n: 0 };
    };
    mk('blood0', bloodTex(0), 260); mk('blood1', bloodTex(1), 260); mk('blood2', bloodTex(2), 160); mk('blood3', bloodTex(3), 140);
    mk('scorch', tex(128, (g, s) => { g.clearRect(0, 0, s, s); blobs(g, s, 14, 26, 14, 34, 'rgba(14,12,10,'); }), 60);
    mk('claw', tex(128, (g, s) => {
      g.clearRect(0, 0, s, s);
      for (let i = 0; i < 4; i++) { const x0 = 24 + i * 22 + Math.random() * 6; g.strokeStyle = 'rgba(15,12,10,0.95)'; g.lineWidth = 3.2; g.beginPath(); g.moveTo(x0, 6); g.quadraticCurveTo(x0 + 10 + Math.random() * 8, s / 2, x0 + 2 + Math.random() * 10, s - 8); g.stroke();
        g.strokeStyle = 'rgba(190,190,180,0.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x0 + 3, 6); g.quadraticCurveTo(x0 + 13, s / 2, x0 + 6, s - 8); g.stroke(); }
    }), 50);
    this.dummy = new THREE.Object3D(); this.col = new THREE.Color();
  }
  clear() { for (const s of Object.values(this.sets)) { s.n = 0; s.im.count = 0; } }
  _put(name, x, y, z, rx, ry, rz, w, h, shade) {
    const s = this.sets[name], i = s.n % s.cap; s.n++;
    const d = this.dummy; d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.scale.set(w, h, 1); d.updateMatrix();
    s.im.setMatrixAt(i, d.matrix); s.im.setColorAt(i, this.col.setScalar(shade)); s.im.count = Math.min(s.n, s.cap);
    s.im.instanceMatrix.needsUpdate = true; if (s.im.instanceColor) s.im.instanceColor.needsUpdate = true;
  }
  floor(kind, x, z, size, fresh = 1) {
    const name = kind.startsWith('blood') ? 'blood' + (kind === 'blood' ? Math.floor(Math.random() * 3) : kind.slice(5)) : kind;
    this._put(name, x, 0.012 + Math.random() * 0.004, z, -Math.PI / 2, 0, Math.random() * 6.28, size, size * (0.8 + Math.random() * 0.4), 0.55 + fresh * 0.5);
  }
  wall(kind, x, y, z, ry, size) {
    const name = kind.startsWith('blood') ? 'blood' + (kind === 'blood' ? (Math.random() < 0.5 ? 1 : 3) : kind.slice(5)) : kind;
    this._put(name, x, y, z, 0, ry, kind === 'claw' ? (Math.random() - 0.5) * 0.6 : Math.random() * 6.28, size, size, 0.7 + Math.random() * 0.3);
  }
}

// dust motes around the camera
export class Dust {
  constructor(scene, n = 140) {
    this.n = n; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.p[i * 3] = (Math.random() - 0.5) * 12; this.p[i * 3 + 1] = Math.random() * 3; this.p[i * 3 + 2] = (Math.random() - 0.5) * 12; this.v[i * 3] = (Math.random() - 0.5) * 0.05; this.v[i * 3 + 1] = (Math.random() - 0.5) * 0.04; this.v[i * 3 + 2] = (Math.random() - 0.5) * 0.05; }
    this.w = new Float32Array(n * 3); this.c = new Float32Array(n * 3).fill(0.3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.w, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3)); g.setAttribute('aFx', new THREE.BufferAttribute(new Float32Array(n * 2).fill(1), 2));
    this.pts = new THREE.Points(g, particleMaterial({ size: 0.045, opacity: 0.6, lit: 0, soft: 0 }));   // unlit: the torch-cone shading below is the motes' light
    this.pts.frustumCulled = false; this.pts.onBeforeRender = pointScale; scene.add(this.pts);
  }
  update(dt, cx, cz, cam, torchOn = true) {
    let fx = 0, fy = 0, fz = 0, ex = 0, ey = 0, ez = 0;
    if (cam) { const e = cam.elements ? null : null; ex = cam.position.x; ey = cam.position.y; ez = cam.position.z; const q = cam.getWorldDirection(this._v || (this._v = new THREE.Vector3())); fx = q.x; fy = q.y; fz = q.z; }
    for (let i = 0; i < this.n; i++) {
      for (let a = 0; a < 3; a++) this.p[i * 3 + a] += this.v[i * 3 + a] * dt;
      if (this.p[i * 3 + 1] < 0 || this.p[i * 3 + 1] > 3) this.v[i * 3 + 1] *= -1;
      // wrap relative to camera within a 12m box
      const dx = this.p[i * 3] - cx; this.p[i * 3] -= Math.round(dx / 12) * 12;
      const dz = this.p[i * 3 + 2] - cz; this.p[i * 3 + 2] -= Math.round(dz / 12) * 12;
      this.w[i * 3] = this.p[i * 3]; this.w[i * 3 + 1] = this.p[i * 3 + 1]; this.w[i * 3 + 2] = this.p[i * 3 + 2];
      let b = 0.22;
      if (cam && torchOn) { const dx = this.w[i * 3] - ex, dy = this.w[i * 3 + 1] - ey, dz = this.w[i * 3 + 2] - ez, d = Math.hypot(dx, dy, dz) || 1, cs = (dx * fx + dy * fy + dz * fz) / d; if (cs > 0.88 && d < 14) b += Math.min(1, (cs - 0.88) / 0.08) * (1 - d / 14) * 1.6; }
      this.c[i * 3] = this.c[i * 3 + 1] = b; this.c[i * 3 + 2] = b * 0.95;
    }
    this.pts.geometry.attributes.position.needsUpdate = true; this.pts.geometry.attributes.color.needsUpdate = true;
  }
}
