// Static game data: ships, room types, perks, NPC lines.

export { SHIPS } from './ships.js';   // ten province-named ships in five hull classes

// Room types. weight = spawn weight, size = [minTiles, maxTiles]
export const ROOMS = {
  bridge:      { label: 'Bridge',            floor: 0x3a3f55, weight: 1, size: [5, 5] },
  engineering: { label: 'Engineering',       floor: 0x555a4a, weight: 2, size: [5, 5], big: [7, 7], bigP: 0.35 },
  sickbay:     { label: 'Sickbay',           floor: 0x9fc5c0, weight: 2, size: [3, 5] },
  mess:        { label: 'Galley',            floor: 0x7a6650, weight: 2, size: [3, 5], big: [7, 9], bigP: 0.7 },
  transporter: { label: 'Beam Room',  floor: 0x444a55, weight: 2, size: [3, 3] },
  shuttlebay:  { label: 'Shuttlebay',        floor: 0x4a4d52, weight: 2, size: [5, 5], big: [7, 9], bigP: 0.4 },
  cargo:       { label: 'Cargo Bay',         floor: 0x5a5448, weight: 3, size: [3, 5], big: [7, 9], bigP: 0.3 },
  holodeck:    { label: 'Holo-Playroom',          floor: 0x111111, weight: 2, size: [5, 5] },
  quarters:    { label: 'Crew Quarters',     floor: 0x6a5a58, weight: 3, size: [3, 3] },
  arboretum:   { label: 'Arboretum',         floor: 0x3d5a35, weight: 1, size: [5, 5], big: [7, 9], bigP: 0.5 },
  // rooms from the ship inventory (docs/ship-inventory): weight 0 = only rolled where a zone's weights ask for them (js/ships.js ZONES)
  readyroom:   { label: 'Ready Room',        floor: 0x4a4552, weight: 0, size: [3, 3] },
  brig:        { label: 'Brig',              floor: 0x4c5058, weight: 0, size: [3, 5] },
  armory:      { label: 'Armory',            floor: 0x3f4448, weight: 0, size: [3, 3] },
  gym:         { label: 'Fitness Centre',    floor: 0x5a6a5c, weight: 0, size: [3, 5] },
  lab:         { label: 'Science Lab',       floor: 0x5c6e7a, weight: 0, size: [3, 5] },
  laundry:     { label: 'Laundry',           floor: 0x6a6a72, weight: 0, size: [3, 3] },
  lounge:      { label: 'Crew Lounge',       floor: 0x6a5666, weight: 0, size: [3, 5] },
  workshop:    { label: 'Machine Shop',      floor: 0x50524a, weight: 0, size: [3, 5] },
  plant:       { label: 'Plant Room',        floor: 0x4a5a58, weight: 0, size: [3, 5] },
  morgue:      { label: 'Morgue',            floor: 0x70828a, weight: 0, size: [3, 3] },
  datacore:    { label: 'Computer Core',     floor: 0x384660, weight: 0, size: [3, 5] },
  stores:      { label: 'Stores',            floor: 0x655e4c, weight: 0, size: [3, 5] },
  atrium:      { label: 'Atrium',            floor: 0x5f7060, weight: 0, size: [5, 7] },   // tall (5.6 m) garden court, Habitat only (ships.js); catwalk mezzanine, trees and benches
  washroom:    { label: 'Washroom',          floor: 0x7a9098, weight: 0, size: [3, 3] },
  airlock:     { label: 'EVA Prep',          floor: 0x555a60, weight: 0, size: [3, 3] },
  jefferies:   { label: 'Jiffy Tube',          floor: 0x3a3d42, weight: 0, size: [1, 1] },   // crawl ducts; carved by generate(), never rolled as a room
};

// Fleet ranks: [title, solid pips, hollow pips] — worn on the right side of the collar
export const RANKS = [['Crewman', 0, 0], ['Ensign', 1, 0], ['Lieutenant J.G.', 1, 1], ['Lieutenant', 2, 0], ['Lt. Commander', 2, 1], ['Commander', 3, 0], ['Captain', 4, 0]];

export function pick(arr, rnd = Math.random) { return arr[Math.floor(rnd() * arr.length)]; }

// Seedable PRNG
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** a post in the middle of a sentence: 'galley chief', 'EPS technician' */
export const postName = (title) => String(title || '').replace(/[A-Z][a-z]+/g, (w) => w.toLowerCase());
/** a room in the middle of a sentence: "the Beam Room, deck 4", but "Engineering, deck 5" */
/** 'a hand torch', 'an antique sextant' */
export const an = (name) => `${/^[aeiou]/i.test(name || '') ? 'an' : 'a'} ${name}`;
export const theRoom = (label) => /^(Engineering|Sickbay|Stores|Crew Quarters|EVA Prep)\b/.test(label || '') ? label : `the ${label}`;
/** the same with its little word: 'on the Bridge, deck 1', 'in Sickbay' */
export const inThe = (label) => `${/^Bridge\b/.test(label || '') ? 'on' : 'in'} ${theRoom(label)}`;
/** where a room id is, inside a sentence: 'on the bridge', 'in the galley' */
const IN = { bridge: 'on the bridge', engineering: 'in Engineering', sickbay: 'in sickbay', stores: 'in stores', quarters: 'in crew quarters', airlock: 'in EVA prep', jefferies: 'in a Jiffy tube' };
export const inRoom = (k) => IN[k] || (ROOMS[k]?.label ? `in the ${ROOMS[k].label.toLowerCase()}` : 'in the corridor');
export const roomLabel = (k) => ROOMS[k]?.label || k;   // the name on the door, for lists
