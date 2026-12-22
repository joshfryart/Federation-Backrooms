// Away-team caves that look like caves (cel look): the ship's walls, doors, pipes and lamps of the generated map are switched off and one faceted rock shell stands in their
// place, with banded strata, stalactites and glowing crystals in the world's own colours (js/away.js siteLook). Same map, same collision, same lights; one merged rock mesh
// and one crystal mesh, so a cave draws in fewer calls than the corridors it replaces. main.js loadSite calls it once, after the World is built.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TS, WH } from './world.js'; import { ownRandom } from './roompaint.js';
const h3 = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 269.5 + z * 311.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, y, z) {   // smooth value noise, -1..1
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), L = (a, b, k) => a + (b - a) * k;
  const c = (i, j, k) => h3(X + i, Y + j, Z + k); return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
/** the rock shell as flat arrays. grid[y][x] === 1 is rock; at(x, y) gives a tile's centre. Pure, so it can be tested: { pos, kind } with kind 0 wall, 1 floor, 2 ceiling per triangle */
export function rockShell(grid, at, ts = TS, wh = WH) {
  const pos = [], kind = [], solid = (x, y) => (grid[y]?.[x] ?? 1) === 1, N = 4, half = ts / 2, [ox, oz] = at(0, 0);
  const wallDist = (x, z) => { const tx = Math.round((x - ox) / ts), ty = Math.round((z - oz) / ts); let d = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (solid(tx + i, ty + j)) { const cx = ox + (tx + i) * ts, cz = oz + (ty + j) * ts; d = Math.min(d, Math.hypot(Math.max(0, Math.abs(x - cx) - half), Math.max(0, Math.abs(z - cz) - half))); } return d; };
  // every surface moves through the same field, so neighbours meet without a gap: the walls bulge, the ceiling arches down to them, the floor stays flat to walk on
  const bend = (x, y, z) => { const k = Math.min(1, y / 0.5), a = 0.36; return [x + noise(x * 0.9, y * 0.8, z * 0.9 + 7) * a * (0.4 + 0.6 * k), y + (y > 0.01 ? noise(x * 0.8 + 31, y, z * 0.8) * 0.2 * (y / wh) - (y / wh) ** 2 * (0.1 + 0.75 * Math.exp(-wallDist(x, z) * 1.7)) : 0), z + noise(x * 0.9 + 17, y * 0.8, z * 0.9) * a * (0.4 + 0.6 * k)]; };
  const patch = (P, k, flip) => { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = [P(i / N, j / N), P((i + 1) / N, j / N), P((i + 1) / N, (j + 1) / N), P(i / N, (j + 1) / N)].map(p => bend(...p)), o = (i + j) % 2 ? [0, 1, 2, 0, 2, 3] : [0, 1, 3, 1, 2, 3]; if (flip) o.reverse(); for (const e of o) pos.push(...q[e]); kind.push(k, k); } };
  for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[y].length; x++) {
    if (solid(x, y)) continue; const [cx, cz] = at(x, y), x0 = cx - half, z0 = cz - half;
    patch((u, v) => [x0 + u * ts, 0, z0 + v * ts], 1, true); patch((u, v) => [x0 + u * ts, wh, z0 + v * ts], 2, false);
    if (solid(x, y - 1)) patch((u, v) => [x0 + u * ts, v * wh, z0], 0, false); if (solid(x, y + 1)) patch((u, v) => [x0 + u * ts, v * wh, z0 + ts], 0, true);
    if (solid(x - 1, y)) patch((u, v) => [x0, v * wh, z0 + u * ts], 0, true); if (solid(x + 1, y)) patch((u, v) => [x0 + ts, v * wh, z0 + u * ts], 0, false);
  }
  return { pos, kind };
}
export function caveSkin(world, pal) { return ownRandom(() => {
  for (const c of world.group.children) if (!c.userData.prop) c.traverse(o => { if (o.isMesh || o.isPoints || o.isSprite || o.isLine) o.layers.disableAll(); });   // off by layer: the lights stay, and code that shows or hides fittings keeps working
  const { pos, kind } = rockShell(world.grid, (x, y) => world.center(x, y)), col = new Float32Array(pos.length), wall = new THREE.Color(pal.wall), floor = new THREE.Color(pal.floor), glow = new THREE.Color(pal.accent), c = new THREE.Color(); const own = (k, sat, low) => { const t = k.getHSL({}, THREE.SRGBColorSpace); k.setHSL(t.h, Math.min(1, Math.max(t.s + 0.14, sat)), Math.max(t.l, low), THREE.SRGBColorSpace); };
  own(wall, 0.34, 0.34); own(floor, 0.3, 0.27); own(glow, 0.6, 0.5);   // strong enough to stay their own colour under the look's blue shadows
  for (let t = 0; t < kind.length; t++) {
    const i = t * 9, y = (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3, x = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, z = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
    if (kind[t] === 1) c.copy(floor).multiplyScalar(noise(x * 0.5, 3, z * 0.5) > 0.12 ? 1.3 : 0.95);
    else { const b = Math.floor((y + noise(x * 0.35, 9, z * 0.35) * 0.45) / 0.52); c.copy(wall).multiplyScalar([1.05, 0.7, 1.3, 0.55, 0.9][((b % 5) + 5) % 5]); if (((b % 5) + 5) % 5 === 2) c.lerp(glow, 0.45); if (kind[t] === 2) c.multiplyScalar(0.8); }
    for (let k = 0; k < 3; k++) { col[i + k * 3] = c.r; col[i + k * 3 + 1] = c.g; col[i + k * 3 + 2] = c.b; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  const rock = [g], gems = [], q = new THREE.Quaternion(), M = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  const cone = (list, r, h, x, y, z, dir, color, n) => { const k = new THREE.ConeGeometry(r, h, n).toNonIndexed(); k.deleteAttribute('uv'); k.translate(0, h / 2, 0); k.applyMatrix4(M.compose(new THREE.Vector3(x, y, z), q.setFromUnitVectors(up, dir.normalize()), new THREE.Vector3(1, 1, 1))); k.computeVertexNormals(); const a = new Float32Array(k.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = color.r; a[i + 1] = color.g; a[i + 2] = color.b; } k.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(k); };
  const dark = wall.clone().multiplyScalar(0.7), pale = glow.clone().lerp(new THREE.Color(0xffffff), 0.45), solid = (x, y) => (world.grid[y]?.[x] ?? 1) === 1;
  for (let y = 0; y < world.grid.length; y++) for (let x = 0; x < world.grid[y].length; x++) {
    if (solid(x, y)) continue; const [cx, cz] = world.center(x, y), r = (k) => h3(x, k, y);
    if (r(1) < 0.55) for (let i = 0; i < 2 + r(2) * 3; i++) { const h = 0.25 + r(10 + i) * 0.75; cone(rock, 0.08 + h * 0.13, h, cx + (r(20 + i) - 0.5) * 2, WH - 0.12, cz + (r(30 + i) - 0.5) * 2, new THREE.Vector3((r(40 + i) - 0.5) * 0.15, -1, 0.02), dark, 6); }
    const W = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => solid(x + dx, y + dy)); if (!W.length || r(3) > 0.55) continue;
    const [dx, dy] = W[Math.floor(r(4) * W.length)], high = r(5) < 0.35, bx = cx + dx * 1.0 + (dy ? (r(6) - 0.5) * 1.4 : 0), bz = cz + dy * 1.0 + (dx ? (r(6) - 0.5) * 1.4 : 0);
    for (let i = 0; i < 5; i++) cone(gems, 0.06 + r(50 + i) * 0.07, 0.28 + r(60 + i) * 0.55, bx + (r(70 + i) - 0.5) * 0.34, high ? 1.7 : -0.02, bz + (r(80 + i) - 0.5) * 0.34, new THREE.Vector3(-dx * (high ? 1 : 0.35) + (r(90 + i) - 0.5) * 0.9, high ? 0.2 + r(95 + i) * 0.5 : 1, -dy * (high ? 1 : 0.35) + (r(100 + i) - 0.5) * 0.9), i % 2 ? pale : glow, 5);
  }
  const m = new THREE.Mesh(mergeGeometries(rock), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })); m.name = 'cave_rock'; m.receiveShadow = true; world.group.add(m);
  if (gems.length) { const e = new THREE.Mesh(mergeGeometries(gems), new THREE.MeshBasicMaterial({ vertexColors: true })); e.name = 'cave_crystals'; world.group.add(e); }
  return m;
}); }
