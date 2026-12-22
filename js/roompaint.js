// Room colours for the cel look: each room type has its own paint, the way an animated series gives every set a palette, so a room reads at a glance
// from the door. Three cheap carriers, no extra light or texture: the wall stripe (js/world.js stripes), a tint on the floor and wall instances, and
// painted deck markings (one merged mesh, one draw call a deck). Read once when a deck is built: the classic look and Madness keep the ship's own colours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
// stripe: wall stripe and marking colour; floor: floor paint; wall: wall paint; mark: 'ring' (round the middle), 'border' (inset band), 'bay' (hazard-bar corners)
export const ROOM_PAINT = {
  bridge: { stripe: 0xe8a21c, floor: 0x2f4f86, wall: 0xc9d3e6, mark: 'ring' },
  readyroom: { stripe: 0xe8a21c, floor: 0x5c3f6e, wall: 0xe0d2c0, mark: 'border' },
  engineering: { stripe: 0xf0641e, floor: 0x5e5a5c, wall: 0xd0c0ac, mark: 'ring' },
  plant: { stripe: 0xf0641e, floor: 0x4c6660, wall: 0xbcc8bc, mark: 'bay' },
  workshop: { stripe: 0xf0a01e, floor: 0x5c5c50, wall: 0xd2c6a6, mark: 'bay' },
  sickbay: { stripe: 0x18b8a8, floor: 0xaee0d8, wall: 0xdcf2ee, mark: 'border' },
  morgue: { stripe: 0x4f8fb8, floor: 0x86a4b4, wall: 0xcfdfe8, mark: null },
  lab: { stripe: 0x8a62d8, floor: 0x7a86b8, wall: 0xd6d6ee, mark: 'border' },
  datacore: { stripe: 0x28b4e8, floor: 0x2c4474, wall: 0xb4c6e0, mark: 'ring' },
  mess: { stripe: 0xf07832, floor: 0xb88c5c, wall: 0xf0dcb8, mark: 'border' },
  lounge: { stripe: 0xe0508c, floor: 0x584066, wall: 0xe6cccc, mark: 'ring' },
  quarters: { stripe: 0x4aa0d8, floor: 0x5c5f92, wall: 0xe6d6c4, mark: null },
  gym: { stripe: 0x58c040, floor: 0x3f7a64, wall: 0xd6e2c8, mark: 'border' },
  laundry: { stripe: 0x3cb0d8, floor: 0x86a8bc, wall: 0xdce8ee, mark: null },
  washroom: { stripe: 0x3cb0d8, floor: 0x7eb4c0, wall: 0xd8ecee, mark: null },
  arboretum: { stripe: 0x58b83c, floor: 0x5c8448, wall: 0xd0dcb4, mark: null },
  atrium: { stripe: 0x58b83c, floor: 0x7a9068, wall: 0xdce2c4, mark: null },
  transporter: { stripe: 0x5a78f0, floor: 0x3c4c84, wall: 0xc4cef0, mark: 'ring' },
  shuttlebay: { stripe: 0xf0c020, floor: 0x56606e, wall: 0xcad0d4, mark: 'bay' },
  cargo: { stripe: 0xf0a01e, floor: 0x6e6450, wall: 0xd6c8a4, mark: 'bay' },
  stores: { stripe: 0xc89040, floor: 0x74684c, wall: 0xd8cca8, mark: null },
  airlock: { stripe: 0xf0c020, floor: 0x545e6a, wall: 0xcad0d4, mark: 'bay' },
  brig: { stripe: 0xd84030, floor: 0x545868, wall: 0xc8ccd4, mark: 'border' },
  armory: { stripe: 0xd84030, floor: 0x484e58, wall: 0xc0c4ca, mark: 'border' },
};
export const madness = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('mode') === 'madness';
/** the paint for a room type, or null (corridors, classic look, Madness) */
export const roomPaint = (type) => (type && LOOK.value > 0 && !madness() && ROOM_PAINT[type]) || null;

// ---- deck markings
// three.js draws an id from Math.random for every object it makes: a private stream, so seeded runs are the same with and without the markings
export function ownRandom(fn) { const R = Math.random; let s = 0x3a7c15; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = R; } }
const H = 0.007;   // just over the deck, under the way-finding decals (0.012)
const paint = (geo, hex, k) => { const c = new THREE.Color(hex).multiplyScalar(k), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
const slab = (x0, z0, x1, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, H, (z0 + z1) / 2); return g; };
const ring = (x, z, r0, r1, a0 = 0, a = Math.PI * 2) => { const g = new THREE.RingGeometry(r0, r1, Math.max(6, Math.round(56 * a / 6.283)), 1, a0, a); g.rotateX(-Math.PI / 2); g.translate(x, H, z); return g; };
/** one mesh with the painted markings of every room on the deck, or null. rooms: d.rooms (tile rects), TS: tile size, isOpen(x, y): walkable tile */
export function deckMarks(rooms, TS, isOpen) { return ownRandom(() => deckMarks0(rooms, TS, isOpen)); }
function deckMarks0(rooms, TS, isOpen) {
  const parts = [];
  for (const r of rooms) {
    const p = roomPaint(r.type); if (!p?.mark) continue;
    const x0 = r.x * TS, z0 = r.y * TS, x1 = (r.x + r.w) * TS, z1 = (r.y + r.h) * TS, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, half = Math.min(x1 - x0, z1 - z0) / 2;
    if (p.mark === 'ring') {
      const R = Math.min(half - 1.1, 4.6); if (R < 1.4) continue;
      parts.push(paint(ring(cx, cz, R - 0.3, R), p.stripe, 0.62), paint(ring(cx, cz, R - 0.52, R - 0.42), 0xffffff, 0.6));
      for (let i = 0; i < 4; i++) parts.push(paint(ring(cx, cz, R + 0.1, R + 0.42, i * Math.PI / 2 + 0.3, Math.PI / 2 - 0.6), p.floor, 1.5));
    } else {
      const m = 0.62, w = p.mark === 'bay' ? 0.16 : 0.22, open = (x, z) => isOpen(Math.floor(x / TS), Math.floor(z / TS));
      const run = (ax, az, bx, bz, vert) => {   // a band laid tile by tile, left out where the room has a wall or a gap
        const L = vert ? bz - az : bx - ax, n = Math.max(1, Math.round(L / TS)), s = L / n;
        for (let i = 0; i < n; i++) { const u = (i + 0.5) * s; if (!open(vert ? ax + w / 2 : ax + u, vert ? az + u : az + w / 2)) continue; if (p.mark === 'bay' && i > 0 && i < n - 1) continue;
          parts.push(paint(vert ? slab(ax, az + i * s, ax + w, az + (i + 1) * s) : slab(ax + i * s, az, ax + (i + 1) * s, az + w), p.stripe, 0.62)); }
      };
      run(x0 + m, z0 + m, x1 - m, z0 + m, false); run(x0 + m, z1 - m - w, x1 - m, z1 - m - w, false); run(x0 + m, z0 + m + w, x0 + m, z1 - m - w, true); run(x1 - m - w, z0 + m + w, x1 - m - w, z1 - m - w, true);
    }
  }
  if (!parts.length) return null;
  const g = mergeGeometries(parts); parts.forEach(q => q.dispose());
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  Object.defineProperty(mesh.material, 'visible', { get: () => LOOK.value > 0, set() {} });   // gone at once when the player switches to the classic look
  mesh.name = 'deckMarks'; mesh.receiveShadow = true; mesh.userData.noAO = true; return mesh;
}
