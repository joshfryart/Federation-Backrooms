// Solid sculpted toon hair for the cel + TV set look (crew design target, Dec 20): one smooth shell over the head instead of the hair cards,
// shaped from them. A radial height field around the centre of the head (azimuth x polar angle): where the cards are, the shell sits on their
// outer envelope (smoothed); elsewhere it tucks just under the scalp, so the hairline is where shell and skin meet. Male bodies get a little
// lift over the front of the crown (the pompadour of the target). Built once per body kind on the bind pose, skinned to the head bone of the
// hair mesh, so every clone carries it. The cards stay for the classic look (LOOK.value 0); the shell shows in cel + TV set.
import * as THREE from 'three';
import { LOOK, lookPatch, HAIR_EDGE } from './look.js';
import { giPatch } from './gi.js';
import { faceFrameOf } from './toonhead.js';

const NT = 48, NP = 30, PHI_MAX = 2.25;   // azimuth columns, polar rows (pole excluded), lowest polar angle (rad from straight up)

function buildHairShell(kind, root) {
  let hair = null, body = null;
  root.traverse(o => { if (!o.isSkinnedMesh) return; const n = o.material?.name || ''; if (n === 'hair') hair = o; else if (n === 'body') body = o; });
  if (!hair || !body) return null;
  root.updateMatrixWorld(true); hair.skeleton.update(); body.skeleton.update();
  const v = new THREE.Vector3(), hp = hair.geometry.attributes.position, hn = hp.count, HW = new Float32Array(hn * 3), box = new THREE.Box3();
  for (let i = 0; i < hn; i++) { hair.getVertexPosition(i, v).applyMatrix4(hair.matrixWorld); v.toArray(HW, i * 3); box.expandByPoint(v); }
  const iHead = body.skeleton.bones.findIndex(b => b.name === 'Head'); if (iHead < 0) return null;
  const neck = body.skeleton.bones.find(b => b.name === 'neck_01'), head = body.skeleton.bones[iHead];
  const hb = head.getWorldPosition(new THREE.Vector3()), nb = neck ? neck.getWorldPosition(new THREE.Vector3()) : hb.clone().setY(hb.y - 0.1);
  const u = Math.max(0.6, Math.min(1.6, (box.max.y - nb.y) / 0.26));   // ~1 for an average head (top of the hair to the neck joint)
  const c = new THREE.Vector3((box.min.x + box.max.x) / 2, box.max.y - (box.max.z - box.min.z) * 0.5, (box.min.z + box.max.z) / 2 - (box.max.z - box.min.z) * 0.05);
  const bin = (p) => { const d = p.clone().sub(c), r = d.length(); if (r < 1e-4) return null; d.divideScalar(r);
    const phi = Math.acos(Math.max(-1, Math.min(1, d.y))); if (phi > PHI_MAX + PHI_MAX / NP * 0.5) return null;
    const th = Math.atan2(d.x, d.z); return { t: ((Math.round(th / (2 * Math.PI) * NT) % NT) + NT) % NT, p: Math.round(phi / PHI_MAX * NP), r }; };
  const F = (NP + 1) * NT, RH = new Float32Array(F), RS = new Float32Array(F), at = (t, p) => p * NT + (((t % NT) + NT) % NT);
  const rr = []; for (let i = 0; i < hn; i++) rr.push(v.fromArray(HW, i * 3).distanceTo(c)); const med = rr.slice().sort((a, b) => a - b)[rr.length >> 1] || 0.1;
  for (let i = 0; i < hn; i++) { if (rr[i] > med * 1.45) continue; const b = bin(v.fromArray(HW, i * 3)); if (b) RH[at(b.t, b.p)] = Math.max(RH[at(b.t, b.p)], b.r); }   // stray card vertices out
  // scalp: body vertices carried mostly by the head
  const bg = body.geometry, si = bg.attributes.skinIndex, sw = bg.attributes.skinWeight;
  const under = body.skeleton.bones.map(b => { for (let q = b; q; q = q.parent) if (q === head) return true; return false; });
  for (let i = 0; i < bg.attributes.position.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (under[si.getComponent(i, k)]) w += sw.getComponent(i, k); if (w < 0.5) continue;
    const b = bin(body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld)); if (b) RS[at(b.t, b.p)] = Math.max(RS[at(b.t, b.p)], b.r);
  }
  const fill = (A) => { for (let it = 0; it < 40; it++) { let holes = 0; const B = A.slice();
    for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { if (A[at(t, p)]) continue; let s = 0, n = 0;
      for (const [dt, dp] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const pp = p + dp; if (pp < 0 || pp > NP) continue; const x = A[at(t + dt, pp)]; if (x) { s += x; n++; } }
      if (n) B[at(t, p)] = s / n; else holes++; } A.set(B); if (!holes) break; } };
  const blur = (A, n = 1) => { for (let it = 0; it < n; it++) { const B = A.slice();
    for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { let s = A[at(t, p)] * 2, k = 2;
      for (const [dt, dp] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const pp = p + dp; if (pp < 0 || pp > NP) continue; s += A[at(t + dt, pp)]; k++; } B[at(t, p)] = s / k; } A.set(B); } };
  // where the cards are: occupied bins, closed (dilate twice, erode once) so the gaps between cards fill in
  let M = new Float32Array(F); for (let i = 0; i < F; i++) M[i] = RH[i] ? 1 : 0;
  const morph = (A, grow) => { const B = A.slice(); for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { let m = A[at(t, p)];
    for (const [dt, dp] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const pp = p + dp; if (pp < 0 || pp > NP) continue; m = grow ? Math.max(m, A[at(t + dt, pp)]) : Math.min(m, A[at(t + dt, pp)]); } B[at(t, p)] = m; } return B; };
  M = morph(morph(M, true), true); M = morph(M, false);
  for (let p = 0; p <= NP; p++) { const ph = p / NP * PHI_MAX, top = 1 - Math.min(1, Math.max(0, (ph - 0.85) / 0.35)); for (let t = 0; t < NT; t++) M[at(t, p)] = Math.max(M[at(t, p)], top); }   // the crown is always hair (no gaps where the cards part)
  for (let t = 0; t < NT; t++) M[at(t, 0)] = M[at(t, 1)] = Math.max(M[at(t, 0)], M[at(t, 1)]);
  fill(RS); for (let i = 0; i < F; i++) if (!RS[i]) RS[i] = 0.09 * u;
  fill(RH); for (let i = 0; i < F; i++) if (!RH[i]) RH[i] = RS[i];
  blur(RH, 10); blur(RS, 3); blur(M, 1);
  for (const A of [RH, RS, M]) { let a = 0; for (let t = 0; t < NT; t++) a += A[at(t, 0)]; for (let t = 0; t < NT; t++) A[at(t, 0)] = a / NT; }   // one value at the pole
  // the target's cuts (Dec 20, second pass): men a tall dark pompadour over short back and sides; women long hair with a fringe to the brows,
  // falling past the shoulders from beside the cheeks. The hairline is set in face space (js/toonhead.js faceFrameOf: metres, 0 = eye line,
  // the brows at ~0.022), so it lands on the drawn toon face the same way on every body kind. thf: angle from the front (0) round to the back (pi).
  const male = /crew_m|crew_heavy/.test(kind), R = new Float32Array(F), SM = new Float32Array(F), QF = new Float32Array(F), ff = faceFrameOf(root);
  const ss = (a, b, x) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  const lerpT = (T, x) => { for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [x0, y0] = T[i - 1], [x1, y1] = T[i], q = (x - x0) / (x1 - x0); return y0 + (y1 - y0) * q; } return T[T.length - 1][1]; };
  // HL: the hairline the shape follows; HG: how far down the shell itself reaches. It goes past the hairline, and the shader cuts the locks out of it (js/look.js HAIR_EDGE).
  const HG = male ? [[0, 0.036], [0.6, 0.026], [0.85, 0], [1, -0.038], [1.35, -0.038], [1.5, -0.004], [1.85, -0.004], [2.1, -0.09], [Math.PI, -0.09]] : [[0, 0.004], [0.45, 0.002], [0.62, -0.32], [Math.PI, -0.32]];
  const HL = male ? [[0, 0.054], [0.45, 0.056], [0.8, 0.038], [1.05, 0.018], [1.35, 0.012], [1.75, -0.03], [2.3, -0.07], [Math.PI, -0.08]]
    : [[0, 0.038], [0.55, 0.039], [0.7, 0.028], [0.86, -0.32], [Math.PI, -0.32]];
  const dirW = (t, p) => { const th = t / NT * 2 * Math.PI, ph = p / NP * PHI_MAX; return new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)); };
  const fyOf = (t, p, r) => ff ? (c.y + dirW(t, p).y * r - ff.E.y) * ff.k : 0.12 - p / NP * 0.25;
  for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { const i = at(t, p), th = t / NT * 2 * Math.PI;
    const thf = Math.min(Math.abs(th), Math.abs(th - 2 * Math.PI)), fy = fyOf(t, p, RS[i]), ts = th > Math.PI ? th - 2 * Math.PI : th;
    const hl = lerpT(HL, thf) + (male ? 0 : 0.011 * Math.max(-1, Math.min(1, ts / 0.55)) * (1 - ss(0.5, 0.7, thf)));   // women: the fringe swept to one side
    const hg = lerpT(HG, thf), sm = ss(hg - 0.006, hg + 0.006, fy);
    let out = RS[i] + (male ? 0.007 : 0.011) * u;
    if (male) { const sp = c.clone().addScaledVector(dirW(t, p), RS[i]).sub(ff ? ff.E : c).multiplyScalar(ff ? ff.k : 1);   // the scalp point in face space
      const q = Math.exp(-((sp.x / 0.052) ** 2) - (((sp.y - 0.094) / 0.04) ** 2) - (((sp.z - 0.002) / 0.05) ** 2));   // the pompadour: one rounded mass over the front-top
      QF[i] = q * ss(hl, hl + 0.03, fy) * sm;
      out += -0.002 * u * (1 - ss(hl, hl + 0.016, fy)) + 0.056 * u * q * ss(hl, hl + 0.02, fy) + 0.006 * u * ss(0.05, 0.095, fy) * (1 - ss(1.3, 2.3, thf));   // thin at the hairline, then a tall quiff   // rising steeply from a clean hairline
    } else { const sd = ss(0.75, 1.1, thf); out += 0.013 * u * sd * ss(0.03, -0.07, fy) + 0.004 * u * (1 - sd) + 0.004 * u * ss(0.07, 0.11, fy); }   // fuller towards the ends; the fringe stands off the brow
    SM[i] = sm; R[i] = (RS[i] - 0.007 * u) + (out - (RS[i] - 0.007 * u)) * sm; }
  blur(R, 2);
  if (!male) for (let t = 0; t < NT; t++) for (let p = 2; p <= NP; p++) {   // long hair hangs straight down from the widest point (no hugging the neck)
    const i = at(t, p), j = at(t, p - 1), ph = p / NP * PHI_MAX, pj = (p - 1) / NP * PHI_MAX; if (ph < 1.35 || SM[i] < 0.02) continue;
    const hang = R[j] * Math.sin(pj) / Math.max(0.2, Math.sin(ph)); R[i] = Math.max(R[i], R[i] + (Math.min(hang, R[j] * 1.25) - R[i]) * SM[i]); }
  // mesh: pole + NP rings of NT, positions in the hair mesh's own (quantised, skinned) space through the head bone's bind skin
  const bi = hair.skeleton.bones.findIndex(b => b.name === 'Head'); if (bi < 0) return null;
  const Mw = new THREE.Matrix4().multiplyMatrices(hair.matrixWorld, hair.bindMatrixInverse).multiply(hair.skeleton.bones[bi].matrixWorld).multiply(hair.skeleton.boneInverses[bi]).multiply(hair.bindMatrix), Mi = Mw.clone().invert();
  const NX = male ? 0 : 9, NR = NP + NX, drop = 0.026 * u;   // women: extra rings below the shell, hanging straight down to the shoulders
  const nv = 1 + NR * NT, P = new Float32Array(nv * 3), FP = new Float32Array(nv * 3), toFace = (w, i) => { if (ff) v.copy(w).sub(ff.E).multiplyScalar(ff.k).toArray(FP, i * 3); }, dir = (t, p) => { const th = t / NT * 2 * Math.PI, ph = p / NP * PHI_MAX; return new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)); };
  let r0 = 0; for (let t = 0; t < NT; t++) r0 += R[at(t, 0)]; r0 /= NT;
  { const w = c.clone().addScaledVector(new THREE.Vector3(0, 1, 0), r0); toFace(w, 0); w.applyMatrix4(Mi).toArray(P, 0); }
  for (let p = 1; p <= NR; p++) for (let t = 0; t < NT; t++) { const q = Math.min(p, NP), w = c.clone().addScaledVector(dir(t, q), R[at(t, q)]); if (male) { const qf = QF[at(t, q)]; w.z += 0.03 * u * qf; w.y += 0.012 * u * qf; }   // the quiff rolls forward over the brow
    w.y -= (p - q) * drop * (0.6 + 0.4 * SM[at(t, NP)]);
    toFace(w, 1 + (p - 1) * NT + t); w.applyMatrix4(Mi).toArray(P, (1 + (p - 1) * NT + t) * 3); }
  const idx = [], ring = (p, t) => 1 + (p - 1) * NT + ((t + NT) % NT);
  for (let t = 0; t < NT; t++) idx.push(0, ring(1, t), ring(1, t + 1));
  const sm = (t, p) => SM[at(t, Math.min(p, NP))] * (p > NP ? (SM[at(t, NP)] > 0.5 ? 1 : 0) : 1);
  for (let p = 1; p < NR; p++) for (let t = 0; t < NT; t++) { if (Math.max(sm(t, p), sm(t + 1, p), sm(t, p + 1), sm(t + 1, p + 1)) < 0.02) continue;   // no shell over the face: it poked through the eye sockets and cheeks
    const a = ring(p, t), b = ring(p, t + 1), cc = ring(p + 1, t), d = ring(p + 1, t + 1); idx.push(a, cc, b, b, cc, d); }
  const HA = new Float32Array(nv * 3); HA[0] = 1; HA[2] = 0;
  for (let p = 1; p <= NR; p++) for (let t = 0; t < NT; t++) { const j = 1 + (p - 1) * NT + t; HA[j * 3] = sm(t, p); HA[j * 3 + 1] = t / NT; HA[j * 3 + 2] = Math.min(p, NP) / NP * PHI_MAX + Math.max(0, p - NP) * 0.12; }
  const g = new THREE.BufferGeometry(); g.userData.male = male; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aHair', new THREE.BufferAttribute(HA, 3)); g.setAttribute('aFace', new THREE.BufferAttribute(FP, 3)); g.setIndex(idx);
  // winding: make the triangles face out (the mesh space may be mirrored / z-up)
  g.computeVertexNormals(); { const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, ring(NP >> 2, NT >> 1)), p0 = new THREE.Vector3().fromBufferAttribute(g.attributes.position, ring(NP >> 2, NT >> 1)).applyMatrix4(Mw), q0 = p0.clone().add(n0.clone().transformDirection(Mw));
    if (q0.distanceTo(c) < p0.distanceTo(c)) { for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; } g.setIndex(idx); g.computeVertexNormals(); } }
  const SI = new Uint16Array(nv * 4), SW = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) { SI[i * 4] = bi; SW[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  return g;
}
// The shell's geometry per body kind (built once, on the source's bind pose). Made on a private random stream, like the ink hulls (js/ink.js):
// three draws Math.random for uuids, and a seeded run's page stream must stay exactly what it was without the shell.
const shells = {};
export function hairShellOf(kind, root) { if (!(kind in shells)) shells[kind] = ownRandom(() => buildHairShell(kind, root)); return shells[kind]; }
// per person: a skinned shell on the clone's hair skeleton, in the hair colour; the cards hide while it shows (cel + TV set), and the other way round
export function attachHairShell(inner, geo, rgb, cut) {
  if (!geo) return null; let hair = null; inner.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'hair') hair = o; }); if (!hair) return null;
  return ownRandom(() => {
    const m = new THREE.MeshStandardMaterial({ name: 'hairshell', roughness: 0.45, metalness: 0 }); hairShellLook(m, rgb, cut);
    Object.defineProperty(hair.material, 'visible', { get: () => LOOK.value <= 0.5, set() {}, configurable: true });
    const sm = new THREE.SkinnedMesh(geo, m); sm.name = 'hairshell'; sm.position.copy(hair.position); sm.quaternion.copy(hair.quaternion); sm.scale.copy(hair.scale);
    sm.bindMode = hair.bindMode; hair.parent.add(sm); sm.bind(hair.skeleton, hair.bindMatrix); sm.frustumCulled = false; sm.castShadow = hair.castShadow;
    return sm;
  });
}
function ownRandom(fn) { const R = Math.random; let s = 0x7a11ce; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = R; } }

// the cut, per person: (part angle, hairline height at the part, lowest y, 1 = short). Women: a full fringe, a centre part or a side part, long or bobbed
const CUTS = [[0.62, 0.05], [0, 0.066], [0.34, 0.07], [-0.34, 0.07], [-0.62, 0.05]];
export function hairCutOf(kind, seed = 0) {
  if (/crew_m|crew_heavy/.test(kind)) return new THREE.Vector4(0, 0, 0, 1);
  const h = Math.imul((seed >>> 0) ^ 0x5bd1e995, 2654435761) >>> 0, c = CUTS[h % CUTS.length]; return new THREE.Vector4(c[0], c[1], (h >>> 12) % 5 < 2 ? -0.1 : -0.17, 0);
}
// per person: the shell in the hair colour, in flat tones with one hard shine across the crown; the cards hide while it shows
function hairShellLook(m, rgb, cut) {
  m.side = THREE.DoubleSide;   // the inside of the long hair shows beside the face
  m.color.setRGB(Math.min(1, rgb[0] * 0.3), Math.min(1, rgb[1] * 0.2), Math.min(1, rgb[2] * 0.13)); m.roughness = 0.5;   // the card multipliers sit on a dark hair texture
  Object.defineProperty(m, 'visible', { get: () => LOOK.value > 0.5, set() {}, configurable: true });
  m.onBeforeCompile = (sh) => { giPatch(sh); lookPatch(sh, 'hair'); sh.uniforms.uCut = { value: cut };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aHair, aFace; varying vec3 vH, vHF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aHair; vHF = aFace;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vH, vHF; uniform vec4 uCut;\n' + HAIR_EDGE)
      .replace('#include <clipping_planes_fragment>', `float hIn = hairIn(vHF, uCut); if (hIn < 0.0 || vH.x < 0.5) discard;   // the fringe, the sides and the ends in locks
      #include <clipping_planes_fragment>`)
      .replace('#include <metalnessmap_fragment>', `{ float a = hrAng(vHF), b = abs(a), px = max(fwidth(vHF.x) + fwidth(vHF.y), 1e-5), L = 0.0, sh2 = 0.0;
        if (uCut.w < 0.5) {   // a few drawn strokes: up from the gaps between the fringe locks, and long ones down the sides
          float d = a - uCut.x, u = abs(d) * 3.3 + 0.12 - hIn * 5.0, g = abs(fract(u + 0.5) - 0.5) / 3.3 * 0.1;
          L = (1.0 - smoothstep(0.0, px, g - 0.0011 * (1.0 - hIn / 0.03))) * step(hIn, 0.03) * step(0.0, vHF.y) * step(b, 0.8);
          float s = abs(b - 1.12 - 0.05 * sin(vHF.y * 26.0)) * 0.1, s2 = abs(b - 1.6 + 0.05 * sin(vHF.y * 22.0)) * 0.1, dn = smoothstep(0.03, -0.12, vHF.y);
          L = max(L, (1.0 - smoothstep(0.0, px, min(s, s2 + 0.0004) - 0.0012 * dn)) * step(0.01, dn)); }
        else { float u = a * 2.3 + 0.45 + hIn * 3.0, g = abs(fract(u + 0.5) - 0.5) / 2.3 * 0.1; L = (1.0 - smoothstep(0.0, px, g - 0.0011 * (1.0 - hIn / 0.045))) * step(hIn, 0.045) * step(b, 0.8); }
        L *= 1.0 - smoothstep(0.0012, 0.003, px);
        float ew = max(fwidth(hIn), 1e-5); L = max(L, (1.0 - smoothstep(0.8, 1.7, hIn / ew)) * (1.0 - smoothstep(0.002, 0.004, px)) * 1.3);   // an ink line along the cut edge: hair and skin are often close in colour and lie almost on each other, so the outline pass finds nothing there
        diffuseColor.rgb *= mix(1.0, 0.5, L * uLook);
        if (!gl_FrontFacing) lkS = 1.0; }
      #include <metalnessmap_fragment>`)
      .replace('#include <opaque_fragment>', `if (gl_FrontFacing) { float a = hrAng(vHF), z = 0.03 * abs(fract(a * 3.1) - 0.5) + 0.016 * abs(fract(a * 7.3 + 0.2) - 0.5), y = normal.y + z, w = clamp(fwidth(y), 0.004, 0.05);
        float sb = smoothstep(0.62 - w, 0.62 + w, y) * smoothstep(0.735 + w, 0.735 - w, y + 2.0 * z) * smoothstep(0.1, 0.14, normal.z);
        outgoingLight += (outgoingLight * 0.55 + 0.03) * sb * uLook; }   // the shine: one hard-edged zigzag band across the crown
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'hairshell3'; m.needsUpdate = true;
}
