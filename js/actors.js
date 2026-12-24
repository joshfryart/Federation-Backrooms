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
  const hm = new THREE.MeshBasicMaterial({ color: 0x6ad8ff, transparent: true, opacity: 0.6, alphaMap: scan, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true });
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
// through hands.pose(mode, k, dt) where k is a 0..1 phase. Returns { group, pose }.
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
