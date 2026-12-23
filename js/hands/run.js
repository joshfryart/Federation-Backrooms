// A room job done by hand (docs/hands.md): the same run interface js/worksite-ui.js drives for any in-room job (js/jobs/host.js jobRun), but each marked
// site is a short list of hands-on steps (js/hands/plan.js) played in the close-up (js/hands/ui.js) instead of a meter you hold E for. Pure logic.
//   handsRun(mod, sites, steps, seed, { calm }) -> run     steps[i] = the steps at job site i: [{ act, p, name, say }]
//   run.step(dt, { at, press, hasItem, auto, bad }) -> null | { type: 'open' | 'fetch' | 'needItem' | 'blocked', site }
//   run.act(i) the motion now due at site i (made on demand), run.stepDone(i) after it finished, run.hint / run.bad: input that plays it well / badly (tests)
// Nothing here is timed: real work takes as long as it takes. Mistakes cost: 3 in a job and it is logged as rushed.
import { make, autoStep } from './acts.js';
import { rng } from '../jobs/kit.js';
export const MAX_FAULTS = 3;
export function handsRun(mod, sites, steps, seed = 1, o = {}) {
  const off = sites[0]?.act === 'fetch' ? 1 : 0, item = mod.item || null;
  const run = { mech: mod, hands: true, sites, item, carrying: false, events: [], faults: 0, t: 0, limit: Infinity, state: 'work', why: '', left0: 0, cur: sites.map(() => 0), acts: sites.map(() => null), steps: (i) => steps[(i - off) % steps.length] || steps[0],
    def: { id: mod.id, name: mod.title, dept: mod.dept, item: item ? [item] : [], how: '', site: mod.siteName || 'Site', verb: mod.verb || 'Work', act: 'job' } };
  sites.forEach(s => { s.prog = 0; s.done = false; });
  const fetchLeft = () => off && !sites[0].done, ev = (e) => { run.events.push({ ...e, t: run.t }); if (run.events.length > 40) run.events.shift(); };
  Object.defineProperty(run, 'next', { get: () => sites.findIndex(s => !s.done) });
  Object.defineProperty(run, 'left', { get: () => sites.filter(s => !s.done).length });
  run.stepAt = (i) => run.steps(i)[run.cur[i]] || null;
  // what the job has found and done so far: the readings taken, and the names of the steps finished. here(key) = the readings just taken at this stop
  const kept = { read: [], did: [] }, opts = (i) => ({ calm: o.calm, kept: { ...kept, here: (key) => kept.read.findLast(q => q.site === i && q.of === key) } });
  run.act = (i) => { const s = run.stepAt(i); if (!s) return null; const a = run.acts[i] || (run.acts[i] = make(s.act, s.p, rng((seed * 131 + i * 17 + run.cur[i] * 7 + 1) >>> 0), opts(i))); if (s.say && !a.said) { a.said = s.say; } return a; };
  run.fresh = (i) => { const s = run.stepAt(i); return s ? make(s.act, s.p, rng((seed * 131 + i * 17 + run.cur[i] * 7 + 1) >>> 0), opts(i)) : null; };   // a copy of the same motion, untouched (the ghost finger plays it)
  run.sync = (i) => { const s = sites[i], a = run.acts[i], n = run.steps(i).length; if (a && a.faults > (a.seen || 0)) { for (let k = a.seen || 0; k < a.faults; k++) { run.faults++; ev({ type: 'fault', site: i, why: a.why }); } a.seen = a.faults; } if (!s.done) s.prog = Math.min(0.99, (run.cur[i] + (a ? a.prog : 0)) / n); };
  run.stepDone = (i) => { const s = sites[i]; run.sync(i); const q = run.stepAt(i), a = run.acts[i], n = kept.read.length; if (a?.keep) { a.keep(kept); if (kept.read.length > n) Object.assign(kept.read[n], { site: i, of: q.key }); } if (q && !kept.did.includes(q.name)) kept.did.push(q.name); run.cur[i]++; run.acts[i] = null; if (run.cur[i] >= run.steps(i).length) { s.done = true; s.prog = 1; ev({ type: 'site', site: i }); if (!run.left) { run.state = run.faults >= MAX_FAULTS ? 'fail' : 'win'; run.why = run.state === 'fail' ? 'strikes' : ''; } return true; } run.sync(i); return false; };
  run.blocked = (i) => fetchLeft() && i !== 0 ? 'fetch' : null;
  run.fetched = () => { if (off) { sites[0].done = true; sites[0].prog = 1; ev({ type: 'site', site: 0 }); } };
  run.step = (dt, inp = {}) => {
    if (run.state !== 'work') return null; run.t += dt; const at = inp.at ?? -1, s = sites[at]; if (!s || s.done) return null;
    if (fetchLeft()) return inp.press ? (at === 0 ? { type: 'fetch', site: 0 } : { type: 'blocked', site: at, why: 'fetch' }) : null;
    if (item && !inp.hasItem) return inp.press ? { type: 'needItem', site: at } : null;
    if (inp.auto) { const a = run.act(at), h = run.hand ||= { x: 0, y: -0.3, down: false }; if (inp.bad && (run.badT = (run.badT || 0) + dt) > 0.5) { run.badT = 0; a.fault('Careless.'); } autoStep(a, h, dt); a.tick(dt, h); a.ev.length = 0; run.sync(at); if (a.done) { run.stepDone(at); h.down = false; } return null; }
    return inp.press ? { type: 'open', site: at } : null;
  };
  run.cancel = () => { if (run.state === 'work') run.state = 'cancel'; };
  run.result = () => ({ faults: run.faults, t: run.t, sites: sites.length, hands: true });
  run.outcome = () => run.state === 'win' ? { quality: 'proper', timeMul: run.faults ? 0.08 : 0.05, perfect: !run.faults, label: run.faults ? 'Done properly' : 'Clean work' } : run.state === 'fail' ? { quality: 'rushed', timeMul: 0.5, perfect: false, label: 'Fumbled it — the job is logged as rushed' } : null;
  run.prompt = (i) => { const s = run.stepAt(i); return s ? `[E] ${s.name}` : ''; };
  run.panel = (i) => ({ label: run.stepAt(i)?.name || '', value: `${Math.min(run.cur[i] + 1, run.steps(i).length)}/${run.steps(i).length}`, bar: sites[i].prog });
  run.hint = (i, f = 0) => fetchLeft() ? { at: 0, press: f % 2 === 0 } : { at: run.next, auto: true, hasItem: true };
  run.bad = (i, f = 0) => fetchLeft() ? { at: 0, press: f % 2 === 0 } : { at: run.next, auto: true, bad: true, hasItem: true };
  return run;
}
