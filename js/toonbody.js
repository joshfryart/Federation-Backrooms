// Crew proportions for the cel + TV set look (crew design round 3): a slightly larger head, broader shoulders and a narrower waist, the
// classic animated-series build. Done once per body kind on the source geometry (every clone, LOD and face shape is built from it), in the
// bind pose, weighted by each vertex's skin weights so the joints blend smoothly and every mesh of the body (skin, uniform, hair, eyes, teeth,
// lashes) moves together. Bones and clips are untouched: limb lengths and animation stay exactly as before.
//   head:      vertices on the head and its children scale TOON.head about the neck joint (grows up and out from the collar); morph deltas too
//   shoulders: vertices on the clavicles (and the top of the upper arms, half) move out sideways, TOON.shoulder of their distance from the spine
//   waist:     vertices on spine_01 (and the pelvis, half) pull in toward the spine axis by TOON.waist in x and z
import * as THREE from 'three';
export const TOON = { head: 1.09, shoulder: 0.1, waist: 0.075 };
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

// per bone weights for one skeleton: head (Head and everything under it), shoulder, waist
function boneFactors(bones) {
  const under = (b, name) => { for (let p = b; p; p = p.parent) if (p.name === name) return true; return false; };
  return bones.map(b => ({
    head: under(b, 'Head') ? 1 : 0,
    shoulder: /^clavicle_[lr]$/.test(b.name) ? 1 : /^upperarm_[lr]$/.test(b.name) ? 0.5 : 0,
    waist: b.name === 'spine_01' ? 1 : b.name === 'pelvis' ? 0.5 : 0,
  }));
}
// bone origin in the mesh's own (bind) space
function boneAt(mesh, i, out) { _m.copy(mesh.skeleton.boneInverses[i]).invert(); out.set(0, 0, 0).applyMatrix4(_m).applyMatrix4(mesh.bindMatrixInverse); return out; }

export function toonBody(root, t = TOON) {
  const done = new Set(); let moved = 0;
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isSkinnedMesh || done.has(o.geometry)) return; done.add(o.geometry);
    const bones = o.skeleton.bones, F = boneFactors(bones), idx = (n) => bones.findIndex(b => b.name === n);
    const iNeck = idx('Head') >= 0 ? idx('Head') : idx('neck_01'), iSp = idx('spine_01'), iPel = idx('pelvis'); if (iNeck < 0 || iPel < 0) return;
    const neck = boneAt(o, iNeck, new THREE.Vector3()), pel = boneAt(o, iPel, new THREE.Vector3()), axis = boneAt(o, iSp >= 0 ? iSp : iPel, new THREE.Vector3());
    const g = o.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = pos.count;
    const morphs = g.morphAttributes.position || [], rel = g.morphTargetsRelative;
    for (let i = 0; i < n; i++) {
      let h = 0, s = 0, w = 0, tot = 0;
      for (let k = 0; k < 4; k++) { const wk = sw.getComponent(i, k); if (!wk) continue; const f = F[si.getComponent(i, k)]; tot += wk; if (!f) continue; h += f.head * wk; s += f.shoulder * wk; w += f.waist * wk; }
      if (!tot) continue; h /= tot; s /= tot; w /= tot; if (!h && !s && !w) continue;
      _v.fromBufferAttribute(pos, i); const x0 = _v.x, y0 = _v.y, z0 = _v.z;
      if (h) { const k = 1 + (t.head - 1) * h; _v.sub(neck).multiplyScalar(k).add(neck); for (const m of morphs) { if (rel) m.setXYZ(i, m.getX(i) * k, m.getY(i) * k, m.getZ(i) * k); } }
      if (s) _v.x = axis.x + (_v.x - axis.x) * (1 + t.shoulder * s);
      if (w) { const k = 1 - t.waist * w; _v.x = axis.x + (_v.x - axis.x) * k; _v.z = pel.z + (_v.z - pel.z) * k; }
      if (!rel) for (const m of morphs) m.setXYZ(i, m.getX(i) + _v.x - x0, m.getY(i) + _v.y - y0, m.getZ(i) + _v.z - z0);   // absolute morphs follow the base
      pos.setXYZ(i, _v.x, _v.y, _v.z); moved++;
    }
    pos.needsUpdate = true; for (const m of morphs) m.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
  });
  return moved;
}
