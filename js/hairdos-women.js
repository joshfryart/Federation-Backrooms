// The hairdos of the women (crew_f, crew_f2): the 1980s had an accident and all their hairstyles got loose. Entry: see js/hairkit.js. How often each is worn: WOMEN_WORN.
import { cloud, jit, curlBump, FRO_FROM, TOP_FROM } from './hairkit.js';
import * as THREE from 'three';
const cyl = (a, r, y, z = -0.012) => [Math.sin(a) * r, y, Math.cos(a) * r + z], rnd = (a, b) => a + Math.random() * (b - a), BOTH = [-1, 1];
const LOCK = [0.5, 1, 1.15, 0.95, 0.52, 0];
// one lock falling round the head at azimuth a: out of the scalp at ph, teased up by `up`, widest at r, down to y and flicked out by f (and up again by fy); tw: how far it wanders round the head
const fall = (K, a, { ph = 0.35, up = 0.035, r = 0.15, y = -0.22, f = 0.04, fy = 0.012, tw = 0, w = 0.04, belly = 0.92, ...o } = {}) => { const t = 0.055, m = t + (y - t) * 0.33, b = t + (y - t) * 0.68, v = Math.random() < 0.5 ? 0.13 : -0.13;   // v: the S in it
 
  K.path([K.on(a, ph, -0.012), K.on(a, ph + 0.4, up), cyl(a + tw * 0.2, r, t), cyl(a + tw * 0.7 + v, r * 1.02, m), cyl(a + tw - v * 0.7, r * belly, b), cyl(a + tw * 1.25, r * belly + f, y + fy)], w, { th: 0.62, prof: LOCK, rings: 12, sides: 6, smooth: 1, ...o }); };
// a loose lock down each cheek, over the straight edge of the shell
const cheeks = (K) => { for (const s of BOTH) K.path([K.on(s * 0.62, 0.6, -0.006), K.on(s * 0.72, 0.9, 0.022), [s * 0.103, 0.035, 0.088], [s * 0.112, -0.03, 0.08], [s * 0.094, -0.085, 0.078], [s * 0.128, -0.155 + s * 0.015, 0.07]], 0.03, { th: 0.5, prof: LOCK, rings: 12, sides: 6, smooth: 1 }); };
// a ruffled scrunchie round an axis: a ring of cloth in the person's tie colour
const ring = (K, at, axis, r, w, o = {}) => { const n = Math.hypot(...axis), d = axis.map((q) => q / n), e = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [d[2], 0, -d[0]], k = e[0] * d[0] + e[1] * d[1] + e[2] * d[2], e1 = e.map((q, i) => q - k * d[i]), l = Math.hypot(...e1), A = e1.map((q) => q / l), B = [d[1] * A[2] - d[2] * A[1], d[2] * A[0] - d[0] * A[2], d[0] * A[1] - d[1] * A[0]], P = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 * Math.PI; P.push(at.map((q, j) => q + (A[j] * Math.cos(t) + B[j] * Math.sin(t)) * r)); }
  K.path(P, w, { th: 1, prof: Array.from({ length: 21 }, (_, i) => i % 2 ? 0.78 : 1.1), rings: 20, sides: 6, dye: 2, ...o }); };
// a headband lying on the shell: ph(az) is its height
const band = (K, ph, w, lift = 0, o = {}) => { const P = []; for (let i = 0; i <= 20; i++) { const a = Math.PI + i / 20 * 2 * Math.PI; P.push(K.on(a, ph(a), lift)); } K.path(P, w, { th: 0.4, prof: [1, 1], rings: 30, sides: 6, dye: 2, ...o }); };
// stray hairs standing off the crown and the sides
const strays = (K, n, len = 0.09, from = 0.1, to = 1) => { for (let i = 0; i < n; i++) { const a = 1.35 + ((i * 0.382 + 0.1) % 1) * 3.6, ph = rnd(Math.max(0.35, from), to + 0.1), t = (i % 2 ? 1 : -1) * rnd(0.25, 0.5), l = len * rnd(0.4, 0.75); K.wisp([K.on(a, ph, 0), K.on(a + t * 0.4, ph + 0.12, l * 0.7), K.on(a + t, ph + 0.35, l), K.on(a + t * 1.3, ph + 0.6, l * 0.75), K.on(a + t * 1.2, ph + 0.8, l * 1.1)], 0.006, { sides: 4, rings: 9 }); } };
// short locks escaping at the nape
const nape = (K, L) => { for (const [a, y, w] of L) { const q = K.on(Math.PI + a, 1.72, -0.008); K.path([q, [q[0], q[1] - 0.035, q[2] - 0.004], [q[0] * 1.05, (q[1] + y) / 2 - 0.02, q[2] + 0.004], [q[0] * 1.3 + 0.006, y, q[2] - 0.025]], w, { th: 0.6, prof: [0.8, 1, 0.7, 0], rings: 9, sides: 5, smooth: 1 }); } };
// a round tuft, for the edge of a cloud of hair
const tuft = (K, p, e, r) => K.path([p.map((q, i) => q - e[i] * r * 0.9), p, p.map((q, i) => q + e[i] * r * 0.9)], r, { th: 1, prof: [0.35, 0.85, 1.05, 0.85, 0.25], rings: 6, sides: 8, smooth: 1, dye: 0, shine: 2 });
// how far a ray from the head's centre runs inside an ellipsoid standing off it (0 outside)
const ell = (C, S) => (d) => { let a = 0, b = 0, c = -1; const v = [d.x, d.y, d.z]; for (let i = 0; i < 3; i++) { a += (v[i] / S[i]) ** 2; b += v[i] * C[i] / S[i] ** 2; c += (C[i] / S[i]) ** 2; } const q = b * b - a * c; return q > 0 ? Math.max(0, (b + Math.sqrt(q)) / a) : 0; };
// a crimped lock: the path P bent sideways and in and out at every ring, two rings a wave, so the zigzag shows from every side
const zig = (K, P, w, waves, amp = 0.0085, o = {}) => { const cv = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p))), n = waves * 2, Q = []; for (let i = 0; i <= n; i++) { const s = i / n, q = cv.getPointAt(s), d = cv.getTangentAt(s), e = new THREE.Vector3(q.x, q.y * 0.4, q.z).cross(d).normalize(), f = d.clone().cross(e), a = (i % 2 ? 1 : -1) * amp * Math.min(1, s * 5); Q.push(q.addScaledVector(e, a).addScaledVector(f, a * 0.6).toArray()); }
  K.path(Q, w, { th: 0.55, prof: [0.55, 1, 1.1, 1.1, 1, 0.4], rings: n, sides: 4, even: 1, ...o }); };
// a fat ringlet: a thick strand wound close, so the coils touch
const ringlet = (K, P, r, pitch = 0.055) => { const cv = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p))), n = Math.max(1.5, cv.getLength() / pitch); K.curl(P, r * 0.62, n, r, { th: 0.85, prof: [0.7, 1, 1.05, 1, 0.9, 0.35], sides: 4, rings: Math.round(n * 7), even: 1, smooth: 1, dir: P[P.length - 1][0] > 0 ? 1 : -1 }); };
const HIVE = [ell([0, 0.05, -0.02], [0.115, 0.115, 0.118]), ell([0.035, 0.13, -0.025], [0.108, 0.085, 0.104]), ell([0.105, 0.18, -0.03], [0.095, 0.072, 0.09])];
// == wound: a fat cord wound round a ball (radius R across, H along the axis) from its top to its foot, leaving it at the angle `end` (0 = outwards) and running on through `tail`; s mirrors it to the other side of the head
const wound = (K, s, C, axis, R, H, turns, w, tail, { end = 0, p0 = 0.12, p1 = 2.0, wob = 0.1, ...o } = {}) => { const l = Math.hypot(...axis), d = axis.map((q) => q / l), e = [1 - d[0] * d[0], -d[0] * d[1], -d[0] * d[2]], m = Math.hypot(...e), A = e.map((q) => q / m), B = [d[1] * A[2] - d[2] * A[1], d[2] * A[0] - d[0] * A[2], d[0] * A[1] - d[1] * A[0]], P = [], n = Math.ceil(turns * 8);
  for (let i = 0; i <= n; i++) { const q = i / n, p = p0 + (p1 - p0) * q, a = end - (1 - q) * turns * 2 * Math.PI, k = R * Math.sin(p) * (1 + wob * Math.sin(a * 1.5 + 1)); P.push(C.map((c, j) => c + d[j] * Math.cos(p) * H + (A[j] * Math.cos(a) + B[j] * Math.sin(a)) * k)); }
  K.puff([s * C[0], C[1], C[2]], [R * 0.86, H * 0.86, R * 0.86], 0, 1);
  K.path([...P, ...tail].map(([x, y, z]) => [s * x, y, z]), w, { th: 0.95, prof: [0.6, 1, 1, 1, 1, 1, 1.05, 1, 0.75, 0], rings: Math.round(turns * 14) + tail.length * 3, sides: 6, smooth: 1, dye: 0, ...o }); };
// a fat loose end: thick in the middle, a point at the tip
const loose = (K, P, w, o = {}) => K.path(P, w, { th: 0.7, prof: [0.7, 1, 1.1, 0.95, 0.6, 0], rings: P.length * 2 + 2, sides: 6, smooth: 1, ...o });
// == end
const froBand = (th) => 1.0 + 0.56 * (1 - Math.cos(th)) / 2, froBall = cloud(0.137, 0.07, 32, 0.06, -0.014);

export const WOMEN = {
  // glam metal: three layers of teased locks all round, no two alike
  mane: { w: 0, locks: (K) => {
    for (const s of BOTH) { for (const [a, r, y, f] of [[1.05, 0.135, -0.155, 0.05], [1.65, 0.15, -0.235, 0.075], [2.2, 0.155, -0.27, 0.05], [2.8, 0.15, -0.3, 0.02]]) fall(K, s * a + jit(0.12), { r, y: y + jit(0.03), f, w: 0.046, up: 0.025, sides: 5, rings: 11, tw: s * jit(0.3) });
      for (const [a, r, y, f] of [[0.98, 0.16, -0.09, 0.075], [1.5, 0.185, -0.13, 0.085], [2.05, 0.185, -0.18, 0.08], [2.65, 0.175, -0.16, 0.06]]) fall(K, s * a + jit(0.25), { r, y: y + jit(0.05), f, fy: 0.03, w: 0.038, sides: 5, rings: 11, ph: 0.25, up: 0.06, tw: jit(0.5) });
      K.path([[s * 0.01, 0.09, 0.04], [s * 0.035, 0.165, 0.07], [s * 0.095, 0.155, 0.085], [s * 0.145, 0.085, 0.075], [s * 0.19, 0.075 + s * 0.012, 0.06]], 0.034, { th: 0.7, prof: LOCK, rings: 11, sides: 5, smooth: 1 }); }
    for (const s of BOTH) { K.path([K.on(s * 0.5, 0.45, 0), K.on(s * 0.68, 0.7, 0.05), [s * 0.122, 0.04, 0.092], [s * 0.096, -0.04, 0.085], [s * 0.1, -0.11, 0.078], [s * 0.15, -0.17 + s * 0.02, 0.085]], 0.034, { th: 0.6, prof: LOCK, rings: 11, sides: 5, smooth: 1 });   // teased, over the straight edges by the cheeks
      K.path([K.on(s * 0.9, 0.7, 0), K.on(s * 0.95, 0.95, 0.035), [s * 0.135, -0.01, 0.055], [s * 0.102, -0.09, 0.062], [s * 0.1, -0.15, 0.062], [s * 0.145, -0.215 + s * 0.012, 0.075]], 0.034, { th: 0.6, prof: LOCK, rings: 11, sides: 5, smooth: 1 }); }
    for (const [a, b, h, p] of [[-0.62, -0.85, 0.05, 1.2], [-0.36, -0.5, 0.06, 1.3], [-0.1, 0.02, 0.055, 1.2], [0.14, 0.32, 0.065, 1.32], [0.42, 0.62, 0.05, 1.22]]) K.path([K.on(a * 0.8, 0.35, 0), K.on(a, 0.55, h), K.on(a, 0.85, h * 0.85), K.on(a * 1.05, 1.05, 0.032), K.on(b, p, 0.016)], 0.028, { th: 0.6, prof: [0.6, 1, 1.1, 0.8, 0], rings: 9, sides: 5, smooth: 1 });   // the fringe, backcombed
    for (const [a, l, w] of [[0.25, 0.07, 0.03], [-0.6, 0.085, 0.034], [1.1, 0.08, 0.034], [2.0, 0.095, 0.036], [-1.6, 0.095, 0.036], [-2.4, 0.08, 0.034], [3.0, 0.1, 0.036]]) K.path([K.on(a, 0.2, -0.01), K.on(a, 0.32, 0.075), K.on(a + 0.25, 0.65, l + 0.02), K.on(a - 0.05, 1.0, l * 0.9), K.on(a + 0.15, 1.2, l + 0.075)], w, { th: 0.7, prof: LOCK, rings: 9, sides: 5, smooth: 1 });
    for (const [a, p, l] of [[0.5, 0.35, 0.13], [-0.9, 0.45, 0.15], [1.9, 0.5, 0.15], [-2.3, 0.4, 0.14], [3.1, 0.7, 0.13]]) K.path([K.on(a, p, 0), K.on(a, p, l * 0.5), K.on(a + 0.15, p + 0.12, l * 0.85), K.on(a + 0.3, p + 0.4, l * 1.05)], 0.024, { th: 0.7, prof: [1, 1.1, 0.7, 0], rings: 7, sides: 5, smooth: 1 });   // teased past saving
    strays(K, 5, 0.12, 0.1, 0.8); } },
  // ironed into zigzags, a great triangle
  crimped: { w: 0, locks: (K) => { const drop = (a, r0, r1, y, w, waves, x = 0.028) => zig(K, [[x + Math.sin(a) * 0.006, 0.1, Math.cos(a) * 0.045 - 0.012], K.on(a + jit(0.2), 0.5, rnd(0.03, 0.06)), cyl(a, r0 + jit(0.02), 0.035), cyl(a, (r0 + r1) / 2, (y + 0.035) / 2), cyl(a, r1, y)], w, waves);
    for (let i = 0; i < 12; i++) { const a = 1.0 + i / 11 * 4.28, q = Math.abs(Math.sin(a)); drop(a, 0.135, 0.175 + 0.075 * q, -0.27 + 0.1 * q + jit(0.035), 0.031, 8); }
    for (let i = 0; i < 8; i++) { const a = 1.25 + i / 7 * 3.78, q = Math.abs(Math.sin(a)); drop(a + jit(0.12), 0.165, 0.205 + 0.06 * q, -0.15 + 0.03 * q + jit(0.06), 0.026, 6); }
    for (const s of BOTH) { zig(K, [K.on(s * 0.5, 0.5, 0), K.on(s * 0.68, 0.75, 0.035), [s * 0.112, 0.03, 0.094], [s * 0.086, -0.05, 0.076], [s * 0.086, -0.12, 0.07], [s * 0.106, -0.2 + s * 0.015, 0.082]], 0.029, 8); zig(K, [K.on(s * 0.9, 0.7, 0), K.on(s * 0.92, 0.95, 0.03), [s * 0.12, -0.03, 0.06], [s * 0.115, -0.1, 0.062], [s * 0.15, -0.2, 0.066]], 0.026, 7); }
    for (const [a, b, p] of [[-0.68, -0.8, 1.22], [-0.42, -0.48, 1.34], [-0.17, -0.18, 1.24], [0.08, 0.12, 1.35], [0.33, 0.4, 1.24], [0.6, 0.7, 1.32]]) zig(K, [K.on(a * 0.7, 0.35, 0), K.on(a, 0.6, 0.03), K.on(a, 0.9, 0.03), K.on(b, p, 0.016)], 0.024, 5, 0.007);
    zig(K, [[0.035, 0.09, 0.03], [0.0, 0.145, 0.07], [-0.06, 0.14, 0.11], [-0.128, 0.07, 0.1], [-0.19, -0.02, 0.09]], 0.036, 7);   // the big sweep off the side part
    zig(K, [[0.02, 0.1, 0.05], [0.03, 0.155, 0.0], [-0.01, 0.15, -0.08], [-0.03, 0.08, -0.155], [-0.05, 0.0, -0.19]], 0.034, 7); zig(K, [[0.04, 0.09, 0.0], [0.09, 0.135, -0.04], [0.1, 0.09, -0.12], [0.09, 0.0, -0.185]], 0.03, 6);
    strays(K, 5, 0.09, 0.3, 1); } },
  // a spiral perm: fat ringlets on fat ringlets
  perm: { w: 3, field: { r: cloud(0.09, 0.05, 22, 0.04, -0.02), from: FRO_FROM, soft: 0.018 }, locks: (K) => { const spring = (P, r = 0.036, w = 0.024, pitch = 0.05) => { const cv = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p))), n = Math.max(1.5, cv.getLength() / pitch); K.curl(P, r, n, w, { th: 1, prof: [0.8, 1, 1.05, 1, 1, 0.6], sides: 4, rings: Math.round(n * 7), dir: P[P.length - 1][0] > 0 ? 1 : -1 }); };   // a fat round ringlet: wide coils, one clear stripe a turn
    for (const s of BOTH) for (const [a, r, y] of [[1.25, 0.18, -0.13], [1.75, 0.2, -0.2], [2.3, 0.19, -0.16], [2.84, 0.15, -0.21]]) { const q = s * a + jit(0.08); spring([K.on(q, 0.9, 0.01), K.on(q, 1.15, 0.04), cyl(q, r, y * 0.3), cyl(q, r * 1.06, y + jit(0.03))]); }
    for (const [a, p] of [[0.62, 0.62], [-0.62, 0.62], [1.7, 0.55], [-1.7, 0.55], [2.65, 0.6], [-2.65, 0.6]]) spring([K.on(a, p * 0.35, 0.02), K.on(a, p * 0.9, 0.04), K.on(a + 0.05, p + 0.28, 0.045), K.on(a + 0.05, p + 0.5, 0.04)], 0.042, 0.027, 0.058);
    spring([K.on(Math.PI, 1.35, 0), [0, -0.03, -0.135], [0, -0.13, -0.135]]);
    for (const x of [-0.062, 0.0, 0.062]) spring([[x * 0.8, 0.13, 0.06], [x, 0.145, 0.115], [x * 1.15, 0.112, 0.14], [x * 1.2, 0.085, 0.14]], 0.026, 0.02, 0.044); } },
  // the high side ponytail
  sidetail: { w: 6, locks: (K) => { const k = [0.085, 0.118, -0.02], ax = [0.75, 0.62, -0.05]; ring(K, k, ax, 0.026, 0.021);
    K.path([[0.05, 0.08, -0.015], [0.07, 0.105, -0.018], [0.1, 0.13, -0.02]], 0.03, { th: 1, prof: [1.2, 1, 0.9], rings: 4, sides: 7 });
    const o = { th: 0.7, prof: [0.45, 0.95, 1.2, 1.05, 0.6, 0], rings: 13, sides: 6, smooth: 1 };
    for (const [x, y, z, ex, ey, ez, w] of [[0.24, 0.17, 0.06, 0.29, -0.1, 0.075, 0.044], [0.25, 0.2, -0.01, 0.335, -0.17, 0.0, 0.048], [0.23, 0.19, -0.08, 0.3, -0.19, -0.08, 0.046], [0.2, 0.235, 0.03, 0.4, 0.03, 0.05, 0.036], [0.19, 0.25, -0.05, 0.4, 0.0, -0.08, 0.038], [0.17, 0.2, -0.11, 0.24, -0.12, -0.17, 0.042], [0.2, 0.14, 0.03, 0.225, -0.18, 0.05, 0.04]])
      K.path([[0.092, 0.122, -0.02], [0.13 + jit(0.02), 0.165 + (y - 0.19) * 0.6, z * 0.4 - 0.015], [x, y, z], [x + (ex - x) * 0.4 + 0.025, y * 0.6 + ey * 0.4, z * 0.6 + ez * 0.4 + 0.012], [ex - 0.03, y * 0.25 + ey * 0.75, ez - 0.012], [ex + 0.04, ey - 0.01, ez]], w, o);
    for (const [x, y, z] of [[0.15, 0.3, 0.02], [0.24, 0.29, -0.06], [0.33, 0.2, 0.03]]) K.path([[0.095, 0.125, -0.02], [x * 0.75 + 0.02, y * 0.75, z * 0.5], [x, y, z], [x + 0.05, y + 0.005, z * 1.4]], 0.02, { th: 0.7, prof: [0.8, 1.1, 0.8, 0], rings: 8, sides: 5, smooth: 1 });
    for (const [x, h, f] of [[-0.068, 0.145, -0.045], [-0.038, 0.185, -0.03], [-0.004, 0.2, 0.008], [0.03, 0.18, 0.03]]) K.path([[x * 0.8, 0.075, 0.055], [x, h - 0.02, 0.09], [x + f * 0.4, h, 0.125], [x + f, h - 0.05, 0.148], [x + f * 1.6, 0.078 + jit(0.014), 0.15]], 0.031, { th: 0.7, prof: [0.6, 1, 1.05, 0.7, 0], rings: 10, sides: 6, smooth: 1 });
    for (const [s, y] of [[-1, -0.12], [1, -0.06]]) K.path([[s * 0.08, 0.05, 0.045], [s * 0.112, 0.02, 0.05], [s * 0.1, -0.05, 0.048], [s * 0.125, y, 0.045]], 0.013, { th: 0.6, prof: [0.6, 1, 0.8, 0], rings: 10, sides: 5, smooth: 1 });
    nape(K, [[0.5, -0.15, 0.011], [-0.35, -0.17, 0.013], [0.05, -0.13, 0.012]]);
    strays(K, 5, 0.06, 0.3, 1); } },
  // the fountain
  hightail: { w: 5, locks: (K) => { const z0 = -0.025; ring(K, [0, 0.135, z0], [0, 1, -0.12], 0.027, 0.022);
    K.path([[0, 0.09, z0], [0, 0.125, z0], [0, 0.165, z0 - 0.004]], 0.036, { th: 1, prof: [1.3, 0.9, 0.9], rings: 4, sides: 8, side: [1, 0, 0] });
    for (const [a, r, h, y, w] of [[0.75, 0.16, 0.25, 0.075, 0.036], [1.35, 0.2, 0.235, -0.07, 0.046], [2.0, 0.19, 0.255, -0.16, 0.048], [2.6, 0.18, 0.24, -0.2, 0.048], [3.2, 0.17, 0.265, -0.23, 0.048], [3.8, 0.185, 0.24, -0.17, 0.048], [4.4, 0.2, 0.26, -0.13, 0.046], [4.95, 0.205, 0.235, -0.03, 0.044], [5.6, 0.15, 0.255, 0.09, 0.034]]) { const q = a + jit(0.15), v = jit(0.4);
      K.path([[Math.sin(q) * 0.012, 0.14, Math.cos(q) * 0.012 + z0], cyl(q, r * 0.22, h - 0.03, z0), cyl(q, r * 0.68, h, z0), cyl(q + v, r * 1.04, h * 0.6 + y * 0.4, z0), cyl(q - v, r * 0.94, h * 0.22 + y * 0.78 - 0.01, z0), cyl(q + v, r + 0.06, y - 0.01, z0)], w, { th: 0.72, prof: [0.4, 0.9, 1.15, 1.05, 0.6, 0], rings: 14, sides: 6, smooth: 1 }); }
    for (const [a, r, h] of [[0.2, 0.05, 0.31], [1.7, 0.11, 0.315], [3.6, 0.09, 0.33], [5.1, 0.12, 0.3]]) K.path([[0, 0.15, z0], cyl(a, r * 0.3, h - 0.07, z0), cyl(a, r, h, z0), cyl(a + 0.2, r + 0.07, h - 0.015, z0)], 0.024, { th: 0.75, prof: [0.8, 1.1, 0.8, 0], rings: 9, sides: 5, smooth: 1 });
    for (const [s, y] of [[-1, -0.1], [1, -0.14]]) K.path([[s * 0.08, 0.05, 0.045], [s * 0.118, 0.02, 0.05], [s * 0.1, -0.05, 0.048], [s * 0.13, y, 0.04]], 0.013, { th: 0.6, prof: [0.6, 1, 0.8, 0], rings: 10, sides: 5, smooth: 1 });
    nape(K, [[0.45, -0.14, 0.011], [-0.45, -0.17, 0.013], [0.0, -0.13, 0.012]]);
    strays(K, 5, 0.05, 0.5, 1.1); } },
  // the mall fringe: a frozen wave
  mall: { w: 0, locks: (K) => { const dye = Math.random() < 0.4 ? 1 : 0;   // the whole wave takes the streak, or none of it
    K.path([[0, 0.06, 0.05], [0, 0.14, 0.055], [0, 0.23, 0.035], [0.0, 0.29, 0.06], [0, 0.285, 0.1]], 0.1, { th: 0.24, prof: [0.8, 1, 1.15, 1.1, 0.5], rings: 9, sides: 8, smooth: 1, side: [1, 0, 0], dye });   // the wave itself, sprayed solid
    for (const [x, h, e] of [[-0.08, 0.235, -0.045], [-0.052, 0.3, -0.03], [-0.018, 0.345, -0.005], [0.018, 0.36, 0.02], [0.052, 0.34, 0.045], [0.08, 0.285, 0.065]]) K.path([[x * 0.8, 0.07, 0.075], [x, 0.12, 0.1], [x + e * 0.4, h * 0.66, 0.068], [x + e * 0.8, h - 0.015, 0.062], [x + e, h, 0.115], [x + e + 0.012, h - 0.045, 0.168], [x + e + 0.03, h - 0.1, 0.155 + jit(0.015)]], 0.046, { th: 0.6, prof: [0.6, 0.85, 1.05, 1.2, 1.2, 0.85, 0], rings: 15, sides: 6, smooth: 1, side: [1, 0, 0], dye });
    for (const x of [-0.05, 0.0, 0.05]) K.path([[x * 1.5 + 0.01, 0.31, 0.06], [x * 1.4, 0.28, 0.01], [x * 1.1, 0.2, -0.015], [x, 0.13, -0.06], [x * 1.1, 0.07, -0.13]], 0.05, { th: 0.5, prof: [0.5, 1, 1.05, 1, 0], rings: 10, sides: 6, smooth: 1, side: [1, 0, 0], dye });   // its back
    loose(K, [[-0.05, 0.27, 0.05], [-0.08, 0.34, 0.03], [-0.13, 0.38, 0.03], [-0.19, 0.36, 0.03]], 0.024, { dye }); loose(K, [[0.05, 0.28, 0.04], [0.08, 0.36, 0.01], [0.14, 0.4, 0.0], [0.2, 0.44, 0.0]], 0.022, { dye });   // what the spray did not hold
    for (const s of BOTH) { for (const [y, r, w] of [[0.07, 0.02, 0.042], [-0.01, 0.035, 0.042]]) K.path([[s * 0.06, y + 0.035, 0.07], [s * 0.115, y + 0.03, 0.068], [s * (0.14 + r * 0.5), y - 0.005, 0.02], [s * (0.16 + r), y - 0.03, -0.04], [s * (0.23 + r), y + 0.01, -0.085]], w, { th: 0.55, prof: LOCK, rings: 11, sides: 6, smooth: 1 });
      for (const [a, r, y, f] of [[1.55, 0.145, -0.2, 0.085], [2.15, 0.155, -0.26, 0.06], [2.8, 0.15, -0.3, 0.025]]) fall(K, s * a + jit(0.12), { r, y: y + jit(0.03), f, w: 0.05, tw: jit(0.2) }); }
    cheeks(K);
    fall(K, 3.1, { r: 0.175, y: -0.2, f: 0.04, ph: 0.15, up: 0.05, w: 0.048 }); } },
  // punk: hacked off with the kitchen scissors, and a rat tail nobody would cut
  crop: { w: 4, locks: (K) => { const blade = (a, p, l, w, ta, tp) => K.path([K.on(a, p, -0.02), K.on(a, p, l * 0.35), K.on(a + ta * 0.45, p + tp * 0.35, l * 0.75), K.on(a + ta, p + tp, l)], w, { th: 0.8, prof: [1.1, 1, 0.78, 0.42, 0], rings: 8, sides: 6, smooth: 1 });   // a fat blade, bent over at the end
    for (const [a, p, l, w, ta, tp] of [[0.3, 0.1, 0.29, 0.046, 1.3, 0.2], [2.6, 0.35, 0.27, 0.046, -0.4, 0.15], [-2.1, 0.38, 0.22, 0.044, 0.4, 0.2],   // the crown
      [0.42, 0.62, 0.2, 0.042, 0.35, -0.2], [-0.08, 0.6, 0.26, 0.046, -0.5, -0.25], [-0.62, 0.66, 0.19, 0.042, -0.4, -0.12],   // over the brow, up and away from it
      [1.1, 0.72, 0.24, 0.044, 0.25, -0.05], [-1.15, 0.72, 0.28, 0.044, -0.25, 0.0], [1.85, 0.75, 0.27, 0.046, 0.2, 0.2], [-1.85, 0.75, 0.2, 0.046, -0.2, 0.3], [2.5, 0.88, 0.22, 0.046, 0.2, 0.2], [-2.55, 0.85, 0.28, 0.046, -0.2, 0.15], [3.12, 0.85, 0.23, 0.046, 0.2, 0.25],
      [1.6, 1.12, 0.15, 0.036, 0.3, 0.2], [-1.6, 1.12, 0.18, 0.036, -0.3, 0.2], [2.2, 1.3, 0.17, 0.038, 0.15, 0.2], [-2.2, 1.3, 0.14, 0.038, -0.15, 0.25], [2.85, 1.38, 0.14, 0.038, 0.1, 0.25], [-2.85, 1.38, 0.17, 0.038, -0.1, 0.2]]) blade(a + jit(0.1), p, l * rnd(0.92, 1.1), w, ta + jit(0.25), tp + jit(0.08));
    for (const [x, ex, y] of [[-0.035, -0.09, 0.055], [0.02, -0.03, 0.05]]) K.path([[x + 0.02, 0.09, 0.055], [x, 0.125, 0.1], [(x + ex) / 2, 0.105, 0.13], [ex, y, 0.118]], 0.028, { th: 0.6, prof: [0.6, 1, 0.8, 0], rings: 8, sides: 6, smooth: 1 });
    { const q = K.on(Math.PI, 1.66, -0.012), z = q[2]; K.path([[0, q[1], z], [0.008, -0.075, z - 0.018], [-0.012, -0.14, z - 0.026], [0.02, -0.24, z - 0.055], [-0.02, -0.33, z - 0.09], [0.045, -0.38, z - 0.13]], 0.03, { th: 0.85, prof: [1.1, 1, 0.95, 0.95, 0.75, 0], rings: 16, sides: 6, smooth: 1, dye: 1 });
      ring(K, [0.0, -0.145, z - 0.028], [0.05, 1, 0.3], 0.022, 0.014); } } },
  // the afro, with a sweatband that is losing
  fro: { w: 3, field: { r: (d) => { const g = (Math.acos(Math.max(-1, Math.min(1, d.y))) - froBand(Math.atan2(d.x, d.z))) / 0.17; return g > 0 ? 0.09 : froBall(d) * (1 - 0.4 * Math.exp(-g * g)); }, from: FRO_FROM, soft: 0.018, bump: (th, ph) => 1.3 * curlBump(th, ph) }, locks: (K) => { band(K, froBand, 0.024, 0.0);
    for (let i = 0; i < 23; i++) { const a = i * 2.39996 + 0.4, p = 0.1 + (froBand(a) - 0.3) * Math.sqrt((i + 0.5) / 23), q = K.on(a, p, -0.012), l = Math.hypot(...q); tuft(K, q, q.map((x) => x / l), rnd(0.043, 0.06)); }
    for (const s of BOTH) for (const [a, r, y, z] of [[1.28, 0.112, 0.04, 0.036], [1.55, 0.125, 0.0, 0.042], [1.95, 0.135, 0.015, 0.046], [1.85, 0.125, -0.055, 0.036], [2.4, 0.135, -0.015, 0.05], [2.35, 0.115, -0.085, 0.04], [2.88, 0.135, -0.03, 0.05], [2.85, 0.11, -0.105, 0.042]]) { const q = s * a + jit(0.12), b = [Math.sin(q) * 0.92, y < -0.04 ? -0.4 : -0.1, Math.cos(q) * 0.92]; tuft(K, cyl(q, r - 0.012, y), b, z * rnd(0.95, 1.12)); }   // what the band could not hold, down to the ears and the nape
    for (let i = 0; i < 4; i++) { const a = i * 2.4 + 1, p = 0.3 + 0.2 * i; K.curl([K.on(a, p, 0), K.on(a + 0.1, p + 0.05, 0.045), K.on(a + 0.3, p + 0.15, 0.055), K.on(a + 0.4, p + 0.35, 0.05)], 0.01, 2, 0.009, { sides: 4, rings: 12 }); } } },
  // two great puffs, tied off with scrunchies
  puffs: { w: 5, locks: (K) => { for (const s of BOTH) { const y = s > 0 ? 0.15 : 0.137, x = s * 0.155; ring(K, [s * 0.082, 0.088, -0.022], [s, 0.75, 0], 0.03, 0.017); K.puff([x, y, -0.03], [0.09, 0.088, 0.088], 0.003, 0, 0);
      for (let i = 0; i < 12; i++) { const v = 1 - (i + 0.5) / 12 * 1.8, c = Math.sqrt(1 - v * v), b = i * 2.39996 + 0.5, e = [s * Math.sin(b) * c, v, Math.cos(b) * c]; tuft(K, [x + e[0] * 0.078, y + e[1] * 0.078, -0.03 + e[2] * 0.078], e, rnd(0.032, 0.044)); }
      for (const [b, c] of [[0.4, 0.9], [2.0, 0.5], [3.4, 1.2]]) { const e = [Math.sin(b) * 0.09 * s, Math.cos(b) * 0.09, 0.02 + jit(0.08)]; K.curl([[x + e[0] * 0.8, y + e[1] * 0.8, -0.03 + e[2]], [x + e[0] * 1.2, y + e[1] * 1.2, -0.03 + e[2]], [x + e[0] * 1.6 + s * 0.01, y + e[1] * 1.55 - 0.01 * c, -0.03 + e[2]]], 0.011, 1.7, 0.009, { sides: 4, rings: 11 }); }
      K.curl([[s * 0.08, 0.055, 0.042], [s * 0.105, 0.03, 0.05], [s * 0.1, -0.03, 0.05], [s * 0.108, -0.09 - 0.02 * s, 0.046]], 0.009, 3.2, 0.008, { sides: 4, rings: 20 }); }
    for (const x of [-0.035, -0.008, 0.03]) K.curl([[x, 0.075, 0.075], [x * 1.1, 0.09, 0.105], [x * 1.3, 0.06, 0.112]], 0.007, 1.6, 0.0075, { sides: 4, rings: 10 }); } },
  // space buns coming undone
  buns: { w: 5, locks: (K) => { for (const s of BOTH) { const y = s > 0 ? 0.185 : 0.165, k = s > 0 ? 1 : 1.08;
      wound(K, s, [0.128, y, -0.02], [0.5, 1, 0.25], 0.08 * k, 0.07 * k, 2.2, 0.04, s > 0 ? [[0.262, y - 0.06, -0.01], [0.25, 0.03, 0.0], [0.215, -0.06, 0.0], [0.24, -0.14, 0.0], [0.31, -0.18, -0.01]] : [[0.262, y - 0.05, -0.01], [0.265, 0.02, 0.0], [0.215, -0.08, 0.01], [0.22, -0.18, 0.01], [0.3, -0.255, 0.0]]);
      ring(K, [s * 0.075, 0.105, -0.018], [s * 0.6, 1, 0], 0.04, 0.02);
      loose(K, [[s * 0.12, y + 0.05, -0.02], [s * 0.1, y + 0.11, 0.0], [s * 0.15, y + 0.15, 0.01], [s * 0.215, y + 0.12, 0.01], [s * 0.26, y + 0.14, 0.01]], 0.026);
      loose(K, [[s * 0.1, y, -0.07], [s * 0.1, y + 0.0, -0.13], [s * 0.11, y - 0.08, -0.155], [s * 0.1, -0.02, -0.135], [s * 0.14, -0.12 - s * 0.03, -0.16]], 0.03);
      loose(K, [K.on(s * 0.5, 0.8, -0.004), K.on(s * 0.62, 0.95, 0.024), [s * 0.108, 0.03, 0.066], [s * 0.1, -0.05, 0.062], [s * 0.14, -0.13 + 0.02 * s, 0.055]], 0.022); }
    nape(K, [[0.5, -0.16, 0.02], [-0.35, -0.19, 0.022], [0.08, -0.14, 0.02]]); } },
  // the beehive that lost the fight: slumped over one ear and leaking
  beehive: { w: 5, field: { r: ell([0, 0.06, -0.02], [0.122, 0.105, 0.124]), from: TOP_FROM, soft: 0.03 }, locks: (K) => { band(K, (a) => 0.98 + 0.1 * (1 - Math.cos(a)) - 0.1 * Math.sin(a), 0.02, 0.003);
    const cv = new THREE.CatmullRomCurve3([[0, 0.1, -0.022], [-0.015, 0.18, -0.035], [0.012, 0.28, -0.042], [0.1, 0.355, -0.03]].map((p) => new THREE.Vector3(...p))), R = [0.112, 0.1, 0.076, 0.034], at = (q, a, k) => { const x = Math.min(2.999, q * 3), j = Math.floor(x), r = (R[j] + (R[j + 1] - R[j]) * (x - j)) * k, p = cv.getPoint(q), d = cv.getTangent(q), e = new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(), f = new THREE.Vector3().crossVectors(d, e); return p.addScaledVector(e, Math.cos(a) * r).addScaledVector(f, Math.sin(a) * r).toArray(); };
    K.path([0, 0.33, 0.66, 1].map((q) => cv.getPoint(q).toArray()), 0.108, { th: 1, prof: [1, 0.86, 0.64, 0.3], rings: 9, sides: 10, smooth: 1, dye: 0, side: [1, 0, 0] });
    const P = []; for (let i = 0; i <= 40; i++) { const q = i / 40; P.push(at(q, 0.6 + q * 4.2 * 2 * Math.PI, 1 + 0.05 * Math.sin(i * 0.9))); }
    K.path([...P, [0.19, 0.385, -0.02], [0.26, 0.31, -0.01], [0.255, 0.17, -0.01], [0.225, 0.08, 0.0], [0.25, -0.01, 0.0], [0.33, -0.04, -0.01]], 0.045, { th: 0.9, prof: [0.4, 1, 1, 1, 1, 1, 0.95, 0.9, 0.95, 0.7, 0], rings: 76, sides: 6, smooth: 1, dye: 0 });   // the coil, wound to the top, and its end come down
    for (const [p, w] of [[[at(0.2, Math.PI, 0.9), at(0.3, 2.9, 1.5), [-0.2, 0.17, -0.02], [-0.175, 0.04, 0.0], [-0.17, -0.07, 0.0], [-0.24, -0.17, 0.0]], 0.038], [[at(0.1, 4.9, 0.9), [0.03, 0.16, -0.185], [0.06, 0.03, -0.18], [0.03, -0.08, -0.145], [0.08, -0.22, -0.18]], 0.038],
      [[at(0.55, 2.8, 0.8), at(0.7, 2.9, 1.7), [-0.17, 0.3, -0.02], [-0.22, 0.33, -0.02]], 0.026], [[at(0.85, 2.2, 0.6), [0.03, 0.42, 0.0], [0.08, 0.455, 0.0], [0.15, 0.43, 0.0]], 0.026]]) loose(K, p, w);
    nape(K, [[0.45, -0.17, 0.02], [-0.45, -0.15, 0.02]]); } },
  // half shaved, half tidal wave
  asym: { w: 2, locks: (K) => { for (let k = 0; k < 8; k++) { const q = k / 7, b = k % 2, z = 0.075 - 0.165 * q, h = 0.205 - 0.055 * q - 0.034 * b + jit(0.02), x = 0.2 - 0.03 * q + 0.02 * b, y = [-0.02, -0.13, -0.09, -0.2, -0.14, -0.23, -0.17, -0.25][k];
      const u = Math.sin((q * 0.85 + 0.12) * Math.PI), g = 0.075 + (h - 0.075) * (0.35 + 0.65 * u), e = z + (z + 0.01) * 0.25;   // u: highest over the middle, down to the hairline in front and behind
      K.path([[-0.05 - 0.012 * u, 0.055 + 0.012 * u, z * 0.8], [-0.052, 0.085 + 0.045 * u, z * 0.95], [0.03, g + 0.012, e], [0.12, g + 0.004, e + 0.01], [x - 0.01, 0.045, z + 0.005], [x - 0.045 + 0.02 * b, (y + 0.02) / 2, z], [x - 0.035, y * 0.72, z - 0.005 + jit(0.03)], [x + 0.035 + 0.02 * b, y - 0.01, z - 0.02 + jit(0.03)]], 0.041, { th: 0.72, prof: [0.12, 0.75, 1.1, 1.2, 1.1, 0.95, 0.55, 0], rings: 17, sides: 6, smooth: 1 }); }
    for (const [x, h, w, y] of [[-0.052, 0.112, 0.032, -0.07], [-0.03, 0.15, 0.036, -0.02], [-0.004, 0.182, 0.034, 0.03]]) K.path([[x + 0.015, 0.07, 0.092], [x, h * 0.86, 0.082], [x - 0.006, h, 0.02], [x - 0.004, h * 0.9, -0.06], [x + 0.004, h * 0.42, -0.125], [x - 0.005, y, -0.14], [x - 0.05, y - 0.035, -0.155], [x - 0.1, y - 0.03, -0.17]], w, { th: 0.75, prof: [0.35, 1, 1.1, 1.1, 1, 0.7, 0], rings: 14, sides: 6, smooth: 1 });   // the edge over the shaved side: swept from the brow to the nape in one curve
    for (const [z, y, w] of [[0.06, -0.1, 0.03], [0.015, -0.17, 0.034], [-0.035, -0.21, 0.036], [-0.08, -0.24, 0.036]]) K.path([[0.0, 0.09, z], [0.08, 0.1, z], [0.118, 0.04, z], [0.12, -0.05, z - 0.005], [0.135, y, z - 0.01]], w, { th: 0.6, prof: [0.4, 1, 1.1, 0.75, 0], rings: 10, sides: 6, smooth: 1 });   // the water behind the wave
    for (const [z, x, y] of [[0.08, 0.24, 0.17], [0.0, 0.27, 0.19], [-0.06, 0.25, 0.15]]) K.path([[0.03, 0.15, z * 0.9], [0.1, y + 0.03, z], [x - 0.05, y + 0.01, z], [x, y - 0.045, z + 0.01], [x + 0.03, y - 0.03, z + 0.01]], 0.021, { th: 0.7, prof: [0.5, 1, 1.05, 0.7, 0], rings: 10, sides: 5, smooth: 1 });   // spray off the crest
    for (const [z, y, w] of [[0.045, 0.02, 0.017], [-0.005, -0.03, 0.02], [-0.06, -0.01, 0.018], [-0.085, -0.09, 0.02]]) K.path([[-0.02, 0.13, z], [-0.06, 0.165, z], [-0.115, 0.13, z - 0.006], [-0.118, 0.065 + y * 0.3, z + 0.006], [-0.15, y, z - 0.02]], w, { th: 0.6, prof: [0.7, 1.1, 1.05, 0.7, 0], rings: 10, sides: 5, smooth: 1 });   // some of it fell the wrong way
    strays(K, 3, 0.07, 0.1, 0.5); } },
  // the blow-dry: wings, in a gale of her own
  feather: { w: 0, locks: (K) => { for (const s of BOTH) { const d = s > 0 ? 0 : 0.012;
      for (const [y, r, w, e] of [[0.095, 0.0, 0.036, 0.05], [0.04, 0.02, 0.042, 0.035], [-0.03, 0.015, 0.042, 0.03], [-0.1, 0.0, 0.036, 0.02]]) K.path([[s * 0.012, 0.092, 0.05 - 0.01 * r], [s * 0.05, 0.125 - 0.02 * (0.095 - y), 0.1], [s * 0.115, y + 0.04, 0.095], [s * (0.128 + r), y - 0.015 + d, 0.055], [s * (0.165 + r), y - 0.025 + d, 0.005], [s * (0.225 + r), y + e + d, -0.04]], w, { th: 0.5, prof: [0.4, 0.9, 1.05, 1.15, 0.9, 0], rings: 13, sides: 6, smooth: 1 });
      for (const [a, r, y, f] of [[1.55, 0.16, -0.19, 0.085], [2.1, 0.165, -0.23, 0.08], [2.7, 0.155, -0.26, 0.06]]) fall(K, s * a + jit(0.15), { r, y: y + jit(0.03), f, fy: 0.035, w: 0.046, tw: jit(0.3) });
      for (const [a, r, y] of [[1.85, 0.185, -0.08], [2.55, 0.18, -0.12]]) fall(K, s * a + jit(0.2), { r, y: y + jit(0.04), f: 0.085, fy: 0.04, w: 0.04, ph: 0.2, up: 0.05 }); }
    cheeks(K);
    fall(K, 3.1, { r: 0.18, y: -0.16, f: 0.07, fy: 0.035, w: 0.042, ph: 0.15, up: 0.05 }); strays(K, 5, 0.08, 0.2, 1); } },
  // the regulation bun, at the end of a double shift
  bun: { w: 5, locks: (K) => { const C = [0.03, 0.215, -0.045]; ring(K, [0.004, 0.122, -0.036], [0.12, 1, -0.2], 0.055, 0.024);
    wound(K, 1, C, [0.3, 1, -0.05], 0.098, 0.08, 2.25, 0.05, [[0.185, 0.13, -0.04], [0.18, 0.04, -0.045], [0.145, -0.04, -0.05], [0.165, -0.12, -0.05], [0.23, -0.16, -0.06]], { end: 0.2, p1: 1.9 });
    for (const [P, w] of [[[[0.0, 0.25, -0.05], [-0.06, 0.32, -0.04], [-0.14, 0.3, -0.03], [-0.165, 0.21, -0.02], [-0.215, 0.19, -0.02]], 0.03], [[[0.04, 0.27, -0.05], [0.03, 0.34, -0.06], [0.08, 0.375, -0.06], [0.14, 0.345, -0.06], [0.18, 0.365, -0.06]], 0.026],
      [[[-0.04, 0.19, -0.11], [-0.06, 0.17, -0.16], [-0.075, 0.07, -0.16], [-0.05, -0.02, -0.13], [-0.09, -0.13, -0.155]], 0.032]]) loose(K, P, w);
    for (const [s, y, w] of [[-1, -0.16, 0.021], [1, -0.1, 0.018]]) loose(K, [K.on(s * 0.5, 0.8, -0.004), K.on(s * 0.62, 0.98, 0.022), [s * 0.106, 0.03, 0.062], [s * 0.096, y * 0.4, 0.06], [s * 0.13, y, 0.055]], w);
    nape(K, [[0.45, -0.16, 0.018], [-0.1, -0.14, 0.017], [-0.5, -0.13, 0.017]]); } },
};
export const WOMEN_WORN = { mane: 6, crimped: 5, perm: 5, sidetail: 5, hightail: 5, mall: 5, crop: 5, fro: 3, puffs: 3, buns: 4, beehive: 4, asym: 5, feather: 4, bun: 3 };   // how often each is worn: only the bun ever looked regulation
