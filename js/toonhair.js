// Solid sculpted toon hair for the cel + TV set look (crew design target, Dec 20): one smooth shell over the head instead of the hair cards,
// shaped from them. A radial height field around the centre of the head (azimuth x polar angle): where the cards are, the shell sits on their
// outer envelope (smoothed); elsewhere it tucks just under the scalp, so the hairline is where shell and skin meet. Male bodies get a little
// lift on the crown. On that shell sit the big 80s / 90s anime shapes (HAIRDOS below): solid cone locks, fins, rolls and puffs merged into the same mesh, or the shell itself
// blown up into an afro, a flat top or a beehive. Every hairdo is built once per body kind on the bind pose, skinned to the head bone of the hair mesh, so every clone carries it. The cards stay for the classic look (LOOK.value 0); the shell shows in cel + TV set.
import * as THREE from 'three';
import { LOOK, lookPatch, HAIR_EDGE } from './look.js';
import { giPatch } from './gi.js';
import { faceFrameOf, toonHeadOf } from './toonhead.js';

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
  const F = (NP + 1) * NT, RH = new Float32Array(F), RS0 = new Float32Array(F), RE = new Float32Array(F), ff = faceFrameOf(root), at = (t, p) => p * NT + (((t % NT) + NT) % NT);
  const rr = []; for (let i = 0; i < hn; i++) rr.push(v.fromArray(HW, i * 3).distanceTo(c)); const med = rr.slice().sort((a, b) => a - b)[rr.length >> 1] || 0.1;
  for (let i = 0; i < hn; i++) { if (rr[i] > med * 1.45) continue; const b = bin(v.fromArray(HW, i * 3)); if (b) RH[at(b.t, b.p)] = Math.max(RH[at(b.t, b.p)], b.r); }   // stray card vertices out
  // scalp: body vertices carried mostly by the head
  const bg = body.geometry, si = bg.attributes.skinIndex, sw = bg.attributes.skinWeight;
  const under = body.skeleton.bones.map(b => { for (let q = b; q; q = q.parent) if (q === head) return true; return false; });
  for (let i = 0; i < bg.attributes.position.count; i++) {
    let w = 0; for (let k = 0; k < 4; k++) if (under[si.getComponent(i, k)]) w += sw.getComponent(i, k); if (w < 0.5) continue;
    const b = bin(body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld)); if (b) RS0[at(b.t, b.p)] = Math.max(RS0[at(b.t, b.p)], b.r); else continue;
    if (ff) { v.sub(ff.E).multiplyScalar(ff.k); if (Math.abs(v.x) > 0.056 && v.z < -0.03 && v.z > -0.13 && v.y > -0.07 && v.y < 0.035) continue; }   // the same scalp without its ears, for the short cuts (with them the hair stood off the temples like a bowl)
    RE[at(b.t, b.p)] = Math.max(RE[at(b.t, b.p)], b.r);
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
  fill(RS0); for (let i = 0; i < F; i++) if (!RS0[i]) RS0[i] = 0.09 * u;
  fill(RE); for (let i = 0; i < F; i++) RE[i] = Math.min(RE[i] || RS0[i], RS0[i]);
  fill(RH); for (let i = 0; i < F; i++) if (!RH[i]) RH[i] = RS0[i];
  blur(RH, 10); blur(RS0, 3); blur(RE, 3); blur(M, 1);
  for (const A of [RH, RS0, RE, M]) { let a = 0; for (let t = 0; t < NT; t++) a += A[at(t, 0)]; for (let t = 0; t < NT; t++) A[at(t, 0)] = a / NT; }   // one value at the pole
  // the target's cuts (Dec 20, second pass): men short back and sides, height on the crown only (a tall quiff read as a cap visor from the side); women long hair with a fringe to the brows,
  // falling past the shoulders from beside the cheeks. The hairline is set in face space (js/toonhead.js faceFrameOf: metres, 0 = eye line,
  // the brows at ~0.022), so it lands on the drawn toon face the same way on every body kind. thf: angle from the front (0) round to the back (pi).
  
  const ss = (a, b, x) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  const lerpT = (T, x) => { for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [x0, y0] = T[i - 1], [x1, y1] = T[i], q = (x - x0) / (x1 - x0); return y0 + (y1 - y0) * q; } return T[T.length - 1][1]; };
  const dirW = (t, p) => { const th = t / NT * 2 * Math.PI, ph = p / NP * PHI_MAX; return new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)); };
  const fyOf = (t, p, r) => ff ? (c.y + dirW(t, p).y * r - ff.E.y) * ff.k : 0.12 - p / NP * 0.25;
  // short cuts are fitted on the drawn head, which is narrower than the real one at the temples: there the hair stood off like a bowl
  const RT = RE.slice();   // tied hair: on the drawn cheek itself, where the loose locks lie
  { const surf = ff && toonHeadOf(kind, root)?.userData.surf, f = new THREE.Vector3(); if (surf) for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { const d = dirW(t, p), i = at(t, p); let lo = 0.02 * u, hi = 0.25 * u;
    for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; f.copy(c).addScaledVector(d, m).sub(ff.E).multiplyScalar(ff.k); if (surf(f) < 0) lo = m; else hi = m; } RE[i] = Math.min(RE[i] + 0.004 * u, lo); const thf = Math.min(t, NT - t) / NT * 2 * Math.PI; RT[i] = RE[i] + (lo + 0.009 * u - RE[i]) * (1 - ss(1.15, 1.35, thf)) * ss(0.055, 0.035, fyOf(t, p, lo)); } }
  const out = {}; for (const k of [...Object.keys(hairdosOf(kind)), 'flat']) out[k] = shape(k); return out;
  function shape(look) { const DO = HAIRDOS[look] || {}, style = look === 'flat' ? (/crew_m|crew_heavy/.test(kind) ? 1 : 5) : DO.w, puff = DO.field;   // flat: the plain shell, worn under headgear
   const RS = style > 4 ? RT : style > 0 ? RE : RS0;   // one hairdo, on one of the cuts (style numbers: js/look.js HAIR_EDGE); everything above is shared by the cuts of a body kind
  const male = style > 0, R = new Float32Array(F), SM = new Float32Array(F);   // male: any short cut
  // HL: the hairline the shape follows; HG: how far down the shell itself reaches. It goes past the hairline, and the shader cuts the locks out of it (js/look.js HAIR_EDGE).
  const HG = style > 4 ? [[0, 0.026], [0.55, 0.022], [0.7, -0.085], [1.25, -0.085], [1.4, -0.004], [1.85, -0.004], [2.1, -0.09], [Math.PI, -0.09]] : male ? [[0, 0.022], [0.6, 0.012], [0.85, -0.01], [1, -0.038], [1.35, -0.038], [1.5, -0.004], [1.85, -0.004], [2.1, -0.09], [Math.PI, -0.09]] : [[0, 0.004], [0.45, 0.002], [0.62, -0.32], [Math.PI, -0.32]];
  const HL = male ? [[0, 0.054], [0.45, 0.056], [0.8, 0.038], [1.05, 0.018], [1.35, 0.012], [1.75, -0.03], [2.3, -0.07], [Math.PI, -0.08]]
    : [[0, 0.038], [0.55, 0.039], [0.7, 0.028], [0.86, -0.32], [Math.PI, -0.32]];
  for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { const i = at(t, p), th = t / NT * 2 * Math.PI;
    const thf = Math.min(Math.abs(th), Math.abs(th - 2 * Math.PI)), fy = fyOf(t, p, RS[i]), ts = th > Math.PI ? th - 2 * Math.PI : th;
    const hl = lerpT(HL, thf) + (male ? 0 : 0.011 * Math.max(-1, Math.min(1, ts / 0.55)) * (1 - ss(0.5, 0.7, thf)));   // women: the fringe swept to one side
    const hg = lerpT(HG, thf), sm = ss(hg - 0.006, hg + 0.006, fy);
    let out = RS[i] + (male ? 0.006 : 0.011) * u;
    if (male) { const d = dirW(t, p), sx = (c.x + d.x * RS[i] - (ff ? ff.E.x : c.x)) * (ff ? ff.k : 1), top = ss(0.045, 0.1, fy), fr = 1 - ss(1.2, 2.2, thf);   // how far up on the crown, how far to the front
      out -= 0.002 * u * (1 - ss(hl, hl + 0.016, fy));   // thin at the hairline
      if (style === 1) out += u * top * (0.008 + 0.013 * fr * (1 + 0.7 * Math.max(-1, Math.min(1, sx / 0.05))));   // swept: height on the crown only, more on one side of the part
      else if (style === 2) out += u * (-0.0025 + 0.005 * top);   // crew cut: close to the skull, a little flat top
      else if (style === 3) out += u * (0.003 + 0.017 * ss(0.035, 0.085, fy));   // curls: a round cap, bumps below
      else if (style === 4) out += u * (0.003 - 0.007 * ss(0.5, 0.9, thf) * (1 - ss(1.4, 1.7, thf)) * ss(0.06, 0.02, fy) + 0.01 * top + 0.007 * ss(1.5, 2.2, thf) * ss(-0.05, 0.02, fy));   // pixie: full at the back of the crown, short at the nape
      else out += u * (0.001 + 0.013 * ss(0.05, 0.1, fy) * (1 - 0.5 * ss(1.6, 2.4, thf)) + 0.004 * ss(0.5, 0.9, thf) * ss(0.02, 0.06, fy));   // tied back: swept up with some body over the crown and the temples
    } else { const sd = ss(0.75, 1.1, thf); out += 0.013 * u * sd * ss(0.03, -0.07, fy) + 0.004 * u * (1 - sd) + 0.004 * u * ss(0.07, 0.11, fy); }   // fuller towards the ends; the fringe stands off the brow
    SM[i] = sm; R[i] = (RS[i] - 0.007 * u) + (out - (RS[i] - 0.007 * u)) * sm; }
  const rowPh = (t, p) => { const ph = p / NP * PHI_MAX; if (!puff?.edge || p > 14) return ph; const e = puff.edge(t / NT * 2 * Math.PI), n = 7; return p <= n ? e * p / n : e + (14 / NP * PHI_MAX - e) * (p - n) / (14 - n); };   // a crisp edge: one row of vertices sits on it all the way round
  const dirP = (t, p) => { const th = t / NT * 2 * Math.PI, ph = rowPh(t, p); return new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)); };
  if (puff) for (let p = 0; p <= NP; p++) for (let t = 0; t < NT; t++) { const i = at(t, p), th = t / NT * 2 * Math.PI, thf = Math.min(th, 2 * Math.PI - th), fy = fyOf(t, p, RS[i]), g0 = lerpT(puff.from, thf);   // the shell itself blown up, from just above the hairline
    R[i] += Math.max(0, puff.r(dirP(t, p)) * u - R[i]) * ss(g0, g0 + puff.soft, fy); }
  if (!puff?.edge) blur(R, puff ? 1 : 2);
  if (puff?.bump) for (let p = 1; p <= NP; p++) for (let t = 0; t < NT; t++) { const i = at(t, p), th = t / NT * 2 * Math.PI; R[i] += u * SM[i] * puff.bump(th, p / NP * PHI_MAX) * ss(0, 0.05 * u, R[i] - RS[i]); }
  if (style === 3 && !puff) for (let p = 2; p <= NP; p++) for (let t = 0; t < NT; t++) { const i = at(t, p), th = t / NT * 2 * Math.PI, ph = p / NP * PHI_MAX; R[i] += 0.0065 * u * SM[i] * Math.sin(th * 8 + (Math.floor(ph / 0.36) % 2) * Math.PI) * Math.sin(ph / 0.36 * Math.PI) * Math.min(1, Math.sin(ph) * 1.4); }   // rows of curls
  if (style === 4) for (let p = 3; p <= NP; p++) for (let t = 0; t < NT; t++) { const i = at(t, p), th = t / NT * 2 * Math.PI, ph = p / NP * PHI_MAX, w = th * 4 + ph * 5; R[i] += 0.006 * u * SM[i] * ss(0.05, 0.09, fyOf(t, p, RS[i])) * (((w / 6.283) % 1 + 1) % 1 - 0.4); }   // tousled: a few overlapping tufts on the crown
  if (!male) for (let t = 0; t < NT; t++) for (let p = 2; p <= NP; p++) {   // long hair hangs straight down from the widest point (no hugging the neck)
    const i = at(t, p), j = at(t, p - 1), ph = p / NP * PHI_MAX, pj = (p - 1) / NP * PHI_MAX; if (ph < 1.35 || SM[i] < 0.02) continue;
    const hang = R[j] * Math.sin(pj) / Math.max(0.2, Math.sin(ph)); R[i] = Math.max(R[i], R[i] + (Math.min(hang, R[j] * 1.25) - R[i]) * SM[i]); }
  // mesh: pole + NP rings of NT, positions in the hair mesh's own (quantised, skinned) space through the head bone's bind skin
  const bi = hair.skeleton.bones.findIndex(b => b.name === 'Head'); if (bi < 0) return null;
  const Mw = new THREE.Matrix4().multiplyMatrices(hair.matrixWorld, hair.bindMatrixInverse).multiply(hair.skeleton.bones[bi].matrixWorld).multiply(hair.skeleton.boneInverses[bi]).multiply(hair.bindMatrix), Mi = Mw.clone().invert();
  const NX = male ? 0 : look === 'mane' ? 4 : 9, NR = NP + NX, bun = look === 'bun' || look === 'tail' ? { a: 14, b: style === 5 ? 10 : 18 } : null, drop = 0.026 * u * 9 / Math.max(1, NX);   // women: extra rings below the shell, hanging straight down to the shoulders
  const extra = DO.locks ? sculpt(DO.locks, { c, u, R, at, fyOf }) : null, nb0 = extra ? extra.P.length / 3 : 0;
  const n0v = 1 + NR * NT, nLocks = n0v + (bun ? (bun.a + 1) * (bun.b + 1) : 0), nv = nLocks + nb0, P = new Float32Array(nv * 3), FP = new Float32Array(nv * 3), toFace = (w, i) => { if (ff) v.copy(w).sub(ff.E).multiplyScalar(ff.k).toArray(FP, i * 3); }, dir = (t, p) => { const th = t / NT * 2 * Math.PI, ph = rowPh(t, p); return new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)); };
  let r0 = 0; for (let t = 0; t < NT; t++) r0 += R[at(t, 0)]; r0 /= NT;
  { const w = c.clone().addScaledVector(new THREE.Vector3(0, 1, 0), r0); toFace(w, 0); w.applyMatrix4(Mi).toArray(P, 0); }
  for (let p = 1; p <= NR; p++) for (let t = 0; t < NT; t++) { const q = Math.min(p, NP), w = c.clone().addScaledVector(dir(t, q), R[at(t, q)]);
    w.y -= (p - q) * drop * (0.6 + 0.4 * SM[at(t, NP)]);
    toFace(puff ? c.clone().addScaledVector(dir(t, q), Math.min(R[at(t, q)], RS[at(t, q)] + 0.008 * u)) : w, 1 + (p - 1) * NT + t);   // blown up: the hairline is cut where the scalp is, not out on the ball
    w.applyMatrix4(Mi).toArray(P, (1 + (p - 1) * NT + t) * 3); }
  const idx = [], ring = (p, t) => 1 + (p - 1) * NT + ((t + NT) % NT);
  for (let t = 0; t < NT; t++) idx.push(0, ring(1, t), ring(1, t + 1));
  const sm = (t, p) => SM[at(t, Math.min(p, NP))] * (p > NP ? (SM[at(t, NP)] > 0.5 ? 1 : 0) : 1);
  for (let p = 1; p < NR; p++) for (let t = 0; t < NT; t++) { if (Math.max(sm(t, p), sm(t + 1, p), sm(t, p + 1), sm(t + 1, p + 1)) < 0.02) continue;   // no shell over the face: it poked through the eye sockets and cheeks
    const a = ring(p, t), b = ring(p, t + 1), cc = ring(p + 1, t), d = ring(p + 1, t + 1); idx.push(a, cc, b, b, cc, d); }
  const HA = new Float32Array(nv * 3); HA[0] = 1; HA[2] = 0;
  for (let p = 1; p <= NR; p++) for (let t = 0; t < NT; t++) { const j = 1 + (p - 1) * NT + t; HA[j * 3] = sm(t, p); HA[j * 3 + 1] = t / NT; HA[j * 3 + 2] = Math.min(p, NP) / NP * PHI_MAX + Math.max(0, p - NP) * 1.08 / Math.max(1, NX); }
  // the bun sits high on the back of the crown, so it shows over the head from the front; the ponytail springs from the same place and swings out past one side of the neck
  const kp = style === 5 ? 0.14 : 0.62, crownR = R[at(NT / 2, Math.round(kp / PHI_MAX * NP))], knot = c.clone().add(new THREE.Vector3(0, Math.cos(kp), -Math.sin(kp)).multiplyScalar(crownR)), TP = [[0, 0.004, 0.004], [0.01, 0.024, -0.028], [0.04, 0.008, -0.06], [0.078, -0.055, -0.066], [0.09, -0.125, -0.05], [0.104, -0.185, -0.04]].map(q => new THREE.Vector3(...q).multiplyScalar(u).add(knot)), curve = new THREE.CatmullRomCurve3(TP);
  const tied = (s, ph, th) => { if (style === 5) return knot.clone().add(new THREE.Vector3(Math.sin(ph) * Math.sin(th) * 0.052, 0.03 + Math.cos(ph) * 0.041, -0.008 + Math.sin(ph) * Math.cos(th) * 0.045).multiplyScalar(u));
    const q = curve.getPoint(s), d = curve.getTangent(s), e = new THREE.Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize(), f = new THREE.Vector3().crossVectors(d, e), r = u * (0.003 + 0.025 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + 0.9 * Math.pow(s, 0.75))), 0.6)); return q.addScaledVector(e, Math.cos(th) * r).addScaledVector(f, Math.sin(th) * r); };
  if (bun) { const H = Math.PI; for (let y = 0; y <= bun.b; y++) for (let x = 0; x <= bun.a; x++) { const i = n0v + y * (bun.a + 1) + x, ph = y / bun.b * H, th = x / bun.a * 2 * H, w = tied(y / bun.b, ph, th);
    w.applyMatrix4(Mi).toArray(P, i * 3); HA[i * 3] = 1; HA[i * 3 + 1] = x / bun.a; HA[i * 3 + 2] = 10 + y / bun.b;   // over 9: a lock, never cut; aFace is then (1 = takes the streak, one number per lock, 0)
    if (y < bun.b && x < bun.a) { const a = i, b = i + 1, cc = i + bun.a + 1; idx.push(a, cc, b, b, cc, cc + 1); } } }
  if (extra) { for (let i = 0; i < nb0; i++) { const j = nLocks + i; v.fromArray(extra.P, i * 3).applyMatrix4(Mi).toArray(P, j * 3); for (let k = 0; k < 3; k++) { HA[j * 3 + k] = extra.H[i * 3 + k]; FP[j * 3 + k] = extra.F[i * 3 + k]; } } for (const i of extra.I) idx.push(nLocks + i); }
  const g = new THREE.BufferGeometry(); g.userData.male = male; g.userData.w = style; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aHair', new THREE.BufferAttribute(HA, 3)); g.setAttribute('aFace', new THREE.BufferAttribute(FP, 3)); g.setIndex(idx);
  // winding: make the triangles face out (the mesh space may be mirrored / z-up)
  g.computeVertexNormals(); { const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, ring(NP >> 2, NT >> 1)), p0 = new THREE.Vector3().fromBufferAttribute(g.attributes.position, ring(NP >> 2, NT >> 1)).applyMatrix4(Mw), q0 = p0.clone().add(n0.clone().transformDirection(Mw));
    if (q0.distanceTo(c) < p0.distanceTo(c)) { for (let i = 0; i < idx.length; i += 3) { const x = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = x; } g.setIndex(idx); g.computeVertexNormals(); } }
  if (male) { const N = g.attributes.normal, cm = c.clone().applyMatrix4(Mi), a = new THREE.Vector3(), b = new THREE.Vector3(), k = puff?.edge ? 0.12 : puff ? 0.55 : style === 3 ? 0.72 : 0.4; for (let i = 0; i < n0v; i++) { a.fromBufferAttribute(N, i); b.fromArray(P, i * 3).sub(cm).normalize(); a.lerp(b, k).normalize(); N.setXYZ(i, a.x, a.y, a.z); } }   // short cuts are shaded nearly as a ball: one shadow edge, no dark specks between the curls
  const SI = new Uint16Array(nv * 4), SW = new Float32Array(nv * 4); for (let i = 0; i < nv; i++) { SI[i * 4] = bi; SW[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  return g;
  }
}
// ---- the hairdos (Dec 22, 80s / 90s anime silhouettes: told apart across a room). w: the cut whose hairline and paint they use (js/look.js HAIR_EDGE);
// field: the shell blown up to r(direction) from just above the hairline; locks: solid pieces stood on it. Metres on an average head, from its centre: x to the person's left, y up, z to the front.
const EAR_FROM = [[0, 0.056], [0.6, 0.048], [0.95, 0.03], [1.4, 0.012], [1.9, -0.01], [2.3, -0.06], [Math.PI, -0.07]], FRO_FROM = [[0, 0.054], [0.6, 0.042], [0.85, 0.022], [1.15, 0.01], [1.4, 0.006], [1.9, -0.025], [2.3, -0.06], [Math.PI, -0.07]], FT_FROM = [[0, 0.056], [0.7, 0.045], [1.1, 0.028], [1.6, 0.022], [Math.PI, 0]], TOP_FROM = [[0, 0.06], [0.7, 0.056], [1.6, 0.05], [Math.PI, 0.03]];
const ball = (rad, oy, oz) => (d) => { const b = d.y * oy + d.z * oz; return b + Math.sqrt(Math.max(0, b * b - oy * oy - oz * oz + rad * rad)); };
// a cloud: balls all round a centre, the shell on their outer envelope, tucked in underneath
const cloud = (rad, lobe, n, oy, oz) => { const C = []; for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.75, q = Math.sqrt(1 - y * y), a = i * 2.39996; C.push([Math.sin(a) * q * rad, y * rad + oy, Math.cos(a) * q * rad + oz]); }
  const core = ball(rad + lobe * 0.4, oy, oz); return (d) => { let r = core(d); for (const [x, y, z] of C) { const b = d.x * x + d.y * y + d.z * z, k = b * b - x * x - y * y - z * z + lobe * lobe; if (b > 0 && k > 0) r = Math.max(r, b + Math.sqrt(k)); } return r * (1 - 1.3 * Math.max(0, -d.y - 0.36)); }; };
// the flat top: walls straight up from the temples, a little wider at the top, cut off level
const FT = { a: 0.078, b: 0.098, h: 0.118, k0: 0.92, k1: 0.95 }, ftPlan = (th) => Math.pow(Math.pow(Math.abs(Math.sin(th)) / FT.a, 3) + Math.pow(Math.abs(Math.cos(th)) / FT.b, 3), -1 / 3);
const ftR = (d) => { const s = Math.hypot(d.x, d.z), a0 = Math.atan2(d.x, d.z), p = ftPlan(a0) * (1 + 0.035 * Math.cos(a0 * 12)), k = s - p * FT.k1 * d.y; return Math.min(k > 1e-3 ? p * FT.k0 / k : 1, d.y > 1e-3 ? FT.h / d.y : 1); };
const jit = (a) => (Math.random() - 0.5) * a;
const curlBump = (th, ph) => 0.009 * Math.sin(th * 9 + (Math.floor(ph / 0.32) % 2) * Math.PI) * Math.abs(Math.sin(ph / 0.32 * Math.PI)) * Math.min(1, Math.sin(ph) * 1.6);
const SPIKES = [[0.35, 0.62, 1], [-0.35, 0.62, 1.05], [0.85, 0.72, 1], [-0.85, 0.72, 0.95], [0, 0.3, 1.15], [1.45, 0.62, 1.1], [-1.45, 0.62, 1.1], [2.2, 0.55, 1.1], [-2.2, 0.55, 1.1], [3.1, 0.6, 1.1], [1.5, 1.08, 0.95], [-1.5, 1.08, 0.95], [2.05, 1.15, 1], [-2.05, 1.15, 1], [2.75, 1.1, 1], [-2.75, 1.1, 1], [1.95, 1.6, 0.7], [-1.95, 1.6, 0.7], [2.5, 1.65, 0.75], [-2.5, 1.65, 0.75], [3.14, 1.6, 0.8]], FRINGE = [[0, 0.93, 0.5], [0.42, 0.95, 0.52], [-0.42, 0.95, 0.52], [0.85, 1.02, 0.55], [-0.85, 1.02, 0.55]];
const HAIRDOS = {
  // men
  pomp: { w: 1, locks: (K) => { for (const x of [0, -0.5, 0.5, -1, 1]) { const q = x * x; K.path([[x * 0.055, 0.045, -0.09], [x * 0.07, 0.13 - 0.02 * q, -0.07], [x * 0.078, 0.205 - 0.035 * q, -0.005], [x * 0.078, 0.225 - 0.04 * q, 0.075], [x * 0.07, 0.185 - 0.035 * q, 0.15 - 0.03 * q], [x * 0.062, 0.118 - 0.02 * q, 0.142 - 0.035 * q], [x * 0.058, 0.1, 0.09 - 0.02 * q]], 0.036, { th: 1.35, prof: [0.5, 0.95, 1.05, 1.05, 0.95, 0.75, 0.4], rings: 12, sides: 8, side: [1, 0, 0], shine: 0.3 }); }   // the towering roll, combed up from the forehead and over
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) K.path([[s * 0.05, 0.07 - k * 0.02, 0.05 - k * 0.015], [s * 0.088, 0.075 - k * 0.026, 0.0], [s * 0.088, 0.07 - k * 0.035, -0.07], [s * 0.035, 0.05 - k * 0.04, -0.13], [s * 0.01, 0.05 - k * 0.05, -0.19]], 0.03, { th: 0.5, prof: [0.2, 0.9, 1, 0.8, 0], rings: 8 }); } },   // the sides combed back into a tail
  spiky: { w: 3, locks: (K) => { for (const [a, p, l] of [...SPIKES, ...FRINGE]) K.spike(a + jit(0.2), p + jit(0.1), 0.15 * l * (0.9 + Math.random() * 0.3), 0.04, [0, 0.045, -0.02]); } },
  mohawk: { w: 2, locks: (K) => { for (let k = 0; k < 9; k++) { const p = -0.72 + k * 0.32, q = k / 8, l = 0.19 * (1 - 0.55 * q * q) * (k % 2 ? 0.88 : 1.06); K.spike(p < 0 ? 0 : Math.PI, Math.abs(p), l, 0.05, [0, 0.015, -0.035], { th: 0.42, side: [0, -Math.sin(p), -Math.cos(p)], dye: 1, sink: 0.02 }); } } },
  afro: { w: 3, field: { r: cloud(0.128, 0.066, 32, 0.056, -0.014), from: FRO_FROM, soft: 0.018 } },
  swept: { w: 1, locks: (K) => { for (const [n, ph, l] of [[4, 0.3, 1.1], [8, 0.68, 1], [11, 1.06, 0.85]]) for (let k = 0; k < n; k++) { const az = (k + 0.5) / n * 2 * Math.PI + jit(0.15), h = K.on(az, ph, 0);   // rooted all over the scalp, blown to one side: each lock hugs the head until it runs off it
    if (ph > 1 && Math.sin(az) > 0.8) continue; K.path(K.blow(az, ph, 0.17 * l * (0.9 + 0.3 * Math.random()) * (1 - 0.25 * Math.sin(az)), [1, 0.1 + 3.2 * Math.max(-0.1, h[1] - 0.05) + (k % 2 ? 0.22 : -0.08), -0.22]), 0.034, { th: 0.62, prof: [0.55, 1, 1.05, 0.85, 0.5, 0], rings: 10, sides: 6, smooth: 1, shine: 0.05 }); } } },
  backmane: { w: 1, locks: (K) => { for (let k = 0; k < 9; k++) { const x = (k - 4) / 4, z = 0.085 - 0.06 * x * x, e = 0.03 * (k % 2) + jit(0.02); K.path([[x * 0.075, 0.07 - 0.02 * x * x, z], [x * 0.105, 0.145 - 0.05 * x * x + 0.016 * (k % 2), z - 0.03], [x * 0.135, 0.105 - 0.03 * x * x, -0.085], [x * 0.14, -0.03, -0.145], [x * 0.165, -0.14, -0.125], [x * 0.24, -0.215 - e, -0.13 - e]], 0.043, { th: 0.62, prof: [0.6, 1, 1.05, 1, 0.75, 0], rings: 9, shine: -0.13 }); } } },
  flattop: { w: 2, field: { r: ftR, edge: (th) => Math.atan(ftPlan(th) * (FT.k0 + FT.k1 * FT.h) / FT.h), from: FT_FROM, soft: 0.02 } },
  quiff: { w: 1, locks: (K) => { for (let k = 0; k < 6; k++) { const x = -0.062 + k * 0.024, h = 0.025 * Math.sin((k + 1) / 7 * Math.PI) - 0.006 * (k % 2); K.path([[x, 0.05, 0.065], [x, 0.095 + h, 0.1 - 6 * x * x], [x + 0.012, 0.118 + h, 0.05], [x + 0.022, 0.108 + h, -0.02], [x + 0.03, 0.105 + h * 0.5, -0.085 - 0.02 * (k % 2)]], 0.024, { th: 0.95, prof: [0.6, 1, 1, 0.8, 0], rings: 8 }); } } },
  curls: { w: 3, field: { r: ball(0.138, 0.022, -0.012), from: EAR_FROM, soft: 0.04, bump: (th, ph) => 0.75 * curlBump(th, ph) } },
  // women
  mane: { w: 0, locks: (K) => { for (const s of [-1, 1]) for (const [x, z, e, f, h] of [[0.08, 0.068, -0.1, 0.06, 0], [0.1, 0.01, -0.19, 0.085, 0.018], [0.105, -0.04, -0.245, 0.075, 0.004], [0.08, -0.08, -0.27, 0.05, 0.016], [0.035, -0.1, -0.29, 0.02, 0]]) K.path([[s * 0.012, 0.085, z * 0.9], [s * 0.045, 0.133 + h, z - 0.002], [s * (x * 1.3 + 0.008), 0.09 + h, z * 1.15 - 0.01], [s * (x * 1.55 + 0.012), -0.01, z * 1.2 - 0.02], [s * (x * 1.35 + 0.014), -0.1, z * 1.2 - 0.02], [s * (x * 1.35 + f), e, z * 1.5 - 0.025]], 0.045, { th: 0.7, prof: [0.4, 0.95, 1.1, 1.1, 0.95, 0.6, 0], rings: 14, sides: 6, smooth: 1 });
    K.path([[0, 0.07, 0.062], [0.004, 0.135, 0.05], [-0.004, 0.165, -0.02], [0.01, 0.15, -0.09], [0, 0.17, -0.15]], 0.04, { th: 0.8, prof: [0.4, 0.95, 1, 0.7, 0], rings: 12, smooth: 1 });   // over the parting
    for (const s of [-1, 1]) K.path([[s * 0.02, 0.09, -0.02], [s * 0.05, 0.165, -0.03], [s * 0.125, 0.15, -0.055], [s * 0.2, 0.09, -0.085], [s * 0.25, 0.085, -0.1]], 0.04, { th: 0.6, prof: [0.4, 1, 1, 0.7, 0], rings: 14, smooth: 1 }); } },
  crop: { w: 4, locks: (K) => { for (const [a, p, l] of [...SPIKES, ...FRINGE]) if (p < 1.5) K.spike(a + jit(0.2), p + jit(0.1), 0.085 * l * (0.85 + Math.random() * 0.4), 0.034, [0.035, 0.03, -0.01]); } },
  fro: { w: 3, field: { r: cloud(0.137, 0.07, 32, 0.06, -0.014), from: FRO_FROM, soft: 0.018 } },
  puffs: { w: 5, locks: (K) => { for (const s of [-1, 1]) K.puff([s * 0.125, 0.115, -0.03], [0.086, 0.086, 0.084], 0.005, 0); } },
  buns: { w: 5, locks: (K) => { for (const s of [-1, 1]) { K.puff([s * 0.085, 0.13, -0.015], [0.054, 0.05, 0.052], 0, 1); const e = K.on(s * 1.18, 1.72, 0.004); K.path([K.on(s * 1.3, 0.8, -0.004), K.on(s * 1.27, 1.1, 0.003), K.on(s * 1.22, 1.42, 0.004), e, [e[0] + s * 0.002, e[1] - 0.05, e[2]], [e[0] + s * 0.016, e[1] - 0.1, e[2] + 0.008]], 0.016, { th: 0.6, prof: [0.6, 1, 1, 0.9, 0.6, 0], rings: 14, smooth: 1 }); } } },
  hightail: { w: 5, locks: (K) => { K.puff([0, 0.107, -0.058], [0.05, 0.02, 0.046], 0, 0, 1); for (let k = 0; k < 9; k++) { const x = (k - 4) / 4, b = k % 2, e = 0.05 * b + jit(0.03); K.path([[x * 0.02, 0.085, -0.045], [x * 0.05 + 0.005, 0.175 - 0.02 * b, -0.075 - 0.015 * b], [x * 0.095 + 0.02, 0.195 - 0.045 * b - 0.03 * x * x, -0.145 - 0.02 * b], [x * 0.115 + 0.045, 0.07, -0.2 + 0.03 * b], [x * 0.12 + 0.07, -0.09, -0.185 + 0.03 * b], [x * 0.17 + 0.1, -0.2 - e, -0.17]], 0.045, { th: 0.7, prof: [0.6, 0.9, 1.1, 1.1, 0.95, 0.6, 0], rings: 16, smooth: 1 }); } } },
  beehive: { w: 5, field: { r: (d) => { const y = d.y * 0.985 - d.z * 0.17, z = d.z * 0.985 + d.y * 0.17; return y <= 0 ? 0.1 : 1 / Math.sqrt((d.x * d.x + z * z) / 0.0156 + y * y / 0.075); }, from: TOP_FROM, soft: 0.03, bump: (th, ph) => 0.006 * Math.pow(Math.abs(Math.sin(ph * 5.2 + th * 0.5)), 0.6) } },
  asym: { w: 4, locks: (K) => { for (let k = 0; k < 7; k++) { const q = k / 6, z = 0.05 - 0.15 * q, e = 0.035 * (k % 2); K.path([[0.03, 0.08 - 0.01 * q, z * 0.75 + 0.008], [-0.022, 0.121, z + 0.01], [-0.084, 0.092, z + 0.012], [-0.116, -0.005, z + 0.01], [-0.118, -0.12, z + 0.012], [-0.112 - 0.04 * (k % 2), -0.225 - 1.6 * e + 0.06 * q, z * 1.35 + 0.03]], 0.036, { th: 0.62, prof: [0.35, 1, 1.1, 1.1, 0.95, 0.6, 0], rings: 18, smooth: 1 }); }
    for (let k = 0; k < 4; k++) { const z = 0.05 - k * 0.042; K.path([[0.02, 0.085, z * 0.8], [0.055, 0.108, z], [0.093, 0.06, z - 0.005], [0.096, 0.005 - 0.012 * (k % 2), z - 0.02], [0.118, -0.025, z - 0.04]], 0.03, { th: 0.5, prof: [0.4, 1, 1, 0.8, 0], rings: 12, smooth: 1 }); } } },
  long: { w: 0 }, bun: { w: 5 }, tail: { w: 6 },
};
const MEN = { pomp: 5, spiky: 5, mohawk: 4, afro: 4, swept: 5, backmane: 4, flattop: 4, quiff: 7, curls: 4 }, WOMEN = { mane: 6, crop: 5, fro: 3, puffs: 4, buns: 4, hightail: 5, beehive: 4, asym: 5, long: 4, bun: 4, tail: 4 };   // how often each is worn: about 3 in 4 are wild
const hairdosOf = (kind) => /crew_m|crew_heavy/.test(kind) ? MEN : WOMEN;
// the solid pieces, in world space on the bind pose, faces out. H (aHair): 1, round the lock 0 (outside) .. 1 (underneath), 10 + 0..1 along it. F (aFace): 1 = takes the streak, one number per lock, then where the shine sits (0..0.4 further along), 1 = a wound bun, 2 = a puff
function sculpt(fn, { c, u, R, at }) {
  const P = [], H = [], F = [], I = [], V = (a) => new THREE.Vector3(...a), wd = (a) => V(a).multiplyScalar(u).add(c);
  const tube = (pts, w, { th = 0.8, prof = null, rings = 6, sides = 7, side = null, dye = null, shine = 0, smooth = 0 } = {}, out = null) => {
    const cv = new THREE.CatmullRomCurve3(pts), base = P.length / 3, id = Math.random(), dy = dye ?? (Math.random() < 0.36 ? 1 : 0), A = side ? V(side) : null, tipped = !prof || !prof[prof.length - 1];
    for (let y = 0; y <= rings; y++) { const s = y / rings, q = cv.getPoint(s), d = cv.getTangent(Math.min(s, 0.98)); if (out && y === 0) d.copy(cv.getTangent(0.05));
      const n = out ? out.clone() : q.clone().sub(c).setY((q.y - c.y) * 0.6); const e = A ? A.clone().addScaledVector(d, -A.dot(d)) : new THREE.Vector3().crossVectors(n, d); if (e.lengthSq() < 1e-6) e.set(1, 0, 0).addScaledVector(d, -d.x); e.normalize(); const f = new THREE.Vector3().crossVectors(d, e); if (f.dot(n) < 0) f.negate();
      let k; if (prof) { const x = s * (prof.length - 1), j = Math.min(prof.length - 2, Math.floor(x)), g = x - j, A0 = prof[Math.max(0, j - 1)], B0 = prof[j], C0 = prof[j + 1], D0 = prof[Math.min(prof.length - 1, j + 2)]; k = smooth ? Math.max(0.01, B0 + 0.5 * g * (C0 - A0 + g * (2 * A0 - 5 * B0 + 4 * C0 - D0 + g * (3 * (B0 - C0) + D0 - A0)))) : B0 + (C0 - B0) * g; } else k = Math.pow(1 - s, 0.85) * (0.9 + 0.5 * s) * Math.min(1, 0.7 + s * 1.5); if (y === rings && tipped) k = 0.01;
      for (let x = 0; x < sides; x++) { const a = x / sides * 2 * Math.PI, o = q.clone().addScaledVector(f, Math.cos(a) * w * th * k * u).addScaledVector(e, Math.sin(a) * w * k * u); P.push(o.x, o.y, o.z); H.push(1, 1 - Math.abs(1 - x / sides * 2), 10 + s); F.push(dy, id, shine); } }
    const start = I.length, r = (y, x) => base + y * sides + x % sides;
    for (let y = 0; y < rings; y++) for (let x = 0; x < sides; x++) { I.push(r(y, x), r(y + 1, x), r(y, x + 1)); if (y < rings - 1 || !tipped) I.push(r(y, x + 1), r(y + 1, x), r(y + 1, x + 1)); }
    if (!tipped) for (let x = 1; x < sides - 1; x++) I.push(r(rings, 0), r(rings, x + 1), r(rings, x));   // a blunt end closed
    orient(start, (i, o) => { const y = Math.floor((i - base) / sides); o.set(0, 0, 0); for (let x = 0; x < sides; x++) o.add(V(P.slice(r(y, x) * 3, r(y, x) * 3 + 3))); return o.multiplyScalar(1 / sides); });
  };
  const orient = (start, mid) => { const a = V([0, 0, 0]), b = a.clone(), d = a.clone(), o = a.clone(); let sum = 0;   // one winding for the piece: turned if most faces look in
    for (let k = start; k < I.length; k += 3) { a.fromArray(P, I[k] * 3); b.fromArray(P, I[k + 1] * 3).sub(a); d.fromArray(P, I[k + 2] * 3).sub(a); mid(I[k], o); sum += Math.sign(b.cross(d).dot(a.sub(o))); }
    if (sum < 0) for (let k = start; k < I.length; k += 3) { const x = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = x; } };
  const rad = (n) => { const p = Math.min(NP, Math.acos(Math.max(-1, Math.min(1, n.y))) / PHI_MAX * NP), a = (Math.atan2(n.x, n.z) / (2 * Math.PI) * NT + NT) % NT, p0 = Math.min(NP - 1, Math.floor(p)), t0 = Math.floor(a), g = p - p0, h = a - t0; return ((R[at(t0, p0)] * (1 - h) + R[at(t0 + 1, p0)] * h) * (1 - g) + (R[at(t0, p0 + 1)] * (1 - h) + R[at(t0 + 1, p0 + 1)] * h) * g) / u; };   // the shell's radius in a direction
  const K = {
    on: (az, ph, lift) => { const n = V([Math.sin(ph) * Math.sin(az), Math.cos(ph), Math.sin(ph) * Math.cos(az)]); return n.multiplyScalar(rad(n) + lift).toArray(); },   // a point on the shell
    blow: (az, ph, len, wind, N = 6) => { const q = V(K.on(az, ph, -0.012)), w = V(wind).normalize(), n = q.clone().normalize(), d = w.clone().addScaledVector(n, 0.9 - Math.min(0, w.dot(n))).normalize(), out = [q.toArray()];
      for (let k = 1; k <= N; k++) { q.addScaledVector(d, len / N); n.copy(q).normalize(); const r = rad(n) + 0.012 + 0.012 * k / N; if (q.length() < r) q.copy(n).multiplyScalar(r); d.lerp(w, 0.45).normalize(); out.push(q.toArray()); } return out; },
    path: (pts, w, o) => tube(pts.map(wd), w, o),
    spike: (az, ph, len, w, t, o = {}) => { const n = V([Math.sin(ph) * Math.sin(az), Math.cos(ph), Math.sin(ph) * Math.cos(az)]), p = Math.round(ph / PHI_MAX * NP), q = Math.round(az / (2 * Math.PI) * NT);   // a cone lock out of the scalp: len along the scalp's normal plus t
      const a = c.clone().addScaledVector(n, R[at(q, p)] - (o.sink ?? 0.014) * u), tip = a.clone().addScaledVector(n, len * u).add(V(t).multiplyScalar(u)), m = a.clone().lerp(tip, 0.45).addScaledVector(n, (o.lift ?? 0.02) * u); tube([a, m, tip], w, o, o.side ? null : n); },
    puff: (at0, r, bump, wound, dye = null) => { const q = wd(at0), base = P.length / 3, id = Math.random(), a = 18, b = 12, dy = dye ?? 0;
      for (let y = 0; y <= b; y++) for (let x = 0; x < a; x++) { const ph = y / b * Math.PI, th = x / a * 2 * Math.PI, k = 1 + bump / r[0] * (1 + Math.sin(th * 6 + (y >> 1) % 2 * Math.PI) * Math.sin(ph)) * (y % 2 ? 1 : -0.4); P.push(q.x + Math.sin(ph) * Math.sin(th) * r[0] * k * u, q.y + Math.cos(ph) * r[1] * k * u, q.z + Math.sin(ph) * Math.cos(th) * r[2] * k * u); H.push(1, 1 - Math.abs(x / a * 2 - 1), 10 + y / b); F.push(dy, id, wound ? 1 : 2); }
      const st = I.length, v = (y, x) => base + y * a + x % a; for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { if (y < b - 1) I.push(v(y, x + 1), v(y + 1, x), v(y + 1, x + 1)); if (y) I.push(v(y, x), v(y + 1, x), v(y, x + 1)); }
      orient(st, (i, o) => o.copy(q)); },
  };
  fn(K); return { P, H, F, I };
}
// The shell's geometries per body kind, one per cut (built once, on the source's bind pose). Made on a private random stream, like the ink hulls (js/ink.js):
// three draws Math.random for uuids, and a seeded run's page stream must stay exactly what it was without the shell.
const shells = {};
export function hairShellOf(kind, root) { if (!(kind in shells)) shells[kind] = ownRandom(() => buildHairShell(kind, root)); return shells[kind]; }
// per person: a skinned shell on the clone's hair skeleton, in the hair colour; the cards hide while it shows (cel + TV set), and the other way round
export function attachHairShell(inner, geo, rgb, cut, skin = null) {
  const flat = geo?.flat; geo = geo?.[cut.look]; if (!geo) return null; let hair = null; inner.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'hair') hair = o; }); if (!hair) return null;
  return ownRandom(() => {
    const m = new THREE.MeshStandardMaterial({ name: 'hairshell', roughness: 0.45, metalness: 0 }); { const own = toonHairColour(rgb, skin), d = dyeOf(rgb, cut); hairShellLook(m, d?.all ? d.c : own, cut, d && !d.all ? d.c : null); }
    Object.defineProperty(hair.material, 'visible', { get: () => LOOK.value <= 0.5, set() {}, configurable: true });
    const sm = new THREE.SkinnedMesh(geo, m); sm.name = 'hairshell'; sm.position.copy(hair.position); sm.quaternion.copy(hair.quaternion); sm.scale.copy(hair.scale);
    sm.bindMode = hair.bindMode; hair.parent.add(sm); sm.bind(hair.skeleton, hair.bindMatrix); sm.frustumCulled = false; sm.castShadow = hair.castShadow;
    const w0 = cut.w; let hats = 0; sm.userData.underHat = (on) => { hats = Math.max(0, hats + (on ? 1 : -1)); sm.geometry = hats ? flat : geo; cut.w = hats ? flat.userData.w : w0; };   // headgear (js/wearart.js): the big shapes go in under it
    return sm;
  });
}
function ownRandom(fn) { const R = Math.random; let s = 0x7a11ce; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = R; } }

// the cut, per person: (part angle, hairline height at the part, lowest y, 1 = short). Women: a full fringe, a centre part or a side part, long or bobbed
const CUTS = [[0.62, 0.05], [0, 0.066], [0.34, 0.07], [-0.34, 0.07], [-0.62, 0.05]];
export function hairCutOf(kind, seed = 0) {
  const h = Math.imul((seed >>> 0) ^ 0x5bd1e995, 2654435761) >>> 0, h2 = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0, T = hairdosOf(kind);
  let n = (h2 >>> 8) % Object.values(T).reduce((a, b) => a + b, 0), look = null; for (const k in T) { look = k; if ((n -= T[k]) < 0) break; }
  const c = CUTS[h % CUTS.length], cut = new THREE.Vector4(c[0], c[1], (h >>> 12) % 5 < 2 && look !== 'mane' ? -0.1 : -0.17, HAIRDOS[look].w); cut.look = look; cut.dye = Math.imul(h2 ^ (h2 >>> 13), 0xc2b2ae35) >>> 0; return cut;
}
// about a quarter of the crew wear a dye, all over or in streaks (some of the locks); grey hair stays grey
const DYES = [[0.62, 0.03, 0.3], [0.01, 0.36, 0.34], [0.26, 0.07, 0.62], [0.02, 0.17, 0.75], [0.8, 0.2, 0.01], [0.32, 0.6, 0.03]];   // magenta, teal, violet, electric blue, orange, lime
function dyeOf(rgb, cut) { const mx = Math.max(...rgb); if ((mx > 0.45 && mx - Math.min(...rgb) < 0.12) || (cut.dye & 255) >= 90) return null;
  return { c: new THREE.Color(...DYES[(cut.dye >>> 8) % DYES.length]), all: (cut.dye >>> 16) % 5 < 2 && cut.look !== 'mohawk' }; }
// The hair paint: the roster's hair multiplier on the dark card texture's tint, then pushed away from the skin tone, so hair never reads as more skin.
export function toonHairColour(rgb, skin) {
  const lum = (q) => 0.2126 * q.r + 0.7152 * q.g + 0.0722 * q.b, mx = Math.max(...rgb), grey = mx > 0.7 && mx - Math.min(...rgb) < 0.12;
  const q = grey ? new THREE.Color(rgb[0] * 0.19, rgb[1] * 0.2, rgb[2] * 0.215) : new THREE.Color(rgb[0] * 0.3, rgb[1] * 0.2, rgb[2] * 0.13), blond = !grey && rgb[0] > 1.6 && rgb[1] > 1.2;
  if (blond) q.setRGB(0.56, 0.35, 0.07);
  if (skin && !grey) { const a = lum(q), b = lum(skin), k = a / b; if (blond) { if (k > 0.7 && k < 1.6) q.multiplyScalar(0.7 / k); } else if (k > 0.42 && k < 2) { q.multiplyScalar(0.42 / k); } }
  return q.setRGB(Math.min(1, q.r), Math.min(1, q.g), Math.min(1, q.b));
}
// per person: the shell in the hair colour, in flat tones with one hard shine across the crown; the cards hide while it shows
function hairShellLook(m, col, cut, streak = null) {
  m.side = THREE.DoubleSide;   // the inside of the long hair shows beside the face
  m.color.copy(col); m.roughness = 0.5;
  Object.defineProperty(m, 'visible', { get: () => LOOK.value > 0.5, set() {}, configurable: true });
  m.onBeforeCompile = (sh) => { giPatch(sh); lookPatch(sh, 'hair'); sh.uniforms.uCut = { value: cut }; sh.uniforms.uStreak = { value: streak ? new THREE.Vector4(streak.r, streak.g, streak.b, cut.look === 'mohawk' ? 2 : 1) : new THREE.Vector4(0, 0, 0, 0) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aHair, aFace; varying vec3 vH, vHF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aHair; vHF = aFace;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vH, vHF; uniform vec4 uCut, uStreak;\n' + HAIR_EDGE + 'float hrTie(vec3 f) { vec3 p = f - vec3(0.0, 0.02, -0.085); return atan(p.x, dot(p.yz, vec2(0.66, 0.75))); }\n')   // the angle round the axis from the middle of the head to the knot
      .replace('#include <clipping_planes_fragment>', `float hIn = vH.z > 9.0 ? 0.1 : hairIn(vHF, uCut); if (hIn < 0.0 || vH.x < 0.5) discard;   // the fringe, the sides and the ends in locks
      #include <clipping_planes_fragment>`)
      .replace('#include <metalnessmap_fragment>', `{ diffuseColor.rgb = mix(diffuseColor.rgb, uStreak.rgb, step(0.5, uStreak.w) * (vH.z > 9.0 ? step(0.5, vHF.x) : step(uStreak.w, 1.5) * step(abs(abs(hrAng(vHF) - uCut.x * 0.5) - 0.62), 0.13) * step(0.02, vHF.y + step(uCut.w, 0.5))));   // the streak: some of the locks, and two bands of the shell
        float a = hrAng(vHF), b = abs(a), px = max(fwidth(vHF.x) + fwidth(vHF.y), 1e-5), L = 0.0, sh2 = 0.0;
        if (vH.z > 9.0) {   // a lock: one or two strokes running to its tip (vH.y: 0 on top, 1 underneath), wraps round a bun
          float s = vH.z - 10.0, w = max(fwidth(vH.y), 1e-4), u = vHF.z > 0.5 ? s * 3.4 + vH.y : vH.y * 2.0 + 0.2 * vHF.y + 0.06 * sin(s * 6.0), wu = max(fwidth(u), 1e-4), g = abs(fract(u) - 0.5);
          float ed = abs(vH.y - 0.5), we = max(fwidth(vH.y), 1e-4);   // and one down each side, so neighbours of the same colour stay apart
          L = vHF.z > 1.5 ? 0.0 : wu < 0.35 ? max((1.0 - smoothstep(0.0, wu, g - 0.03)), step(vHF.z, 0.5) * step(we, 0.3) * (1.0 - smoothstep(0.0, we, ed - 0.035))) * step(0.16 + 0.2 * vHF.y, s) * step(s, 0.88) : 0.0; }
        else if (uCut.w < 0.5) {   // a few drawn strokes: up from the gaps between the fringe locks, and long ones down the sides
          float d = a - uCut.x, u = abs(d) * 3.3 + 0.12 - hIn * 5.0, g = abs(fract(u + 0.5) - 0.5) / 3.3 * 0.1;
          L = (1.0 - smoothstep(0.0, px, g - 0.0011 * (1.0 - hIn / 0.03))) * step(hIn, 0.03) * step(0.0, vHF.y) * step(b, 0.8);
          float s = abs(b - 1.12 - 0.05 * sin(vHF.y * 26.0)) * 0.1, s2 = abs(b - 1.6 + 0.05 * sin(vHF.y * 22.0)) * 0.1, dn = smoothstep(0.03, -0.12, vHF.y);
          L = max(L, (1.0 - smoothstep(0.0, px, min(s, s2 + 0.0004) - 0.0012 * dn)) * step(0.01, dn)); }
        else if (uCut.w > 4.5) {   // swept from the part and the hairline up to the knot: strokes of uneven length, and the part itself
          { float t = hrTie(vHF), d = t - uCut.x * 0.55, u = d * 2.9 + 0.5 + 0.12 * sin(hIn * 60.0), n = floor(u), len = 0.03 + 0.06 * fract(sin(n * 12.9 + 1.7) * 43.7), g = abs(fract(u) - 0.5) / 2.9 * 0.1;
            L = (1.0 - smoothstep(0.0, px, g - 0.0013 * (1.0 - hIn / len))) * step(hIn, len) * step(0.1, abs(d)) * step(abs(t), 1.9);
            L = max(L, (1.0 - smoothstep(0.0, px, abs(d) * 0.1 - 0.0021 * (1.0 - hIn / 0.075))) * step(hIn, 0.075) * step(b, 1.2) * 1.3); } }
        else if (uCut.w > 1.5 && uCut.w < 2.5) L = 0.0;
        else { if (uCut.w < 1.5) L = (1.0 - smoothstep(0.0, px, abs(vHF.x + 0.036) - 0.0014)) * smoothstep(-0.09, -0.06, vHF.z) * step(0.05, vHF.y);   // the part
          float u = a * 2.3 + 0.45 + hIn * 3.0, g = abs(fract(u + 0.5) - 0.5) / 2.3 * 0.1; L = max(L, (1.0 - smoothstep(0.0, px, g - 0.0011 * (1.0 - hIn / 0.045))) * step(hIn, 0.045) * step(b, 0.8)); }
        if (vH.z < 9.0) L *= 1.0 - smoothstep(0.0012, 0.003, px);
        if (vH.z < 9.0) { float ew = max(fwidth(hIn), 1e-5); L = max(L, (1.0 - smoothstep(0.8, 1.7, hIn / ew)) * (1.0 - smoothstep(0.002, 0.004, px)) * 1.3); }   // an ink line along the cut edge: hair and skin are often close in colour and lie almost on each other, so the outline pass finds nothing there
        diffuseColor.rgb *= mix(1.0, 0.5, L * uLook);
        if (!gl_FrontFacing) lkS = 1.0; }
      #include <metalnessmap_fragment>`)
      .replace('#include <opaque_fragment>', `if (gl_FrontFacing) { float tie = step(4.5, uCut.w) * step(vH.z, 9.0), a = mix(hrAng(vHF), hrTie(vHF) * 1.3, tie), z = (0.03 + 0.05 * tie) * abs(fract(a * 3.1) - 0.5) + 0.016 * abs(fract(a * 7.3 + 0.2) - 0.5), y = normal.y + z, w = clamp(fwidth(y), 0.004, 0.05);
        float sb = smoothstep(0.62 - w, 0.62 + w, y) * smoothstep(0.735 + w, 0.735 - w, y + 2.0 * z) * smoothstep(0.1, 0.14, normal.z) * (1.0 - step(3.5, uCut.w) * step(vH.z, 9.0) * step(abs(fract(a * 1.55 + 0.1) - 0.5), 0.2));   // broken into pieces on tied and cropped hair: a full band across it read as the rim of a cap
        if (vH.z > 9.0) { float s = vH.z - 10.0, q = s + 0.07 * abs(fract(vH.y * 3.0 + vHF.y) - 0.5) * 2.0, ws = clamp(fwidth(q), 0.002, 0.05); float s0 = vHF.z < 0.5 ? 0.3 + vHF.z : 0.3; sb = smoothstep(s0 - ws, s0 + ws, q) * smoothstep(s0 + 0.13 + ws, s0 + 0.13 - ws, q - 0.1 * vH.y) * step(vH.y, 0.42) * smoothstep(0.2, 0.26, normal.z); }   // a block of shine a third of the way along each lock
        outgoingLight += (outgoingLight * 0.7 + 0.035) * sb * uLook; }   // the shine: one hard-edged zigzag band across the crown
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'hairshell6'; m.needsUpdate = true;
}
