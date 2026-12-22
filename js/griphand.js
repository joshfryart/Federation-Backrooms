// The player's own hand round whatever they hold (first person). A cartoon glove-hand: thick fingers, a round thumb, a uniform cuff with its ring, inked like the crew.
// gripHand(group, { sleeve, skin }): measures the item already in the group and adds the hand where a right hand would take it: a fist round a handle, or a thumb over the edge of a flat thing.
import * as THREE from 'three';
import { addInk } from './ink.js';

const mats = {};
const mat = (key, c) => mats[key + c] || (mats[key + c] = new THREE.MeshStandardMaterial({ name: 'hand', color: c, roughness: 0.85 }));
const Y = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
function limb(g, m, a, b, r0, r1 = r0) {   // a tapered sausage from a to b
  _d.subVectors(b, a); const len = _d.length() || 1e-4, o = new THREE.Mesh(new THREE.CapsuleGeometry(r0, len, 5, 12), m); o.position.copy(a).addScaledVector(_d, 0.5); o.quaternion.setFromUnitVectors(Y, _d.normalize());
  if (r1 !== r0) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (r1 / r0 - 1) * Math.max(0, Math.min(1, p.getY(i) / len + 0.5)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } o.geometry.computeVertexNormals(); }
  g.add(o); return o;
}
// the bounds of the item where a plane cuts it (axis 'y' or 'z' at height h, in the group's space)
function section(g, inv, axis, h) {
  const b = new THREE.Box3(), m = new THREE.Matrix4(), T = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], q = new THREE.Vector3();
  g.traverse(o => { if (!o.isMesh || !o.geometry) return; m.multiplyMatrices(inv, o.matrixWorld); const p = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : p.count;
    for (let i = 0; i < n; i += 3) { for (let k = 0; k < 3; k++) T[k].fromBufferAttribute(p, I ? I.getX(i + k) : i + k).applyMatrix4(m);
      for (let k = 0; k < 3; k++) { const A = T[k], B = T[(k + 1) % 3], da = A[axis] - h, db = B[axis] - h; if (da * db < 0) b.expandByPoint(q.copy(A).lerp(B, da / (da - db))); } } });
  return b.isEmpty() ? null : b;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function gripHand(g, { sleeve = 0xa3231c, skin = 0xd9a47c, pistol = false } = {}) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), box = new THREE.Box3(), b1 = new THREE.Box3();
  g.traverse(o => { if (o.isMesh && o.geometry) { o.geometry.boundingBox || o.geometry.computeBoundingBox(); b1.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(inv); box.union(b1); } }); if (box.isEmpty()) return null;
  const s = box.getSize(V(0, 0, 0)), c = box.getCenter(V(0, 0, 0)), h = new THREE.Group(), sk = mat('skin', skin), cl = mat('cloth', 0x3a3f55), ri = mat('ring', sleeve), r = 0.0125;
  const small = !pistol && Math.max(s.x, s.y, s.z) < 0.09, lying = !small && s.x > Math.max(0.055, s.z * 0.25) && s.z > 0.08 && s.y < 0.05, flat = pistol ? false : lying || (!small && s.x > 0.055 && s.y > 0.08 && s.z < 0.06), along = !pistol && s.z > s.y ? 'z' : 'y'; let wrist;
  if (small) {   // a badge or a chip: held up between finger and thumb
    const x = c.x + s.x / 2, y = c.y - s.y * 0.2, z = c.z; limb(h, sk, V(x + 0.03, y - 0.05, z + 0.01), V(x - 0.004, y - 0.004, z + 0.012), 0.013, 0.0115); limb(h, sk, V(x + 0.034, y - 0.03, z - 0.022), V(x + 0.002, y + 0.012, z - 0.014), r, 0.0105);
    for (let i = 0; i < 3; i++) { limb(h, sk, V(x + 0.05, y - 0.034 - i * 0.02, z - 0.02), V(x + 0.014, y - 0.036 - i * 0.02, z - 0.034 + i * 0.004), r); limb(h, sk, V(x + 0.014, y - 0.036 - i * 0.02, z - 0.034 + i * 0.004), V(x + 0.02, y - 0.04 - i * 0.02, z + 0.002), 0.0115); }
    const p = limb(h, sk, V(x + 0.046, y - 0.03, z), V(x + 0.052, y - 0.085, z + 0.012), 0.027, 0.023); p.scale.z = 0.8; wrist = V(x + 0.056, y - 0.1, z + 0.02); }
  else if (flat) {   // a tablet or a scanner: palm behind, fingers round the far edge, thumb on the front
    const x = box.max.x, tall = lying ? s.z : s.y, y = (lying ? -box.max.z : box.min.y) + Math.min(0.06, tall * 0.35), zf = lying ? box.max.y : box.max.z, zb = lying ? box.min.y : box.min.z, V = (a, b, c) => lying ? new THREE.Vector3(a, c, -b) : new THREE.Vector3(a, b, c);   // lying flat: the same grip, tipped forward
    limb(h, sk, V(x + 0.022, y - 0.022, (zf + zb) / 2 + 0.004), V(x - 0.012, y + 0.016, zf + 0.008), 0.0145, 0.0125);
    for (let i = 0; i < 4; i++) { limb(h, sk, V(x + 0.012, y - 0.022 + i * 0.021, zb - 0.014), V(x - Math.min(0.06, s.x * 0.7), y - 0.018 + i * 0.022, zb - 0.013), r); }
    const p = limb(h, sk, V(x + 0.018, y + 0.022, zb - 0.004), V(x + 0.03, y - 0.05, zb + 0.008), 0.026, 0.023); p.scale.z = 0.8; wrist = V(x + 0.036, y - 0.066, zb + 0.012); }
  else {   // a handle: a fist round it, near the end that points at the player
    const at = pistol ? V(c.x, box.min.y + 0.045, 0) : along === 'z' ? V(c.x, c.y, Math.min(s.z > 0.3 ? -0.05 : 0.05, box.max.z - Math.min(0.075, s.z * 0.3))) : V(c.x, s.y > 0.5 ? 0.03 : s.x > 0.1 ? Math.min(0.03, box.max.y - 0.05) : box.min.y + Math.min(0.09, s.y * 0.3), c.z);
    const cut = section(g, inv, along, along === 'z' ? at.z : at.y); if (cut) { const m = cut.getCenter(V(0, 0, 0)); at.x = m.x; if (along === 'z') at.y = m.y; else at.z = m.z; }   // where the handle really is at the grip (a hook or a head sticks out elsewhere)
    const z = (cut || box).getSize(V(0, 0, 0)), R = Math.min(0.03, Math.max(0.012, (along === 'z' ? Math.min(z.x, z.y) : Math.min(z.x, z.z)) / 2));
    const P = (a, q, t) => along === 'z' ? V(at.x + Math.cos(a) * q, at.y + Math.sin(a) * q, at.z + t) : V(at.x + Math.cos(a) * q, at.y + t, at.z - Math.sin(a) * q);   // round the handle: 0 = the right side, 90 deg = the top (or the far side)
    const q = R + r * 0.75;
    for (let i = 0; i < 4; i++) { const t = -0.034 + i * 0.0225, k = [0.0128, 0.0132, 0.0128, 0.0112][i], u = along === 'z' ? -1 : 1; limb(h, sk, P(0.35 * u, q + 0.004, t), P(1.5 * u, q, t), k); limb(h, sk, P(1.5 * u, q, t), P(2.7 * u, q, t), k * 0.97); limb(h, sk, P(2.7 * u, q, t), P(3.7 * u, q, t), k * 0.9); }
    const u = along === 'z' ? 1 : -1; limb(h, sk, P(0.5 * u, q + 0.01, 0.022), P(1.35 * u, q + 0.002, -0.004), 0.0145); limb(h, sk, P(1.35 * u, q + 0.002, -0.004), P(1.9 * u, q + 0.001, -0.036), 0.0135, 0.0125);
    const p = limb(h, sk, P(0.1 * u, q + 0.006, -0.026), P(0.1 * u, q + 0.008, 0.034), 0.026, 0.025); p.scale.x = 0.8; wrist = along === 'z' ? V(at.x + q + 0.014, at.y - 0.03, at.z + 0.056) : V(at.x + q + 0.022, at.y - 0.055, at.z + 0.02); }
  const dir = V(0.34, -0.62, 0.7).normalize(), on = (t) => wrist.clone().addScaledVector(dir, t);
  limb(h, sk, on(-0.03), on(0.03), 0.023); limb(h, cl, on(0.05), on(0.36), 0.036, 0.05);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0385, 0.0385, 0.02, 20), ri); ring.position.copy(on(0.03)); ring.quaternion.setFromUnitVectors(Y, dir); h.add(ring);
  h.traverse(o => { if (o.isMesh) { o.renderOrder = 10; o.castShadow = o.receiveShadow = false; o.frustumCulled = false; } }); addInk(h, () => true); g.add(h); h.name = 'griphand'; return h;
}
