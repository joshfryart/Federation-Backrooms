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
export function deckMarks(rooms, TS, isOpen, halls, accent) { return ownRandom(() => deckMarks0(rooms, TS, isOpen, halls, accent)); }
function deckMarks0(rooms, TS, isOpen, halls = [], accent = 0x3f7fd0) {
  const parts = [];
  // corridors: a band in the ship's colour and a thin white line along every wall, turning the corners with it and stopping at doors and side passages
  if (LOOK.value > 0 && !madness()) for (const [tx, ty] of halls) {
    const x = tx * TS, z = ty * TS, W = !isOpen(tx - 1, ty), E = !isOpen(tx + 1, ty), N = !isOpen(tx, ty - 1), S = !isOpen(tx, ty + 1);
    for (const [m, w, col, k] of [[0.3, 0.15, accent, 0.62], [0.51, 0.04, 0xffffff, 0.6]]) {
      const x0 = x + (W ? m : 0), x1 = x + TS - (E ? m : 0), z0 = z + (N ? m : 0), z1 = z + TS - (S ? m : 0), zi0 = z0 + (N ? w : 0), zi1 = z1 - (S ? w : 0);
      if (N) parts.push(paint(slab(x0, z0, x1, z0 + w), col, k)); if (S) parts.push(paint(slab(x0, z1 - w, x1, z1), col, k));
      if (W) parts.push(paint(slab(x0, zi0, x0 + w, zi1), col, k)); if (E) parts.push(paint(slab(x1 - w, zi0, x1, zi1), col, k));
    }
  }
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

// ---- lower walls: under the stripe every room has a skirt in the deep colour of its floor, panelled in flat shapes (one draw call a deck, one small quad set a wall face)
export const WAINSCOT_H = 0.99;
function wainscotGeo(TS) {
  const P = [], C = [], N = [], I = [], poly = (k, z, pts) => { const b = P.length / 3; for (const [x, y] of pts) { P.push(x, y, z); N.push(0, 0, 1); C.push(k, k, k); } for (let i = 1; i < pts.length - 1; i++) I.push(b, b + i, b + i + 1); };
  const w = TS / 2, box = (k, z, x0, y0, x1, y1) => poly(k, z, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  box(0.3, 0, -w, 0, w, 0.15); box(1, 0, -w, 0.15, w, WAINSCOT_H);
  const n = 3, s = TS / n;
  for (let i = 0; i < n; i++) {
    const x0 = -w + i * s, a = x0 + 0.11, b = x0 + s - 0.11, y0 = 0.27, y1 = WAINSCOT_H - 0.13, c = 0.16;
    box(0.4, 0.001, x0 - 0.014, 0.15, x0 + 0.014, WAINSCOT_H);   // seam
    const oct = (g) => [[a - g, y0 - g], [b - c + g * 0.4, y0 - g], [b + g, y0 + c - g * 0.4], [b + g, y1 + g], [a + c - g * 0.4, y1 + g], [a - g, y1 - c + g * 0.4]];
    poly(0.5, 0.001, oct(0.022)); poly(1.3, 0.002, oct(0));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
/** faces: [{ px, pz, ry, room }] (2 cm off the wall); accent: the ship's colour, for corridors */
export function wainscot(faces, TS, accent) { return ownRandom(() => {
  if (!faces.length || !(LOOK.value > 0) || madness()) return null;
  const m = new THREE.InstancedMesh(wainscotGeo(TS), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 }), faces.length), o = new THREE.Object3D(), hall = new THREE.Color(accent).lerp(new THREE.Color(0x4a5568), 0.62);
  faces.forEach((f, i) => { const p = roomPaint(f.room); o.position.set(f.px - Math.sin(f.ry) * 0.009, 0, f.pz - Math.cos(f.ry) * 0.009); o.rotation.set(0, f.ry, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, p ? new THREE.Color(p.floor).lerp(new THREE.Color(p.stripe), 0.16).multiplyScalar(0.8) : hall); });
  Object.defineProperty(m.material, 'visible', { get: () => LOOK.value > 0, set() {} });
  m.name = 'wainscot'; m.receiveShadow = true; m.userData.noAO = true; return m;
}); }

// ---- supergraphics: painted bands that run along the upper walls, step up to the ceiling and back down, and a big half sun on the longest wall of each room.
// One merged mesh, one draw call a deck. A band starts and ends every straight run of wall at the same height, so it carries on round the corners.
const SG = { low: 1.2, high: 2.42, w: 0.13, n: 3, ink: 0.022, t: Math.SQRT2 - 1 };
const hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
/** faces: wall faces [{ px, pz, ry, room, tx, ty, dx, dy }]; hall: the ship's colour, for corridors; top: wall height */
export function superGraphics(faces, TS, hall, top) { return ownRandom(() => {
  if (!faces.length || !(LOOK.value > 0) || madness()) return null;
  // straight runs: faces that look the same way, side by side, in the same room
  const key = (f) => `${f.dx},${f.dy},${f.tx},${f.ty}`, by = new Map(faces.map(f => [key(f), f])), step = (f, k) => by.get(`${f.dx},${f.dy},${f.tx + f.dy * k},${f.ty - f.dx * k}`), runs = [];   // +1 = to the right as you face the wall
  for (const f of faces) { const l = step(f, -1); if (l && l.room === f.room) continue; const r = [f]; for (let n; (n = step(r[r.length - 1], 1)) && n.room === f.room;) r.push(n); runs.push(r); }
  const P = [], N = [], C = [], I = [], best = new Map(); for (const r of runs) if (r[0].room && (!best.has(r[0].room) || best.get(r[0].room).length < r.length)) best.set(r[0].room, r);
  const col = new THREE.Color(), INK = new THREE.Color(0x14101c);
  for (const r of runs) {
    const a = r[0], z = r[r.length - 1], p = roomPaint(a.room), L = r.length * TS, ox = (a.px + z.px) / 2 - Math.sin(a.ry) * 0.0085, oz = (a.pz + z.pz) / 2 - Math.cos(a.ry) * 0.0085, cx = Math.cos(a.ry), sx = Math.sin(a.ry);
    const poly = (c, lift, pts) => { const b = P.length / 3; for (const [u, y] of pts) { P.push(ox + cx * u + sx * lift, y, oz - sx * u + cx * lift); N.push(sx, 0, cx); C.push(c.r, c.g, c.b); } for (let i = 1; i < pts.length - 1; i++) I.push(b, b + i, b + i + 1); };
    const main = new THREE.Color(p?.stripe ?? hall), tones = [col.copy(main).multiplyScalar(0.34).clone(), main.clone().multiplyScalar(0.72), p ? main.clone().lerp(new THREE.Color(0xfff2d8), 0.55).multiplyScalar(0.85) : new THREE.Color(0xf0a828).multiplyScalar(0.85)];
    const h = hash(a.tx + a.dx * 3, a.ty + a.dy * 7), sun = best.get(a.room) === r && a.room, hw = L / 2, rise = SG.high - SG.low, corners = [];
    // where the band climbs and comes down again, centre-line x; nothing on short walls. A long corridor gets one hump every seven tiles or so
    if (!sun && r.length >= 2) { const k = Math.max(1, Math.round(r.length / 7)), seg = L / k; for (let i = 0; i < k; i++) { const c = -hw + (i + 0.35 + 0.3 * hash(h * 91 + i, i)) * seg, w = Math.min(seg * 0.34, 1.9 + 1.6 * hash(i, h * 57)); if (w > rise + 0.2 && c - w > -hw + 0.4 && c + w < hw - 0.4) corners.push([c - w, c + w]); } }
    const line = (o) => { const y0 = SG.low + o, y1 = SG.high + o, q = o * SG.t, out = [[-hw, y0]]; for (const [u0, u1] of corners) out.push([u0 - q, y0], [u0 + rise - q, y1], [u1 - rise + q, y1], [u1 + q, y0]); out.push([hw, y0]); return out; };
    const band = (c, lift, o0, o1) => { const A = line(o0), B = line(o1); for (let i = 0; i < A.length - 1; i++) poly(c, lift, [A[i], A[i + 1], B[i + 1], B[i]]); };
    const H3 = SG.w * SG.n; band(INK, 0, -SG.ink, H3 + SG.ink); tones.forEach((c, i) => band(c, 0.0008, i * SG.w + (i ? SG.ink / 2 : 0), (i + 1) * SG.w - (i < 2 ? SG.ink / 2 : 0)));
    if (sun) {   // half sun: rings in the same three paints, sitting on the band
      const y = SG.low + H3 + SG.ink, R = Math.min(top - y - 0.22, L * 0.4), ringAt = (c, lift, r0, r1, n = 30) => { for (let i = 0; i < n; i++) { const t0 = i / n * Math.PI, t1 = (i + 1) / n * Math.PI, q = (t, d) => [Math.cos(t) * d, y + Math.sin(t) * d]; poly(c, lift, r0 > 0 ? [q(t0, r0), q(t0, r1), q(t1, r1), q(t1, r0)] : [[0, y], q(t0, r1), q(t1, r1)]); } };
      ringAt(INK, 0, 0, R + SG.ink); const d = R / 5.4, e = SG.ink / 2; ringAt(tones[0], 0.0008, R - d, R); ringAt(tones[1], 0.0008, R - 2 * d, R - d - e * 2); ringAt(tones[2], 0.0008, R - 3 * d, R - 2 * d - e * 2); ringAt(col.set(0xf6ead0).multiplyScalar(0.85), 0.0008, 0, R - 3 * d - e * 2);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  Object.defineProperty(m.material, 'visible', { get: () => LOOK.value > 0, set() {} });
  m.name = 'superGraphics'; m.receiveShadow = true; m.userData.noAO = true; return m;
}); }

// ---- the wall stripe: the room's colour, and on red alert a running band of red and white arrows along every wall (js/world.js World.update sets alert and time)
export function stripeMat(len) {
  return new THREE.ShaderMaterial({ uniforms: { alert: { value: 0 }, time: { value: 0 }, uCel: LOOK },
    vertexShader: `varying vec2 vUv; varying vec3 vC;
      void main(){ vUv = uv; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float alert, time, uCel; varying vec2 vUv; varying vec3 vC;
      void main(){ vec3 c = vC;
        if (alert > 0.01 && uCel > 0.5) { float u = vUv.x * ${(len / 0.32).toFixed(2)} + abs(vUv.y - 0.5) * 0.9 - time * 1.6, w = clamp(fwidth(u), 0.01, 0.4), f = fract(u);
          float a = smoothstep(0.0, w, f) * smoothstep(0.5 + w, 0.5, f); a = mix(a, 0.5, smoothstep(0.25, 0.4, w));
          c = mix(c, mix(vec3(0.75, 0.02, 0.02), vec3(1.0, 0.82, 0.7), a), smoothstep(0.2, 0.6, alert)); }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}

// ---- the holodeck with no programme running: a black room ruled in glowing yellow lines, on the floor, walls and ceiling (one draw call; the lines are drawn in the shader, with no texture)
/** faces: wall faces of the room [{ px, pz, ry }]; tiles: its floor tiles [[x, y]]; ceil(x, y): ceiling height; wallH: height of the wall faces. uniforms.power dims it in a blackout */
export function holoGrid(faces, tiles, TS, wallH, ceil) {
  if (!tiles.length || !(LOOK.value > 0) || madness()) return null;
  const mat = new THREE.ShaderMaterial({ uniforms: { power: { value: 1 }, alert: { value: 0 } }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8,
    vertexShader: `varying vec3 vW; varying vec3 vN;
      void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = abs(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float power, alert; varying vec3 vW; varying vec3 vN;
      void main(){ vec2 q = (vN.y > 0.5 ? vW.xz : vN.x > vN.z ? vW.zy : vW.xy) / ${(TS / 2).toFixed(4)}, w = clamp(fwidth(q), 0.001, 0.5), d = abs(fract(q + 0.5) - 0.5);
        vec2 a = (1.0 - smoothstep(vec2(0.016), vec2(0.016) + w, d)) * min(vec2(1.0), 0.05 / w), h = step(d, vec2(0.05));   // the line, and one flat step of glow beside it
        float l = max(a.x, a.y), g = max(h.x, h.y) * (1.0 - smoothstep(0.03, 0.1, max(w.x, w.y)));
        vec3 line = mix(vec3(1.0, 0.62, 0.06), vec3(1.0, 0.1, 0.05), alert);
        gl_FragColor = vec4(mix(mix(vec3(0.010, 0.010, 0.018), line * 0.10, g), line * 0.95, l) * (0.12 + 0.88 * power), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const n = faces.length + tiles.length * 2, m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, n), o = new THREE.Object3D(); let i = 0;
  const put = () => { o.updateMatrix(); m.setMatrixAt(i++, o.matrix); };
  for (const f of faces) { o.position.set(f.px - Math.sin(f.ry) * 0.006, wallH / 2, f.pz - Math.cos(f.ry) * 0.006); o.rotation.set(0, f.ry, 0); o.scale.set(TS, wallH, 1); put(); }
  for (const [x, y] of tiles) for (const up of [1, -1]) { o.position.set((x + 0.5) * TS, up > 0 ? 0.006 : ceil(x, y) - 0.012, (y + 0.5) * TS); o.rotation.set(-up * Math.PI / 2, 0, 0); o.scale.set(TS, TS, 1); put(); }
  Object.defineProperty(mat, 'visible', { get: () => LOOK.value > 0, set() {} });
  m.name = 'holoGrid'; m.frustumCulled = false; m.userData.noAO = true; return m;
}
