// Rigged human characters (MakeHuman-based CC0 meshes from the dramatis3d samples) driven by Quaternius' Universal
// Animation Library (CC0). Both share one rest pose, so every clip plays on every body. See CREDITS.md.
import * as THREE from 'three';
import { procClips } from './proc-anims.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { has, get, pbr } from './assets.js';
import { RANKS, mulberry32 } from './data.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { requestLods } from './meshlod.js';
import { rigEyes, idleFace } from './faceanim.js';   // facial animation (eye bones, blink variety, talk visemes): js/faceanim.js
import { giPatch } from './gi.js';
import { LOOK, lookPatch } from './look.js';
import { addInk, inkMaterial, INK_COLOR } from './ink.js';
import { toonBody, TOON } from './toonbody.js';   // round 3 crew proportions (larger head, broader shoulders, narrower waist): js/toonbody.js   // cel + TV set ink outlines (inverted hull, every graphics level): js/ink.js   // cel + TV set crew finish (rim, warm skin shadows, hair shine): js/look.js   // baked deck GI on the custom crew programs too (same programs: code added, no new cache key)
import { hairShellOf, hairCutOf, attachHairShell, toonHairColour, toonBeardColour } from './toonhair.js';   // solid sculpted toon hair in cel + TV set (design target Dec 20): js/toonhair.js
import { toonHeadOf, attachToonHead } from './toonhead.js';   // drawn toon heads in cel + TV set (design target Dec 20): js/toonhead.js
import { addFaceShapes, faceShapeFor, applyFaceShape } from './faceshape.js';   // per-person face shape morphs (stream C1)
import { skinFaceOf, skinDetailFor, skinDetailPatch, toonFacePatch, TOON_EYE } from './skin-detail.js';   // stream C2: face-space skin detail in the skin program (pores, blush, lips, stubble, freckles, ...)
TOON_EYE.value = TOON.eye;   // the painted lash lines and brows fit the grown eyes
import { EYE_VERT_PARS, EYE_VERT_ROT, EYE_VERT_N, EYE_FRAG_PARS, EYE_ILLUM, EYE_SURFACE, EYE_DIRECT, EYE_END, eyeGlsl, eyeUniforms, eyeLook, eyeRig, EYE_LIDS } from './eyes.js';   // C3 eyes
import { bakeHairWearSteps, key3, hairUniforms, hairPatch, hairStyleFor, pickHairStyle, clothUniforms, clothPatch } from './hairwear.js';   // hair strands / styles / flyaways and uniform seams / folds / wear (stream C5)

export const CREW_KINDS = ['crew_m', 'crew_f', 'crew_f2'];
export const DIVISIONS = [0xa3231c, 0xc79a1e, 0x2456a6];
const SKINS = [0xe8b896, 0xd9a47c, 0xb97e58, 0x8f5d3d, 0x5e3b27, 0xf0cdb4];
const HAIRS = [[0.25, 0.2, 0.18], [0.6, 0.45, 0.35], [1.2, 0.95, 0.7], [1.9, 1.6, 1.0], [1.7, 1.7, 1.75], [1.3, 0.55, 0.35], [0.14, 0.13, 0.14], [0.42, 0.28, 0.2], [0.85, 0.6, 0.4], [1.0, 0.98, 0.95], [1.5, 0.75, 0.3], [0.5, 0.5, 0.55]];
// three.js wants the centre of every skinned mesh once, to sort what it draws, and finds it by posing every vertex on the CPU: 5 to 15 ms per person, in the
// frame they first come into view (and again for every portrait). Posing 64 vertices spread over the mesh gives the same centre to within a few centimetres.
const _sv = new THREE.Vector3();
THREE.SkinnedMesh.prototype.computeBoundingSphere = function () {
  const n = this.geometry.getAttribute('position').count, step = Math.max(1, Math.floor(n / 64)), pts = []; for (let i = 0; i < n; i += step) pts.push(this.getVertexPosition(i, _sv.clone()));
  this.boundingSphere = (this.boundingSphere || new THREE.Sphere()).setFromPoints(pts); if (step > 1) this.boundingSphere.radius *= 1.15;   // a little slack for the vertices not looked at
};
const UAL_HIP = 0.917;
const pickOf = (a, r = Math.random) => a[Math.floor(r() * a.length)];
export const humansReady = () => has('human_anims') && has('crew_m');

const meta = {};   // per model: native height, hip height, scaled clips
const making = {};   // per model: its bakes under way (bakeKindsSliced), finished on the spot when somebody needs the body before that
function info(kind) {
  if (meta[kind]) return meta[kind];
  const run = making[kind], all = () => { try { for (const it = run || infoSteps(kind); !it.next().done;); } finally { delete making[kind]; } return meta[kind]; };
  return run ? ownRandom(all) : all();
}
function meshesOf(root) { const out = []; root.traverse(o => out.push(o)); return out; }
function* infoSteps(kind) {   // the bakes of one body kind; each `yield` is a place where the title screen may draw a frame
  const src = get(kind); if (kind !== 'suit') toonBody(src.scene);   // first, on the bind pose: the box, colours, zones, face shapes, hair and LODs below all see the new build
  yield; const box = new THREE.Box3().setFromObject(src.scene);
  const pelvis = src.scene.getObjectByName('pelvis'); const k = pelvis.position.length() / UAL_HIP;
  const clips = {};
  for (const c of get('human_anims').animations) {
    const cc = c.clone();
    cc.tracks = cc.tracks.filter(t => src.scene.getObjectByName(t.name.split('.')[0]));
    for (const t of cc.tracks) if (t.name === 'pelvis.position') { t.values = t.values.slice(); for (let i = 0; i < t.values.length; i++) t.values[i] *= k; }
    clips[c.name.replace(/_Loop$/, '').toLowerCase()] = cc;
  }
  yield; Object.assign(clips, procClips(clips, k));   // vault / climb (js/proc-anims.js)
  yield;
  // paint a dark undershirt onto the torso skin (vertex colours from skin weights) so cropped tops read as uniforms
  if (kind !== 'suit') src.scene.traverse(o => {
    if (!o.isSkinnedMesh || o.material.name !== 'body') return;
    const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = si.count, col = new Float32Array(n * 3), shade = g.attributes.color;   // shade: the GLB's COLOR_0 hairline shade (tools/build-models.mjs), if any
    const torso = o.skeleton.bones.map(b => /^(pelvis|spine_0\d|clavicle_[lr])$/.test(b.name));
    for (let i = 0; i < n; i++) {
      let w = 0, tot = 0; for (let k = 0; k < 4; k++) { const wk = sw.getComponent(i, k); tot += wk; if (torso[si.getComponent(i, k)]) w += wk; }
      const v = 1 - 0.97 * Math.min(1, Math.max(0, (w / (tot || 1) - 0.3) / 0.25)); col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
      if (shade) { col[i * 3] *= shade.getX(i); col[i * 3 + 1] *= shade.getY(i); col[i * 3 + 2] *= shade.getZ(i); }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.material.vertexColors = true;
  });
  // uniform style zones on the garment geometry (shared by every body of this kind): x = legs, y = forearms / hands, z = the coloured yoke (design target, Dec 20):
  // the division colour over the shoulders and upper chest down to a level line under the arms, and over a cap on each upper arm; the collar band and the rest
  // of the jumpsuit and a trapezoid insert at the front of the collar are dark. z is a signed distance to the yoke's edge in metres, mapped 0..1 around 0.5 (it interpolates linearly, so the shader can cut a crisp line).
  if (kind !== 'suit') for (const o of meshesOf(src.scene)) {
    if (o.isSkinnedMesh && (o.material.name || '').includes('shoes')) {   // boots: height over the sole and below the top edge (metres), for the drawn sole and cuff (SUIT_GLSL)
      src.scene.updateMatrixWorld(true); o.skeleton.update(); const n = o.geometry.attributes.position.count, Y = new Float32Array(n * 4), v = new THREE.Vector3(); let lo = 1e9, hi = -1e9;
      for (let i = 0; i < n; i++) { Y[i * 4 + 1] = o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).y; Y[i * 4] = v.z; lo = Math.min(lo, v.y); hi = Math.max(hi, v.y); }
      for (let i = 0; i < n; i++) { const y = Y[i * 4 + 1]; Y[i * 4 + 1] = y - lo; Y[i * 4 + 2] = hi - y; } o.geometry.setAttribute('yoke', new THREE.BufferAttribute(Y, 4)); continue; }
    if (!o.isSkinnedMesh || !(o.material.name || '').startsWith('garment')) continue; yield;
    const g = o.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, pos = g.attributes.position, n = si.count, z = new Float32Array(n * 3), bn = o.skeleton.bones.map(b => b.name);
    const isLeg = bn.map(s => /^(thigh|calf|foot|ball)_[lr]$/.test(s)), isCuff = bn.map(s => /^(lowerarm|hand|index|thumb|middle|ring|pinky)/.test(s)), isArm = bn.map(s => /^(upperarm|lowerarm|hand|index|thumb|middle|ring|pinky)/.test(s));
    src.scene.updateMatrixWorld(true); o.skeleton.update();   // world space of the bind pose: the GLB positions are quantised per axis, so distances are only true after skinning
    const at = (nm) => { const b = o.skeleton.bones[bn.indexOf(nm)]; return b ? b.getWorldPosition(new THREE.Vector3()) : null; };
    const nk = at('neck_01'), ua = at('upperarm_l'), ub = at('upperarm_r'), sp = at('spine_01') || at('pelvis'), v = new THREE.Vector3();
    const u = nk && sp ? (nk.y - sp.y) / 0.42 : 1, yLine = ua ? ua.y - 0.115 * u : 0, collar = nk ? nk.y - 0.012 * u : 1e9, capX = ua && ub ? (Math.abs(ua.x - ub.x) / 2) + 0.075 * u : 1e9, mx = ua && ub ? (ua.x + ub.x) / 2 : 0;
    for (let i = 0; i < n; i++) {
      let l = 0, c = 0, a = 0, tot = 0; for (let k = 0; k < 4; k++) { const wk = sw.getComponent(i, k), b = si.getComponent(i, k); tot += wk; if (isLeg[b]) l += wk; if (isCuff[b]) c += wk; if (isArm[b]) a += wk; } tot = tot || 1; a /= tot;
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      const dT = v.y - yLine, dA = capX - Math.abs(v.x - mx); let d = dT * (1 - a) + Math.min(dT + 0.2 * u, dA) * a;
      if (nk && v.z > nk.z) { const yb = collar - 0.06 * u; d = Math.min(d, Math.max(Math.abs(v.x - mx) - (0.02 * u + Math.max(0, v.y - yb) * 0.35), yb - v.y)); }   // dark trapezoid collar insert at the front of the neck
      z[i * 3] = l / tot; z[i * 3 + 1] = c / tot; z[i * 3 + 2] = ua ? Math.max(0, Math.min(1, 0.5 + d / (0.4 * u))) : 0;   // linear over +-20 cm: the edge is cut per pixel, not per vertex
    }
    g.setAttribute('zone', new THREE.BufferAttribute(z, 3));
    yield; if (ua) ownRandom(() => celCloth(o, { capX, u, idle: clips.idle }));
  }
  yield; if (kind !== 'suit') addFaceShapes(kind, src.scene);   // face shape targets (js/faceshape.js): before the LODs, so every LOD carries the same morph count
  const height = box.max.y - box.min.y;
  yield; if (kind !== 'suit') { crownOf(kind); yield* bakeHairWearSteps(kind, src.scene, height); }   // js/hairwear.js: hair parts + scalp offsets, garment seams / folds (before the LODs: they copy every attribute)
  yield; if (kind !== 'suit') { toonHeadOf(kind, src.scene); yield; hairShellOf(kind, src.scene); }   // js/toonhair.js: the solid toon hair shell's geometry (bind pose, before any clone)
  yield; rigEyes(src.scene, THREE);   // two eye bones in the eye mesh's own skeleton (js/faceanim.js), before any clone
  yield* queueLods(kind, src.scene, height);
  delete making[kind]; meta[kind] = { height, clips };
}
// ---- crowd LODs (js/meshlod.js, swapped per frame by js/perfcull.js): two decimated copies of the body, teeth, hair and garments of each
// body kind, built in a worker once the colour / zone attributes above exist (every clone shares the source geometry, so they all get them).
// maxError is in metres (the mean distance the simplified surface may drift; a skin-weight difference counts as |dw| x LOD_LEVER m, a
// face-morph difference as itself, see meshlod.js penaltyAttrs); LOD1 is used from ~5 m, LOD2 from ~10 m (meshlod.js LOD_NEAR / LOD_FAR),
// where 3 mm / 8 mm are about half a pixel at 1080p / 75 deg.  Small meshes (eyes, brows, lashes, tongue) are left alone.
export const LOD_LEVELS = [{ ratio: 0.5, maxError: 0.003 }, { ratio: 0.22, maxError: 0.008 }];
const LOD_MIN_TRIS = 1000, LOD_LEVER = 0.03, KIND_H = { crew_m: 1.79, crew_f: 1.66, crew_f2: 1.66, crew_heavy: 1.96, suit: 1.9 };
function* queueLods(kind, root, nativeH) {
  if (typeof Worker === 'undefined') return; const k = nativeH / (KIND_H[kind] || 1.75), jobs = [];   // metres -> model units
  root.traverse(o => { if (!o.isSkinnedMesh) return; const g = o.geometry, tris = g.index ? g.index.count / 3 : g.attributes.position.count / 3; if (tris < LOD_MIN_TRIS) return;
    jobs.push({ geo: g, name: kind + ':' + (o.material.name || o.name), levels: LOD_LEVELS.map(L => ({ ratio: L.ratio, maxError: L.maxError * k })), penalty: { lever: LOD_LEVER * k } }); });
  for (const j of jobs) { yield; requestLods(THREE, [j]); }
}


// ---- bind-pose surface probe: ray casts against the skinned body + clothes so badges, belts and outfits sit on the cloth of any body ----
// returns cast(ox, oy, oz, dx, dy, dz) → hits [{ t, p: Vector3, n: Vector3 (facing the ray origin), front: bool }] sorted by distance (world space of `inner`'s parent)
export function bindSurface(inner, pick = (n) => n === 'body' || (n.startsWith('garment') && !n.includes('shoes'))) {
  inner.updateMatrixWorld(true); const sets = [], v = new THREE.Vector3();
  inner.traverse(o => {
    if (!o.isMesh || !pick(o.name || o.material.name || '', o)) return; if (o.isSkinnedMesh) o.skeleton.update();
    const pos = o.geometry.attributes.position, P = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { (o.isSkinnedMesh ? o.getVertexPosition(i, v) : v.fromBufferAttribute(pos, i)).applyMatrix4(o.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
    sets.push({ P, idx: o.geometry.index ? o.geometry.index.array : null, n: o.geometry.index ? o.geometry.index.count : pos.count });
  });
  return (ox, oy, oz, dx, dy, dz) => {
    const hits = [];
    for (const { P, idx, n } of sets) for (let i = 0; i < n; i += 3) {
      const a = (idx ? idx[i] : i) * 3, b = (idx ? idx[i + 1] : i + 1) * 3, c = (idx ? idx[i + 2] : i + 2) * 3;
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (det > -1e-12 && det < 1e-12) continue;
      const f = 1 / det, sx = ox - P[a], sy = oy - P[a + 1], sz = oz - P[a + 2], u = f * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = f * (dx * qx + dy * qy + dz * qz); if (w < 0 || u + w > 1) continue;
      const t = f * (e2x * qx + e2y * qy + e2z * qz); if (t <= 0) continue;
      const nrm = new THREE.Vector3(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x).normalize(), front = nrm.x * dx + nrm.y * dy + nrm.z * dz < 0; if (!front) nrm.negate();
      hits.push({ t, p: new THREE.Vector3(ox + dx * t, oy + dy * t, oz + dz * t), n: nrm, front });
    }
    return hits.sort((a, b) => a.t - b.t);
  };
}
// matrix that puts local +Z along the surface normal n at p, local +X along hint × n
export function basisAt(p, n, hint = new THREE.Vector3(0, 1, 0), lift = 0) {
  const z = n.clone().normalize(), x = new THREE.Vector3().crossVectors(hint, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(p.x + z.x * lift, p.y + z.y * lift, p.z + z.z * lift);
}
// add `obj` (placed in the bind pose, in the space of inner's parent) and hand it to a bone so it follows the animation
export function pinToBone(inner, boneName, obj) {
  const bone = inner.getObjectByName(boneName); if (!bone) return null;
  (inner.parent || inner).add(obj); obj.updateMatrixWorld(true); bone.attach(obj); return obj;
}

// ---- uniform kit: fleet emblem (a four-point compass star in a ring — right breast), name plate (left breast), department shoulder
// boards and a utility belt with buckle, pouch and canister. Geometry is fitted once per body type, in that body's native units. ----
const kitGeo = {}, kitMat = { board: {}, plate: {} }, KIT_SHOW = false;   // KIT_SHOW: name plate, shoulder boards and belt drawn (the target uniform has none; still built, hidden, so seeded runs draw the same random numbers)
// kit / pip / name-plate materials are cached and used by every body that wears them: flagged so a caller that throws one body away (js/portraits.js) does not dispose them
const shared = (m) => { m.userData.shared = true; return m; };
const paint = (g, r, gg, b) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = gg; c[i * 3 + 2] = b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
const flat = (g) => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) o.deleteAttribute(k); return o; };
function fitKit(kind, inner, height) {
  if (kitGeo[kind]) return kitGeo[kind];
  const cast = bindSurface(inner), sc = inner.scale.x, u = height / 1.75, W = (n) => inner.getObjectByName(n).getWorldPosition(new THREE.Vector3());
  const np = W('neck_01'), shR = W('upperarm_r'), shL = W('upperarm_l'), pel = W('pelvis'), half = Math.abs(shL.x - np.x), sgnL = Math.sign(shL.x - np.x) || 1;
  const first = (ox, oy, oz, dx, dy, dz) => cast(ox, oy, oz, dx, dy, dz).find(h => h.front);
  const out = {}, unscale = new THREE.Matrix4().makeScale(1 / sc, 1 / sc, 1 / sc), fin = (list) => { const g = mergeGeometries(list.map(flat)); g.applyMatrix4(unscale); return g; };
  const yc = np.y - 0.165 * u;
  // comm badge (design target, Dec 20): a gold oval on the wearer's left breast, on the line where the coloured yoke ends
  { const yb = shL.y - 0.115 * u, h = first(np.x + sgnL * half * 0.55, yb, np.z + 1, 0, 0, -1);
    if (h) { const m = basisAt(h.p, h.n.lerp(new THREE.Vector3(0, 0, 1), 0.5), undefined, 0.004 * u), k = new THREE.Matrix4().makeScale(0.019 * u, 0.024 * u, 0.008 * u);
      out.gold = fin([new THREE.SphereGeometry(1, 16, 10).applyMatrix4(k).applyMatrix4(m)]); } }
  // name plate
  { const h = first(np.x + sgnL * half * 0.5, yc, np.z + 1, 0, 0, -1);
    if (h) { const g = new THREE.BoxGeometry(0.07 * u, 0.019 * u, 0.003 * u); g.applyMatrix4(basisAt(h.p, h.n.lerp(new THREE.Vector3(0, 0, 1), 0.6), undefined, 0.003 * u)); out.plate = fin([g]); } }
  // shoulder boards
  { const list = []; for (const [sh, sg] of [[shL, sgnL], [shR, -sgnL]]) { const h = first(np.x + sg * half * 0.62, np.y + 0.5, sh.z - 0.005 * u, 0, -1, 0); if (!h) continue;
      const m = basisAt(h.p, h.n, new THREE.Vector3(0, 0, -1), 0.0025 * u);
      const b = paint(new THREE.BoxGeometry(0.036 * u, 0.074 * u, 0.004 * u), 1, 1, 1), st = paint(new THREE.BoxGeometry(0.037 * u, 0.008 * u, 0.0055 * u), 2.2, 1.7, 0.5); st.translate(0, -0.024 * u, 0);
      list.push(b.applyMatrix4(m), st.applyMatrix4(m)); }
    if (list.length) out.boards = fin(list); }
  // belt: probe the waist all the way round and wrap a band on the outermost layer of cloth
  { const N = 28, yb = pel.y + 0.075 * u, rad = [];
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), hs = cast(pel.x + dx * 0.7, yb, pel.z + dz * 0.7, -dx, 0, -dz).filter(h => h.front && h.t < 0.69).map(h => 0.7 - h.t).sort((a, b) => a - b);
      let r = hs[0] ?? null; for (let k = 1; k < hs.length; k++) { if (hs[k] - r < 0.045 * u) r = hs[k]; else break; } rad.push(r); }
    const ok = rad.filter(r => r !== null); if (ok.length > N * 0.6) {
      const avg = ok.reduce((a, b) => a + b, 0) / ok.length, R = rad.map(r => r ?? avg), Rs = R.map((r, i) => Math.max(r, (R[(i + N - 1) % N] + r * 2 + R[(i + 1) % N]) / 4) + 0.007 * u);
      const pos = [], nor = [], uv = [], hh = 0.021 * u;
      for (let i = 0; i < N; i++) { const j = (i + 1) % N, a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2, q = (a, r, y) => [pel.x + Math.sin(a) * r, y, pel.z + Math.cos(a) * r];
        const A = q(a0, Rs[i], yb - hh), B = q(a1, Rs[j], yb - hh), C = q(a1, Rs[j], yb + hh), D = q(a0, Rs[i], yb + hh);
        for (const [P, a] of [[A, a0], [B, a1], [C, a1], [A, a0], [C, a1], [D, a0]]) { pos.push(...P); nor.push(Math.sin(a), 0, Math.cos(a)); uv.push(0, 0); } }
      const band = new THREE.BufferGeometry(); band.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); band.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); band.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); paint(band, 0.05, 0.05, 0.06);
      const at = (a, lift) => { const i = Math.round(a / (Math.PI * 2) * N + N) % N, r = Rs[i] + lift; return new THREE.Matrix4().makeRotationY(a).setPosition(pel.x + Math.sin(a) * r, yb, pel.z + Math.cos(a) * r); };
      const buckle = paint(new THREE.BoxGeometry(0.05 * u, 0.036 * u, 0.008 * u), 1.5, 1.15, 0.4).applyMatrix4(at(0, 0.003));
      const pouch = paint(new THREE.BoxGeometry(0.075 * u, 0.09 * u, 0.034 * u), 0.07, 0.07, 0.08); pouch.translate(0, -0.03 * u, 0); pouch.applyMatrix4(at(sgnL * 1.75, 0.017 * u));
      const flap = paint(new THREE.BoxGeometry(0.079 * u, 0.03 * u, 0.039 * u), 0.11, 0.11, 0.125); flap.translate(0, 0.006 * u, 0); flap.applyMatrix4(at(sgnL * 1.75, 0.017 * u));
      const can = paint(new THREE.CylinderGeometry(0.02 * u, 0.02 * u, 0.1 * u, 8), 0.45, 0.48, 0.5); can.translate(0, -0.04 * u, 0); can.applyMatrix4(at(-sgnL * 2.1, 0.02 * u));
      const cap = paint(new THREE.CylinderGeometry(0.022 * u, 0.022 * u, 0.018 * u, 8), 0.2, 1.3, 1.7); cap.translate(0, 0.016 * u, 0); cap.applyMatrix4(at(-sgnL * 2.1, 0.02 * u));
      out.belt = fin([band, buckle, pouch, flap, can, cap]);
    } }
  return kitGeo[kind] = out;
}
function plateMat(name) {
  const key = (name || '').toUpperCase(); if (kitMat.plate[key]) return kitMat.plate[key];
  const c = document.createElement('canvas'); c.width = 128; c.height = 32; const g = c.getContext('2d');
  g.fillStyle = '#d8d2c0'; g.fillRect(0, 0, 128, 32); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},${i % 2 ? 255 : 0},0.06)`; g.fillRect(0, Math.random() * 32, 128, 1); }
  g.strokeStyle = '#3a3428'; g.lineWidth = 2; g.strokeRect(1.5, 1.5, 125, 29);
  if (key) { g.fillStyle = '#17150f'; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 20; g.font = `bold ${px}px Arial`; while (g.measureText(key).width > 114 && px > 9) g.font = `bold ${--px}px Arial`; g.fillText(key, 64, 17); }
  else { g.fillStyle = '#17150f'; g.fillRect(14, 10, 100, 4); g.fillRect(14, 19, 64, 3); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return kitMat.plate[key] = shared(new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.3, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 }));
}
function addKit(kind, inner, height, uniform, name) {
  const geo = fitKit(kind, inner, height); if (!pipMats) pipSetup();
  kitMat.belt = kitMat.belt || shared(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }));
  const ck = uniform.getHex(), board = kitMat.board[ck] || (kitMat.board[ck] = shared(new THREE.MeshStandardMaterial({ vertexColors: true, color: uniform.clone().lerp(new THREE.Color(0x101014), 0.55), roughness: 0.7, metalness: 0.2 })));
  const put = (g, mat, bone, show = true) => { if (!g) return; const m = new THREE.Mesh(g, mat); m.castShadow = false; m.frustumCulled = false; m.visible = show; inner.add(m); inner.updateMatrixWorld(true); inner.getObjectByName(bone)?.attach(m); };
  put(geo.gold, pipMats.gold, 'spine_03'); put(geo.plate, plateMat(name), 'spine_03', KIT_SHOW); put(geo.boards, board, 'spine_03', KIT_SHOW); put(geo.belt, kitMat.belt, 'pelvis', KIT_SHOW);
}

// ---- rank pips: solid = gold disc, hollow = dark disc with a gold rim; pinned to the collar (wearer's right) ----
let pipGeo = null, pipMats = null;
function pipSetup() {
  pipGeo = { disc: new THREE.CylinderGeometry(0.0062, 0.0062, 0.003, 14), rim: new THREE.TorusGeometry(0.0062, 0.0017, 6, 16) };
  pipMats = { gold: shared(new THREE.MeshStandardMaterial({ color: 0xe2b23a, metalness: 1, roughness: 0.22, emissive: 0x8a6510, emissiveIntensity: 0.9 })), dark: shared(new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.6, roughness: 0.4 })) };
}
function addPips(inner, rank) {
  const [, solid, hollow] = RANKS[rank] || RANKS[0]; const n = solid + hollow; if (!n) return;
  if (!pipGeo) pipSetup();
  inner.updateMatrixWorld(true);
  const chest = inner.getObjectByName('spine_03'), neck = inner.getObjectByName('neck_01'), clavR = inner.getObjectByName('upperarm_r'); if (!chest || !neck) return;
  const np = neck.getWorldPosition(new THREE.Vector3()), sh = clavR.getWorldPosition(new THREE.Vector3());
  const s = inner.scale.x, half = Math.abs(sh.x - np.x);                                  // neck → shoulder distance, for placement on any body
  const row = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const pip = new THREE.Group(); const isSolid = i < solid;
    const d = new THREE.Mesh(pipGeo.disc, isSolid ? pipMats.gold : pipMats.dark); d.rotation.x = Math.PI / 2; pip.add(d);
    if (!isSolid) pip.add(new THREE.Mesh(pipGeo.rim, pipMats.gold));
    pip.position.x = -i * 0.016; row.add(pip);
  }
  // world-space placement in the bind pose, then re-parented to the chest bone so it follows the animation
  row.position.set(np.x - half * 0.3, np.y - 0.012 * s, np.z + 0.088 * s); row.rotation.set(-0.5, -0.35, 0.12); row.scale.setScalar(s * 1.25);
  inner.parent ? inner.parent.attach(row) : inner.add(row); chest.attach(row);
  row.traverse(o => { if (o.isMesh) o.castShadow = false; });
}

// ---- hologram material (fresnel rim + scanlines + tearing); works on skinned meshes ----
const holoTime = { value: 0 };
export function holoMaterial(color = 0x6ad8ff, opacity = 0.75) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: holoTime, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uGlitch: { value: 0 } },
    vertexShader: `
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      uniform float uTime; uniform float uGlitch;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        #include <morphinstance_vertex>
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0); vY = wp.y;
        float band = step(0.93, fract(wp.y * 1.7 - uTime * 0.9)) + uGlitch * step(0.6, fract(wp.y * 5.0 + uTime * 13.0));
        wp.x += band * 0.06 * sin(uTime * 60.0 + wp.y * 40.0);
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        vN = normalize(transformedNormal); vV = normalize(-mvPosition.xyz);
      }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uColor; uniform float uOpacity;
      varying vec3 vN; varying vec3 vV; varying float vY;
      void main() {
        float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float scan = 0.35 + 0.65 * step(0.45, fract(vY * 55.0 - uTime * 1.5));
        float flick = 0.9 + 0.1 * sin(uTime * 47.0);
        gl_FragColor = vec4(uColor * (0.07 + fres * 1.35) * scan * flick, uOpacity);
      }`,
  });
}

function bloodyMap(tex, amount) {
  const img = tex.image; const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  for (let i = 0; i < amount; i++) {
    const x = Math.random() * c.width, y = Math.random() * c.height, r = 5 + Math.random() * Math.random() * 40;
    const gr = g.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, 'rgba(48,2,2,0.97)'); gr.addColorStop(0.75, 'rgba(58,0,0,0.9)'); gr.addColorStop(1, 'rgba(40,0,0,0)');
    for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(50,0,0,0.9)'; g.beginPath(); g.arc(x + (Math.random() - 0.5) * r * 4, y + (Math.random() - 0.5) * r * 4, 1 + Math.random() * 3, 0, 7); g.fill(); }
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * (0.5 + Math.random()), Math.random() * 3, 0, 7); g.fill();
    if (Math.random() < 0.5) { g.fillStyle = 'rgba(50,0,0,0.8)'; g.fillRect(x - 2, y, 3 + Math.random() * 4, r * (1 + Math.random() * 2)); }
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; return t;
}

// ---- skin detail without UVs: bind-pose object-space noise on the `body` material (pores, mottle, flush, veins, bruising/wounds, derivative bump) ----
const SKIN_GLSL = `
float sh_h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sh_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sh_h(i), sh_h(i + vec3(1,0,0)), f.x), mix(sh_h(i + vec3(0,1,0)), sh_h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sh_h(i + vec3(0,0,1)), sh_h(i + vec3(1,0,1)), f.x), mix(sh_h(i + vec3(0,1,1)), sh_h(i + vec3(1,1,1)), f.x), f.y), f.z); }
float sh_f(vec3 p){ return 0.5 * sh_n(p) + 0.25 * sh_n(p * 2.03 + 7.1) + 0.125 * sh_n(p * 4.1 + 3.7) + 0.0625 * sh_n(p * 8.3 + 1.3); }
`;
// ---- per-material light response: wrap RE_Direct (three's per-light BRDF hook in lights_physical_pars_fragment) with an extra term. Same program count as before:
// each of these replaces the program its material already had (one customProgramCacheKey per kind of material), nothing is added per person.
const directHook = (fs, name, body, pre = '') => fs.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
void RE_Direct_${name}( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
  ${pre}
  RE_Direct_Physical( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  ${body}
}
#undef RE_Direct
#define RE_Direct RE_Direct_${name}`);
// skin: wrap lighting tinted toward red past the terminator (light that entered the skin comes out a few mm further on, and red travels furthest), i.e. a cheap
// subsurface look without a blur pass. Per channel wrap w: lambert' = (n.l + w) / (1 + w); only the part above plain lambert is added (the lit side is unchanged).
const SKIN_SSS = `
  float ndl = dot( geometryNormal, directLight.direction );
  vec3 wrapW = vec3( 0.62, 0.3, 0.2 ), wrapL = clamp( ( vec3( ndl ) + wrapW ) / ( 1.0 + wrapW ), 0.0, 1.0 );
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseContribution ) * max( wrapL - max( ndl, 0.0 ), 0.0 ) * ( 0.85 - 0.6 * smoothstep( 0.0, 0.5, ndl ) );`;
// (the wrap gain falls from 0.85 at the terminator to 0.25 on the lit side: the full gain there added up to +16% red on a half-lit cheek and flattened the
// lower face in the talk close-up; the red bleed past the terminator, where it reads as skin, is unchanged)
// skin ambient: the deck's indirect light (hemisphere + baked GI bounce + IBL) reaches a face almost evenly from every side, and in the talk close-up it was most
// of the face's light (all nine lights off still left the face at ~65% of its brightness: the GI bounce alone), so the face had no form. A face is lit from
// above far more than from below (brow, nose and chin shade what is under them): the indirect term is weighted by the world-space normal, full on surfaces
// facing up, SKIN_AMB on surfaces facing down (uAmb.x), uAmb.y an overall scale (1). Same program: a uniform, no new defines.
const SKIN_AMB = 0.3;
const SKIN_AMBIENT = `#include <lights_fragment_end>
  { vec3 nW = inverseTransformDirection( normal, viewMatrix ); reflectedLight.indirectDiffuse *= mix( uAmb.x, 1.0, smoothstep( -0.6, 0.85, nW.y ) ) * uAmb.y; }`;
// eyes: a wet cornea over the eyeball. The eye mesh is nearly flat (its normals all face forward), so the cornea is shaded with a sphere normal around each
// eyeball's centre (vEyeN, see eyeShader): a second, very sharp specular lobe per light (the material's own roughness spreads it too wide to read as a glint).
// C3: the lobe's width follows the eye's size on screen (gEyePx: how fast the sphere normal turns per pixel, set in js/eyes.js EYE_SURFACE): a pin-point
// reflection of the lamp in a close-up, the old ~2 px glint (alpha 0.07) at talk distance and beyond; peak brightness is the same at every width.
const EYE_CORNEA = `
  vec3 eN = normalize( vEyeN ), hD = normalize( directLight.direction + geometryViewDir );
  float nh = clamp( dot( eN, hD ), 0.0, 1.0 ), nl = clamp( dot( eN, directLight.direction ), 0.0, 1.0 ), ga = clamp( gEyePx * 0.7, 0.014, 0.07 );
  reflectedLight.directSpecular += directLight.color * nl * 1.6 * exp( - 2.0 * ( 1.0 - nh ) / ( ga * ga ) ) * uGlint;`;
// (r3: a Gaussian lobe, same width and ~the same peak as the old D_GGX * a^2 * 6: GGX's long tail spread ~0.1 of the light over the whole iris, and with
// the boosted talk key that alone washed every iris out to a pale grey; this one is gone three widths out)
// hair: Kajiya-Kay strand highlights (two shifted lobes, the second tinted by the hair colour). The cards' own normals jump from card to card, so the highlight
// uses a smooth "shell" normal (vHairN: out from the centre of the hair volume) and a strand direction that runs from the crown down and out (vHairT), both
// skinned in hairShader: one continuous band over the head instead of a highlight per card.
// The material's own GGX lobe is kept at 35% of its strength (a little broad sheen): at roughness 0.7 it is a broad untinted haze over the whole crown (with the deck's overhead
// lamp and panel lights it washed the top of the head out to a grey helmet), so the strand lobes below carry the highlight as one band.
const HAIR_PRE = 'vec3 hairSpec0 = reflectedLight.directSpecular;';
const HAIR_KK = `
  reflectedLight.directSpecular = hairSpec0 + ( reflectedLight.directSpecular - hairSpec0 ) * 0.35;
  vec3 N = normalize( vHairN ), T = vHairT - N * dot( vHairT, N ); T = T / max( length( T ), 1e-4 );
  vec3 hD = normalize( directLight.direction + geometryViewDir );
  vec3 T1 = normalize( T - N * 0.12 ), T2 = normalize( T + N * 0.2 );
  float th1 = dot( T1, hD ), th2 = dot( T2, hD ), s1 = sqrt( max( 1.0 - th1 * th1, 0.0 ) ), s2 = sqrt( max( 1.0 - th2 * th2, 0.0 ) );
  float nl = dot( N, directLight.direction ), vis = smoothstep( -0.15, 0.35, nl ) * ( 0.5 + 0.5 * clamp( dot( geometryNormal, directLight.direction ) * 0.5 + 0.5, 0.0, 1.0 ) );
  vec3 hc = min( material.diffuseContribution * 1.8, vec3( 1.0 ) );
  reflectedLight.directSpecular += directLight.color * vis * ( pow( s1, 48.0 ) * 0.06 * mix( vec3( 1.0 ), hc, 0.6 ) + pow( s2, 12.0 ) * 0.06 * hc );`;
// cloth fuzz: fibres standing off the weave catch light at grazing angles (rim brightening, as velvet / brushed twill), from each light and from the ambient term
const CLOTH_FUZZ = `
  float fuzzV = pow( 1.0 - clamp( dot( geometryNormal, geometryViewDir ), 0.0, 1.0 ), 4.0 );
  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseContribution ) * fuzzV * clamp( dot( geometryNormal, directLight.direction ) * 0.5 + 0.5, 0.0, 1.0 ) * 0.9;`;
const FUZZ_AMBIENT = `#include <lights_fragment_end>
  reflectedLight.indirectDiffuse *= 1.0 + 0.6 * pow( 1.0 - clamp( dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 4.0 );`;
// eyes = eyesOf(): the two eyeball centres in the eye mesh's own space (x < mid = one eye, x >= mid = the other) and the eyes' forward direction there.
// glint 0: the same program with the cornea terms off. The tongue and the shoes use it that way: they used to share one program with the eyes (the same
// plain textured skinned material), and keeping all three on one program keeps the program count where it was.
// ---- C3 eyes: iris depth / pupil / limbal ring / veins / lid contact / tear line / saccades: GLSL + rig in js/eyes.js (all behind uGlint, same program) ----
// look: eyeLook() (per-person iris colour etc.; omitted = the old brown); returns the uniforms (eyeRig drives uEyeRA / uEyeRB / uEyeLid)
export function eyeShader(m, eyes, glint = 1, look = null) {
  const u = Object.assign(eyeUniforms(eyes, look), { uGlint: { value: glint }, uEyeShA: { value: new THREE.Vector3() }, uEyeShB: { value: new THREE.Vector3() } });   // uEyeSh*: per-person eyeball shift (C1, js/faceshape.js), mesh space
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + EYE_VERT_PARS + '\nuniform vec3 uEyeShA, uEyeShB;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + EYE_VERT_ROT)
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n' + EYE_VERT_N)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  transformed = eyeP + ( position.x < uEyeMid ? uEyeShA : uEyeShB );'   /* C1 face-shape eyeball shift */);
    sh.fragmentShader = directHook(sh.fragmentShader.replace('#include <common>', '#include <common>\n' + EYE_FRAG_PARS).replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + EYE_ILLUM), 'Eye', EYE_CORNEA + EYE_DIRECT)
      .replace('#include <map_fragment>', `#if defined( USE_MAP )
        if ( uGlint > 0.5 ) {${eyeGlsl(EYE_SURFACE)}} else {
        #include <map_fragment>
        }
        #endif`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if ( uGlint > 0.5 ) normal = normalize( vEyeN );   // the ball is lit as a sphere (the mesh normals all face forward)')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${EYE_END}
      { // catch light: a soft light near the viewer reflected in the cornea, pinned to the upper left of the pupil (on these meshes the painted pupil sits below the
        // cap's apex, hence the downward offset; found by drawing the regions) so the lids never hide it; scaled by how lit the eye is so it never glows in the dark
        vec3 tg = normalize( normalize( vEyeF ) * 2.5 + normalize( vViewPosition ) + vec3( -0.22, -0.6, 0.0 ) ); float cw = clamp( gEyePx * 0.05, 0.0008, 0.0035 );   // C3: smaller in a close-up (r3: max 0.0075 -> 0.0035: it was a white disc a third of the iris wide)
        float lum = dot( reflectedLight.indirectDiffuse + reflectedLight.directDiffuse, vec3( 0.3, 0.59, 0.11 ) ) / max( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ), 0.05 );
        reflectedLight.directSpecular += smoothstep( 1.0 - cw * 1.47, 1.0 - cw * 0.47, dot( normalize( vEyeN ), tg ) ) * clamp( lum * 4.0, 0.1, 2.0 ) * uGlint * gEyeAO; }`);   // ~2 px across at 960x540 in the talk close-up (it was a sub-pixel speck)
    giPatch(sh);
  };
  m.customProgramCacheKey = () => 'eye2'; m.needsUpdate = true; m.userData.eyeU = u; return u;
}
// crown: the top centre of the hair mesh in its own (bind) space; strands are taken to run from there down and out over the scalp
export function hairShader(m, { crown, centre }, hu = null) {   // hu: js/hairwear.js hairUniforms (strands, clumps, styles, parts)
  const u = { uCrown: { value: crown.clone() }, uHairC: { value: centre.clone() } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uCrown, uHairC; varying vec3 vHairT; varying vec3 vHairN;')
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        { vec3 hd = position - uCrown + vec3( 0.0, -1e-4, 0.0 ), hn = position - uHairC + vec3( 0.0, 1e-4, 0.0 );
          #ifdef USE_SKINNING
            hd = ( skinMatrix * vec4( hd, 0.0 ) ).xyz; hn = ( skinMatrix * vec4( hn, 0.0 ) ).xyz;
          #endif
          vHairT = normalize( mat3( modelViewMatrix ) * hd ); vHairN = normalize( mat3( modelViewMatrix ) * hn ); }`);
    sh.fragmentShader = directHook(sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHairT; varying vec3 vHairN;'), 'Hair', HAIR_KK, HAIR_PRE).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.indirectSpecular *= 0.5;   // the IBL sheen too (scene.environment ignores a material envMapIntensity)');
    hairPatch(sh, hu);
    giPatch(sh); lookPatch(sh, 'hair');
  };
  m.customProgramCacheKey = () => hu ? 'hair3' : 'hair2'; m.needsUpdate = true; if (hu) Object.assign(u, hu); return u;
}
// the generated cloth set (assets/textures/cloth_*: plain weave normal + AO / roughness) on the uniform garments, tiled CLOTH_REPEAT times over the garment uv
const CLOTH_REPEAT = 9; let clothMaps;
function clothMapsFor() {
  if (clothMaps !== undefined) return clothMaps; const p = pbr('cloth'); if (!p) return (clothMaps = null);
  const rep = (t) => { const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(CLOTH_REPEAT, CLOTH_REPEAT); c.needsUpdate = true; return c; };   // clones share the image: one upload
  return (clothMaps = ownRandom(() => ({ n: rep(p.n), r: rep(p.r) })));   // private random stream: see blobMat
}
export function skinShader(m, { wound = 0, seed = 0, pale = 0, kind = null } = {}) {
  const u = { uHeadCut: { value: 0 }, uWound: { value: wound }, uSeed: { value: seed }, uPale: { value: pale }, uAmb: { value: new THREE.Vector2(SKIN_AMB, 1) } };
  const sdFace = kind ? skinFaceOf(kind, restMesh) : skinFaceOf('', () => null), sdD = u.uSkinD = { value: skinDetailFor(kind, seed, m.color) };   // C2 skin detail (js/skin-detail.js)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    sh.fragmentShader = directHook(sh.fragmentShader, 'Skin', SKIN_SSS);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj; uniform float uWound, uSeed, uPale; uniform vec2 uAmb;\n' + SKIN_GLSL + 'float gWound = 0.0, gH = 0.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 q = vObj * 9.0 + uSeed;
        float mot = sh_f(q * 0.5), pore = sh_n(vObj * 260.0 + uSeed);   // (C2: the vObj freckles are gone: they were 1-2 cm blotches that read as dirt; freckles live in js/skin-detail.js)
        float veinN = sh_f(vObj * 14.0 + uSeed), vein = smoothstep(0.47, 0.5, veinN) * smoothstep(0.53, 0.5, veinN);   // (C2: one fbm, it was evaluated twice)
        diffuseColor.rgb *= 0.9 + 0.2 * mot;
        diffuseColor.rgb *= vec3(1.0, 1.0 - 0.06 * (mot - 0.5), 1.0 - 0.12 * (mot - 0.5));     // blotchy flush
        diffuseColor.rgb *= 1.0 - 0.1 * pore;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.86, 1.05), vein * (0.25 + uPale * 0.6));
        if (uWound > 0.0) {   // (C2: the wound fbm only on wounded bodies: 12 noise lookups per pixel saved on everyone else)
        float w = sh_f(vObj * 6.5 + uSeed * 3.1); gWound = uWound * smoothstep(0.6, 0.68, w);
        { vec3 sp = vObj * 5.2 + uSeed;   // claw slashes: three parallel gashes in a patch, only on well-wounded bodies
          float ln = abs(fract(dot(sp.xy, vec2(0.866, 0.5)) * 1.7) - 0.5), cut = smoothstep(0.045, 0.0, ln) * smoothstep(0.58, 0.72, sh_f(vObj * 2.6 + uSeed * 7.0)) * smoothstep(0.35, 0.8, uWound);
          gWound = max(gWound, cut); }
        float bruise = uWound * smoothstep(0.52, 0.64, sh_f(vObj * 4.0 + uSeed * 5.3 + 11.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.6, 0.38, 0.5), bruise * 0.6); }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.015, 0.02), gWound);
        gH = 0.45 * pore + 0.5 * mot - 1.1 * gWound; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (0.92 + 0.2 * pore_r()), 0.12, gWound);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(gH), hy = dFdy(gH);
        vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
        vec3 grad = sign(det) * (hx * r1 + hy * r2); normal = normalize(abs(det) * normal - grad * 0.0012); }`)
      .replace('float gWound = 0.0', 'float pore_r(){ return sh_n(vObj * 120.0); }\nfloat gWound = 0.0')
      .replace('#include <lights_fragment_end>', SKIN_AMBIENT);
    skinDetailPatch(sh, sdFace, sdD.value);   // C2
    giPatch(sh); lookPatch(sh, 'skin'); toonFacePatch(sh);   // painted toon face + outlined lips in cel + TV set (js/skin-detail.js)
  };
  m.userData.uHeadCut = u.uHeadCut;
  m.customProgramCacheKey = () => 'skin3';
  m.needsUpdate = true;
  return u;
}

/**
 * opts: kind, height, uniform (hex), skin (hex), hair ([r,g,b] multiplier), material (override, e.g. hologram),
 *       bloody (0..1), pale (0..1), slime (bool), tint (hex multiply on everything), shadow (blob), rnd,
 *       person (roster member: fixes the look per person and puts their name on the plate), seed, name, kit (false = no badges/belt)
 */
// a human taken out of the scene for good: free its skeletons' bone textures (SkeletonUtils.clone gives every body its own Skeleton, and each one
// uploads a bone DataTexture that nothing else frees: ~10-20 GPU textures leaked per body / portrait). Safe on a mesh that is shown again: three.js rebuilds the texture.
export function releaseHuman(obj) { if (!obj?.traverse) return; const seen = new Set(); obj.traverse(o => { const sk = o.isSkinnedMesh && o.skeleton; if (sk && !seen.has(sk)) { seen.add(sk); sk.dispose(); } }); }
// Cel look, uniforms: `yoke` = the place of each vertex on a person at ease ( x / shoulder cap, y over the yoke line, z in front of the neck, yoke line over the collar insert's foot; the last
// three in metres), so the yoke edge is cut per pixel from plain planes and comes out clean on any mesh; `softN` = the normals averaged over a few centimetres of cloth, so a dimple
// at the armpit or a rolled hem leaves no dark island in the two-tone paint. The classic look reads neither.
function celCloth(o, { capX, u, idle }) {
  const g = o.geometry, n = g.attributes.position.count, S0 = new Float32Array(n * 3), S0k = new Float32Array(n), W = new Float32Array(n * 3), Y = new Float32Array(n * 4), v = new THREE.Vector3(), id = new Int32Array(n), keys = new Map();
  for (let i = 0; i < n; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); v.toArray(W, i * 3);
    const k = key3(Math.round(v.x / u * 4000), Math.round(v.y / u * 4000), Math.round(v.z / u * 4000)); if (!keys.has(k)) keys.set(k, keys.size); id[i] = keys.get(k); }   // UV seams double their vertices: weld them
  const m = keys.size, I = g.index ? g.index.array : null, nt = I ? I.length : n, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let N = new Float32Array(m * 3);
  for (let t = 0; t < nt; t += 3) { const q = [0, 1, 2].map(k => I ? I[t + k] : t + k); a.fromArray(W, q[0] * 3); b.fromArray(W, q[1] * 3).sub(a); c.fromArray(W, q[2] * 3).sub(a); b.cross(c); for (const j of q) { const w = id[j] * 3; N[w] += b.x; N[w + 1] += b.y; N[w + 2] += b.z; } }
  const unit = () => { for (let i = 0; i < m; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; } }; unit();
  const T3 = new Int32Array(nt); for (let t = 0; t < nt; t++) T3[t] = id[I ? I[t] : t] * 3;
  for (let it = 0; it < 14; it++) { const B = N.slice(); for (let t = 0; t < nt; t += 3) for (let k = 0; k < 3; k++) { const p = T3[t + k], q = T3[k < 2 ? t + k + 1 : t]; B[p] += N[q]; B[q] += N[p]; B[p + 1] += N[q + 1]; B[q + 1] += N[p + 1]; B[p + 2] += N[q + 2]; B[q + 2] += N[p + 2]; } N = B; unit(); }
  const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, L4 = new Float32Array(n * 4), bnm = o.skeleton.bones.map(q => q.name), pt = (nm) => { const q = o.skeleton.bones[bnm.indexOf(nm)]; return q ? q.getWorldPosition(new THREE.Vector3()) : null; };
  // `limb`: where a vertex sits on the body: x = along the arm (0 shoulder, 1 elbow, 2 wrist), y = down the leg (0 hip, 1 knee, 2 ankle; the torso runs 0 to -1 at the neck), z / w = which way it faces
  // round its own limb (outward, forward; a unit circle, so it interpolates cleanly). The soft normals lean on that circle: a sleeve, a leg and a chest are drawn as clean round shapes.
  { const J = {}; for (const s of ['l', 'r']) J[s] = { arm: ['upperarm_' + s, 'lowerarm_' + s, 'hand_' + s].map(pt), leg: ['thigh_' + s, 'calf_' + s, 'foot_' + s].map(pt) }; const pv = pt('pelvis'), nk0 = pt('neck_01'), q = new THREE.Vector3(), ax = new THREE.Vector3();
    const near = (P, out) => { let bd = 1e9, bt = 0; for (let k = 0; k < 2; k++) { ax.subVectors(P[k + 1], P[k]); const f = (v.x - P[k].x) * ax.x + (v.y - P[k].y) * ax.y + (v.z - P[k].z) * ax.z, tt = f / ax.lengthSq(), tc = Math.max(k ? 0 : -0.6, Math.min(k ? 1.3 : 1, tt)); q.copy(P[k]).addScaledVector(ax, tc); const d = q.distanceTo(v); if (d < bd) { bd = d; bt = k + tc; out.subVectors(v, q); } } return bt; }, r = new THREE.Vector3(), rt = new THREE.Vector3();
    for (let i = 0; i < n; i++) { let wa = 0, tot = 0; for (let j = 0; j < 4; j++) { const wk = sw.getComponent(i, j), nm = bnm[si.getComponent(i, j)] || ''; tot += wk; if (/^(upperarm|lowerarm|hand|index|thumb|middle|ring|pinky)/.test(nm)) wa += wk; } wa /= tot || 1;
      v.fromArray(W, i * 3); const s = J.l.arm[0] && (v.x - pv.x) * (J.l.arm[0].x - pv.x) > 0 ? 'l' : 'r', sg = Math.sign(v.x - pv.x) || 1, w = id[i] * 3; rt.set(v.x - pv.x, 0, (v.z - pv.z) * 1.25);
      if (wa > 0.5) { L4[i * 4] = near(J[s].arm, r); L4[i * 4 + 1] = -0.8; const l = r.length() || 1; L4[i * 4 + 2] = r.y / l; L4[i * 4 + 3] = r.z / l; }
      else if (v.y < J.l.leg[0].y) { L4[i * 4 + 1] = Math.max(0, near(J[s].leg, r)); L4[i * 4] = 0; r.y = 0; const l = r.length() || 1; L4[i * 4 + 2] = r.x * sg / l; L4[i * 4 + 3] = r.z / l; }
      else { r.copy(rt); L4[i * 4 + 1] = -(v.y - J.l.leg[0].y) / (nk0.y - J.l.leg[0].y); const l = r.length() || 1; L4[i * 4 + 2] = r.x * sg / l; L4[i * 4 + 3] = r.z / l; }
      const k = wa > 0.5 ? 0.5 * Math.min(1, Math.max(0, (L4[i * 4] - 0.15) / 0.3)) : v.y < J.l.leg[0].y ? 0.5 * Math.min(1, Math.max(0, L4[i * 4 + 1] / 0.3)) : 0.55 * Math.min(1, Math.max(0, (-L4[i * 4 + 1]) / 0.3)) * Math.min(1, Math.max(0, (0.86 + L4[i * 4 + 1]) / 0.2));
      if (k > 0) { r.normalize(); S0[i * 3] = r.x * k; S0[i * 3 + 1] = r.y * k; S0[i * 3 + 2] = r.z * k; } S0k[i] = k; } }
  const S = new Float32Array(n * 3), M = new THREE.Matrix4(), inv = new Map();   // back into the mesh's own space, the way the skinning in the shader turns a normal
  for (let i = 0; i < n; i++) { let k = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j; const bi = si.getComponent(i, k);
    if (!inv.has(bi)) inv.set(bi, M.clone().multiplyMatrices(o.matrixWorld, o.bindMatrixInverse).multiply(o.skeleton.bones[bi].matrixWorld).multiply(o.skeleton.boneInverses[bi]).multiply(o.bindMatrix).invert());
    v.fromArray(N, id[i] * 3).multiplyScalar(1 - S0k[i]); v.x += S0[i * 3]; v.y += S0[i * 3 + 1]; v.z += S0[i * 3 + 2]; v.transformDirection(inv.get(bi)).toArray(S, i * 3); }
  // measured in the idle pose, not the T pose: the garment's skin weights jump along a line over the chest and round the armpit, and a line drawn straight in the T pose broke into steps there
  const root = o.parent && (() => { let q = o; while (q.parent) q = q.parent; return q; })(), saved = [];
  if (idle) { root.traverse(q => saved.push([q, q.position.clone(), q.quaternion.clone(), q.scale.clone()])); const mx0 = new THREE.AnimationMixer(root); mx0.clipAction(idle).play(); mx0.setTime(0.5); root.updateMatrixWorld(true); o.skeleton.update(); }
  const at = (nm) => o.skeleton.bones.find(q => q.name === nm).getWorldPosition(new THREE.Vector3()), L = at('upperarm_l'), Rt = at('upperarm_r'), nk = at('neck_01'), side = L.clone().sub(Rt).setY(0).normalize(), fwd = new THREE.Vector3(-side.z, 0, side.x), y0 = (L.y + Rt.y) / 2 - 0.115 * u, up = nk.y - 0.058 * u;
  if (side.x < 0) { side.negate(); fwd.negate(); }
  for (let i = 0; i < n; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).sub(nk); Y.set([v.dot(side) / capX, (v.y + nk.y - y0) / u, v.dot(fwd) / u, (y0 - up) / u], i * 4); }
  if (idle) { for (const [q, p, r, k] of saved) { q.position.copy(p); q.quaternion.copy(r); q.scale.copy(k); } root.updateMatrixWorld(true); o.skeleton.update(); }
  g.setAttribute('yoke', new THREE.BufferAttribute(Y, 4)); g.setAttribute('softN', new THREE.BufferAttribute(S, 3)); g.setAttribute('limb', new THREE.BufferAttribute(L4, 4));
}
// Uniform styles on top of the division colour, driven by the per-vertex `zone` mask baked in info(): duty = darker trousers, trim = contrast cuffs, yoke = darker shoulders / collar.
const BODY_COL = new THREE.Color(0x35333a);   // the jumpsuit under the yoke: near black with a cool cast
const STYLE_MIX = { plain: [0, 0, 0], duty: [1, 0, 0], trim: [0, 1, 0], yoke: [0, 0, 1], 'trim-duty': [1, 1, 0] };
// Every uniform garment (any style, plain included) shares ONE program: the style mix is a uniform (0,0,0 = plain), plus the cloth weave maps and the fuzz term.
// (Before, plain garments and styled ones were two programs.) Garments without the zone attribute (none today) read zone = 0 and stay plain.
// The drawn uniform (cel + TV set): piping under the yoke, a stripe down the trousers, cuff rings, the seams, and the folds a cartoonist draws at the elbow, the knee, the waist and the
// hip, plus the line of the chest. All in the coordinates of `yoke` and `limb`, one pixel soft, gone at a distance. uBuild: x = chest and stomach lines 0..1, y = cuff rings (by rank), z = 1 boots
const SUIT_GLSL = `
float sA(float d, float w) { return 1.0 - smoothstep(-w, w, d); }
float fold(float t, float at, float bend, float c, float hw, float thick, float w) { float q = c / hw; return sA(abs(t - at - bend * q * q) - thick * max(0.0, 1.0 - q * q), w) * step(abs(q), 1.0); }   // one drawn crease: a bent line that tapers at both ends
void suitArt(inout vec3 c, vec3 uni, float yk) {
  float a = vLimb.x, l = vLimb.y, wa = clamp(fwidth(a), 1e-4, 0.08), wl = clamp(fwidth(l), 1e-4, 0.08), o = vLimb.z, f = vLimb.w, nearK = 1.0 - smoothstep(0.02, 0.05, max(wa, wl));
  float wy = clamp(fwidth(vYoke.y), 1e-4, 0.01), wo = clamp(fwidth(f), 1e-3, 0.3);
  vec3 pipe = mix(uTrim, uni, 0.25), dk = c * 0.36;
  if (uBuild.z > 0.5) {   // boots: dark, a thick pale sole with a line over it, the division colour round the top
    float h = vYoke.y, t = vYoke.z, w = clamp(fwidth(h), 1e-4, 0.01); c = vec3(0.040, 0.040, 0.062);
    c = mix(c, vec3(0.62, 0.58, 0.52), sA(h - 0.026, w)); c = mix(c, vec3(0.02, 0.016, 0.03), sA(abs(h - 0.027) - 0.0016, w));
    c = mix(c, uni, sA(t - 0.030, w)); c = mix(c, vec3(0.02, 0.016, 0.03), sA(abs(t - 0.031) - 0.0014, w)); c = mix(c, pipe, sA(abs(t - 0.043) - 0.0036, w)); return; }
  float body = 1.0 - yk;
  if (a > 1.05) {   // forearm: the rings of the cuff
    for (int i = 0; i < 3; i++) if (float(i) < uBuild.y) c = mix(c, mix(uni, pipe, i == 0 ? 0.0 : 1.0), sA(abs(a - 1.80 + 0.075 * float(i)) - (i == 0 ? 0.030 : 0.014), wa));
  }
  if (a < 0.02) {
    c = mix(c, pipe, sA(abs(vYoke.y + 0.0125) - 0.0032, wy) * body * step(l, -0.25));   // piping under the yoke
    c = mix(c, uni, sA(abs(f) - 0.17, wo) * step(0.0, o) * sA(0.05 - l, wl) * step(0.0, l));   // the trouser stripe
    c = mix(c, dk, sA(abs(abs(f) - 0.2) - 0.02, wo * 0.7) * step(0.0, o) * sA(0.05 - l, wl) * step(0.0, l) * nearK);
    c = mix(c, dk, fold(l, -0.24, 0.0, 0.0, 1.0, 0.007, wl) * nearK * step(0.0, -l)); }   // the waist seam
  float k = 0.0;
  k = max(k, max(fold(a, 0.93, 0.10, o - 0.2, 0.75, 0.020, wa), fold(a, 1.06, -0.09, o + 0.25, 0.65, 0.018, wa)));   // elbow
  k = max(k, fold(a, 1.22, -0.12, f - 0.3, 0.5, 0.014, wa));
  if (l > 0.0 && a < 0.02) {
    k = max(k, max(fold(l, 0.90, 0.10, o - 0.1, 0.8, 0.016, wl), fold(l, 1.10, -0.08, o + 0.2, 0.7, 0.016, wl)));   // knee
    k = max(k, max(fold(l, 0.14 + 0.16 * o, 0.0, o + 0.35, 0.6, 0.014, wl), fold(l, 0.26 + 0.14 * o, 0.0, o + 0.55, 0.42, 0.012, wl)) * step(0.0, f));   // hip
    k = max(k, fold(l, 1.72, 0.05, o, 0.75, 0.014, wl)); }
  else if (a < 0.02) {
    float x = abs(vYoke.x), front = step(0.15, f);
    k = max(k, max(fold(l, -0.33, 0.05, o - 0.75, 0.5, 0.008, wl), fold(l, -0.40, 0.06, o - 0.85, 0.4, 0.007, wl)));   // waist
    float ch = fold(vYoke.y, -0.045, 0.030, x - 0.33, 0.27, 0.0048, wy) * front, mid = sA(abs(vYoke.x) - 0.008, clamp(fwidth(vYoke.x), 1e-4, 0.03)) * step(vYoke.y, -0.05) * step(-0.27, vYoke.y) * front * 0.7;
    float ab = max(fold(vYoke.y, -0.125, 0.010, x - 0.17, 0.12, 0.003, wy), fold(vYoke.y, -0.185, 0.010, x - 0.17, 0.11, 0.003, wy)) * front;
    k = max(k, uBuild.x * max(ch, max(mid, ab) * step(0.6, uBuild.x))); }
  c = mix(c, mix(dk, c * 0.5, yk), k * nearK);
  suitGear(c, a, l, o, f, wa, wl, wo);
}`;
// What people add to the uniform (uGear: colour + a sum of 1 belt, 2 leg warmers, 4 knee pads, 8 forearm sweatband, 16 armband), drawn on the cloth in the same coordinates
const GEAR_GLSL = `
uniform vec4 uGear;
bool gear(float bit) { return mod(floor(uGear.a / bit), 2.0) > 0.5; }
void suitGear(inout vec3 c, float a, float l, float o, float f, float wa, float wl, float wo) {
  vec3 ik = vec3(0.012, 0.009, 0.02), col = uGear.rgb, pale = mix(col, vec3(0.9, 0.86, 0.78), 0.7);
  if (a < 0.02) {
    if (gear(1.0) && l < 0.0) { float d = abs(l + 0.225); c = mix(c, ik, sA(d - 0.047, wl)); c = mix(c, vec3(0.13, 0.07, 0.035), sA(d - 0.038, wl));   // a wide belt with a big square buckle
      float bx = abs(vYoke.x), wx = clamp(fwidth(vYoke.x), 1e-4, 0.05), fr = step(0.0, f); c = mix(c, ik, sA(bx - 0.215, wx) * sA(d - 0.056, wl) * fr); c = mix(c, vec3(0.85, 0.5, 0.06), sA(bx - 0.185, wx) * sA(d - 0.046, wl) * fr); c = mix(c, ik, sA(bx - 0.115, wx) * sA(d - 0.024, wl) * fr); c = mix(c, col, sA(bx - 0.095, wx) * sA(d - 0.018, wl) * fr); }
    if (gear(2.0) && l > 1.0) { float t = l - 1.06 + 0.012 * sin(f * 9.0), q = fract(t * 6.5); vec3 k = mix(col, pale, smoothstep(0.5 - wl * 6.5, 0.5 + wl * 6.5, q)); k = mix(k, k * 0.45, sA(min(q, abs(q - 0.5)) - 0.035, wl * 6.5) * step(wl, 0.05));   // leg warmers: chunky two-colour rings
      c = mix(c, ik, sA(-t - 0.014, wl)); c = mix(c, k, sA(-t, wl)); }
    if (gear(4.0) && l > 0.5) { float r = length(vec2((l - 1.0) / 0.21, (f - 1.0) / 0.95)), w = max(wl / 0.21, wo); if (f > 0.0) { c = mix(c, ik, sA(r - 1.0, w)); c = mix(c, col, sA(r - 0.86, w)); c = mix(c, pale, sA(abs(r - 0.55) - 0.07, w)); } else c = mix(c, ik, sA(abs(l - 1.0) - 0.035, wl)); }   // knee pads and their strap
  } else {
    if (gear(8.0)) { float d = abs(a - 1.33); c = mix(c, ik, sA(d - 0.125, wa)); c = mix(c, col, sA(d - 0.105, wa)); c = mix(c, pale, sA(abs(d - 0.05) - 0.016, wa)); }   // a terry sweatband
    if (gear(16.0) && a > 0.2) { float d = abs(a - 0.6); c = mix(c, ik, sA(d - 0.085, wa)); c = mix(c, pale, sA(d - 0.068, wa)); c = mix(c, col, sA(d - 0.034, wa)); }   // an armband
  }
}`;
const GEAR_COL = [[0.8, 0.03, 0.3], [0.01, 0.45, 0.6], [0.4, 0.62, 0.02], [0.85, 0.28, 0.01], [0.28, 0.07, 0.75], [0.85, 0.55, 0.02]];   // hot pink, turquoise, lime, orange, violet, yellow
/** the extras one person wears, from their seed: about a third wear none */
function gearOf(seed) {
  const h = (k) => { let q = Math.imul((seed >>> 0) ^ 0x1b873593, 2654435761) ^ Math.imul(k + 1, 0x85ebca6b); q ^= q >>> 15; q = Math.imul(q, 0xc2b2ae35); q ^= q >>> 13; return (q >>> 0) / 4294967296; };
  const code = h(1) < 0.34 ? 0 : (h(2) < 0.5 ? 1 : 0) + (h(3) < 0.36 ? 2 : h(3) < 0.55 ? 4 : 0) + (h(4) < 0.34 ? 8 : 0) + (h(5) < 0.2 ? 16 : 0); return new THREE.Vector4(...GEAR_COL[Math.floor(h(6) * GEAR_COL.length)], code);
}
function styleGarment(m, style, uniform, cu = null, build = new THREE.Vector4(0, 1, 0, 0), gear = new THREE.Vector4(0, 0, 0, 0)) {   // cu: js/hairwear.js clothUniforms (seams, stitching, folds, wear)
  const mix = STYLE_MIX[style] || STYLE_MIX.plain;
  const trim = uniform.clone().lerp(new THREE.Color(0xf2efe6), 0.62), dark = new THREE.Vector3(0.42, 0.42, 0.46), cm = clothMapsFor();
  if (cm) { m.normalMap = cm.n; m.normalScale = new THREE.Vector2(0.45, 0.45); m.roughnessMap = cm.r; m.roughness = 1.05; m.aoMap = cm.r; m.aoMapIntensity = 0.5; }   // ORM: R = AO, G = roughness
  m.onBeforeCompile = (sh) => {
    m.userData.styleCompiled = true;
    sh.uniforms.uStyleMix = { value: new THREE.Vector3(...mix) }; sh.uniforms.uTrim = { value: trim }; sh.uniforms.uDark = { value: dark }; sh.uniforms.uBody = { value: BODY_COL }; sh.uniforms.uBuild = { value: build }; sh.uniforms.uGear = { value: gear };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 zone, softN; attribute vec4 yoke, limb; varying vec3 vZone; varying vec4 vYoke, vLimb; uniform float uLook;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (uLook > 0.5 && dot(softN, softN) > 0.1) objectNormal = softN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = zone; vYoke = yoke; vLimb = limb;');
    if (cu) clothPatch(sh, cu);
    sh.fragmentShader = directHook(sh.fragmentShader, 'Cloth', CLOTH_FUZZ).replace('#include <lights_fragment_end>', FUZZ_AMBIENT)
      .replace('#include <common>', '#include <common>\nvarying vec3 vZone; varying vec4 vYoke, vLimb; uniform vec3 uStyleMix, uTrim, uDark, uBody; uniform vec4 uBuild;\n' + SUIT_GLSL.replace('void suitArt', GEAR_GLSL + '\nvoid suitArt'))
      .replace('#include <color_fragment>', `#include <color_fragment>
  float yk = smoothstep(0.494, 0.506, vZone.z);   // the division colour on the yoke, the dark jumpsuit everywhere else
  if (uLook > 0.5) { float yx = abs(vYoke.x), yc = vYoke.y + vYoke.w, d = vYoke.y;
    if (vYoke.z > 0.0) d = min(d, max(yx * 0.25 - 0.021 - 0.36 * max(0.0, yc), -yc));   // the dark collar insert
    float yw = clamp(fwidth(vYoke.y) + fwidth(vYoke.x) * 0.25, 1e-4, 0.01) * 0.7; yk = smoothstep(-yw, yw, d); }
  vec3 suitC = diffuseColor.rgb; diffuseColor.rgb = mix(uBody, diffuseColor.rgb, yk);
  if (uLook > 0.5) suitArt(diffuseColor.rgb, suitC, yk);`);
    giPatch(sh); lookPatch(sh, 'cloth');
  };
  m.customProgramCacheKey = () => cu ? 'garstyle10' : 'garstyle11'; m.needsUpdate = true;
}
// eyeball centres for eyeShader, per body kind: split the eye mesh at its middle in x, each eyeball (a closed low-poly sphere) centred in its box. The GLBs are
// quantised (positions normalised per axis, the scale lives in the bone inverses), so only box centres are meaningful here: an affine map keeps them; the
// skinning matrix in the shader turns (vertex - centre) into a real-space direction.
const eyeSpots = {};
const NO_EYES = { a: new THREE.Vector4(), b: new THREE.Vector4(), mid: 0, fwd: new THREE.Vector3(0, 0, 1) };
function eyesOf(kind) {
  if (eyeSpots[kind]) return eyeSpots[kind]; const S = restMesh(kind, 'eyes'); if (!S) return (eyeSpots[kind] = NO_EYES);
  const geo = S.o.geometry; if (!geo.boundingBox) geo.computeBoundingBox(); const P = geo.attributes.position, mid = (geo.boundingBox.min.x + geo.boundingBox.max.x) / 2, v = new THREE.Vector3();
  // the eye mesh is the front of each eyeball only: put the centre one eyeball radius (half its width, world space) behind its front
  const wb = [new THREE.Box3(), new THREE.Box3()]; for (let i = 0; i < S.n; i++) { v.fromBufferAttribute(P, i); wb[v.x < mid ? 0 : 1].expandByPoint(v.fromArray(S.W, i * 3)); }
  const c = (b) => { const r = (b.max.x - b.min.x) / 2, m = S.toMesh(new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z - r)); return new THREE.Vector4(m.x, m.y, m.z, r); };
  const o0 = S.toMesh(new THREE.Vector3()), fwd = S.toMesh(new THREE.Vector3(0, 0, 1)).sub(o0).normalize();   // the models face +z
  // C3 eyes: the head frame (up / right) in mesh space, which way is the nose for each eye, and the rest-space map for the saccade rotation (js/eyes.js eyeRig)
  const up = S.toMesh(new THREE.Vector3(0, 1, 0)).sub(o0).normalize(), right = S.toMesh(new THREE.Vector3(1, 0, 0)).sub(o0).normalize();
  const cw = wb.map(b => { const r = (b.max.x - b.min.x) / 2; return new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z - r); }), xm = (cw[0].x + cw[1].x) / 2;
  return (eyeSpots[kind] = { a: c(wb[0]), b: c(wb[1]), mid, fwd, up, right, nasal: new THREE.Vector2(Math.sign(xm - cw[0].x) || 1, Math.sign(xm - cw[1].x) || -1), lid: EYE_LIDS[kind], M: S.M, Mi: S.M.clone().invert(), cwA: cw[0], cwB: cw[1] });
}
// strand origin + shell centre for hairShader, per body kind (every clone shares the hair geometry): top of the hair mesh, a little behind its centre (the crown whorl)
const crowns = {};
function crownOf(kind) {
  if (crowns[kind]) return crowns[kind]; const S = restMesh(kind, 'hair'); if (!S) return (crowns[kind] = { crown: new THREE.Vector3(0, 1, 0), centre: new THREE.Vector3() });
  const b = S.box, cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, dz = b.max.z - b.min.z;   // rest pose, world space (y up, +z forward)
  return (crowns[kind] = { crown: S.toMesh(new THREE.Vector3(cx, b.max.y, cz - dz * 0.12)), centre: S.toMesh(new THREE.Vector3(cx, b.max.y - dz * 0.5, cz - dz * 0.05)) });   // centre of the head: about half a head-depth below the top
}
// A part of the source model in its rest pose: { box (world space), split(fn) -> boxes, toMesh(p): world point -> the mesh's own (quantised, z-up) vertex space }.
// The GLBs are quantised and z-up inside the skin, so points for a shader that works on `position` must be mapped back through the skin of the bone that carries the part.
function restMesh(kind, matName) {
  let o = null; get(kind)?.scene.traverse(q => { if (q.isSkinnedMesh && q.material.name === matName) o = q; }); if (!o) return null;
  o.updateMatrixWorld(true); o.skeleton.bones.forEach(b => b.updateMatrixWorld(true));
  const P = o.geometry.attributes.position, n = P.count, W = new Float32Array(n * 3), v = new THREE.Vector3(), box = new THREE.Box3();
  for (let i = 0; i < n; i++) { o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); v.toArray(W, i * 3); box.expandByPoint(v); }
  const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight; let k = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(0, j) > sw.getComponent(0, k)) k = j;
  const bi = si.getComponent(0, k), M = new THREE.Matrix4().multiplyMatrices(o.matrixWorld, o.bindMatrixInverse).multiply(o.skeleton.bones[bi].matrixWorld).multiply(o.skeleton.boneInverses[bi]).multiply(o.bindMatrix), Mi = M.clone().invert();
  return { o, box, W, n, M, toMesh: (p) => p.clone().applyMatrix4(Mi) };
}
// contact shadow under each standing person: one shared soft radial falloff (dense core under the feet, long soft tail) instead of a hard-edged flat disc.
// Drawn first among the transparents (renderOrder -1) so it never covers a decal on the same floor. One more program than the flat disc (a textured basic material).
// The falloff texture is made once (on a private random stream: three draws Math.random for every texture's uuid, and seeded test / golden-shot runs must
// not shift); each person still gets their own small geometry + material as before, so the page's Math.random stream is exactly what it was.
let blobTex;
function blobMat() {
  if (blobTex === undefined) blobTex = ownRandom(() => { const N = 64, c = typeof document !== 'undefined' ? document.createElement('canvas') : null; if (!c) return null;
    c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) { const dx = (i + 0.5) / N * 2 - 1, dy = (y + 0.5) / N * 2 - 1, a = Math.max(0, 1 - Math.hypot(dx * 1.06, dy * 0.94)); img.data[(y * N + i) * 4 + 3] = Math.round(255 * (0.65 * Math.pow(a, 1.5) + 0.35 * Math.pow(a, 5))); }
    x.putImageData(img, 0, 0); return new THREE.CanvasTexture(c); });
  return new THREE.MeshBasicMaterial({ color: 0x000000, map: blobTex, transparent: true, opacity: blobTex ? 0.85 : 0.38, depthWrite: false });
}
// Skin albedo in a plausible range: the palette's fair tones are 0.54 / 0.66 linear luminance (paper white is ~0.8), which under the deck's hemisphere + GI +
// room lamp left nothing for shading to work with (a chalk-white, formless face in the talk close-up). Real skin runs ~0.05 (very dark) to ~0.4 (very fair):
// above SKIN_KNEE the luminance is compressed (hue and saturation kept), so the fair tones stay in order but land at 0.32-0.40; mid and dark tones are untouched.
const SKIN_KNEE = 0.26, SKIN_SLOPE = 0.35;
export function skinAlbedo(c) { const L = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; if (L > SKIN_KNEE) c.multiplyScalar((SKIN_KNEE + (L - SKIN_KNEE) * SKIN_SLOPE) / L); return c; }
// run fn with Math.random swapped for a private generator (for one-off allocations whose three.js uuids must not consume the page's seeded stream)
function ownRandom(fn) { const R = Math.random; let s = 0x51ed27; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = R; } }
// integration (characters C1-C5): the per-kind bakes in info() (face shape targets ~60 ms, hair / cloth bake ~55 ms, eye bones, LOD queue) for every body kind at once,
// called by js/main.js on the boot loading screen, so they no longer land in boarding (Begin is usually pressed before the title-screen outfit prewarm gets to them).
// Runs on a private Math.random (three's uuids), so the page's random stream is the same as when the first makeHuman of each kind did it.
export function bakeKinds(kinds = [...CREW_KINDS, 'crew_heavy']) {
  let s = 0x6c8e9cf5; const own = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const R = Math.random; Math.random = own;
  try { for (const k of kinds) if (has(k)) { info(k); eyesOf(k); skinFaceOf(k, restMesh); } } finally { Math.random = R; }   // + the C3 eye frame and the C2 skin face frame (cached per kind)
}
// The same bakes in pieces behind the title, so that it stays alive while they are made: SLICE ms at a time, then a frame (a hidden tab draws none, and its timers come once a second: straight through there). Same private stream for the uuids.
export async function bakeKindsSliced(kinds = [...CREW_KINDS, 'crew_heavy'], onKind = null) {   // onKind(done, all)
  let s = 0x6c8e9cf5, t0 = performance.now(), done = 0; const own = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const step = (fn) => { const R = Math.random; Math.random = own; try { return fn(); } finally { Math.random = R; } }, SLICE = 24, breath = async () => { if (!document.hidden && performance.now() - t0 > SLICE) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); } };
  for (const k of kinds) if (has(k)) {
    try {
      if (!meta[k]) { const it = making[k] = infoSteps(k); while (!meta[k] && !step(() => it.next().done)) await breath(); }
      await breath(); step(() => eyesOf(k)); await breath(); step(() => skinFaceOf(k, restMesh)); await breath();
    } catch (e) { console.warn('bakeKinds', k, e.message); } finally { delete making[k]; }   // a bake that broke off is made afresh by whoever needs this body, and the other kinds go on
    onKind?.(++done, kinds.length);
  }
}
// Figures: one in four carries a proper belly, one in five of the men has arms like a wrestler. Only the bones are scaled across their length (the next bone up undoes it), so the
// animation, the badge, the outfits and the crowd LODs all follow. From the seed alone: nothing is drawn from the page's random stream.
const _fq = new THREE.Quaternion(), _fv = new THREE.Vector3();
function figure(inner, kind, seed) {
  const h = Math.imul(seed ^ (seed >>> 15) ^ 0x2f0b4c47, 0x9e3779b1) >>> 0, r = (h >>> 8) % 100, man = /crew_m|heavy/.test(kind);
  const across = (name, kx, kz, ux = 1, uz = 1) => { const b = inner.getObjectByName(name); if (!b) return; b.getWorldQuaternion(_fq).invert();   // which of the bone's own axes point sideways and forward at rest
    const ax = (x, z) => { _fv.set(x, 0, z).applyQuaternion(_fq); const a = [Math.abs(_fv.x), Math.abs(_fv.y), Math.abs(_fv.z)]; return a.indexOf(Math.max(...a)); }; b.scale.setComponent(ax(1, 0), kx / ux).setComponent(ax(0, 1), kz / uz); };
  inner.updateMatrixWorld(true);
  if (r < 24) { const k = 0.7 + ((h >>> 16) % 100) / 160, a = [1 + 0.20 * k, 1 + 0.42 * k], c = [1 + 0.12 * k, 1 + 0.24 * k]; across('spine_03', 1, 1, c[0], c[1]); across('spine_02', c[0], c[1], a[0], a[1]); across('spine_01', a[0], a[1]); }
  else if (man && r < 46) for (const s of ['l', 'r']) { inner.getObjectByName('upperarm_' + s)?.scale.setScalar(1.14); inner.getObjectByName('hand_' + s)?.scale.setScalar(1.06); }
}
// the scanned pressure suit in the drawn look: its photograph is read soft (a small mip) and laid down as four flat tones, no fabric grain, shaded like the rest of the crew
function suitPaint(m) {
  m.onBeforeCompile = (sh) => { giPatch(sh); lookPatch(sh, 'cloth');
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `if (uLook > 0.5) { vec3 sp = texture2D(map, vMapUv, 3.0).rgb; float sl = max(dot(sp, vec3(0.2126, 0.7152, 0.0722)), 1e-3), sq = sl < 0.035 ? 0.05 : sl < 0.11 ? 0.16 : sl < 0.26 ? 0.36 : 0.62;
      vec3 sh0 = sp / sl; diffuseColor.rgb *= clamp(mix(vec3(1.0), sh0, 0.9), 0.0, 2.6) * sq * 1.75; } else {\n#include <map_fragment>\n}`); };
  m.customProgramCacheKey = () => 'suitpaint1';
}
const OWN_TALL = { short: 1.57, medium: 1.67, tall: 1.77 }, OWN_BUILD = { lean: [0.9, 0.93, 1.02], average: [1, 1, 1], stocky: [1.14, 1.12, 0.98] };
export const ownSkin = (look) => SKINS[look?.skin] ?? null;
export function makeHuman(opts = {}) {
  const per = opts.person, own = opts.look || per?.look || null; let seed = opts.seed ?? own?.seed;   // own: a look made in the character builder (js/looks.js)
  if (seed === undefined && per) { seed = (per.id + 1) * 7919; for (const ch of (per.family || '') + (per.given || '')) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619); }
  const rnd = seed !== undefined ? mulberry32(seed >>> 0) : (opts.rnd || Math.random);   // a roster member looks the same every time they are built
  const kind = opts.kind || own?.body || per?.body || pickOf(CREW_KINDS, rnd); const src = get(kind); if (!src) return null;
  const inf = info(kind); const inner = clone(src.scene);
  const g = new THREE.Group(); const height = opts.height || (own ? OWN_TALL[own.tall] + (/crew_m/.test(kind) ? 0.1 : kind === 'crew_heavy' ? 0.2 : 0) : kind === 'crew_m' ? 1.74 + rnd() * 0.1 : kind === 'crew_heavy' ? 1.92 + rnd() * 0.08 : kind === 'suit' ? 1.9 : 1.6 + rnd() * 0.12);
  inner.scale.setScalar(height / inf.height); g.add(inner);
  const skin = skinAlbedo(new THREE.Color(opts.skin ?? (own ? SKINS[own.skin] : pickOf(SKINS, rnd)))); if (opts.pale) skin.lerp(new THREE.Color(0xb9b3a4), opts.pale);
  const hair = opts.hair || (own ? HAIRS[own.hair] : pickOf(HAIRS, rnd)); const uniform = new THREE.Color(opts.uniform ?? pickOf(DIVISIONS, rnd));
  const style = opts.style ?? pickOf(['plain', 'plain', 'duty', 'duty', 'trim', 'yoke', 'trim-duty'], rnd);   // uniform variants (see styleGarment)
  const faces = []; const mats = {}; let H_shape = null, H_eyes = null, H_iris = null;
  inner.traverse(o => {
    if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = !opts.material;
    if (o.morphTargetDictionary) faces.push(o);
    const name = o.material.name || '';
    if (opts.material) { o.material = opts.material; if (name === 'eyelashes' || name === 'tongue') o.visible = false; return; }
    const m = o.material = o.material.clone(); mats[name.split('_')[0]] = m;
    if (name === 'body' && kind !== 'suit') { m.color.copy(skin); m.roughness = 0.58; m.emissive = skin.clone().multiply(new THREE.Color(0.9, 0.35, 0.25)); m.emissiveIntensity = opts.slime ? 0.07 : 0.035;   // a little warmth in the shade (the wrap-light SSS in skinShader does the rest)
      if (!opts.slime && !opts.material) mats.skinU = skinShader(m, { wound: Math.min(1, (opts.bloody || 0) * 0.9), seed: rnd() * 40, pale: opts.pale || 0, kind });
      if (opts.slime) { skinShader(m, { wound: 0, seed: 0, pale: 0, kind }); m.color.set(0x4f9a52); m.roughness = 0.18; m.emissive = new THREE.Color(0x0c5a1c); m.emissiveIntensity = 0.7; } }
    else if (name === 'hair') { m.color.setRGB(hair[0], hair[1], hair[2]); m.alphaTest = 0.27; m.alphaToCoverage = true; m.transparent = false; m.side = THREE.DoubleSide; m.roughness = 0.7;   // alpha to coverage: soft card edges under MSAA (High's post buffer / the canvas), a plain alpha test without it
      const hh = seed !== undefined ? Math.imul((seed >>> 0) ^ 0x5bd1e995, 0x27d4eb2d) : Math.imul(Math.round(hair[0] * 997 + hair[1] * 89 + height * 1e4) ^ 0x5bd1e995, 0x27d4eb2d);   // own hash: no draw from rnd (it would reshuffle every later pick)
      hairShader(m, crownOf(kind), hairUniforms(kind, hairStyleFor(kind, opts.hairStyle ?? pickHairStyle(hh >>> 8), ((hh >>> 4) & 1023) / 1024), skin)); }   // skin: the hairline blends into it (js/hairwear.js r3)
    else if (name === 'brows') { m.color.setRGB(hair[0] * 0.6, hair[1] * 0.6, hair[2] * 0.6); m.alphaTest = 0.02; m.transparent = true; m.depthWrite = false; m.roughness = 0.8; o.castShadow = false; }
    else if (name.startsWith('garment') && !name.includes('shoes')) { m.color.copy(uniform); m.roughness = 0.9; if (opts.bloody && m.map?.image) m.map = bloodyMap(m.map, 10 + opts.bloody * 40); if (o.geometry.attributes.zone) styleGarment(m, style, uniform, o.geometry.attributes.cloth && opts.clothDetail !== false ? clothUniforms(kind, 0.45 + (((seed ?? Math.round(height * 1e4)) >>> 3) % 11) / 20) : null, new THREE.Vector4(/crew_m|heavy/.test(kind) ? 1 : 0.45, Math.min(3, 1 + Math.floor((opts.rank ?? per?.rank ?? 0) / 2)), 0, 0), gearOf(seed ?? skin.getHex())); }
    else if (name.includes('shoes')) { m.color.set(0x2a2a2e); m.roughness = 0.5; if (LOOK.value > 0) { m.color.set(0x23242e); m.roughness = 1; m.metalness = 0; m.metalnessMap = m.roughnessMap = null; m.envMapIntensity = 0.15; m.color.copy(uniform); styleGarment(m, 'plain', uniform, clothUniforms(kind, 0.5), new THREE.Vector4(0, 0, 1, 0)); } else eyeShader(m, NO_EYES, 0); }   // shares the eyes' program, glint off
    else if (name === 'tongue') eyeShader(m, eyesOf(kind), 0);   // shares the eyes' program, glint off
    else if (name === 'eyes') { m.roughness = 0.08; m.color.setScalar(0.82); const ek = eyesOf(kind), el = eyeLook(seed ?? Math.round(skin.r * 1e5 + skin.g * 1e3 + hair[0] * 7e4 + uniform.r * 3e3), skin, opts.bloody || 0, own?.eyes), eu = eyeShader(m, ek, 1, el);   // sclera ~0.7 albedo, not paper white (it read as glowing against the face)
      eu.uLidCol.value.copy(skin).multiply(new THREE.Color(0.9, 0.5, 0.45)); H_eyes = eyeRig(eu, ek, el.seed); H_iris = el.iris;   // C3 eyes: per-person iris (eyeLook), lid-rim colour, saccade rig
      if (opts.bloody) { m.emissive = new THREE.Color(0x601008); m.emissiveIntensity = 0.6; } if (opts.slime) { m.emissive = new THREE.Color(0x30ff60); m.emissiveIntensity = 1.6; } }
    else if (name === 'teeth') { m.alphaTest = 0.5; m.color.setScalar(0.62); }   // teeth sit in the mouth's shade (nothing occludes them here): full white they glowed in the close-up, most of all on dark skin
    else if (name === 'eyelashes') { m.color.copy(skin).multiplyScalar(0.36); m.roughness = 0.75; }   // (r3: 0.18: the lower strip still read as a dark band under the eye and the upper as liner)   // the lash meshes are solid strips (no alpha card): near-black (the GLB's 0.012) they read as heavy eyeliner rings in the close-up; a deep shade of the skin keeps the lid line without the ink
    if (opts.tint) m.color.multiply(new THREE.Color(opts.tint));
    if (kind === 'suit' && name === 'body' && m.map) suitPaint(m);
  });
  if (kind !== 'suit') {   // face shape (js/faceshape.js): from the seed, or for a seedless body from what was already drawn (no extra draw on rnd)
    const fk = seed !== undefined ? seed >>> 0 : (Math.imul(Math.round(height * 1e4), 2654435761) ^ skin.getHex() ^ Math.round(hair[0] * 977 + hair[1] * 131)) >>> 0;
    H_shape = applyFaceShape(inner, kind, opts.faceShape || faceShapeFor(fk, { kind, skin, rank: opts.rank ?? per?.rank })); }
  const hairCut = hairCutOf(kind, seed ?? skin.getHex(), own);
  const face = opts.slime ? new THREE.Color(0x2f8f3c) : skin;   // a Slimeling: the same drawn head, in slime
  if (!opts.material && kind !== 'suit') attachHairShell(inner, hairShellOf(kind, src.scene), hair, hairCut, face);
  const TH = (!opts.material && kind !== 'suit') ? attachToonHead(inner, toonHeadOf(kind, src.scene), face, { kind, specs: !opts.slime, own, cut: hairCut, seed: seed ?? skin.getHex(), female: !/crew_m|crew_heavy/.test(kind),   // drawn toon head (cel + TV set); the realistic one shows in classic
    iris: opts.slime ? new THREE.Color(0.75, 1, 0.1) : H_iris ? new THREE.Color(Math.min(1, H_iris.x * 3.2), Math.min(1, H_iris.y * 3.2), Math.min(1, H_iris.z * 3.2)) : null,
    hair: toonBeardColour(hair, hairCut, skin), grey: Math.max(...hair) > 0.7 && Math.max(...hair) - Math.min(...hair) < 0.12,
    brow: toonHairColour(hair, skin).multiplyScalar(0.5).lerp(new THREE.Color(0.05, 0.025, 0.02), 0.45) }) : null;   // solid toon hair (cel + TV set); the cards show in classic
  if (!opts.material && kind !== 'suit' && opts.kit !== false) addKit(kind, inner, height, uniform, opts.name ?? per?.family ?? '');
  if (opts.rank !== undefined && !opts.material && kind !== 'suit') { addPips(inner, opts.rank); g.userData.rank = RANKS[opts.rank][0]; }
  if (kind !== 'suit' && !opts.height) {   // build: lean / average / stocky, a little taller or shorter, so a crowd of four meshes does not read as four people
    const BUILD = [[0.92, 0.95, 1.02], [1, 1, 1], [1, 1, 1], [1.1, 1.08, 0.98], [1.04, 1.02, 1.0], [0.96, 0.97, 1.05]], [wx, wz, hy] = own ? OWN_BUILD[own.build] : pickOf(BUILD, rnd), b = 0.97 + rnd() * 0.07;
    inner.scale.x *= wx * b; inner.scale.z *= wz * b * (0.98 + rnd() * 0.04); inner.scale.y *= hy; }
  if (kind !== 'suit' && !opts.height && !opts.material) figure(inner, kind, seed !== undefined ? seed >>> 0 : skin.getHex());
  if (!opts.material && opts.ink !== false) { const hulls = addInk(inner, (n, o) => n === 'body' || n.startsWith('garment') || n === 'wear' || n === 'toonhead'); for (const h of hulls) if (TH && h.geometry.attributes.aHead && h.isSkinnedMesh) h.material = inkMaterial(INK_COLOR, true); }   // ink outline round skin, uniform, shoes and kit (not hair cards, eyes or lashes)
  if (opts.shadow !== false) { const bs = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), blobMat()); bs.rotation.x = -Math.PI / 2; bs.position.y = 0.02; bs.renderOrder = -1; g.add(bs); g.userData.blob = bs; }
  const mixer = new THREE.AnimationMixer(inner); const acts = {}; let cur = null, curKey = '';
  const bones = {}; for (const n of ['Head', 'neck_01', 'spine_02', 'spine_03', 'hand_r', 'hand_l', 'lowerarm_r', 'lowerarm_l', 'upperarm_r', 'upperarm_l', 'clavicle_l', 'clavicle_r', 'thigh_l', 'thigh_r', 'foot_l', 'foot_r', 'pelvis']) bones[n] = inner.getObjectByName(n);
  // the mixer only writes a bone whose clip value changed, so what update() turns on top of a still track (a seated pelvis) must be taken off again first, or it adds up
  const turned = [], was = new Map(), hold = (b) => { if (turned.includes(b)) return; let q = was.get(b); if (!q) was.set(b, q = new THREE.Quaternion()); q.copy(b.quaternion); turned.push(b); };
  const unturn = () => { for (const b of turned) b.quaternion.copy(was.get(b)); turned.length = 0; };
  const H = {
    kind, inner, mixer, bones, mats, height, faceW: {}, lookYaw: 0, lookPitch: 0, shape: H_shape, eyes: H_eyes,
    has: (k) => !!inf.clips[k],
    play(key, { loop = true, fade = 0.25, speed = 1, restart = false } = {}) {
      const clip = inf.clips[key]; if (!clip) return;
      const a = acts[key] || (acts[key] = mixer.clipAction(clip));
      if (curKey === key && !restart) { a.timeScale = speed; return; }
      a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.timeScale = speed; a.enabled = true;
      if (cur && cur !== a) { a.crossFadeFrom(cur, fade, false); } a.play(); cur = a; curKey = key;
    },
    get current() { return curKey; },
    pose(key, at = 1) { unturn(); mixer.stopAllAction(); cur = null; curKey = ''; H.play(key, { loop: false, fade: 0 }); const d = inf.clips[key].duration; mixer.setTime(d * at - 0.001); },
    face(w) { Object.assign(H.faceW, w); for (const m of faces) for (const k in H.faceW) { const i = m.morphTargetDictionary[k]; if (i !== undefined) m.morphTargetInfluences[i] = H.faceW[k]; } H.drawFace(); },
    drawFace() { TH?.userData.face(H.faceW, H_eyes?.yaw, H_eyes?.pitch); },   // the drawn face (js/toonface.js) follows the same weights and gaze
    update(dt) {
      unturn(); mixer.update(dt); holoTime.value = performance.now() / 1000;
      if (H.eyes) { H.eyes.step(dt, H.faceW); H.drawFace(); }   // C3 eyes: saccades, lid edge
      if (H.add) for (const n in H.add) { const b = bones[n]; if (b) { const r = H.add[n]; hold(b); if (r[0]) b.rotateX(r[0]); if (r[1]) b.rotateY(r[1]); if (r[2]) b.rotateZ(r[2]); } }   // additive gesture layer from js/movement.js
      if (H.lookYaw || H.lookPitch) { const b = bones.Head; if (b) { hold(b); b.rotateY(H.lookYaw * 0.6); b.rotateX(H.lookPitch); } const n = bones.neck_01; if (n) { hold(n); n.rotateY(H.lookYaw * 0.4); } }
    },
  };
  g.userData.human = H; H.play('idle', { fade: 0 }); mixer.update(rnd() * 3);
  return g;
}

// blink + small idle expression; call each frame for living, friendly humans
export function liveFace(H, t, seed = 0) { idleFace(H, t, seed); }   // varied blinks + brow / lid coupling + eye darts (js/faceanim.js)

// ---- ready-made NPCs (return null when the models failed to load so callers can fall back) ----
// person (optional): a member of the ship's complement from js/crew.js — { body, rank, uniform }
export function makeSurvivor(rnd = Math.random, person = null) {
  const g = makeHuman(person ? { rnd, person, kind: person.body, rank: person.rank, uniform: person.uniform } : { rnd, rank: Math.floor(rnd() * rnd() * 6.99) }); if (!g) return null; const H = g.userData.human;
  const pose = pickOf(['idle', 'idle', 'idle_talking', 'crouch_idle', 'sitting_idle', 'idle_torch'], rnd);
  H.play(pose, { fade: 0 }); H.standing = pose.startsWith('idle'); if (!person) H.face({ LeftInnerBrowUp: 0.8, RightInnerBrowUp: 0.8 });   // a stranger in distress; a crew member keeps their own resting face
  return g;
}
export function makeMedHolo() {
  const g = makeHuman({ kind: 'crew_f2', height: 1.7, material: holoMaterial(0x6ad8ff, 0.8), shadow: false }); if (!g) return null;
  g.userData.human.play('idle_talking', { fade: 0 }); g.userData.human.standing = true; return g;
}
