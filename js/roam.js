// Free roam: the player has a post but no set tasks and no end of watch. Everyone else keeps working, and their work (or yours, when you
// pick some up) carries the mission and the state of the ship. Pure logic: no three.js, no DOM (tests: tools/test-roam.mjs).
//   new RoamDuty({ ...as Duty })     js/duty.js with nothing due, ever: no rounds, no tasks, no score to keep up
//     .offers(room)                  work anyone could do in that room: [{ kind: 'round' | 'task', label, room, own, src }]
//     .own()  .needed(n)             your post's rounds; rounds on the systems that need them most
//     .pick(offer)                   take one on -> an item for js/main.js goJob (route, start at the station); .drop() hands it back
//     .crew                          the CrewWork below
//   CrewWork                         every living crew member's own rounds, and the mission's tasks. A round only counts while the person
//                                    really is in the room (js/sim.js). Tasks open over time; a few people at a time are sent to do them.
//                                    All tasks done = the mission is complete, and after a pause the next one starts.
// The ship's state: every system wears a little all the time (ledger, as js/duty.js: 3 points on one system damage it) and every round
// done on it takes some off. The wear is set from the rounds this crew can manage, so a normal watch just about keeps up; rough patches,
// faults and alerts that pull people away tip it over, and quiet spells let them catch up (js/phases.js, roam: true).
import { hash, hash01 } from './clock.js';
import { Duty, MISSION_ORDER, SHIP_SEC_PER_MIN } from './duty.js';

const LIVE = (p) => p && !['dead', 'corpse', 'evacuated'].includes(p.status);
export const RELIEF = { proper: 1, rushed: 0.5, faked: -0.4, skipped: 0 };   // ledger points a round takes off its system
export const CREW_SHARE = 0.66;      // wear against the work the crew can manage, before the ups and downs
export const TASK_CREW = 4;          // people out on mission tasks at once
export const MISSION_TASKS = 26;      // tasks in one mission
export const MISSION_BREAK = 75;     // seconds between two missions
const TASK_WAIT = 240;               // a sent person gets this long to arrive and finish before the task goes back on the list
const periodOf = (l, T) => Math.min(400, Math.max(90, l.every * 8)) * T;
export const asleep = (a) => /sleep|bunk|rest(?!ock)/.test(a || '');   // 'sterile_sweep_and_restock' is work

export class CrewWork {
  constructor({ roster, duties, sim, seed = 1, mission = MISSION_ORDER[0], player = null, data = null, T = 1, emit = () => {} }) {
    Object.assign(this, { roster, duties, sim, seed, player, data, T, emit }); this.t = 0; this.acc = 0; this.sendT = 5;
    this.ledger = {}; this.stats = { rounds: 0, tasks: 0, rushed: 0, missions: 0, mine: 0 }; this.last = null; this.breakLeft = 0;
    this.doing = new Map(); this.rounds = new Map();
    for (const p of roster.people) this.rounds.set(p.id, (duties.billets?.[p.billet]?.loops || []).map(l => ({ ...l, billet: p.billet, period: periodOf(l, T), next: hash01('crewround', seed, p.id, l.id) * periodOf(l, T) })));
    this.wear = this._wear(); this.startMission(mission);
  }
  /** wear per second and system: what this crew's rounds take off in a normal day (hours on shift in the round's room), times CREW_SHARE */
  _wear() {
    const out = {};
    for (const p of this.roster.people) {
      if (!LIVE(p)) continue; const day = this.data?.billets?.[p.billet]?.day || [], here = (room) => day.reduce((n, b) => n + (b[2] === room && !asleep(b[4]) ? b[1] - b[0] : 0), 0) / 24;
      const by = {}; for (const l of this.rounds.get(p.id)) (by[l.room] ||= []).push(l);
      for (const room in by) { const share = here(room), busy = by[room].reduce((n, l) => n + this.roundTime(l) / l.period, 0), k = share / Math.max(1, busy); for (const l of by[room]) if (l.sys) out[l.sys] = (out[l.sys] || 0) + 0.85 * k / l.period; }
    }
    for (const s in out) out[s] = Math.min(3 / 300, out[s] * CREW_SHARE); return out;   // however many hands: never a fault out of nothing in under five minutes
  }
  roundTime(l) { return Math.max(8, (l.dur || 5) * SHIP_SEC_PER_MIN * 0.9) * this.T; }
  /** how hard the ship is being worked right now, per system: 0.3 .. 2, in spells of a few minutes on top of a slower ship-wide swell */
  spell(sys) {   // asked for every system every frame: the draws are kept until the next spell / swell
    const m = (this._sp ||= {}), c = m[sys] || (m[sys] = { at: hash01('spell', this.seed, sys), w: null, s: null, k: 0 }), w = Math.floor(this.t / (420 * this.T) + c.at), sea = Math.floor(this.t / (840 * this.T));
    if (c.w !== w || c.s !== sea) { c.w = w; c.s = sea; c.k = (0.4 + 1.2 * hash01('spell2', this.seed, sys, w)) * (0.65 + 0.8 * hash01('sea', this.seed, sea)); } return c.k;
  }
  get debt() { let n = 0; for (const s in this.ledger) n += this.ledger[s]; return n; }

  // ---- the mission: every crew member's tasks for it, yours included (they get done without you, later)
  startMission(id) {
    this.mission = id; this.tasks = []; const seen = new Set();
    for (const p of this.roster.people) for (const t of this.duties.billets?.[p.billet]?.tasks?.[id] || []) {
      if (!LIVE(p)) continue; const k = p.billet + '|' + t.task; if (seen.has(k)) continue; seen.add(k);   // one of each: three nurses do not all "prepare triage"
      this.tasks.push({ ...t, billet: p.billet, jtype: 'task:' + id, person: p, state: 'open', opens: this.t + (t.at * 45 + (p === this.player ? 300 : 0)) * this.T, worker: null });
    }
    // about half an hour of work: your own tasks and a spread of everyone's
    const mine = this.tasks.filter(t => t.person === this.player), rest = this.tasks.filter(t => t.person !== this.player).sort((a, b) => hash('tasks', this.seed, id, a.task) - hash('tasks', this.seed, id, b.task));
    this.tasks = [...mine, ...rest.slice(0, Math.max(0, MISSION_TASKS - mine.length))];
    this.tasks.sort((a, b) => a.opens - b.opens); this.half = false; this.emit({ type: 'mission', mission: id, total: this.tasks.length });
  }
  progress() { const total = this.tasks.length, done = this.tasks.filter(t => t.state === 'done').length; return { total, done, due: total, pct: total ? Math.round(done / total * 100) : 100 }; }
  open(room = null) { return this.tasks.filter(t => t.state === 'open' && this.t >= t.opens && (!room || t.room === room)); }
  finishTask(t, by, quality = 'proper') {
    if (t.state === 'done') return; t.state = 'done'; t.by = by; t.worker = null; if (by === this.player) this.stats.mine++; else this.stats.tasks++;
    this._note(by, t.task, t.room, quality, 'task'); const pr = this.progress();
    if (!this.half && pr.pct >= 50 && pr.pct < 100) { this.half = true; this.emit({ type: 'half', mission: this.mission, ...pr }); }
    if (pr.done === pr.total) { this.stats.missions++; this.breakLeft = MISSION_BREAK * this.T; this.emit({ type: 'missiondone', mission: this.mission, ...pr }); }
  }
  _note(p, label, room, quality, kind) { this.last = { t: this.t, person: p, label, room, quality, kind }; this.log = [this.last, ...(this.log || [])].slice(0, 12); this.emit({ type: 'work', ...this.last }); }

  // ---- upkeep
  relieve(sys, points) {
    if (!sys) return; this.ledger[sys] = Math.max(0, (this.ledger[sys] || 0) - points);
  }
  /** someone (the player) did a round: whoever had it on their list has it done */
  covered(l) { for (const list of this.rounds.values()) for (const r of list) if (r.id === l.id && r.billet === l.billet) r.next = this.t + r.period; }

  tick(dt, phase = 0) {
    this.t += dt; for (const s in this.wear) this.ledger[s] = (this.ledger[s] || 0) + this.wear[s] * this.spell(s) * dt;
    if ((this.acc += dt) < 0.5) return; const d = this.acc; this.acc = 0;
    for (const p of this.roster.people) {
      if (p === this.player || !LIVE(p)) { this.doing.delete(p.id); continue; }
      const s = this.sim.st.get(p.id), job = this.doing.get(p.id); if (!s) continue;
      const ov = this.sim.overrideOf(p), free = !ov || ov.activity === 'mission';   // repairs, orders and alert stations come first
      if (job) {
        if (s.transit || s.room !== job.room || !free) { this.doing.delete(p.id); continue; }   // called away: it waits
        if ((job.left -= d) > 0) continue; this.doing.delete(p.id); this._done(p, job, phase); continue;
      }
      if (s.transit || !free || asleep(s.activity)) continue;
      const mine = this.tasks.find(t => t.state !== 'done' && t.state !== 'taken' && t.room === s.room && (t.worker === p || (!t.worker && t.person === p && this.t >= t.opens)));
      if (mine) { mine.worker = p; mine.until ??= this.t + TASK_WAIT * Math.max(1, this.T); this.doing.set(p.id, { room: s.room, task: mine, left: 14 * this.T + hash01('taskdur', this.seed, mine.task) * 12 }); continue; }
      if (s.free) continue;   // off duty
      const r = this.rounds.get(p.id).filter(l => l.room === s.room && this.t >= l.next - (this.ledger[l.sys] > 1.2 ? l.period * 0.5 : 0)).sort((a, b) => a.next - b.next)[0];
      if (r) this.doing.set(p.id, { room: s.room, round: r, left: this.roundTime(r) });
    }
    if (this.breakLeft > 0) { if (this.quiet) return; if ((this.breakLeft -= d) <= 0) this.startMission(MISSION_ORDER[(MISSION_ORDER.indexOf(this.mission) + 1) % MISSION_ORDER.length]); return; }
    if ((this.sendT -= d) <= 0) { this.sendT = 3; this._send(); }
  }
  _quality(p, phase) {
    const tr = this.duties.billets?.[p.billet]?.traits || [], good = tr.some(x => /diligent|punctual|careful|loyal|dutiful|formal|methodical/i.test(x)), slack = tr.some(x => /lazy|cynical|rebel|slack|sarcastic|reluctant/i.test(x));
    return hash01('crewq', this.seed, p.id, Math.floor(this.t)) < 0.78 + (good ? 0.12 : 0) - (slack ? 0.2 : 0) - phase * 0.05 ? 'proper' : 'rushed';
  }
  _done(p, job, phase) {
    const q = this._quality(p, phase); if (q === 'rushed') this.stats.rushed++;
    if (job.task) { this.finishTask(job.task, p, q); this.sim.release(p, 0.5); return; }
    const l = job.round; l.next = this.t + l.period; this.relieve(l.sys, RELIEF[q]); this.stats.rounds++; this._note(p, l.label, l.room, q, 'round');
  }
  // send people to open tasks: the one whose task it is when they are up and free, else someone from the same department
  _send() {
    for (const t of this.tasks) if (t.worker && t.state === 'open' && this.t > (t.until ?? Infinity) && this.doing.get(t.worker.id)?.task !== t) { this.sim.release(t.worker, 0.5); t.worker = null; t.until = undefined; t.opens = this.t + 20; t.tried = (t.tried || 0) + 1; }
    let out = this.tasks.filter(t => t.worker && t.state === 'open').length; const taken = new Set(this.tasks.filter(t => t.worker).map(t => t.worker));
    const can = (p) => { if (p === this.player || !LIVE(p) || taken.has(p) || this.doing.has(p.id)) return false; const s = this.sim.st.get(p.id); return s && !s.transit && !asleep(s.activity) && !this.sim.overridden(p); };
    for (const t of this.open()) {
      if (out >= TASK_CREW) break; if (t.worker) continue;
      if (!this.sim.plan?.[t.room]?.length) { this.finishTask(t, t.person); continue; }   // this ship has no such room: done over the comm
      const pool = this.roster.people.filter(p => p.dept === t.person.dept && can(p)), p = can(t.person) ? t.person : pool.sort((a, b) => (b.billet === t.billet) - (a.billet === t.billet) || (this.sim.estimate(a, t.room) ?? 99) - (this.sim.estimate(b, t.room) ?? 99))[0] || (t.tried > 1 ? this.roster.people.find(can) : null);
      if (!p) { t.tried = (t.tried || 0) + 1; t.opens = this.t + 15; continue; }
      t.worker = p; t.until = this.t + TASK_WAIT * Math.max(1, this.T); taken.add(p); out++; this.sim.redirect(p, t.room, t.spot || 'door', TASK_WAIT * Math.max(1, this.T), 'mission', { prio: 0.5 });
    }
  }
}

export class RoamDuty extends Duty {
  constructor(o) {
    super(o); this.roam = true; this.loops = []; this.tasks = []; this.shiftLen = 0; this.picked = null; this.n = 0; this.phaseIndex = 0;
    this.crew = o.crew || new CrewWork({ roster: o.roster, duties: o.duties, sim: o.sim, seed: o.seed, mission: o.mission, player: o.player, data: o.sim?.data, T: this.pace.T || 1 });
    this.crew.player = o.player; this.crew.emit = (ev) => { if (ev.type === 'mission') this.mission = ev.mission; this.emit(ev); };
  }
  get debt() { return this.crew ? this.crew.debt : 0; }
  set debt(v) { /* the ledger is the crew's (js/duty.js sets a counter here) */ }
  get ledger() { return this.crew ? this.crew.ledger : {}; }
  set ledger(v) { /* as debt */ }
  get shiftLeft() { return Infinity; }
  firstTask() { return null; }
  shiftEnd() { return []; }
  missionProgress() { return this.crew.progress(); }
  inherit(old) { const k = old.picked; if (k?.task && k.src?.state === 'taken') { k.src.state = 'open'; k.src.opens = this.t + 20; }   /* the work they had taken on goes back on the list, or the mission could never finish */ super.inherit(old); this.tasks = []; this.loops = []; this.picked = null; return this; }

  // ---- work to pick up
  _loops(only = null) { const out = [], seen = new Set(), here = only ? (this.roster.people.some(p => p.billet === only && LIVE(p)) ? [only] : []) : new Set(this.roster.people.filter(LIVE).map(p => p.billet)); for (const b of here) for (const l of this.duties.billets?.[b]?.loops || []) { if (seen.has(b + l.id) || !this.sim?.plan?.[l.room]?.length) continue; seen.add(b + l.id); out.push({ kind: 'round', label: l.label, room: l.room, sys: l.sys, own: b === this.player.billet, src: { ...l, billet: b } }); } return out; }
  _tasks(room = null) { return this.crew.tasks.filter(t => t.state === 'open' && !t.worker && (!room || t.room === room) && this.sim?.plan?.[t.room]?.length).map(t => ({ kind: 'task', label: t.task, room: t.room, own: t.person === this.player || t.billet === this.player.billet, src: t })); }
  offers(room) { const by = (a, b) => b.own - a.own || (this.ledger[b.sys] || 0) - (this.ledger[a.sys] || 0); return [...this._tasks(room), ...this._loops().filter(o => o.room === room)].sort(by); }
  own() { return this._loops(this.player.billet).filter(o => o.own); }   // read every frame while a career day begins: only your own rounds are built
  missionWork() { return this._tasks().sort((a, b) => b.own - a.own); }
  needed(n = 8) { return this._loops().filter(o => o.sys && (this.ledger[o.sys] || 0) > 0.4).sort((a, b) => this.ledger[b.sys] - this.ledger[a.sys] || b.own - a.own).slice(0, n); }
  pick(o) {
    this.drop(); const id = 'roam' + (++this.n), s = o.src;
    if (o.kind === 'task') { if (s.state !== 'open' || s.worker) return null; s.state = 'taken'; this.picked = { ...s, id, state: 'active', at_s: this.t, by: null, src: s }; }
    else this.picked = { ...s, id, jtype: 'loop', period: 1, next: this.t, state: 'idle', done: 0, last: null, src: s };
    return this.picked;
  }
  /** hand the work back: a mission task goes on the list again */
  drop() { const k = this.picked; if (!k || this.busy) return; if (k.task && k.state === 'active' && k.src.state === 'taken') { k.src.state = 'open'; k.src.opens = this.t + 20; } this.picked = null; }
  loop(id) { return this.picked && !this.picked.task && this.picked.id === id ? this.picked : undefined; }
  findTask(id) { return this.picked?.task && this.picked.id === id ? this.picked : undefined; }
  doTask(id, quality = 'proper') { const k = this.findTask(id), r = super.doTask(id, quality); if (r.ok) { this.stats[quality]++; this.crew.finishTask(k.src, this.player, quality); this.picked = null; } return r; }
  _finish(l, q, opt = {}, by = null) { const r = super._finish(l, q, opt, by); if (!by && this.picked === l) this.picked = null; return r; }
  _record(l, q, debt, by) {
    if (q === 'skipped' || q === 'missed') return;   // nothing was promised, so nothing is owed
    this.entries.push({ t: this.t, loop: l.id, label: l.tale || l.label, q, debt: 0, sys: l.sys || 'misc', by: by?.short || null, found: false }); if (this.entries.length > 200) this.entries.shift();
    this.crew.relieve(l.sys, (RELIEF[q] || 0) * (by ? 1 : 1.6)); if (q !== 'faked') this.crew.covered(l.src || l);   // your own round: you took your time over it
    if (!by) { this.maxScore += 1; this.score += { proper: 1, rushed: 0.55, faked: 0.2 }[q] ?? 0; this.crew.stats.mine++; this.crew._note(this.player, l.label, l.room, q, 'round'); }
  }
  _witness(l, q) { if (q !== 'skipped') super._witness(l, q); }
  askHelp() { return { ok: false, why: 'You have no work to hand over.' }; }

  tick(dt) {
    this.t += dt; this._work(dt); this.crew.tick(dt, this.phaseIndex);
    for (const sys in this.ledger) if (this.ledger[sys] >= 3 && !this.crew.quiet) {   // not in the thick of a story; worn out: a fault, and the crew that repairs it have one more thing to do
      this.ledger[sys] = 0.6; if (!this.shipState?.sys[sys]) continue; const ev = this.shipState.damage(sys, 0.35);
      this.emit({ type: 'consequence', sys, status: ev.status, name: ev.name });
    }
  }
}
