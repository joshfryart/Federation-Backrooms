// The hairdos of the women (crew_f, crew_f2): the 1980s had an accident and all their hairstyles got loose. Entry: see js/hairkit.js. How often each is worn: WOMEN_WORN.
import { cloud, jit, curlBump, FRO_FROM, TOP_FROM } from './hairkit.js';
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
const HIVE = [ell([0, 0.05, -0.02], [0.115, 0.115, 0.118]), ell([0.035, 0.13, -0.025], [0.108, 0.085, 0.104]), ell([0.105, 0.18, -0.03], [0.095, 0.072, 0.09])];
const froBand = (th) => 1.0 + 0.56 * (1 - Math.cos(th)) / 2, froBall = cloud(0.137, 0.07, 32, 0.06, -0.014);

export const WOMEN = {
  // glam metal: three layers of teased locks all round, no two alike
  mane: { w: 0, locks: (K) => {
    for (const s of BOTH) { for (const [a, r, y, f] of [[1.05, 0.135, -0.155, 0.05], [1.65, 0.15, -0.235, 0.075], [2.2, 0.155, -0.27, 0.05], [2.8, 0.15, -0.3, 0.02]]) fall(K, s * a + jit(0.12), { r, y: y + jit(0.03), f, w: 0.046, up: 0.025, tw: s * jit(0.3) });
      for (const [a, r, y, f] of [[0.98, 0.16, -0.09, 0.075], [1.5, 0.185, -0.13, 0.085], [2.05, 0.185, -0.18, 0.08], [2.65, 0.175, -0.16, 0.06]]) fall(K, s * a + jit(0.25), { r, y: y + jit(0.05), f, fy: 0.03, w: 0.038, ph: 0.25, up: 0.06, tw: jit(0.5) });
      K.path([[s * 0.01, 0.09, 0.04], [s * 0.035, 0.165, 0.07], [s * 0.095, 0.155, 0.085], [s * 0.145, 0.085, 0.075], [s * 0.19, 0.075 + s * 0.012, 0.06]], 0.034, { th: 0.7, prof: LOCK, rings: 12, sides: 6, smooth: 1 }); }
    for (const [a, l, w] of [[0.25, 0.07, 0.03], [-0.6, 0.085, 0.034], [1.1, 0.08, 0.034], [2.0, 0.095, 0.036], [-1.6, 0.095, 0.036], [-2.4, 0.08, 0.034], [3.0, 0.1, 0.036]]) K.path([K.on(a, 0.2, -0.01), K.on(a, 0.32, 0.075), K.on(a + 0.25, 0.65, l + 0.02), K.on(a - 0.05, 1.0, l * 0.9), K.on(a + 0.15, 1.2, l + 0.075)], w, { th: 0.7, prof: LOCK, rings: 10, sides: 6, smooth: 1 });
    for (const [a, p, l] of [[0.5, 0.35, 0.13], [-0.9, 0.45, 0.15], [1.9, 0.5, 0.15], [-2.3, 0.4, 0.14], [3.1, 0.7, 0.13]]) K.path([K.on(a, p, 0), K.on(a, p, l * 0.5), K.on(a + 0.15, p + 0.12, l * 0.85), K.on(a + 0.3, p + 0.4, l * 1.05)], 0.024, { th: 0.7, prof: [1, 1.1, 0.7, 0], rings: 7, sides: 5, smooth: 1 });   // teased past saving
    strays(K, 5, 0.12, 0.1, 0.8); } },
  // ironed into zigzags, a great triangle
  crimped: { w: 0, locks: (K) => { const Z = { th: 0.5, prof: [0.45, 0.9, 1.05, 1.15, 1.05, 0.32], sides: 5, crimp: 0.0065, dye: null };
    const zig = (a, r0, r1, y, w, waves, x = 0.028) => K.path([[x + Math.sin(a) * 0.006, 0.1, Math.cos(a) * 0.045 - 0.012], K.on(a + jit(0.3), 0.5, rnd(0.03, 0.07)), cyl(a, r0 + jit(0.02), 0.035), cyl(a, (r0 + r1) / 2, (y + 0.035) / 2), cyl(a, r1, y)], w, { ...Z, waves, rings: waves * 2 });
    for (const [a, r1, y] of [[1.0, 0.18, -0.15], [1.5, 0.25, -0.195], [2.0, 0.24, -0.23], [2.55, 0.215, -0.25], [3.14, 0.2, -0.27], [-2.55, 0.215, -0.26], [-2.0, 0.24, -0.225], [-1.5, 0.255, -0.2], [-1.0, 0.19, -0.14]]) zig(a, 0.142, r1, y + jit(0.03), 0.05, 9);
    for (const [a, r1, y] of [[1.2, 0.225, -0.1], [1.78, 0.255, -0.13], [2.3, 0.25, -0.15], [2.86, 0.215, -0.14], [-2.8, 0.225, -0.17], [-2.2, 0.25, -0.12], [-1.72, 0.27, -0.14], [-1.22, 0.23, -0.09]]) zig(a + jit(0.1), 0.162, r1, y + jit(0.03), 0.03, 7);
    K.path([[0.035, 0.09, 0.03], [0.0, 0.135, 0.07], [-0.06, 0.12, 0.1], [-0.115, 0.05, 0.085], [-0.165, -0.03, 0.075]], 0.036, { ...Z, waves: 8, rings: 16, prof: [0.5, 1, 1.05, 1, 0.5] });   // the big sweep off the side part
    K.path([[0.02, 0.1, 0.05], [0.03, 0.155, 0.0], [-0.01, 0.15, -0.08], [-0.03, 0.08, -0.155], [-0.05, 0.0, -0.18]], 0.042, { ...Z, waves: 7, rings: 14 }); K.path([[0.04, 0.09, 0.0], [0.09, 0.135, -0.04], [0.1, 0.09, -0.12], [0.09, 0.0, -0.175]], 0.036, { ...Z, waves: 6, rings: 12 });
    strays(K, 5, 0.09, 0.3, 1); } },
  // a spiral perm: ringlets on ringlets
  perm: { w: 3, field: { r: cloud(0.105, 0.06, 26, 0.045, -0.02), from: FRO_FROM, soft: 0.018, bump: (th, ph) => 1.2 * curlBump(th, ph) }, locks: (K) => { const C = { sides: 4 }, curl = (P, r, n, w) => K.curl(P, r, n, w, { ...C, rings: Math.round(n * 6), dir: Math.random() < 0.5 ? 1 : -1 });
    for (const s of BOTH) for (const [a, r, y] of [[0.98, 0.165, -0.12], [1.42, 0.205, -0.17], [1.9, 0.195, -0.21], [2.35, 0.2, -0.17], [2.88, 0.175, -0.22]]) { const q = s * a + jit(0.12); curl([K.on(q, 0.85, 0), K.on(q, 1.1, 0.022), cyl(q, r * 0.95, 0), cyl(q + jit(0.2), r, y * 0.55), cyl(q, r * 1.05 + jit(0.03), y + jit(0.03))], 0.024, 4.4, 0.021); }
    for (const [a, p] of [[0.55, 0.45], [-0.5, 0.5], [1.25, 0.6], [-1.3, 0.55], [2.1, 0.5], [-2.05, 0.6], [2.8, 0.45], [-2.75, 0.55], [0.1, 0.12]]) { const h = rnd(0.03, 0.05); curl([K.on(a, p * 0.5, -0.01), K.on(a, p * 0.8, h), K.on(a + 0.1, p + 0.4, h), K.on(a, p + 0.85, h + 0.012)], 0.022, 2.8, 0.021); }
    for (const [a, p, y] of [[3.45, 0.95, -0.12], [2.6, 1.05, -0.1], [3.1, 1.25, -0.2]]) curl([K.on(a, p, -0.01), K.on(a, p + 0.2, 0.03), cyl(a - 0.1, 0.165, y * 0.5), cyl(a, 0.16, y)], 0.024, 3, 0.021);
    for (const x of [-0.062, -0.03, 0.004, 0.036, 0.066]) curl([[x * 0.8, 0.105, 0.075], [x, 0.108, 0.112], [x * 1.08, 0.075, 0.122], [x * 1.12, 0.042 + 0.12 * Math.abs(x) * (x > 0 ? 0.6 : 0.2), 0.112]], 0.011, 2, 0.0125); } },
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
  mall: { w: 0, locks: (K) => { for (const [x, h, f, w] of [[-0.078, 0.19, -0.05, 0.03], [-0.05, 0.245, -0.045, 0.034], [-0.016, 0.275, -0.012, 0.036], [0.022, 0.262, 0.016, 0.036], [0.054, 0.232, 0.045, 0.034], [0.08, 0.175, 0.055, 0.03]]) K.path([[x * 0.85, 0.06, 0.066], [x, 0.11, 0.108], [x + f * 0.25, h * 0.62 + 0.03, 0.108], [x + f * 0.55, h - 0.03, 0.075], [x + f, h + jit(0.02), 0.035], [x + f * 1.6, h + 0.02 + jit(0.03), -0.005]], w, { th: 0.55, prof: [0.6, 0.95, 1.2, 1.1, 0.65, 0], rings: 13, sides: 6, smooth: 1 });
    for (const [x, h, e] of [[-0.05, 0.17, -0.035], [-0.015, 0.195, 0.012], [0.028, 0.18, 0.03]]) K.path([[x, 0.07, 0.085], [x * 1.1, 0.12, 0.125], [x * 1.2 + e * 0.3, h, 0.135], [x * 1.2 + e * 0.8, h - 0.012, 0.172], [x * 1.2 + e, h - 0.05, 0.178]], 0.024, { th: 0.65, prof: [0.7, 1.05, 1.1, 0.7, 0], rings: 10, sides: 6, smooth: 1 });   // and the front of it breaks forward
    for (const s of BOTH) { for (const [y, r] of [[0.075, 0.02], [0.02, 0.03], [-0.045, 0.025]]) K.path([[s * 0.06, y + 0.035, 0.07], [s * 0.112, y + 0.03, 0.072], [s * (0.135 + r * 0.5), y - 0.005, 0.02], [s * (0.15 + r), y - 0.03, -0.04], [s * (0.2 + r), y - 0.015 + jit(0.03), -0.095]], 0.034, { th: 0.5, prof: LOCK, rings: 11, sides: 6, smooth: 1 });
      for (const [a, r, y, f] of [[1.6, 0.14, -0.22, 0.07], [2.15, 0.15, -0.27, 0.05], [2.75, 0.145, -0.31, 0.02]]) fall(K, s * a + jit(0.2), { r, y: y + jit(0.04), f, w: 0.044, tw: jit(0.3) }); }
    cheeks(K);
    fall(K, 3.0, { r: 0.17, y: -0.2, f: 0.04, ph: 0.15, up: 0.05, w: 0.04 }); strays(K, 5, 0.09, 0.4, 1.2); } },
  // punk: hacked off with the kitchen scissors, and a rat tail nobody would cut
  crop: { w: 4, locks: (K) => { for (let i = 0; i < 30; i++) { const ph = 0.18 + 1.3 * Math.sqrt((i + 0.5) / 30), a = i * 2.39996 + jit(0.3), front = Math.cos(a) > 0.55; if (ph > 1.0 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.25) continue;
      K.spike(a, ph, (front ? 0.07 : 0.09) * rnd(0.7, 1.55), rnd(0.026, 0.036), [0.02 + jit(0.07), 0.025 + jit(0.03), -0.012 + jit(0.06)], { sides: 6, lift: 0.025, prof: [0.9, 1, 0.75, 0.4, 0], smooth: 1 }); }
    for (const [a, p, l] of [[0.1, 0.35, 0.13], [0.65, 0.6, 0.1], [-0.6, 0.62, 0.15], [0.0, 0.72, 0.09], [-1.2, 0.7, 0.17], [2.5, 0.75, 0.19]]) K.spike(a, p, l, 0.036, [jit(0.06), 0.03, 0.01], { sides: 6, lift: 0.025, prof: [0.9, 1, 0.75, 0.4, 0], smooth: 1 });
    for (const [x, ex, y] of [[-0.03, -0.075, 0.05], [0.005, -0.045, 0.045], [0.03, 0.012, 0.052]]) K.path([[x + 0.02, 0.09, 0.055], [x, 0.12, 0.1], [(x + ex) / 2, 0.1, 0.125], [ex, y, 0.112]], 0.022, { th: 0.6, prof: [0.6, 1, 0.8, 0], rings: 8, sides: 6, smooth: 1 });
    { const q = K.on(Math.PI, 1.66, -0.012), z = q[2]; for (const [x, w, y] of [[0.0, 0.024, -0.36], [0.018, 0.014, -0.24]]) K.path([[x, q[1], z], [x + 0.008, -0.075, z - 0.012], [x - 0.012, -0.14, z - 0.02], [x + 0.014, (y - 0.14) / 2, z - 0.05], [x - 0.012, y + 0.04, z - 0.085], [x + 0.035, y, z - 0.115]], w, { th: 0.85, prof: [1.1, 1, 0.95, 0.9, 0.7, 0], rings: 16, sides: 6, smooth: 1, dye: 1 });
      ring(K, [0.0, -0.145, z - 0.022], [0.05, 1, 0.3], 0.017, 0.011); } } },
  // the afro, with a sweatband that is losing
  fro: { w: 3, field: { r: (d) => { const g = (Math.acos(Math.max(-1, Math.min(1, d.y))) - froBand(Math.atan2(d.x, d.z))) / 0.17; return g > 0 ? 0.09 : froBall(d) * (1 - 0.4 * Math.exp(-g * g)); }, from: FRO_FROM, soft: 0.018, bump: (th, ph) => 1.3 * curlBump(th, ph) }, locks: (K) => { band(K, froBand, 0.024, 0.0);
    for (let i = 0; i < 27; i++) { const a = i * 2.39996 + 0.4, p = 0.1 + (froBand(a) - 0.3) * Math.sqrt((i + 0.5) / 27), q = K.on(a, p, -0.012), l = Math.hypot(...q); tuft(K, q, q.map((x) => x / l), rnd(0.04, 0.056)); }
    for (let i = 0; i < 4; i++) { const a = i * 2.4 + 1, p = 0.3 + 0.2 * i; K.curl([K.on(a, p, 0), K.on(a + 0.1, p + 0.05, 0.045), K.on(a + 0.3, p + 0.15, 0.055), K.on(a + 0.4, p + 0.35, 0.05)], 0.01, 2, 0.009, { sides: 4, rings: 12 }); } } },
  // two great puffs, tied off with scrunchies
  puffs: { w: 5, locks: (K) => { for (const s of BOTH) { const y = s > 0 ? 0.15 : 0.137, x = s * 0.155; ring(K, [s * 0.082, 0.088, -0.022], [s, 0.75, 0], 0.03, 0.017); K.puff([x, y, -0.03], [0.09, 0.088, 0.088], 0.003, 0, 0);
      for (let i = 0; i < 12; i++) { const v = 1 - (i + 0.5) / 12 * 1.8, c = Math.sqrt(1 - v * v), b = i * 2.39996 + 0.5, e = [s * Math.sin(b) * c, v, Math.cos(b) * c]; tuft(K, [x + e[0] * 0.078, y + e[1] * 0.078, -0.03 + e[2] * 0.078], e, rnd(0.032, 0.044)); }
      for (const [b, c] of [[0.4, 0.9], [2.0, 0.5], [3.4, 1.2]]) { const e = [Math.sin(b) * 0.09 * s, Math.cos(b) * 0.09, 0.02 + jit(0.08)]; K.curl([[x + e[0] * 0.8, y + e[1] * 0.8, -0.03 + e[2]], [x + e[0] * 1.2, y + e[1] * 1.2, -0.03 + e[2]], [x + e[0] * 1.6 + s * 0.01, y + e[1] * 1.55 - 0.01 * c, -0.03 + e[2]]], 0.011, 1.7, 0.009, { sides: 4, rings: 11 }); }
      K.curl([[s * 0.08, 0.055, 0.042], [s * 0.105, 0.03, 0.05], [s * 0.1, -0.03, 0.05], [s * 0.108, -0.09 - 0.02 * s, 0.046]], 0.009, 3.2, 0.008, { sides: 4, rings: 20 }); }
    for (const x of [-0.035, -0.008, 0.03]) K.curl([[x, 0.075, 0.075], [x * 1.1, 0.09, 0.105], [x * 1.3, 0.06, 0.112]], 0.007, 1.6, 0.0075, { sides: 4, rings: 10 }); } },
  // space buns coming undone
  buns: { w: 5, locks: (K) => { for (const s of BOTH) { const x = s * 0.088, y = s > 0 ? 0.145 : 0.13; K.puff([x, y, -0.015], [0.058, 0.052, 0.056], 0, 1); ring(K, [s * 0.068, 0.103, -0.015], [s * 0.6, 1, 0], 0.034, 0.012);
      for (const [a, l, c, w] of [[0.2, 0.11, 0.05, 0.02], [1.0, 0.13, -0.03, 0.022], [1.9, 0.1, -0.08, 0.02], [-0.6, 0.1, 0.05, 0.018]]) { const q = a * s + jit(0.2), dx = Math.sin(q), dy = Math.cos(q), z = jit(0.09) - 0.015; K.path([[x + dx * 0.03, y + dy * 0.03, z], [x + dx * l * 0.75, y + dy * l * 0.75, z * 1.4], [x + dx * l + s * 0.025, y + dy * l + c * 0.3, z * 2], [x + dx * l + s * 0.05, y + dy * l + c - 0.02, z * 2.4]], w, { th: 0.65, prof: [0.9, 1.1, 0.8, 0], rings: 10, sides: 5, smooth: 1 }); }
      K.path([[x + s * 0.02, y + 0.01, -0.05], [x + s * 0.07, y + 0.005, -0.055], [x + s * 0.085, y - 0.08, -0.04], [x + s * 0.06, -0.06, -0.03], [x + s * (s > 0 ? 0.075 : 0.06), s > 0 ? -0.15 : -0.11, -0.03], [x + s * 0.135, s > 0 ? -0.25 : -0.19, -0.04]], 0.032, { th: 0.65, prof: LOCK, rings: 14, sides: 6, smooth: 1 });   // the tail end that has already come down
      K.path([K.on(s * 0.5, 0.85, -0.004), K.on(s * 0.62, 0.98, 0.022), [s * 0.1, 0.03, 0.064], [s * 0.093, -0.05, 0.058], [s * 0.12, -0.12 + 0.02 * s, 0.05]], 0.016, { th: 0.6, prof: [0.6, 1.1, 1, 0.8, 0], rings: 12, sides: 5, smooth: 1 }); }
    nape(K, [[0.5, -0.15, 0.015], [-0.35, -0.18, 0.017], [0.08, -0.14, 0.014]]);
    strays(K, 6, 0.06, 0.15, 1); } },
  // the beehive that lost the fight: slumped over one ear and leaking
  beehive: { w: 5, field: { r: (d) => Math.max(HIVE[0](d), HIVE[1](d), HIVE[2](d)), from: TOP_FROM, soft: 0.03, bump: (th, ph) => 0.011 * Math.pow(Math.abs(Math.sin(ph * 6 - th * 0.5)), 0.6) }, locks: (K) => { band(K, (a) => 0.98 + 0.1 * (1 - Math.cos(a)) - 0.1 * Math.sin(a), 0.017, 0.003);
    { const P = []; for (let i = 0; i <= 26; i++) { const q = i / 26; P.push(K.on(2.6 + q * 14, 0.8 - 0.62 * q, -0.004)); } K.path(P, 0.031, { th: 0.62, prof: [0.3, 1, 1, 1, 1, 0.9, 0.6, 0], rings: 50, sides: 6, smooth: 1, dye: 0 }); }   // the coil, still wound
    for (const [P, w] of [[[[0.1, 0.17, 0.02], [0.18, 0.19, 0.03], [0.215, 0.1, 0.03], [0.175, -0.01, 0.03], [0.195, -0.1, 0.03], [0.265, -0.19, 0.03]], 0.036], [[[0.11, 0.16, -0.06], [0.19, 0.15, -0.07], [0.2, 0.04, -0.075], [0.165, -0.08, -0.07], [0.195, -0.17, -0.08], [0.275, -0.26, -0.1]], 0.036], [[[0.06, 0.17, -0.09], [0.1, 0.16, -0.145], [0.11, 0.05, -0.16], [0.085, -0.06, -0.14], [0.105, -0.15, -0.15], [0.165, -0.25, -0.19]], 0.034], [[[0.0, 0.16, -0.08], [-0.03, 0.13, -0.14], [-0.04, 0.03, -0.155], [-0.03, -0.06, -0.135], [-0.055, -0.11, -0.13], [-0.1, -0.17, -0.16]], 0.028],
      [[[0.05, 0.21, 0.0], [0.03, 0.28, 0.01], [0.09, 0.3, 0.02], [0.14, 0.27, 0.03], [0.16, 0.29, 0.035]], 0.02], [[[0.12, 0.21, -0.04], [0.19, 0.25, -0.05], [0.25, 0.21, -0.06], [0.29, 0.23, -0.07]], 0.02], [[[0.02, 0.17, 0.05], [-0.05, 0.2, 0.09], [-0.1, 0.13, 0.095], [-0.115, 0.05, 0.075], [-0.1, -0.03, 0.06], [-0.135, -0.09, 0.05]], 0.022], [[[0.06, 0.15, 0.06], [0.08, 0.16, 0.11], [0.095, 0.09, 0.115], [0.1, 0.03, 0.09], [0.125, 0.0, 0.085]], 0.02]]) K.path(P, w, { th: 0.62, prof: LOCK, rings: P.length * 2 + 1, sides: 6, smooth: 1 });
    strays(K, 7, 0.08, 0.05, 1.1); } },
  // half shaved, half tidal wave
  asym: { w: 2, locks: (K) => { for (let k = 0; k < 8; k++) { const q = k / 7, b = k % 2, z = 0.075 - 0.165 * q, h = 0.205 - 0.055 * q - 0.034 * b + jit(0.02), x = 0.2 - 0.03 * q + 0.02 * b, y = [-0.02, -0.13, -0.09, -0.2, -0.14, -0.23, -0.17, -0.25][k];
      K.path([[-0.058 - 0.008 * b, 0.066, z * 0.8], [-0.045, 0.125 - 0.012 * q, z * 0.95 + 0.008], [0.045, h, z + 0.022], [0.13, h - 0.035, z + 0.02], [x - 0.01, 0.045, z + 0.005], [x - 0.045 + 0.02 * b, (y + 0.02) / 2, z], [x - 0.035, y * 0.72, z - 0.005 + jit(0.03)], [x + 0.035 + 0.02 * b, y - 0.01, z - 0.02 + jit(0.03)]], 0.041, { th: 0.72, prof: [0.12, 0.75, 1.1, 1.2, 1.1, 0.95, 0.55, 0], rings: 17, sides: 6, smooth: 1 }); }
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
  bun: { w: 5, locks: (K) => { for (const [a, l, w] of [[-1.25, 0.11, 0.026], [-0.3, 0.09, 0.024], [0.45, 0.13, 0.028], [1.35, 0.13, 0.026]]) { const x = Math.sin(a), y = Math.cos(a); K.path([[x * 0.02, 0.14 + y * 0.02, -0.03], [x * l * 0.7, 0.145 + y * l * 0.7, -0.035], [x * l + 0.02, 0.145 + y * l, -0.05], [x * l * 1.3 + 0.04, 0.12 + y * l, -0.06]], w, { th: 0.65, prof: [1, 1.1, 0.8, 0], rings: 9, sides: 5, smooth: 1 }); }
    K.path([[0.0, 0.15, -0.045], [0.045, 0.165, -0.085], [0.07, 0.07, -0.122], [0.045, -0.03, -0.115], [0.07, -0.13, -0.12], [0.12, -0.18, -0.15]], 0.03, { th: 0.65, prof: LOCK, rings: 13, sides: 6, smooth: 1 });
    for (const [s, y, w] of [[-1, -0.15, 0.018], [1, -0.08, 0.015]]) K.path([K.on(s * 0.45, 0.85, -0.004), K.on(s * 0.6, 0.98, 0.022), [s * 0.1, 0.03, 0.064], [s * 0.093, y * 0.45, 0.058], [s * 0.12, y, 0.05]], w, { th: 0.6, prof: [0.6, 1.1, 1, 0.8, 0], rings: 12, sides: 5, smooth: 1 });
    nape(K, [[0.45, -0.16, 0.014], [0.05, -0.14, 0.013], [-0.4, -0.18, 0.016]]);
    strays(K, 8, 0.06, 0.2, 1.1); } },
};
export const WOMEN_WORN = { mane: 6, crimped: 5, perm: 5, sidetail: 5, hightail: 5, mall: 5, crop: 5, fro: 3, puffs: 3, buns: 4, beehive: 4, asym: 5, feather: 4, bun: 3 };   // how often each is worn: only the bun ever looked regulation
