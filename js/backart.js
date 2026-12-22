// The backs of free-standing cabinets, which a room shows you as often as their fronts: a drawn service panel (seams, bolts, louvres, a hatch, a warning flash) instead of a
// blank slab. One quad per cabinet, three small shared textures drawn once (tall, square, wide). js/world.js adds it to each listed prop as the deck is built.
import * as THREE from 'three'; import { ownRandom } from './roompaint.js';
const BACKS = new Set(['suitrack', 'weaponrack', 'washer', 'dryer', 'sinkunit', 'workbench', 'drawers', 'samplefridge', 'scrubber', 'dishwasher', 'replicator', 'shelving', 'fumehood', 'relayrack', 'servers']);
const mats = {}, INK = '#15121f';
function panel(shape) {
  const W = shape === 'wide' ? 512 : 256, H = shape === 'tall' ? 512 : 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const line = (w, ...p) => { g.lineWidth = w; g.strokeStyle = INK; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); }, rr = (x, y, w, h, r, fill, lw = 5) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (fill) { g.fillStyle = fill; g.fill(); } g.lineWidth = lw; g.strokeStyle = INK; g.stroke(); };
  const bolt = (x, y) => { g.fillStyle = INK; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); };
  const louvre = (x, y, w, n) => { for (let i = 0; i < n; i++) { rr(x, y + i * 19, w, 9, 4, '#2a3148', 3); } };
  rr(12, 12, W - 24, H - 24, 16, 'rgba(255,255,255,0.10)'); for (const x of [28, W - 28]) for (const y of [28, H - 28]) bolt(x, y);
  const flash = (x, y, w) => { g.save(); g.beginPath(); g.rect(x, y, w, 20); g.clip(); g.fillStyle = '#ffc23c'; g.fillRect(x, y, w, 20); g.fillStyle = INK; for (let i = -1; i < w / 24 + 1; i++) { g.beginPath(); g.moveTo(x + i * 24, y + 20); g.lineTo(x + i * 24 + 12, y + 20); g.lineTo(x + i * 24 + 24, y); g.lineTo(x + i * 24 + 12, y); g.fill(); } g.restore(); g.lineWidth = 4; g.strokeStyle = INK; g.strokeRect(x, y, w, 20); };
  if (shape === 'tall') { louvre(56, 56, W - 112, 5); line(4, [12, 176], [W - 12, 176]); rr(48, 204, W - 96, 150, 12, 'rgba(232,100,28,0.85)'); rr(W - 88, 262, 18, 40, 6, '#e9dcb8', 4); bolt(62, 218); bolt(62, 340); flash(48, 384, W - 96); line(6, [70, H - 14], [70, 440], [120, 424], [120, 406]); line(6, [92, H - 14], [92, 452], [150, 430], [150, 406]); }
  else if (shape === 'wide') { louvre(48, 60, 130, 6); rr(212, 48, 170, 128, 12, 'rgba(232,100,28,0.85)'); rr(348, 96, 16, 36, 6, '#e9dcb8', 4); bolt(226, 62); bolt(226, 162); flash(212, 200, 170); line(6, [414, 14], [414, 120], [452, 150], [452, H - 14]); line(6, [434, 14], [434, 110], [472, 140], [472, H - 14]); }
  else { louvre(48, 44, W - 96, 4); g.fillStyle = '#e9dcb8'; g.beginPath(); g.arc(88, 172, 34, 0, 7); g.fill(); g.lineWidth = 5; g.stroke(); g.fillStyle = '#2a3148'; g.beginPath(); g.arc(88, 172, 20, 0, 7); g.fill(); g.stroke(); flash(140, 150, 72); line(6, [160, 244], [160, 210], [196, 196], [196, 174]); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
}
const P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
/** m: a freshly built prop, not yet placed or turned */
export function backArt(kind, m) {
  if (!BACKS.has(kind)) return; ownRandom(() => {
    m.updateMatrixWorld(true); const planes = new Map();   // every face that looks backwards, gathered by depth: the cabinet's back is the rearmost large one
    m.traverse(o => { if (!o.isMesh) return; const g = o.geometry, a = g.attributes.position, ix = g.index, n = ix ? ix.count : a.count;
      for (let i = 0; i + 2 < n; i += 3) {
        const v = [A, B, C]; v.forEach((q, k) => q.fromBufferAttribute(a, ix ? ix.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
        N.subVectors(B, A).cross(P.subVectors(C, A)); const area = N.length() / 2; if (area < 1e-5 || N.z / area / 2 > -0.98) continue;
        const key = Math.round(A.z / 0.01), e = planes.get(key) || { z: 0, area: 0, x0: 9, x1: -9, y0: 9, y1: -9 }; e.z = Math.min(e.z, A.z); e.area += area; for (const q of v) { e.x0 = Math.min(e.x0, q.x); e.x1 = Math.max(e.x1, q.x); e.y0 = Math.min(e.y0, q.y); e.y1 = Math.max(e.y1, q.y); } planes.set(key, e);
      } });
    const e = [...planes.values()].filter(q => q.area > 0.2 && q.area > (q.x1 - q.x0) * (q.y1 - q.y0) * 0.7).sort((a, b) => a.z - b.z)[0]; if (!e) return;
    const w = e.x1 - e.x0, h = e.y1 - e.y0, shape = h > w * 1.35 ? 'tall' : w > h * 1.35 ? 'wide' : 'square', q = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.94, h * 0.94), mats[shape] ||= panel(shape));
    q.position.set((e.x0 + e.x1) / 2, (e.y0 + e.y1) / 2, e.z - 0.006); q.rotation.y = Math.PI; q.name = 'back_art'; q.userData.noShadow = true; m.add(q);
  });
}
