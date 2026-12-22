// Drawn toon heads for the cel + TV set look (crew design target, Dec 20): the realistic head can not be painted into the target's cel face,
// so in cel + TV set it is cut away (skin and its ink hull, by the per-vertex head weight aHead) and a simple sculpted head takes its place.
// The head is the realistic head's own radial envelope round the centre of the face, heavily smoothed (no eye sockets, lips or pores), with the
// ears left out and a small nose kept; built once per body kind on the bind pose and skinned to the Head bone. The face is drawn in its shader
// in face space (metres, origin between the eyes, y up, z forward, 62 mm between the eyes, as js/skin-detail.js): big almond eyes with an iris
// and a glint, a thick lash line, solid brows, a nose stroke, full outlined lips. Classic look (LOOK 0): the head hides and the realistic one shows.
import * as THREE from 'three';
import { LOOK, lookPatch, HAIR_EDGE } from './look.js';
import { giPatch } from './gi.js';

const NT = 64, NP = 48;   // azimuth columns, polar rows (pole to pole)

function buildToonHead(kind, root) {
  let body = null, eyes = null, teeth = null;
  root.traverse(o => { if (!o.isSkinnedMesh) return; const n = o.material?.name || ''; if (n === 'body') body = o; else if (n === 'eyes') eyes = o; else if (n === 'teeth') teeth = o; });
  if (!body || !eyes) return null;
  root.updateMatrixWorld(true); body.skeleton.update(); eyes.skeleton.update();
  const iHead = body.skeleton.bones.findIndex(b => b.name === 'Head'); if (iHead < 0) return null;
  const head = body.skeleton.bones[iHead], v = new THREE.Vector3();
  // face frame (as skinFaceOf): eye centres from the eye mesh, split at its middle
  const ep = eyes.geometry.attributes.position, EW = []; const eb = new THREE.Box3();
  for (let i = 0; i < ep.count; i++) { eyes.getVertexPosition(i, v).applyMatrix4(eyes.matrixWorld); EW.push(v.clone()); eb.expandByPoint(v); }
  const midX = (eb.min.x + eb.max.x) / 2, b0 = new THREE.Box3(), b1 = new THREE.Box3(); for (const p of EW) (p.x < midX ? b0 : b1).expandByPoint(p);
  const c0 = b0.getCenter(new THREE.Vector3()), c1 = b1.getCenter(new THREE.Vector3()), E = c0.clone().add(c1).multiplyScalar(0.5), k = 0.031 / Math.max(c0.distanceTo(c1) / 2, 1e-4);
  const toF = (w) => w.clone().sub(E).multiplyScalar(k), toW = (f) => f.clone().divideScalar(k).add(E);
  let mY = -0.068; if (teeth) { teeth.skeleton.update(); const tb = new THREE.Box3(); for (let i = 0; i < teeth.geometry.attributes.position.count; i++) tb.expandByPoint(teeth.getVertexPosition(i, v).applyMatrix4(teeth.matrixWorld)); mY = ((tb.min.y + tb.max.y) / 2 - E.y) * k; }
  // head weight per body vertex (skin weights carried by the head bone and its children): the cut in the skin and ink shaders
  const bg = body.geometry, si = bg.attributes.skinIndex, sw = bg.attributes.skinWeight, n = bg.attributes.position.count;
  const under = body.skeleton.bones.map(b => { for (let q = b; q; q = q.parent) if (q === head) return true; return false; });
  const AH = new Float32Array(n); for (let i = 0; i < n; i++) { let w = 0; for (let j = 0; j < 4; j++) if (under[si.getComponent(i, j)]) w += sw.getComponent(i, j); AH[i] = w; }
  // radial envelope of the head vertices round C (face space), ears out
  const C = new THREE.Vector3(0, -0.03, -0.058), F = (NP + 1) * NT, R = new Float32Array(F), at = (t, p) => p * NT + (((t % NT) + NT) % NT);
  let noseY = -0.04, noseZ = 0.02, chinY = mY - 0.045;
  for (let i = 0; i < n; i++) {
    if (AH[i] < 0.5) continue; const f = toF(body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld)), ax = Math.abs(f.x);
    if (ax > 0.056 && f.z < -0.03 && f.z > -0.13 && f.y > -0.07 && f.y < 0.035) continue;   // the ears (toon ears are left to the hair and the ink)
    if (ax < 0.008 && f.y < -0.005 && f.y > mY + 0.012 && f.z > noseZ) { noseZ = f.z; noseY = f.y; }
    if (ax < 0.01 && f.y < mY - 0.01 && f.y > mY - 0.08 && f.z > -0.03 && f.y < chinY) chinY = f.y;
    const d = f.clone().sub(C), r = d.length(); if (r < 1e-4) continue; d.divideScalar(r);
    const t = Math.round(Math.atan2(d.x, d.z) / (2 * Math.PI) * NT), p = Math.round(Math.acos(Math.max(-1, Math.min(1, d.y))) / Math.PI * NP), j = at(t, p);
    R[j] = Math.max(R[j], r);
  }
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let it = 0; it < 80; it++) { let holes = 0; const B = R.slice();   // fill the empty bins (under the jaw, the neck, the ears) from their neighbours
    for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { if (R[at(t, p)]) continue; let s = 0, c = 0;
      for (const [dt, dp] of N4) { const pp = p + dp; if (pp < 0 || pp > NP) continue; const x = R[at(t + dt, pp)]; if (x) { s += x; c++; } } if (c) B[at(t, p)] = s / c; else holes++; }
    R.set(B); if (!holes) break; }
  for (let i = 0; i < F; i++) if (!R[i]) R[i] = 0.09;
  const blur = (A, iters, front = 1) => { for (let it = 0; it < iters; it++) { const B = A.slice();
    for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { let s = A[at(t, p)] * 2, c = 2;
      for (const [dt, dp] of N4) { const pp = p + dp; if (pp < 0 || pp > NP) continue; s += A[at(t + dt, pp)]; c++; } B[at(t, p)] = s / c; } A.set(B); } };
  const pole = (A) => { for (const p of [0, NP]) { let a = 0; for (let t = 0; t < NT; t++) a += A[at(t, p)]; for (let t = 0; t < NT; t++) A[at(t, p)] = a / NT; } };
  // the radial max keeps every bump; an opening (erode) takes the lips, brow ridge and nose down to the cheeks before the blur
  const open = (A, grow) => { const B = A.slice(); for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { let m = A[at(t, p)];
    for (const [dt, dp] of N4) { const pp = p + dp; if (pp < 0 || pp > NP) continue; m = grow ? Math.max(m, A[at(t + dt, pp)]) : Math.min(m, A[at(t + dt, pp)]); } B[at(t, p)] = m; } return B; };
  pole(R); let S = open(open(R, false), false); S = open(open(S, true), true); R.set(S); blur(R, 8); pole(R);
  const dir = (t, p) => { const th = t / NT * 2 * Math.PI, ph = p / NP * Math.PI; return new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)); };
  // the toon head: a smooth union of a cranium (fitted to the real one), a jaw, a neck plug down into the real neck (it bridges the cut) and
  // two ears, as a signed distance; each ray from C finds its surface. Over the crown and the back the real (smoothed) skull is kept, so the
  // hair shell (js/toonhair.js, built on the real scalp) still sits on top.
  const female = !/crew_m|crew_heavy/.test(kind), ss = (a, b, x) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  let xMax = 0.07, yTop = 0.1, zBack = -0.17, zFront = 0.02;
  for (let t = 0; t < NT; t++) for (let p = 0; p <= NP; p++) { const f = C.clone().addScaledVector(dir(t, p), R[at(t, p)]);
    if (f.y > -0.03) { xMax = Math.max(xMax, Math.abs(f.x)); zBack = Math.min(zBack, f.z); } yTop = Math.max(yTop, f.y); if (Math.abs(f.x) < 0.01 && f.y > 0.015 && f.y < 0.04) zFront = Math.max(zFront, f.z); }
  const cy = -0.012, cz = (zBack + zFront) / 2, cran = { c: new THREE.Vector3(0, cy, cz), r: new THREE.Vector3(xMax * 0.97, yTop - cy, (zFront - zBack) / 2) };
  const jaw = female ? { c: new THREE.Vector3(0, -0.052, -0.032), r: new THREE.Vector3(0.036, 0.055, 0.046) } : { c: new THREE.Vector3(0, -0.056, -0.034), r: new THREE.Vector3(0.048, 0.058, 0.048) };
  const chin = female ? { c: new THREE.Vector3(0, -0.1, -0.004), r: new THREE.Vector3(0.015, 0.011, 0.014) } : { c: new THREE.Vector3(0, -0.104, -0.006), r: new THREE.Vector3(0.022, 0.013, 0.016) };
  const neck = female ? { c: new THREE.Vector3(0, -0.15, -0.08), r: new THREE.Vector3(0.041, 0.075, 0.043) } : { c: new THREE.Vector3(0, -0.15, -0.084), r: new THREE.Vector3(/heavy/.test(kind) ? 0.068 : 0.054, 0.08, 0.055) };
  const ell = (q, e) => { const x = (q.x - e.c.x) / e.r.x, y = (q.y - e.c.y) / e.r.y, z = (q.z - e.c.z) / e.r.z; return (Math.hypot(x, y, z) - 1) * Math.min(e.r.x, e.r.y, e.r.z); };
  const smin = (a, b, kk) => { const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / kk)); return b + (a - b) * h - kk * h * (1 - h); };
  const taper = (q) => new THREE.Vector3(q.x / (1 - (female ? 0.31 : 0.2) * ss(0.012, -0.06, q.y)), q.y, q.z);   // the skull narrows below the eye line into the cheeks
  const sdf = (q) => { let d = smin(ell(taper(q), cran), ell(q, jaw), 0.028); d = smin(d, ell(q, chin), 0.014); d = smin(d, ell(q, neck), 0.016); return d; };
  const rayR = (d) => { let lo = 0.004, hi = 0.3; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (sdf(C.clone().addScaledVector(d, m)) < 0) lo = m; else hi = m; } return (lo + hi) / 2; };
  for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { const d = dir(t, p), th = t / NT * 2 * Math.PI, thf = Math.min(th, 2 * Math.PI - th), back = ss(0.9, 1.7, thf);
    const keep = ss(0.42, 0.62, d.y) * (1 - back) + ss(-0.15, 0.15, d.y) * back;   // crown and back of the skull: the real one
    const j = at(t, p), rp = rayR(d); R[j] = rp + (Math.min(rp + 0.004, R[j]) - rp) * keep; }
  blur(R, 2); pole(R);
  noseY = -0.035; mY = -0.064; chinY = -0.11; noseZ = zFront - 0.002;
  // the finished surface, for the short cuts of js/toonhair.js: > 0 outside, face space
  const surf = (f) => { const x = f.x - C.x, y = f.y - C.y, z = f.z - C.z, r = Math.hypot(x, y, z) || 1e-6, a = (Math.atan2(x, z) / (2 * Math.PI) * NT + NT) % NT, b = Math.acos(Math.max(-1, Math.min(1, y / r))) / Math.PI * NP, t0 = Math.floor(a), p0 = Math.min(NP - 1, Math.floor(b)), u = a - t0, w = b - p0;
    return r - ((R[at(t0, p0)] * (1 - u) + R[at(t0 + 1, p0)] * u) * (1 - w) + (R[at(t0, p0 + 1)] * (1 - u) + R[at(t0 + 1, p0 + 1)] * u) * w); };
  // mesh: two poles + rings, in the body mesh's own (skinned) space through the head bone's bind skin
  const Mw = new THREE.Matrix4().multiplyMatrices(body.matrixWorld, body.bindMatrixInverse).multiply(head.matrixWorld).multiply(body.skeleton.boneInverses[iHead]).multiply(body.bindMatrix), Mi = Mw.clone().invert();
  // the ears: a small open shell each side, hinged on the cheek and standing off the skull at the back, merged into this mesh (its folds are painted in the shader)
  const EN = 16, ER = [0, 0.45, 0.8, 1, 0.92], EC = new THREE.Vector3(0, -0.014, -0.096), ek = female ? 0.86 : 1; { let lo = 0.02, hi = 0.12; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (surf(new THREE.Vector3(m, EC.y, EC.z)) < 0) lo = m; else hi = m; } EC.x = lo - 0.001; }   // on the finished surface: on the broad build the ears hung clear of the head
  const n0v = 2 + (NP - 1) * NT, nv = n0v + 2 * ER.length * EN, P = new Float32Array(nv * 3), FA = new Float32Array(nv * 3), put = (i, f) => { f.toArray(FA, i * 3); toW(f).applyMatrix4(Mi).toArray(P, i * 3); };
  put(0, C.clone().addScaledVector(new THREE.Vector3(0, 1, 0), R[at(0, 0)])); put(1, C.clone().addScaledVector(new THREE.Vector3(0, -1, 0), R[at(0, NP)]));
  const ring = (p, t) => 2 + (p - 1) * NT + ((t + NT) % NT);
  for (let p = 1; p < NP; p++) for (let t = 0; t < NT; t++) { const f = C.clone().addScaledVector(dir(t, p), R[at(t, p)]);
    if (f.z > -0.01) { const ny = f.y - noseY, w = Math.exp(-((f.x / 0.0085) ** 2)) * (ny < 0 ? Math.exp(-((ny / 0.0055) ** 2)) : Math.exp(-((ny / 0.024) ** 2)));
      f.z += 0.0105 * w * (ny < 0 ? 1 : 0.45 + 0.55 * Math.exp(-((ny / 0.01) ** 2))); }   // a small straight toon nose
    put(ring(p, t), f); }
  const idx = [];
  for (let t = 0; t < NT; t++) { idx.push(0, ring(1, t), ring(1, t + 1)); idx.push(1, ring(NP - 1, t + 1), ring(NP - 1, t)); }
  for (let p = 1; p < NP - 1; p++) for (let t = 0; t < NT; t++) { const a = ring(p, t), b = ring(p, t + 1), c = ring(p + 1, t), d = ring(p + 1, t + 1); idx.push(a, c, b, b, c, d); }
  for (const [s, sx] of [[0, 1], [1, -1]]) for (let r = 0; r < ER.length; r++) for (let j = 0; j < EN; j++) { const a = j / EN * 2 * Math.PI, i = n0v + (s * ER.length + r) * EN + j, sn = Math.sin(a);
    const b = ER[r] * 0.0145 * ek * Math.cos(a) * (1 + 0.28 * sn), y = ER[r] * 0.0265 * ek * sn, back = 0.5 + 0.5 * b / 0.0145;   // b: towards the back of the head
    const x = r === 4 ? -0.008 : (0.002 + 0.0115 * back) * ek - (r === 0 ? 0.005 : r === 1 ? 0.004 : r === 2 ? 0 : 0.001);
    put(i, new THREE.Vector3(sx * (EC.x + x), EC.y + y, EC.z - b - 0.2 * y));
    if (r < ER.length - 1) { const j2 = (j + 1) % EN - j, A = i, B = i + j2, C1 = i + EN, D = C1 + j2; if (sx > 0) idx.push(A, C1, B, B, C1, D); else idx.push(A, B, C1, B, D, C1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aFace', new THREE.BufferAttribute(FA, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  { const i0 = ring(NP >> 1, 0), n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, i0), p0 = new THREE.Vector3().fromBufferAttribute(g.attributes.position, i0).applyMatrix4(Mw), q0 = p0.clone().add(n0.clone().transformDirection(Mw)), cw = toW(C);
    if (q0.distanceTo(cw) < p0.distanceTo(cw)) { for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; } g.setIndex(idx); g.computeVertexNormals(); } }
  { const N = g.attributes.normal, cm = toW(C).applyMatrix4(Mi), nn = new THREE.Vector3(), rd = new THREE.Vector3(), low = (q) => ss(-0.115, -0.09, q);   // the normals of the skull lean on a plain ball: one clean shadow edge down the face, no islands in the dips of the temple and cheek
    for (let i = 2; i < n0v; i++) { nn.fromBufferAttribute(N, i); rd.fromArray(P, i * 3).sub(cm).normalize(); nn.lerp(rd, 0.62 * low(FA[i * 3 + 1])).normalize(); N.setXYZ(i, nn.x, nn.y, nn.z); } }
  const SI = new Uint16Array(nv * 4), SW = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) { SI[i * 4] = iHead; SW[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  bg.setAttribute('aHead', new THREE.BufferAttribute(AH, 1));   // the source body: every clone and LOD carries it
  g.userData.surf = surf; g.userData.face = new THREE.Vector4(mY, noseY, chinY, noseZ); g.userData.ear = new THREE.Vector4(EC.x, EC.y, EC.z, ek);
  return g;
}
const heads = {};
export function faceFrameOf(root) {   // eye mid point (world) and the scale to face space (62 mm between the eyes), from the bind pose
  let eyes = null; root.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'eyes') eyes = o; }); if (!eyes) return null;
  root.updateMatrixWorld(true); eyes.skeleton.update(); const v = new THREE.Vector3(), W = [], eb = new THREE.Box3();
  for (let i = 0; i < eyes.geometry.attributes.position.count; i++) { eyes.getVertexPosition(i, v).applyMatrix4(eyes.matrixWorld); W.push(v.clone()); eb.expandByPoint(v); }
  const midX = (eb.min.x + eb.max.x) / 2, b0 = new THREE.Box3(), b1 = new THREE.Box3(); for (const p of W) (p.x < midX ? b0 : b1).expandByPoint(p);
  const c0 = b0.getCenter(new THREE.Vector3()), c1 = b1.getCenter(new THREE.Vector3());
  return { E: c0.clone().add(c1).multiplyScalar(0.5), k: 0.031 / Math.max(c0.distanceTo(c1) / 2, 1e-4) };
}
export function toonHeadOf(kind, root) { if (!(kind in heads)) heads[kind] = ownRandom(() => buildToonHead(kind, root)); return heads[kind]; }
function ownRandom(fn) { const R = Math.random; let s = 0x70011ead; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = R; } }

// The drawn face. f: face space; uTF = (mouth y, nose y, chin y, nose z); uTP = (female, brow shape -1..1, smile 0..1, lid / lip / brow weight -1..1), one set per person; uIris: iris colour.
const FACE_GLSL = `
float chY(float c) { return c - 0.004; }
float tAA(float d, float w) { return 1.0 - smoothstep(-w, w, d); }   // inside (d < 0), one pixel soft
void toonFace(inout vec3 col, vec3 f, vec3 skin) {
  float fem = uTP.x, mY = uTF.x, nY = uTF.y, fr = smoothstep(-0.03, -0.005, f.z);
  vec2 q = f.xy; float px = max(fwidth(q.x), 1e-5);
  // eyes: an almond (upper lid arched high, lower flatter), white, a big iris clipped by the lids, pupil and glint
  { float s = sign(q.x); vec2 e = vec2(abs(q.x) - 0.031, q.y - 0.001); float hw = 0.0195, u = clamp(e.x / hw, -1.0, 1.0);
    float top = 0.0118 * (1.0 + 0.07 * uTP.y) * pow(max(0.0, 1.0 - u * u), 0.7) * (1.0 - 0.18 * u), bot = -0.0068 * (1.0 - u * u) * (1.0 + 0.15 * u);
    float inX = tAA(abs(e.x) - hw, px), inE = inX * tAA(e.y - top, px) * tAA(bot - e.y, px);
    vec3 eye = vec3(0.93, 0.91, 0.87);
    vec2 ic = e - vec2(-0.0012, 0.0012); float ir = length(ic), irR = 0.0090;
    eye = mix(eye, uIris, tAA(ir - irR, px)); eye = mix(eye, uIris * 0.45, tAA(ir - irR, px) * smoothstep(irR * 0.4, irR, ir) * 0.6);
    eye = mix(eye, vec3(0.03, 0.02, 0.02), tAA(ir - irR * 0.42, px));
    eye = mix(eye, vec3(1.0), tAA(length(ic - vec2(0.0028, 0.003)) - 0.0019, px));   // glint
    eye = mix(eye, eye * 0.72, smoothstep(top - 0.004, top, e.y));   // lid shadow on the white
    float lidY = top - (0.155 + 0.05 * uTP.w) * (top - bot) * (0.6 + 0.4 * (1.0 - u * u)), inLid = inE * tAA(lidY - e.y, px);   // a heavy upper lid over the top of the iris (design target)
    eye = mix(eye, skin * 0.86, inLid);
    eye = mix(eye, uIris * 0.25, smoothstep(0.0014, 0.004, px) * 0.6);   // far away the white, iris and pupil share a pixel or two: read as dark eyes, not blank ones
    col = mix(col, eye, inE * fr);
    // upper lid line: thick, sweeping past the outer corner in a small flick (heavier on women); thin lower line on the outer half
    float lw = mix(0.0013, 0.0021, fem), ux = e.x / hw; lw = max(lw, px * 0.7); float flick = smoothstep(0.85, 1.25, ux) * 0.004 * (ux - 0.85);
    float dU = abs(e.y - (mix(top, lidY, 0.92) + flick)) - lw * (1.0 - 0.6 * smoothstep(0.9, 1.35, abs(ux)));
    float lidU = tAA(dU, px) * tAA(abs(e.x) - hw * mix(1.22, 1.32, fem), px) * step(-1.05, ux);
    float lidL = tAA(abs(e.y - bot) - 0.0006, px) * smoothstep(-0.1, 0.6, ux) * inX * 0.8;
    float crease = tAA(abs(e.y - top - 0.0012 * (1.0 - u * u)) - 0.0005, px) * inX * smoothstep(-0.8, 0.0, u) * 0.55;   // lid crease
    col = mix(col, vec3(0.02, 0.01, 0.012), max(lidU, max(lidL, crease)) * fr);
    // brows: thick, dark, a strong arch on women, straighter and heavier on men; taper to the tail
    float bx = (abs(q.x) - 0.030) / 0.023, by = mix(0.0225, 0.0240, fem) - mix(0.0026, 0.0040, fem) * (1.0 + 0.4 * uTP.y) * bx * bx + mix(0.0008, 0.0012, fem) * (1.0 - abs(bx)) - mix(0.0011, 0.0014, fem) * (1.0 + 0.5 * uTP.w) * bx;   // the inner ends sit level with the arch or a little over the tail: open, not a frown
    float bt = mix(0.0040, 0.0027, fem) * (1.0 + 0.2 * uTP.w) * (1.0 - 0.55 * smoothstep(0.1, 1.0, bx)) * smoothstep(-1.15, -0.85, bx);
    float brow = tAA(abs(q.y - by) - bt, px) * tAA(abs(bx) - 1.0, px / 0.023);
    col = mix(col, uBrow, brow * fr); }
  // ears: a bowl in shadow, open to the front, the fold inside the rim, and a line where the ear meets the cheek
  { float ey = (f.y - uEar.y) / uEar.w, eb = (uEar.z - f.z) / uEar.w - 0.2 * ey, side = step(uEar.x - 0.004, abs(f.x)); vec2 e = vec2(eb / 0.0145, ey / 0.0265); float r = length(e), pe = max(fwidth(r), 1e-4), on = side * step(r, 1.12);
    float bowl = length((e - vec2(-0.12, -0.1)) / vec2(0.5, 0.46)) - 1.0; lkS = max(lkS, tAA(bowl, pe * 2.0) * on);
    float rim = tAA(abs(length((e - vec2(-0.05, 0.02)) / vec2(0.72, 0.76)) - 1.0) - 0.09, pe) * step(-0.35, e.y) * smoothstep(-0.75, -0.5, e.x);
    float hinge = tAA(abs(e.x + 0.92 - 0.25 * e.y * e.y) - 0.07, pe) * step(abs(e.y), 0.5);
    col = mix(col, skin * vec3(0.36, 0.22, 0.22), max(rim, hinge) * on * (1.0 - smoothstep(0.0025, 0.005, px)) * 0.85); }
  // nose: a shadow stroke down the right side and a short curve under the tip
  { float hN = clamp((q.y - nY) / 0.03, 0.0, 1.0); lkS = max(lkS, tAA(abs(q.x - mix(0.0052, 0.0030, hN)) - mix(0.0042, 0.0004, hN), px) * step(nY, q.y) * step(q.y, nY + 0.03) * fr * uLook);   // the side of the nose: a wedge of shadow
    float tip = tAA(abs(length(vec2(q.x * 0.8, q.y - nY - 0.004)) - 0.0075) - 0.0006, px) * step(q.y, nY + 0.0) * step(abs(q.x), 0.0085);
    col = mix(col, skin * vec3(0.42, 0.26, 0.25), tip * 0.9 * fr); }
  // lips: full, a cupid's bow on the upper, a fuller lower lip, a darker line between and an outline
  { float lx = q.x / (mix(0.022, 0.0205, fem) * (1.0 + 0.07 * uTP.y)); mY += (0.0014 + 0.0018 * uTP.z) * min(lx * lx, 1.2) - 0.0008;   // the corners turn up a touch
    float b1 = abs(q.x) / 0.004 - 1.0, b2 = q.x / 0.0022;   // squared by hand: pow() of a negative number is undefined and some phone drivers return NaN
    float up = step(mY, q.y), bow = 0.0016 * exp(-b1 * b1 * 2.0) - 0.0012 * exp(-b2 * b2);
    float hu = mix(0.0062, 0.0075, fem) * (1.0 + 0.14 * uTP.w) * pow(max(0.0, 1.0 - lx * lx), 0.55) + bow, hl = mix(0.0074, 0.0092, fem) * pow(max(0.0, 1.0 - lx * lx), 0.65);
    float dy = q.y - mY, inL = tAA(abs(lx) - 1.0, px / 0.024) * (up > 0.5 ? tAA(dy - hu, px) : tAA(-dy - hl, px));
    vec3 lc = mix(skin * vec3(0.72, 0.46, 0.43), mix(skin * vec3(0.78, 0.26, 0.28), vec3(0.42, 0.05, 0.08), 0.4), fem);
    lc = mix(lc, lc * 1.25 + 0.04, tAA(abs(dy + 0.0042) - 0.0009 * (1.0 - lx * lx * 4.0), px) * step(abs(lx), 0.5) * fem);   // a shine on the lower lip
    lc = mix(lc, lc * 0.7, step(0.0, dy));   // the upper lip in shade
    col = mix(col, lc, inL * fr);
    float edge = tAA(abs(up > 0.5 ? dy - hu : -dy - hl) - 0.0005, px) * tAA(abs(lx) - 1.02, px / 0.024) * 0.3;
    float seam = tAA(abs(dy) - 0.0007 * (1.0 - lx * lx), px) * tAA(abs(lx) - 1.04, px / 0.024);
    col = mix(col, vec3(0.13, 0.05, 0.05), max(edge, seam) * fr);
    float chin = tAA(abs(length(vec2(q.x / 1.6, q.y - mY + 0.02)) - 0.006) - 0.0005, px) * step(q.y, mY - 0.017) * step(abs(q.x), 0.008) * 0.35;   // a short line under the lower lip
    col = mix(col, skin * 0.55, chin * fr); }
  // painted shadows: what the hair throws on the forehead, and the neck under the chin
  { float hd = hairIn(f + vec3(0.003, 0.0085, 0.0), uCut), pw = max(fwidth(hd), 1e-5); lkS = max(lkS, smoothstep(-pw, pw, hd) * step(-0.03, f.y));
    float jl = f.y - (chY(uTF.z)) - 0.45 * max(0.0, -0.02 - f.z); lkS = max(lkS, tAA(jl, px)); }
}`;

// per person: the head in the skin tone, drawn face; the realistic head is cut from the body (uHeadCut) and its ink, eyes, lashes, teeth hidden
export function attachToonHead(inner, geo, skin, { female = false, seed = 0, kind = '', iris = null, brow = null, cut = null } = {}) {
  if (!geo) return null; let body = null; inner.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'body') body = o; }); if (!body) return null;
  return ownRandom(() => {
    const m = new THREE.MeshStandardMaterial({ name: 'toonhead', roughness: 0.6, metalness: 0 }); m.color.copy(skin);
    const u = { uCut: { value: cut || new THREE.Vector4(0, 0, 0, 1) }, uTF: { value: geo.userData.face }, uEar: { value: geo.userData.ear }, uTP: { value: new THREE.Vector4(female ? 1 : 0, ...[0x9e3779b1, 0x85ebca6b, 0xc2b2ae35].map((k, i) => { const h = (Math.imul((seed >>> 0) ^ (seed >>> 13), k) >>> 8 & 1023) / 1023; return i === 1 ? h : h * 2 - 1; })) },
      uIris: { value: iris ? iris.clone() : new THREE.Color(0.24, 0.13, 0.06) }, uBrow: { value: brow ? new THREE.Color(Math.min(brow.r, skin.r * 0.42), Math.min(brow.g, skin.g * 0.36), Math.min(brow.b, skin.b * 0.36)) : skin.clone().multiplyScalar(0.18) } };
    Object.defineProperty(m, 'visible', { get: () => LOOK.value > 0.5, set() {}, configurable: true });
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u); giPatch(sh); lookPatch(sh, 'skin');
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFace; varying vec3 vTF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTF = aFace;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTF; uniform vec4 uTF, uTP, uEar, uCut; uniform vec3 uIris, uBrow;\n' + HAIR_EDGE + FACE_GLSL)
        .replace('#include <metalnessmap_fragment>', 'toonFace(diffuseColor.rgb, vTF, diffuse);\n#include <metalnessmap_fragment>'); };
    m.customProgramCacheKey = () => 'toonhead4';
    const sm = new THREE.SkinnedMesh(geo, m); sm.name = 'toonhead'; sm.position.copy(body.position); sm.quaternion.copy(body.quaternion); sm.scale.copy(body.scale);
    sm.bindMode = body.bindMode; body.parent.add(sm); sm.bind(body.skeleton, body.bindMatrix); sm.frustumCulled = false; sm.castShadow = body.castShadow;
    if (body.material.userData.uHeadCut) body.material.userData.uHeadCut.value = female || /heavy/.test(kind) ? 1 : 0.6;   // how low the cut goes: women's slim drawn neck needs more of the old jaw gone, men keep the real nape
    inner.traverse(o => { const mm = o.material; if (!o.isMesh || !mm || Array.isArray(mm)) return; if (['eyes', 'eyelashes', 'brows', 'teeth', 'tongue'].includes(mm.name)) Object.defineProperty(mm, 'visible', { get: () => LOOK.value <= 0.5, set() {}, configurable: true }); });
    return sm;
  });
}
