// The Compliance Drone in the cel look: a clear cartoon robot in place of the murky pressure suit. Cream armour shells with an orange band over a dark undersuit, a
// domed helmet with one glowing slot, claw gauntlet, big boots. One merged, vertex-coloured shell per bone (flat colours, no texture); the rig, its clips, its size and
// its hit box stay. js/enemies.js droneKit calls it; the classic look keeps the old suit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pinToBone } from './humans.js'; import { ownRandom } from './roompaint.js';
const C = { cream: 0xe9dcb8, band: 0xe8641c, ink: 0x15131f, joint: 0x39455c, steel: 0x8fa3b5 };
let shell = null;
export function droneArmour(H, glow) { return ownRandom(() => {
  shell ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.05 });
  H.inner.updateMatrixWorld(true);
  const u = H.height / 1.9, W = (n) => H.inner.getObjectByName(n).getWorldPosition(new THREE.Vector3()), parts = {}, lit = {}, V = (x, y, z) => new THREE.Vector3(x * u, y * u, z * u);
  const add = (bone, g, col, at, q, set = parts) => {
    g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    g.scale(u, u, u); if (q) g.applyQuaternion(q); g.translate(at.x, at.y, at.z);
    if (col != null) { const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    (set[bone] ||= []).push(g);
  };
  const box = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, r), cyl = (a, b, h, n = 18) => new THREE.CylinderGeometry(a, b, h, n), rot = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  const hd = W('Head'), sp = W('spine_03'), pel = W('pelvis'), off = (p, x, y, z) => p.clone().add(V(x, y, z));
  // the suit goes dark and flat, and ends at the neck: the helmet has no head and no collar in it to poke through
  H.inner.traverse(o => { if (!o.isSkinnedMesh) return;
    const rest = (n) => { const i = o.skeleton.bones.findIndex(b => b.name === n); return new THREE.Vector3().setFromMatrixPosition(o.skeleton.boneInverses[i].clone().invert()).applyMatrix4(o.bindMatrixInverse); };   // where a bone rests in the mesh's own space
    const top = rest('Head'), up = top.clone().sub(rest('pelvis')), at = top.clone().addScaledVector(up, -0.1 * u / hd.distanceTo(pel)); up.normalize(); const m = o.material = new THREE.MeshStandardMaterial({ color: 0x2b3448, roughness: 0.75 }), cut = new THREE.Vector4(up.x, up.y, up.z, up.dot(at));
    m.customProgramCacheKey = () => 'droneUnder'; m.onBeforeCompile = (sh) => { sh.uniforms.uCut = { value: cut };
      sh.vertexShader = 'uniform vec4 uCut; varying float vCut;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCut = dot(position, uCut.xyz) - uCut.w;');
      sh.fragmentShader = 'varying float vCut;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (vCut > 0.0) discard;'); };
  });
  // helmet: a dome on a drum, the slot of its eye, ear discs, a whip aerial
  const hc = off(hd, 0, 0.09, 0.02); add('Head', cyl(0.165, 0.18, 0.2, 24), C.cream, off(hc, 0, -0.03, 0)); add('Head', new THREE.SphereGeometry(0.165, 24, 10, 0, 7, 0, Math.PI / 2), C.cream, off(hc, 0, 0.07, 0)); add('Head', cyl(0.19, 0.2, 0.05, 24), C.band, off(hc, 0, -0.14, 0));
  add('Head', new THREE.CylinderGeometry(0.176, 0.178, 0.1, 20, 1, true, -1.15, 2.3), C.ink, off(hc, 0, 0.02, 0.004)); add('Head', box(0.05, 0.2, 0.3, 0.02), C.band, off(hc, 0, 0.18, -0.02));
  for (const s of [-1, 1]) { add('Head', cyl(0.07, 0.07, 0.05, 16), C.joint, off(hc, s * 0.185, 0.01, -0.02), rot(0, 0, Math.PI / 2)); add('Head', cyl(0.04, 0.04, 0.03, 14), C.band, off(hc, s * 0.215, 0.01, -0.02), rot(0, 0, Math.PI / 2)); }
  add('Head', cyl(0.006, 0.01, 0.22, 6), C.ink, off(hc, 0.2, 0.17, -0.02)); add('Head', new THREE.SphereGeometry(0.022, 10, 8), C.band, off(hc, 0.2, 0.29, -0.02));
  add('Head', new THREE.CylinderGeometry(0.182, 0.182, 0.04, 16, 1, true, -0.85, 1.7), null, off(hc, 0, 0.022, 0.004), null, lit);
  // chest: a rounded block with a chevron and a lamp, back pack, collar
  add('spine_03', box(0.46, 0.36, 0.36, 0.09), C.cream, off(sp, 0, 0.0, 0.02)); add('spine_03', cyl(0.17, 0.21, 0.07, 20), C.joint, off(sp, 0, 0.2, 0.01)); add('spine_03', box(0.3, 0.32, 0.16, 0.04), C.joint, off(sp, 0, 0.02, -0.21));
  for (const s of [-1, 1]) for (const k of [0, 1]) add('spine_03', box(0.17, 0.035, 0.02, 0.008), k ? C.ink : C.band, off(sp, s * 0.07, -0.04 - k * 0.055, 0.2), rot(0, 0, s * 0.5));
  add('spine_03', cyl(0.05, 0.05, 0.03, 18), C.ink, off(sp, 0, 0.09, 0.2), rot(Math.PI / 2)); add('spine_03', cyl(0.034, 0.034, 0.04, 16), null, off(sp, 0, 0.09, 0.203), rot(Math.PI / 2), lit);
  // hips
  add('pelvis', cyl(0.2, 0.205, 0.07, 22), C.band, off(pel, 0, 0.06, 0.005)); add('pelvis', box(0.12, 0.1, 0.06, 0.02), C.ink, off(pel, 0, 0.06, 0.2)); add('pelvis', box(0.2, 0.16, 0.3, 0.06), C.cream, off(pel, 0, -0.04, 0.01));
  // limbs: shells laid along the bone from a to b, t0..t1 of its length
  const limb = (bone, next, ra, rb, t0, t1, col) => { const a = W(bone), d = W(next).sub(a), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()); add(bone, cyl(rb, ra, L * (t1 - t0) / u, 16), col, a.clone().addScaledVector(d, (t0 + t1) / 2), q); };
  for (const s of ['l', 'r']) {
    const sh = W('upperarm_' + s), si = Math.sign(sh.x) || 1; add('upperarm_' + s, new THREE.SphereGeometry(0.135, 18, 12), C.cream, off(sh, si * 0.03, 0.01, 0)); limb('upperarm_' + s, 'lowerarm_' + s, 0.115, 0.1, 0.36, 0.5, C.band);
    limb('lowerarm_' + s, 'hand_' + s, 0.075, 0.115, 0.18, 0.92, C.cream); limb('lowerarm_' + s, 'hand_' + s, 0.12, 0.12, 0.8, 0.95, C.band); add('lowerarm_' + s, new THREE.SphereGeometry(0.075, 14, 10), C.joint, W('lowerarm_' + s));
    add('calf_' + s, new THREE.SphereGeometry(0.108, 16, 11), C.band, W('calf_' + s).add(V(0, 0, 0.02)));
    limb('calf_' + s, 'foot_' + s, 0.118, 0.155, 0.24, 0.98, C.cream); limb('calf_' + s, 'foot_' + s, 0.162, 0.166, 0.86, 1.0, C.band);
    const f = W('foot_' + s), b = H.inner.getObjectByName('ball_' + s)?.getWorldPosition(new THREE.Vector3()) || f.clone().add(V(0, 0, 0.13)), dx = b.x - f.x, dz = b.z - f.z, n = Math.hypot(dx, dz) || 1;
    add('foot_' + s, box(0.19, 0.15, 0.4, 0.06), C.joint, new THREE.Vector3(f.x + dx / n * 0.08 * u, Math.min(f.y, b.y) + 0.02 * u, f.z + dz / n * 0.08 * u), rot(0, Math.atan2(dx, dz)));
  }
  for (const [set, m] of [[parts, shell], [lit, glow]]) for (const b in set) { const o = new THREE.Mesh(mergeGeometries(set[b]), m); o.castShadow = m === shell; o.receiveShadow = m === shell; o.name = 'drone_' + b; pinToBone(H.inner, b, o); }
  return hc;
}); }
