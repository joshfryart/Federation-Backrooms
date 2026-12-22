// node tools/test-hands.mjs   every hands-on motion (js/hands/acts.js) is played by its own auto() hand on many seeds, and left alone; every job's plan is well formed
import { ACTS, make, autoPlay } from '../js/hands/acts.js';
import { rng } from '../js/jobs/kit.js';
export function handsTests(fail = (m) => { console.log('FAIL', m); process.exitCode = 1; }) {
  const V = { spray: [{}, { fire: 1, pin: 1 }, { coat: 1 }], crank: [{}, { n: 4, turns: 1.5, dir: -1 }], wrench: [{}, { n: 1 }, { n: 2, loose: 1 }], lever: [{}, { n: 6, only: 2 }, { n: 4 }, { a0: 0.9, a1: -0.9 }], place: [{}, { match: 1, n: 4 }], swap: [{}, { bad: 2 }], carry: [{}, { rub: 1 }], trace: [{}, { heat: 1 }, { path: 'ring' }, { path: 'box' }], pour: [{}, { n: 3 }], draw: [{ n: 2 }], probe: [{}, { bad: 0 }], push: [{}, { n: 2, m: 1.6 }], strap: [{}, { checked: 1 }] };
  let n = 0; const times = {};
  for (const k in ACTS) for (const p of V[k] || [{}]) for (const calm of [false, true]) for (let s = 1; s <= 12; s++) {
    const a = make(k, p, rng(s * 977), { calm }), r = autoPlay(a, 90); n++; (times[k] ??= []).push(r.t);
    if (!r.done) fail(`hands: ${k} ${JSON.stringify(p)} seed ${s}${calm ? ' calm' : ''} not finished: prog ${a.prog.toFixed(2)} (${a.note})`); else if (r.faults) fail(`hands: ${k} ${JSON.stringify(p)} seed ${s}: ${r.faults} faults in good play (${r.why})`);
    const b = make(k, p, rng(s * 977), { calm }); for (let i = 0; i < 300; i++) b.tick(1 / 30, { x: 0, y: -0.3, down: false }); if (b.done) fail(`hands: ${k} finishes by itself`);
  }
  return { n, times };
}
if (process.argv[1]?.endsWith('test-hands.mjs')) { const r = handsTests(); console.log(r.n, 'plays'); for (const k in r.times) console.log(k.padEnd(8), (r.times[k].reduce((a, b) => a + b) / r.times[k].length).toFixed(1), 's'); }
