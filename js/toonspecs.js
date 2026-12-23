// Eyewear and earrings for the drawn heads (js/toonhead.js): round and square glasses, cat eyes, aviators, a neon visor, slatted party shades; hoops, triangles, buttons.
//   specsOf(seed, opts)            what a person wears: { eye, ear, frame, lens, drop } or null (most people wear nothing)
//   attachSpecs(sm, base, who)     hangs it on the head: one small mesh on the head bone, geometry cached per body kind and design, one shared material
// Every piece carries its own ink line (a slightly bigger dark copy behind it), so it needs no outline hull. Cel + TV set only.
import * as THREE from 'three';
import { LOOK } from './look.js';

const hash = (s, k) => { let h = Math.imul((s >>> 0) ^ 0x3c6ef372, 2654435761) ^ Math.imul(k + 1, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2d); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pick = (list, r) => { let n = 0; for (const [, w] of list) n += w; r *= n; for (const [k, w] of list) if ((r -= w) < 0) return k; return list[0][0]; };
const FRAMES = [0x14121c, 0xc02018, 0xf2b01c, 0x1468d8, 0xe83a90, 0x18a898, 0xf0ece0, 0x6a3a1c], NEON = [0xff3a9a, 0x28d8ff, 0xb6f024, 0xff8a1a, 0x9a4cff], INK = 0x0a0610;

export function specsOf(seed, { female = false, own = null } = {}) {   // own: a look from the character builder (js/looks.js)
  const h = (k) => hash(seed, k), given = (v) => v === 'none' ? null : v;
  const eye = own ? given(own.glasses) : h(1) < 0.3 ? pick([['round', 3], ['square', 3], [female ? 'cat' : 'aviator', 2.4], ['aviator', 1.2], ['visor', 1.2], ['slats', 0.7]], h(2)) : null, ear = own ? given(own.earrings) : h(3) < (female ? 0.62 : 0.2) ? pick([['hoop', 3], ['triangle', female ? 2 : 0.4], ['button', 2]], h(4)) : null;
  if (!eye && !ear) return null; const of = (a, r) => a[Math.floor(r * a.length)];
  return { eye, ear, frame: eye === 'aviator' ? 0xe0a828 : eye === 'slats' ? of(NEON, h(5)) : eye === 'visor' ? of([0x14121c, 0xf0ece0], h(5)) : of(FRAMES, h(5)), lens: eye === 'visor' ? of(NEON, h(6)) : 0x241c34, drop: ear === 'hoop' ? 0xf0b428 : of(NEON, h(7)) };
}

// ---------------------------------------------------------------- shapes: the rim of one lens round its middle (mm), the person's left side (+x outwards)
const superE = (rx, ry, n, N = 28) => Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * rx, Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * ry]; });
const RIMS = {
  round: { at: [33, -3], w: 4, pts: superE(25, 24.5, 2) },
  square: { at: [33.5, -4], w: 4.8, pts: superE(26, 22, 4.5).map(([x, y]) => [x + (y > 0 ? 1.4 : -1.4), y]) },
  cat: { at: [33, -1], w: 4.4, pts: superE(23, 16, 2.6).map(([x, y]) => [x, y + Math.max(0, x / 23) ** 2 * Math.max(0, y / 16 + 0.35) * 9]) },
  aviator: { at: [33, -5], w: 1.8, lens: true, pts: superE(25, 20, 2.7).map(([x, y]) => [x * (y < 0 ? 1 + y / 20 * 0.22 : 1) + (y < 0 ? 2 : 0), y < 0 ? y * 1.15 : y]) },
};
class Soup {
  constructor(put) { this.P = []; this.N = []; this.C = []; this.put = put; }
  tri(a, b, c, col) { for (const f of [a, b, c]) { const p = this.put(f); this.P.push(p.x, p.y, p.z); this.C.push(col.r, col.g, col.b); } }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function build(base, S) {
  const U = base.userData, mm = 1e-3, col = (h, k = 1) => new THREE.Color(h).multiplyScalar(k), ink = col(INK), so = new Soup(U.toMesh), fr = col(S.frame), z0 = Math.max(U.front(0.031, 0.016), U.front(0.031, -0.02), U.front(0.012, 0.004)) + 0.007;
  const zAt = (x) => z0 - 3.4 * x * x;   // the front wraps a little round the face
  const flat = (x, y, lift = 0) => V(x, y, zAt(x) + lift), E = U.ear;
  // a ribbon between two outlines, with its outer side running back so it has some thickness from the side
  const ribbon = (inn, out, lift, back, c) => { const n = inn.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = inn[i], b = inn[j], d = out[j], e = out[i]; so.quad(flat(a[0], a[1], lift), flat(b[0], b[1], lift), flat(d[0], d[1], lift), flat(e[0], e[1], lift), c); if (back) so.quad(flat(e[0], e[1], lift), flat(d[0], d[1], lift), flat(d[0], d[1], lift - back), flat(e[0], e[1], lift - back), c); } };
  const fill = (pts, lift, c) => { const m = pts.reduce((q, p) => [q[0] + p[0] / pts.length, q[1] + p[1] / pts.length], [0, 0]); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; so.tri(flat(m[0], m[1], lift), flat(p[0], p[1], lift), flat(q[0], q[1], lift), c); }); };
  const grow = (pts, d) => pts.map(([x, y], i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [x + ty / l * d, y - tx / l * d]; });
  const bar = (a, b, r, c, wide = 1) => { const d = b.clone().sub(a).normalize(), u = V(0, 1, 0).addScaledVector(d, -d.y).normalize().multiplyScalar(r * wide), w = u.clone().normalize().cross(d).multiplyScalar(r), k = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([p, q]) => u.clone().multiplyScalar(p).addScaledVector(w, q)); for (let i = 0; i < 4; i++) { const p = k[i], q = k[(i + 1) % 4]; so.quad(a.clone().add(p), b.clone().add(p), b.clone().add(q), a.clone().add(q), c); } so.quad(...k.map(p => a.clone().add(p)), c); so.quad(...k.map(p => b.clone().add(p)), c); };
  const temples = (x, y, c, wide) => { for (const s of [-1, 1]) { const a = V(s * x, y, zAt(x) - 0.002), b = V(s * (E.x + 0.004), E.y + 0.017, E.z + 0.004), m = V(s * Math.max(x + 0.004, E.x + 0.006), y + 0.001, zAt(x) - 0.02); for (const [r, q] of [[0.0011, c]]) { bar(a, m, r * 1.2, q, wide); bar(m, b, r, q, wide); } } };
  const slash = (cx, cy, w, h, lift, c) => so.quad(flat(cx - w, cy - h, lift), flat(cx - w * 0.2, cy - h, lift), flat(cx + w, cy + h, lift), flat(cx + w * 0.2, cy + h, lift), c);
  const R = RIMS[S.eye];
  if (R) {
    for (const s of [-1, 1]) { const pts = R.pts.map(([x, y]) => [s * (R.at[0] + x) * mm, (R.at[1] + y) * mm]); if (s < 0) pts.reverse(); const o = grow(pts, R.w * mm), li = 0.8 * mm;
      ribbon(grow(pts, -li), grow(o, li), -0.0006, 0, ink); ribbon(pts, o, 0, 0.003, fr);
      if (R.lens) { fill(pts, -0.0009, col(S.lens)); slash((s * R.at[0] - 5) * mm, (R.at[1] + 4) * mm, 0.007, 0.008, -0.0004, col(0x9ab4e8)); slash((s * R.at[0] + 4) * mm, (R.at[1] + 4) * mm, 0.0045, 0.008, -0.0004, col(0x5a6ab0)); }
    }
    const inX = R.at[0] - Math.max(...R.pts.map(p => p[0])) - R.w, y = (R.at[1] + (S.eye === 'aviator' ? 11 : 6)) * mm; for (const [r, c, l] of [[2.2, ink, -0.0005], [1.4, fr, 0.0002]]) { const x = (inX + 1.4) * mm, rr = r * mm; so.quad(flat(-x, y - rr, l), flat(x, y - rr, l), flat(x, y + rr, l), flat(-x, y + rr, l), c); if (S.eye === 'aviator') so.quad(flat(-x * 2.4, y + 0.008 - rr, l), flat(x * 2.4, y + 0.008 - rr, l), flat(x * 2.4, y + 0.008 + rr, l), flat(-x * 2.4, y + 0.008 + rr, l), c); }
    temples((R.at[0] + Math.max(...R.pts.map(p => p[0])) + R.w * 0.6) * mm, (R.at[1] + 7) * mm, fr, 1.7);
  } else if (S.eye) {   // one piece across both eyes
    const top = 19, bot = -18, half = 63, N = 24, up = [], lo = []; for (let i = 0; i <= N; i++) { const u = i / N * 2 - 1, x = u * half, q = Math.abs(u); up.push([x * mm, (top - 3 * q ** 4) * mm]); lo.push([x * mm, (bot + 5 * q ** 3 + 9 * Math.exp(-((x / 9) ** 2))) * mm]); }
    const strip = (t0, t1, lift, c, i0 = 0, i1 = N) => { const at = (i, t) => { const a = lo[i], b = up[i]; return flat(a[0], a[1] + (b[1] - a[1]) * t, lift); }; for (let i = i0; i < i1; i++) so.quad(at(i, t0), at(i + 1, t0), at(i + 1, t1), at(i, t1), c); };
    const o = [...up, ...lo.slice().reverse()]; fill(grow(o, -0.9 * mm).concat(), -0.0008, ink);
    if (S.eye === 'visor') { strip(0, 1, 0, fr); strip(0.2, 0.84, 0.0004, col(S.lens)); strip(0.55, 0.7, 0.0008, col(S.lens).lerp(new THREE.Color(1, 1, 1), 0.65), 3, 10); strip(0.2, 0.34, 0.0007, col(S.lens, 0.45)); }
    else for (let k = 0; k < 5; k++) strip(k / 5 + 0.03, k / 5 + 0.14, 0.0002 + (k % 2) * 1e-5, fr);
    temples(half * mm * 0.98, 5 * mm, fr, 2.4);
  }
  if (S.ear) for (const s of [-1, 1]) {   // earrings hang from the lobe, turned a little to the front so they read as a shape
    const c = V(s * (E.x + 0.006), E.y - 0.026 * E.w, E.z + 0.007), rx = V(s * 0.72, 0, -0.7), P = (x, y, l = 0) => c.clone().addScaledVector(rx, x * mm).add(V(0, y * mm, 0)).addScaledVector(V(s * 0.7, 0, 0.72), l), dc = col(S.drop);
    const loop = (pts, w, cc, l) => { for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], g = (p) => { const m = Math.hypot(p[0], p[1] - pts.cy) || 1; return [p[0] + p[0] / m * w, p[1] + (p[1] - pts.cy) / m * w]; }, d = g(b), e = g(a); so.quad(P(a[0], a[1], l), P(b[0], b[1], l), P(d[0], d[1], l), P(e[0], e[1], l), cc); } };
    if (S.ear === 'hoop') { const mk = (r) => Object.assign(Array.from({ length: 18 }, (_, i) => [Math.cos(i / 9 * Math.PI) * r, -14 + Math.sin(i / 9 * Math.PI) * r]), { cy: -14 }); loop(mk(12), 5.6, ink, -0.0004); loop(mk(13.2), 3.2, dc, 0.0002); }
    else if (S.ear === 'triangle') { for (const [k, cc, l] of [[1.2, ink, -0.0004], [1, dc, 0.0002]]) so.tri(P(0, -18 + 20 * k, l), P(-15 * k, -18 - 12 * k, l), P(15 * k, -18 - 12 * k, l), cc); so.tri(P(0, -11, 0.0006), P(-6, -24, 0.0006), P(6, -24, 0.0006), col(0xfff4d8)); }
    else for (const [r, cc, l] of [[11, ink, 0], [9.3, dc, 0.0005], [3.6, col(0xfff4d8), 0.0009]]) for (let i = 0; i < 14; i++) { const q = (j) => P(Math.cos(j / 7 * Math.PI) * r, -4 + Math.sin(j / 7 * Math.PI) * r, l); so.tri(P(0, -4, l), q(i), q(i + 1), cc); }
  }
  const n = so.P.length / 3, g = new THREE.BufferGeometry(), nf = U.toMesh(V(0, 0, 1)).sub(U.toMesh(V(0, 0, 0))).normalize(), si = base.attributes.skinIndex.getX(0), up = U.toMesh(V(0, 1, 0)).sub(U.toMesh(V(0, 0, 0))).normalize(); nf.addScaledVector(up, 0.35).normalize();
  g.setAttribute('position', new THREE.Float32BufferAttribute(so.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(so.C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => nf.getComponent(i % 3)), 3));   // one flat tone: a drawing on the face
  const SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4); for (let i = 0; i < n; i++) { SI[i * 4] = si; SW[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); g.computeBoundingSphere(); return g;
}
let MAT = null;
function mat() {
  if (MAT) return MAT; MAT = new THREE.MeshStandardMaterial({ name: 'specs', vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }); MAT.userData.shared = true;   // everyone's: js/portraits.js must not dispose it with a face
  Object.defineProperty(MAT, 'visible', { get: () => LOOK.value > 0.5, set() {}, configurable: true }); return MAT;
}
/** sm: the person's toonhead mesh; base: the body kind's head geometry (js/toonhead.js buildToonHead); S: specsOf() */
export function attachSpecs(sm, base, S) {
  if (!S) return null; const key = JSON.stringify(S), C = base.userData.specs || (base.userData.specs = {}), geo = C[key] || (C[key] = build(base, S)), m = new THREE.SkinnedMesh(geo, mat());
  m.name = 'specs'; m.position.copy(sm.position); m.quaternion.copy(sm.quaternion); m.scale.copy(sm.scale); m.bindMode = sm.bindMode; sm.parent.add(m); m.bind(sm.skeleton, sm.bindMatrix); m.frustumCulled = false; m.castShadow = false; return m;
}
