// Tools for the toon hairdos: shells blown up to a shape (ball, cloud, flat top) and solid locks, ringlets, wisps and puffs stood on the scalp (sculpt). Used by js/toonhair.js and the style lists js/hairdos-men.js and js/hairdos-women.js.
import * as THREE from 'three';
export const NT = 48, NP = 30, PHI_MAX = 2.25;   // azimuth columns, polar rows (pole excluded), lowest polar angle (rad from straight up)
// ---- the hairdos (Dec 22, 80s / 90s anime silhouettes: told apart across a room). w: the cut whose hairline and paint they use (js/look.js HAIR_EDGE);
// field: the shell blown up to r(direction) from just above the hairline; locks: solid pieces stood on it. Metres on an average head, from its centre: x to the person's left, y up, z to the front.
export const EAR_FROM = [[0, 0.056], [0.6, 0.048], [0.95, 0.03], [1.4, 0.012], [1.9, -0.01], [2.3, -0.06], [Math.PI, -0.07]], FRO_FROM = [[0, 0.054], [0.6, 0.042], [0.85, 0.022], [1.15, 0.01], [1.4, 0.006], [1.9, -0.025], [2.3, -0.06], [Math.PI, -0.07]], FT_FROM = [[0, 0.056], [0.7, 0.045], [1.1, 0.028], [1.6, 0.022], [Math.PI, 0]], TOP_FROM = [[0, 0.06], [0.7, 0.056], [1.6, 0.05], [Math.PI, 0.03]];
export const ball = (rad, oy, oz) => (d) => { const b = d.y * oy + d.z * oz; return b + Math.sqrt(Math.max(0, b * b - oy * oy - oz * oz + rad * rad)); };
// a cloud: balls all round a centre, the shell on their outer envelope, tucked in underneath
export const cloud = (rad, lobe, n, oy, oz) => { const C = []; for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.75, q = Math.sqrt(1 - y * y), a = i * 2.39996; C.push([Math.sin(a) * q * rad, y * rad + oy, Math.cos(a) * q * rad + oz]); }
  const core = ball(rad + lobe * 0.4, oy, oz); return (d) => { let r = core(d); for (const [x, y, z] of C) { const b = d.x * x + d.y * y + d.z * z, k = b * b - x * x - y * y - z * z + lobe * lobe; if (b > 0 && k > 0) r = Math.max(r, b + Math.sqrt(k)); } return r * (1 - 1.3 * Math.max(0, -d.y - 0.36)); }; };
// the flat top: walls straight up from the temples, a little wider at the top, cut off level
export const FT = { a: 0.078, b: 0.098, h: 0.118, k0: 0.92, k1: 0.95 }, ftPlan = (th) => Math.pow(Math.pow(Math.abs(Math.sin(th)) / FT.a, 3) + Math.pow(Math.abs(Math.cos(th)) / FT.b, 3), -1 / 3);
export const ftR = (d) => { const s = Math.hypot(d.x, d.z), a0 = Math.atan2(d.x, d.z), p = ftPlan(a0) * (1 + 0.035 * Math.cos(a0 * 12)), k = s - p * FT.k1 * d.y; return Math.min(k > 1e-3 ? p * FT.k0 / k : 1, d.y > 1e-3 ? FT.h / d.y : 1); };
export const jit = (a) => (Math.random() - 0.5) * a;
export const curlBump = (th, ph) => 0.009 * Math.sin(th * 9 + (Math.floor(ph / 0.32) % 2) * Math.PI) * Math.abs(Math.sin(ph / 0.32 * Math.PI)) * Math.min(1, Math.sin(ph) * 1.6);
export const SPIKES = [[0.35, 0.62, 1], [-0.35, 0.62, 1.05], [0.85, 0.72, 1], [-0.85, 0.72, 0.95], [0, 0.3, 1.15], [1.45, 0.62, 1.1], [-1.45, 0.62, 1.1], [2.2, 0.55, 1.1], [-2.2, 0.55, 1.1], [3.1, 0.6, 1.1], [1.5, 1.08, 0.95], [-1.5, 1.08, 0.95], [2.05, 1.15, 1], [-2.05, 1.15, 1], [2.75, 1.1, 1], [-2.75, 1.1, 1], [1.95, 1.6, 0.7], [-1.95, 1.6, 0.7], [2.5, 1.65, 0.75], [-2.5, 1.65, 0.75], [3.14, 1.6, 0.8]], FRINGE = [[0, 0.93, 0.5], [0.42, 0.95, 0.52], [-0.42, 0.95, 0.52], [0.85, 1.02, 0.55], [-0.85, 1.02, 0.55]];
// the solid pieces, in world space on the bind pose, faces out. H (aHair): 1, round the lock 0 (outside) .. 1 (underneath), 10 + 0..1 along it. F (aFace): 1 = takes the streak, one number per lock, then where the shine sits (0..0.4 further along), 1 = a wound bun, 2 = a puff
export function sculpt(fn, { c, u, R, at, ground = null }) {
  const P = [], H = [], F = [], I = [], V = (a) => new THREE.Vector3(...a), wd = (a) => V(a).multiplyScalar(u).add(c);
  const tube = (pts, w, { th = 0.8, prof = null, rings = 6, sides = 7, side = null, dye = null, shine = 0, smooth = 0, crimp = 0, waves = 6, even = 0 } = {}, out = null) => {
    const cv = new THREE.CatmullRomCurve3(pts), base = P.length / 3, id = Math.random(), dy = dye ?? (Math.random() < 0.36 ? 1 : 0), A = side ? V(side) : null, tipped = !prof || !prof[prof.length - 1];
    // rings where the lock bends, few where it runs straight: rounder outlines for the same triangles (crimped locks and ringlets keep them even)
    const at0 = [0]; if (crimp || even || rings < 4) for (let y = 1; y <= rings; y++) at0.push(y / rings); else { const N = 64, W = [0], T = cv.getLength(20) || 1; let a = cv.getPoint(0), da = cv.getTangent(0); for (let i = 1; i <= N; i++) { const b = cv.getPoint(i / N), db = cv.getTangent(i / N); W.push(W[i - 1] + a.distanceTo(b) / T + 0.55 * da.angleTo(db)); a = b; da = db; }
      for (let y = 1, i = 1; y < rings; y++) { const w0 = W[N] * y / rings; while (W[i] < w0) i++; at0.push((i - 1 + (w0 - W[i - 1]) / (W[i] - W[i - 1])) / N); } at0.push(1); }
    for (let y = 0; y <= rings; y++) { const s = at0[y], q = cv.getPoint(s), d = cv.getTangent(Math.min(s, 0.98)); if (out && y === 0) d.copy(cv.getTangent(0.05));
      const n = out ? out.clone() : q.clone().sub(c).setY((q.y - c.y) * 0.6); const e = A ? A.clone().addScaledVector(d, -A.dot(d)) : new THREE.Vector3().crossVectors(n, d); if (e.lengthSq() < 1e-6) e.set(1, 0, 0).addScaledVector(d, -d.x); e.normalize(); const f = new THREE.Vector3().crossVectors(d, e); if (f.dot(n) < 0) f.negate();
      if (crimp) q.addScaledVector(f, crimp * u * (Math.abs(((s * waves) % 1) * 2 - 1) * 2 - 1) * Math.min(1, s * 4));   // crimped with the iron: a zigzag along the lock (give it 2 rings a wave)
      let k; if (prof) { const x = s * (prof.length - 1), j = Math.min(prof.length - 2, Math.floor(x)), g = x - j, A0 = prof[Math.max(0, j - 1)], B0 = prof[j], C0 = prof[j + 1], D0 = prof[Math.min(prof.length - 1, j + 2)]; k = smooth ? Math.max(0.01, B0 + 0.5 * g * (C0 - A0 + g * (2 * A0 - 5 * B0 + 4 * C0 - D0 + g * (3 * (B0 - C0) + D0 - A0)))) : B0 + (C0 - B0) * g; } else k = Math.pow(1 - s, 0.85) * (0.9 + 0.5 * s) * Math.min(1, 0.7 + s * 1.5); if (y === rings && tipped) k = 0.01;
      if (ground && y) { const g = () => ground(q.x, q.z) + w * th * k * u * 0.7, lost = g() - q.y; if (lost > 0) { const x = q.x - c.x, z = q.z - c.z, l = Math.hypot(x, z) || 1; q.x += x / l * lost * 0.3; q.z += z / l * lost * 0.3; q.y = Math.max(q.y, g()); } }   // long locks lie on the shoulders and slide off them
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
    curl: (pts, rad, turns, w, o = {}) => { const cv = new THREE.CatmullRomCurve3(pts.map(wd)), n = Math.ceil(turns * 9), out = [], a0 = o.phase ?? Math.random() * 6.28, dir = o.dir ?? 1, e = new THREE.Vector3(1, 0, 0), f = new THREE.Vector3();   // a corkscrew ringlet wound round a path
      for (let i = 0; i <= n; i++) { const s = i / n, d = cv.getTangent(s), a = a0 + dir * s * turns * 2 * Math.PI, k = rad * u * Math.min(1, s * 5) * (1 - 0.35 * s); e.addScaledVector(d, -d.dot(e)).normalize(); f.crossVectors(d, e); out.push(cv.getPoint(s).addScaledVector(e, Math.cos(a) * k).addScaledVector(f, Math.sin(a) * k)); }
      tube(out, w, { th: 0.8, prof: [0.6, 1, 1, 1, 0.8, 0], rings: n, sides: 4, smooth: 1, even: 1, ...o }); },
    wisp: (pts, w = 0.006, o = {}) => tube(pts.map(wd), w, { th: 0.8, prof: [1, 1, 0.7, 0], rings: 7, sides: 3, smooth: 1, ...o }),   // a stray hair standing off the rest
    spike: (az, ph, len, w, t, o = {}) => { const n = V([Math.sin(ph) * Math.sin(az), Math.cos(ph), Math.sin(ph) * Math.cos(az)]), p = Math.round(ph / PHI_MAX * NP), q = Math.round(az / (2 * Math.PI) * NT);   // a cone lock out of the scalp: len along the scalp's normal plus t
      const a = c.clone().addScaledVector(n, R[at(q, p)] - (o.sink ?? 0.014) * u), tip = a.clone().addScaledVector(n, len * u).add(V(t).multiplyScalar(u)), m = a.clone().lerp(tip, 0.45).addScaledVector(n, (o.lift ?? 0.02) * u); tube([a, m, tip], w, o, o.side ? null : n); },
    puff: (at0, r, bump, wound, dye = null) => { const q = wd(at0), base = P.length / 3, id = Math.random(), a = 18, b = 12, dy = dye ?? 0;
      for (let y = 0; y <= b; y++) for (let x = 0; x < a; x++) { const ph = y / b * Math.PI, th = x / a * 2 * Math.PI, k = 1 + bump / r[0] * (1 + Math.sin(th * 6 + (y >> 1) % 2 * Math.PI) * Math.sin(ph)) * (y % 2 ? 1 : -0.4); P.push(q.x + Math.sin(ph) * Math.sin(th) * r[0] * k * u, q.y + Math.cos(ph) * r[1] * k * u, q.z + Math.sin(ph) * Math.cos(th) * r[2] * k * u); H.push(1, 1 - Math.abs(x / a * 2 - 1), 10 + y / b); F.push(dy, id, wound ? 1 : 2); }
      const st = I.length, v = (y, x) => base + y * a + x % a; for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { if (y < b - 1) I.push(v(y, x + 1), v(y + 1, x), v(y + 1, x + 1)); if (y) I.push(v(y, x), v(y + 1, x), v(y, x + 1)); }
      orient(st, (i, o) => o.copy(q)); },
  };
  fn(K); return { P, H, F, I };
}
