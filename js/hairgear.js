// Big hair under headgear, and hair that moves. Headgear (js/wearart.js) presses the hairdo of js/toonhair.js instead of replacing it: a cap squashes what is under it and the
// rest bulges out below the rim, a headset band and mask straps pinch a groove, a hood or helmet flattens it against the glass. And a loose spring the ends of the hair hang on.
import * as THREE from 'three';
const V = (...a) => new THREE.Vector3(...a);
// most: how far out loose hair may stand (times the head)
// far: a strap or a headset leaves a tail that hangs well clear of the head alone
// one rule per kind of headgear: moves p (metres, the person's own space, rest pose) and says if it did. f: head.fit of js/wearart.js, u: body size
const bubble = (cx, cy, cz, rx, ry, rz) => (p) => { const x = (p.x - cx) / rx, y = (p.y - cy) / ry, z = (p.z - cz) / rz, l = Math.hypot(x, y, z); if (l <= 1) return false; p.set(cx + x / l * rx, cy + y / l * ry, cz + z / l * rz); return true; };
const ring = (y0, zc, rx, rz, half, open, u, far = 99, most = 99) => (p) => { const m = Math.min(most, 0.97 + Math.max(0, Math.abs(p.y - y0) - half) * open / u), z = p.z - zc, l = Math.hypot(p.x / rx, z / rz); if (l <= m || m > 2.5 || l > far) return false; p.x *= m / l; p.z = zc + z * m / l; return true; };
const RULES = {
  cap(f, u) { const ht = f.top - f.cy, y0 = f.top - ht * 0.78 + 0.018 * u, zc = f.zc - 0.004 * u, k = 0.93, rx = (f.hw + 0.014 * u) * k, ry = (ht * 0.78 + 0.012 * u) * k, rz = ((f.zf - f.zb) / 2 + 0.012 * u) * k, dome = bubble(0, y0, zc, rx, ry, rz), rim = ring(y0, zc, rx, rz, 0.022 * u, 14, u, 99, 1.85);
    return (p) => p.y > y0 ? dome(p) : rim(p); },
  hood(f, u) { const k = 0.93; return bubble(0, f.cy + 0.01 * u, f.zc + 0.01 * u, (f.hw + 0.05 * u) * k, ((f.top - f.bot) / 2 + 0.05 * u) * k, ((f.zf - f.zb) / 2 + 0.05 * u) * k); },
  helmet(f, u) { const R = 0.165 * u * 0.93; return bubble(0, f.cy + 0.012 * u, f.zc + 0.005 * u, R, R * 1.02, R * 1.03); },
  mask(f, u) { const rx = f.hw + 0.008 * u, rz = (f.zf - f.zb) / 2 + 0.008 * u, a = ring(f.earY + 0.045 * u, f.zc, rx, rz * 1.05, 0.012 * u, 14, u, 1.45), b = ring(f.mouthY + 0.024 * u, f.zc, rx, rz, 0.012 * u, 14, u, 1.45); return (p) => { const x = a(p); return b(p) || x; }; },
  headset(f, u) { const y0 = f.earY, z0 = f.zc - 0.026 * u, rx = f.hw + 0.012 * u, ry = (f.top - y0) * 0.94 + 0.004 * u;
    return (p) => { let on = false; const dz = Math.abs(p.z - z0), m = 0.95 + Math.max(0, dz - 0.014 * u) * 16 / u, y = p.y - y0, l = Math.hypot(p.x / rx, y / ry); if (y > 0 && m < 2.6 && l > m && l < 1.9) { p.x *= m / l; p.y = y0 + y * m / l; on = true; }
      const r = (p.x > 0 ? 0.05 : 0.03) * u, b = p.z - z0, c = p.y - y0, d = Math.hypot(b, c); if (Math.abs(p.x) > f.hw * 0.92 && Math.abs(p.x) < f.hw * 1.7 && d < r) { const k = r / Math.max(d, 1e-4); p.z = z0 + b * k; p.y = y0 + c * k; on = true; }   // the ear pads stay in sight, the hair stands round them
      return on; }; },
};
const cache = new WeakMap();   // hair geometry -> { headgear: pressed copy }: shared by everyone with that hairdo and body kind
/** geo pressed by gears [{ id, key, M, f, u }], in turn. toBone: hair mesh space -> head bone; M: head bone -> the person's space (js/wearart.js) */
export function pressHair(geo, gears, toBone) {
  const key = gears.map(g => g.key).join('+'); let C = cache.get(geo); if (!C) cache.set(geo, C = {}); if (C[key]) return C[key];
  const g = new THREE.BufferGeometry(), P = geo.attributes.position.array.slice(), SW = geo.attributes.skinWeight.array.slice(), H = geo.attributes.aHair, N0 = geo.attributes.normal, p = V(), n = P.length / 3, moved = new Uint8Array(n);
  for (const q of gears) { const rule = RULES[q.id]?.(q.f, q.u); if (!rule) continue; const M = new THREE.Matrix4().multiplyMatrices(q.M, toBone), Mi = M.clone().invert();
    for (let i = 0; i < n; i++) if (rule(p.fromArray(P, i * 3).applyMatrix4(M))) { p.applyMatrix4(Mi).toArray(P, i * 3); moved[i] = 1; SW[i * 4] = 1; SW[i * 4 + 1] = 0; } }   // held down: it does not bounce
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4)); g.deleteAttribute('normal'); g.setIndex(geo.index);
  g.computeVertexNormals(); { const N = g.attributes.normal; for (let i = 0; i < n; i++) if (!moved[i]) N.setXYZ(i, N0.getX(i), N0.getY(i), N0.getZ(i)); }   // what was not touched keeps its shading
  // the distant versions, pressed the same way once they exist (js/meshlod.js makes them in a worker)
  Object.defineProperty(g.userData, 'lods', { enumerable: true, get: () => { const L = geo.userData.lods; return L ? L.map((l, i) => i ? pressHair(l, gears, toBone) : g) : undefined; } });
  return (C[key] = g);
}

const SPRING = { k: 190, c: 6, max: 0.045, show: 1.8, far: 0.5 };   // stiffness (about 2.2 swings a second), drag, how far the spring may go (m), drawn larger than life by `show`; a jump past `far` is a teleport
const T = V(), D = V(), A = V(), sm = new THREE.Matrix4();
/** the skeleton of a hairdo: the head bone, and a loose copy of it that lags behind and overshoots. at: the point (head bone space) whose movement drives it */
export function swaySkeleton(head, inv, at) {
  const loose = new THREE.Bone(), sk = new THREE.Skeleton([head, loose], [inv, inv.clone()]), x = V(), v = V(), last = V(); let t0 = -1e9;
  loose.name = 'HairSway'; loose.matrixAutoUpdate = false;
  sk.update = function () {
    const t = performance.now() / 1000, dt = t - t0; T.copy(at).applyMatrix4(head.matrixWorld);
    if (dt < 0 || dt > 0.4 || T.distanceTo(last) > SPRING.far) { x.copy(T); v.set(0, 0, 0); last.copy(T); t0 = t; }
    else if (dt > 0.002) { D.copy(T).sub(last).divideScalar(dt); const n = Math.min(12, Math.ceil(dt * 120)), h = Math.min(dt, 0.1) / n;   // drag against the head's own speed: a steady walk leaves the hair where it is, only the bob, starts, stops and turns move it
      const off = x.sub(last); for (let i = 0; i < n; i++) { A.copy(v).sub(D).multiplyScalar(-SPRING.c).addScaledVector(off, -SPRING.k); v.addScaledVector(A, h); off.addScaledVector(v, h).addScaledVector(D, -h); }
      if (off.length() > SPRING.max) off.setLength(SPRING.max); x.add(T); last.copy(T); t0 = t; }
    D.copy(x).sub(T).multiplyScalar(SPRING.show); loose.matrixWorld.copy(head.matrixWorld).premultiply(sm.makeTranslation(D.x, D.y, D.z));
    THREE.Skeleton.prototype.update.call(this);
  };
  return sk;
}
