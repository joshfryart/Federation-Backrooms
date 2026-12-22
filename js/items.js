// Ship inventory in the game: what you find when you search a wall fixture. Data is compiled from docs/ship-inventory by tools/build-game-items.mjs.
// Missing file or room/fixture just means nothing is searchable there.
let DATA = null;
export async function loadItems() {
  try { const r = await fetch('./assets/data/ship-items.json'); if (r.ok) DATA = await r.json(); } catch (e) { console.warn('ship items failed', e); }
}
export const itemsReady = () => !!DATA;
export const SEARCHABLE = new Set(['locker', 'medcab', 'kit', 'shelf', 'rack', 'toolboard', 'hose']);
// examine text for a prop kind in a room: [name, real-world equivalent] (varied by tile), or null
export function examineProp(room, kind, tx = 0, ty = 0) {
  const l = DATA?.examine?.[room]?.[kind] || DATA?.examine?.corridor?.[kind]; if (!l || !l.length) return null;
  return l[Math.abs(tx * 7 + ty * 13) % l.length];
}
// small loose items for a room: [[name, real, shape 0 box | 1 cylinder | 2 flat]]
export const clutterFor = (room) => DATA?.clutter?.[room] || [];
// the raw stock list for a room's fixture ([[name, qty]]), for js/stowage.js; data = an optional ship-items.json object (tests)
export const fixtureList = (room, kind, data = DATA) => data?.rooms?.[room]?.[kind] || data?.rooms?.corridor?.[kind] || [];
export const setItemsData = (d) => { DATA = d; };   // tests: load ship-items.json without fetch
