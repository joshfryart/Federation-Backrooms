// The things of the Lost Property episode (js/episode.js): the Marigold's cargo container, shut or open with eleven sleep pods inside, and Button the caretaker robot.
//   lostContainer(open, lit, gone)   a THREE.Group, 2.2 m wide, door towards +z. lit: the pods still have power; gone: how many of the eleven are on their way to sickbay
//   buttonBot(awake, tag)      a THREE.Group, 0.95 m tall, looks towards +z. tag: somebody hung a paper tag on it.  buttonLook(g, want, near, dt, t) turns it and lets it blink
//   podTrolley()               two pods with somebody asleep in them, on a trolley, faces towards +z
//   elin()                     the woman who woke up: on a stool, in a borrowed blanket, a bowl of soup in her lap; null while there are no bodies to be had
//   powerCable()               the cable of the quiet favour, from the ceiling over the container's roof to the works
import * as THREE from 'three';
import { buildKit } from './world.js';
import { addInk } from './ink.js';
import { makeHuman } from './humans.js';

const HULL = 0xb5562c, EDGE = 0x5a2a1a, DUST = 0x8d6a52, STEEL = 0x6c737d, DARK = 0x22242c, CREAM = 0xf0e2c0, BLUE = 0x2f6fc0, SKIN = 0xc98d68, TEAL = [0.35, 1.5, 1.35], AMBER = [1.7, 1.0, 0.3], W = 2.2, H = 2.15, SLEEPERS = 11;
const ink = (g) => { addInk(g, () => true); return g; };

function shell(K) {
  K.box(W, 0.14, 2.2, 0, 0.07, EDGE, -1.1).box(W, 0.12, 2.2, 0, H - 0.06, HULL, -1.1).box(W, H, 0.1, 0, H / 2, HULL, -1.1);
  for (const x of [-1, 1]) { K.box(0.1, H, 2.2, x * (W / 2 - 0.05), H / 2, HULL, -1.1); for (let i = 0; i < 6; i++) K.box(0.05, H - 0.34, 0.12, x * (W / 2 + 0.02), H / 2, DUST, -0.95 + i * 0.34); for (const z of [-1.12, 1.0]) K.box(0.16, H + 0.04, 0.12, x * (W / 2 - 0.05), H / 2, EDGE, z); }
  K.box(W, 0.14, 0.1, 0, H - 0.07, EDGE, 1.02);
}
const leaf = (K, x, w, z = 1.02) => { K.box(w, H - 0.3, 0.07, x, H / 2, HULL, z); for (const y of [0.5, 1.07, 1.64]) K.box(w - 0.12, 0.09, 0.04, x, y, DUST, z + 0.07); K.cyl(0.03, H - 0.4, x + (x < 0 ? 1 : -1) * (w / 2 - 0.1), H / 2, STEEL, z + 0.09); };
function shut(K) { shell(K); leaf(K, -0.5, 0.96); leaf(K, 0.5, 0.96); K.box(0.34, 0.1, 0.06, 0, 1.02, STEEL, 1.12).box(0.62, 0.3, 0.02, -0.5, 1.36, CREAM, 1.13).box(0.44, 0.05, 0.01, -0.5, 1.42, DARK, 1.15).box(0.3, 0.04, 0.01, -0.56, 1.32, DARK, 1.15).box(0.2, 0.14, 0.02, 0.5, 1.36, 0xffffff, 1.13); }
// eleven pods lying head outwards, three by four; the twelfth place holds the works: a borrowed ladle on the coolant line and the big red handle
function ajar(K, lit, gone) {
  shell(K); let k = 0;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const x = (c - 1) * 0.64, y = 0.41 + r * 0.46; K.box(0.62, 0.44, 1.7, x, y, r % 2 ? STEEL : 0x7a828d, -1.0);
    if (c === 2 && r === 1) { K.box(0.5, 0.34, 0.03, x, y, DARK, 0.7).cyl(0.022, 0.46, x, y + 0.09, STEEL, 0.76, 'x').cyl(0.07, 0.05, x - 0.1, y - 0.02, STEEL, 0.72, 'y', false, 12).box(0.018, 0.2, 0.018, x - 0.04, y + 0.06, STEEL, 0.8).box(0.07, 0.22, 0.09, x + 0.14, y - 0.02, 0xd23a2a, 0.73); continue; }
    const empty = SLEEPERS - k++ <= gone; K.cyl(0.19, 0.05, x, y, DARK, 0.68, 'z', false, 20); if (!empty) K.cyl(0.115, 0.05, x, y - 0.01, [SKIN, 0x8a5a3c, 0xe0b090][(r + c) % 3], 0.71, 'z', false, 16).box(0.2, 0.07, 0.05, x, y + 0.1, [0x5a3420, 0x22242c, 0xb0642a, 0xc9c2b4][(r * 2 + c) % 4], 0.715).box(0.055, 0.014, 0.01, x - 0.045, y, DARK, 0.76).box(0.055, 0.014, 0.01, x + 0.045, y, DARK, 0.76);
    if (lit && !empty) K.box(0.4, 0.025, 0.02, x, y - 0.2, TEAL, 0.7, true).box(0.035, 0.035, 0.02, x + 0.26, y + 0.16, AMBER, 0.7, true);
  }
  for (const x of [-1, 1]) K.box(0.07, H - 0.3, 0.9, x * (W / 2 + 0.1), H / 2, HULL, 0.1);   // the leaves, folded right back along the sides
}
export function lostContainer(open, lit = true, gone = 0) { const g = ink(open ? buildKit(`marigold-${lit ? 'lit' : 'dark'}-${gone}`, (K) => ajar(K, lit, gone)) : buildKit('marigold-shut', shut)); g.name = 'marigold'; return g; }

function bot(K, awake, tag) {
  K.cyl(0.26, 0.42, 0, 0.42, CREAM, -0.26, 'y', false, 20).cyl(0.28, 0.06, 0, 0.24, BLUE, -0.28, 'y', false, 20).cyl(0.27, 0.05, 0, 0.62, BLUE, -0.27, 'y', false, 20).cyl(0.21, 0.2, 0, 0.77, CREAM, -0.21, 'y', false, 20).cyl(0.15, 0.06, 0, 0.9, BLUE, -0.15, 'y', false, 16);
  for (const x of [-1, 1]) K.cyl(0.11, 0.08, x * 0.2, 0.11, DARK, -0.11, 'x', false, 14).cyl(0.03, 0.26, x * 0.3, 0.46, STEEL, 0.0).cyl(0.045, 0.06, x * 0.3, 0.32, BLUE, -0.02, 'z');
  K.box(0.3, 0.13, 0.03, 0, 0.77, DARK, 0.18); if (!awake) for (const x of [-0.07, 0.07]) K.box(0.07, 0.014, 0.01, x, 0.76, STEEL, 0.21);
  K.cyl(0.05, 0.02, 0, 0.47, 0xd23a2a, 0.255, 'z', false, 12).cyl(0.012, 0.16, 0.06, 1.0, STEEL, -0.012).box(0.04, 0.04, 0.04, 0.06, 1.1, awake ? AMBER : DARK, -0.02, awake);
  if (tag) K.box(0.01, 0.14, 0.01, -0.08, 0.6, DARK, 0.33).box(0.24, 0.15, 0.012, -0.08, 0.47, TAG, 0.335).box(0.17, 0.016, 0.004, -0.08, 0.5, DARK, 0.344).box(0.12, 0.016, 0.004, -0.1, 0.45, DARK, 0.344);
}
export function buttonBot(awake = true, tag = false) {
  const g = ink(buildKit(`button-${awake ? 'on' : 'off'}${tag ? '-tag' : ''}`, (K) => bot(K, awake, tag))); g.name = 'button';
  if (awake) { const e = buildKit('button-eyes', (K) => { for (const x of [-0.07, 0.07]) K.cyl(0.034, 0.012, x, 0, TEAL, 0, 'z', true, 12); }); e.position.set(0, 0.77, 0.21); g.add(e); g.userData.eyes = e; }
  return g;
}
/** awake: it turns to whoever comes near (want: the yaw towards you), looks up with a small bob, and blinks */
export function buttonLook(g, want, home, near, dt, t) {
  const e = g.userData.eyes; if (!e) return; const to = near ? want : home, d = Math.atan2(Math.sin(to - g.rotation.y), Math.cos(to - g.rotation.y)), turn = Math.sign(d) * Math.min(Math.abs(d), dt * 2.2); g.rotation.y += turn;
  const b = t % 3.7, lid = b < 0.16 ? Math.abs(b - 0.08) / 0.08 : 1; e.scale.y = Math.max(0.08, lid); g.position.y = near ? Math.max(0, Math.sin(t * 5)) * 0.012 : 0; g.rotation.z = near && Math.abs(d) < 0.1 ? Math.sin(t * 0.9) * 0.03 : 0;
}

function trolley(K) {
  K.box(0.74, 0.06, 1.7, 0, 0.3, STEEL, -0.85); for (const x of [-0.3, 0.3]) for (const z of [-0.7, 0.7]) K.cyl(0.07, 0.05, x, 0.09, DARK, z - 0.07, 'x', false, 12).box(0.05, 0.16, 0.05, x, 0.2, STEEL, z - 0.025);
  for (let i = 0; i < 2; i++) { const y = 0.56 + i * 0.47; K.box(0.62, 0.44, 1.66, 0, y, i ? STEEL : 0x7a828d, -0.83).cyl(0.19, 0.05, 0, y, DARK, 0.82, 'z', false, 20).cyl(0.115, 0.05, 0, y - 0.01, [0x8a5a3c, SKIN][i], 0.85, 'z', false, 16).box(0.2, 0.07, 0.05, 0, y + 0.1, [0x22242c, 0xc9c2b4][i], 0.855); for (const x of [-0.045, 0.045]) K.box(0.055, 0.014, 0.01, x, y, DARK, 0.9); K.box(0.4, 0.025, 0.02, 0, y - 0.2, TEAL, 0.84, true).box(0.035, 0.035, 0.02, 0.26, y + 0.16, AMBER, 0.84, true); }
}
export function podTrolley() { const g = ink(buildKit('pod-trolley', trolley)); g.name = 'pods'; return g; }

const TAG = 0xf0b43c, CABLE = 0xf2c81e;
export function powerCable() {
  const g = ink(buildKit('marigold-cable', (K) => { const p = new THREE.CatmullRomCurve3([[0.62, 5.7, 0.35], [0.7, 4, 0.3], [0.62, 2.75, 0.4], [0.8, 2.24, 0.75], [0.98, 2.1, 1.2], [1.0, 1.3, 1.26], [1.0, 0.5, 1.2], [0.92, 0.42, 1.0], [0.84, 0.78, 0.84]].map(a => new THREE.Vector3(...a))); K._add(new THREE.TubeGeometry(p, 36, 0.055, 7), 0, 0, 0, CABLE); K.box(0.14, 0.14, 0.12, 0.84, 0.82, DARK, 0.8); })); g.name = 'cable'; return g;
}

const RUST = 0xa8483a, SEAT = 0.47;
const ELIN_LOOK = { id: 90417, family: 'Marsh', given: 'Elin', body: 'crew_f', rank: 0, uniform: 0xb9ab8e };
export function elin() {
  const m = makeHuman({ person: ELIN_LOOK, kind: ELIN_LOOK.body, uniform: ELIN_LOOK.uniform, kit: false }); if (!m) return null; const h = m.userData.human, g = new THREE.Group(), v = new THREE.Vector3(), at = (b) => (b ? b.getWorldPosition(v.clone()) : new THREE.Vector3());
  h.play('sitting_idle', { fade: 0 }); h.update(0.4); m.updateMatrixWorld(true); const hip = at(h.bones.pelvis), neck = at(h.bones.neck_01), hands = at(h.bones.hand_l).add(at(h.bones.hand_r)).multiplyScalar(0.5), dy = SEAT + 0.08 - hip.y;
  m.position.set(-hip.x, dy, -hip.z); g.add(m); g.add(ink(buildKit('elin-stool', (K) => K.cyl(0.21, 0.06, 0, SEAT - 0.03, 0x8a5a3c, -0.21, 'y', false, 18).cyl(0.05, SEAT - 0.06, 0, (SEAT - 0.06) / 2, STEEL, -0.05).cyl(0.17, 0.03, 0, 0.015, DARK, -0.17, 'y', false, 18))));
  const top = neck.y + dy - 0.03, low = SEAT + 0.02, cape = (r0, r1, flip) => { const q = new THREE.CylinderGeometry(r0, r1, top - low, 22, 3, true, 0.62, Math.PI * 2 - 1.24); if (flip) { const a = q.index.array; for (let i = 0; i < a.length; i += 3) { const x = a[i]; a[i] = a[i + 1]; a[i + 1] = x; } q.computeVertexNormals(); } return q; };
  const z = (neck.z - hip.z) * 0.5; g.add(ink(buildKit('elin-blanket', (K) => { K._add(cape(0.17, 0.34, false), 0, (top + low) / 2, z, RUST)._add(cape(0.155, 0.325, true), 0, (top + low) / 2, z, 0x7c3228); })));
  const b = hands.sub(hip); g.add(ink(buildKit('elin-bowl', (K) => K.cyl(0.085, 0.06, 0, 0, CREAM, -0.085, 'y', false, 18).cyl(0.07, 0.008, 0, 0.031, 0xd9832f, -0.07, 'y', false, 18)))); const bowl = g.children.at(-1); bowl.position.set(b.x, b.y + SEAT + 0.08 + 0.07, b.z + 0.05);
  g.name = 'elin'; g.userData.human = h; return g;
}
