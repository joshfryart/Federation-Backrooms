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
  for (const k of ['scan', 'shine']) for (const p of [{ n: 2 }, { n: 3, W: 0.32, H: 0.06 }]) for (let s = 1; s <= 200; s++) { const S = make(k, p, rng(s * 977), {}).spots; for (let i = 0; i < S.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(S[i].x - S[j].x, S[i].y - S[j].y) < 0.03) fail(`hands: ${k} seed ${s}: two spots on top of each other`); }
  for (let s = 1; s <= 20; s++) { const a = make('pump', {}, rng(s * 977), {}); a.v = a.lo + 0.001; for (let i = 0; i < 60; i++) a.tick(1 / 30, { x: 0, y: -0.3, down: false }); if (!a.done) fail(`hands: pump seed ${s}: let go as the needle enters the green and it does not count`); }
  return { n, times };
}
// ---- browser: a desk job and a room job done by hand in the real game: finger, keys, Back, both modes
export async function handsBrowser(page, fail) {
  const { installHelpers } = await import('./test-helpers.mjs'); await installHelpers(page);
  await page.evaluate(() => { document.exitPointerLock?.(); window.__jmLock = __game.G.menus.lock; __game.G.menus.lock = () => null; });
  const R = await page.evaluate(async () => {
    const { autoFinger } = await import('/js/hands/acts.js'), g = __game, G = g.G, H = G.hands, P = g.P, out = {}, hide = () => document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
    g.newRun(); hide(); g.setQuality('low'); G.phase = 'play'; G.hp = G.maxHp = 1e6; g.CFG.calm = false; const restore = __T.quiet();
    const D = g.duty, deck = G.shipDeck + 1, l = D.loops[0], w = g.world; let t = 0, here = null; for (const r of w.d.rooms) { if (here || r.w < 3 || r.h < 3) continue; for (let y = r.y; y < r.y + r.h && !here; y++) for (let x = r.x; x < r.x + r.w && !here; x++) { const [cx, cz] = w.center(x, y); if (__T.open(cx, cz, 0.3)) { here = r; P.x = cx; P.z = cz; P.vx = P.vz = 0; } } }
    const step = (n = 1) => { for (let i = 0; i < n; i++) { t += 1 / 30; g.step(1 / 30, t); } };
    const set = (billet, jtype, label, room = here.type) => { if (D.busy) D.busy = null; Object.assign(l, { billet, jtype, label, room, spot: 'console', sys: '', state: 'due', dueAt: D.t }); D.setPlace(deck, room); };
    const ptr = (type, x, y, pt) => { const [a, b] = H.K.toScreen(x, y); H.el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: pt, button: 0, clientX: (a + 1) / 2 * innerWidth, clientY: (1 - b) / 2 * innerHeight })); };
    const key = (code, dn) => dispatchEvent(new KeyboardEvent(dn ? 'keydown' : 'keyup', { code, key: code, bubbles: true, cancelable: true }));
    const byFinger = (o) => { const h = { x: 0, y: -0.25, down: false }; let dn = false, act = null, f = 0; for (; f < 30 * 120 && H.open; f++) { if (H.act !== act) { act = H.act; h.x = 0; h.y = -0.25; h.down = false; } if (act && !act.done) { autoFinger(act, h, 1 / 30); if (h.down !== dn) ptr(h.down ? 'pointerdown' : 'pointerup', h.x, h.y, 'touch'); else if (dn) ptr('pointermove', h.x, h.y, 'touch'); dn = h.down; } else if (dn) { ptr('pointerup', h.x, h.y, 'touch'); dn = false; } step(1); } o.sec = +(f / 30).toFixed(1); if (H.open) o.stuck = [H.step?.name, H.act?.prog, H.act?.note]; };
    // a desk job by finger, start to end
    let o = out.desk = {}; set('co', 'loop', 'Department status review'); const x0 = P.x, z0 = P.z; const r = g.startJob(l); o.ok = r.ok && r.hands; o.open = H.open; o.layer = G.ui.has('hands'); o.faultsRef = H.bench; byFinger(o); o.faults = o.faultsRef.faults; o.why = o.faultsRef.events.filter(e => e.type === 'fault').map(e => e.why).join('|'); delete o.faultsRef; o.closed = !H.open && !G.ui.has('hands') && !document.body.classList.contains('hands-on'); o.q = D.busy?.q; o.stood = Math.hypot(P.x - x0, P.z - z0) < 0.05;
    // keys move the hand and do not walk; the second job is refused; Esc leaves it due
    o = out.keys = {}; set('co', 'loop', 'Department status review'); g.startJob(l); step(2); const q0 = H.q.x; key('ArrowRight', true); step(8); key('ArrowRight', false); o.moved = H.q.x - q0; const q1 = H.q.x; key('ShiftLeft', true); key('ArrowLeft', true); step(16); key('ArrowLeft', false); key('ShiftLeft', false); o.slow = (q1 - H.q.x) / 2; key('KeyE', true); step(2); o.grip = H.q.down; key('KeyE', false); step(1); o.let = !H.q.down; o.second = g.startJob(l).ok; key('Escape', true); key('Escape', false); step(2); o.left = !H.open && l.state === 'due' && !D.busy;
    // three mistakes: still done, logged as rushed
    o = out.rush = {}; set('co', 'loop', 'Department status review'); g.startJob(l); const b = H.bench; for (let i = 0; i < 3; i++) { H.act.fault('Test.'); step(1); } byFinger(o); o.state = b.state; o.q = D.busy?.q; if (D.busy) D.busy = null;
    // broken hardware: E opens the repair, done by finger it is restored; a crew fix in the middle closes it
    o = out.mend = {}; const S = G.shipState, rp = g.repairPts.find(r => r.sys && r.reach); o.sys = rp?.sys; if (rp) { S.sys[rp.sys].hp = 0.2; for (let i = 0; i < 48; i++) { const a = i * Math.PI / 8, q = rp.reach * (0.45 + 0.2 * (i >> 4)), x = rp.x + Math.cos(a) * q, z = rp.z + Math.sin(a) * q; if (__T.open(x, z, 0.25)) { P.x = x; P.z = z; o.d = +q.toFixed(2); break; } } P.vx = P.vz = 0; P.grounded = true; o.bad = S.status(rp.sys); g.interact(); o.open = H.open; o.id = H.bench?.def.id; byFinger(o); o.after = S.status(rp.sys); o.hp = S.sys[rp.sys].hp;
      S.sys[rp.sys].hp = 0.2; g.interact(); o.again = H.open; S.repair(rp.sys, { hp: 0.85, by: 'npc' }); step(2); o.crew = !H.open && !G.mend; }
    // the shift ends / you are called away in the middle: the layer never stays up
    o = out.phase = {}; set('co', 'loop', 'Department status review'); g.startJob(l); G.phase = 'paused'; H.tick(1 / 30); o.closed = !H.open; G.phase = 'play';
    restore(); if (D.busy) D.busy = null; return out;
  });
  await page.evaluate(() => { __game.G.menus.lock = window.__jmLock; }); console.log('hands:', JSON.stringify(R));
  const chk = (c, m) => { if (!c) fail('hands-on: ' + m + ' ' + JSON.stringify(R)); };
  chk(R.desk.ok && R.desk.open && R.desk.layer, 'a desk job opens the close-up straight away'); chk(R.desk.closed && !R.desk.faults && R.desk.q === 'proper' && R.desk.stood, 'played by finger to a proper result, standing still');
  chk(!R.mend.sys || (R.mend.bad !== 'nominal' && R.mend.open && R.mend.after === 'nominal' && R.mend.hp > 0.95 && R.mend.again && R.mend.crew), 'E at broken hardware: mended by hand, restored; a crew fix in the middle closes the close-up');
  chk(R.keys.slow > 0.03 && R.keys.slow < R.keys.moved, 'Shift slows the hand'); chk(R.keys.moved > 0.08 && R.keys.grip && R.keys.let && !R.keys.second && R.keys.left, 'arrow keys move the hand, E grips, Esc steps away and the job stays due'); chk(R.rush.state === 'fail' && R.rush.q === 'rushed', 'three mistakes: done but rushed'); chk(R.phase.closed, 'a phase change closes it');
}
if (process.argv[1]?.endsWith('test-hands.mjs')) { const r = handsTests(); console.log(r.n, 'plays'); for (const k in r.times) console.log(k.padEnd(8), (r.times[k].reduce((a, b) => a + b) / r.times[k].length).toFixed(1), 's'); }
export async function planTests(fail) {
  const { PLAN, R, stepsFor } = await import('../js/hands/plan.js'), { handsRun } = await import('../js/hands/run.js'), { JOBS } = await import('../js/jobs/index.js').catch(() => ({})); const used = new Set(); let jobs = 0;
  const ids = Object.values(JOBS || {}).map(m => m.id); if (ids.length < 700) fail('hands: job list not read (' + ids.length + ')'); for (const id of ids) if (!PLAN[id]) fail(`hands: job ${id} has no hands-on steps (js/hands/plan.js, plan-desk.js)`);
  for (const id in PLAN) { let S; try { S = stepsFor(id); } catch (e) { fail('hands: ' + e.message); continue; } jobs++; S.flat().forEach(s => used.add(s.key));
    for (const how of ['win', 'bad']) { const n = S.length === 1 ? 3 : S.length, run = handsRun({ id, title: id, dept: 'ops' }, Array.from({ length: n }, () => ({ act: 'job' })), S, 5); let f = 0; for (; f < 30 * 600 && run.state === 'work'; f++) run.step(1 / 30, how === 'win' ? run.hint(run.next, f) : run.bad(run.next, f)); if (run.state !== (how === 'win' ? 'win' : 'fail')) fail(`hands: ${id} ${how}: ends ${run.state}, faults ${run.faults} at ${run.next}/${run.cur}`); if (how === 'win' && !run.outcome()?.perfect) fail(`hands: ${id} clean play has faults`); } }
  const idle = Object.keys(R).filter(k => !used.has(k)); return { jobs, recipes: used.size, idle };
}
if (process.argv[1]?.endsWith('test-hands.mjs')) console.log(await planTests((m) => { console.log('FAIL', m); process.exitCode = 1; }));
