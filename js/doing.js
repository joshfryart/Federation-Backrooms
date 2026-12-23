// Doing it (js/fixtures.js gives the words, this gives the moment): sit down and you sit, lie down and you look at the ceiling and close
// your eyes, the treadmill runs under you, the sink splashes. Your body stays where it stood; only the view goes, so nothing can get stuck.
//
//   ACTS[kind]            how a fitting is used (missing kinds: 'look', a short lean in)
//   new Doing({ start, target, act, sound, dark, done, calm })      .tick(dt) -> false when it is over      .stop()      .view (offsets for the camera)
// Plain logic, no three.js and no DOM: tools/test.mjs section 'fixtures' runs every act in node.

const sit = (o = {}) => ({ pose: 'sit', eye: 1.15, at: 1.1, stay: true, ...o }), lie = (o = {}) => ({ pose: 'lie', eye: 0.95, at: 4.4, stay: true, ...o });
export const ACTS = {
  look: { pose: 'look', secs: 1, down: -0.12, snd: [[9, 'flick']] },
  bunk: lie(), platform_bed: lie(), exam_couch: sit(), sofa: sit({ eye: 1.05 }), bench: sit(), lonechair: sit(), stool: sit({ eye: 1.3 }),
  treadmill: { pose: 'run', secs: 8, eye: 1.8, say: 'Running', snd: [[1 / 2.8, 'step', 0.16], [1.4, 'breath', 0.07]] },
  exercise_bike: { pose: 'ride', secs: 7, eye: 1.5, say: 'Riding', snd: [[0.8, 'whir', 0.03], [1.7, 'breath', 0.07]] },
  dumbbell_rack: { pose: 'lift', secs: 6.4, say: 'Lifting', snd: [[1.6, 'breath', 0.12]], end: ['clang', 0.1] },
  table: sit({ eye: 1.2 }),
  sparring_set: { pose: 'hit', secs: 4.8, say: 'Sparring', snd: [[0.6, 'thud', 0.3], [1.8, 'breath', 0.09]] },
  arcade: { pose: 'look', secs: 5, down: -0.2, say: 'Playing', snd: [[0.45, 'chirp'], [1.3, 'chip']] },
  pool_table: { pose: 'look', secs: 3.6, down: -0.45, say: 'Playing', snd: [[1.2, 'flick']] },
  card_table: { pose: 'look', secs: 3.6, down: -0.5, say: 'Dealing', snd: [[0.5, 'flick']] },
  range: { pose: 'look', secs: 4.5, down: -0.45, say: 'Cooking', hands: true, snd: [[0.4, 'splash', 0.02]], end: ['ding'] },
  servery: { pose: 'look', secs: 1.4, down: -0.3, hands: true, snd: [[9, 'flick']] },
  bar: { pose: 'look', secs: 1.8, down: -0.35, say: 'Pouring', hands: true, snd: [[0.6, 'splash', 0.05]] },
  sinkunit: { pose: 'look', secs: 3.2, down: -0.65, say: 'Washing', snd: [[0.5, 'splash', 0.07]] },
  plant: { pose: 'look', secs: 1.8, down: -0.3, say: 'Watering', snd: [[0.6, 'splash', 0.05]] },
  growbed: { pose: 'look', secs: 3, down: -0.5, say: 'Tending', snd: [[0.8, 'splash', 0.03]] },
  labbench: { pose: 'look', secs: 2.4, down: -0.4, say: 'Analysing', snd: [[0.8, 'chirp']] },
  spectrometer: { pose: 'look', secs: 2.4, down: -0.3, say: 'Analysing', snd: [[0.8, 'chirp']] },
  fumehood: { pose: 'look', secs: 2.6, down: -0.3, say: 'Working', snd: [[1.2, 'whir', 0.03]] },
  eat: { pose: 'look', secs: 4, down: -0.35, say: 'Eating', snd: [[0.9, 'flick']] }, drink: { pose: 'look', secs: 2.4, down: 0.2, say: 'Drinking', snd: [[0.8, 'splash', 0.02]] },
  shuttle: { pose: 'look', secs: 1.6, snd: [[9, 'panel']] },
};
export const actFor = (kind) => ACTS[kind] || ACTS.look;
const ease = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const IN = 0.7, OUT = 0.45;

export class Doing {
  /** start { x, z, eye, yaw, pitch }: you; target { x, z }: the fitting; sound: the game's sound object; dark(k): shut the eyes; done(): the words and what it does to you */
  constructor(o) {
    Object.assign(this, { calm: false, sound: null, dark: () => {}, done: () => {} }, o); this.t = 0; this.out = -1; this.said = false; this.next = (this.act.snd || []).map(([every]) => every > 5 ? 0.1 : IN * 0.8);
    const dx = this.target.x - this.start.x, dz = this.target.z - this.start.z, d = Math.hypot(dx, dz) || 1; this.dir = [dx / d, dz / d]; this.dist = d;
    this.view = { x: 0, y: 0, z: 0, pitch: 0, roll: 0, turn: 0 };   // turn: how much to add to P.yaw this frame (you can still look round)
    this.yaw0 = 0; this.goal = this.act.pose === 'sit' ? turn(Math.atan2(dx, dz) - this.start.yaw) : 0;   // sitting: you turn your back to the seat
  }
  /** settled: sitting or lying, until you get up */
  get resting() { return !!this.act.stay && this.out < 0; }
  get left() { return this.act.stay ? 0 : Math.max(0, this.act.secs - this.t); }
  prompt() { const A = this.act; if (this.out >= 0) return ''; if (A.stay) return this.said ? '[E] Get up' : ''; return A.say ? `${A.say}… ${Math.min(99, Math.floor(this.t / A.secs * 100))}%` : ''; }
  /** get up / stop early: a timed job that is not finished gives nothing */
  stop() { if (this.out < 0) { this.out = 0; this.k0 = ease(this.t / IN); if (this.lids) { this.lids = false; this.dark(0); } } }
  finish() { if (this.said) return; this.said = true; this.done(); }
  tick(dt) {
    const A = this.act, S = this.sound, V = this.view, q = this.calm ? 0.2 : 1; this.t += dt; const t = this.t;
    if (this.out >= 0) this.out += dt; else {
      (A.snd || []).forEach(([every, fn, vol], i) => { if (t >= this.next[i]) { this.next[i] += every; S?.[fn]?.(vol); if (A.pose === 'hit' && fn === 'thud') this.hitT = t; } });
      if (A.pose === 'lie') { const shut = t > 1.4 && t < A.at; if (shut !== !!this.lids) { this.lids = shut; this.dark(shut ? 0.92 : 0); } }
      if (A.stay) { if (t >= A.at) this.finish(); } else if (t >= A.secs) { if (A.end) S?.[A.end[0]]?.(A.end[1]); this.finish(); this.stop(); }
    }
    const k = this.out < 0 ? ease(t / IN) : this.k0 * (1 - ease(this.out / OUT)), on = A.pose === 'look' || A.pose === 'lift' || A.pose === 'hit' ? Math.min(0.3, this.dist * 0.2) : this.dist;
    V.x = this.dir[0] * on * k; V.z = this.dir[1] * on * k; V.y = A.eye ? (A.eye - this.start.eye) * k : 0; V.pitch = (A.down || 0) * k; V.roll = 0; V.turn = 0;
    if (this.goal && this.out < 0) { const y = this.goal * ease(t / IN); V.turn = y - this.yaw0; this.yaw0 = y; }
    if (A.pose === 'lie') V.pitch = 0.95 * k;
    else if (A.pose === 'run') { V.y += Math.abs(Math.sin(t * Math.PI * 2.8)) * 0.07 * k * q; V.roll = Math.sin(t * Math.PI * 2.8) * 0.012 * k * q; }
    else if (A.pose === 'ride') V.roll = Math.sin(t * 5) * 0.02 * k * q;
    else if (A.pose === 'lift') { const s = Math.sin(t * Math.PI * 2 / 1.6); V.y += s * 0.05 * k * q; V.pitch = (-0.25 + s * 0.12 * q) * k; }
    else if (A.pose === 'hit') { const h = Math.max(0, 1 - (t - (this.hitT ?? -9)) / 0.25); V.x += this.dir[0] * h * 0.12 * q; V.z += this.dir[1] * h * 0.12 * q; V.roll = (Math.round(t / 0.6) % 2 ? 1 : -1) * h * 0.03 * q; }
    return !(this.out >= OUT);
  }
}
