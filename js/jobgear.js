// Job gear: when a room has no object for one of a job's places (js/jobs/host.js), the place gets a small real one for as long as the job runs: a panel on
// a stand, an equipment case, or a plate let into the deck, each with its name on it (js/jobnames.js says which and where). A marker never points at bare floor.
//   makeGear(kind, name)         -> THREE.Group, origin on the deck at its back, +z towards you; dispose with disposeGear
import * as THREE from 'three';
import { addInk } from './ink.js';

let M = null;
function mats() {
  if (M) return M; const std = (o) => new THREE.MeshStandardMaterial(o);
  return M = { dark: std({ color: 0x24272e, metalness: 0.4, roughness: 0.5 }), body: std({ color: 0x8d93a4, metalness: 0.4, roughness: 0.5 }), cream: std({ color: 0xe8e0cc, roughness: 0.5 }), hazard: std({ color: 0xe0a818, roughness: 0.6 }),
    red: std({ color: 0xc03a2a, roughness: 0.45 }), blue: std({ color: 0x3f6fb4, roughness: 0.5, metalness: 0.2 }), lamp: new THREE.MeshBasicMaterial({ color: 0x7fe3a8 }), screen: new THREE.MeshBasicMaterial({ color: 0x5ac8ff }) };
}
const box = (g, w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
const knob = (g, r, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 14), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; };
/** the name, painted on: one line, or two when it is long */
function label(g, name, w, h) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = Math.round(512 * h / w); const c = cv.getContext('2d'), W = cv.width, H = cv.height;
  c.fillStyle = '#f7ecd0'; c.fillRect(0, 0, W, H); c.fillStyle = '#17131f'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const font = (px) => { c.font = `800 ${px}px "Saira Condensed","Arial Narrow",Arial,sans-serif`; }, words = name.split(' ');
  let lines = [name]; font(H * 0.72); if (c.measureText(name).width > W * 1.25 && words.length > 1) { let best = 1e9; for (let i = 1; i < words.length; i++) { const l = [words.slice(0, i).join(' '), words.slice(i).join(' ')], n = Math.max(l[0].length, l[1].length); if (n < best) { best = n; lines = l; } } }
  let px = H * (lines.length > 1 ? 0.46 : 0.72); font(px); const wide = Math.max(...lines.map(l => c.measureText(l).width)); if (wide > W * 0.94) font(px *= W * 0.94 / wide);
  lines.forEach((l, i) => c.fillText(l, W / 2, H * (lines.length > 1 ? 0.28 + i * 0.47 : 0.54)));
  const T = new THREE.CanvasTexture(cv); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: T })); m.userData.label = true; g.add(m); return m;
}
export function makeGear(kind, name) {
  const m = mats(), g = new THREE.Group(); g.name = 'jobgear:' + kind;
  if (kind === 'panel') {
    box(g, 0.6, 0.06, 0.44, m.dark, 0, 0.03, 0.22); box(g, 0.16, 0.86, 0.14, m.body, 0, 0.46, 0.2); const t = new THREE.Group(); t.position.set(0, 1.0, 0.22); t.rotation.x = -0.6; g.add(t);
    box(t, 0.84, 0.56, 0.08, m.dark, 0, 0, 0); box(t, 0.76, 0.48, 0.03, m.body, 0, 0, 0.045); label(t, name, 0.7, 0.16).position.set(0, 0.14, 0.063); box(t, 0.28, 0.18, 0.012, m.screen, -0.19, -0.08, 0.064);
    for (let i = 0; i < 3; i++) knob(t, 0.032, 0.03, [m.red, m.hazard, m.blue][i], 0.06 + i * 0.11, -0.04, 0.074); box(t, 0.24, 0.03, 0.03, m.cream, 0.17, -0.15, 0.074);
  } else if (kind === 'case') {
    box(g, 0.86, 0.42, 0.52, m.blue, 0, 0.27, 0.26); box(g, 0.9, 0.05, 0.56, m.dark, 0, 0.05, 0.26); box(g, 0.9, 0.12, 0.56, m.body, 0, 0.53, 0.26);
    for (const x of [-0.3, 0.3]) box(g, 0.08, 0.13, 0.03, m.hazard, x, 0.47, 0.545); box(g, 0.26, 0.03, 0.04, m.dark, 0, 0.62, 0.26); label(g, name, 0.8, 0.18).position.set(0, 0.28, 0.522); { const t = label(g, name, 0.8, 0.18); t.rotation.x = -Math.PI / 2; t.position.set(0, 0.592, 0.4); }
  } else {
    box(g, 1.24, 0.025, 1.24, m.hazard, 0, 0.0125, 0); box(g, 1.08, 0.03, 1.08, m.body, 0, 0.018, 0); for (const x of [-0.46, 0.46]) for (const z of [-0.46, 0.46]) { const b = knob(g, 0.035, 0.02, m.dark, x, 0.038, z); b.rotation.x = 0; }
    for (const s of [0, Math.PI]) { const t = label(g, name, 0.9, 0.22); t.rotation.set(-Math.PI / 2, 0, s); t.position.set(0, 0.0345, s ? -0.2 : 0.2); }
  }
  addInk(g, (n, o) => !o.userData.label); return g;
}
export function disposeGear(g) { g.parent?.remove(g); g.traverse(o => { if (o.userData.ink) { o.material.dispose(); return; } o.geometry?.dispose?.(); if (o.userData.label) { o.material.map.dispose(); o.material.dispose(); } }); }
