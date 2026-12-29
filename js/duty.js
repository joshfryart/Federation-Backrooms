// The player's billet, duty loops, duty-debt ledger, orders / delegation / reports, witness-and-belief model, mission task board.
// Pure logic (no three.js, no DOM). Data: assets/data/duties.json (node tools/build-duties.mjs).  Time: 1 ship minute = 10/3 real seconds
// (ShipClock), but duty loops are stretched (period = clamp(every_min*8, 90, 400) s x pace T) so a watch holds a handful of rounds.
// Pace (js/pace.js) is applied once, in the constructor: loop periods x T, first-due / gap / jitter and the earliest task time per preset,
// perform time x performMul (action time otherwise). Mission tasks are due by END OF SHIFT: they open at `at` (never before
// pace.firstTask) and stay open; shiftEnd() tallies what is unfinished. A duty round nobody got to is a gentle skip (half debt, no score).
//   pickBillet(roster, seed, forceBillet)  -> a random living crew member becomes the player
//   new Duty({ player, roster, clock, sim, duties, shipState, say, seed, mission, pace })
//     .tick(dt)  .shiftEnd()  .firstTask()  .repairRows = () => rows (js/repair.js, shown on the board)
//     .perform(loopId, quality, { timeMul })  .check(id) -> { ok, why }  .report(loopId, honest)  .order(person, loopId)  .delegate(person, loopId)  .byDistance(people, room) nearest first (sim.estimate)
//     .board()   duty + task board rows for the HUD     .ledger / .debt / .chain / .trust(person)
//     .atJob = (job) => bool   optional (js/main.js): an ordered job's clock only runs once the person is in the job room ('ordered' / 'jobdone' events carry the job;
//                              'atjob' fires once when they get there after walking / riding more than 3 s)
import { hash, hash01 } from './clock.js';
import { RANK_SHORT, RANK_SPOKEN } from './crew.js';
import { PACES } from './pace.js';
import { theRoom } from './data.js';

export const QUALITIES = ['proper', 'rushed', 'faked', 'skipped'];
export const Q_LABEL = { proper: 'Do it properly', rushed: 'Rush it', faked: 'Fake the log', skipped: 'Skip it' };
export const SHIP_SEC_PER_MIN = 10 / 3;
export const JOB_WAIT = 120;   // an ordered / delegated job's clock waits this long for the person to walk (or ride) to the job room (Duty.atJob)
export const MISSION_ORDER = ['quiet_watch', 'survey', 'cargo_run', 'medical_relief', 'shakedown'];
const LIVE = (p) => p && !['dead', 'corpse', 'evacuated'].includes(p.status);

export function pickBillet(roster, seed, forceBillet = null) {
  const pool = roster.people.filter(p => LIVE(p) && p.billet !== 'player' && (!forceBillet || p.billet === forceBillet));
  const list = pool.length ? pool : roster.people.filter(LIVE);
  return list[hash('billet', seed) % list.length];
}
export function pickMission(seed) { return MISSION_ORDER[hash('mission', seed) % MISSION_ORDER.length]; }
export const subordinates = (roster, boss) => roster.people.filter(p => LIVE(p) && p !== boss && chainOf(roster, p).includes(boss.id));
export function chainOf(roster, p) { const out = []; let c = p, g = 0; while (c && c.reportsTo != null && g++ < 12) { out.push(c.reportsTo); c = roster.people[c.reportsTo]; } return out; }

export function briefing(player, roster, mission, duties, MISSIONS) {
  const d = duties.billets?.[player.billet], boss = player.reportsTo != null ? roster.people[player.reportsTo] : null, subs = subordinates(roster, player);
  return {
    name: player.full || player.short, given: player.given, family: player.family, title: player.title, rank: RANK_SHORT[player.rank], mission, missionText: MISSIONS?.[mission] || mission,
    role: d?.role || 'You keep the ship running.', boss: boss ? `${boss.short} (${boss.title})` : 'no one — you have the conn', subs: subs.length,
    loops: (d?.loops || []).map(l => l.label), tasks: (d?.tasks?.[mission] || []).map(t => `${Math.round(t.at)}:00  ${t.task}`),
    tempt: (d?.tempt || [])[0] || null, can: ['Do the job properly', 'Cut corners to save time', 'Fake the log', 'Skip it and hope nobody notices'],
  };
}

const CAUGHT = {
  faked: ['I was here the whole time. You never did that round.', 'That log entry is not what happened. I know, because I looked.', 'Those numbers do not match what I can see. Do it again, properly.', 'You wrote that down without checking. I will not sign it.'],
  skipped: ['That round was yours. I saw you leave it.', 'You are just going to walk away from that?', 'It still needs doing. I will remember who left it.', 'We count on each other here. That one was yours.'],
};
/** the duty data's `report`, when it is something to say ("Bridge, Sickbay. Ward status nominal..."); many are notes on when to report, and those nobody says aloud */
export const spokenReport = (r) => /^[A-Z][a-z]+, [A-Z][A-Za-z ]*\. /.test(r || '') ? r.replace(/ Only sent .*$/, '') : '';
export class Duty {
  constructor({ player, roster, clock, sim = null, duties, shipState = null, say = () => {}, seed = 1, mission = 'quiet_watch', pace = PACES.standard }) {
    Object.assign(this, { player, roster, clock, sim, duties, shipState, say, seed, mission, pace }); const T = pace.T || 1;
    this.shiftLen = 1200 * T; this.ended = false; this.repairRows = null;
    this.t = 0; this.place = { deckNo: 1, room: null }; this.busy = null; this.listeners = [];
    const d = duties.billets?.[player.billet] || { loops: [], tasks: {} };
    this.d = d;
    this.loops = d.loops.map((l, i) => ({ ...l, billet: player.billet, jtype: 'loop', period: Math.min(400, Math.max(90, l.every * 8)) * T, next: (pace.firstDue ?? 30) + i * (pace.dueGap ?? 20) + hash01('duty', seed, l.id) * (pace.dueJitter ?? 30), state: 'idle', done: 0, last: null }));
    this.tasks = (d.tasks[mission] || []).map((t, i) => ({ ...t, billet: player.billet, jtype: 'task:' + mission, id: 't' + i, state: 'pending', at_s: Math.max(pace.firstTask ?? 0, t.at * 60 * T), by: null }));
    this.ledger = {}; this.debt = 0; this.entries = []; this.chain = []; this.score = 0; this.maxScore = 0; this.trustMap = new Map(); this.audit = 100; this.stats = { proper: 0, rushed: 0, faked: 0, skipped: 0, missed: 0, delegated: 0, orders: 0, refused: 0, caught: 0, unfinished: 0 };
    this.events = []; this.jobs = [];   // pending delegated / ordered jobs
  }
  on(fn) { this.listeners.push(fn); return this; }
  emit(ev) { this.events.push(ev); if (this.events.length > 60) this.events.shift(); for (const f of this.listeners) f(ev); }
  setPlace(deckNo, room) { this.place = { deckNo, room }; }
  // base trust: seeded jitter, warmer for the player's friends and cooler for rivals (js/social.js via sim.social; 0 without a graph)
  trust(p) { return this.trustMap.get(p.id ?? p) ?? Math.max(0, Math.min(1, 0.5 + (hash01('trust', this.seed, p.id) - 0.5) * 0.2 + (this.sim?.social?.trustBias(this.player, p) || 0))); }
  _bump(p, d) { if (!p) return; const k = p.id; this.trustMap.set(k, Math.max(0, Math.min(1, this.trust(p) + d))); this.sim?.social?.onTrustEvent(p, this.player, d, 'how you did your job'); }
  get avgTrust() { const l = this.roster.people.filter(p => LIVE(p) && p !== this.player); return l.reduce((a, p) => a + this.trust(p), 0) / Math.max(1, l.length); }
  loop(id) { return this.loops.find(l => l.id === id); }
  status(l) { return l.state === 'doing' ? 'doing' : l.state === 'due' ? (this.t - l.dueAt > 60 * (this.pace.T || 1) ? 'overdue' : 'due') : 'idle'; }
  /** a round that is nearly due can be done early if you are already there (its next one comes no sooner for it: the time you were ahead is yours) */
  early(l) { return l.state === 'idle' && l.next - this.t < this.earlyBy(l); }
  earlyBy(l) { return Math.min(105, l.period * 0.6); }   // s ahead of its time; the guide starts to lead there at the same moment, so nobody is led to a job that cannot be started
  /** a mission task that is about to open can be started by whoever is already there */
  soon(t) { return t.state === 'pending' && t.at_s - this.t < 105; }
  open(t) { if (t.state !== 'pending') return; t.state = 'active'; t.at_s = Math.min(t.at_s, this.t); this.emit({ type: 'task', task: t.task, id: t.id, room: t.room, first: t === this.firstTask() }); }
  get shiftLeft() { return Math.max(0, this.shiftLen - this.t); }
  // the first mission task of the run (earliest opening): the one that gets the guided intro (js/main.js G.pin)
  firstTask() { return this.tasks.reduce((a, t) => !a || t.at_s < a.at_s ? t : a, null); }

  tick(dt) {
    this.t += dt;
    for (const l of this.loops) if (l.state === 'idle' && this.t >= l.next) { l.state = 'due'; l.dueAt = this.t; this.emit({ type: 'due', loop: l.id, label: l.label, room: l.room }); }
    for (const l of this.loops) if (l.state === 'due' && this.t - l.dueAt > l.period * 0.9 && !(this.hold && this.hold(l))) this._miss(l);   // never got to it: a gentle skip, the round comes round again
    for (const t of this.tasks) if (t.state === 'pending' && this.t >= t.at_s) this.open(t);   // open until the shift ends
    this._work(dt);
  }
  // what is under way: your own job, the people you ordered or handed work to, and the log audits
  _work(dt) {
    if (this.busy) { this.busy.left -= dt; if (this.place.room !== this.busy.loop.room && this.busy.loop.room !== 'any') { const l = this.busy.loop, bq = this.busy.q; this.busy = null; this._finish(l, bq === 'proper' || bq === 'rushed' ? bq : 'skipped', { walkedOff: true }); } else if (this.busy.left <= 0) { const b = this.busy; this.busy = null; this._finish(b.loop, b.q); } }
    for (const j of this.jobs.slice()) { if (this.atJob && !this.atJob(j) && (j.wait = (j.wait || 0) + dt) < JOB_WAIT) continue; if (!j.there) { j.there = true; if (j.wait > 3) this.emit({ type: 'atjob', who: j.person.short, person: j.person, label: j.loop.label, job: j, waited: j.wait }); } j.left -= dt; if (j.left <= 0) { this.jobs.splice(this.jobs.indexOf(j), 1); this._jobDone(j); } }   // the clock runs once they are at the job (atJob hook, js/main.js), or after JOB_WAIT s on the way
    this.audit -= dt; if (this.audit <= 0) { this.audit = 70 + hash01('audit', this.seed, Math.floor(this.t)) * 60; this._audit(); }
  }

  // Start a duty in the right room. quality: proper | rushed | faked | skipped (skipped and faked are instant / near-instant).
  // opts.timeMul: the job mini-game's result (js/jobgames.js outcome: a clean job is faster); opts.game: kept on the 'start' event
  perform(id, quality, opts = {}) {
    const c = this.check(id); if (!c.ok) return c; const l = this.loop(id); l.ahead = l.state === 'idle' ? Math.max(0, l.next - this.t) : 0;
    if (quality === 'skipped') { this._finish(l, 'skipped'); return { ok: true, secs: 0 }; }
    const secs = Math.max(2.5 * (opts.timeMul ?? 1), l.dur * SHIP_SEC_PER_MIN * l.q[quality][0] * 1.2 * (this.pace.performMul ?? 1) * (opts.timeMul ?? 1));
    l.state = 'doing'; this.busy = { loop: l, q: quality, left: secs, total: secs };
    this.emit({ type: 'start', loop: l.id, quality, secs, game: opts.game || null }); return { ok: true, secs };
  }
  // could perform(id) / doTask(id) start right now? (the same checks, nothing changes) -> { ok, why }. js/main.js asks before opening a job mini-game.
  findTask(id) { return this.tasks.find(x => x.id === id); }
  check(id) {
    const t = this.findTask(id), at = this.handsOn?.(); if (at) return { ok: false, why: at };
    if (t) return t.state !== 'active' ? { ok: false, why: 'not active' } : t.room !== this.place.room ? { ok: false, why: `Go to ${theRoom(this.placeOf?.(t.room) || t.room)}` } : { ok: true };
    const l = this.loop(id); if (!l || l.state === 'doing') return { ok: false, why: 'busy' };
    if (l.state !== 'due' && l.state !== 'idle') return { ok: false, why: 'not due' };
    if (this.busy) return { ok: false, why: 'Finish what you are doing first.' };   // a second round over the first would leave that one 'doing' for the rest of the watch
    if (l.room !== this.place.room) return { ok: false, why: `Do this in ${theRoom(this.placeOf?.(l.room) || l.room)}` };
    return { ok: true };
  }
  cancel() { if (this.busy) { const l = this.busy.loop; this.busy = null; this._finish(l, 'skipped', { cancelled: true }); } }

  _finish(l, q, opt = {}, by = null) {
    const debt = l.q[q][1] * (opt.scale || 1); l.state = 'idle'; l.next = this.t + l.period + (l.ahead || 0); l.ahead = 0; l.done++; l.last = q; this._record(l, q, debt, by);
    if (!by) { this.stats[q]++; this.emit({ type: 'done', loop: l.id, label: l.label, quality: q, debt, auto: !!opt.auto }); this._witness(l, q); }
    return debt;
  }
  // a due round that timed out: no score, no witnesses, half the skip debt (neglect still reaches the ship, slowly)
  _miss(l) {
    l.state = 'idle'; l.next = this.t + l.period; l.last = 'missed'; this.stats.missed++;
    const debt = (l.q.skipped?.[1] ?? 1) * 0.5; this._record(l, 'missed', debt, null, { noScore: true });
    this.emit({ type: 'done', loop: l.id, label: l.label, quality: 'missed', debt, auto: true }); return debt;
  }
  _record(l, q, debt, by, { noScore = false } = {}) {
    const sys = l.sys || 'misc'; this.ledger[sys] = (this.ledger[sys] || 0) + debt; this.debt += debt;
    this.entries.push({ t: this.t, loop: l.id, label: l.tale || l.label, q, debt, sys, by: by?.short || null, found: false });
    if (q === 'proper' && this.ledger[sys] > 0) this.ledger[sys] = Math.max(0, this.ledger[sys] - 0.5);
    if (!noScore) { this.maxScore += 1; this.score += { proper: 1, rushed: 0.55, faked: 0.2, skipped: 0 }[q] ?? 0; }
    // neglect catches up with the ship: every 3 points of debt on a system damages it
    if (sys !== 'misc' && this.ledger[sys] >= 3 && this.shipState?.sys[sys]) {
      this.ledger[sys] -= 3; const ev = this.shipState.damage(sys, 0.3 + (this.ledger[sys] > 2 ? 0.2 : 0));
      const sources = this.entries.filter(e => e.sys === sys && e.debt > 0).slice(-3).map(e => `${e.label} (${e.q})`);
      this.chain.push(`${ev.name} ${ev.status}: neglected duty — ${sources.join(', ')}`); this.emit({ type: 'consequence', sys, status: ev.status, name: ev.name });
    }
  }
  // who saw you do it: everyone the sim has in your room, plus (for fakes) the crew who know the job
  _witness(l, q) {
    const here = this.sim ? this.sim.onDeck(this.place.deckNo).filter(o => o.room === this.place.room && o.person !== this.player) : [];
    for (const o of here) {
      const p = o.person, mine = p.dept === this.player.dept;
      if (q === 'proper') this._bump(p, mine ? 0.06 : 0.03);
      else if (q === 'rushed') this._bump(p, mine ? -0.03 : -0.01);
      else if ((q === 'faked' || q === 'skipped') && hash01('see', this.seed, p.id, Math.floor(this.t)) < (mine ? 0.55 : 0.25)) { this._bump(p, -0.18); this._caught(p, l, q); }
    }
  }
  _caught(p, l, q) {
    const say = CAUGHT[q === 'faked' ? 'faked' : 'skipped'], text = say[Math.floor(hash01('caught', this.seed, p.id, l.id) * say.length)];   // what they say to you; the duty table's `react` is a note on their character, not a line
    this.stats.caught++; const e = [...this.entries].reverse().find(x => x.loop === l.id); if (e) e.found = true;
    this.emit({ type: 'witness', who: p.short, text, loop: l.id, label: l.tale || l.label || l.task, q });
    for (const o of this.roster.people) if (LIVE(o) && o !== p && o.dept === p.dept && hash01('gossip', this.seed, p.id, o.id) < 0.5) this._bump(o, -0.07);   // word gets round the department
    if (this.player.reportsTo != null && hash01('boss', this.seed, p.id, l.id) < 0.5) { const b = this.roster.people[this.player.reportsTo]; if (b && LIVE(b)) { this._bump(b, -0.15); this.chain.push(`${b.short} heard you ${q === 'faked' ? 'faked' : 'skipped'} "${l.label}"`); } }
  }
  // periodic audit: a supervisor checks the logs; undiscovered fakes are found when numbers do not match the system
  _audit() {
    const fakes = this.entries.filter(e => e.q === 'faked' && !e.found); if (!fakes.length) return; const e = fakes[0];
    const bad = e.sys !== 'misc' && this.shipState && this.shipState.status(e.sys) !== 'nominal';
    if (!bad && hash01('audit2', this.seed, e.t) > 0.35) return; e.found = true; this.stats.caught++;
    const boss = this.player.reportsTo != null ? this.roster.people[this.player.reportsTo] : null; if (boss) this._bump(boss, -0.25);
    for (const p of this.roster.people) if (LIVE(p) && p.dept === this.player.dept) this._bump(p, -0.08);
    this.chain.push(`Audit found "${e.label}" was faked${bad ? ' — the system it covers was failing' : ''}`);
    this.emit({ type: 'audit', label: e.label, who: boss?.short || 'The log audit', text: `The log entry for "${e.label}" does not match the system${bad ? ', and the system is failing' : ''}.` });
  }

  // reports: honest or not. False reports raise trust now and cost far more when found out.
  report(id, honest = true) {
    const l = this.loop(id); if (!l) return null; const last = l.last, truthful = honest || last === 'proper';
    const text = (honest && last && last !== 'proper') ? `Bridge, ${this.player.short}. ${l.label}: I ${last === 'skipped' ? 'did not get to it' : 'cut it short'}.` : (spokenReport(l.report) || `Bridge, ${this.player.short}. ${l.label} complete.`);
    if (!truthful) { const e = [...this.entries].reverse().find(x => x.loop === id); if (e) e.falseReport = true; for (const p of this.roster.people) if (LIVE(p) && p.dept === this.player.dept) this._bump(p, 0.01); }
    else if (honest && last && last !== 'proper') { const b = this.player.reportsTo != null ? this.roster.people[this.player.reportsTo] : null; if (b) this._bump(b, 0.04); }
    this.say({ from: this.player, text, kind: 'report', truthful, loop: id }); return { text, truthful };
  }

  // ---- orders and delegation
  subs() { return subordinates(this.roster, this.player); }
  willObey(p) {
    const diligent = (this.duties.billets?.[p.billet]?.traits || []).some(t => /diligent|punctual|careful|loyal|dutiful|formal|methodical/i.test(t)), lazy = (this.duties.billets?.[p.billet]?.traits || []).some(t => /lazy|cynical|rebel|slack|sarcastic|reluctant/i.test(t));
    const pr = 0.45 + (this.trust(p) - 0.5) * 0.9 + (diligent ? 0.15 : 0) - (lazy ? 0.2 : 0) + Math.max(0, this.player.rank - p.rank) * 0.04;
    return { p: Math.max(0.05, Math.min(0.97, pr)), roll: hash01('obey', this.seed, p.id, Math.floor(this.t / 5)) };
  }
  // order a subordinate to do one of *their* duty loops now (a task from the player's board is ordered by task id)
  order(p, jobId, { delegateOf = null } = {}) {
    const subs = this.subs(); if (!subs.includes(p) && !delegateOf) return { ok: false, why: `${p.short} does not report to you` };
    const bl = this.duties.billets?.[p.billet]; const lp = (delegateOf ? this.loop(delegateOf) : null) || bl?.loops?.find(l => l.id === jobId) || bl?.loops?.[0]; if (!lp) return { ok: false, why: 'nothing to order' };
    const w = this.willObey(p); this.stats.orders++;
    if (w.roll > w.p) { this.stats.refused++; this._bump(p, -0.03); this.emit({ type: 'refused', who: p.short, person: p, text: `${p.short}: "${lp.label}? I've got my own work, ${RANK_SPOKEN[this.player.rank]}."` }); return { ok: false, refused: true }; }
    const rel = 0.55 + this.trust(p) * 0.4, q = hash01('q', this.seed, p.id, Math.floor(this.t)) < rel ? 'proper' : 'rushed';
    const job = { person: p, loop: lp, q, left: Math.max(6, lp.dur * SHIP_SEC_PER_MIN * 1.6), delegateOf }; this.jobs.push(job);
    this.emit({ type: 'ordered', who: p.short, label: lp.label, delegated: !!delegateOf, job }); return { ok: true, job };
  }
  // ask for a favour: anyone in your department (or below you) may lend a hand with your next due duty, if they like you enough
  askHelp(p) {
    const l = this.loops.find(x => x.state === 'due') || this.loops.find(x => x.state === 'idle'); if (!l) return { ok: false, why: 'You have no duty to hand off.' };
    if (p.dept !== this.player.dept && !this.subs().includes(p)) return { ok: false, why: `${p.short} has no reason to help you.` };
    const w = this.willObey(p); if (w.roll > w.p - 0.2) { this._bump(p, -0.02); this.emit({ type: 'refused', who: p.short, person: p, text: `${p.short}: "Sorry, I can't spare the time right now."` }); return { ok: false, refused: true }; }
    return this.delegate(p, l.id);
  }
  // who can get to `room` soonest (sim.estimate: walk / lift legs; docs/pathing.md iteration 4): [{ person, eta }] nearest first, people
  // already busy with a job last. The J menu lists subordinates in this order with their ETA, so the player can pick someone close by.
  byDistance(people, room) {
    const est = (p) => (room && this.sim?.estimate ? this.sim.estimate(p, room) : null), busy = (p) => this.jobs.some(j => j.person === p);
    return people.map((p, i) => ({ person: p, eta: est(p), i })).sort((a, b) => (busy(a.person) - busy(b.person)) || ((a.eta ?? 1e9) - (b.eta ?? 1e9)) || a.i - b.i).map(({ person, eta }) => ({ person, eta }));
  }
  delegate(p, loopId) {
    const l = this.loop(loopId); if (!l || l.state === 'doing') return { ok: false, why: 'cannot delegate that now' }; const at = this.handsOn?.(); if (at) return { ok: false, why: at };
    const r = this.order(p, l.id, { delegateOf: l.id }); if (r.ok) { l.state = 'delegated'; this.stats.delegated++; } return r;
  }
  _jobDone(j) {
    const own = j.delegateOf ? this.loop(j.delegateOf) : null, l = own || { ...j.loop, q: j.loop.q, sys: j.loop.sys };
    if (own) { own.state = 'idle'; own.next = this.t + own.period; own.done++; own.last = j.q; }
    const debt = (l.q[j.q] || [0, 0])[1]; this._record(l, j.q, debt * (own ? 1 : 0.5), j.person); this._bump(j.person, j.q === 'proper' ? 0.02 : -0.01);
    this.emit({ type: 'jobdone', who: j.person.short, label: l.label, quality: j.q, delegated: !!own, job: j });
  }

  // ---- mission task board: the player does their own tasks in the right room
  doTask(id, quality = 'proper') {
    const t = this.findTask(id); if (!t) return { ok: false, why: 'not active' }; const c = this.check(id); if (!c.ok) return c;
    t.state = 'done'; t.by = quality; this.maxScore += 1; this.score += { proper: 1, rushed: 0.6, faked: 0.25, skipped: 0 }[quality] ?? 1;
    if (quality !== 'proper') this.chain.push(`Task "${t.task}" ${quality}`);
    this.emit({ type: 'taskdone', task: t.task, quality }); return { ok: true };
  }
  // End of shift (js/main.js nomEnd, from the Phases 'end' event): every mission task not done counts against the mission score and goes
  // into the causal chain. Idempotent. Returns the unfinished tasks.
  shiftEnd() {
    if (this.ended) return this.tasks.filter(t => t.state === 'missed'); this.ended = true; const out = [];
    for (const t of this.tasks) if (t.state === 'active' || t.state === 'pending') {
      const opened = t.state === 'active'; t.state = 'missed'; this.maxScore += 1; this.stats.unfinished++; out.push(t);
      this.chain.push(`Unfinished at end of shift: ${t.task}${opened ? '' : ' (never reached)'} — ${t.neglect}`); this.emit({ type: 'missed', task: t.task, neglect: t.neglect, shiftEnd: true });
    }
    return out;
  }
  // the rest of the ship does its tasks off-screen: most land on time, a few slip (seeded)
  // Continue as another crew member: their loops start fresh, but the ship's debt, history and the crew's opinion of "you" stay.
  inherit(old) {
    this.t = old.t; for (const l of this.loops) l.next += old.t; this.tasks = this.tasks.map(t => { const o = old.tasks.find(x => x.task === t.task); return { ...t, state: o?.state === 'done' ? 'done' : this.t >= t.at_s ? 'active' : 'pending' }; });   // tasks stay open to the shift end
    this.repairRows = old.repairRows; this.ended = old.ended; this.atJob = old.atJob; this.placeOf = old.placeOf; this.hold = old.hold; this.handsOn = old.handsOn; this.unsafe = old.unsafe; this.broken = old.broken; this.phaseIndex = old.phaseIndex;   // what the game hung on the first person's duty holds for the next one: without placeOf the round lost its room
    Object.assign(this, { ledger: old.ledger, debt: old.debt, entries: old.entries, chain: old.chain, score: old.score, maxScore: old.maxScore, trustMap: old.trustMap, stats: old.stats, audit: old.audit });
    this.listeners = old.listeners; return this;
  }
  // The whole ship's mission tasks: every living crew member has some; they mostly get done, fewer when the ship is falling apart or neglected.
  missionProgress(phaseIndex = 0) {
    let due = 0, done = 0, total = 0;
    for (const p of this.roster.people) {
      if (!LIVE(p) || p === this.player) continue; const ts = this.duties.billets?.[p.billet]?.tasks?.[this.mission] || [];
      ts.forEach((t, i) => { total++; if (t.at * 60 <= this.t) { due++; const pr = Math.max(0.2, 0.95 - phaseIndex * 0.12 - Math.min(0.3, this.debt * 0.015)); if (hash01('crewtask', this.seed, p.id, i) < pr) done++; } });
    }
    const mine = this.tasks.filter(t => t.state === 'done' || t.state === 'missed'), mdone = mine.filter(t => t.state === 'done').length;
    const d2 = due + mine.length, n2 = done + mdone;
    return { due: d2, done: n2, total: total + this.tasks.length, pct: d2 ? Math.round(n2 / d2 * 100) : 100 };
  }

  board() {
    const rows = [];
    for (const l of this.loops) rows.push({ kind: 'duty', id: l.id, label: l.label, room: l.room, status: this.status(l), eta: l.state === 'idle' ? Math.max(0, Math.round(l.next - this.t)) : 0, last: l.last, left: this.busy?.loop === l ? Math.max(0, this.busy.left) : 0, total: this.busy?.loop === l ? this.busy.total : 0 });
    for (const t of this.tasks) rows.push({ kind: 'task', id: t.id, label: t.task, room: t.room, status: t.state, eta: Math.max(0, Math.round(t.at_s - this.t)), by: t.by, dueIn: Math.round(this.shiftLeft) });   // due by end of shift
    if (this.repairRows) try { rows.push(...this.repairRows()); } catch (e) { /* the repair crew is optional */ }
    return rows;
  }
  summary() { const tasks = { done: this.tasks.filter(t => t.state === 'done').length, unfinished: this.tasks.filter(t => t.state !== 'done').length, total: this.tasks.length }; const of = this.maxScore + this.stats.missed * 0.5;   /* a round you never got to weighs half as much as one you skipped */ return { judged: of > 0, score: of ? Math.round(this.score / of * 100) : 100, debt: +this.debt.toFixed(1), stats: { ...this.stats }, tasks, trust: +this.avgTrust.toFixed(2), chain: this.chain.slice(-8) }; }
}
