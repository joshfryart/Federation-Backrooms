// The hairdos of the women (crew_f, crew_f2): the 1980s had an accident and all their hairstyles got loose. Entry: see js/hairkit.js. How often each is worn: WOMEN_WORN.
import { cloud, jit, FRO_FROM, TOP_FROM } from './hairkit.js';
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
  K.path([...P, ...tail].map(([x, y, z]) => [s * x, y, z]), w, { th: 0.95, prof: [0.6, 1, 1, 1, 1, 1, 1.05, 1, 0.75, 0], rings: Math.round(turns * 20) + tail.length * 3, sides: 6, smooth: 1, dye: 0, ...o }); };
// a fat loose end: thick in the middle, a point at the tip
const loose = (K, P, w, o = {}) => K.path(P, w, { th: 0.7, prof: [0.7, 1, 1.1, 0.95, 0.6, 0], rings: P.length * 2 + 2, sides: 6, smooth: 1, ...o });
// a great backcombed lock: up off the scalp by `up`, out to r, down to y, and a round flip out (f) and up (fy) at the end
const flip = (K, a, { ph = 0.3, up = 0.06, r = 0.18, y = -0.12, f = 0.09, fy = 0.05, tw = 0, w = 0.055, top = 0.05, ...o } = {}) => K.path([K.on(a, ph, -0.012), K.on(a, ph + 0.4, up), cyl(a + tw * 0.2, r, top), cyl(a + tw * 0.5, r * 1.04, top + (y - top) * 0.6), cyl(a + tw * 0.8, r + f * 0.25, y + fy * 0.5), cyl(a + tw, r + f * 0.68, y), cyl(a + tw * 1.15, r + f * 1.25, y + fy)], w, { th: 0.55, prof: [0.6, 1, 1.15, 1.05, 0.8, 0.42, 0], rings: 14, sides: 6, smooth: 1, ...o });
// == end
const froBand = (th) => 1.0 + 0.56 * (1 - Math.cos(th)) / 2, froBall = cloud(0.142, 0.085, 20, 0.105, -0.02);

export const WOMEN = {
  // glam metal: three layers of teased locks all round, no two alike
  mane: { w: 0, locks: (K) => { const streak = Math.random() < 0.5 ? 1 : 0;
    for (const s of BOTH) { for (const [a, r, y, f] of [[1.55, 0.15, -0.12, 0.17], [2.0, 0.15, -0.24, 0.14], [2.75, 0.145, -0.29, 0.12]]) flip(K, s * a + jit(0.1), { r, y: y + jit(0.02), f, fy: 0.045, w: 0.056, up: 0.03, dye: 0 });   // the long layer, on the shoulders
      for (const [a, r, y, f] of [[1.2, 0.2, -0.06, 0.13], [1.95, 0.21, -0.09, 0.13], [2.7, 0.2, -0.11, 0.11]]) flip(K, s * a + jit(0.12), { r, y: y + jit(0.03), f, fy: 0.065, w: 0.06, ph: 0.25, up: 0.09, top: 0.09, dye: streak });   // the middle layer
      K.path([K.on(s * 0.55, 0.5, -0.005), K.on(s * 0.75, 0.75, 0.05), [s * 0.14, 0.03, 0.072], [s * 0.122, -0.035, 0.06], [s * 0.138, -0.09, 0.056], [s * 0.19, -0.125 + s * 0.012, 0.05], [s * 0.265, -0.085 + s * 0.02, 0.045]], 0.04, { th: 0.6, prof: [0.5, 1, 1.1, 1, 0.85, 0.5, 0], rings: 13, sides: 6, smooth: 1, dye: 0 }); }   // down the cheek and away
    for (const [a, l, h] of [[1.0, 0.24, 0.17], [-0.95, 0.22, 0.2], [2.1, 0.23, 0.2], [-2.1, 0.245, 0.17], [3.1, 0.23, 0.19]]) { const q = a + jit(0.15); K.path([K.on(q, 0.15, -0.012), cyl(q, 0.05, h + 0.02), cyl(q, 0.13, h + 0.035), cyl(q, l - 0.03, h - 0.02), cyl(q, l + 0.03, h - 0.075), cyl(q + 0.1, l + 0.1, h - 0.07), cyl(q + 0.2, l + 0.15, h + 0.005)], 0.064, { th: 0.55, prof: [0.6, 1, 1.15, 1.05, 0.8, 0.42, 0], rings: 14, sides: 6, smooth: 1, dye: 0 }); }   // the crown, backcombed past reason
    for (const [a, b, h, x] of [[-0.45, -0.95, 0.07, -0.05], [-0.05, 0.35, 0.095, 0.0], [0.4, 0.95, 0.07, 0.05]]) K.path([K.on(a * 0.6, 0.2, -0.01), K.on(a * 0.8, 0.4, h), K.on(a, 0.72, h + 0.02), K.on((a + b) / 2, 0.98, h * 0.75), K.on(b, 1.08, h * 0.95), K.on(b * 1.1, 0.98, h * 1.35)], 0.042, { th: 0.65, prof: [0.6, 1, 1.1, 0.9, 0.5, 0], rings: 12, sides: 6, smooth: 1, dye: 0 }); } },   // the fringe, one great curl over the brow and one to each side
  // ironed into zigzags, a great triangle
  crimped: { w: 0, locks: (K) => { const rib = (P, w, waves, o = {}) => zig(K, P, w, waves, 0.013, { th: 0.42, prof: [0.6, 0.95, 1, 1.1, 1.2, 1.15], dye: 0, ...o }), dye = Math.random() < 0.5 ? 1 : 0;
    const drop = (a, r0, r1, y, w, waves, up, o) => rib([[0.02 + Math.sin(a) * 0.01, 0.095, Math.cos(a) * 0.045 - 0.012], K.on(a, 0.5, up), cyl(a, r0, 0.045), cyl(a, (r0 + r1) / 2, (y + 0.045) / 2), cyl(a, r1, y)], w, waves, o);
    for (let i = 0; i < 9; i++) { const a = 1.15 + i / 8 * 3.98, q = Math.abs(Math.sin(a)); drop(a, 0.13, 0.19 + 0.05 * q, -0.25 + 0.06 * q + (i % 2) * 0.03, 0.06, 6, 0.03); }   // the under layer, closed all round
    for (const [a, r, y] of [[1.35, 0.3, -0.15], [2.0, 0.285, -0.17], [2.7, 0.25, -0.18], [3.4, 0.25, -0.15]]) drop(a, 0.17, r, y + jit(0.02), 0.066, 5, 0.06, { dye: a === 2.0 ? dye : 0 });   // the great triangle
    for (const [z, x, y, h] of [[0.03, -0.37, 0.13, 0.17], [-0.03, -0.37, 0.27, 0.215], [-0.09, -0.26, 0.385, 0.24]]) { const cv = new THREE.CatmullRomCurve3([[0.02, 0.07, z * 0.6], [-0.05, h - 0.04, z], [-0.14, (h * 2 + y) / 3, z], [x, y, z * 1.4]].map((p) => new THREE.Vector3(...p))), P = [];   // and the side the iron blew up: flat to the front, the zigzag up and down
      for (let i = 0; i <= 11; i++) { const q = cv.getPointAt(i / 11), d = cv.getTangentAt(i / 11), k = (i % 2 ? 1 : -1) * 0.015 * Math.min(1, i / 3); P.push([q.x - d.y * k, q.y + d.x * k, q.z]); }
      K.path(P, 0.056, { th: 0.42, prof: [0.6, 0.9, 1, 1.15, 1.35, 1.3], rings: 11, sides: 4, even: 1, side: [-0.3, 1, 0], dye: z < -0.05 ? dye : 0 }); }
    for (const s of BOTH) rib([K.on(s * 0.62, 0.5, 0), K.on(s * 0.78, 0.8, 0.035), [s * 0.128, 0.02, 0.07], [s * 0.135, -0.07, 0.06], [s * 0.175, -0.17 + s * 0.015, 0.065]], 0.042, 5);
    for (const [a, b, p] of [[-0.62, -0.78, 1.1], [-0.05, -0.1, 1.12], [0.52, 0.68, 1.1]]) rib([K.on(a * 0.5, 0.2, 0), K.on(a * 0.9, 0.5, 0.04), K.on(a, 0.85, 0.042), K.on(b, p, 0.03)], 0.05, 3); } },
  // a spiral perm: fat ringlets on fat ringlets
  perm: { w: 3, field: { r: cloud(0.09, 0.05, 22, 0.04, -0.02), from: FRO_FROM, soft: 0.018 }, locks: (K) => { const spring = (P, r = 0.036, w = 0.029, pitch = 0.06) => { const cv = new THREE.CatmullRomCurve3(P.map((p) => new THREE.Vector3(...p))), n = Math.max(1.5, cv.getLength() / pitch); K.curl(P, r, n, w, { th: 1, prof: [0.8, 1, 1.05, 1, 1, 0.6], sides: 4, rings: Math.round(n * 8), dir: P[P.length - 1][0] > 0 ? 1 : -1 }); };   // a fat round ringlet: wide coils, one clear stripe a turn
    const long = (a, p, r, y) => spring([K.on(a, p, 0.0), K.on(a, p + 0.35, 0.045), K.on(a, 1.15, 0.05), cyl(a, r, y * 0.35), cyl(a, r * 1.04, y + jit(0.03))]);   // from the crown to the shoulder in one
    for (const s of BOTH) for (const [a, p, r, y] of [[1.22, 0.3, 0.18, -0.13], [1.8, 0.2, 0.2, -0.19], [2.45, 0.3, 0.185, -0.17]]) long(s * a + jit(0.06), p, r, y);
    long(3.14, 0.15, 0.17, -0.21); for (const s of BOTH) spring([K.on(s * 2.78, 1.45, -0.005), cyl(s * 2.78, 0.125, -0.05), cyl(s * 2.78, 0.13, -0.14)]);
    for (const [a, p] of [[-0.75, 0.94], [-0.25, 0.98], [0.25, 0.98], [0.75, 0.94]]) spring([K.on(a * 0.9, 0.12, 0.01), K.on(a, 0.4, 0.045), K.on(a, 0.7, 0.045), K.on(a, p, 0.03)], 0.032, 0.026); } },
  // the high side ponytail
  sidetail: { w: 6, locks: (K) => { const ax = [0.77, 0.63, -0.08], C = [0.125, 0.15, -0.024], dye = Math.random() < 0.5 ? 1 : 0; ring(K, [0.094, 0.122, -0.022], ax, 0.05, 0.038);
    K.path([[0.04, 0.075, -0.015], [0.08, 0.11, -0.02], [0.15, 0.168, -0.026]], 0.045, { th: 1, prof: [1.3, 1, 1.1], rings: 4, sides: 8, dye: 0 });
    const A = [0.63, -0.77, 0], B = [0, 0, 1];   // across the axis: down and out, forward
    for (const [b, r, up, drop, w] of [[0.0, 0.13, 0.1, 0.3, 0.056], [0.95, 0.14, 0.1, 0.26, 0.054], [-0.95, 0.15, 0.1, 0.29, 0.056], [1.8, 0.13, 0.13, 0.2, 0.05], [-1.8, 0.15, 0.13, 0.25, 0.054], [0.5, 0.17, 0.17, 0.2, 0.052], [-0.55, 0.18, 0.17, 0.24, 0.052], [2.7, 0.11, 0.17, 0.05, 0.046], [-2.7, 0.12, 0.18, 0.1, 0.048]]) { const q = b + jit(0.15), R = A.map((v, i) => v * Math.cos(q) + B[i] * Math.sin(q)), at = (u, k, d) => C.map((v, i) => v + ax[i] * u + R[i] * k - (i === 1 ? d : 0)), e = at(up * 1.1, r * 1.15, drop + jit(0.03));
      K.path([at(0.01, 0.012, 0), at(up * 0.75, r * 0.25, -0.03), at(up * 1.15, r * 0.7, -0.03), at(up * 1.25, r * 1.1, drop * 0.3), at(up * 1.05, r * 1.12, drop * 0.7), e, [e[0] + 0.07, e[1] - (drop < 0.15 ? 0.05 : 0), e[2] * 1.2]], w, { th: 0.7, prof: [0.45, 0.9, 1.15, 1.1, 0.8, 0.45, 0], rings: 14, sides: 6, smooth: 1, dye: Math.abs(b) < 0.7 && r > 0.15 ? dye : 0 }); }
    for (const [x, y, z, ex, ey] of [[0.17, 0.33, 0.02, 0.1, 0.36], [0.27, 0.33, -0.06, 0.35, 0.35]]) loose(K, [C, [(x + C[0]) / 2 + 0.01, (y + C[1]) / 2, z * 0.5], [x, y, z], [ex, ey, z * 1.4]], 0.032, { dye: 0 });   // the jet of the fountain
    for (const [x, h, f] of [[-0.062, 0.155, -0.055], [-0.015, 0.2, -0.02], [0.025, 0.175, 0.03]]) K.path([[x * 0.8, 0.075, 0.05], [x, h - 0.02, 0.08], [x + f * 0.4, h, 0.125], [x + f, h - 0.05, 0.155], [x + f * 1.5, 0.088, 0.145], [x + f * 2.1, 0.092, 0.165]], 0.042, { th: 0.65, prof: [0.6, 1, 1.1, 0.9, 0.5, 0], rings: 12, sides: 6, smooth: 1, dye: 0 });
    for (const [s, y] of [[-1, -0.13], [1, -0.07]]) loose(K, [[s * 0.075, 0.06, 0.045], [s * 0.116, 0.02, 0.05], [s * 0.104, -0.05, 0.048], [s * 0.15, y, 0.045]], 0.021, { dye: 0 });
    nape(K, [[0.5, -0.15, 0.02], [-0.35, -0.17, 0.022], [0.05, -0.13, 0.02]]); } },
  // the fountain
  hightail: { w: 5, locks: (K) => { const z0 = -0.025, dye = Math.random() < 0.5 ? 1 : 0; ring(K, [0, 0.142, z0], [0, 1, -0.12], 0.05, 0.036);
    K.path([[0, 0.085, z0], [0, 0.15, z0], [0, 0.23, z0], [0, 0.31, z0]], 0.05, { th: 1, prof: [1.4, 0.95, 0.9, 1.1], rings: 6, sides: 8, side: [1, 0, 0], dye: 0 });   // the trunk
    for (const [a, r, h, y, w, d] of [[0.62, 0.2, 0.36, 0.2, 0.05, 0], [1.35, 0.25, 0.375, 0.02, 0.06, 0], [2.1, 0.22, 0.36, -0.12, 0.062, 1], [2.85, 0.21, 0.385, -0.02, 0.062, 0], [3.6, 0.22, 0.36, -0.17, 0.062, 0], [4.3, 0.24, 0.385, 0.09, 0.06, 1], [4.95, 0.26, 0.36, -0.07, 0.06, 0], [5.75, 0.19, 0.385, 0.23, 0.05, 0]]) { const q = a + jit(0.12);   // the palm leaves: fat arcs, long and short
      K.path([[Math.sin(q) * 0.012, 0.2, Math.cos(q) * 0.012 + z0], cyl(q, r * 0.2, h - 0.03, z0), cyl(q, r * 0.6, h + 0.015, z0), cyl(q, r, h * 0.72 + y * 0.28, z0), cyl(q, r * 1.05, h * 0.25 + y * 0.75, z0), cyl(q + 0.1, r + 0.075, y, z0)], w, { th: 0.68, prof: [0.45, 0.9, 1.15, 1.1, 0.75, 0], rings: 14, sides: 6, smooth: 1, dye: d * dye }); }
    for (const [a, r, h] of [[0.3, 0.07, 0.47], [2.3, 0.1, 0.44], [4.5, 0.11, 0.49]]) K.path([[0, 0.24, z0], cyl(a, r * 0.25, h - 0.09, z0), cyl(a, r, h - 0.01, z0), cyl(a + 0.2, r + 0.085, h - 0.03, z0)], 0.04, { th: 0.75, prof: [0.8, 1.15, 0.8, 0], rings: 9, sides: 6, smooth: 1, dye: 0 });   // and the jet
    for (const [s, y] of [[-1, -0.1], [1, -0.15]]) loose(K, [[s * 0.075, 0.06, 0.045], [s * 0.118, 0.02, 0.05], [s * 0.106, -0.05, 0.048], [s * 0.155, y, 0.045]], 0.022, { dye: 0 });
    nape(K, [[0.45, -0.14, 0.02], [-0.4, -0.17, 0.022], [0.0, -0.13, 0.02]]); } },
  // the mall fringe: a frozen wave
  mall: { w: 0, locks: (K) => { const dye = Math.random() < 0.4 ? 1 : 0;   // the whole wave takes the streak, or none of it
    K.path([[0, 0.06, 0.05], [0, 0.14, 0.055], [0, 0.23, 0.035], [0.0, 0.315, 0.06], [0, 0.31, 0.1]], 0.095, { th: 0.24, prof: [0.8, 1, 1.15, 1.1, 0.5], rings: 9, sides: 8, smooth: 1, side: [1, 0, 0], dye });   // the wave itself, sprayed solid
    for (const [x, h, e] of [[-0.078, 0.255, -0.035], [-0.05, 0.312, -0.024], [-0.018, 0.348, -0.005], [0.018, 0.36, 0.015], [0.05, 0.338, 0.034], [0.078, 0.29, 0.05]]) K.path([[x * 0.8, 0.07, 0.075], [x, 0.12, 0.1], [x + e * 0.4, h * 0.66, 0.068], [x + e * 0.8, h - 0.015, 0.062], [x + e, h, 0.115], [x + e + 0.012, h - 0.045, 0.168], [x + e + 0.03, h - 0.105, 0.15 + jit(0.015)]], 0.046, { th: 0.6, prof: [0.6, 0.85, 1.05, 1.25, 1.2, 0.72, 0], rings: 15, sides: 6, smooth: 1, side: [1, 0, 0], dye });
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
  fro: { w: 3, field: { r: (d) => { const th = Math.atan2(d.x, d.z), g = (Math.acos(Math.max(-1, Math.min(1, d.y))) - froBand(th)) / 0.13, k = 1 - Math.exp(-g * g), side = Math.min(1, Math.max(0, (Math.abs(th) - 1.05) / 0.5)); return g > 0 ? 0.108 + 0.06 * k * side * Math.max(0.2, 1 - 0.12 * g * g) : 0.108 + (froBall(d) - 0.108) * k; }, from: FRO_FROM, soft: 0.018 }, locks: (K) => { band(K, (a) => froBand(a) - 0.02, 0.032, 0.009);
    for (const s of BOTH) for (const [a, r, y, w] of [[1.45, 0.13, -0.02, 0.056], [2.0, 0.145, -0.05, 0.07], [2.75, 0.145, -0.075, 0.074]]) { const q = s * a, b = [Math.sin(q) * 0.95, -0.25, Math.cos(q) * 0.95]; tuft(K, cyl(q, r - 0.012, y), b, w * rnd(0.97, 1.08)); }   // what the band could not hold, down to the ears and the nape
    for (const [a, w] of [[-0.6, 0.06], [0.02, 0.066], [0.66, 0.062], [1.35, 0.066], [-1.3, 0.068], [2.1, 0.066], [-2.05, 0.064], [2.85, 0.068], [-2.8, 0.064]]) { const q = K.on(a, froBand(a) - 0.36, -0.03), l = Math.hypot(...q); tuft(K, q, q.map((x) => x / l), w * rnd(0.97, 1.06)); }   // and what bulges over the top of it
    for (const [a, p, l] of [[0.75, 0.55, 0.11], [-1.2, 0.75, 0.13], [-0.3, 0.12, 0.12], [2.5, 0.6, 0.12], [-2.4, 0.95, 0.11]]) K.curl([K.on(a, p, -0.02), K.on(a + 0.05, p + 0.03, l * 0.4), K.on(a + 0.15, p + 0.1, l * 0.8), K.on(a + 0.25, p + 0.25, l)], 0.026, 2.6, 0.017, { th: 1, sides: 5, rings: 24, prof: [1, 1, 1, 0.9, 0.7, 0], dye: 0 });   // the springs that got away
    } },
  // two great puffs, tied off with scrunchies
  puffs: { w: 5, locks: (K) => { const P = (s, C, R, n, r) => { K.puff(C, [R, R * 0.97, R], 0.002, 0, 0); for (let i = 0; i < n; i++) { const v = 1 - (i + 0.5) / n * 1.9, c = Math.sqrt(1 - v * v), b = i * 2.39996 + 0.5, e = [s * Math.sin(b) * c, v, Math.cos(b) * c]; tuft(K, C.map((q, j) => q + e[j] * R * 0.72), e, r * rnd(0.94, 1.08)); } };
    ring(K, [-0.088, 0.092, -0.022], [-1, 0.75, 0], 0.036, 0.024); P(-1, [-0.165, 0.15, -0.03], 0.088, 8, 0.058);   // the one that held
    ring(K, [0.088, 0.1, -0.022], [1, 0.9, 0], 0.044, 0.026, { prof: Array.from({ length: 21 }, (_, i) => i > 8 && i < 12 ? 0.35 : i % 2 ? 0.75 : 1.15) }); P(1, [0.205, 0.215, -0.03], 0.13, 12, 0.077);   // the one that is bursting out
    const C = [0.205, 0.215, -0.03]; for (const [x, y, z, l] of [[0.35, 1, 0.1, 0.13], [1, 0.45, 0.2, 0.13], [0.9, -0.6, 0.3, 0.12], [-0.55, 0.85, -0.2, 0.1], [0.4, 0.2, -1, 0.12]]) { const m = Math.hypot(x, y, z), e = [x / m, y / m, z / m], at = (k, d) => C.map((q, j) => q + e[j] * k - (j === 1 ? d : 0)); K.curl([at(0.12, 0), at(0.15 + l * 0.35, 0), at(0.15 + l * 0.7, 0.01), at(0.15 + l, 0.035)], 0.026, 2.4, 0.018, { th: 1, sides: 4, rings: 19, prof: [1, 1, 1, 0.9, 0.7, 0], dye: 0 }); }
    K.curl([[-0.22, 0.2, -0.02], [-0.25, 0.25, -0.01], [-0.29, 0.27, 0], [-0.33, 0.25, 0]], 0.022, 2, 0.015, { th: 1, sides: 5, rings: 18, dye: 0 });
    for (const s of BOTH) K.curl([[s * 0.08, 0.06, 0.042], [s * 0.118, 0.03, 0.048], [s * 0.118, -0.04, 0.05], [s * 0.128, -0.11 - 0.03 * s, 0.046]], 0.016, 3, 0.014, { th: 1, sides: 4, rings: 20, dye: 0 });
    nape(K, [[0.5, -0.12, 0.026], [-0.5, -0.13, 0.026], [0.02, -0.135, 0.03]]); } },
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
  asym: { w: 2, locks: (K) => { const dye = Math.random() < 0.5 ? 1 : 0, P = { th: 0.88, prof: [0.3, 0.85, 1, 1, 1.05, 1.12, 1.18], rings: 10, sides: 6, smooth: 1, side: [0, 0, 1] };
    [[0.215, 0.43, 0.2], [0.16, 0.375, 0.11], [0.115, 0.315, 0.025], [0.08, 0.255, -0.06], [0.045, 0.195, -0.14]].forEach(([h, x, y], i) => { for (const [j, z] of [[0, 0.062], [1, -0.008], [2, -0.078]]) { const u = [0.0, 0.01, 0.004][j], q = z - 0.004 - 0.013 * i, l = [-0.012, 0.022, 0.05][j] * (i % 2 ? 0.6 : 1);   // a slab in steps: each one shorter and lower, all cut off straight
      K.path([[-0.055 + i * 0.012, 0.062 + 0.008 * j, z * 0.8], [-0.04 + i * 0.015, Math.max(0.088, h - 0.035) + u, z * 0.9], [0.03 + i * 0.012, Math.max(0.1, h) + u, z * 0.9], [0.115, h * 0.93 + y * 0.07 + u, q], [0.115 + (x - 0.115) * 0.5, (h + y) / 2 + 0.03 + u, q], [x + l, y + u, q - 0.02]], 0.049, { ...P, dye: i === 1 ? dye : 0 }); } });
    K.path([[-0.03, 0.12, -0.05], [-0.06, 0.21, -0.055], [-0.1, 0.27, -0.055], [-0.17, 0.3, -0.05]], 0.034, { ...P, prof: [0.7, 1, 1, 0.9], rings: 6, dye: 0 });   // the piece that would not be glued down
    K.path([[-0.03, 0.12, 0.045], [-0.085, 0.165, 0.045], [-0.13, 0.12, 0.035], [-0.15, 0.04, 0.03]], 0.026, { ...P, prof: [0.7, 1, 1, 0.9], rings: 8, dye }); } },
  // the blow-dry: wings, in a gale of her own
  feather: { w: 0, locks: (K) => { const dye = Math.random() < 0.5 ? 1 : 0, o = { th: 0.45, prof: [0.45, 0.95, 1.15, 1.2, 0.95, 0.5, 0], rings: 14, sides: 6, smooth: 1 };
    [[-0.125, 0.125, 0.12, 0.08], [-0.05, 0.14, 0.155, 0.095], [0.03, 0.145, 0.19, 0.11], [0.11, 0.13, 0.215, 0.13]].forEach(([y, r, l, e], i) => { const h = 0.1 + 0.014 * i;   // the good side: four feathers, the top one the longest
      K.path([[0.012, 0.085, 0.045 - 0.006 * i], [0.055, h + 0.035, 0.07], [r - 0.015, y + 0.06, 0.03], [r + l * 0.2, y + 0.008, -0.02], [r + l * 0.55, y + 0.005, -0.055], [r + l * 0.88, y + e * 0.4, -0.08], [r + l * 1.12, y + e, -0.1]], 0.058, { ...o, dye: i === 1 ? dye : 0 }); });
    for (const [y, r, l, w, d] of [[-0.1, 0.13, 0.12, 0.056, dye]]) K.path([[-0.012, 0.085, 0.045], [-0.055, 0.13, 0.07], [-r + 0.015, y + 0.06, 0.03], [-r - l * 0.2, y + 0.008, -0.02], [-r - l * 0.55, y, -0.055], [-r - l * 0.88, y + 0.03, -0.08], [-r - l * 1.12, y + 0.075, -0.09]], w, { ...o, dye: d });
    K.path([[-0.012, 0.088, 0.035], [-0.06, 0.16, 0.05], [-0.15, 0.145, 0.015], [-0.205, 0.05, -0.01], [-0.215, -0.04, -0.015], [-0.25, -0.115, -0.02], [-0.345, -0.13, -0.03]], 0.06, { ...o, dye: 0 });   // and the one that gave way
    K.path([[-0.01, 0.09, 0.0], [-0.055, 0.165, -0.01], [-0.15, 0.165, -0.045], [-0.22, 0.08, -0.075], [-0.28, 0.02, -0.095], [-0.345, 0.03, -0.11], [-0.39, 0.09, -0.115]], 0.056, { ...o, dye: 0 });
    for (const t of BOTH) { for (const [a, y, f] of [[2.05, -0.17, 0.13], [2.6, -0.23, 0.13]]) flip(K, t * (a + 0.3), { r: 0.145, y: y + jit(0.02), f, fy: 0.06, w: 0.06, up: 0.03, tw: -0.4 * t, dye: 0 });
      flip(K, t * 2.8, { r: 0.185, y: -0.07 + t * 0.015, f: 0.14, fy: 0.08, w: 0.064, ph: 0.2, up: 0.06, top: 0.07, tw: -0.75 * t, dye: 0 }); }   // the back, parted and swept out to both sides
    flip(K, 3.14, { r: 0.14, y: -0.225, f: 0.15, fy: 0.05, w: 0.062, up: 0.02, tw: 0.15, dye: 0 }); } },
  // the regulation bun, at the end of a double shift
  bun: { w: 5, locks: (K) => { const C = [0.03, 0.215, -0.045]; ring(K, [0.004, 0.122, -0.036], [0.12, 1, -0.2], 0.055, 0.024);
    wound(K, 1, C, [0.3, 1, -0.05], 0.098, 0.08, 2.25, 0.05, [[0.185, 0.13, -0.04], [0.18, 0.04, -0.045], [0.145, -0.04, -0.05], [0.165, -0.12, -0.05], [0.23, -0.16, -0.06]], { end: 0.2, p1: 1.9 });
    for (const [P, w] of [[[[0.0, 0.25, -0.05], [-0.06, 0.32, -0.04], [-0.14, 0.3, -0.03], [-0.165, 0.21, -0.02], [-0.215, 0.19, -0.02]], 0.03], [[[0.04, 0.27, -0.05], [0.03, 0.34, -0.06], [0.08, 0.375, -0.06], [0.14, 0.345, -0.06], [0.18, 0.365, -0.06]], 0.026],
      [[[-0.04, 0.19, -0.11], [-0.06, 0.17, -0.16], [-0.075, 0.07, -0.16], [-0.05, -0.02, -0.13], [-0.09, -0.13, -0.155]], 0.032]]) loose(K, P, w);
    for (const [s, y, w] of [[-1, -0.16, 0.021], [1, -0.1, 0.018]]) loose(K, [K.on(s * 0.5, 0.8, -0.004), K.on(s * 0.62, 0.98, 0.022), [s * 0.106, 0.03, 0.062], [s * 0.096, y * 0.4, 0.06], [s * 0.13, y, 0.055]], w);
    nape(K, [[0.45, -0.16, 0.018], [-0.1, -0.14, 0.017], [-0.5, -0.13, 0.017]]); } },
};
export const WOMEN_WORN = { mane: 6, crimped: 5, perm: 5, sidetail: 5, hightail: 5, mall: 5, crop: 5, fro: 3, puffs: 3, buns: 4, beehive: 4, asym: 5, feather: 4, bun: 3 };   // how often each is worn: only the bun ever looked regulation
