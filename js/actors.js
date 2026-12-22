import * as THREE from 'three';
import { textures } from './world.js';
import { pbr } from './assets.js';
import { buildItem } from './itemart.js';
import { wearOutfit, wearHeadgear, outfitFor } from './wearart.js';
import { makeHuman } from './humans.js';
import { toonFurble } from './toonfurble.js';
import { LOOK } from './look.js';
import { addInk } from './ink.js';
// generated normal + roughness (+AO) from tools/build-textures.mjs, when loaded; repeat set per use
const withSet = (mat, set, rx = 1, ry = rx, ns = 1) => { const p = pbr(set); if (!p) return mat; const rep = (t) => { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(rx, ry); return c; }; mat.normalMap = rep(p.n); mat.normalScale = new THREE.Vector2(ns, ns); mat.roughnessMap = rep(p.r); mat.roughness = 1; return mat; };

const mk = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };
const cap = (r, len, seg = 10) => new THREE.CapsuleGeometry(r, len, 4, seg);
const grp = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); return g; };
const R = (a, b) => a + Math.random() * (b - a);
const pickOf = (a) => a[Math.floor(Math.random() * a.length)];

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// =====================================================================
//  GORN
// =====================================================================
let gornMats = null;
function gMats() {
  if (gornMats) return gornMats;
  const scales = canvasTex(256, 256, (g, s) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 14) for (let x = (y / 14 % 2) * 7; x < s; x += 14) {
      const v = 120 + Math.random() * 80 | 0; g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.ellipse(x + 7, y + 7, 7.5, 7.5, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1.6; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.ellipse(x + 5, y + 5, 2.5, 2, 0, 0, 7); g.fill();
    }
  });
  scales.wrapS = scales.wrapT = THREE.RepeatWrapping;
  const rep = (t, x, y) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(x, y); c.wrapS = c.wrapT = THREE.RepeatWrapping; return c; };
  // generated scute normal/roughness (assets/textures/scales_*) replaces the canvas bump when it loaded
  const gornSet = (m) => { if (!pbr('scales')) return m; m.bumpMap = null; return withSet(m, 'scales', 3, 3, 1.4); };
  gornMats = {
    skin: gornSet(new THREE.MeshStandardMaterial({ color: 0x6f8040, map: scales, bumpMap: scales, bumpScale: 2.6, roughness: 0.44, metalness: 0.08 })),
    belly: gornSet(new THREE.MeshStandardMaterial({ color: 0xb2a965, map: scales, bumpMap: scales, bumpScale: 1.8, roughness: 0.5 })),
    dark: gornSet(new THREE.MeshStandardMaterial({ color: 0x3a4520, map: scales, bumpMap: scales, bumpScale: 2, roughness: 0.6 })),
    eye: new THREE.MeshStandardMaterial({ color: 0xd88a10, emissive: 0xff7a08, emissiveIntensity: 0.9, roughness: 0.08, metalness: 0.0 }),
    pupil: new THREE.MeshBasicMaterial({ color: 0x120a00 }),
    tooth: new THREE.MeshStandardMaterial({ color: 0xe9e1c0, roughness: 0.22, metalness: 0.05 }),
    claw: new THREE.MeshStandardMaterial({ color: 0x2a2a24, roughness: 0.22, metalness: 0.45 }),
    mouth: new THREE.MeshStandardMaterial({ color: 0x5a1010, roughness: 0.3 }),
    gore: new THREE.MeshStandardMaterial({ color: 0x6a0808, roughness: 0.08, metalness: 0.15, emissive: 0x200000, emissiveIntensity: 0.5 }),
    lid: new THREE.MeshStandardMaterial({ color: 0xa9ad7c, roughness: 0.25, transparent: true, opacity: 0.92 }),
    tongue: new THREE.MeshStandardMaterial({ color: 0x7a2038, roughness: 0.25 }),
    scar: new THREE.MeshStandardMaterial({ color: 0xc7a58e, roughness: 0.45 }),
    strap: new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 0.85 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x4a4d52, metalness: 0.9, roughness: 0.45 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd8b24a, metalness: 0.9, roughness: 0.3 }),
    plate: new THREE.MeshStandardMaterial({ color: 0xd8d2c0, metalness: 0.3, roughness: 0.5 }),
    chip: new THREE.MeshBasicMaterial({ color: 0x40ffa0 }),
    bone: new THREE.MeshStandardMaterial({ color: 0xe6dcc0, roughness: 0.55 }),
    rep,
  };
  gornLook(); return gornMats;
}
// the drawn Gronk (cel + TV set): flat lizard green, a sand belly and dark plates with a few brushed scale marks instead of the photographed hide. Swapped with the look (pause menu); classic keeps its maps
let gornKit = null;
function gornLook() {
  const M = gornMats, on = LOOK.value > 0.5; if (M.drawn === on) return; M.drawn = on; const hide = ['skin', 'belly', 'dark'];
  if (!gornKit) { gornKit = { old: Object.fromEntries(hide.map(k => [k, { color: M[k].color.clone(), map: M[k].map, bumpMap: M[k].bumpMap, normalMap: M[k].normalMap, roughnessMap: M[k].roughnessMap, aoMap: M[k].aoMap, roughness: M[k].roughness }])) };
    const marks = canvasTex(256, 256, (g, s) => { g.fillStyle = '#fff'; g.fillRect(0, 0, s, s); g.strokeStyle = 'rgba(28,44,30,0.62)'; g.lineCap = 'round';   // crescents in little groups of three: how a cartoonist says "scales"
      for (const [x, y] of [[40, 50], [168, 34], [104, 128], [214, 150], [38, 196], [150, 218]]) for (const [dx, dy, r] of [[0, 0, 15], [25, 5, 13], [11, 20, 12]]) { g.lineWidth = 5; g.beginPath(); g.arc(x + dx, y + dy, r, 0.25, Math.PI - 0.25); g.stroke(); } });
    marks.wrapS = marks.wrapT = THREE.RepeatWrapping; gornKit.marks = { skin: M.rep(marks, 3, 2), belly: null, dark: null }; }
  const C = { skin: 0x3d7a2c, belly: 0xd8b25c, dark: 0x174a3a };
  for (const k of hide) { const m = M[k], o = gornKit.old[k]; if (on) { m.color.set(C[k]); m.map = gornKit.marks[k]; m.bumpMap = m.normalMap = m.roughnessMap = m.aoMap = null; m.roughness = 0.9; } else { m.color.copy(o.color); for (const q of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'aoMap', 'roughness']) m[q] = o[q]; } m.needsUpdate = true; }
  M.tooth.color.set(on ? 0xfff6da : 0xe9e1c0); M.eye.color.set(on ? 0xffd21c : 0xd88a10); M.eye.emissive.set(on ? 0xd89a00 : 0xff7a08);
}

export function makeGorn() {
  const M = gMats(), eyeM = M.eye.clone();
  const g = new THREE.Group();
  const body = grp(); g.add(body);
  // pelvis & torso
  const pelvis = mk(cap(0.34, 0.25), M.dark, 0, 1.12, 0); pelvis.scale.set(1.2, 1, 0.95); body.add(pelvis);
  const torso = grp(0, 1.25, 0.02); torso.rotation.x = 0.5; body.add(torso);
  const chest = mk(cap(0.38, 0.55), M.skin, 0, 0.45, 0); chest.scale.set(1.18, 1, 0.9); torso.add(chest);
  for (let i = 0; i < 6; i++) { const p = mk(new THREE.SphereGeometry(0.28, 10, 6), M.belly, 0, 0.12 + i * 0.12, 0.3); p.scale.set(1.15, 0.28, 0.5); torso.add(p); }
  // back plates / spines
  for (let i = 0; i < 9; i++) { const sp = mk(new THREE.ConeGeometry(0.06 - i * 0.003, 0.2 + (i % 2) * 0.06, 5), M.dark, 0, 0.08 + i * 0.11, -0.3); sp.rotation.x = -0.9; torso.add(sp); }
  // gore on chest
  const bl = mk(new THREE.SphereGeometry(0.2, 8, 6), M.gore, 0.1, 0.5, 0.33); bl.scale.set(1, 1.2, 0.3); torso.add(bl);
  // neck + head
  const neck = grp(0, 0.95, 0.12); torso.add(neck); neck.rotation.x = -0.6;
  neck.add(mk(cap(0.17, 0.2), M.skin, 0, 0.12, 0.02));
  const head = grp(0, 0.34, 0.06); neck.add(head);
  const skull = mk(new THREE.SphereGeometry(0.34, 16, 12), M.skin, 0, 0.04, 0.05); skull.scale.set(0.95, 0.78, 1.15); head.add(skull);
  const snout = mk(new THREE.SphereGeometry(0.25, 14, 10), M.skin, 0, -0.07, 0.36); snout.scale.set(0.85, 0.55, 1.25); head.add(snout);
  const nose = mk(new THREE.SphereGeometry(0.12, 8, 6), M.dark, 0, -0.04, 0.68); nose.scale.set(1.1, 0.6, 0.7); head.add(nose);
  for (const sx of [-1, 1]) {
    head.add(mk(new THREE.SphereGeometry(0.025, 6, 4), M.pupil, sx * 0.05, -0.02, 0.77));
    // compound eyes on the sides
    const eye = mk(new THREE.SphereGeometry(0.075, 16, 12), eyeM, sx * 0.235, 0.15, 0.27); eye.scale.set(1.35, 1.5, 1.35); head.add(eye);
    const slit = mk(new THREE.SphereGeometry(0.04, 10, 8), M.pupil, sx * 0.262, 0.15, 0.352); slit.scale.set(0.38, 1.9, 0.6); head.add(slit);
    const lid = mk(new THREE.SphereGeometry(0.085, 12, 8, 0, Math.PI * 2, 0, 1.2), M.dark, sx * 0.235, 0.165, 0.265); lid.scale.set(1.4, 1.4, 1.42); lid.rotation.z = -sx * 0.5; head.add(lid);
    const brow = mk(cap(0.06, 0.3, 6), M.dark, sx * 0.21, 0.285, 0.33); brow.rotation.set(0, 0, Math.PI / 2 + sx * 0.42); brow.rotation.order = 'XYZ'; head.add(brow);
    for (let i = 0; i < 3; i++) { const cs = mk(new THREE.ConeGeometry(0.035, 0.16, 5), M.dark, sx * (0.28 - i * 0.02), -0.12 - i * 0.05, 0.02 - i * 0.07); cs.rotation.z = -sx * 1.2; head.add(cs); }
  }
  // crest
  for (let i = 0; i < 6; i++) { const c = mk(new THREE.ConeGeometry(0.045, 0.2 - i * 0.015, 5), M.dark, 0, 0.3 - i * 0.03, 0.2 - i * 0.12); c.rotation.x = -0.5 - i * 0.12; head.add(c); }
  // jaw
  const jaw = grp(0, -0.14, 0.15); head.add(jaw);
  const lower = mk(new THREE.SphereGeometry(0.2, 12, 8), M.skin, 0, -0.04, 0.22); lower.scale.set(0.95, 0.38, 1.4); jaw.add(lower);
  jaw.add(mk(new THREE.SphereGeometry(0.17, 10, 6), M.mouth, 0, 0.015, 0.2)).scale.set(0.9, 0.18, 1.2);
  for (let i = 0; i < 7; i++) for (const sx of [-1, 1]) {
    const z = 0.02 + i * 0.075, x = sx * (0.14 - i * 0.008);
    const tl = mk(new THREE.ConeGeometry(0.018, 0.06 + (i % 2) * 0.03, 4), M.tooth, x, 0.04, z); jaw.add(tl);
    const tu = mk(new THREE.ConeGeometry(0.018, 0.07 + (i % 2) * 0.02, 4), M.tooth, x * 1.05, -0.02 + 0.0, z + 0.12 + 0.0); tu.rotation.x = Math.PI; tu.position.y = 0.0; head.add(tu); tu.position.set(x * 1.05, -0.18, z + 0.28 - 0.1);
  }
  const jawBlood = mk(new THREE.SphereGeometry(0.1, 8, 6), M.gore, 0, -0.03, 0.5); jawBlood.scale.set(1.2, 0.3, 0.8); jaw.add(jawBlood);
  // arms
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = grp(sx * 0.58, 0.78, 0.0); torso.add(sh);
    sh.add(mk(new THREE.SphereGeometry(0.17, 10, 8), M.skin));
    const up = mk(cap(0.105, 0.38), M.skin, 0, -0.28, 0); sh.add(up);
    const el = grp(0, -0.52, 0); sh.add(el);
    const fo = mk(cap(0.09, 0.36), M.skin, 0, -0.26, 0); el.add(fo);
    const hand = grp(0, -0.52, 0.02); el.add(hand);
    const palm = mk(new THREE.BoxGeometry(0.17, 0.12, 0.1), M.dark); hand.add(palm);
    for (let i = -1; i <= 1; i++) {
      const f = mk(cap(0.022, 0.12, 5), M.dark, i * 0.055, -0.14, 0.02); hand.add(f);
      const cl = mk(new THREE.ConeGeometry(0.025, 0.14, 5), M.claw, i * 0.055, -0.28, 0.04); cl.rotation.x = Math.PI + 0.35; hand.add(cl);
    }
    const th = mk(new THREE.ConeGeometry(0.025, 0.12, 5), M.claw, sx * -0.1, -0.06, 0.06); th.rotation.z = sx * 1.0; hand.add(th);
    if (sx > 0) { const gr = mk(new THREE.SphereGeometry(0.08, 8, 6), M.gore, 0, -0.18, 0.05); gr.scale.set(1.4, 1, 0.8); hand.add(gr); }
    sh.rotation.x = -0.25; arms.push({ sh, el });
  }
  // digitigrade legs
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = grp(sx * 0.34, 1.08, 0); body.add(hip);
    hip.add(mk(new THREE.SphereGeometry(0.2, 10, 8), M.skin));
    const thigh = mk(cap(0.17, 0.32), M.skin, 0, -0.28, 0.03); hip.add(thigh);
    const knee = grp(0, -0.54, 0.06); hip.add(knee);
    knee.add(mk(new THREE.SphereGeometry(0.12, 8, 6), M.dark));
    const shin = mk(cap(0.12, 0.38), M.skin, 0, -0.27, 0); knee.add(shin);
    const ankle = grp(0, -0.55, 0); knee.add(ankle);
    const foot = mk(cap(0.09, 0.26), M.dark, 0, -0.02, 0.17); foot.rotation.x = Math.PI / 2; ankle.add(foot);
    for (let i = -1; i <= 1; i++) { const toe = mk(cap(0.04, 0.16, 5), M.dark, i * 0.09, -0.03, 0.4); toe.rotation.x = Math.PI / 2; ankle.add(toe); const c = mk(new THREE.ConeGeometry(0.035, 0.12, 5), M.claw, i * 0.09, -0.03, 0.55); c.rotation.x = Math.PI / 2; ankle.add(c); }
    legs.push({ hip, knee, ankle, sx });
  }
  // tail
  const tailRoot = grp(0, 1.05, -0.25); body.add(tailRoot); tailRoot.rotation.x = 0.0;
  const tail = []; let prev = tailRoot;
  for (let i = 0; i < 7; i++) {
    const r = 0.25 - i * 0.032, len = 0.32;
    const geo = new THREE.CylinderGeometry(r * 0.85, r, len, 8); geo.rotateX(Math.PI / 2);
    const seg = grp(0, 0, i ? -len : 0); const m = mk(geo, i % 2 ? M.skin : M.dark, 0, 0, -len / 2); seg.add(m);
    if (i < 6) { const sp = mk(new THREE.ConeGeometry(0.04, 0.15, 4), M.dark, 0, r, -len / 2); seg.add(sp); }
    seg.rotation.x = i === 0 ? 0.35 : -0.05; prev.add(seg); prev = seg; tail.push(seg);
  }
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.9, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.02; blob.scale.set(1, 1.3, 1); g.add(blob);
  // ---- polish: nictitating lids, forked tongue, osteoderms, old scars, a trophy bandolier and a broken shackle ----
  const lids = [];
  for (const sx of [-1, 1]) { const nl = mk(new THREE.SphereGeometry(0.081, 12, 8), M.lid, sx * 0.235, 0.15, 0.272); nl.scale.set(1.37, 0.03, 1.37); nl.castShadow = false; head.add(nl); lids.push(nl); }
  const tongue = grp(0, 0.03, 0.3); jaw.add(tongue);
  { const base = mk(cap(0.014, 0.2, 5), M.tongue, 0, 0, 0.1); base.rotation.x = Math.PI / 2; base.scale.set(1.6, 1, 0.6); tongue.add(base);
    for (const sx of [-1, 1]) { const tip = mk(new THREE.ConeGeometry(0.01, 0.1, 5), M.tongue, sx * 0.018, 0, 0.26); tip.rotation.set(Math.PI / 2, 0, -sx * 0.25); tongue.add(tip); } tongue.scale.z = 0.05; }
  { const spots = []; for (const sx of [-1, 1]) for (const [x, n] of [[0.11, 7], [0.23, 6], [0.34, 4]]) for (let i = 0; i < n; i++) spots.push([sx * x, 0.16 + i * 0.105 + (x > 0.3 ? 0.2 : 0), -Math.sqrt(Math.max(0.05, 1 - (x / 0.47) ** 2)) * 0.345, 0.8 + ((i * 7 + x * 40) % 5) * 0.09]);
    for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) spots.push([sx * (0.52 + (i % 2) * 0.07), 0.86 + (i % 3) * 0.045, -0.06 + i * 0.035, 1.1]);
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 6, 4), M.dark, spots.length), d = new THREE.Object3D();
    spots.forEach(([x, y, z, sc], i) => { d.position.set(x, y, z); d.scale.set(sc, sc * 0.7, sc * 0.8); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.castShadow = true; torso.add(im); }
  for (const [x, y, z, len, rz] of [[-0.14, 0.62, 0.345, 0.3, 0.7], [-0.1, 0.56, 0.35, 0.24, 0.7], [-0.18, 0.67, 0.335, 0.2, 0.7]]) { const sc = mk(new THREE.BoxGeometry(len, 0.014, 0.014), M.scar, x, y, z); sc.rotation.z = rz; sc.castShadow = false; torso.add(sc); }
  { const sc = mk(new THREE.BoxGeometry(0.2, 0.012, 0.012), M.scar, 0.13, 0.02, 0.5); sc.rotation.set(0.25, 0.45, 0.5); sc.castShadow = false; head.add(sc); }
  const strap = mk(new THREE.TorusGeometry(0.425, 0.028, 5, 26), M.strap, 0, 0.47, 0.0); strap.scale.set(1.17, 1.0, 1.25); strap.rotation.order = 'ZXY'; strap.rotation.set(Math.PI / 2, 0, 0.62); torso.add(strap);
  { const on = (th, m, dz = 0.03) => { m.position.set(Math.cos(th) * 0.425, Math.sin(th) * 0.425, 0); m.rotation.z = th - Math.PI / 2; m.position.z += 0; m.translateY(dz); strap.add(m); return m; };
    for (let i = 0; i < 3; i++) { const pl = on(1.25 + i * 0.3, new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.012, 0.03), M.plate)); pl.rotation.x = (i - 1) * 0.15; }   // name plates of people it has met
    on(2.25, new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, 0.07), M.chip)); on(2.25, new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.01, 0.09), M.iron), 0.025);
    for (let i = 0; i < 5; i++) { const th = 0.25 + i * 0.16, t = on(th, new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.075, 5), M.bone), 0.04); t.rotation.x = Math.PI / 2; t.translateY(0.04); }
    on(Math.PI / 2 + 0.05, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.02, 10), M.brass), 0.035); }
  { const el = arms[0].el, cuff = mk(new THREE.TorusGeometry(0.1, 0.022, 6, 14), M.iron, 0, -0.4, 0); cuff.rotation.x = Math.PI / 2; el.add(cuff);
    for (let i = 0; i < 3; i++) { const l = mk(new THREE.TorusGeometry(0.03, 0.008, 5, 10), M.iron, 0.1 + i * 0.012, -0.44 - i * 0.05, 0); l.rotation.y = i % 2 ? Math.PI / 2 : 0; el.add(l); } }
  g.userData = { body, torso, head, jaw, arms, legs, tail, neck, chest, lids, tongue, eyeM, lookY: 0, seed: Math.random() * 10 };
  g.scale.setScalar(1.22);
  return g;
}

// ex: { stunned, look (yaw to the quarry relative to the body, radians), attacking }
export function animateGorn(g, speed, t, roaring, ex = {}) {
  if (gornMats && gornMats.drawn !== LOOK.value > 0.5) gornLook();
  const u = g.userData; const f = Math.min(1, speed / 3), st = !!ex.stunned;
  const ph = t * (2.3 + speed * 1.15);
  for (const L of u.legs) {
    const s = Math.sin(ph + (L.sx > 0 ? 0 : Math.PI)), c = Math.cos(ph + (L.sx > 0 ? 0 : Math.PI));
    L.hip.rotation.x = 0.45 + s * 0.6 * f;
    L.knee.rotation.x = -0.95 + Math.max(0, -c) * 0.7 * f;
    L.ankle.rotation.x = 0.55 - s * 0.35 * f;
  }
  u.arms.forEach((a, i) => {
    const s = Math.sin(ph + (i ? Math.PI : 0));
    a.sh.rotation.x = -0.25 - s * 0.45 * f + (st ? 0.2 : 0); a.sh.rotation.z = (i ? -1 : 1) * (0.12 + (roaring ? 0.7 : 0));
    a.el.rotation.x = -0.6 - (roaring ? 0.5 : 0) - Math.max(0, s) * 0.4 * f + (st ? 0.4 : 0);
  });
  u.body.position.y = Math.abs(Math.sin(ph)) * 0.07 * f;
  u.body.rotation.z = Math.sin(ph) * 0.04 * f;
  u.torso.rotation.x = 0.5 + Math.sin(t * 1.6) * 0.02 + (roaring ? -0.3 : 0) + f * 0.1;
  u.torso.rotation.y = Math.sin(ph) * 0.1 * f;
  // breathing: slow at rest, heaving after a run
  if (u.chest) { const br = Math.sin(t * (1.7 + f * 2.2) + u.seed) * (0.02 + f * 0.015); u.chest.scale.set(1.18 * (1 + br), 1, 0.9 * (1 + br * 1.6)); }
  // tail: lazy sway, a hard lash when it roars or strikes
  const lash = roaring || ex.attacking ? 1 : 0;
  u.tail.forEach((s, i) => { s.rotation.y = Math.sin(t * 2.2 * (0.6 + f) - i * 0.7) * (0.16 + i * 0.035) * (0.6 + f) + lash * Math.sin(t * 11 - i * 0.9) * (0.12 + i * 0.05); if (i) s.rotation.x = -0.05 + (st ? -0.06 : Math.sin(t * 1.3 - i * 0.5) * 0.03); });
  // head: idle scanning, or locked on to the quarry
  const want = st ? 0 : ex.look !== undefined ? Math.max(-0.95, Math.min(0.95, ex.look)) - u.torso.rotation.y : Math.sin(t * 0.9) * 0.3 * (1 - f * 0.7);
  u.lookY += (want - u.lookY) * 0.12; u.head.rotation.y = u.lookY * 0.65; u.neck.rotation.y = u.lookY * 0.35;
  u.head.rotation.x = st ? 0.4 : roaring ? -0.35 : Math.sin(t * 1.3) * 0.04; u.head.rotation.z = st ? 0.22 : Math.sin(t * 0.7 + u.seed) * 0.04;
  u.jaw.rotation.x = st ? 0.32 : roaring ? 0.65 + Math.sin(t * 28) * 0.05 : 0.04 + Math.max(0, Math.sin(t * 1.5)) * 0.06;
  // nictitating lids: each eye blinks on its own clock; half shut when stunned
  if (u.lids) u.lids.forEach((l, i) => { const b = (t * 0.23 + u.seed + i * 0.37) % 1, k = st ? 0.62 : b > 0.955 ? Math.sin((b - 0.955) / 0.045 * Math.PI) : 0; l.scale.y = 0.03 + 1.5 * k; l.position.y = 0.15 + 0.1 * (1 - k); l.visible = k > 0.01; });
  // tongue: quick tasting flicks, lolling when stunned
  if (u.tongue) { const b = (t * 0.31 + u.seed * 0.5) % 1, fl = st ? 0.8 : roaring ? 0.4 : b > 0.9 ? Math.abs(Math.sin((b - 0.9) * 10 * Math.PI * 2)) : 0; u.tongue.scale.z = 0.05 + fl * 0.95; u.tongue.rotation.x = st ? 0.5 : Math.sin(t * 40) * 0.08 * fl; u.tongue.rotation.y = st ? 0.3 : 0; }
  if (u.eyeM) u.eyeM.emissiveIntensity = st ? (Math.sin(t * 37) > 0.2 ? 0.25 : 0.04) : 0.55 + (roaring ? 0.6 : 0);
}

// =====================================================================
//  CREW
// =====================================================================
const SKINS = [0xf0c8a0, 0xd9a77a, 0xb27e57, 0x8a5a3a, 0x5b3a26, 0xf2d3b8];
const HAIRS = [0x15100c, 0x3a2414, 0x7a4a22, 0xb08a3a, 0xc8c0b0, 0x6a2a1a];
function hex(c) { return '#' + new THREE.Color(c).getHexString(); }

function headTex(o) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = hex(o.skin); g.fillRect(0, 0, w, h);
    // skin variation
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,200,170' : '90,50,30'},0.04)`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    // face centred at u=0.25 (front of a three.js sphere)
    const fx = 128, fy = 132;
    // cheek blush / shadow
    const sh = g.createRadialGradient(fx, fy + 20, 5, fx, fy + 20, 70); sh.addColorStop(0, 'rgba(200,100,90,0.12)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(fx - 80, fy - 50, 160, 160);
    // nose
    const ns = g.createLinearGradient(fx - 8, 0, fx + 8, 0); ns.addColorStop(0, 'rgba(60,30,20,0.0)'); ns.addColorStop(0.5, 'rgba(255,230,210,0.12)'); ns.addColorStop(1, 'rgba(60,30,20,0.22)'); g.fillStyle = ns; g.fillRect(fx - 9, fy - 8, 18, 38);
    g.fillStyle = 'rgba(40,15,10,0.55)'; g.beginPath(); g.ellipse(fx - 5, fy + 31, 2.6, 1.8, 0, 0, 7); g.ellipse(fx + 5, fy + 31, 2.6, 1.8, 0, 0, 7); g.fill();
    // eyes
    for (const sx of [-1, 1]) {
      const ex = fx + sx * 27, ey = fy;
      g.fillStyle = 'rgba(70,30,20,0.18)'; g.beginPath(); g.ellipse(ex, ey - 2, 17, 10, 0, 0, 7); g.fill();
      g.fillStyle = '#f3efe8'; g.beginPath(); g.ellipse(ex, ey, 12, 6.4, 0, 0, 7); g.fill();
      g.fillStyle = hex(o.eye); g.beginPath(); g.arc(ex + sx * -1, ey, 5.2, 0, 7); g.fill();
      g.fillStyle = '#0a0806'; g.beginPath(); g.arc(ex + sx * -1, ey, 2.6, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(ex - 2, ey - 2, 1.4, 0, 7); g.fill();
      g.strokeStyle = 'rgba(20,10,8,0.85)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(ex, ey, 12, 6.4, 0, Math.PI, 0); g.stroke();
      // brow
      g.strokeStyle = hex(o.brow); g.lineWidth = o.vulcan ? 4 : 4.5; g.lineCap = 'round'; g.beginPath();
      if (o.vulcan) { g.moveTo(ex - sx * 13, ey - 11); g.quadraticCurveTo(ex, ey - 19, ex + sx * 15, ey - 22); } else { g.moveTo(ex - sx * 12, ey - 13); g.quadraticCurveTo(ex, ey - 18, ex + sx * 13, ey - 14); }
      g.stroke();
    }
    // mouth
    const my = fy + 52; g.fillStyle = 'rgba(140,60,55,0.9)'; g.beginPath(); g.ellipse(fx, my + 1, 15, 3.6, 0, 0, Math.PI); g.fill();
    g.strokeStyle = 'rgba(60,20,18,0.9)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(fx - 15, my); g.quadraticCurveTo(fx, my + (o.scared ? -4 : 2), fx + 15, my); g.stroke();
    if (o.scared) { g.fillStyle = '#2a0d0b'; g.beginPath(); g.ellipse(fx, my + 6, 8, 6, 0, 0, 7); g.fill(); }
    if (o.blood) { g.fillStyle = 'rgba(100,5,5,0.8)'; g.beginPath(); g.ellipse(fx + 20, fy + 40, 16, 22, 0.4, 0, 7); g.fill(); g.fillRect(fx + 10, fy + 55, 5, 40); }
    // hair on top + back of head
    if (o.hair !== 'bald') {
      g.fillStyle = hex(o.hairCol);
      g.fillRect(0, 0, w, o.hair === 'long' ? 62 : 52);
      // forehead hairline curve at front
      g.beginPath(); g.ellipse(fx, 56, 70, 24, 0, 0, Math.PI); g.fill();
      g.fillRect(w * 0.5, 0, w * 0.5, o.hair === 'long' ? 236 : 150);   // back half
      g.fillRect(0, 0, 50, o.hair === 'long' ? 200 : 100); g.fillRect(w - 50, 0, 50, o.hair === 'long' ? 200 : 100);
      for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.15})`; g.fillRect(Math.random() * w, Math.random() * 200, 1, 8); }
    }
  });
}

const fabricTex = () => canvasTex(128, 128, (g, s) => {
  g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, s, s);
  g.fillStyle = 'rgba(0,0,0,0.07)'; for (let i = 0; i < s; i += 3) { g.fillRect(i, 0, 1, s); g.fillRect(0, i, s, 1); }
});
let fab = null;

export function makeCrew(color = 0xb02a20, dead = false, tone = null, opts = {}) {
  fab = fab || fabricTex();
  const species = opts.species || (dead ? 'human' : (Math.random() < 0.12 ? 'vulcan' : Math.random() < 0.12 ? 'andorian' : 'human'));
  const skin = species === 'andorian' ? 0x7f9ed6 : species === 'vulcan' ? 0xd8c090 : pickOf(SKINS);
  const hairCol = pickOf(HAIRS);
  const hair = species === 'vulcan' ? 'bowl' : pickOf(['short', 'short', 'long', 'bald', 'short']);
  const brow = species === 'andorian' ? 0xc8c8d8 : 0x2a1a10;
  const o = { skin, hair, hairCol: species === 'andorian' ? 0xe0e0ee : (species === 'vulcan' ? 0x15100c : hairCol), brow, eye: pickOf([0x3a2a1a, 0x2a4a7a, 0x3a6a3a, 0x5a4a2a]), vulcan: species === 'vulcan', scared: dead, blood: dead };
  const cloth = new THREE.MeshStandardMaterial({ color, map: fab, roughness: 0.85 });
  const black = new THREE.MeshStandardMaterial({ color: 0x15151a, map: fab, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8b24a, metalness: 0.8, roughness: 0.25 });
  const skinM = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.65 });
  const headM = new THREE.MeshStandardMaterial({ map: headTex(o), roughness: 0.6 });
  const hairM = new THREE.MeshStandardMaterial({ color: o.hairCol, roughness: 0.9 });
  const bloodM = new THREE.MeshStandardMaterial({ color: 0x5a0707, roughness: 0.12 });
  const g = new THREE.Group(); const body = grp(); g.add(body);
  const torso = grp(0, 1.02, 0); body.add(torso);
  const chest = mk(cap(0.15, 0.28), cloth, 0, 0.26, 0); chest.scale.set(1.25, 1, 0.78); torso.add(chest);
  const waist = mk(cap(0.13, 0.12), black, 0, -0.02, 0); waist.scale.set(1.2, 1, 0.8); torso.add(waist);
  const belt = mk(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 14), black, 0, 0.0, 0); belt.scale.set(1.2, 1, 0.8); torso.add(belt);
  torso.add(mk(new THREE.BoxGeometry(0.34, 0.04, 0.2), black, 0, 0.5, 0)).scale.set(1, 1, 1);
  const badge = mk(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 8), gold, 0.1, 0.38, 0.115); badge.rotation.x = Math.PI / 2; torso.add(badge);
  const neck = mk(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 10), skinM, 0, 0.58, 0); torso.add(neck);
  const collar = mk(new THREE.CylinderGeometry(0.075, 0.09, 0.05, 12), black, 0, 0.53, 0); torso.add(collar);
  // head
  const head = grp(0, 0.74, 0); torso.add(head);
  const skull = mk(new THREE.SphereGeometry(0.115, 24, 18), headM, 0, 0, 0); skull.scale.set(0.9, 1.12, 1.0); head.add(skull);
  const jawm = mk(new THREE.SphereGeometry(0.09, 12, 8), skinM, 0, -0.07, 0.03); jawm.scale.set(0.95, 0.8, 0.9); head.add(jawm);
  const noseM = mk(new THREE.ConeGeometry(0.018, 0.045, 6), skinM, 0, -0.01, 0.12); noseM.rotation.x = Math.PI / 2 * 0.85; head.add(noseM);
  for (const sx of [-1, 1]) {
    const ear = species === 'vulcan' ? mk(new THREE.ConeGeometry(0.025, 0.1, 6), skinM, sx * 0.105, 0.03, 0) : mk(new THREE.SphereGeometry(0.025, 8, 6), skinM, sx * 0.105, 0, 0);
    if (species === 'vulcan') ear.rotation.z = -sx * 0.5 + (sx > 0 ? -1 : 1) * 0.0;
    head.add(ear);
    if (species === 'andorian') { const ant = mk(cap(0.008, 0.16, 4), new THREE.MeshStandardMaterial({ color: 0xdfe6f5, roughness: 0.4 }), sx * 0.05, 0.19, 0.0); ant.rotation.z = -sx * 0.35; ant.rotation.x = -0.25; head.add(ant); }
  }
  if (o.hair === 'long' || o.hair === 'short' || o.hair === 'bowl') {
    const cp = mk(new THREE.SphereGeometry(0.122, 20, 12, 0, Math.PI * 2, 0, o.hair === 'bowl' ? 1.45 : 1.18), hairM, 0, 0.01, -0.005); cp.scale.set(0.93, 1.12, 1.03); cp.rotation.x = -0.18; cp.castShadow = false; head.add(cp);
    if (o.hair === 'long') { const bk = mk(cap(0.07, 0.14, 8), hairM, 0, -0.1, -0.075); bk.scale.set(1.5, 1, 0.7); head.add(bk); }
  }
  // arms
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = grp(sx * 0.215, 0.46, 0); torso.add(sh);
    sh.add(mk(new THREE.SphereGeometry(0.06, 10, 8), cloth));
    sh.add(mk(cap(0.05, 0.2), cloth, 0, -0.16, 0));
    const el = grp(0, -0.3, 0); sh.add(el);
    el.add(mk(cap(0.043, 0.18), cloth, 0, -0.12, 0));
    el.add(mk(new THREE.CylinderGeometry(0.047, 0.047, 0.03, 10), gold, 0, -0.22, 0));
    el.add(mk(new THREE.SphereGeometry(0.04, 8, 6), skinM, 0, -0.27, 0.0));
    sh.rotation.z = sx * 0.08; el.rotation.x = -0.15; arms.push({ sh, el });
  }
  // legs
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = grp(sx * 0.085, 0.95, 0); body.add(hip);
    hip.add(mk(cap(0.08, 0.3), black, 0, -0.24, 0));
    const knee = grp(0, -0.45, 0); hip.add(knee);
    knee.add(mk(cap(0.065, 0.32), black, 0, -0.2, 0));
    const boot = mk(new THREE.BoxGeometry(0.1, 0.09, 0.24), new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.35 }), 0, -0.42, 0.04); knee.add(boot);
    legs.push({ hip, knee });
  }
  if (!dead) { const bs = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })); bs.rotation.x = -Math.PI / 2; bs.position.y = 0.02; g.add(bs); }
  g.userData = { head, torso, arms, legs, body, dead, holo: false };
  if (dead) {
    // lying on back, limbs splayed, wounds
    body.rotation.x = -Math.PI / 2; body.position.set(0, 0.16, 0.85); body.rotation.z = R(-0.5, 0.5);
    head.rotation.set(0.1, R(-0.6, 0.6), R(-0.3, 0.3));
    arms[0].sh.rotation.z = -1.1; arms[0].sh.rotation.x = R(-0.3, 0.3); arms[1].sh.rotation.z = 0.6; arms[1].el.rotation.x = -1.4;
    legs[0].hip.rotation.z = -0.2; legs[1].hip.rotation.z = 0.3; legs[1].knee.rotation.x = 0.5;
    for (const [x, y, z, sx, sy] of [[0.04, 0.3, 0.115, 1.4, 1.8], [-0.07, 0.15, 0.1, 1.0, 1.0], [0.12, 0.45, 0.1, 0.8, 0.8]]) { const w = mk(new THREE.SphereGeometry(0.06, 10, 8), bloodM, x, y, z); w.scale.set(sx, sy, 0.35); torso.add(w); }
    const gash = mk(new THREE.BoxGeometry(0.2, 0.012, 0.01), black, 0.0, 0.3, 0.125); gash.rotation.z = 0.5; torso.add(gash);
    if (Math.random() < 0.7) { // missing leg, torn off and lying nearby
      const L = legs[1]; body.remove(L.hip);
      const stump = mk(new THREE.SphereGeometry(0.075, 10, 8), bloodM, 0.085, 0.95, 0); stump.scale.set(1, 0.5, 1); body.add(stump);
      L.hip.position.set(0.9, 0.09, 0.4); L.hip.rotation.set(0, 0.6, Math.PI / 2); L.hip.rotation.z = Math.PI / 2; L.knee.rotation.x = 0.3; g.add(L.hip);
      const end = mk(new THREE.SphereGeometry(0.07, 8, 6), bloodM, 0, 0.02, 0); end.scale.set(1, 0.5, 1); L.hip.add(end);
    }
  }
  return g;
}

export function animateCrew(g, t) {
  const u = g.userData; if (u.dead) return;
  const s = Math.sin(t * 1.6);
  u.torso.scale.set(1 + s * 0.006, 1 + s * 0.012, 1 + s * 0.006);
  u.head.rotation.y = Math.sin(t * 0.5 + g.id) * 0.25; u.head.rotation.x = Math.sin(t * 0.7) * 0.04;
  u.arms.forEach((a, i) => { a.sh.rotation.x = Math.sin(t * 0.9 + i * 2) * 0.03; });
  if (u.holo) { u.holoMat.opacity = 0.55 + Math.sin(t * 40) * 0.06 + (Math.random() < 0.02 ? -0.3 : 0); u.scan.offset.y = -t * 0.4; }
}

// translucent medical hologram
export function makeHologram() {
  const g = makeCrew(0x2aa0d8, false, null, { species: 'human' });
  const scan = canvasTex(8, 64, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, 0, w, h / 3); }, false);
  scan.wrapS = scan.wrapT = THREE.RepeatWrapping; scan.repeat.set(1, 30);
  const hm = new THREE.MeshBasicMaterial({ color: 0x6ad8ff, transparent: true, opacity: 0.6, alphaMap: scan, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  g.traverse(o => { if (o.isMesh) { o.material = hm; o.castShadow = false; } });
  g.userData.holo = true; g.userData.holoMat = hm; g.userData.scan = scan;
  return g;
}

// =====================================================================
//  TRIBBLE (shell fur)
// =====================================================================
let furTex = null;
export function makeTribble() {
  if (!furTex) { furTex = canvasTex(128, 128, (g, s) => { g.clearRect(0, 0, s, s); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${0.5 + Math.random() * 0.5})`; g.fillRect(Math.random() * s, Math.random() * s, 1.5, 1.5); } }, false); furTex.wrapS = furTex.wrapT = THREE.RepeatWrapping; furTex.repeat.set(3, 3); }
  const base = pickOf([0x8a6a4a, 0xb09070, 0x555048, 0xc8b8a0, 0x7a5a3a]);
  const col = new THREE.Color(base);
  const g = new THREE.Group(); const fur = new THREE.Group(); g.add(fur);
  const core = mk(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.55), roughness: 1 })); fur.add(core);
  for (let i = 1; i <= 9; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.2 + i * 0.012, 14, 10), new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.7 + i * 0.05), alphaMap: furTex, transparent: true, opacity: 0.9 - i * 0.07, roughness: 1, depthWrite: false }));
    fur.add(m);
  }
  for (const o of fur.children) Object.defineProperty(o.material, 'visible', { get: () => !(LOOK.value > 0), set() {} });   // the drawn look has its own (js/toonfurble.js)
  fur.add(toonFurble(base));
  fur.scale.set(1, 0.85, 1.15); fur.position.y = 0.2;
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.26, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.015; g.add(blob);
  g.userData.body = fur;
  return g;
}

// =====================================================================
//  ITEMS
// =====================================================================
const ITEM_ART = { chip: [5, 0x40ffa0, 0.42, 0.14], battery: [1.9, 0x40c8ff, 0.3, 0.12], medkit: [1.35, 0xff6060, 0.32, 0.08] };   // [scale, halo colour, halo radius, halo opacity]: pickups are drawn bigger than life
// the bubble round a pickup: a faint fill, and in the drawn look a bright ring round it with one flat glint
let haloGeo = null; const haloMats = {};
const haloMat = (color, opacity) => haloMats[color] ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(color) }, o: { value: opacity }, uCel: LOOK },
  vertexShader: 'varying vec3 vN, vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
  fragmentShader: `uniform vec3 c; uniform float o, uCel; varying vec3 vN, vV; void main(){ vec3 n = normalize(vN), v = normalize(vV); float f = dot(n, v), w = max(fwidth(f), 0.01), ring = smoothstep(0.34 + w, 0.34 - w, f);
    float h = dot(n, normalize(v + vec3(-0.75, 0.85, 0.0))), g = smoothstep(0.965, 0.975, h) * (1.0 - ring);
    gl_FragColor = vec4(mix(c, vec3(1.0), uCel * g * 0.8), mix(o, max(o * 0.9, max(ring * 0.8, g * 0.7)), uCel));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
export function makeItem(kind) {
  const g = new THREE.Group();
  const art = ITEM_ART[kind]; let body = null;
  if (art) { try { body = buildItem(kind, { frame: 'base', scale: art[0] }); } catch (e) { console.warn('itemart', kind, e); } }
  if (body) {   // js/itemart.js models (falls back to the old boxes below if a kind has no model)
    body.position.y = -body.userData.size[1] * art[0] / 2; g.add(body);
    g.add(new THREE.Mesh(haloGeo ??= new THREE.SphereGeometry(1, 28, 18), haloMat(art[1], art[3]))); g.children[g.children.length - 1].scale.setScalar(art[2]);
    g.position.y = 0.9; return g;
  }
  if (kind === 'chip') {
    const pcb = canvasTex(128, 128, (c, s) => { c.fillStyle = '#0c3b2a'; c.fillRect(0, 0, s, s); c.strokeStyle = '#d8b24a'; c.lineWidth = 2; for (let i = 0; i < 14; i++) { c.beginPath(); c.moveTo(Math.random() * s, Math.random() * s); c.lineTo(Math.random() * s, Math.random() * s); c.stroke(); } c.fillStyle = '#40ffa0'; c.fillRect(48, 48, 32, 32); });
    g.add(mk(new THREE.BoxGeometry(0.34, 0.04, 0.34), new THREE.MeshStandardMaterial({ map: pcb, emissive: 0x20ff90, emissiveMap: pcb, emissiveIntensity: 0.9, roughness: 0.4 })));
    g.add(mk(new THREE.BoxGeometry(0.16, 0.06, 0.16), new THREE.MeshBasicMaterial({ color: 0xaaffdd }), 0, 0.03, 0));
    for (const sx of [-1, 1]) g.add(mk(new THREE.BoxGeometry(0.02, 0.05, 0.3), new THREE.MeshStandardMaterial({ color: 0xd8b24a, metalness: 0.9, roughness: 0.2 }), sx * 0.18, 0, 0));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ color: 0x40ffa0, transparent: true, opacity: 0.14, depthWrite: false })));
  } else if (kind === 'battery') {
    const glow = new THREE.MeshBasicMaterial({ color: 0x40c8ff });
    g.add(mk(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 14), new THREE.MeshStandardMaterial({ color: 0x2a3340, metalness: 0.8, roughness: 0.3 })));
    for (const y of [-0.08, 0, 0.08]) g.add(mk(new THREE.CylinderGeometry(0.083, 0.083, 0.02, 14), glow, 0, y, 0));
    g.add(mk(new THREE.CylinderGeometry(0.04, 0.04, 0.07, 10), new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 1, roughness: 0.2 }), 0, 0.185, 0));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: 0x40c8ff, transparent: true, opacity: 0.12, depthWrite: false })));
  } else if (kind === 'medkit') {
    g.add(mk(new THREE.BoxGeometry(0.4, 0.26, 0.2), new THREE.MeshStandardMaterial({ color: 0xe8ecee, roughness: 0.35 })));
    const red = new THREE.MeshBasicMaterial({ color: 0xff3030 });
    g.add(mk(new THREE.BoxGeometry(0.2, 0.05, 0.205), red, 0, 0.02, 0)); g.add(mk(new THREE.BoxGeometry(0.05, 0.2, 0.205), red, 0, 0.02, 0));
    g.add(mk(new THREE.BoxGeometry(0.16, 0.04, 0.04), new THREE.MeshStandardMaterial({ color: 0x333840, metalness: 0.6, roughness: 0.4 }), 0, 0.15, 0));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff6060, transparent: true, opacity: 0.08, depthWrite: false })));
  }
  g.position.y = 0.9;
  return g;
}

// =====================================================================
//  CLINGON CRAWLER (spider-ish ceiling ambusher). Built standing on the floor; flipped when on the ceiling.
// =====================================================================
let spM = null;
function spiderMats() {
  if (spM) return spM;
  const marks = canvasTex(128, 128, (g, s) => {   // abdomen: bruise-red with pale chevrons and warts
    g.fillStyle = '#6a1a22'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '20,4,8' : '150,60,60'},${0.15 + Math.random() * 0.25})`; g.beginPath(); g.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(226,206,160,0.85)'; g.lineWidth = 5; g.lineJoin = 'round';
    for (const cx of [32, 96]) for (let i = 0; i < 5; i++) { const y = 22 + i * 20; g.beginPath(); g.moveTo(cx - 13 + i, y - 7); g.lineTo(cx, y + 3); g.lineTo(cx + 13 - i, y - 7); g.stroke(); }
  });
  marks.wrapS = marks.wrapT = THREE.RepeatWrapping;
  const drawn = LOOK.value > 0.5 ? canvasTex(128, 128, (g, s) => { g.fillStyle = '#b3202e'; g.fillRect(0, 0, s, s); g.strokeStyle = '#ffd9a0'; g.lineWidth = 9; g.lineJoin = 'miter'; for (const cx of [32, 96]) for (let i = 0; i < 3; i++) { const y = 34 + i * 30; g.beginPath(); g.moveTo(cx - 18 + i * 3, y - 11); g.lineTo(cx, y + 5); g.lineTo(cx + 18 - i * 3, y - 11); g.stroke(); } }) : null;   // the drawn one: flat paint, three bold chevrons
  if (drawn) drawn.wrapS = drawn.wrapT = THREE.RepeatWrapping;
  return spM = {
    skin: drawn ? new THREE.MeshStandardMaterial({ color: 0x3c1c4c, roughness: 0.9 }) : withSet(new THREE.MeshStandardMaterial({ color: 0x2a1418, roughness: 0.25, metalness: 0.1 }), 'flesh', 2, 2, 1.2),
    flesh: drawn ? new THREE.MeshStandardMaterial({ color: 0xffffff, map: drawn, roughness: 0.9 }) : withSet(new THREE.MeshStandardMaterial({ color: 0xffffff, map: marks, roughness: 0.3 }), 'flesh', 1.5, 1.5, 1),
    eye: new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 1.9, roughness: 0.1 }),
    fang: new THREE.MeshStandardMaterial({ color: 0xd8d0b0, roughness: 0.3 }),
    joint: new THREE.MeshStandardMaterial({ color: drawn ? 0xd0402e : 0x5a2228, roughness: 0.3, metalness: 0.05 }),
    geo: { up: cap(0.02, 0.3, 5), low: cap(0.015, 0.4, 5), tar: cap(0.011, 0.13, 4), claw: new THREE.ConeGeometry(0.014, 0.07, 5), knee: new THREE.SphereGeometry(0.03, 7, 5), bristle: new THREE.ConeGeometry(0.006, 0.07, 4) },
  };
}
export function makeSpider() {
  const g = new THREE.Group(), M = spiderMats(), G = M.geo;
  const { skin, flesh, eye } = M;
  const body = mk(new THREE.SphereGeometry(0.2, 14, 10), skin, 0, 0.34, 0.05); body.scale.set(1, 0.7, 1.2); g.add(body);
  const abd = mk(new THREE.SphereGeometry(0.26, 14, 10), flesh, 0, 0.36, -0.28); abd.scale.set(1, 0.85, 1.2); g.add(abd);
  { // bristles over the abdomen and carapace (one instanced mesh)
    const n = 46, im = new THREE.InstancedMesh(G.bristle, skin, n), d = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const onAbd = i < 34, th = Math.random() * 6.28, phi = 0.15 + Math.random() * 1.25; v.set(Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th));
      if (onAbd) d.position.set(v.x * 0.26, 0.36 + v.y * 0.26 * 0.85, -0.28 + v.z * 0.26 * 1.2); else d.position.set(v.x * 0.2, 0.34 + v.y * 0.2 * 0.7, 0.05 + v.z * 0.2 * 1.2);
      d.quaternion.setFromUnitVectors(up, v.clone().add(new THREE.Vector3(0, 0, -0.5)).normalize()); const sc = 0.6 + Math.random() * 1.1; d.scale.set(1, sc, 1); d.translateY(0.03 * sc); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
    g.add(im); }
  for (let i = 0; i < 8; i++) { const big = i === 1 || i === 2, row = i < 4 ? 0 : 1, k = i % 4; const e = mk(new THREE.SphereGeometry(big ? (LOOK.value > 0.5 ? 0.044 : 0.027) : 0.015, 7, 5), eye, (k - 1.5) * (row ? 0.075 : 0.055), 0.395 + row * 0.05, 0.235 - row * 0.035); e.castShadow = false; g.add(e); }
  // chelicerae with fangs (they work when it feeds) and two feeler palps
  const jaws = [];
  for (const sx of [-1, 1]) {
    const j = new THREE.Group(); j.position.set(sx * 0.05, 0.33, 0.26); g.add(j);
    const base = mk(cap(0.03, 0.06, 5), M.joint, 0, -0.03, 0.02); j.add(base);
    const fang = mk(new THREE.ConeGeometry(0.02, 0.13, 6), M.fang, -sx * 0.012, -0.13, 0.03); fang.rotation.set(Math.PI + 0.15, 0, sx * 0.2); j.add(fang);
    jaws.push({ j, sx });
    const palp = new THREE.Group(); palp.position.set(sx * 0.11, 0.32, 0.22); palp.rotation.y = sx * 0.5; g.add(palp);
    const p1 = mk(cap(0.014, 0.12, 4), skin, 0, 0.0, 0.07); p1.rotation.x = Math.PI / 2 - 0.3; palp.add(p1); const p2 = mk(cap(0.012, 0.09, 4), M.joint, 0, -0.07, 0.15); p2.rotation.x = 0.5; palp.add(p2);
    jaws.push({ j: palp, sx, palp: true });
  }
  const legs = [];
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1, k = i % 4, yaw = (k - 1.5) * 0.55;
    const hip = new THREE.Group(); hip.position.set(side * 0.14, 0.34, 0.12 - k * 0.1); hip.rotation.y = side * (Math.PI / 2) + yaw * side; g.add(hip);
    const up = new THREE.Mesh(G.up, skin); up.position.set(0, 0.0, 0.17); up.castShadow = true; up.rotation.x = Math.PI / 2 - 0.5; hip.add(up);
    const knee = new THREE.Group(); knee.position.set(0, 0.072, 0.3); hip.add(knee);
    const kn = new THREE.Mesh(G.knee, M.joint); knee.add(kn);
    const low = new THREE.Mesh(G.low, skin); low.position.set(0, -0.19, 0.05); low.castShadow = true; low.rotation.x = -0.25; knee.add(low);
    const foot = new THREE.Group(); foot.position.set(0, -0.384, 0.099); knee.add(foot);
    const tar = new THREE.Mesh(G.tar, skin); tar.position.set(0, -0.012, 0.06); tar.rotation.x = Math.PI / 2 - 0.2; foot.add(tar);
    const claw = new THREE.Mesh(G.claw, M.fang); claw.position.set(0, -0.045, 0.135); claw.rotation.x = Math.PI - 0.45; foot.add(claw);
    legs.push({ hip, knee, foot, ph: i * 0.9, k });
  }
  g.userData = { legs, body, abd, jaws };
  return g;
}
// ex: { lurk: hanging from the ceiling, waiting }
export function animateSpider(g, t, speed, latched, ex = {}) {
  const u = g.userData, run = speed > 0.5, lurk = !!ex.lurk && !run && !latched;
  u.legs.forEach((l, i) => {
    const f = latched ? 3 : run ? 12 : 2.2, tw = lurk && Math.sin(t * 0.6 + i * 2.1) > 0.93 ? Math.sin(t * 30) * 0.12 : 0;   // a single leg twitches now and then while it waits
    l.knee.rotation.x = Math.sin(t * f + l.ph) * (run || latched ? 0.5 : 0.12) + (latched ? 0.55 : lurk ? -0.22 : 0) + tw;
    l.hip.rotation.z = Math.sin(t * f * 0.7 + l.ph) * (run || latched ? 0.2 : 0.04);
    l.hip.rotation.x = latched ? 0.35 : lurk ? 0.2 + Math.sin(t * 0.8 + l.ph) * 0.03 : run ? Math.sin(t * f + l.ph + 1.2) * 0.18 : 0;
    l.foot.rotation.x = latched ? 0.7 : lurk ? -0.3 : Math.sin(t * f + l.ph + 0.6) * (run ? 0.35 : 0.05);
  });
  u.abd.scale.y = 0.85 + Math.sin(t * 3) * 0.05; u.abd.position.y = 0.36 + (lurk ? 0.05 + Math.sin(t * 1.1) * 0.012 : 0); u.abd.rotation.x = lurk ? -0.18 : 0;
  const chew = latched ? 0.5 + Math.sin(t * 22) * 0.4 : lurk ? 0.12 + Math.max(0, Math.sin(t * 1.4)) * 0.2 : run ? 0.35 : 0.1 + Math.sin(t * 2) * 0.06;
  for (const { j, sx, palp } of u.jaws) { if (palp) { j.rotation.x = Math.sin(t * (latched ? 14 : 2.6) + sx) * (latched ? 0.3 : 0.14); } else { j.rotation.z = -sx * chew; j.rotation.x = latched ? -0.3 : 0; } }
}

// =====================================================================
//  FIRST-PERSON ZAPPER (hand + sidearm). Points down -Z. Returns { group, muzzle, flash, cells[] }
// =====================================================================
export function makeViewmodel(skin = 0xd9a47c, sleeve = 0xa3231c) {
  const g = new THREE.Group();
  const wear = canvasTex(128, 128, (c, w) => {   // scuffed finish: fine scratches and worn edges
    c.fillStyle = '#b8b8b8'; c.fillRect(0, 0, w, w);
    for (let i = 0; i < 260; i++) { const v = Math.random() < 0.5 ? 255 : 40; c.strokeStyle = `rgba(${v},${v},${v},${0.08 + Math.random() * 0.22})`; c.lineWidth = 0.5 + Math.random(); const x = Math.random() * w, y = Math.random() * w, a = Math.random() < 0.7 ? (Math.random() - 0.5) * 0.5 : Math.random() * 3, l = 4 + Math.random() * 26; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
    for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.25})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * w, 1 + Math.random() * 4, 0, 7); c.fill(); }
  });
  wear.wrapS = wear.wrapT = THREE.RepeatWrapping; wear.repeat.set(2, 2);
  const label = canvasTex(128, 32, (c, w, h) => {
    c.fillStyle = '#d8b21c'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; for (let x = -h; x < 30; x += 12) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 6, h); c.lineTo(x + 6 + h, 0); c.lineTo(x + h, 0); c.fill(); }
    c.fillStyle = '#d8b21c'; c.fillRect(30, 0, w, h); c.fillStyle = '#111'; c.font = 'bold 11px Arial'; c.fillText('STUN ONLY', 36, 13); c.font = '8px Arial'; c.fillText('MK-II · DO NOT LICK', 36, 25);
  });
  const shell = new THREE.MeshStandardMaterial({ color: 0x424852, map: wear, roughnessMap: wear, metalness: 0.8, roughness: 0.48 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x101216, metalness: 0.4, roughness: 0.6 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, metalness: 1, roughness: 0.18 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.95 });
  const skinM = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.6 });
  const cloth = new THREE.MeshStandardMaterial({ color: sleeve, roughness: 0.9 });
  const glow = (c) => new THREE.MeshBasicMaterial({ color: c });
  const P = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // body: long rounded receiver
  const rec = P(new THREE.CapsuleGeometry(0.021, 0.15, 4, 12), shell, 0, 0, -0.03, Math.PI / 2); rec.scale.set(1.15, 1, 1.25);
  P(new THREE.BoxGeometry(0.034, 0.012, 0.16), dark, 0, 0.026, -0.03);                                   // top rail
  for (let i = 0; i < 5; i++) P(new THREE.BoxGeometry(0.05, 0.006, 0.006), dark, 0, 0.0, 0.02 - i * 0.014, 0, 0, 0).scale.set(1, 6, 1);   // cooling fins
  // emitter
  P(new THREE.CylinderGeometry(0.017, 0.022, 0.05, 14), steel, 0, 0, -0.145, Math.PI / 2);
  P(new THREE.CylinderGeometry(0.024, 0.024, 0.008, 14), dark, 0, 0, -0.118, Math.PI / 2);
  const ring = P(new THREE.TorusGeometry(0.019, 0.0035, 6, 18), glow(0xff9a3a), 0, 0, -0.168);
  const lens = P(new THREE.CylinderGeometry(0.012, 0.012, 0.004, 12), glow(0xffd9a0), 0, 0, -0.171, Math.PI / 2);
  // charge display on the back, facing the player: three cells
  P(new THREE.BoxGeometry(0.04, 0.03, 0.006), dark, 0, 0.012, 0.073, -0.35);
  const cells = [-1, 0, 1].map(i => P(new THREE.BoxGeometry(0.008, 0.018, 0.003), glow(0x40c8ff), i * 0.011, 0.013, 0.0765, -0.35));
  // side power conduit
  P(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), steel, 0.027, -0.008, -0.04, Math.PI / 2);
  P(new THREE.BoxGeometry(0.004, 0.012, 0.05), glow(0x40c8ff), -0.0265, 0.004, -0.05);
  // grip + trigger guard
  P(new THREE.BoxGeometry(0.03, 0.095, 0.04), grip, 0, -0.06, 0.035, 0.28).geometry.translate(0, 0, 0);
  P(new THREE.TorusGeometry(0.018, 0.003, 5, 12, Math.PI), dark, 0, -0.03, -0.005, 0, Math.PI / 2, Math.PI);
  // hand: palm, four fingers wrapped round the grip, index on the trigger, thumb along the body
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);
  P(new THREE.BoxGeometry(0.02, 0.085, 0.075), skinM, 0.024, -0.065, 0.05, 0.28).geometry.translate(0, 0, 0);
  for (let i = 0; i < 3; i++) { P(cap(0.0095, 0.04), skinM, -0.004, -0.05 - i * 0.021, 0.012 - i * 0.006, 0, 0, Math.PI / 2); P(cap(0.009, 0.022), skinM, -0.024, -0.05 - i * 0.021, 0.03 - i * 0.006, Math.PI / 2 - 0.2, 0, 0); }
  P(cap(0.009, 0.038), skinM, 0.006, -0.028, -0.004, 0, 0.4, Math.PI / 2);                                 // trigger finger
  P(cap(0.011, 0.045), skinM, 0.03, -0.012, 0.03, Math.PI / 2 - 0.1, 0, 0.1);                              // thumb
  // wrist + forearm running off the bottom-right of the screen
  const arm = P(cap(0.032, 0.34), skinM, 0.05, -0.2, 0.2, 0.95, 0, -0.22); arm.scale.set(1, 1, 0.85);
  const slv = P(new THREE.CylinderGeometry(0.043, 0.05, 0.3, 12), cloth, 0.063, -0.262, 0.285, 0.95, 0, -0.22);
  P(new THREE.CylinderGeometry(0.0445, 0.0445, 0.012, 12), new THREE.MeshStandardMaterial({ color: 0xd8b24a, metalness: 0.8, roughness: 0.3 }), 0.047, -0.178, 0.168, 0.95, 0, -0.22); // rank braid
  // ---- detail: sights, heat vents, induction coil, warning label, wrist comm band ----
  P(new THREE.BoxGeometry(0.004, 0.008, 0.006), dark, 0, 0.035, -0.1);                                     // front sight post
  for (const sx of [-1, 1]) P(new THREE.BoxGeometry(0.005, 0.008, 0.006), dark, sx * 0.008, 0.035, 0.04);  // rear notch
  const ventM = glow(0x1a0c06), vents = [0, 1, 2, 3].map(i => P(new THREE.BoxGeometry(0.02, 0.002, 0.007), ventM, 0, 0.0325, -0.065 + i * 0.013));
  const coilM = glow(0xff7a20); for (let i = 0; i < 4; i++) P(new THREE.TorusGeometry(0.0235, 0.0028, 5, 16), coilM, 0, 0, -0.126 - i * 0.0085);
  for (const sx of [-1, 1]) P(new THREE.BoxGeometry(0.003, 0.006, 0.04), steel, sx * 0.026, 0, -0.14);     // coil cage rails
  const lab = P(new THREE.PlaneGeometry(0.052, 0.013), new THREE.MeshStandardMaterial({ map: label, roughness: 0.6 }), -0.0262, -0.006, -0.012, 0, -Math.PI / 2, 0);
  P(new THREE.CylinderGeometry(0.0028, 0.0028, 0.054, 6), steel, 0, -0.03, 0.035, 0, 0, Math.PI / 2);        // grip pin
  P(new THREE.BoxGeometry(0.032, 0.006, 0.044), dark, 0, -0.108, 0.049, 0.28);                             // butt cap
  const band = P(new THREE.CylinderGeometry(0.0375, 0.0385, 0.034, 14), dark, 0.0385, -0.132, 0.119, 0.95, 0, -0.22);   // wrist comm band
  const commM = glow(0x40c8ff), comm = P(new THREE.BoxGeometry(0.026, 0.02, 0.004), commM, 0.022, -0.105, 0.135, 0.95 - Math.PI / 2, 0, -0.22); comm.rotation.order = 'XYZ';
  P(new THREE.BoxGeometry(0.004, 0.004, 0.004), glow(0xff4030), 0.006, -0.112, 0.128);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, -0.18); g.add(muzzle);
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); flash.position.copy(muzzle.position); flash.scale.set(1, 1, 2.2); g.add(flash);
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  // per-frame: recoil pitch, vents glowing after a shot, coil idling with the charge, comm screen ticking over
  let heat = 0, tt = 0, lastCh = null, rel = 1, sway = 0; const hot = new THREE.Color(0xff5a14), cold = new THREE.Color(0x1a0c06), base = g.rotation.x;
  const tick = (dt, kick = 0, charge = 1) => {
    tt += dt; heat = Math.max(heat - dt * 0.55, kick); ventM.color.copy(cold).lerp(hot, Math.min(1, heat)).multiplyScalar(1 + heat);
    const c = charge > 0 ? 0.55 + 0.25 * Math.sin(tt * 5) + kick * 2 : 0.06; coilM.color.setRGB(1.0 * c, 0.48 * c, 0.13 * c);
    commM.color.setRGB(0.25, 0.78, 1).multiplyScalar(0.7 + 0.3 * (Math.sin(tt * 2.3) > 0.2 ? 1 : 0.4));
    // reload: a fresh cell tips the gun over, seats with a flick, cells light one by one
    if (lastCh !== null && charge > lastCh) rel = 0; lastCh = charge;
    if (rel < 1) rel = Math.min(1, rel + dt / 0.9);
    const rs = Math.sin(Math.PI * Math.min(1, rel * 1.1)), seat = rel > 0.55 && rel < 0.7 ? (0.7 - rel) / 0.15 * 0.05 : 0;
    if (kick > 0.95) sway = (Math.random() - 0.5) * 0.05;
    g.rotation.x = (g.userData.baseRx ?? base) + kick * kick * 0.16 - rs * 0.55 + seat;
    g.rotation.y = sway * kick - rs * 0.4;
    if (rel < 1) cells.forEach((c, i) => c.material.color.setRGB(0.25, 0.78, 1).multiplyScalar(rel > 0.4 + i * 0.15 ? 1.4 : 0.15));
    ring.material.color.setRGB(1, 0.6 + 0.2 * rs, 0.23 + 0.5 * rs);
  };
  return { group: g, muzzle, flash, cells, ring, lens, tick, vents, reloading: () => rel < 1 };
}

// duty clothes by department (docs/wearart.md, docs/propart-integration.md "Batches 5-11"): engineering coveralls, medical scrubs, galley whites; everyone else keeps the uniform.
// mesh = a makeSurvivor / makeHuman group (needs userData.human), person = a js/crew.js roster entry. Skinned on the human's own bones, so walking clips drive it as before.
export function dressCrew(mesh, person) {
  if (!mesh?.userData?.human || !person || mesh.userData.outfit !== undefined) return mesh?.userData?.outfit || null;
  const o = outfitFor(person); let w = null;
  if (o) { try { w = wearOutfit(mesh, o.outfit, o.opts); } catch (e) { console.warn('wearOutfit', o.outfit, e.message); } }
  mesh.userData.outfit = w; return w;
}

// Build every duty outfit (and the headset / breather) once per body kind while the game is idle (loading screen), so the first engineer / medic / cook of each body kind
// spawned mid-shift does not pay the 20-55 ms build (js/wearart.js caches per body kind and outfit). One combination per idle callback.
// Each job runs on its own random stream (three's generateUUID draws Math.random for every clip / geometry it builds): a job that lands between
// two awaits of a test (tools/test.mjs seeds Math.random) must not shift the game's stream. Returns a promise that resolves when all are built.
export const outfitStats = { jobs: 0, ms: 0 };   // CPU time spent in the prewarm jobs themselves (tools/loadtime.mjs)
export function prewarmOutfits(kinds = ['crew_m', 'crew_f', 'crew_f2', 'crew_heavy'], { eager = false, onStep = null } = {}) {   // eager: the loading screen is up, do not wait for idle time; onStep(done, total)
  const jobs = []; for (const k of kinds) { for (const o of ['coverall', 'scrubs', 'whites']) jobs.push([k, o, 0]); for (const hg of ['headset', 'mask']) jobs.push([k, hg, 1]); }
  const total = jobs.length;
  const idle = eager ? (f) => setTimeout(f, 0) : (f) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 300 }) : setTimeout(f, 30));
  let s = 0x2f6b1d; const own = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return new Promise((done) => {
    const next = () => { const j = jobs.shift(); onStep?.(total - jobs.length - (j ? 1 : 0), total); if (!j) return done(); const R = Math.random; Math.random = own; const t0 = performance.now();
      try { const h = makeHuman({ kind: j[0], seed: 1, kit: false, shadow: false }); if (h) j[2] ? wearHeadgear(h, j[1]) : wearOutfit(h, j[1]); } catch (e) { console.warn('prewarmOutfits', j, e.message); } finally { Math.random = R; outfitStats.jobs++; outfitStats.ms += performance.now() - t0; }
      idle(next); };
    idle(next);
  });
}


// First-person hands for the parkour verbs (mantle, ladder, slide, grapple, wall-run). Two bare hands with sleeved forearms, built from capsules; main.js poses them each frame
// through hands.pose(mode, k, dt) where k is a 0..1 phase. Returns { group, pose }. Same skin / sleeve colours as the viewmodel so the zapper hand and these match.
export function makeHands(skin = 0xd9a47c, sleeve = 0xa3231c) {
  const group = new THREE.Group(), skinM = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.6 }), cloth = new THREE.MeshStandardMaterial({ color: sleeve, roughness: 0.9 });
  const cap = (r, l, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 3, 8), m);
  const hand = (side) => {
    const h = new THREE.Group(), palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.045, 5, 12), skinM); palm.rotation.x = Math.PI / 2; palm.scale.set(1.35, 1, 0.55); h.add(palm);
    const fingers = []; for (let i = 0; i < 4; i++) { const f = new THREE.Group(), seg = cap(0.0118, 0.042, skinM); seg.rotation.x = Math.PI / 2; seg.position.z = -0.03; f.add(seg); f.position.set(-0.031 + i * 0.0208, 0, -0.04); h.add(f); fingers.push(f); }
    const th = new THREE.Group(), ts = cap(0.0135, 0.036, skinM); ts.rotation.x = Math.PI / 2; ts.position.z = -0.022; th.add(ts); th.position.set(side * 0.04, 0, -0.01); th.rotation.y = side * 0.7; h.add(th);
    const arm = cap(0.03, 0.34, cloth); arm.rotation.x = Math.PI / 2; arm.position.set(0, 0, 0.26); h.add(arm);
    h.userData.fingers = fingers; h.userData.thumb = th; return h;
  };
  const L = hand(-1), R = hand(1); group.add(L, R); addInk(group, () => true); group.visible = false; group.traverse(o => { if (o.isMesh) o.renderOrder = 11; });
  const cur = { l: new THREE.Vector3(-0.22, -0.4, -0.3), r: new THREE.Vector3(0.22, -0.4, -0.3), lr: new THREE.Euler(), rr: new THREE.Euler(), curl: 0.2, vis: 0 };
  const tgt = { l: new THREE.Vector3(), r: new THREE.Vector3(), lrx: 0, rrx: 0, lrz: 0, rrz: 0, curl: 0.2, show: false };
  const lerpV = (a, b, k) => a.lerp(b, k);
  function pose(mode, k, dt, opts = {}) {
    const t = opts.time || 0, s = Math.sin, c = Math.cos; tgt.show = true; tgt.curl = 0.25; tgt.lrx = tgt.rrx = 0; tgt.lrz = tgt.rrz = 0;
    if (mode === 'mantle') {            // both hands reach up and over the ledge, then push down beside the thighs
      const reach = Math.min(1, k * 2.2), push = Math.max(0, (k - 0.55) / 0.45);
      tgt.l.set(-0.2, -0.05 + reach * 0.22 - push * 0.55, -0.42 + push * 0.2); tgt.r.set(0.2, -0.05 + reach * 0.22 - push * 0.55, -0.42 + push * 0.2); tgt.lrx = tgt.rrx = -0.5 + push * 0.9; tgt.curl = push > 0 ? 0.1 : 0.9;
    } else if (mode === 'ladder') {     // alternating hands up the rungs
      const a = s(t * 5) * 0.5 + 0.5, b = 1 - a; tgt.l.set(-0.16, -0.25 + a * 0.4, -0.38); tgt.r.set(0.16, -0.25 + b * 0.4, -0.38); tgt.lrx = tgt.rrx = -0.3; tgt.curl = 0.9;
    } else if (mode === 'slide') {      // arms swept back for balance, hands low
      tgt.l.set(-0.3, -0.42, -0.1); tgt.r.set(0.3, -0.42, -0.1); tgt.lrz = 0.5; tgt.rrz = -0.5; tgt.curl = 0.1;
    } else if (mode === 'grapple') {    // left arm out holding the launcher, right hand braced
      tgt.l.set(-0.15, -0.12, -0.5); tgt.lrx = -0.15; tgt.r.set(0.26, -0.32, -0.28); tgt.curl = 0.8;
    } else if (mode === 'wallrun') {    // the hand on the wall side trails flat against it
      const side = opts.side || 1; (side > 0 ? tgt.r : tgt.l).set(side * 0.4, -0.12, -0.3); (side > 0 ? tgt.l : tgt.r).set(-side * 0.22, -0.4, -0.2); tgt[side > 0 ? 'rrz' : 'lrz'] = -side * 1.2; tgt.curl = 0.05;
    } else tgt.show = false;
    const kk = Math.min(1, dt * 14); lerpV(cur.l, tgt.l, kk); lerpV(cur.r, tgt.r, kk); cur.curl += (tgt.curl - cur.curl) * kk; cur.vis += ((tgt.show ? 1 : 0) - cur.vis) * Math.min(1, dt * 12);
    L.position.copy(cur.l); R.position.copy(cur.r); L.rotation.set(tgt.lrx, 0, tgt.lrz); R.rotation.set(tgt.rrx, 0, tgt.rrz);
    for (const h of [L, R]) for (const f of h.userData.fingers) f.rotation.x = cur.curl * 1.3;
    group.visible = cur.vis > 0.05; group.scale.setScalar(0.9);
  }
  return { group, pose };
}
