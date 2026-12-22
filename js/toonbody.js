// Crew proportions for the cel + TV set look (crew design round 3): a slightly larger head, broader shoulders and a narrower waist, the
// classic animated-series build. Done once per body kind on the source geometry (every clone, LOD and face shape is built from it), in the
// bind pose, weighted by each vertex's skin weights so the joints blend smoothly and every mesh of the body (skin, uniform, hair, eyes, teeth,
// lashes) moves together. Bones and clips are untouched: limb lengths and animation stay exactly as before.
//   head:      vertices on the head and its children scale TOON.head about the neck joint (grows up and out from the collar); morph deltas too
//   neck:      the same vertices then move up along the neck by TOON.neck of its length: the chin clears the collar
//   hands:     the hands scale TOON.hand about the wrist
//   shoulders: vertices on the clavicles (and the top of the upper arms, half) move out sideways, TOON.shoulder of their distance from the spine
//   waist:     vertices on spine_01 (and the pelvis, half) pull in toward the spine axis by TOON.waist in x and z
import * as THREE from 'three';
export const TOON = { head: 1.16, neck: 0.3, shoulder: 0.22, waist: 0.2, hand: 1.16, eye: 0.5, muscle: 1, bulk: { upperarm: 1.28, lowerarm: 1.14, neck_01: 1.18, spine_03: 1.1, spine_02: 1.07, thigh: 1.2, calf: 1.16 } };
//   bulk:      the muscular action-hero build (Joshua, Dec 20: "overly muscular", everyone): vertices on these bones push out from the bone's own
//              line (bone -> its child) by the factor, blended by skin weight, before the shoulder / waist moves: thick arms, neck, chest and thighs
//   eyes:      design target (Dec 20), big painted eyes: everything on the head within ~3 eye radii of each eyeball (lids, lashes, brows, the ball)
//              grows about the ball's centre, TOON.eye at the centre, fading to 0 at the edge (in x / y; a third of it in depth). Done in world space.
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

// per bone weights for one skeleton: head (Head and everything under it), shoulder, waist
function boneFactors(bones) {
  const under = (b, name) => { for (let p = b; p; p = p.parent) if (p.name === name) return true; return false; };
  return bones.map(b => ({
    head: under(b, 'Head') ? 1 : 0,
    shoulder: /^clavicle_[lr]$/.test(b.name) ? 1 : /^upperarm_[lr]$/.test(b.name) ? 0.5 : 0,
    hand: under(b, 'hand_l') ? 1 : under(b, 'hand_r') ? 2 : 0,
    waist: b.name === 'spine_01' ? 1 : b.name === 'pelvis' ? 0.5 : 0,
  }));
}
// positions (and morph positions) as plain floats, same values: getX already returns the dequantised value
export function floatPositions(g) {
  const f = (a) => { if (!a || a.array instanceof Float32Array && !a.normalized) return a; const n = a.count, out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { out[i * 3] = a.getX(i); out[i * 3 + 1] = a.getY(i); out[i * 3 + 2] = a.getZ(i); } return new THREE.BufferAttribute(out, 3); };
  g.setAttribute('position', f(g.attributes.position)); if (g.morphAttributes.position) g.morphAttributes.position = g.morphAttributes.position.map(f);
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
    const iN1 = idx('neck_01'), lift = iN1 >= 0 ? neck.clone().sub(boneAt(o, iN1, new THREE.Vector3())).multiplyScalar(t.neck || 0) : new THREE.Vector3();
    floatPositions(o.geometry);   // the GLB positions are quantised to each mesh's own bounds: a grown head pushed brows / lashes / hair past them and they clamped into long streaks
    const g = o.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = pos.count;
    // bulk segments: bone origin -> first child bone origin, in mesh space
    const SEG = bones.map((b, i) => { const key = b.name.replace(/_[lr]$/, ''), k = t.bulk?.[key]; if (!k) return null;
      const side = (b.name.match(/_[lr]$/) || [''])[0], cn = { upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot', neck_01: 'Head', spine_03: 'neck_01', spine_02: 'spine_03' }[key];
      const ch = bones.findIndex(c => c.name === (/_0\d$|Head/.test(cn) ? cn : cn + side)); if (ch < 0) return null;
      const A = boneAt(o, i, new THREE.Vector3()), B = boneAt(o, ch, new THREE.Vector3()); return { A, d: B.clone().sub(A), k }; });
    const _q = new THREE.Vector3(), wrist = ['hand_l', 'hand_r'].map(q => idx(q) >= 0 ? boneAt(o, idx(q), new THREE.Vector3()) : null);
    const morphs = g.morphAttributes.position || [], rel = g.morphTargetsRelative;
    for (let i = 0; i < n; i++) {
      let h = 0, s = 0, w = 0, tot = 0, hw = 0, hs = 0;
      for (let k = 0; k < 4; k++) { const wk = sw.getComponent(i, k); if (!wk) continue; const f = F[si.getComponent(i, k)]; tot += wk; if (!f) continue; h += f.head * wk; s += f.shoulder * wk; w += f.waist * wk; if (f.hand) { hw += wk; hs = f.hand; } }
      if (!tot) continue; h /= tot; s /= tot; w /= tot; if (!h && !s && !w && !t.bulk) continue;
      _v.fromBufferAttribute(pos, i); const x0 = _v.x, y0 = _v.y, z0 = _v.z;
      if (t.bulk) { let dx = 0, dy = 0, dz = 0;
        for (let k = 0; k < 4; k++) { const wk = sw.getComponent(i, k), S = wk && SEG[si.getComponent(i, k)]; if (!S) continue;
          const L2 = S.d.lengthSq() || 1, f = Math.max(0, Math.min(1, _q.copy(_v).sub(S.A).dot(S.d) / L2)); _q.copy(S.A).addScaledVector(S.d, f);   // nearest point on the bone line
          const e = (S.k - 1) * wk / tot; dx += (_v.x - _q.x) * e; dy += (_v.y - _q.y) * e; dz += (_v.z - _q.z) * e; }
        _v.x += dx; _v.y += dy; _v.z += dz; }
      if (hw && wrist[hs - 1]) _v.sub(wrist[hs - 1]).multiplyScalar(1 + ((t.hand || 1) - 1) * hw / tot).add(wrist[hs - 1]);
      if (h) { const k = 1 + (t.head - 1) * h; _v.sub(neck).multiplyScalar(k).add(neck).addScaledVector(lift, h); for (const m of morphs) { if (rel) m.setXYZ(i, m.getX(i) * k, m.getY(i) * k, m.getZ(i) * k); } }
      if (s) _v.x = axis.x + (_v.x - axis.x) * (1 + t.shoulder * s);
      if (w) { const k = 1 - t.waist * w; _v.x = axis.x + (_v.x - axis.x) * k; _v.z = pel.z + (_v.z - pel.z) * k; }
      if (!rel) for (const m of morphs) m.setXYZ(i, m.getX(i) + _v.x - x0, m.getY(i) + _v.y - y0, m.getZ(i) + _v.z - z0);   // absolute morphs follow the base
      pos.setXYZ(i, _v.x, _v.y, _v.z); moved++;
    }
    pos.needsUpdate = true; for (const m of morphs) m.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere();
  });
  if (t.muscle) moved += muscles(root, t.muscle);
  if (t.eye) moved += bigEyes(root, t.eye);
  return moved;
}

// big eyes: see TOON.eye
function bigEyes(root, k) {
  let eyes = null; root.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'eyes') eyes = o; }); if (!eyes) return 0;
  root.updateMatrixWorld(true); const v = new THREE.Vector3(), all = [];
  root.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); all.push(o); } });
  const ep = eyes.geometry.attributes.position, W = []; let mid = 0;
  for (let i = 0; i < ep.count; i++) { eyes.getVertexPosition(i, v).applyMatrix4(eyes.matrixWorld); W.push(v.clone()); mid += v.x; } mid /= ep.count || 1;
  const bx = [new THREE.Box3(), new THREE.Box3()]; for (const w of W) bx[w.x < mid ? 0 : 1].expandByPoint(w);
  const C = bx.map(b => { const r = (b.max.x - b.min.x) / 2; return { c: new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z - r), R: r * 3 }; });
  if (!(C[0].R > 0 && C[1].R > 0)) return 0;
  const done = new Set(); let moved = 0;
  for (const o of all) {
    if (done.has(o.geometry)) continue; done.add(o.geometry);
    const bones = o.skeleton.bones, iH = bones.findIndex(b => b.name === 'Head'); if (iH < 0) continue;
    const under = bones.map(b => { for (let q = b; q; q = q.parent) if (q === bones[iH]) return true; return false; });
    const M = new THREE.Matrix4().multiplyMatrices(o.matrixWorld, o.bindMatrixInverse).multiply(bones[iH].matrixWorld).multiply(o.skeleton.boneInverses[iH]).multiply(o.bindMatrix), Mi = M.clone().invert();
    floatPositions(o.geometry);   // the GLB positions are quantised to each mesh's own bounds: a grown head pushed brows / lashes / hair past them and they clamped into long streaks
    const g = o.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, morphs = g.morphAttributes.position || [], rel = g.morphTargetsRelative;
    let any = false;
    for (let i = 0; i < pos.count; i++) {
      let h = 0; for (let j = 0; j < 4; j++) if (under[si.getComponent(i, j)]) h += sw.getComponent(i, j); if (h < 0.5) continue;
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      for (const { c, R } of C) {
        const dx = v.x - c.x, dy = v.y - c.y, dz = v.z - c.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d >= R) continue;
        const x = d / R, f = (1 - x * x) ** 2, s = 1 + k * f, sz = 1 + k * f * 0.33;
        const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
        v.set(c.x + dx * s, c.y + dy * s, c.z + dz * sz).applyMatrix4(Mi); pos.setXYZ(i, v.x, v.y, v.z);
        for (const m of morphs) { if (rel) m.setXYZ(i, m.getX(i) * s, m.getY(i) * s, m.getZ(i) * s); else m.setXYZ(i, m.getX(i) + v.x - x0, m.getY(i) + v.y - y0, m.getZ(i) + v.z - z0); }
        moved++; any = true; break;
      }
    }
    if (any) { pos.needsUpdate = true; for (const m of morphs) m.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); }
  }
  return moved;
}

// muscle shapes (TOON.muscle): pecs pushed forward on the chest and deltoid caps round the shoulder joints, in world space on the bind pose,
// every skinned mesh alike (skin and uniform move together), sized by the body's own torso length
function muscles(root, k) {
  let body = null; root.traverse(o => { if (o.isSkinnedMesh && o.material?.name === 'body') body = o; }); if (!body) return 0;
  root.updateMatrixWorld(true); const all = []; root.traverse(o => { if (o.isSkinnedMesh) { o.skeleton.update(); all.push(o); } });
  const bw = (n) => { const b = body.skeleton.bones.find(x => x.name === n); return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
  const neck = bw('neck_01'), pel = bw('pelvis'), sp3 = bw('spine_03'), ua = [bw('upperarm_l'), bw('upperarm_r')]; if (!neck || !pel || !sp3 || !ua[0] || !ua[1]) return 0;
  const S = (neck.y - pel.y) / 0.55, cy = (ua[0].y + ua[1].y) / 2 - 0.085 * S, mx = (ua[0].x + ua[1].x) / 2, half = Math.abs(ua[0].x - ua[1].x) / 2;
  const v = new THREE.Vector3(), done = new Set(); let moved = 0;
  for (const o of all) {
    if (done.has(o.geometry)) continue; done.add(o.geometry);
    const bones = o.skeleton.bones, isT = bones.map(b => /^(spine_0[23]|clavicle_[lr])$/.test(b.name)), isS = bones.map(b => /^(upperarm_[lr]|clavicle_[lr])$/.test(b.name));
    const iS = bones.findIndex(b => b.name === 'spine_03'); if (iS < 0) continue;
    const M = new THREE.Matrix4().multiplyMatrices(o.matrixWorld, o.bindMatrixInverse).multiply(bones[iS].matrixWorld).multiply(o.skeleton.boneInverses[iS]).multiply(o.bindMatrix), Mi = M.clone().invert();
    floatPositions(o.geometry);
    const g = o.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, morphs = g.morphAttributes.position || [], rel = g.morphTargetsRelative; let any = false;
    for (let i = 0; i < pos.count; i++) {
      let wt = 0, ws = 0; for (let j = 0; j < 4; j++) { const b = si.getComponent(i, j), w = sw.getComponent(i, j); if (isT[b]) wt += w; if (isS[b]) ws += w; } if (wt < 0.15 && ws < 0.15) continue;
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
      let dz = 0, dx = 0, dy = 0;
      if (v.z > sp3.z) { const ax = Math.abs(v.x - mx), gp = Math.exp(-(((ax - 0.085 * S) / (0.07 * S)) ** 2) - (((v.y - cy) / (0.065 * S)) ** 2)); dz += 0.026 * S * gp * Math.min(1, wt * 1.4) * k; }   // pecs
      for (const a of ua) { const ex = v.x - a.x, ey = v.y - a.y, ez = v.z - a.z, d = Math.hypot(ex, ey, ez) || 1, gd = Math.exp(-(((d - 0.045 * S) / (0.04 * S)) ** 2)) * (Math.sign(ex) === Math.sign(a.x - mx) || ey > 0 ? 1 : 0.3);   // deltoid cap
        const e = 0.02 * S * gd * Math.min(1, ws * 1.4) * k; dx += ex / d * e; dy += ey / d * e * 0.6; dz += ez / d * e; }
      if (!dx && !dy && !dz) continue;
      v.x += dx; v.y += dy; v.z += dz; v.applyMatrix4(Mi); pos.setXYZ(i, v.x, v.y, v.z);
      if (!rel) for (const m of morphs) m.setXYZ(i, m.getX(i) + v.x - x0, m.getY(i) + v.y - y0, m.getZ(i) + v.z - z0);
      moved++; any = true;
    }
    if (any) { pos.needsUpdate = true; for (const m of morphs) m.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); }
  }
  return moved;
}
