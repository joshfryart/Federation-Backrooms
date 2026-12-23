// The pilot's outside view (Systems Nominal): sit at the helm, press V (or the panel's Outside view button) and the
// screen shows your ship (the Saint John or the Fredericton) from outside, flying through the sector (js/space.js). Fly her from here:
//   W / S  impulse up / down        A / D  turn port / starboard        R / F  pitch up / down
//   1-7    warp factor              0 or X  all stop                    Q  engage on the plotted course
//   T      flight assist on / off   drag  look around the ship          wheel  closer / further
//   V, E or Esc  back to the bridge
// Flight assist (on by default) smooths every input: the stick eases in and out, the ship banks into a turn and
// levels when you let go, and the camera trails softly. With it off, inputs act at once and nothing is eased.
// Every input goes through the helm (core.setCourse / setImpulse / setWarp), so the bridge panels, the autopilot
// (a hand on the helm cancels it) and the crew all see the same orders.
import * as THREE from 'three';
import { INK_COLOR } from './ink.js';
import { dirOf, fmtKm, KIND_COLOR } from './space.js';
import { MAX_WARP } from './shipcore.js';

const ease = (x, to, k, dt) => x + (to - x) * (1 - Math.exp(-k * dt));
const D2R = Math.PI / 180;
const SKY = 900;   // contacts and stars are drawn on a sphere this far from the camera (the ship sits at the origin)

// ---------------------------------------------------------------- the painted look
// Everything out here is drawn like an animation cel: flat paint, crisp steps of tone with a cool shadow, an even ink line.
// The shaders write screen colours themselves (no lights, no tone mapping), so the paint shows as picked. A model is one
// painted mesh plus one ink mesh (Kit merges its parts), whatever the number of parts.
const U = { sun: { value: new THREE.Vector3(0.4, 0.6, 0.7) }, px: { value: new THREE.Vector2(0.004, 0.006) }, dpr: { value: 1 } };   // shared by every material below: sunlight direction, ink half-width in clip units, dot scale
const rgb = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255], v3 = (h) => new THREE.Vector3(...rgb(h));
const GLSL = `
  float aa(float e, float x){ float w = max(fwidth(x), 1e-5); return clamp((x - e) / w + 0.5, 0.0, 1.0); }
  float h31(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float vn(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// STYLE (aP.z): 0 painted plating, aP.xy = panel counts over the part's uv; 1 lit from inside; 2 a row of windows, aP.x of them
const PAINT_VS = `
  attribute vec3 aC; attribute vec4 aP; uniform vec3 sun;
  varying vec3 vC, vN, vW, vL, vS; varying vec4 vP; varying vec2 vU;
  void main(){ vC = aC; vP = aP; vU = uv; vL = position; vN = normalize(mat3(modelMatrix) * normal); vS = normalize(transpose(mat3(modelMatrix)) * sun);
    vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const PAINT_FS = GLSL + `
  uniform vec3 sun; varying vec3 vC, vN, vW, vL, vS; varying vec4 vP; varying vec2 vU;
  #ifdef CAST
    uniform vec4 capA[3]; uniform vec3 capB[3]; uniform vec4 plate;   // what throws a shadow on the ship: three capsules (w: radius) and the saucer (y, centre z, radius) or the wedge (y, stern z, bow z, w = stern half-width)
    float hitCap(vec3 o, vec3 d, vec4 A, vec3 B){   // closest approach of the sun ray to the capsule's axis, as distance over radius
      vec3 u = B - A.xyz, w = o - A.xyz; float a = dot(u,u), b = dot(u,d), e = dot(u,w), f = dot(d,w), D = a - b*b;
      float t = max(0.0, (b*e - a*f) / max(D, 1e-4)), s = clamp((e + b*t) / a, 0.0, 1.0); t = dot(A.xyz + u*s - o, d); if (t < 0.5) return 9.0;   // nothing shades itself
      return length(o + d*t - A.xyz - u*s) / A.w; }
    float thrown(){ float k = 1.0; for (int i = 0; i < 3; i++) k = min(k, aa(0.96, hitCap(vL, vS, capA[i], capB[i])));
      float t = (plate.x - vL.y) / (abs(vS.y) < 1e-3 ? 1e-3 : vS.y); vec3 q = vL + vS * t;
      #if CAST == 1
        float in_ = length(q.xz - vec2(0.0, plate.y)) - plate.z;
      #else
        float in_ = max(abs(q.x) - plate.w * clamp((plate.z + 0.9 - q.z) / (plate.z - plate.y), 0.0, 1.0), max(plate.y - q.z, q.z - plate.z));
      #endif
      if (t > 0.45) k = min(k, aa(0.0, in_)); return k; }
  #endif
  void main(){
    vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float ndl = dot(N, sun), ndv = max(0.0, dot(N, V)); vec3 c = vC;
    if (vP.z > 0.5 && vP.z < 1.5) { gl_FragColor = vec4(mix(c, mix(c, vec3(1.0), 0.72), aa(0.72, ndv)), 1.0); return; }
    vec2 g = vU * vP.xy, w = fwidth(g); float lit = aa(0.06, ndl);
    #ifdef CAST
      lit = min(lit, thrown());
    #endif
    float line = 0.0;
    if (vP.z < 0.5 && vP.x > 0.0) { float row = floor(g.y); g.x += 0.5 * mod(row, 2.0) * step(1.5, vP.y); vec2 cell = floor(g), f = abs(fract(g - 0.5) - 0.5);
      c *= 1.0 - 0.07 * step(0.72, h31(vec3(cell, vP.w))) - 0.05 * step(0.8, h31(vec3(cell.yx, vP.w + 3.0)));   // some plates a shade darker
      vec2 l = (1.0 - smoothstep(0.25, 0.85, f / max(w, 1e-5))) * (1.0 - smoothstep(0.08, 0.2, w)); line = max(l.x, l.y); }
    vec3 shade = c * vec3(0.40, 0.44, 0.70) + vec3(0.015, 0.015, 0.05), mid = c * vec3(0.76, 0.81, 0.95);
    vec3 col = mix(shade, mix(mid, c, aa(0.34, ndl)), lit);
    col = mix(col, col * 0.62 + vec3(0.0, 0.0, 0.03), line * 0.6);
    col = mix(col, min(vec3(1.0), col * 1.35 + vec3(0.05, 0.05, 0.14)), (1.0 - lit) * (1.0 - aa(0.3, ndv)) * 0.7);   // cool bounce along the shaded edge
    if (vP.z > 1.5) { float cell = floor(g.x), on = step(0.28, h31(vec3(cell, vP.w, 7.0))); vec2 q = abs(vec2(fract(g.x), vU.y) - 0.5);
      float in_ = (1.0 - aa(0.3, q.x)) * (1.0 - aa(0.36, q.y)); in_ = mix(in_, 0.45, smoothstep(0.35, 0.7, w.x)); col = mix(col, mix(vec3(0.13, 0.17, 0.30), vec3(1.0, 0.86, 0.52), on), in_); }
    gl_FragColor = vec4(col, 1.0); }`;
const paintMat = (cast = null) => new THREE.ShaderMaterial({ vertexShader: PAINT_VS, fragmentShader: PAINT_FS, defines: cast ? { CAST: cast.kind } : {},
  uniforms: cast ? { sun: U.sun, capA: { value: cast.caps.map(c => new THREE.Vector4(...c[0], c[2])) }, capB: { value: cast.caps.map(c => new THREE.Vector3(...c[1])) }, plate: { value: new THREE.Vector4(...cast.plate) } } : { sun: U.sun } });
// the ink line: back faces pushed out along the averaged normal by the same number of pixels everywhere
const inkMat = () => new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { px: U.px, ink: { value: v3(INK_COLOR) } },
  vertexShader: `attribute vec3 aN; uniform vec2 px; void main(){ vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0); vec2 n = (projectionMatrix * vec4(normalize(normalMatrix * aN), 0.0)).xy; c.xy += normalize(n + 1e-6) * px * c.w; gl_Position = c; }`,
  fragmentShader: `uniform vec3 ink; void main(){ gl_FragColor = vec4(ink, 1.0); }` });
let PAINT = null, INK = null; const paint = () => PAINT || (PAINT = paintMat()), inkM = () => INK || (INK = inkMat());   // shared by the contacts

// Kit: add shapes, get one painted mesh and one ink mesh
class Kit {
  constructor() { this.a = { position: [], normal: [], uv: [], aC: [], aP: [] }; this.i = []; this.k = { position: [], aN: [] }; this.ki = []; }
  // o: { p, r, s: place; pan: [nu, nv]; style; ink: false for paint on top of a part }
  add(geo, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], pan = [0, 0], style = 0, ink = true } = {}) {
    geo = geo.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(...s)));
    const P = geo.attributes.position, N = geo.attributes.normal, T = geo.attributes.uv, n = P.count, base = this.a.position.length / 3, c = rgb(color), seed = this.i.length % 97, idx = geo.index ? geo.index.array : Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < n; i++) { this.a.position.push(P.getX(i), P.getY(i), P.getZ(i)); this.a.normal.push(N.getX(i), N.getY(i), N.getZ(i)); this.a.uv.push(T.getX(i), T.getY(i)); this.a.aC.push(...c); this.a.aP.push(pan[0], pan[1], style, seed); }
    for (const i of idx) this.i.push(base + i);
    if (ink) { const at = new Map(), kb = this.k.position.length / 3, id = [], sum = [];   // weld by position so the line does not split at hard corners
      for (let i = 0; i < n; i++) { const key = `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`; let q = at.get(key); if (q == null) { at.set(key, q = sum.length); sum.push(new THREE.Vector3()); this.k.position.push(P.getX(i), P.getY(i), P.getZ(i)); } sum[q].add(new THREE.Vector3(N.getX(i), N.getY(i), N.getZ(i))); id.push(q); }
      for (const v of sum) { v.normalize(); this.k.aN.push(v.x, v.y, v.z); } for (const i of idx) this.ki.push(kb + id[i]); }
    geo.dispose(); return this;
  }
  build(mat = paint()) {
    const make = (a, i) => { const g = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(a)) g.setAttribute(k, new THREE.Float32BufferAttribute(v, k === 'uv' ? 2 : k === 'aP' ? 4 : 3)); g.setIndex(i); return g; };
    const m = new THREE.Mesh(make(this.a, this.i), mat); m.userData.ink = new THREE.Mesh(make(this.k, this.ki), inkM()); m.add(m.userData.ink); return m;
  }
}
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), ball = (r, a = 24, b = 14) => new THREE.SphereGeometry(r, a, b), pill = (r, l) => new THREE.CapsuleGeometry(r, l, 8, 24), tube = (r0, r1, l, n = 32, open = true) => new THREE.CylinderGeometry(r0, r1, l, n, 1, open);
const spin = (pts, n = 72) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
// a hull lofted through six-sided sections [z, half width, top, bottom, shoulder (share of the width the flat top keeps)], flat faces
function loft(secs) {
  const ring = ([z, w, t, b, k = 0.7]) => [[w, 0, z], [w * k, t, z], [-w * k, t, z], [-w, 0, z], [-w * k, -b, z], [w * k, -b, z]], P = [], T = [], tri = (a, b, c, ua, ub, uc) => { P.push(...a, ...b, ...c); T.push(...ua, ...ub, ...uc); };
  for (let i = 0; i < secs.length - 1; i++) { const A = ring(secs[i]), B = ring(secs[i + 1]), v0 = i / (secs.length - 1), v1 = (i + 1) / (secs.length - 1); for (let j = 0; j < 6; j++) { const k = (j + 1) % 6; tri(A[j], A[k], B[k], [0, v0], [1, v0], [1, v1]); tri(A[j], B[k], B[j], [0, v0], [1, v1], [0, v1]); } }
  for (const [S, f] of [[secs[0], 1], [secs[secs.length - 1], 0]]) { const R = ring(S); for (let j = 1; j < 5; j++) f ? tri(R[0], R[j + 1], R[j], [0, 0], [0, 0], [0, 0]) : tri(R[0], R[j], R[j + 1], [0, 0], [0, 0], [0, 0]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.computeVertexNormals(); return g;
}
// the registry and the name, painted on the hull: one small canvas (top row the registry, bottom row the name), patches in one mesh
function decals(reg, name, patches) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [t, y] of [[reg, 32], [name, 96]]) { g.font = "700 54px 'Antonio','Arial Narrow',Arial,sans-serif"; g.save(); g.translate(256, y + 3); g.scale(Math.min(1.5, 490 / g.measureText(t).width), 1); g.fillText(t, 0, 0); g.restore(); }
  const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4; const P = [], T = [], I = [];
  for (const { row, at, n = 1 } of patches) { const b = P.length / 3; for (let i = 0; i <= n; i++) for (const v of [0, 1]) { P.push(...at(i / n, v)); T.push(i / n, (row ? 0 : 0.5) + v * 0.5); } for (let i = 0; i < n; i++) { const q = b + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); geo.setIndex(I);
  return new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: tex } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 u; void main(){ float a = texture2D(t, u).a; if (a < 0.02) discard; gl_FragColor = vec4(0.10, 0.12, 0.24, a * 0.92); }' }));
}
// drive flames: flat shapes, white core, blue, then a thin outer tone; the length follows the throttle (userData.engine, scaled in place())
const flameMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 n, v; varying float l; void main(){ n = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); v = -m.xyz; l = uv.y; gl_Position = projectionMatrix * m; }',
  fragmentShader: GLSL + 'varying vec3 n, v; varying float l; void main(){ float f = abs(dot(normalize(n), normalize(v))) * (1.0 - l * 0.55), a = aa(0.42, f), b = aa(0.72, f); gl_FragColor = vec4(mix(mix(vec3(0.20, 0.50, 1.0), vec3(0.42, 0.84, 1.0), a), vec3(0.95, 1.0, 1.0), b), mix(0.38, 1.0, a)); }' });
function flames(list) {   // [x, y, z, radius, length]
  const P = [], N = [], T = [], I = []; for (const [x, y, z, r, l] of list) { const g = spin([[0.0, 0.12], [0.75, 0.05], [1, -0.12], [0.86, -0.42], [0.5, -0.76], [0, -1]], 20).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)), b = P.length / 3, p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { P.push(x + p.getX(i) * r, y + p.getY(i) * r, p.getZ(i) * l); N.push(n.getX(i), n.getY(i), n.getZ(i)); T.push(t.getX(i), t.getY(i)); } for (const i of g.index.array) I.push(b + i); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); geo.setIndex(I);
  const m = new THREE.Mesh(geo, flameMat()); m.position.z = list[0][2]; return m;
}

const HULL = 0xe6e8ee, GREY = 0xb4bccb, DARK = 0x55627c, WARM = 0xffc668, BLUE = 0x58c4ff, RED = 0xff5236;
// hull: which ship (js/ships.js hull id). 'fredericton' is the scout (an arrowhead with two low drive pods); anything else is the Saint John.
function buildShip(cls = 'saintjohn') {
  if (cls === 'fredericton') return buildScout();
  const g = new THREE.Group(), K = new Kit(), A = 0x2f86d6, q = Math.PI / 2, S = [0, 0.9, 2.4], flat = { ink: false };
  // saucer: a flattened lathe, forward; two terraces and the bridge dome on top
  K.add(spin([[0, -0.55], [3.2, -0.38], [4.4, -0.1]]), HULL, { p: S, pan: [24, 2] }).add(spin([[4.4, -0.1], [4.5, -0.04], [4.5, 0.1], [4.38, 0.14]]), GREY, { p: S, pan: [24, 1] });
  K.add(spin([[4.38, 0.14], [3.6, 0.34], [2.4, 0.48], [1.2, 0.62], [0, 0.66]]), HULL, { p: S, pan: [24, 4] });
  K.add(spin([[4.515, -0.02], [4.515, 0.08]]), GREY, { p: S, pan: [90, 1], style: 2, ...flat });                      // rim windows
  K.add(spin([[4.18, 0.206], [3.86, 0.288]]), A, { p: S, ...flat });                                                   // the ship's blue ring
  K.add(spin([[1.5, 0.5], [1.42, 0.86], [1.25, 0.92], [0, 0.94]], 48), GREY, { p: S, pan: [12, 1] }).add(spin([[1.478, 0.66], [1.448, 0.8]], 48), GREY, { p: S, pan: [26, 1], style: 2, ...flat });
  K.add(new THREE.SphereGeometry(0.7, 28, 12, 0, Math.PI * 2, 0, q), A, { p: [0, 1.82, 2.4], s: [1, 0.72, 1], pan: [8, 0] }).add(ball(0.55, 24, 10), WARM, { p: [0, 0.42, 2.4], s: [1, 0.45, 1], style: 1 });
  // neck and secondary hull, a blue stripe down each side, windows, the deflector dish forward
  K.add(box(0.9, 1.5, 2.2), GREY, { p: [0, 0.1, -0.4], r: [-0.45, 0, 0], pan: [3, 2] });
  K.add(pill(1.05, 4.2), HULL, { p: [0, -0.55, -2.4], r: [q, 0, 0], pan: [8, 4] });
  K.add(tube(1.065, 1.065, 0.22, 40), A, { p: [0, -0.55, -0.55], r: [q, 0, 0], ...flat }).add(tube(1.065, 1.065, 0.5, 40), DARK, { p: [0, -0.55, -4.2], r: [q, 0, 0], ...flat });
  for (const s of [-1, 1]) K.add(new THREE.CylinderGeometry(1.062, 1.062, 3.0, 4, 1, true, s * q - 0.09 , 0.12), A, { p: [0, -0.55, -2.3], r: [q, 0, 0], ...flat }).add(box(0.03, 0.12, 2.6), GREY, { p: [s * 1.02, -0.26, -2.3], pan: [15, 1], style: 2, ...flat });
  K.add(tube(0.72, 0.6, 0.3, 32), DARK, { p: [0, -0.55, 0.62], r: [q, 0, 0] }).add(ball(0.56, 24, 12), WARM, { p: [0, -0.55, 0.62], s: [1, 1, 0.45], style: 1 });
  K.add(tube(0.5, 0.62, 0.34, 28, false), DARK, { p: [0, -0.55, -5.5], r: [-q, 0, 0] }).add(tube(0.44, 0.44, 0.04, 24, false), BLUE, { p: [0, -0.55, -5.68], r: [q, 0, 0], style: 1, ink: false });   // impulse bell
  // pylons and nacelles with blue warp grilles and red bussard caps
  for (const s of [-1, 1]) { const x = s * 2.25;
    K.add(box(0.26, 2.3, 1.1), GREY, { p: [s * 1.45, 0.42, -3.2], r: [0, 0, s * -0.72], pan: [1, 2] });
    K.add(pill(0.42, 5.2), HULL, { p: [x, 1.35, -3.3], r: [q, 0, 0], pan: [4, 3] });
    K.add(tube(0.47, 0.47, 0.28, 28, false), DARK, { p: [x, 1.35, -0.78], r: [q, 0, 0] }).add(tube(0.432, 0.432, 0.34, 28), A, { p: [x, 1.35, -1.35], r: [q, 0, 0], ...flat }).add(tube(0.46, 0.43, 0.5, 28, false), DARK, { p: [x, 1.35, -5.95], r: [q, 0, 0] });
    for (const t of [-1, 1]) K.add(box(0.1, 0.3, 3.5), DARK, { p: [x + t * 0.39, 1.35, -3.6], ...flat }).add(box(0.1, 0.14, 3.3), BLUE, { p: [x + t * 0.41, 1.35, -3.6], style: 1, ...flat });
    K.add(ball(0.42, 24, 14), RED, { p: [x, 1.35, -0.62], style: 1 }).add(ball(0.33, 20, 12), BLUE, { p: [x, 1.35, -6.13], style: 1, ...flat }); }
  g.add(K.build(paintMat({ kind: 1, caps: [-1, 1].map(s => [[s * 2.25, 1.35, -6.0], [s * 2.25, 1.35, -0.6], 0.42]).concat([[[0, 1.6, 2.4], [0, 1.95, 2.4], 0.7]]), plate: [0.95, 2.4, 4.45, 0] })));
  const yAt = (r) => r > 2.4 ? 0.48 - (r - 2.4) * 0.1167 : 0.62 - (r - 1.2) * 0.1167, arc = (dir, r0, h, a) => (u, v) => { const th = (u - 0.5) * a, r = r0 - v * h; return [dir * Math.sin(th) * r, 0.9 + yAt(r) + 0.02, 2.4 + dir * Math.cos(th) * r]; };   // dir 1: over the bow, read from ahead; -1: read from astern
  const D = decals('USF-1785-SJ', 'SAINT JOHN', [{ row: 0, n: 24, at: arc(1, 3.55, 0.95, 1.9) }, { row: 1, n: 24, at: arc(-1, 3.5, 0.66, 1.12) },
    ...[-1, 1].map(s => ({ row: 1, at: (u, v) => { const a = -0.3 + (v - 0.5) * 0.36; return [s * 1.075 * Math.cos(a), -0.55 + 1.075 * Math.sin(a), -2.3 + s * (0.5 - u) * 2.6]; } }))]);
  if (D) g.add(D);
  const e = flames([[0, -0.55, -5.82, 0.46, 2.0]]); g.add(e); g.userData.engine = e; return g;
}

// USF Fredericton, Fredericton Class Scout: a flat arrowhead that widens aft, a command blister forward, two drive pods slung low off the stern
function buildScout() {
  const g = new THREE.Group(), K = new Kit(), A = 0x22b487, q = Math.PI / 2, flat = { ink: false };
  K.add(loft([[-4.1, 2.5, 0.52, 0.5, 0.78], [-3.2, 2.62, 0.62, 0.55, 0.76], [-0.5, 1.98, 0.62, 0.5, 0.72], [2.4, 1.24, 0.46, 0.36, 0.68], [4.6, 0.62, 0.24, 0.2, 0.62], [5.2, 0.34, 0.12, 0.12, 0.6]]), HULL, { pan: [2, 6] });
  K.add(loft([[-3.9, 0.95, 0.42, 0.2, 0.7], [-1.2, 0.85, 0.46, 0.2, 0.7], [0.2, 0.62, 0.1, 0.1, 0.7]]), GREY, { p: [0, 0.6, 0], pan: [1, 3] });      // the spine
  for (const s of [-1, 1]) K.add(loft([[-3.2, 0.17, 0.03, 0.03], [2.4, 0.08, 0.03, 0.03]]), A, { p: [s * 1.42, 0.59, 0], r: [0.027, s * -0.205, 0], ...flat });
  for (const s of [-1, 1]) K.add(box(0.04, 0.13, 2.9), GREY, { p: [s * 2.12, 0.3, -1.85], r: [0, s * -0.232, s * 0.82], pan: [15, 1], style: 2, ...flat });   // cabin windows along the chine
  K.add(new THREE.SphereGeometry(0.66, 28, 12, 0, Math.PI * 2, 0, q), A, { p: [0, 0.5, 1.3], s: [1, 0.8, 1.6], pan: [6, 0] }).add(box(0.72, 0.13, 0.1), WARM, { p: [0, 0.72, 2.13], r: [-0.7, 0, 0], style: 1, ...flat });
  K.add(ball(0.24, 18, 10), WARM, { p: [0, 0, 5.18], s: [1, 0.55, 0.7], style: 1 });                                                           // sensor dish at the point
  K.add(box(3.0, 0.5, 0.3), DARK, { p: [0, 0, -4.2] }); for (const s of [-1, 1]) K.add(box(1.2, 0.26, 0.1), BLUE, { p: [s * 0.72, 0, -4.35], style: 1, ...flat });   // the impulse slots
  for (const s of [-1, 1]) { const x = s * 2.75, y = -0.95;
    K.add(box(0.22, 1.1, 1.3), GREY, { p: [s * 2.35, -0.5, -2.7], r: [0, 0, s * 0.6], pan: [1, 1] }).add(pill(0.38, 3.6), HULL, { p: [x, y, -2.6], r: [q, 0, 0], pan: [4, 3] });
    K.add(tube(0.43, 0.43, 0.24, 28, false), DARK, { p: [x, y, -0.92], r: [q, 0, 0] }).add(tube(0.392, 0.392, 0.3, 28), A, { p: [x, y, -1.35], r: [q, 0, 0], ...flat }).add(tube(0.42, 0.39, 0.4, 28, false), DARK, { p: [x, y, -4.45], r: [q, 0, 0] });
    for (const t of [-1, 1]) K.add(box(0.1, 0.26, 2.3), DARK, { p: [x + t * 0.35, y, -2.95], ...flat }).add(box(0.1, 0.12, 2.1), BLUE, { p: [x + t * 0.37, y, -2.95], style: 1, ...flat });
    K.add(ball(0.38, 24, 14), RED, { p: [x, y, -0.8], style: 1 }).add(ball(0.3, 20, 12), BLUE, { p: [x, y, -4.58], style: 1, ...flat }); }
  g.add(K.build(paintMat({ kind: 2, caps: [-1, 1].map(s => [[s * 2.75, -0.95, -4.4], [s * 2.75, -0.95, -0.8], 0.38]).concat([[[0, 0.52, 0.8], [0, 0.52, 1.8], 0.6]]), plate: [0, -4.1, 5.2, 2.7] })));
  const D = decals('USF-1848-FR', 'FREDERICTON', [-1, 1].map(s => ({ row: 1, at: (u, v) => { const a = 0.75 + (v - 0.5) * 0.75; return [s * (2.75 + 0.395 * Math.cos(a)), -0.95 + 0.395 * Math.sin(a), -2.7 + s * (0.5 - u) * 2.2]; } }))
    .concat([{ row: 0, at: (u, v) => { const z = -3.75 + u * 2.4; return [(v - 0.5) * 0.62, 1.02 + (z + 3.9) * 0.0148 + 0.02, z]; } }]));
  if (D) g.add(D);
  const e = flames([[-0.72, 0, -4.52, 0.3, 1.8], [0.72, 0, -4.52, 0.3, 1.8]]); g.add(e); g.userData.engine = e; return g;
}

// ---------------------------------------------------------------- the painted sky, stars, dust, contacts
// clouds in flat steps, as if cut from paper: one noise field, thresholded; drawn after the solid things, so covered pixels cost nothing
function buildSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(SKY * 1.4, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: GLSL + `varying vec3 d; void main(){ vec3 n = normalize(d);
      vec3 q = n * 2.3 + 11.0; float w = vn(q * 1.3 + 4.0); q += vec3(w, w * 0.6, -w) * 1.3;
      float f = vn(q) * 0.56 + vn(q * 2.3) * 0.27 + vn(q * 5.1) * 0.12 + vn(q * 11.0) * 0.05;
      float lane = 1.0 - smoothstep(0.0, 0.85, abs(dot(n, normalize(vec3(0.35, 0.9, 0.2))) + 0.08)), v = f * 0.72 + lane * 0.34, hue = aa(0.5, w + (f - 0.5) * 0.7);
      vec3 c = vec3(0.032, 0.043, 0.140);
      c = mix(c, vec3(0.045, 0.068, 0.205), aa(0.42, v)); c = mix(c, mix(vec3(0.052, 0.100, 0.285), vec3(0.092, 0.080, 0.275), hue), aa(0.52, v));
      c = mix(c, mix(vec3(0.060, 0.150, 0.360), vec3(0.165, 0.100, 0.355), hue), aa(0.61, v)); c = mix(c, mix(vec3(0.080, 0.225, 0.440), vec3(0.270, 0.130, 0.430), hue), aa(0.685, v));
      c = mix(c, mix(vec3(0.150, 0.350, 0.540), vec3(0.420, 0.190, 0.500), hue), aa(0.75, v));
      gl_FragColor = vec4(c, 1.0); }` }));
  m.renderOrder = 1; m.frustumCulled = false; return m;
}
// stars: round dots, and a few drawn with four points
function buildStars(seed = 7) {
  let a = seed; const r = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  const n = 1500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = r() * 2 - 1, t = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), big = i < 70; pos.set([s * Math.cos(t) * SKY * 1.1, u * SKY * 1.1, s * Math.sin(t) * SKY * 1.1], i * 3); const w = big ? 1 : 0.5 + r() * 0.5, tint = r(); col.set(tint > 0.85 ? [w, w * 0.86, w * 0.62] : tint < 0.35 ? [w * 0.66, w * 0.84, w] : [w * 0.95, w * 0.96, w], i * 3); size[i] = big ? 11 + r() * 13 : 1.6 + r() * r() * 2.6; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('aC', new THREE.BufferAttribute(col, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(size, 1));
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { dpr: U.dpr }, vertexShader: 'attribute vec3 aC; attribute float aS; uniform float dpr; varying vec3 c; varying float s; void main(){ c = aC; s = aS; gl_PointSize = aS * dpr; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec3 c; varying float s; void main(){ vec2 p = abs(gl_PointCoord - 0.5) * 2.0; float d = s > 8.0 ? sqrt(p.x) + sqrt(p.y) : length(p), w = max(fwidth(d), 0.02), a = 1.0 - smoothstep(1.0 - w, 1.0, d); if (a < 0.03) discard; gl_FragColor = vec4(s > 8.0 && length(p) < 0.24 ? vec3(1.0) : c, a); }' }));
  m.renderOrder = -2; m.frustumCulled = false; return m;
}
// worlds: flat land shapes, storm bands or craters, two steps of shadow and an ink edge drawn in the shader
const WORLD_FS = GLSL + `uniform vec3 sun, c0; uniform float kind, sd; varying vec3 vN, vW, vO; void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW), o = normalize(vO), c = c0; float ndl = dot(N, sun), ndv = max(0.0, dot(N, V)), edge = sqrt(max(0.0, 1.0 - ndv * ndv)), wob = vn(o * 6.0 + sd);
  if (kind < 0.5) { float f = vn(o * 2.1 + sd) * 0.62 + vn(o * 5.0 + sd) * 0.27 + vn(o * 12.0 + sd) * 0.11;
    c = mix(c0 * vec3(0.70, 0.80, 1.02), c0, aa(0.47, f)); c = mix(c, min(c0 * 1.22 + 0.04, vec3(1.0)), aa(0.58, f)); c = mix(c, vec3(0.93, 0.96, 1.0), aa(0.86, abs(o.y) + (f - 0.5) * 0.35));
    float cl = vn(o * vec3(2.4, 7.0, 2.4) + sd + 30.0) * 0.7 + vn(o * vec3(7.0, 17.0, 7.0) + sd) * 0.3; c = mix(c, vec3(0.95, 0.97, 1.0), aa(0.66, cl) * 0.85); }
  else if (kind < 1.5) { float y = o.y * 7.0 + (vn(o * vec3(2.5, 5.0, 2.5) + sd) - 0.5) * 1.3, b = vn(vec3(floor(y), sd, 2.0)), e = vn(vec3(floor(y * 2.7), sd, 9.0)); c = mix(c0 * vec3(0.74, 0.66, 0.74), min(c0 * 1.2 + 0.05, vec3(1.0)), floor(b * 3.99) / 3.0) * (0.92 + 0.12 * step(0.5, e));
    vec2 s = vec2(dot(o, normalize(vec3(0.7, 0.0, 0.7))), o.y + 0.32); float sp = length(vec2(1.0 - s.x, s.y * 1.5)); c = mix(c, c0 * vec3(0.98, 0.52, 0.42), (1.0 - aa(0.17, sp)) * step(0.0, s.x)); }
  else { float f = vn(o * 2.6 + sd); c = mix(c0, c0 * vec3(0.76, 0.78, 0.88), aa(0.55, f)); vec3 g = o * 4.2 + sd; float best = 9.0;
    for (int i = 0; i < 8; i++) { vec3 k = floor(g - 0.5) + vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2)); vec3 t = k + 0.3 + 0.4 * vec3(h31(k), h31(k + 7.0), h31(k + 13.0)) - g; float d = length(t) / (0.16 + 0.26 * h31(k + 3.0)); best = min(best, d); }
    float in_ = 1.0 - aa(1.0, best); c = mix(c, c0 * vec3(0.62, 0.65, 0.78), in_); c = mix(c, min(c0 * 1.18, vec3(1.0)), (1.0 - aa(1.22, best)) * (1.0 - in_)); }
  float d = ndl + (wob - 0.5) * 0.05; vec3 shade = c * vec3(0.24, 0.27, 0.50) + vec3(0.02, 0.02, 0.07), mid = c * vec3(0.66, 0.70, 0.90);
  vec3 col = mix(shade, mid, aa(0.02, d)); col = mix(col, c, aa(0.22, d)); if (kind < 1.5) col = mix(col, mix(col, vec3(0.62, 0.86, 1.0), 0.55), aa(0.955, edge) * aa(0.02, d));
  float px = (1.0 - edge) / max(fwidth(edge), 1e-6); col = mix(vec3(0.04, 0.025, 0.063), col, smoothstep(1.2, 2.4, px)); gl_FragColor = vec4(col, 1.0); }`;
const WORLD_VS = 'varying vec3 vN, vW, vO; void main(){ vO = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
// flat cards that face you: 0 a star (disc and stepped rings), 1 an anomaly (broken rings), 2 a nebula (cut-paper cloud), 3 a comet
const CARD_FS = GLSL + `uniform vec3 c0; uniform float kind, sd; varying vec2 p; void main(){ float r = length(p), a = atan(p.y, p.x), al; vec3 c = c0;
  if (kind < 0.5) { float ray = r; c = mix(c0 * vec3(1.0, 0.72, 0.52), c0, 1.0 - aa(0.38, r)); c = mix(c, vec3(1.0, 0.99, 0.93), 1.0 - aa(0.205, r)); al = max(1.0 - aa(0.25, r), max(0.62 * (1.0 - aa(0.38, ray)), max(0.34 * (1.0 - aa(0.56, ray)), 0.15 * (1.0 - aa(0.82, ray))))); }
  else if (kind < 1.5) { float s = a + r * 7.0, k = fract(s / 6.2832 * 3.0); c = mix(c0, vec3(1.0), 1.0 - aa(0.16, r)); al = max(1.0 - aa(0.2, r), (1.0 - aa(0.42 - r * 0.3, k)) * (1.0 - aa(0.85, r)) * 0.8); al = max(al, 0.2 * (1.0 - aa(0.7, r))); }
  else if (kind < 2.5) { float f = vn(vec3(p * 2.2, sd)) * 0.6 + vn(vec3(p * 5.0, sd + 4.0)) * 0.28 + vn(vec3(p * 11.0, sd)) * 0.12, v = f + 0.42 - r * 0.85; c = mix(c0 * vec3(0.5, 0.55, 0.95), c0, aa(0.42, v)); c = mix(c, min(c0 * 1.3 + 0.12, vec3(1.0)), aa(0.58, v)); al = aa(0.24, v) * 0.42 + aa(0.42, v) * 0.22; }
  else { float t = smoothstep(-0.05, 1.0, p.x), w = abs(p.y) / (0.09 + 0.16 * t); al = step(0.0, p.x) * (0.5 * (1.0 - aa(0.45, w)) + 0.25 * (1.0 - aa(1.0, w))) * (1.0 - aa(0.9, p.x + 0.2 * w)); al = max(al, 1.0 - aa(0.1, r)); c = mix(c0, vec3(1.0), 1.0 - aa(0.075, r)); }
  if (al < 0.01) discard; gl_FragColor = vec4(c, al); }`;
const CARD_VS = 'varying vec2 p; void main(){ p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const CARD = { star: [0, 4], anomaly: [1, 1.6], nebula: [2, 1.5], comet: [3, 5] };   // kind number, card half-size over the contact's radius
// models for the contacts, about one unit in radius
function buildStation() {
  const K = new Kit(), q = Math.PI / 2; K.add(spin([[0, -1], [0.1, -0.8], [0.12, -0.4], [0.27, -0.26], [0.27, 0.26], [0.12, 0.4], [0.1, 0.62], [0, 0.95]], 28), HULL, { pan: [8, 7] });
  K.add(tube(0.276, 0.276, 0.07, 28), GREY, { p: [0, 0.1, 0], pan: [16, 1], style: 2, ink: false }).add(tube(0.276, 0.276, 0.07, 28), 0xf08a2c, { p: [0, -0.12, 0], ink: false });
  K.add(new THREE.TorusGeometry(0.72, 0.085, 12, 56), GREY, { r: [q, 0, 0], pan: [1, 0] }).add(tube(0.808, 0.808, 0.06, 56), GREY, { pan: [44, 1], style: 2, ink: false });
  for (let i = 0; i < 4; i++) { const a = i * q; K.add(box(0.5, 0.06, 0.08), DARK, { p: [Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48], r: [0, -a, 0] }); }
  for (const s of [-1, 1]) K.add(box(0.72, 0.012, 0.26), 0x2f6fd0, { p: [s * 0.52, -0.66, 0], r: [0.5, 0, 0], pan: [6, 2] }); K.add(ball(0.05, 12, 8), RED, { p: [0, 0.95, 0], style: 1 }); return K.build();
}
function buildWreck() {
  const K = new Kit(), O = 0x9a8f8a; K.add(loft([[-0.35, 0.3, 0.16, 0.16], [0.2, 0.3, 0.2, 0.14], [0.9, 0.12, 0.06, 0.06]]), O, { pan: [2, 5], r: [0.1, 0.2, 0.3] }).add(loft([[-0.95, 0.2, 0.14, 0.1], [-0.5, 0.27, 0.16, 0.16]]), 0x7d7680, { p: [0.12, -0.12, 0], r: [-0.2, -0.25, 0.7], pan: [2, 3] });
  K.add(box(0.05, 0.5, 0.05), DARK, { p: [0.05, -0.02, -0.4], r: [1.2, 0, 0.3] }).add(pill(0.08, 0.6), O, { p: [-0.45, 0.05, -0.2], r: [1.5, 0.4, 0], pan: [3, 3] }).add(box(0.2, 0.02, 0.12), 0xb0623c, { p: [0.4, 0.3, 0.2], r: [0.4, 0.3, 0.5] }).add(box(0.12, 0.03, 0.1), O, { p: [-0.35, 0.38, 0.35], r: [1, 0.3, 0.2] }); return K.build();
}
function buildRocks() {
  let a = 11; const K = new Kit(), r = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 34; i++) { const g = new THREE.IcosahedronGeometry(1, 0), s = i < 5 ? 0.12 + r() * 0.1 : 0.03 + r() * 0.06, t = r() * 6.28, d = Math.sqrt(r()); K.add(g, [0x9a8874, 0x857a78, 0x6f6a78][i % 3], { p: [Math.cos(t) * d, (r() - 0.5) * 0.4, Math.sin(t) * d], r: [r() * 6, r() * 6, 0], s: [s, s * (0.6 + r() * 0.4), s * (0.7 + r() * 0.5)] }); } return K.build();
}
function buildTraffic(raider) {   // other ships: a small two-engine hull; raiders are dark red with swept wings
  const K = new Kit(), C = raider ? 0x9c3b34 : HULL, T = raider ? 0x2c2a38 : 0xf08a2c; K.add(loft([[-0.7, 0.2, 0.16, 0.14], [0.2, 0.22, 0.17, 0.14], [0.95, 0.07, 0.04, 0.04]]), C, { pan: [2, 5] }).add(ball(0.12), raider ? 0xffb03c : BLUE, { p: [0, 0.12, 0.35], s: [1, 0.7, 1.7], style: 1 });
  for (const s of [-1, 1]) K.add(box(0.5, 0.04, 0.3), raider ? T : GREY, { p: [s * 0.36, 0, -0.35], r: [0, s * (raider ? -0.6 : -0.15), s * (raider ? -0.35 : 0)], pan: [2, 1] }).add(pill(0.08, 0.6), T, { p: [s * 0.6, raider ? -0.18 : 0, -0.4], r: [Math.PI / 2, 0, 0] }).add(ball(0.07, 12, 8), raider ? 0x6aff6a : BLUE, { p: [s * 0.6, raider ? -0.18 : 0, -0.8], style: 1, ink: false }); return K.build();
}
const hashOf = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
function buildContact(p, key) {
  const color = p.color ?? KIND_COLOR[p.kind], h = hashOf(key), sd = (h % 97) * 1.37; let m;
  if (CARD[p.kind]) { const [kind, size] = CARD[p.kind]; m = new THREE.Mesh(new THREE.PlaneGeometry(2 * size, 2 * size), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c0: { value: v3(color) }, kind: { value: kind }, sd: { value: sd } }, vertexShader: CARD_VS, fragmentShader: CARD_FS })); m.userData.card = true; }
  else if (p.kind === 'station') m = buildStation(); else if (p.kind === 'derelict') m = buildWreck(); else if (p.kind === 'asteroids') m = buildRocks(); else if (p.kind === 'ship') m = buildTraffic(p.ship?.type === 'raider');
  else {   // a world with no colour of its own gets one from its name's place in the list, so a system is not all grey
    const c = p.color ?? (p.kind === 'planet' ? [0x4f97cf, 0xd99a5c, 0x63a878, 0xb06a8c, 0x5fb0b8][h % 5] : p.kind === 'giant' ? [0xe0a064, 0xc98bb8, 0x7fa8dc][h % 3] : color);
    m = new THREE.Mesh(new THREE.SphereGeometry(1, 72, 44), new THREE.ShaderMaterial({ uniforms: { sun: U.sun, c0: { value: v3(c) }, kind: { value: p.kind === 'giant' ? 1 : p.kind === 'moon' ? 2 : 0 }, sd: { value: sd } }, vertexShader: WORLD_VS, fragmentShader: WORLD_FS })); m.rotation.set(0.2, 0, 0.3); }
  if (m.userData.ink) m.rotation.set(0.25, (h % 63) / 10, 0.12);
  return m;
}
const freeContact = (m) => m.traverse(o => { o.geometry?.dispose(); if (o.material && o.material !== PAINT && o.material !== INK) o.material.dispose(); });
const DUST = 260, DUST_BOX = 60;
function buildDust() {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 6), 3));
  const seeds = []; for (let i = 0; i < DUST; i++) seeds.push([(Math.random() - 0.5) * DUST_BOX * 2, (Math.random() - 0.5) * DUST_BOX * 2, (Math.random() - 0.5) * DUST_BOX * 2]);
  const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xa9d4ff, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })); l.userData.seeds = seeds; l.frustumCulled = false; return l;
}

export class PilotView {
  // o: { renderer, getCore, onExit(), say(msg, cls) }
  constructor(o) {
    this.o = o; this.active = false; this.assist = true; this.keys = {};
    this.stick = { yaw: 0, pitch: 0, thr: 0 }; this.bank = 0; this.orbit = { yaw: 0.35, pitch: 0.22, dist: 24 }; this.cam = null;
    this.onKey = (e) => this.key(e, true); this.onKeyUp = (e) => this.key(e, false);
    this.onDown = (e) => { if (!this.active || e.target.closest?.('button') || this.drag) return; const nm = e.target.closest?.('[data-p]'); if (nm) { this.plot(nm.dataset.p); e.stopPropagation(); return; } this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.stopPropagation(); };
    this.onMove = (e) => { if (!this.active || this.drag?.id !== e.pointerId) return; const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; this.orbit.yaw -= dx * 0.006; this.orbit.pitch = Math.max(-1.2, Math.min(1.3, this.orbit.pitch + dy * 0.005)); };
    this.onUp = (e) => { if (this.drag?.id === e.pointerId) this.drag = null; };
    this.onWheel = (e) => { if (!this.active) return; this.orbit.dist = Math.max(12, Math.min(70, this.orbit.dist * (e.deltaY > 0 ? 1.1 : 0.91))); };
  }
  build() {
    if (this.scene) return;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(0x020308);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.4, 4000);
    this.sky = buildSky(); s.add(this.sky);
    this.stars = buildStars(); s.add(this.stars); this.dust = buildDust(); s.add(this.dust);
    this.setHull(this.o.getHull?.());
    this.bodies = new Map(); this.contactGroup = new THREE.Group(); s.add(this.contactGroup);
    if (typeof document !== 'undefined') {
      const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      this.hud = document.createElement('div'); this.hud.id = 'pilothud'; this.hud.innerHTML = `<div class="tl"></div><div class="labels"></div><div class="help">${HELP.map(([k, t]) => `<span>${k.split(' ').map(x => `<kbd>${x}</kbd>`).join('')}${t}</span>`).join('')}</div><div class="fly">${FLY.map(([c, t, n]) => `<button type="button" data-fly="${c}"${n ? ` class="ar" aria-label="${n}"` : ''}>${t}</button>`).join('')}</div><div class="btns"><button data-k="assist">Flight assist</button><button data-k="back">Back to the helm</button></div>`;
      this.hud.querySelector('.btns').addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.k; if (k === 'assist') this.toggleAssist(); else if (k === 'back') this.close(); });
      // the buttons are the keys: hold to steer, tap for an order (the only way to fly on a phone)
      const fly = this.hud.querySelector('.fly'), let_go = (e) => { const c = this.fingers?.get(e.pointerId); if (c) { this.fingers.delete(e.pointerId); this.press(c, false); this.hud.querySelector(`[data-fly=${c}]`).classList.remove('down'); } };
      this.fingers = new Map(); fly.addEventListener('contextmenu', (e) => e.preventDefault());
      fly.addEventListener('pointerdown', (e) => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* a scripted press */ } this.fingers.set(e.pointerId, b.dataset.fly); b.classList.add('down'); this.press(b.dataset.fly, true); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) fly.addEventListener(t, let_go);
      document.body.appendChild(this.hud);
    }
  }
  // the outside model follows the ship you boarded (o.getHull: js/ships.js hull id)
  setHull(hull = 'saintjohn') {
    if (this.ship && this.hull === hull) return;
    if (this.ship) { this.scene.remove(this.ship); this.ship.traverse(o => { o.geometry?.dispose(); if (o.material && o.material !== INK) { o.material.uniforms?.t?.value?.dispose?.(); o.material.dispose(); } }); }
    this.hull = hull; this.ship = buildShip(hull); this.ship.rotation.order = 'YXZ'; this.scene.add(this.ship);
  }
  open() {
    const core = this.o.getCore(); if (!core?.space) { this.o.say?.('Helm: no sector data for an outside view.', 'warn'); return false; }
    this.build(); this.setHull(this.o.getHull?.()); this.active = true; this.keys = {}; this.fingers?.clear(); this.cam = null; this.stick = { yaw: 0, pitch: 0, thr: 0 }; this.round = [];
    addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.onKeyUp, true); addEventListener('pointerdown', this.onDown, true); addEventListener('pointermove', this.onMove); addEventListener('pointerup', this.onUp); addEventListener('pointercancel', this.onUp); addEventListener('wheel', this.onWheel, { passive: true });
    this.hud?.classList.add('show'); if (typeof document !== 'undefined') document.body.classList.add('pilot-on'); return true;
  }
  close() {
    if (!this.active) return; this.active = false; this.drag = null;
    removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.onKeyUp, true); removeEventListener('pointerdown', this.onDown, true); removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp); removeEventListener('pointercancel', this.onUp); removeEventListener('wheel', this.onWheel);
    this.hud?.classList.remove('show'); if (typeof document !== 'undefined') document.body.classList.remove('pilot-on'); this.o.onExit?.();
  }
  /** tap a name: plot a course to it and turn that way (Engage course sends her) */
  plot(id) {
    const core = this.o.getCore(), S = core?.space, p = S?.poi(id); if (!p) return; if (S.target === id) { this.press('KeyQ', true); this.press('KeyQ', false); return; }
    S.courseTo(id, core); this.o.say?.(`Helm: course to ${S.label(p)}, ${fmtKm(S.dist(p))}.`, 'comp');
  }
  /** the next contact out from the ship: nearest first, then round again */
  nextContact() {
    const S = this.o.getCore()?.space; if (!S) return; const list = S.sector.pois.slice().sort((a, b) => S.dist(a) - S.dist(b)); if (!list.length) return;
    this.round = (this.round || []).filter(id => list.some(p => p.id === id)); let p = list.find(q => q.id !== S.target && !this.round.includes(q.id)); if (!p) { this.round = []; p = list.find(q => q.id !== S.target) || list[0]; }
    this.round.push(p.id); if (p.id !== S.target) this.plot(p.id);
  }
  toggleAssist() { this.assist = !this.assist; this.o.say?.(`Helm: flight assist ${this.assist ? 'on' : 'off'}.`, 'comp'); }
  // keys: held ones steer, single presses give orders. Every key is kept from the game underneath while the view is up.
  key(e, down) {
    if (!this.active) return; if (/^F\d+$/.test(e.code)) return;
    e.preventDefault(); e.stopImmediatePropagation(); this.press(e.code, down, e.repeat);
  }
  press(code, down, repeat = false) {
    this.keys[code] = down; if (!down || repeat || !this.active) return;
    const core = this.o.getCore(); if (!core) return;
    const m = /^(?:Digit|Numpad)(\d)$/.exec(code);
    if (code === 'KeyV' || code === 'Escape' || code === 'KeyE') this.close();
    else if (code === 'KeyT') this.toggleAssist();
    else if (m && +m[1] === 0 || code === 'KeyX') { core.allStop(); this.stick.thr = 0; }
    else if (m || code === 'warp') { const w = Math.min(m ? +m[1] : Math.floor(core.helm.warp) + 1, MAX_WARP), cap = core.warpCap(); if (cap < 1) this.o.say?.('Helm: no warp available.', 'warn'); else core.setWarp(Math.min(w, cap)); }
    else if (code === 'KeyN') this.nextContact();
    else if (code === 'KeyQ') { const r = core.space.engage(core); this.o.say?.(r.ok ? (r.warp ? `Helm: warp ${r.warp}, engage.` : 'Helm: full impulse.') : `Helm: ${r.why}.`, r.ok ? 'comp' : 'warn'); }
  }
  // per frame while active: inputs to the helm, then draw. dt real seconds.
  render(dt) {
    const core = this.o.getCore(), R = this.o.renderer; if (!core?.space || !R) return;
    this.steer(dt, core); this.place(dt, core);
    const w = R.domElement.clientWidth || innerWidth, h = R.domElement.clientHeight || innerHeight;
    if (this.camera.aspect !== w / h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    const ink = Math.max(1.3, Math.min(2.6, h / 720 * 1.9)); U.px.value.set(2 * ink / w, 2 * ink / h); U.dpr.value = R.getPixelRatio() * Math.max(0.8, Math.min(1.5, h / 720));
    R.render(this.scene, this.camera); this.drawHud(core);
  }
  steer(dt, core) {
    const k = this.keys, ax = (a, b) => (k[a] ? 1 : 0) - (k[b] ? 1 : 0), A = this.assist;
    const want = { yaw: ax('KeyD', 'KeyA'), pitch: ax('KeyR', 'KeyF'), thr: ax('KeyW', 'KeyS') };
    for (const n of ['yaw', 'pitch', 'thr']) this.stick[n] = A ? ease(this.stick[n], want[n], 5, dt) : want[n];
    const s = this.stick, h = core.helm, f = core.flight;
    // a turn: the order runs a little ahead of the ship, so she turns at her own rate and stops where you let go
    if (Math.abs(s.yaw) > 0.01 || Math.abs(s.pitch) > 0.01) {
      const lead = f.warp > 0 ? 6 : 14;
      core.setCourse(f.heading + s.yaw * lead, Math.max(-60, Math.min(60, f.pitch + s.pitch * lead)));
    } else if (A && core.space.auto === false && (Math.abs(((h.heading - f.heading + 540) % 360) - 180) > 0.5 || Math.abs(h.pitch - f.pitch) > 0.5) && this.wasSteering) core.setCourse(f.heading, f.pitch);   // assist: let go and she holds the heading she has
    this.wasSteering = Math.abs(s.yaw) > 0.01 || Math.abs(s.pitch) > 0.01;
    if (Math.abs(s.thr) > 0.01 && f.warp === 0 && h.warp === 0) core.setImpulse(Math.max(0, Math.min(1, h.impulse + s.thr * 0.35 * dt)));
    else if (s.thr < -0.5 && h.warp > 0) core.setWarp(0);
  }
  place(dt, core) {
    const f = core.flight, S = core.space, A = this.assist;
    // the ship: heading, pitch, and a bank into the turn (assist eases it and levels it out)
    const turn = ((core.helm.heading - f.heading + 540) % 360) - 180, bankTo = Math.max(-0.5, Math.min(0.5, turn * 0.03));   // a turn to starboard dips the starboard side
    this.bank = A ? ease(this.bank, bankTo, 2.5, dt) : bankTo;
    this.ship.rotation.set(-f.pitch * D2R, -f.heading * D2R, this.bank);   // YXZ: bank, then pitch, then heading (heading turns from +Z toward -X, js/space.js dirOf)
    const eng = this.ship.userData.engine; if (eng) { const k = Math.min(1, f.impulse + (f.warp > 0 ? 1 : 0)); eng.scale.set(0.85 + 0.15 * k, 0.85 + 0.15 * k, 0.3 + 1.1 * k); }
    // camera: behind and above, orbit by drag; assist trails it softly
    const o = this.orbit, far = o.dist * (this.camera.aspect < 0.8 ? 1.4 : 1), yaw = -f.heading * D2R + Math.PI + o.yaw, p = o.pitch + f.pitch * D2R * 0.5;
    const want = new THREE.Vector3(Math.sin(yaw) * Math.cos(p) * far, Math.sin(p) * far + 2, Math.cos(yaw) * Math.cos(p) * far);
    if (!this.cam || !A) this.cam = want.clone(); else this.cam.lerp(want, 1 - Math.exp(-4 * dt)).setLength(want.length());   // round the ship, not through it
    this.camera.position.copy(this.cam); this.camera.lookAt(0, 0.5, 0);
    this.stars.position.copy(this.camera.position); this.sky.position.copy(this.camera.position);
    // sunlight comes from the star, lifted a little so the decks catch it
    const star = S.sector.pois.find(q => q.kind === 'star'); if (star) { const d = new THREE.Vector3(...star.pos.map((x, i) => x - S.pos[i])).normalize(); d.y += 0.45; U.sun.value.copy(d.normalize()); }
    this.dust_(dt, f); this.contacts(core);
  }
  // dust streaks past at impulse; at warp they stretch into lines
  dust_(dt, f) {
    const d = dirOf(f.heading, f.pitch), v = f.warp > 0 ? 400 : f.impulse * 60, stretch = f.warp > 0 ? 6 + f.warp * 2 : Math.max(0.05, f.impulse * 1.2), seeds = this.dust.userData.seeds, a = this.dust.geometry.attributes.position;
    for (let i = 0; i < DUST; i++) {
      const s = seeds[i]; for (let j = 0; j < 3; j++) { s[j] -= d[j] * v * dt; if (s[j] < -DUST_BOX) s[j] += DUST_BOX * 2; else if (s[j] > DUST_BOX) s[j] -= DUST_BOX * 2; }
      a.setXYZ(i * 2, s[0], s[1], s[2]); a.setXYZ(i * 2 + 1, s[0] + d[0] * stretch, s[1] + d[1] * stretch, s[2] + d[2] * stretch);
    }
    a.needsUpdate = true; this.dust.material.opacity = f.warp > 0 ? 0.8 : 0.25 + 0.4 * f.impulse;
  }
  // contacts on the sky sphere, sized by how big they look; the near ones get a name on the HUD
  contacts(core) {
    const S = core.space, cam = this.camera.position, list = [], seen = new Set();
    for (const p of S.sector.pois) {
      const key = `${S.sector.seed}|${p.id}`; seen.add(key);
      let m = this.bodies.get(key);
      if (!m) {
        m = buildContact(p, key); m.renderOrder = -1; this.contactGroup.add(m); this.bodies.set(key, m);
      }
      const rel = p.pos.map((x, i) => x - S.pos[i]), dist = Math.hypot(...rel) || 1, ang = Math.atan(p.r / dist);
      const at = SKY * (p.kind === 'nebula' ? 1.05 : 0.8), rad = Math.max(ang * at, p.kind === 'star' ? 3 : p.kind === 'ship' ? (dist < 3e5 ? 4 : 1.6) : 0.9);
      m.position.set(cam.x + rel[0] / dist * at, cam.y + rel[1] / dist * at, cam.z + rel[2] / dist * at); m.scale.setScalar(Math.min(rad, at * 0.9));
      if (m.userData.card) m.quaternion.copy(this.camera.quaternion); else if (p.kind === 'ship') m.rotation.y += 0.004;
      if (m.userData.ink) m.userData.ink.visible = rad > 9;   // too small for a line: just the paint
      list.push({ p, dist, pos: m.position });
    }
    for (const [k, m] of this.bodies) if (!seen.has(k)) { this.contactGroup.remove(m); freeContact(m); this.bodies.delete(k); }
    this.near = list.sort((a, b) => a.dist - b.dist).filter((q, i) => i < 7 || q.p.id === S.target);
    // phaser fire between the Saint John and another ship (js/traffic.js shot): a short bright line
    const shot = core.traffic?.shot, other = shot && this.bodies.get(`${S.sector.seed}|${shot.from === 'us' ? shot.to : shot.from}`);
    if (!this.beam) { this.beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xff7a3a, toneMapped: false })); this.beam.frustumCulled = false; this.scene.add(this.beam); }
    this.beam.visible = !!other;
    if (other) { const a = this.beam.geometry.attributes.position; a.setXYZ(0, 0, 0, 0); a.setXYZ(1, other.position.x, other.position.y, other.position.z); a.needsUpdate = true; this.beam.material.color.setHex(shot.from === 'us' ? 0xff7a3a : 0x6aff6a); }
  }
  drawHud(core) {
    if (!this.hud) return;
    const f = core.flight, S = core.space, t = S.poi(S.target), eta = S.eta(core), going = !!S.auto && (core.helm.warp >= 1 || core.helm.impulse >= 1);   // plotted is not under way: that takes Engage
    const sp = f.warp > 0 ? `warp ${f.warp.toFixed(1)}` : f.impulse > 0.005 ? `impulse ${Math.round(f.impulse * 100)} %` : 'all stop';
    this.hud.querySelector('.tl').innerHTML = `<b>${esc(S.sector.name)}</b><div>${sp[0].toUpperCase() + sp.slice(1)} · heading ${String(Math.round(f.heading)).padStart(3, '0')}°${Math.round(f.pitch) ? ` · nose ${f.pitch > 0 ? 'up' : 'down'} ${Math.abs(Math.round(f.pitch))}°` : ''}</div>`
      + `<div>${t ? `${going ? 'On the way to' : 'Course plotted:'} ${esc(S.label(t))}, ${fmtKm(S.dist(t))}${eta != null ? `, ${eta < 90 ? Math.round(eta) + ' s' : Math.round(eta / 60) + ' min'}` : ''}` : 'No course plotted'}</div>`;
    const as = this.hud.querySelector('[data-k=assist]'), at = `Flight assist ${this.assist ? 'on' : 'off'}`; if (as.textContent !== at) { as.textContent = at; as.classList.toggle('on', this.assist); }
    this.hud.querySelector('[data-fly=KeyQ]').hidden = !t || going;
    const w = innerWidth, h = innerHeight, v = new THREE.Vector3(), put = [], wide = 150, tall = 38;   // a name that would land on a nearer one is left out
    this.hud.querySelector('.labels').innerHTML = [...(this.near || [])].sort((a, b) => (b.p.id === S.target) - (a.p.id === S.target)).map(({ p, dist, pos }) => { v.copy(pos).project(this.camera); const tgt = p.id === S.target;
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) {   // where you are headed is out of view: its name waits at the edge, on the side to turn to
        if (!tgt) return ''; const side = pos.clone().applyMatrix4(this.camera.matrixWorldInverse).x >= 0 ? 1 : -1; return `<span data-p="${esc(p.id)}" class="tgt edge" style="${side > 0 ? 'right' : 'left'}:12px;top:${(h * 0.38).toFixed(0)}px">${side > 0 ? '' : '◀ '}${esc(S.label(p))}${side > 0 ? ' ▶' : ''}<em>${fmtKm(dist)}</em></span>`;
      } const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h; if (put.some(([a, b]) => Math.abs(a - x) < wide && Math.abs(b - y) < tall)) return ''; put.push([x, y]); return `<span data-p="${esc(p.id)}" class="${tgt ? 'tgt' : ''}" style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px">${esc(S.label(p))}<em>${fmtKm(dist)}</em></span>`; }).join('');
  }
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const HELP = [['W S', 'Impulse'], ['A D', 'Turn'], ['R F', 'Nose up, down'], ['1 7', 'Warp 1 to 7'], ['X', 'All stop'], ['Q', 'Engage course'], ['T', 'Flight assist'], ['N', 'Next contact'], ['V', 'Back']];
const FLY = [['KeyR', '▲', 'Nose up'], ['KeyA', '◀', 'Turn to port'], ['KeyD', '▶', 'Turn to starboard'], ['KeyF', '▼', 'Nose down'], ['KeyW', 'Faster'], ['KeyS', 'Slower'], ['warp', 'Warp +'], ['KeyX', 'All stop'], ['KeyQ', 'Engage course'], ['KeyN', 'Next contact']];
const CSS = `
#pilothud{position:fixed;inset:0;z-index:58;pointer-events:none;display:none;font:14px/1.35 'Antonio','Arial Narrow',sans-serif;color:#f3d9a9;letter-spacing:.03em}
#pilothud.show{display:block}
#pilothud .tl{position:absolute;left:18px;top:16px;padding:10px 16px 10px 22px;background:rgba(6,8,14,.66);border-left:10px solid #f7a541;border-radius:18px 4px 4px 18px;text-transform:uppercase}
#pilothud .tl b{color:#f7a541;font-weight:600}
#pilothud .tl i{font-style:normal;color:#7fd37a}#pilothud .tl i.off{color:#ff6a4d}
#pilothud .labels span{position:absolute;transform:translate(10px,-50%);white-space:nowrap;font-size:12px;color:#c9d4ff;text-shadow:0 0 4px #000}
#pilothud .labels span em{display:block;font-style:normal;color:#8a93ad;font-size:11px}
#pilothud .labels span.tgt{color:#ffd08a}
#pilothud .help{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);color:#9aa7c7;font-size:12px;text-transform:uppercase;background:rgba(6,8,14,.5);padding:4px 12px;border-radius:10px}
#pilothud .btns{position:absolute;right:18px;top:16px;pointer-events:auto;display:flex;gap:6px}
#pilothud .btns button{font:inherit;cursor:pointer;border:0;border-radius:12px;padding:5px 12px;background:#9aa7ff;color:#111;text-transform:uppercase}
#pilothud .btns button:last-child{background:#f7a541}
#pilothud .help kbd{margin-right:3px}#pilothud .help span{margin:0 7px;white-space:nowrap}#pilothud .help{text-align:center}
#pilothud .fly{display:none}
body.pilot-on #sn-panel,body.pilot-on #cdt-pipe{display:none!important}
`;
