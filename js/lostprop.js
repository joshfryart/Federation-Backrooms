// The things of the Lost Property episode (js/episode.js): the Marigold's cargo container, shut or open with two sleep pods inside, and Button the caretaker robot.
//   lostContainer(open, lit)   a THREE.Group, 2.2 m wide, door towards +z. lit: the pods still have power
//   buttonBot(awake)           a THREE.Group, 0.95 m tall, looks towards +z
import * as THREE from 'three';
import { buildKit } from './world.js';
import { addInk } from './ink.js';

const HULL = 0xb5562c, EDGE = 0x5a2a1a, DUST = 0x8d6a52, STEEL = 0x6c737d, DARK = 0x22242c, CREAM = 0xf0e2c0, BLUE = 0x2f6fc0, SKIN = 0xc98d68, TEAL = [0.35, 1.5, 1.35], AMBER = [1.7, 1.0, 0.3], W = 2.2, H = 2.15;
const ink = (g) => { addInk(g, () => true); return g; };

function shell(K) {
  K.box(W, 0.14, 2.2, 0, 0.07, EDGE, -1.1).box(W, 0.12, 2.2, 0, H - 0.06, HULL, -1.1).box(W, H, 0.1, 0, H / 2, HULL, -1.1);
  for (const x of [-1, 1]) { K.box(0.1, H, 2.2, x * (W / 2 - 0.05), H / 2, HULL, -1.1); for (let i = 0; i < 6; i++) K.box(0.05, H - 0.34, 0.12, x * (W / 2 + 0.02), H / 2, DUST, -0.95 + i * 0.34); for (const z of [-1.12, 1.0]) K.box(0.16, H + 0.04, 0.12, x * (W / 2 - 0.05), H / 2, EDGE, z); }
  K.box(W, 0.14, 0.1, 0, H - 0.07, EDGE, 1.02);
}
const leaf = (K, x, w, z = 1.02) => { K.box(w, H - 0.3, 0.07, x, H / 2, HULL, z); for (const y of [0.5, 1.07, 1.64]) K.box(w - 0.12, 0.09, 0.04, x, y, DUST, z + 0.07); K.cyl(0.03, H - 0.4, x + (x < 0 ? 1 : -1) * (w / 2 - 0.1), H / 2, STEEL, z + 0.09); };
function shut(K) { shell(K); leaf(K, -0.5, 0.96); leaf(K, 0.5, 0.96); K.box(0.34, 0.1, 0.06, 0, 1.02, STEEL, 1.12).box(0.62, 0.3, 0.02, -0.5, 1.36, CREAM, 1.13).box(0.44, 0.05, 0.01, -0.5, 1.42, DARK, 1.15).box(0.3, 0.04, 0.01, -0.56, 1.32, DARK, 1.15).box(0.2, 0.14, 0.02, 0.5, 1.36, 0xffffff, 1.13); }
function pod(K, x, lit) {
  K.box(0.66, 1.86, 0.5, x, 1.08, STEEL, -0.95).box(0.56, 1.66, 0.04, x, 1.08, DARK, -0.45);
  K.box(0.36, 0.86, 0.12, x, 0.86, 0x4a5a7a, -0.42).cyl(0.13, 0.12, x, 1.5, SKIN, -0.46, 'z', false, 14).box(0.28, 0.1, 0.1, x, 1.62, 0x5a3420, -0.44).box(0.1, 0.02, 0.01, x - 0.06, 1.5, DARK, -0.335).box(0.1, 0.02, 0.01, x + 0.07, 1.5, DARK, -0.335);
  if (lit) K.box(0.05, 1.6, 0.05, x - 0.27, 1.08, TEAL, -0.4, true).box(0.05, 1.6, 0.05, x + 0.27, 1.08, TEAL, -0.4, true).box(0.3, 0.05, 0.03, x, 1.93, AMBER, -0.44, true);
}
function ajar(K, lit) {
  shell(K); pod(K, -0.55, lit); pod(K, 0.3, lit);
  for (const x of [-1, 1]) K.box(0.07, H - 0.3, 0.9, x * (W / 2 + 0.06), H / 2, HULL, 1.05);   // the leaves, folded right back
  K.box(0.3, 1.3, 0.24, 0.86, 0.8, DARK, -0.7).cyl(0.025, 0.5, 0.7, 1.52, STEEL, -0.5, 'x').cyl(0.08, 0.06, 0.92, 1.5, STEEL, -0.52, 'y', false, 12).box(0.09, 0.3, 0.06, 0.92, 1.02, 0xd23a2a, -0.46);   // the works: a borrowed ladle on the coolant line, the big red handle
  for (const [x, y] of [[-0.1, 0.16], [0.35, 0.17], [-0.6, 0.16]]) K.cyl(0.035, 0.9, x, y, 0x18181c, 0.1, 'x');
}
export function lostContainer(open, lit = true) { const g = ink(open ? buildKit(lit ? 'marigold-lit' : 'marigold-dark', (K) => ajar(K, lit)) : buildKit('marigold-shut', shut)); g.name = 'marigold'; return g; }

function bot(K, awake) {
  K.cyl(0.26, 0.42, 0, 0.42, CREAM, -0.26, 'y', false, 20).cyl(0.28, 0.06, 0, 0.24, BLUE, -0.28, 'y', false, 20).cyl(0.27, 0.05, 0, 0.62, BLUE, -0.27, 'y', false, 20).cyl(0.21, 0.2, 0, 0.77, CREAM, -0.21, 'y', false, 20).cyl(0.15, 0.06, 0, 0.9, BLUE, -0.15, 'y', false, 16);
  for (const x of [-1, 1]) K.cyl(0.11, 0.08, x * 0.2, 0.11, DARK, -0.11, 'x', false, 14).cyl(0.03, 0.26, x * 0.3, 0.46, STEEL, 0.0).cyl(0.045, 0.06, x * 0.3, 0.32, BLUE, -0.02, 'z');
  K.box(0.3, 0.13, 0.03, 0, 0.77, DARK, 0.18); if (awake) for (const x of [-0.07, 0.07]) K.cyl(0.034, 0.012, x, 0.77, TEAL, 0.21, 'z', true, 12); else for (const x of [-0.07, 0.07]) K.box(0.07, 0.014, 0.01, x, 0.76, STEEL, 0.21);
  K.cyl(0.05, 0.02, 0, 0.47, 0xd23a2a, 0.255, 'z', false, 12).cyl(0.012, 0.16, 0.06, 1.0, STEEL, -0.012).box(0.04, 0.04, 0.04, 0.06, 1.1, awake ? AMBER : DARK, -0.02, awake);
  K.cyl(0.05, 0.09, 0.3, 0.37, BLUE, 0.05, 'y', false, 14);   // the mug
}
export function buttonBot(awake = true) { const g = ink(buildKit(awake ? 'button-on' : 'button-off', (K) => bot(K, awake))); g.name = 'button'; return g; }
