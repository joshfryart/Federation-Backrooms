// Cel look: what the ceiling lamps do to the picture, drawn as flat shapes. One mesh and one draw call a deck, no texture, no extra render pass:
//  mirror  every lamp reflected in the deck, as a painter would put it. Lamp and floor are parallel, so the reflection of a lamp is its own rectangle, scaled
//          toward the point under the camera: four vertices find it exactly, no screen-space or planar reflection to pay for. Cut off at the walls of the lamp's room.
//  halo    a two-step glow on the ceiling round each lamp
// The colours are the lamp materials' own (alert red, flicker, blackout), so nothing has to be updated per frame.
import * as THREE from 'three';
import { LOOK } from './look.js';
// how much of a mirror the floor is: carpet and soil are not, polished decks are
const GLOSS = { '': 0.8, quarters: 0.3, lounge: 0.35, readyroom: 0.35, arboretum: 0, atrium: 0.3, gym: 0.6, mess: 0.85, bridge: 0.75, sickbay: 1, morgue: 1, lab: 1, washroom: 1, transporter: 1, engineering: 0.8, plant: 0.7 };
const LAMP = [1.5, 0.6];
const VERT = `
attribute vec3 iPos; attribute vec4 iRect; attribute vec4 iCol; attribute float part;
uniform vec3 steady, flick; uniform float uCel;
varying vec2 vQ; varying vec3 vC; varying vec4 vR; varying vec2 vW; varying float vPart;
void main() {
  vec2 half2 = vec2(${LAMP[0] / 2}, ${LAMP[1] / 2}); vPart = part; vR = iRect;
  vec3 lamp = (iCol.a >= 10.0 ? flick : steady) * iCol.rgb; float gloss = mod(iCol.a, 10.0);
  vec3 w; vec2 o;
  if (part < 0.5) {   // mirror
    o = position.xy * (half2 + 0.12); vec3 m = vec3(iPos.x + o.x, -iPos.y, iPos.z + o.y); float cy = max(cameraPosition.y, 0.2);
    w = cameraPosition + (m - cameraPosition) * (cy / (cy + iPos.y)); w.y = 0.02;
    vec3 v = normalize(vec3(iPos.x, -iPos.y, iPos.z) - cameraPosition); float g = 1.0 + v.y;
    vC = lamp * gloss * (0.022 + 0.13 * g * g) * step(iPos.y, 20.0);
  } else {   // halo
    o = position.xy * (half2 + 0.6); w = vec3(iPos.x + o.x, iPos.y - 0.03, iPos.z + o.y); vC = lamp * 0.05;
  }
  vQ = o; vW = w.xz;
  gl_Position = uCel > 0.5 && dot(vC, vec3(1.0)) > 1e-3 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAG = `
varying vec2 vQ; varying vec3 vC; varying vec4 vR; varying vec2 vW; varying float vPart;
void main() {
  vec2 half2 = vec2(${LAMP[0] / 2}, ${LAMP[1] / 2}); float a;
  if (vPart < 0.5) {
    if (vW.x < vR.x || vW.y < vR.y || vW.x > vR.z || vW.y > vR.w) discard;
    vec2 q = abs(vQ) - half2; float d = max(q.x, q.y), s = vQ.x + vQ.y * 0.9, w = max(fwidth(s), 0.004);
    a = 0.45 * (1.0 - smoothstep(0.05, 0.12, d)) + 0.55 * (1.0 - smoothstep(-0.03, 0.02, d));
    // two slanted cuts through the shape: the mark for "polished" in every comic
    a *= 1.0 - 0.75 * (smoothstep(0.2 - w, 0.2 + w, s) * smoothstep(0.32 + w, 0.32 - w, s) + smoothstep(0.4 - w, 0.4 + w, s) * smoothstep(0.45 + w, 0.45 - w, s));
  } else {
    float d = length(max(abs(vQ) - half2, 0.0)), w = max(fwidth(d), 0.004);
    a = step(0.001, d) * (0.6 * smoothstep(0.22 + w, 0.22 - w, d) + 0.4 * smoothstep(0.52 + w, 0.52 - w, d));
  }
  gl_FragColor = vec4(vC * a, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
/** lamps: [{ x, y (ceiling), z, col, flick, room, rect: [x0, z0, x1, z1] }]; steady / flick: the lamp materials' live colours */
export function lampArt(lamps, steady, flick) {
  if (!lamps.length) return null;
  const n = lamps.length, g = new THREE.InstancedBufferGeometry(), pos = [], part = [], idx = [];
  for (let p = 0; p < 2; p++) { const b = p * 4; for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, 0); part.push(p); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(idx);
  const P = new Float32Array(n * 3), R = new Float32Array(n * 4), C = new Float32Array(n * 4);
  lamps.forEach((l, i) => { P.set([l.x, l.y, l.z], i * 3); R.set(l.rect, i * 4); C.set([l.col.r, l.col.g, l.col.b, (GLOSS[l.room || ''] ?? 0.8) + (l.flick ? 10 : 0)], i * 4); });
  g.setAttribute('iPos', new THREE.InstancedBufferAttribute(P, 3)); g.setAttribute('iRect', new THREE.InstancedBufferAttribute(R, 4)); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(C, 4)); g.instanceCount = n;
  const white = new THREE.Color(0, 0, 0);
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { steady: { value: steady || white }, flick: { value: flick || white }, uCel: LOOK }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'lampArt'; mesh.userData.noAO = true; mesh.renderOrder = -1; return mesh;
}
