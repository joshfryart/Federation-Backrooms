// New crew uniforms, built from scratch (tools/build-models.mjs step 8): a one-piece toon jumpsuit with a raised collar and cuffs, and a pair of
// toon boots, for each crew body GLB. They replace the MakeHuman casual suit and shoes (the head, face rig, eyes, hands and hair are kept).
//
// How: a signed distance field in the rest pose (T-pose, world metres) made of smooth shapes fitted to each body's skeleton:
//   torso  : a lofted superellipse, its width / front / back per 2 cm slice measured from the old garment, smoothed, then styled (TOON_STYLE)
//   arms   : tapered round cones shoulder -> wrist, radius per 1/24 of the length measured from the old sleeves, smoothed, a cuff ring at the wrist
//   legs   : tapered round cones hip -> ankle, measured from the old trouser legs
//   collar : an elliptical band round the base of the neck
//   boots  : a shaft round the ankle up the shin, a rounded foot box over the old shoe, a flat sole
// joined with smooth unions (the toon look: no folds, clean silhouettes; js/hairwear.js still adds seams / folds in the shader), meshed with
// surface nets at 6 mm, every vertex pushed onto the zero surface along the field gradient (normals = gradient), decimated (js/meshlod.js).
// Every bare skin vertex the uniform has to hide (neck base, wrists, ankles) is checked against the field and the fit is widened where needed.
// Skin weights: inverse-distance blend of the 8 nearest vertices of the old garment and the body under it (boots: old shoes + lower trouser legs), top four bones.
// UVs: a front projection (the uniform's cloth weave / js/hairwear.js stitch spacing read it); the old garment textures are dropped.
import * as THREE from '../vendor/three.module.js';
import { simplifyIndex } from '../js/meshlod.js';
import { triGrid, raycast } from './build-models.mjs';

export const TOON_STYLE = {   // per body kind: torso width multipliers by height band (0 = crotch, 1 = neck), chest depth, arm / leg slimming
  crew_m: { shoulder: 1.05, chest: 1.04, waist: 0.95, hip: 1.0, arm: 0.94, leg: 0.95 },
  crew_heavy: { shoulder: 1.06, chest: 1.03, waist: 0.97, hip: 1.0, arm: 0.95, leg: 0.96 },
  crew_f: { shoulder: 1.0, chest: 1.0, waist: 0.92, hip: 1.02, arm: 0.93, leg: 0.95 },
  crew_f2: { shoulder: 1.0, chest: 1.0, waist: 0.92, hip: 1.02, arm: 0.93, leg: 0.95 },
};
const VOX = 0.006, SKIN_GAP = 0.004;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smooth1 = (arr, s) => arr.map((_, i) => { let a = 0, w = 0; for (let j = 0; j < arr.length; j++) { const k = Math.exp(-((i - j) ** 2) / (2 * s * s)); a += arr[j] * k; w += k; } return a / w; });

// dominant bone name per vertex of an unpacked-or-meshOf mesh
function domBones(m) { const bn = m.skin.joints.map(j => m.J.nodes[j].name), d = []; for (let i = 0; i < m.n; i++) { let b = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = m.A.WEIGHTS_0.data[i * 4 + k]; if (w > bw) { bw = w; b = m.A.JOINTS_0.data[i * 4 + k]; } } d.push(bn[b]); } return d; }

// a tapered round cone along A->B with radius profile r(t) (t in 0..1 over NB bins), flat cut at the B end (and optionally at A)
function limb(A, B, R, { capA = false } = {}) {
  const ax = B.clone().sub(A), L = ax.length(); ax.normalize(); const NB = R.length;
  const rAt = (t) => { const x = Math.min(NB - 1, Math.max(0, t * (NB - 1))), i = Math.min(NB - 2, Math.floor(x)), f = x - i; return R[i] * (1 - f) + R[i + 1] * f; };
  const f = (x, y, z) => { const px = x - A.x, py = y - A.y, pz = z - A.z, s = px * ax.x + py * ax.y + pz * ax.z, t = s / L, tc = Math.min(1, Math.max(0, t));
    const qx = px - ax.x * s, qy = py - ax.y * s, qz = pz - ax.z * s, rad = Math.hypot(qx, qy, qz) - rAt(tc); let d = rad;
    if (t > 1) d = Math.max(d, (t - 1) * L); if (capA && t < 0) d = Math.max(d, -t * L); return d; };
  return { f, A, B, ax, L, rAt };
}

// signed distance field + mesh of one closed shape
function meshField(f, box, h = VOX) {
  const [x0, y0, z0] = box.min.toArray(), nx = Math.ceil((box.max.x - x0) / h) + 1, ny = Math.ceil((box.max.y - y0) / h) + 1, nz = Math.ceil((box.max.z - z0) / h) + 1;
  const F = new Float32Array(nx * ny * nz), id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = f(x0 + i * h, y0 + j * h, z0 + k * h);
  // surface nets: one vertex per cell that the surface crosses, a quad per crossing grid edge
  const cv = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), cid = (i, j, k) => (k * (ny - 1) + j) * (nx - 1) + i, pos = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], co = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = co.map(([a, b, c]) => F[id(i + a, j + b, k + c)]); let neg = 0; for (const x of v) if (x < 0) neg++; if (!neg || neg === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0; for (const [a, b] of E) { if ((v[a] < 0) === (v[b] < 0)) continue; const t = v[a] / (v[a] - v[b]); sx += co[a][0] + (co[b][0] - co[a][0]) * t; sy += co[a][1] + (co[b][1] - co[a][1]) * t; sz += co[a][2] + (co[b][2] - co[a][2]) * t; n++; }
    cv[cid(i, j, k)] = pos.length / 3; pos.push(x0 + (i + sx / n) * h, y0 + (j + sy / n) * h, z0 + (k + sz / n) * h);
  }
  const idx = [], quad = (a0, b0, c0, d0, flip) => { const a = cv[a0], b = cv[b0], c = cv[c0], d = cv[d0]; if ([a, b, c, d].some(x => x < 0)) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = F[id(i, j, k)] < 0;
    if (i < nx - 1 && s !== (F[id(i + 1, j, k)] < 0)) quad(cid(i, j - 1, k - 1), cid(i, j, k - 1), cid(i, j, k), cid(i, j - 1, k), !s);   // x edge: cells around it in y,z
    if (j < ny - 1 && s !== (F[id(i, j + 1, k)] < 0)) quad(cid(i - 1, j, k - 1), cid(i - 1, j, k), cid(i, j, k), cid(i, j, k - 1), !s);
    if (k < nz - 1 && s !== (F[id(i, j, k + 1)] < 0)) quad(cid(i - 1, j - 1, k), cid(i, j - 1, k), cid(i, j, k), cid(i - 1, j, k), !s);
  }
  // onto the zero surface: two Newton steps along the field gradient; the gradient there is the normal
  const n = pos.length / 3, nor = new Float64Array(n * 3), e = h * 0.25;
  const grad = (x, y, z) => { const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l]; };
  for (let v = 0; v < n; v++) { let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    for (let s = 0; s < 3; s++) { const d = f(x, y, z), g = grad(x, y, z), c = Math.max(-h, Math.min(h, d)); x -= g[0] * c; y -= g[1] * c; z -= g[2] * c; }
    const g = grad(x, y, z); pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nor[v * 3] = g[0]; nor[v * 3 + 1] = g[1]; nor[v * 3 + 2] = g[2]; }
  return { pos: Float64Array.from(pos), nor, idx: Uint32Array.from(idx), grid: [nx, ny, nz] };
}

// k nearest source vertices -> blended skin (top 4)
function skinFrom(srcs, pos) {
  const C = 0.03, key = (x, y, z) => Math.floor(x / C) + '|' + Math.floor(y / C) + '|' + Math.floor(z / C), g = new Map(), pts = [];
  for (const { m, keep } of srcs) for (let i = 0; i < m.n; i++) { if (keep && !keep(i)) continue; const p = [m.pw[i * 3], m.pw[i * 3 + 1], m.pw[i * 3 + 2]], q = pts.length; pts.push({ p, m, i }); const k = key(...p); (g.get(k) || g.set(k, []).get(k)).push(q); }
  const n = pos.length / 3, joints = new Uint8Array(n * 4), w = new Float32Array(n * 4), K = 8;
  for (let v = 0; v < n; v++) { const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2]; let near = [];
    for (let r = 1; near.length < K && r < 12; r++) { near = []; for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) for (const q of g.get(key(x + a * C, y + b * C, z + c * C)) || []) { const P = pts[q].p; near.push([(P[0] - x) ** 2 + (P[1] - y) ** 2 + (P[2] - z) ** 2, q]); } }
    near.sort((p, q) => p[0] - q[0]); near = near.slice(0, K); const acc = new Map();
    for (const [d2, q] of near) { const { m, i } = pts[q], wd = 1 / (d2 + 1e-6); for (let k = 0; k < 4; k++) { const jw = m.A.WEIGHTS_0.data[i * 4 + k] / (m.A.WEIGHTS_0.a.componentType === 5121 ? 255 : 65535); if (jw > 0) { const j = m.A.JOINTS_0.data[i * 4 + k]; acc.set(j, (acc.get(j) || 0) + jw * wd); } } }
    const top = [...acc].sort((p, q) => q[1] - p[1]).slice(0, 4), s = top.reduce((t, x) => t + x[1], 0) || 1;
    top.forEach(([j, ww], k) => { joints[v * 4 + k] = j; w[v * 4 + k] = ww / s; }); }
  return { joints, w };
}

function decimate(M, targetTris, maxError) {
  const ratio = Math.min(1, targetTris / (M.idx.length / 3)), ix = simplifyIndex(Float32Array.from(M.pos), Uint32Array.from(M.idx), { ratio, maxError, attrs: [{ data: Float32Array.from(M.nor), size: 3, weight: 0.002 * 0.002 }] });
  const used = new Int32Array(M.pos.length / 3).fill(-1), order = []; for (const v of ix) if (used[v] < 0) { used[v] = order.length; order.push(v); }
  return { pos: Float64Array.from(order.flatMap(v => [M.pos[v * 3], M.pos[v * 3 + 1], M.pos[v * 3 + 2]])), nor: Float64Array.from(order.flatMap(v => [M.nor[v * 3], M.nor[v * 3 + 1], M.nor[v * 3 + 2]])), idx: Uint32Array.from(ix, v => used[v]) };
}

// ---------------------------------------------------------------------------------------------------------------- per kind
export function toonUniform(G, kind, { meshOf, nodeWorld, storeMesh, packWeights }, stats = {}) {
  const J = G.J, W = G.W || (G.W = nodeWorld(J)), bone0 = (n) => { const j = J.nodes.findIndex(x => x.name === n); return new THREE.Vector3().setFromMatrixPosition(W[j]); };
  // every size below is tuned on crew_m: work in a frame scaled to its height (crew_heavy is a much bigger body), scale back when storing
  const SC = bone0('neck_01').y / 1.489, bone = (n) => bone0(n).divideScalar(SC);
  const gName = J.meshes.find(m => m.name.startsWith('garment') && !m.name.includes('shoes')).name, sName = J.meshes.find(m => m.name.includes('shoes')).name;
  const gar = meshOf(G, gName), sho = meshOf(G, sName), body = meshOf(G, 'body'), gD = domBones(gar), bD = domBones(body), st = TOON_STYLE[kind] || TOON_STYLE.crew_m;
  for (const m of [gar, sho, body]) m.pw = Float64Array.from(m.pw, (v) => v / SC);
  const P = (m, i) => new THREE.Vector3(m.pw[i * 3], m.pw[i * 3 + 1], m.pw[i * 3 + 2]);
  const neck = bone('neck_01'), pel = bone('pelvis'), sh = { l: bone('upperarm_l'), r: bone('upperarm_r') }, hand = { l: bone('hand_l'), r: bone('hand_r') }, hip = { l: bone('thigh_l'), r: bone('thigh_r') }, foot = { l: bone('foot_l'), r: bone('foot_r') }, toe = { l: bone('ball_leaf_l'), r: bone('ball_leaf_r') };
  const TORSO = /^(pelvis|spine_0\d|clavicle_[lr]|neck_01)$/;
  // the bare skin the uniform must hide: body vertices weighted to anything but the head, neck and hands (the trimmed source keeps a little arm, calf and spine skin)
  const hide = []; for (let i = 0; i < body.n; i++) if (!/^(Head|neck_01)$|^(hand|thumb|index|middle|ring|pinky)/.test(bD[i])) hide.push(P(body, i));
  const covers = [];   // [shape fn] -> later checked against hide

  // ---- every part is a polar sweep: an axis A->B and a radius per (t, angle) cast from the axis onto the old garment, smoothed
  const grid = triGrid(gar.pw, gar.idx, 0.02);
  const sweep = (A, B, up, nT, nP, { t0 = 0, t1 = 1, maxR = 0.25, keep = null, k = () => 1, capA = false, capB = true, round = 0, cap = null } = {}) => {
    const ax = B.clone().sub(A), L = ax.length(); ax.normalize(); const u = up.clone().addScaledVector(ax, -up.dot(ax)).normalize(), v = new THREE.Vector3().crossVectors(ax, u);
    const R = Array.from({ length: nT }, () => new Array(nP).fill(NaN));
    for (let i = 0; i < nT; i++) { const t = t0 + (t1 - t0) * i / (nT - 1), o = A.clone().addScaledVector(ax, t * L);
      for (let j = 0; j < nP; j++) { const a = j / nP * Math.PI * 2, d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        const h = raycast(gar.pw, gar.idx, o.x, o.y, o.z, d.x, d.y, d.z, 0, maxR, grid); if (h && (!keep || keep(o.clone().addScaledVector(d, h.t)))) R[i][j] = h.t; } }
    // fill misses: along the ring, then along the axis
    for (const row of R) { const ok = row.map((x, j) => isNaN(x) ? -1 : j).filter(j => j >= 0); if (!ok.length) continue; for (let j = 0; j < nP; j++) if (isNaN(row[j])) { let bj = ok[0], bd = 1e9; for (const q of ok) { const dd = Math.min(Math.abs(q - j), nP - Math.abs(q - j)); if (dd < bd) { bd = dd; bj = q; } } row[j] = row[bj]; } }
    for (let i = 0; i < nT; i++) if (isNaN(R[i][0])) { let bi = -1, bd = 1e9; for (let q = 0; q < nT; q++) if (!isNaN(R[q][0]) && Math.abs(q - i) < bd) { bd = Math.abs(q - i); bi = q; } R[i] = bi >= 0 ? R[bi].slice() : new Array(nP).fill(0.05); }
    if (cap) for (let i = 0; i < nT; i++) { const c = cap(t0 + (t1 - t0) * i / (nT - 1)); for (let j = 0; j < nP; j++) R[i][j] = Math.min(R[i][j], c); }   // no bell sleeves: the old flares stay out
    // smooth (wrapping round the ring), style
    const S = R.map((row, i) => row.map((_, j) => { let a = 0, w = 0; for (let di = -3; di <= 3; di++) for (let dj = -3; dj <= 3; dj++) { const ii = i + di; if (ii < 0 || ii >= nT) continue; const kk = Math.exp(-(di * di) / 3.2 - (dj * dj) / 2.2); a += R[ii][(j + dj + nP) % nP] * kk; w += kk; } return a / w * k(i / (nT - 1), j / nP); }));
    // Catmull-Rom in both t and angle: linear blending would leave a crease line along every bin
    const cr = (p0, p1, p2, p3, g) => p1 + 0.5 * g * (p2 - p0 + g * (2 * p0 - 5 * p1 + 4 * p2 - p3 + g * (3 * (p1 - p2) + p3 - p0)));
    const rAt = (t, a) => { const x = Math.min(nT - 1, Math.max(0, (t - t0) / (t1 - t0) * (nT - 1))), i = Math.min(nT - 2, Math.floor(x)), f = x - i, y = ((a / (Math.PI * 2)) % 1 + 1) % 1 * nP, j = Math.floor(y) % nP, g = y - Math.floor(y);
      const row = (ii) => { const r = S[Math.min(nT - 1, Math.max(0, ii))]; return cr(r[(j - 1 + nP) % nP], r[j], r[(j + 1) % nP], r[(j + 2) % nP], g); };
      return cr(row(i - 1), row(i), row(i + 1), row(i + 2), f); };
    const f = (x, y, z) => { const px = x - A.x, py = y - A.y, pz = z - A.z, s = px * ax.x + py * ax.y + pz * ax.z, t = s / L, qx = px - ax.x * s, qy = py - ax.y * s, qz = pz - ax.z * s;
      const cu = qx * u.x + qy * u.y + qz * u.z, cv = qx * v.x + qy * v.y + qz * v.z, rho = Math.hypot(cu, cv), r = rAt(Math.min(t1, Math.max(t0, t)), Math.atan2(cv, cu)); let d = (rho - r) * 0.9;
      if (capB) d = round ? smax(d, (t - t1) * L, round) : t > t1 ? Math.max(d, (t - t1) * L) : d; if (capA && t < t0) d = Math.max(d, (t0 - t) * L); return d; };
    const grow = (p, need) => { const q = p.clone().sub(A), t = q.dot(ax) / L, cu = q.dot(u), cv = q.dot(v), i = Math.round((Math.min(t1, Math.max(t0, t)) - t0) / (t1 - t0) * (nT - 1)), j = Math.round(((Math.atan2(cv, cu) / (Math.PI * 2)) % 1 + 1) % 1 * nP) % nP;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) if (S[i + di]) S[i + di][(j + dj + nP) % nP] += need * (di || dj ? 0.6 : 1); };
    return { f, grow, A, B, ax, L, t0, t1, R, S };
  };
  const yTop = neck.y - 0.012, yBot = hip.l.y - 0.13, shX = Math.abs(sh.l.x);
  const spineZ = (y) => { const ch = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01'].map(bone); for (let q = 0; q < ch.length - 1; q++) if (y <= ch[q + 1].y) { const f = Math.max(0, (y - ch[q].y) / (ch[q + 1].y - ch[q].y)); return ch[q].z + (ch[q + 1].z - ch[q].z) * f; } return ch[ch.length - 1].z; };
  const torsoK = (t, a) => { const c = Math.cos(a * Math.PI * 2), sn = Math.sin(a * Math.PI * 2), side = c * c, front = sn > 0 ? sn * sn : 0;   // squared: no crease down the front and back
    return 1 + side * ((st.shoulder - 1) * sstep(0.72, 0.88, t) + (st.waist - 1) * sstep(0.28, 0.42, t) * (1 - sstep(0.55, 0.68, t)) + (st.hip - 1) * (1 - sstep(0.12, 0.3, t))) + front * (st.chest - 1) * sstep(0.55, 0.72, t) * (1 - sstep(0.86, 0.96, t)); };
  // the torso ray stops at the sleeve openings: keep only hits inside the shoulder line (the arm sweeps make the shoulders)
  const torsoS = sweep(new THREE.Vector3(0, yBot, spineZ(yBot)), new THREE.Vector3(0, yTop, spineZ(yTop)), new THREE.Vector3(1, 0, 0), 30, 24, { maxR: 0.24, keep: (p) => Math.abs(p.x) < shX + 0.02, k: torsoK, capA: true, round: 0.06 });
  const armEnd = (s) => hand[s].clone().setX(hand[s].x + Math.sign(hand[s].x) * 0.012), armBeg = (s) => sh[s].clone().setX(sh[s].x * 0.7);
  const cuff = (t) => 1 + 0.09 * Math.exp(-(((t - 0.955) / 0.025) ** 2));
  // a fitted sleeve, shoulder to wrist (crew_m frame): the old sleeves set it where they are narrower; skin poking through still widens it (below)
  const armCap = (t) => 0.056 - 0.02 * sstep(0.2, 0.95, t) + 0.004 * Math.exp(-(((t - 0.3) / 0.12) ** 2));
  const legCap = (t) => 0.095 - 0.045 * sstep(0.1, 0.85, t);   // fitted trouser legs: a robe or wide trousers would web between the legs
  const arms = {}, legs = {}, ank = { l: foot.l.clone().setY(foot.l.y + 0.06), r: foot.r.clone().setY(foot.r.y + 0.06) };
  for (const s of ['l', 'r']) {
    arms[s] = sweep(armBeg(s), armEnd(s), new THREE.Vector3(0, 1, 0), 26, 16, { t0: 0.1, maxR: 0.12, cap: armCap, k: (t) => (st.arm + (1 - st.arm) * (1 - sstep(0.1, 0.35, t))) * cuff(t) });
    legs[s] = sweep(hip[s].clone().setY(hip[s].y + 0.02), ank[s], new THREE.Vector3(0, 0, 1), 30, 16, { t0: 0.06, maxR: 0.16, cap: legCap, k: (t) => st.leg + (1 - st.leg) * (1 - sstep(0.06, 0.3, t)), keep: (p) => Math.sign(p.x) === Math.sign(hip[s].x) || Math.abs(p.x) < 0.01 });
  }
  // ---- collar band round the neck base
  let nrx = 0, nrz = 0, ncz = 0, nn = 0; for (let i = 0; i < body.n; i++) { if (bD[i] !== 'neck_01') continue; const p = P(body, i); if (Math.abs(p.y - yTop) > 0.025) continue; nrx = Math.max(nrx, Math.abs(p.x)); ncz += p.z; nn++; }
  ncz /= nn || 1; for (let i = 0; i < body.n; i++) { if (bD[i] !== 'neck_01') continue; const p = P(body, i); if (Math.abs(p.y - yTop) > 0.025) continue; nrz = Math.max(nrz, Math.abs(p.z - ncz)); }
  const cA = nrx + 0.013, cB = nrz + 0.013, cY0 = yTop - 0.04, cY1 = yTop + 0.03;
  const collar = (x, y, z) => { const u = x / cA, v = (z - ncz) / cB, e = Math.hypot(u, v); return Math.max((e - 1) * Math.min(cA, cB), cY0 - y, y - cY1 - (z - ncz) * 0.25); };   // the band dips toward the front
  // shoulders slope down from the collar to the shoulder point
  const slopeY = (x) => Math.max(yTop + 0.01 - 0.42 * Math.max(0, Math.abs(x) - (nrx + 0.01)), sh.l.y + 0.05);
  let lift = 0; for (const p of hide) if (Math.abs(p.x) > nrx && Math.abs(p.x) < shX) lift = Math.max(lift, p.y + SKIN_GAP + 0.006 - slopeY(p.x));   // a bulky trapezius raises the slope
  stats.lift = +lift.toFixed(3); const slope = (x, y) => y - slopeY(x) - lift;
  const F = (x, y, z) => { let d = smin(torsoS.f(x, y, z), Math.min(legs.l.f(x, y, z), legs.r.f(x, y, z)), 0.035); d = smin(d, arms.l.f(x, y, z), 0.04); d = smin(d, arms.r.f(x, y, z), 0.04); d = smax(d, slope(x, y), 0.03); return smin(d, collar(x, y, z), 0.012); };
  // widen wherever a hidden skin vertex would show: grow the part whose surface is nearest it (four passes)
  let grown = 0; const parts = [torsoS, arms.l, arms.r, legs.l, legs.r];
  for (let pass = 0; pass < 4; pass++) { let bad = 0;
    for (const p of hide) { if (p.y < 0.28) continue; const d = F(p.x, p.y, p.z); if (d < -SKIN_GAP) continue; bad++; let best = null, bd = Infinity; for (const q of parts) { const dd = Math.abs(q.f(p.x, p.y, p.z)); if (dd < bd) { bd = dd; best = q; } } best.grow(p, d + SKIN_GAP + 0.001); grown++; }
    if (!bad) break; }
  stats.skinFixes = grown;
  const gb = new THREE.Box3(); for (let i = 0; i < gar.n; i++) gb.expandByPoint(P(gar, i)); for (const s of ['l', 'r']) gb.expandByPoint(armEnd(s)); gb.expandByScalar(0.05); gb.min.y = Math.max(gb.min.y, foot.l.y - 0.02);
  // the legs stop inside the boot shafts (top 0.30)
  let suit = meshField((x, y, z) => Math.max(F(x, y, z), 0.2 - y), gb); const raw = suit.idx.length / 3; suit = decimate(suit, 7000, 0.0012); stats.suit = [raw, suit.idx.length / 3, suit.pos.length / 3];
  let missed = 0; for (const p of hide) if (p.y > 0.28 && F(p.x, p.y, p.z) > -0.001) missed++; stats.skinShowing = missed;

  // ---- boots: shaft + foot + sole per side, smooth-joined; the old shoe box sets the foot
  const bootF = (() => { const per = {};
    for (const s of ['l', 'r']) { const sg = Math.sign(foot[s].x) || 1, bx = new THREE.Box3(); for (let i = 0; i < sho.n; i++) { const p = P(sho, i); if (Math.sign(p.x) === sg) bx.expandByPoint(p); }
      const legAt = (y) => { let r = 0.03; for (let a = 0; a < 6.28; a += 0.4) { const L = legs[s], c = L.A.clone().addScaledVector(L.ax, (L.A.y - y) / (L.A.y - L.B.y) * L.L); for (let q = 0.01; q < 0.2; q += 0.002) if (L.f(c.x + Math.cos(a) * q, c.y, c.z + Math.sin(a) * q) > 0) { r = Math.max(r, q); break; } } return r; };
      const yS = 0.30, sR0 = legAt(ank[s].y + 0.02) + 0.012, sR1 = legAt(yS) + 0.012, c0 = ank[s].clone().setY(0.05), c1 = new THREE.Vector3(ank[s].x, yS, ank[s].z + 0.008);
      const fc = new THREE.Vector3((bx.min.x + bx.max.x) / 2, 0.045, (bx.min.z + bx.max.z) / 2 + 0.004), fh = new THREE.Vector3((bx.max.x - bx.min.x) / 2 + 0.006, 0.05, (bx.max.z - bx.min.z) / 2 + 0.008);
      per[s] = { c0, c1, sR0, sR1, fc, fh, toeZ: toe[s].z };
    }
    return (x, y, z) => { let best = Infinity;
      for (const s of ['l', 'r']) { const b = per[s];
        // shaft: round cone c0 -> c1
        const ax = b.c1.clone().sub(b.c0), L = ax.length(); ax.normalize(); const px = x - b.c0.x, py = y - b.c0.y, pz = z - b.c0.z, t = (px * ax.x + py * ax.y + pz * ax.z) / L, tc = Math.min(1, Math.max(0, t));
        const r = b.sR0 + (b.sR1 - b.sR0) * tc, rad = Math.hypot(px - ax.x * t * L, py - ax.y * t * L, pz - ax.z * t * L) - r; let shaft = rad; if (t > 1) shaft = Math.max(shaft, (t - 1) * L); if (t < 0) shaft = Math.max(shaft, -t * L);
        shaft = Math.max(shaft, y - b.c1.y);   // flat top
        // foot: rounded box, toe rounded off in plan, top sloping down to the toe
        const qx = Math.abs(x - b.fc.x) - b.fh.x, qy = Math.abs(y - b.fc.y) - b.fh.y, qz = Math.abs(z - b.fc.z) - b.fh.z, rr = 0.022;
        let box = Math.hypot(Math.max(qx + rr, 0), Math.max(qy + rr, 0), Math.max(qz + rr, 0)) + Math.min(Math.max(qx + rr, qy + rr, qz + rr), 0) - rr;
        box = Math.max(box, (y - b.fc.y) - b.fh.y + 0.035 * sstep(b.fc.z - 0.02, b.fc.z + b.fh.z, z));
        let d = smin(shaft, box, 0.04); d = Math.max(d, -y - 0.002);   // sole flat on the floor
        best = Math.min(best, d); }
      return best; }; })();
  const bb = new THREE.Box3(); for (let i = 0; i < sho.n; i++) bb.expandByPoint(P(sho, i)); bb.max.y = 0.33; bb.expandByScalar(0.04); for (const s of [ank.l, ank.r]) { bb.min.x = Math.min(bb.min.x, s.x - 0.16); bb.max.x = Math.max(bb.max.x, s.x + 0.16); bb.min.z = Math.min(bb.min.z, s.z - 0.16); } bb.min.y = -0.01;   // the shaft can stand behind the old shoe
  let boots = meshField(bootF, bb); const rawB = boots.idx.length / 3; boots = decimate(boots, 2200, 0.001); stats.boots = [rawB, boots.idx.length / 3];

  // ---- skin, uvs, store
  const uvOf = (M) => { const n = M.pos.length / 3, uv = new Float64Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = 0.5 + M.pos[i * 3] * 0.55 + M.pos[i * 3 + 2] * 0.2; uv[i * 2 + 1] = 1 - M.pos[i * 3 + 1] * 0.52; } return uv; };
  const store = (m, M, srcs) => { const { joints, w } = skinFrom(srcs, M.pos); storeMesh(G, m, { pos: Array.from(M.pos, (v) => v * SC), nor: Array.from(M.nor), joints, weights: packWeights(Array.from(w)), uv: Array.from(uvOf(M)), idx: Array.from(M.idx), targets: [], keep: 0, rawP: null }); };
  store(gar, suit, [{ m: gar }, { m: body, keep: (i) => !/^(Head|neck_01)$/.test(bD[i]) }]);   // the body too: the old sleeves stop at the elbow, so a cuff skinned from them alone hung off the forearm
  store(sho, boots, [{ m: sho }, { m: gar, keep: (i) => /^calf/.test(gD[i]) && gar.pw[i * 3 + 1] < 0.4 }]);
  for (const m of [gar, sho]) { const mat = J.materials[m.prim.material]; delete mat.pbrMetallicRoughness.baseColorTexture; mat.extras = { ...(mat.extras || {}), toon: true }; }
  for (const M of [suit, boots]) for (let i = 0; i < M.pos.length; i++) M.pos[i] *= SC;
  return { F, bootF, suit, boots, SC };
}
