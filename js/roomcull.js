// Per-frame culling of the ship's furniture and loose things by walls.  Three only drops what is outside the camera's view, so everything in the rooms
// ahead was drawn although a bulkhead hid it.  This walks the deck's floor grid outwards from the camera's exact position, narrowing the view
// at every tile edge it passes, and hides each object whose footprint lies only on tiles the walk never reached.  Walls run floor to ceiling, so what
// the walk misses cannot be on the picture: the image is the same with this on or off (tools/test.mjs `room-cull` compares the pixels).  The one
// exception is the hair-thin crack where a shut door's leaf meets its frame: what shows through it may miss a thing in the room behind.
// Shut doors leave a gap under the lintel, so past one only what stands high enough to show over the leaves counts as seen.
// Errs towards drawing: furniture and moving doors never block the view, a wall tile that is seen counts as seen, footprints get a margin.  Never touched: lights and groups holding one (a changed light count recompiles every shader), instanced meshes, things flagged
// frustumCulled = false (their vertices move), things wider than MAX_SPAN tiles, people (js/perfcull.js).
// While hidden, an object's children skip their matrix updates; they catch up in the first draw that shows it.
import * as THREE from 'three';
export const MARGIN = 0.3, MAX_SPAN = 14, REMEASURE = 90, DOOR_TOP = 2.4;   // metres, tiles, frames, metres (the leaves reach 2.46)
export const roomCull = { on: true, doors: true, hidden: 0, tested: 0 };   // on / doors (shut doors block sight): tests and probes switch them off

const cross = (ax, az, bx, bz) => ax * bz - az * bx;
/** what an eye at (x, z), in tile units, can see: per tile the lowest height (m) in sight there, Infinity = none of it; null when the eye is inside a wall or off the deck.
 *  open(tx, ty) = sight passes the tile; shut(x, y, vertical) = a shut door on the edge at the tile's left (vertical) / top side; eye = its height (m), TS = tile size (m) */
export function seenTiles(W, H, x, z, open, shut = () => false, eye = 1.6, TS = 2.5, out = new Float32Array(W * H), wedge = new Float64Array(W * H * 5)) {
  const cx = Math.floor(x), cy = Math.floor(z); if (cx < 0 || cy < 0 || cx >= W || cy >= H || !open(cx, cy)) return null;
  out.fill(Infinity); out[cx + cy * W] = 0;
  // one quadrant at a time (they share the axis rows).  Inside one, a sight line only ever steps away from the eye, so each tile has at most two tiles it can be entered from.
  for (const sx of [1, -1]) for (const sy of [1, -1]) {
    const nx = sx > 0 ? W - cx : cx + 1, ny = sy > 0 ? H - cy : cy + 1, seen = new Uint8Array(nx * ny); seen[0] = 1;   // seen: 1 = sight goes on from here
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!i && !j) continue; const tx = cx + sx * i, ty = cy + sy * j; let has = false, ax = 0, az = 0, bx = 0, bz = 0, up = Infinity;   // the tile's wedge: from direction a round to b (cross(a, b) >= 0), and the flattest sight line into it (rise per tile; -Infinity = no door on the way)
      for (let side = 0; side < 2; side++) {
        const pi = side ? i : i - 1, pj = side ? j - 1 : j; if (pi < 0 || pj < 0) continue; const p = pi + pj * nx; if (!seen[p]) continue;
        // the shared edge as seen from the eye
        let ex0, ez0, ex1, ez1; if (side) { ez0 = ez1 = (sy > 0 ? ty : ty + 1) - z; ex0 = tx - x; ex1 = tx + 1 - x; } else { ex0 = ex1 = (sx > 0 ? tx : tx + 1) - x; ez0 = ty - z; ez1 = ty + 1 - z; }
        const far = Math.max(Math.hypot(ex0, ez0), Math.hypot(ex1, ez1));
        if (cross(ex0, ez0, ex1, ez1) < 0) { let t = ex0; ex0 = ex1; ex1 = t; t = ez0; ez0 = ez1; ez1 = t; }
        if (p) { const q = p * 5, a0 = wedge[q], a1 = wedge[q + 1], b0 = wedge[q + 2], b1 = wedge[q + 3];
          if (cross(ex0, ez0, a0, a1) > 0) { ex0 = a0; ez0 = a1; } if (cross(ex1, ez1, b0, b1) < 0) { ex1 = b0; ez1 = b1; }
          if (cross(ex0, ez0, ex1, ez1) < -1e-9) continue; }
        let u = p ? wedge[p * 5 + 4] : -Infinity;
        if (eye < DOOR_TOP && (side ? shut(tx, sy > 0 ? ty : ty + 1, false) : shut(sx > 0 ? tx : tx + 1, ty, true))) u = Math.max(u, (DOOR_TOP - eye) / far);   // over the leaves, where the door is farthest
        if (u < up) up = u;
        if (!has) { has = true; ax = ex0; az = ez0; bx = ex1; bz = ez1; } else { if (cross(ax, az, ex0, ez0) < 0) { ax = ex0; az = ez0; } if (cross(bx, bz, ex1, ez1) > 0) { bx = ex1; bz = ez1; } }
      }
      if (!has) continue; const nxd = Math.max(0, tx - x, x - tx - 1), nzd = Math.max(0, ty - z, z - ty - 1), low = up === -Infinity ? 0 : eye + up * Math.hypot(nxd, nzd), o = tx + ty * W;
      if (low < out[o]) out[o] = low; if (!open(tx, ty)) continue;
      const k = i + j * nx; seen[k] = 1; wedge[k * 5] = ax; wedge[k * 5 + 1] = az; wedge[k * 5 + 2] = bx; wedge[k * 5 + 3] = bz; wedge[k * 5 + 4] = up;
    }
  }
  return out;
}

const _b = new THREE.Box3(), hidden = [], foot = new WeakMap();   // object -> { x0, x1, z0, z1 around its origin, n: frames until measured again, skip }
let tiles = null, wedge = null, tilesFor = null, key = '', valid = false;
const pose = (o) => o.rotation.x * 3 + o.rotation.y + o.rotation.z * 7 + o.scale.x * 11 + o.scale.y * 13 + o.scale.z * 17;   // turned, tipped over or resized: its footprint is another
export function measure(o) {
  let skip = false; o.traverse(c => { if (c.isLight || c.isInstancedMesh || c.isSkinnedMesh || c.isPoints || c.isLine || c.isCamera || c.isSprite || c.userData.human || (c.isMesh && (!c.frustumCulled || [].concat(c.material).some(m => !m.depthTest)))) skip = true; });
  if (skip) return { skip, n: REMEASURE };
  o.updateWorldMatrix(true, true); const m = o.matrixWorld.elements; _b.setFromObject(o); if (_b.isEmpty()) return { skip: true, n: REMEASURE };
  // what moves inside it between two measurements: a door's leaves slide apart along the door, a spinning part turns its corners out
  const sl = o.userData.slide || 0; let sp = 0; o.traverse(c => { if (c.name === 'spin') sp = 0.4; }); const wide = _b.max.x - _b.min.x > _b.max.z - _b.min.z, px = sp + (wide ? sl : 0), pz = sp + (wide ? 0 : sl);
  _b.min.x -= px; _b.max.x += px; _b.min.z -= pz; _b.max.z += pz;
  return { skip: false, n: REMEASURE, x0: _b.min.x - m[12], x1: _b.max.x - m[12], z0: _b.min.z - m[14], z1: _b.max.z - m[14], y1: _b.max.y - m[13], ry: pose(o) };
}
export function ownMatrixOnly() {   // stands in for updateMatrixWorld on a hidden object: its own place stays right, its children wait
  if (this.matrixAutoUpdate) this.updateMatrix(); if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix); this.matrixWorldNeedsUpdate = true;
}
function sweep(list, W, H, TS) {
  for (const o of list) {
    if (!o.visible || o.isLight || o.isInstancedMesh || o.isCamera || o.userData.human) continue;
    let f = foot.get(o); if (!f) { f = measure(o); f.n -= (o.id * 7) % 60; foot.set(o, f); } else if (--f.n <= 0 || (!f.skip && f.ry !== pose(o))) { f = measure(o); foot.set(o, f); }
    if (f.skip) continue;
    const top = o.parent.matrixWorld.elements, p = o.position, X = top[12] + p.x, Z = top[14] + p.z, Y = top[13] + p.y + f.y1 + MARGIN;   // both lists sit under parents that are never turned
    const x0 = Math.floor((X + f.x0 - MARGIN) / TS), x1 = Math.floor((X + f.x1 + MARGIN) / TS), z0 = Math.floor((Z + f.z0 - MARGIN) / TS), z1 = Math.floor((Z + f.z1 + MARGIN) / TS);
    if (x1 - x0 > MAX_SPAN || z1 - z0 > MAX_SPAN || x0 < 0 || z0 < 0 || x1 >= W || z1 >= H) continue;
    roomCull.tested++; let see = false; for (let y = z0; y <= z1 && !see; y++) for (let x = x0; x <= x1; x++) if (tiles[x + y * W] <= Y) { see = true; break; }
    if (!see) { o.visible = false; o.updateMatrixWorld = ownMatrixOnly; hidden.push(o); }
  }
}
/** call right before drawing the deck; showRooms() right after */
export function cullRooms(world, scene, cam, TS) {
  showRooms(); roomCull.hidden = roomCull.tested = 0; if (!roomCull.on || !world || world.d.away) return;
  const W = world.W, H = world.H, g = world.grid; if (tilesFor !== world) { tilesFor = world; tiles = new Float32Array(W * H); wedge = new Float64Array(W * H * 5); key = ''; }
  const x = cam.position.x / TS, z = cam.position.z / TS, shutAt = new Set(); let k = x + '|' + z + '|' + cam.position.y + '|' + roomCull.doors;
  for (const d of world.doors || []) if (roomCull.doors && d.open < 0.003) { const e = d.f.ax ? [Math.round(d.f.x / TS), Math.floor(d.f.z / TS), 1] : [Math.floor(d.f.x / TS), Math.round(d.f.z / TS), 0]; const n = (e[0] + e[1] * (W + 1)) * 2 + e[2]; shutAt.add(n); } else k += ',' + d.f.x + ':' + d.f.z;
  if (k !== key) { key = k; valid = !!seenTiles(W, H, x, z, (tx, ty) => g[ty][tx] !== 1, (tx, ty, v) => shutAt.has((tx + ty * (W + 1)) * 2 + (v ? 1 : 0)), cam.position.y, TS, tiles, wedge); }
  if (!valid) return;
  sweep(world.group.children, W, H, TS); sweep(scene.children, W, H, TS); roomCull.hidden = hidden.length;
}
export function showRooms() { for (const o of hidden) { o.visible = true; delete o.updateMatrixWorld; } hidden.length = 0; }
