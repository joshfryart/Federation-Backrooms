// Research missions (Systems Nominal): the mission board on the bridge (command chair, js/panels.js group 'Missions').
// The Fleet sends the Saint John research work in the sector she is in. Pick an offer, accept it, and it walks you
// through its steps one at a time; each step is checked against the ship and the sector (js/space.js), so you do the
// real thing: fly there, scan, beam, raise shields, hold station, and give your crew the orders the job needs.
// A finished mission goes in the service record with a grade; everything that happens goes in the mission log.
//
// Five kinds:
//   survey   go to a body, run a full survey scan, order Sciences to chart it
//   sample   go to a body, scan it, beam a sample aboard, order Sciences to analyse it
//   rescue   answer a distress call at a wreck or station: Medical to the transporter room, scan for life signs,
//            beam the survivors over (shields down, in range, out of warp)
//   escort   meet a science probe at one contact, shields up, Security to stations, bring it to another, hold station while it deploys
//   anomaly  close on an anomaly, scan it, Engineering tunes the shields, shields up, survey it, hold station while it reads out
//
// Plain data and logic, no DOM, no three.js: node-testable (tools/test-research.mjs).
//   const R = new Research(); R.offers(space) -> [{ id, type, title, brief, poi, to }]
//   R.accept(id, space, t) / R.abandon(t) / R.tick(dt, core) (core.space is the sector) / R.order(t) -> { dept, room, text } | { ok:false, why }
//   R.transport(core, t) (rescue) / R.current() -> { title, step, n, of, progress } | null / R.toJSON() / R.load(o)
// t (seconds, main.js passes G.time) only stamps the log; grades compare the mission's own ticked time with its par.
import { BEAM_KM, arriveAt, KIND_NAME, inSentence } from './space.js';

export const RESEARCH_TYPES = {
  survey: { name: 'Survey', kinds: ['planet', 'giant', 'moon', 'comet', 'asteroids'], par: 420 },
  sample: { name: 'Sample', kinds: ['planet', 'giant', 'moon', 'comet', 'asteroids', 'nebula'], par: 480 },
  rescue: { name: 'Rescue', kinds: ['derelict', 'station'], par: 420 },
  escort: { name: 'Escort', kinds: ['station', 'planet', 'moon'], par: 600 },
  anomaly: { name: 'Anomaly', kinds: ['anomaly', 'nebula'], par: 540 },
};
export const RESEARCH_ORDER = ['survey', 'sample', 'rescue', 'escort', 'anomaly'];
const PROBES = ['Kepler', 'Halley', 'Vega', 'Curie', 'Tycho', 'Sagan', 'Leavitt', 'Ride'];
const SHIPS = ['Pioneer', 'Corvus', 'Ellison', 'Marigold', 'Tamsin'];

function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const kindName = (p) => KIND_NAME[p.kind] || p.kind;

// the steps of a mission. Kinds: go (arrive at poi), scan (poi scanned to tier), beam (n finds from poi aboard),
// order (crew orders from the board), shields (up / down), transport (rescue: energize from the board), hold (stay within km of poi for secs)
function stepsFor(type, p, q, extra) {
  switch (type) {
    case 'survey': return [
      { k: 'go', poi: p.id, text: `Set course for ${inSentence(p.name)} and arrive` },
      { k: 'scan', poi: p.id, tier: 2, text: `Survey scan of ${inSentence(p.name)} (sensors to survey)` },
      { k: 'order', dept: 'sciences', room: 'lab', text: `Order Sciences to chart the survey in the lab` }];
    case 'sample': return [
      { k: 'go', poi: p.id, text: `Set course for ${inSentence(p.name)} and arrive` },
      { k: 'scan', poi: p.id, tier: 1, text: `Active scan of ${inSentence(p.name)} to find a sample` },
      { k: 'beam', poi: p.id, n: 1, text: `Beam a sample aboard (shields down, in range)` },
      { k: 'order', dept: 'sciences', room: 'lab', text: 'Order Sciences to analyse it in the lab' }];
    case 'rescue': return [
      { k: 'go', poi: p.id, text: `Answer the distress call: go to ${inSentence(p.name)}` },
      { k: 'order', dept: 'medical', room: 'transporter', text: 'Order Medical to stand by in the transporter room' },
      { k: 'scan', poi: p.id, tier: 1, text: `Active scan of ${inSentence(p.name)} for life signs` },
      { k: 'transport', poi: p.id, n: extra.survivors, text: `Energize: beam ${extra.survivors} survivors aboard (shields down, in range)` }];
    case 'escort': return [
      { k: 'go', poi: p.id, text: `Meet the probe ${extra.probe} at ${inSentence(p.name)}` },
      { k: 'shields', up: true, text: 'Raise shields for the escort' },
      { k: 'order', dept: 'security', room: 'bridge', text: 'Order Security to the bridge for the escort' },
      { k: 'go', poi: q.id, text: `Escort the probe to ${inSentence(q.name)}` },
      { k: 'hold', poi: q.id, km: arriveAt(q) * 2 + 2e5, secs: 60, text: `Hold station at ${inSentence(q.name)} while the probe deploys` }];
    case 'anomaly': return [
      { k: 'go', poi: p.id, text: `Close on ${inSentence(p.name)}` },
      { k: 'scan', poi: p.id, tier: 1, text: `Active scan of the ${kindName(p)}` },
      { k: 'order', dept: 'engineering', room: 'engineering', text: 'Order Engineering to tune the shields to it' },
      { k: 'shields', up: true, text: 'Raise shields' },
      { k: 'scan', poi: p.id, tier: 2, text: 'Run a survey scan with the shields up' },
      { k: 'hold', poi: p.id, km: arriveAt(p) * 2 + 2e5, secs: 45, text: 'Hold station while the readings come in' }];
  }
  return [];
}

export class Research {
  constructor() { this.seq = 0; this.active = null; this.log = []; this.record = []; this.old = { done: 0, commended: 0, total: 0 }; this.pick = null; this._offers = null; this._key = ''; }

  // three offers for the sector, one each of three kinds, the same for the same sector and seq
  offers(space) {
    const S = space?.sector; if (!S) return [];
    const key = `${S.seed}:${this.seq}`; if (this._key === key && this._offers) return this._offers;
    const r = rng(S.seed * 7919 + this.seq * 104729 + 17), pois = S.pois, out = [];
    const types = RESEARCH_ORDER.slice().sort(() => r() - 0.5);
    // places still to do first; only a sector with too little left offers an old place again (never a sample that is already aboard)
    for (const [type, again] of [...types.map(x => [x, false]), ...types.filter(x => x !== 'sample').map(x => [x, true])]) {
      if (out.length >= 3) break; if (out.some(o => o.type === type)) continue;
      const T = RESEARCH_TYPES[type], cand = pois.filter(p => T.kinds.includes(p.kind) && (again || !this.finished(type, p, space)));
      if (!cand.length) continue;
      const p = cand[Math.floor(r() * cand.length)], extra = {};
      let q = null;
      if (type === 'escort') { const o = pois.filter(x => x !== p && ['planet', 'moon', 'giant', 'station', 'comet'].includes(x.kind)); if (!o.length) continue; q = o[Math.floor(r() * o.length)]; extra.probe = `${PROBES[Math.floor(r() * PROBES.length)]}-${1 + Math.floor(r() * 9)}`; }
      if (type === 'rescue') { extra.survivors = 2 + Math.floor(r() * 5); extra.ship = p.kind === 'derelict' ? p.name : `${p.name} crew`; }
      const title = { survey: `Survey ${p.name}`, sample: `Sample from ${p.name}`, rescue: `Distress call: ${p.name}`, escort: `Escort probe ${extra.probe}`, anomaly: `Study the ${kindName(p)}` }[type];
      const brief = { survey: `Fleet Cartography wants a full survey of ${/^Comet |belt$/.test(p.name) ? '' : `the ${kindName(p)} `}${inSentence(p.name)}.`,
        sample: `The science council asks for a physical sample from ${inSentence(p.name)}.`,
        rescue: `A distress beacon at ${inSentence(p.name)}: ${extra.survivors} life signs, failing life support.`,
        escort: `Meet the survey probe ${extra.probe} at ${inSentence(p.name)} and see it safely to ${inSentence(q?.name || '')}.`,
        anomaly: `${p.kind === 'anomaly' ? 'Long-range sensors have picked up a subspace anomaly' : `Sensors read subspace distortion in ${inSentence(p.name)}`}. Shield the ship and take readings.` }[type];
      out.push({ id: `${type}-${S.seed}-${this.seq}`, type, title, brief, poi: p.id, to: q?.id || null, extra });
    }
    this._key = key; this._offers = out; if (!out.some(o => o.id === this.pick)) this.pick = out[0]?.id || null;
    return out;
  }

  // nothing left to do there for this kind of mission: surveyed already, no sample left to beam, survivors already aboard
  finished(type, p, space) {
    if (type === 'sample') return !p.finds?.some(f => f.beam && f.tier <= 1 && !space.taken?.[`${p.id}|${f.name}`]);
    if (type === 'survey' || type === 'anomaly') return (space.scans?.[p.id] ?? -1) >= 2;
    if (type === 'rescue') return this.record.some(x => x.type === 'rescue' && x.title === `Distress call: ${p.name}` && /^Commend|^Completed/.test(x.grade));
    return false;
  }

  note(t, text) { this.log.push({ t: Math.round(t || 0), text }); if (this.log.length > 40) this.log.splice(0, this.log.length - 40); return text; }

  accept(id, space, t = 0) {
    if (this.active) return { ok: false, why: `Already on a mission: ${this.active.title}.` };
    const o = this.offers(space).find(x => x.id === (id || this.pick)); if (!o) return { ok: false, why: 'No mission picked.' };
    const p = space.poi(o.poi), q = o.to ? space.poi(o.to) : null; if (!p) return { ok: false, why: 'That contact is gone.' };
    for (const x of [p, q]) if (x && space.scans && space.scans[x.id] == null) space.scans[x.id] = 0;   // the Fleet told us what it is: the helm calls it by name, not "Unknown contact 14"
    this.active = { id: o.id, type: o.type, title: o.title, brief: o.brief, poi: o.poi, seed: space.sector.seed, steps: stepsFor(o.type, p, q, o.extra).map(s => ({ ...s, done: false, held: 0 })), i: 0, spent: 0, orders: 0 };
    for (const s of this.active.steps) if (s.k === 'beam') s.n += Object.keys(space.taken || {}).filter(k => k.startsWith(s.poi + '|')).length;   // a new sample, not one beamed up earlier
    this.seq++; this._offers = null;
    this.note(t, `Accepted: ${o.title}. ${o.brief}`);
    return { ok: true, mission: this.active };
  }
  abandon(t = 0) {
    const a = this.active; if (!a) return { ok: false, why: 'No mission under way.' };
    this.active = null; this.note(t, `Abandoned: ${a.title}.`);
    this.record.push({ title: a.title, type: a.type, grade: 'Abandoned', mins: Math.round(a.spent / 60) }); this.trim();
    return { ok: true };
  }
  // the list keeps the last 50; what falls off it still counts (js/voyage.js pays merit by these totals)
  trim() { if (this.record.length > 50) for (const x of this.record.splice(0, this.record.length - 50)) { this.old.total++; if (/^Commend|^Completed/.test(x.grade)) this.old.done++; if (x.grade === 'Commendation') this.old.commended++; } }
  step() { const a = this.active; return a ? a.steps[a.i] || null : null; }

  current() {
    const a = this.active, s = this.step(); if (!a || !s) return null;
    return { title: a.title, type: a.type, step: s.text, k: s.k, n: a.i + 1, of: a.steps.length, progress: s.k === 'hold' ? Math.min(1, s.held / s.secs) : 0, poi: s.poi || null };
  }

  // the board's "Give orders" button: the order the current step asks for (main.js sends the crew)
  order(t = 0) {
    const s = this.step(); if (!s) return { ok: false, why: 'No mission under way.' };
    if (s.k !== 'order') return { ok: false, why: `Nothing to order yet. Next: ${s.text}.` };
    this.active.orders++; const out = { ok: true, dept: s.dept, room: s.room, text: s.text.replace(/^Order /, '') };
    this.advance(t, `Ordered: ${out.text}.`); return out;
  }
  // rescue: energize from the board, with the transporter's own conditions
  transport(core, t = 0) {
    const s = this.step(), S = core?.space; if (!s) return { ok: false, why: 'No mission under way.' };
    if (s.k !== 'transport') return { ok: false, why: `Not yet. Next: ${s.text}.` };
    const p = S?.poi(s.poi); if (!p) return { ok: false, why: 'Lost the contact.' };
    if (core.flight?.warp > 0) return { ok: false, why: 'Cannot beam at warp.' };
    if (S.surface(p) > BEAM_KM) return { ok: false, why: 'Out of transporter range (50,000 km at most).' };
    if (core.shields?.up) return { ok: false, why: 'Shields are up. Lower them to beam.' };
    if (core.lvl && core.lvl('transport') >= 2) return { ok: false, why: 'Transporter offline.' };
    this.advance(t, `${s.n} survivors beamed aboard from ${inSentence(p.name)}.`); return { ok: true, survivors: s.n };
  }

  // check the current step against the ship; returns the events of this tick: [{ what: 'step'|'done', text }]
  tick(dt, core, t = 0) {
    const a = this.active, S = core?.space, out = []; if (!a || !S) return out; a.spent += dt;
    if (S.sector.seed !== a.seed) { this.note(t, `Left the sector: ${a.title} called off.`); this.record.push({ title: a.title, type: a.type, grade: 'Called off', mins: Math.round(a.spent / 60) }); this.trim(); this.active = null; out.push({ what: 'off', text: `Mission called off: we left the sector.` }); return out; }
    for (let guard = 0; guard < 8 && this.active; guard++) {
      const s = this.step(); if (!s) break; let ok = false;
      const p = s.poi ? S.poi(s.poi) : null;
      if (s.k === 'go') ok = !!p && S.dist(p) <= arriveAt(p) * 1.5 + 1e4 && !(core.flight?.warp > 0);
      else if (s.k === 'scan') ok = !!p && (S.scans[p.id] ?? -1) >= s.tier;
      else if (s.k === 'beam') ok = !!p && Object.keys(S.taken).filter(k => k.startsWith(p.id + '|')).length >= s.n;
      else if (s.k === 'shields') ok = !!core.shields && core.shields.up === s.up;
      else if (s.k === 'hold') { if (p && S.dist(p) <= s.km && !(core.flight?.warp > 0)) s.held += dt; ok = s.held >= s.secs; }
      if (!ok) break;
      const ev = this.advance(t, `Done: ${s.text}.`); out.push(ev);
    }
    return out;
  }
  advance(t, text) {
    const a = this.active, s = a.steps[a.i]; s.done = true; a.i++; this.note(t, text);
    if (a.i < a.steps.length) return { what: 'step', text: `Next: ${a.steps[a.i].text}.` };
    const secs = a.spent, par = RESEARCH_TYPES[a.type].par, grade = secs <= par ? 'Commendation' : secs <= par * 2 ? 'Completed' : 'Completed late';
    this.record.push({ title: a.title, type: a.type, grade, mins: Math.round(secs / 60) }); this.trim();
    this.note(t, `Mission complete: ${a.title}. ${grade}.`); this.active = null;
    return { what: 'done', text: `Mission complete: ${a.title}. ${grade}.`, grade };
  }
  stats() { const c = this.record.filter(r => /^Commend|^Completed/.test(r.grade)); const o = this.old; return { done: o.done + c.length, commended: o.commended + c.filter(r => r.grade === 'Commendation').length, total: o.total + this.record.length }; }

  toJSON() { return { seq: this.seq, active: this.active ? JSON.parse(JSON.stringify(this.active)) : null, log: this.log.slice(-40), record: this.record.slice(-50), old: { ...this.old } }; }
  load(o, space = null) {
    if (!o || typeof o !== 'object') return this;
    if (Number.isFinite(+o.seq)) this.seq = Math.max(0, Math.min(1e6, +o.seq | 0));
    if (Array.isArray(o.log)) this.log = o.log.filter(e => e && typeof e.text === 'string').slice(-40).map(e => ({ t: +e.t || 0, text: e.text.slice(0, 160) }));
    if (o.old && typeof o.old === 'object') for (const k of Object.keys(this.old)) this.old[k] = Math.max(0, Math.min(1e6, +o.old[k] | 0));
    if (Array.isArray(o.record)) this.record = o.record.filter(e => e && typeof e.title === 'string').slice(-50).map(e => ({ title: e.title.slice(0, 80), type: RESEARCH_TYPES[e.type] ? e.type : 'survey', grade: String(e.grade || '').slice(0, 20), mins: Math.max(0, +e.mins | 0) }));
    const a = o.active;
    if (a && RESEARCH_TYPES[a.type] && Array.isArray(a.steps) && a.steps.length && a.steps.length <= 8 && (!space || (a.seed === space.sector.seed && space.poi(a.poi)))) {
      const K = new Set(['go', 'scan', 'beam', 'order', 'shields', 'transport', 'hold']);
      const steps = a.steps.filter(s => s && K.has(s.k) && typeof s.text === 'string' && (!s.poi || !space || space.poi(s.poi)));
      if (steps.length === a.steps.length) this.active = { id: String(a.id).slice(0, 60), type: a.type, title: String(a.title).slice(0, 80), brief: String(a.brief || '').slice(0, 200), poi: a.poi, seed: +a.seed >>> 0, i: Math.max(0, Math.min(steps.length - 1, +a.i | 0)), spent: Math.max(0, +a.spent || 0), orders: +a.orders | 0,
        steps: steps.map(s => ({ k: s.k, text: s.text.slice(0, 120), poi: s.poi, tier: s.tier, n: s.n, dept: s.dept, room: s.room, up: s.up, km: s.km, secs: s.secs, done: !!s.done, held: +s.held || 0 })) };
    }
    return this;
  }
}
