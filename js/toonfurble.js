// The drawn furble: one small mesh of fat fur tufts with a cowlick and two shiny eyes, shown instead of the classic one's ten see-through fur shells
// (those have no outline to draw and cost ten draw calls). Shared geometry, one material per coat colour. Used by js/actors.js makeTribble.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';

const COAT = { 0x8a6a4a: 0xd8782c, 0xb09070: 0xe8b060, 0x555048: 0x7a62b0, 0xc8b8a0: 0xf2dcc0, 0x7a5a3a: 0xb84c30 };
const mats = new Map(); let geo = null;
const rnd = (() => { let s = 0x5eed; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; });   // its own stream: seeded runs keep theirs

function build() {
  const R = rnd(), parts = [], up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
  // k(position) is the grey a vertex gets (times the coat colour); normals point out from the ball's centre, so the light falls on it as on one round thing
  const add = (g, k) => {
    const p = g.attributes.position, c = new Float32Array(p.count * 3), n = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = k(v, i); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = q; v.normalize(); n[i * 3] = v.x; n[i * 3 + 1] = v.y; n[i * 3 + 2] = v.z; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.deleteAttribute('uv'); parts.push(g.index ? g.toNonIndexed() : g);
  };
  add(new THREE.SphereGeometry(0.2, 14, 10), () => 0.62);
  const tuft = (dir, lean, len, wide, tone) => {
    const g = new THREE.ConeGeometry(wide, len, 5, 1, true); g.translate(0, len * 0.38, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, lean.clone().normalize())); g.translate(dir.x * 0.19, dir.y * 0.19, dir.z * 0.19);
    add(g, (p) => tone * (0.72 + 0.5 * THREE.MathUtils.smoothstep(p.length(), 0.19, 0.19 + len * 0.7)));
  };
  const N = 84;
  for (let i = 0; i < N; i++) {   // even spots over the ball, every tuft combed down and a little round
    const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    if (d.z > 0.72 && d.y > -0.25 && d.y < 0.62) continue;   // the face stays clear
    tuft(d, d.clone().add(new THREE.Vector3(-d.z * 0.45, -0.55 * (1 - Math.abs(y)) - 0.1, d.x * 0.45)), 0.13 + R() * 0.05, 0.062, 0.86 + R() * 0.24);
  }
  for (const [x, z, l] of [[0, 0, 0.24], [0.5, 0.1, 0.19], [-0.45, 0.2, 0.2], [0.1, -0.5, 0.18]]) tuft(new THREE.Vector3(x * 0.3, 0.95, z * 0.3), new THREE.Vector3(x, 1.1, z), l, 0.05, 1.1);
  for (const s of [-1, 1]) {
    const e = new THREE.SphereGeometry(0.036, 10, 8); e.scale(1, 1.25, 0.6); e.translate(s * 0.075, 0.045, 0.2); add(e, () => 0.02);
    const g = new THREE.SphereGeometry(0.012, 6, 5); g.translate(s * 0.075 - 0.012, 0.068, 0.224); add(g, () => 5);
  }
  return mergeGeometries(parts);
}
/** a mesh for the fur group (radius about 0.3), visible in the drawn look only */
export function toonFurble(base) {
  geo ??= build(); let m = mats.get(base);
  if (!m) { mats.set(base, m = new THREE.MeshStandardMaterial({ color: COAT[base] ?? base, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); Object.defineProperty(m, 'visible', { get: () => LOOK.value > 0, set() {} }); }
  const o = new THREE.Mesh(geo, m); o.castShadow = true; return o;
}
