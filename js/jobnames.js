// Where job gear goes and what it is (js/jobgear.js builds it): pure logic, no three.js, so node tests drive it.
//   gearKind(name)           -> 'panel' | 'case' | 'plate'
//   doorTiles(world, rect)   -> [[tx, ty]]
//   caseSpot(world, tx, ty)  -> { x, z, ry }  a panel or case stands with its back to the wall when the tile has one
const PLATE = /^plate \d|deck (plate|hatch)|\bpad\b(?!.*(lock|sheet|breaker|cable))|\bmark(ing)?\b|\bfloor\b|\bfoot\b|\bknot\b|centreline|\bramp\b/i;
const CASE = /\b(bins?|trays?|bottles?|crates?|kit|racks?|pallets?|shelf|samples?|tub|stack|cases?|cart|sled|trolley|tubes|props|dose|zappers?|bag|cartridges?|charge|menu|locker|carton|strap|suit|slot|containers?|packs?|forceps|tools?|canisters?)\b/i;
export const gearKind = (name) => /\b(panel|port|plate,|zone plate|reader|valve|door|diagnostic|dial)\b/i.test(name) ? 'panel' : PLATE.test(name) ? 'plate' : CASE.test(name) ? 'case' : 'panel';

/** the tiles of a room you step onto from outside it */
export function doorTiles(w, rect) {
  const g = w.d.grid, inR = (x, y) => x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h, out = [];
  for (let y = rect.y; y < rect.y + rect.h; y++) for (let x = rect.x; x < rect.x + rect.w; x++) if (g[y]?.[x] === 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !inR(x + dx, y + dy) && g[y + dy]?.[x + dx] === 0)) out.push([x, y]);
  return out;
}
export function caseSpot(w, tx, ty) {
  const [cx, cz] = w.center(tx, ty); for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (w.d.grid[ty + dy]?.[tx + dx] === 1) return { x: cx + dx * 0.85, z: cz + dy * 0.85, ry: Math.atan2(-dx, -dy) };
  return { x: cx, z: cz, ry: 0 };
}
