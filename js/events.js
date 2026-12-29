// Ship events (Systems Nominal): things that happen to the Saint John while you are on watch, and that the bridge has to handle.
// Every few minutes of play one starts (never two at once): it raises its alert, does its damage, and walks the bridge through
// the steps that deal with it. Each step is checked against the ship (js/shipcore.js, js/crew.js), so you do the real thing:
// raise shields, slow down, push the structural integrity field, boost the scrubbers, send the crew, answer the hail.
// Leave it too long and it gets worse: storms knock systems out, breaches cost lives, cascades spread.
//
// Six kinds:
//   ion_storm     shields up, slow to a quarter impulse, Engineering tunes the shields, ride it out (shields down = systems hit)
//   hull_breach   a breach on one deck: SIF to full, damage control to the room, hold the force fields while they seal it
//   outbreak      a contagion aboard: Medical to sickbay, scrubbers to boost, hold quarantine, Sciences finds the cure
//   power_cascade EPS grid overloading: reactor to 70 % or less, Engineering to engineering, wait for the grid, power back up
//   first_contact an unknown ship hails: go to yellow alert, then answer at the comms station (greet, warn off, or ignore)
//   drill         the captain's general quarters drill: red alert, hold while the crew reach stations, stand down
//
// Plain data and logic, no DOM, no three.js: node-testable (tools/test-events.mjs).
//   const E = new ShipEvents({ seed, enabled }); E.tick(dt, { core, alerts, ship, plan }) -> [{ what: 'start'|'step'|'worse'|'done'|'fail', text }]
//   E.start(type, ctx) (the board's "Run a drill" and tests) / E.order() -> { ok, dept, room, text } / E.answer(choice, ctx) (first contact)
//   E.current() -> { title, step, n, of, progress, type, hail } | null / E.stats() / E.toJSON() / E.load(o)
// An event in progress is not saved: a new shift starts clean. The log and the record are.

import { an } from './data.js';
import { SYSTEMS } from './crew.js';

export const EVENT_TYPES = {
  ion_storm: { name: 'Ion storm', par: 240, alert: 'yellow', weight: 3 },
  hull_breach: { name: 'Hull breach', par: 240, alert: 'hull_breach', weight: 2 },
  outbreak: { name: 'Outbreak', par: 300, alert: 'medical_emergency', weight: 2 },
  power_cascade: { name: 'Power cascade', par: 300, alert: 'power_failure', weight: 2 },
  first_contact: { name: 'First contact', par: 150, alert: null, weight: 2 },
  drill: { name: 'Drill', par: 120, alert: null, weight: 1 },
  fire: { name: 'Fire', par: 180, alert: 'fire', weight: 2 },
};
export const EVENT_ORDER = Object.keys(EVENT_TYPES);
const FIRE_ROOMS = ['mess', 'workshop', 'stores', 'cargo', 'lounge', 'gym', 'shuttlebay'];   // where a fire can start
const BREACH_ROOMS = ['lounge', 'gym', 'mess', 'arboretum', 'holodeck', 'cargo', 'shuttlebay', 'stores', 'workshop'];
const ROOM_NAME = { lounge: 'lounge', gym: 'gym', mess: 'galley', arboretum: 'arboretum', holodeck: 'holo-playroom', cargo: 'cargo bay', shuttlebay: 'shuttlebay', stores: 'stores', workshop: 'machine shop' };
const STORM_HITS = ['sensors', 'comms', 'computer', 'helm', 'eps', 'lighting'];
const VESSELS = ['Teshari', 'Ovonn', 'Qellan', 'Marrish', 'Ithrae', 'Velk', 'Sundari', 'Haskaan'];
const HULLS = ['survey skiff', 'trader', 'long-range explorer', 'patrol cutter', 'pilgrim ship'];
const LEVELS = { green: 0, yellow: 1, red: 2 };

function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// the steps of an event. Kinds: shields (up/down), slow (out of warp, impulse <= max), sif (field >= min), scrub (scrubber mode),
// order (crew orders from the board), hold (secs while its own condition holds), repair (system hp >= min), reactor (setting <= max or >= min),
// alert (condition at least level, or exactly green), answer (first contact: the hail answered at the comms station)
function stepsFor(type, x) {
  switch (type) {
    case 'ion_storm': return [
      { k: 'shields', up: true, text: 'Raise shields against the storm' },
      { k: 'slow', max: 0.25, text: 'Drop out of warp and slow to a quarter impulse or less' },
      { k: 'order', dept: 'engineering', room: 'engineering', text: 'Order Engineering to tune the shields to the storm' },
      { k: 'hold', secs: 90, need: 'shields', text: 'Ride out the storm with shields up' }];
    case 'hull_breach': return [
      { k: 'sif', min: 0.95, text: 'Structural integrity field to full (engineering, field generators)' },
      { k: 'order', dept: 'engineering', room: x.room, text: `Order a damage control team to the ${ROOM_NAME[x.room] || x.room}, deck ${x.deck + 1}` },
      { k: 'hold', secs: 60, need: 'sif', min: 0.95, text: 'Hold the field while they seal the breach' }];
    case 'outbreak': return [
      { k: 'order', dept: 'medical', room: 'sickbay', text: 'Order Medical to sickbay to treat the sick' },
      { k: 'scrub', mode: 'boost', text: 'Life support scrubbers to boost' },
      { k: 'hold', secs: 75, need: 'scrub', mode: 'boost', text: 'Hold quarantine with the scrubbers on boost' },
      { k: 'order', dept: 'sciences', room: 'lab', text: 'Order Sciences to the lab to find a cure' }];
    case 'power_cascade': return [
      { k: 'reactor', max: 0.7, text: 'Lower the reactor to 70 % or less to stop the overload' },
      { k: 'order', dept: 'engineering', room: 'engineering', text: 'Order Engineering to reroute the EPS grid' },
      { k: 'repair', sys: 'eps', min: 0.75, text: 'Wait for the EPS grid to come back (keep the reactor low)' },
      { k: 'reactor', min: 0.9, text: 'Bring the reactor back up to 90 % or more' }];
    case 'first_contact': return [
      { k: 'alert', level: 'yellow', text: 'Go to yellow alert' },
      { k: 'answer', text: `Answer the hail from the ${x.vessel} at the comms station` }];
    case 'fire': return [
      { k: 'order', dept: 'engineering', room: x.room, text: `Order damage control to the ${ROOM_NAME[x.room] || x.room}, deck ${x.deck + 1}` },
      { k: 'hold', secs: 40, need: null, text: 'Keep the deck clear while they put it out' }];
    case 'drill': return [
      { k: 'alert', level: 'red', text: 'Sound general quarters: red alert' },
      { k: 'hold', secs: 45, need: 'red', text: 'Hold while the crew reach their stations' },
      { k: 'alert', level: 'green', exact: true, text: 'Stand down: condition green' }];
  }
  return [];
}

/** the settings an event can ask for, as they are now */
function settings(ctx) {
  const c = ctx.core, o = { red: !!ctx.alerts?.get('red') }; if (!c) return o;
  return { ...o, shields: c.shields?.manual, helm: c.helm && { ...c.helm }, sif: c.fields?.sif, scrub: c.atmo?.scrubbers, reactor: c.reactor?.setting, alert: c.alert?.manual };
}
const SETS = { shields: 'shields', slow: 'helm', sif: 'sif', scrub: 'scrub', reactor: 'reactor', alert: 'alert' };   // step -> the setting it asks for
export class ShipEvents {
  constructor({ seed = 1, enabled = true, pace = 1 } = {}) { this.pace = Math.max(1, pace);   // pace: a long, calm watch (js/pace.js T) has its events further apart
    this.r = rng((seed * 2654435761) >>> 0); this.enabled = enabled; this.active = null; this.log = []; this.record = []; this.old = { handled: 0, commended: 0, total: 0 }; this.seq = 0;
    this.gap = (300 + this.r() * 180) * this.pace; this.lastType = null; this.queue = []; this.toClear = []; this.helped = null;
  }
  note(t, text) { this.log.push({ t: Math.round(t || 0), text }); if (this.log.length > 40) this.log.splice(0, this.log.length - 40); return text; }
  // the list keeps the last 50; what falls off it still counts (js/voyage.js pays merit by these totals)
  trim() { if (this.record.length > 50) for (const x of this.record.splice(0, this.record.length - 50)) { this.old.total++; if (/^Commend|^Handled/.test(x.grade)) this.old.handled++; if (x.grade === 'Commendation') this.old.commended++; } }
  step() { const a = this.active; return a ? a.steps[a.i] || null : null; }

  // pick what comes next: weighted, not the same kind twice running
  pickType() {
    const c = EVENT_ORDER.filter(k => k !== this.lastType), tot = c.reduce((s, k) => s + EVENT_TYPES[k].weight, 0);
    let x = this.r() * tot; for (const k of c) { x -= EVENT_TYPES[k].weight; if (x <= 0) return k; } return c[0];
  }

  // start one (the scheduler, the board's drill button, tests). ctx: { core, alerts, ship, plan }
  start(type, ctx = {}, t = 0, at = null) {   // at: the place and ship of one that comes back from a save
    if (this.active) return { ok: false, why: `Already dealing with: ${this.active.title}.` };
    const T = EVENT_TYPES[type]; if (!T) return { ok: false, why: 'No such event.' };
    const x = {}, ship = at ? null : ctx.ship || ctx.core?.state, plan = ctx.plan;
    if (type === 'hull_breach' || type === 'fire') {
      const from = type === 'fire' ? FIRE_ROOMS : BREACH_ROOMS, opts = []; (plan || [[], [], [], ['cargo']]).forEach((d, i) => d.forEach(rm => { if (from.includes(rm)) opts.push([rm, i]); }));
      const [room, deck] = opts.length ? opts[Math.floor(this.r() * opts.length)] : ['cargo', 3]; x.room = room; x.deck = deck;
    }
    if (type === 'first_contact') { x.vessel = `${VESSELS[Math.floor(this.r() * VESSELS.length)]} ${HULLS[Math.floor(this.r() * HULLS.length)]}`; x.wary = this.r() < 0.4; }
    if (at) Object.assign(x, at);
    const title = { ion_storm: 'Ion storm', hull_breach: `Hull breach, deck ${(x.deck ?? 0) + 1}`, outbreak: 'Outbreak aboard', power_cascade: 'EPS power cascade', first_contact: `Hail from ${an(x.vessel)}`, drill: 'General quarters drill', fire: `Fire in the ${ROOM_NAME[x.room] || x.room}, deck ${(x.deck ?? 0) + 1}` }[type];
    const brief = { ion_storm: 'An ion storm is sweeping over the ship. Sensors and comms are hit.',
      hull_breach: `Hull breach in the ${ROOM_NAME[x.room] || x.room}, deck ${(x.deck ?? 0) + 1}. Force fields are holding, just.`,
      outbreak: 'Sickbay reports a fast-spreading illness among the crew.',
      power_cascade: 'The EPS grid is overloading. Power is failing deck by deck.',
      first_contact: `An unknown ${x.vessel} has dropped out of warp nearby and is hailing us.`,
      drill: 'The captain has called a general quarters drill. The crew is being timed.',
      fire: `Fire in the ${ROOM_NAME[x.room] || x.room}, deck ${(x.deck ?? 0) + 1}. The room is filling with smoke.` }[type], head = brief.toLowerCase().includes(title.toLowerCase()) ? '' : `${title}. `;   // a title the first sentence says anyway is not said twice
    this.active = { id: `${type}-${++this.seq}`, type, title, brief, x, steps: stepsFor(type, x).map(s => ({ ...s, done: false, held: 0 })), i: 0, spent: 0, idle: 0, was: {}, gave: {}, pre: settings(ctx), hits: 0, harm: 0, hitT: 0 };
    this.lastType = type;
    if (T.alert && ctx.alerts) { const a = ctx.alerts.raise(T.alert, { source: 'event', reason: brief, deck: x.deck, scope: x.deck != null ? 'deck' : undefined }); if (a) { a.fromEvent = this.active.id; a.roomType = x.room; } }
    if (ship) {   // the first blow
      if (type === 'ion_storm') { ship.damage('sensors', 0.3, { part: 'ion discharge' }); ship.damage('comms', 0.25, { part: 'ion discharge' }); }
      else if (type === 'hull_breach') ship.damage('gravity', 0.2, { part: 'deck plating buckled' });
      else if (type === 'fire') ship.damage('lighting', 0.15, { part: 'scorched wiring' });
      else if (type === 'outbreak') ship.damage('sickbay', 0.15, { part: 'biobeds full' });
      else if (type === 'power_cascade') ship.damage('eps', Math.max(0, ship.hp('eps') - 0.45), { part: 'conduit overload' });
    }
    this.note(t, `${title}: ${brief}`);
    return { ok: true, event: this.active, text: `${head}${brief} First: ${this.active.steps[0].text}.` };
  }

  current() {
    const a = this.active, s = this.step(); if (!a || !s) return null;
    return { title: a.title, type: a.type, brief: a.brief, step: s.text, k: s.k, n: a.i + 1, of: a.steps.length, progress: s.k === 'hold' ? Math.min(1, s.held / s.secs) : 0, hail: a.type === 'first_contact' ? a.x.vessel : null, room: a.x.room || null, deck: a.x.deck ?? null };
  }

  // the board's "Give the crew their orders" (main.js sends the people)
  order(t = 0) {
    const s = this.step(); if (!s) return { ok: false, why: 'No ship event under way.' };
    if (s.k !== 'order') return { ok: false, why: `Nothing to order yet. Next: ${s.text}.` };
    const out = { ok: true, dept: s.dept, room: s.room, text: s.text.replace(/^Order /, '') };
    if (!this.watch) this.active.yours = true;
    this.advance(t, `Ordered: ${out.text}.`); return out;
  }
  // first contact: the comms station's answer. Greeting with shields down is the good answer; a wary crew reads raised shields as a threat
  answer(choice, ctx = {}, t = 0) {
    const a = this.active, s = this.step(); if (!a || a.type !== 'first_contact') return { ok: false, why: 'No one is hailing us.' };
    if (s.k !== 'answer') return { ok: false, why: `Not yet. First: ${s.text}.` };
    const core = ctx.core, sh = !!core?.shields?.up, ship = ctx.ship || core?.state, v = a.x.vessel;
    let say, result;
    if (choice === 'greet') {
      if (a.x.wary && sh) { result = 'tense'; a.harm++; ship?.damage('helm', 0.15, { part: 'warning shot' }); say = `The ${v} reads our raised shields as a threat and fires a warning shot across the bow before they warp away.`; }
      else { result = 'friendly'; say = `The ${v} returns the greeting. They share star charts and wish us a safe voyage.`; }
    } else if (choice === 'warn') { result = 'warned'; say = `The ${v} acknowledges and leaves the system. No harm done, no friends made.`; }
    else { result = 'ignored'; a.harm++; say = `No answer from us. The ${v} waits, then leaves.`; }
    if (!this.watch) a.yours = true;
    a.result = result; s.text = `${s.text}: ${{ friendly: 'greeted', tense: 'greeted, shields up', warned: 'warned off', ignored: 'not answered' }[result]}`;
    const ev = this.advance(t, say); return { ok: true, result, text: say, ev };
  }

  // what each step needs, read off the ship
  met(s, ctx) {
    const core = ctx.core, ship = ctx.ship || core?.state;
    switch (s.k) {
      case 'shields': return !!core?.shields && core.shields.up === s.up;
      case 'slow': return !!core && !(core.flight.warp > 0) && !(core.helm.warp > 0) && core.helm.impulse <= s.max + 1e-6;
      case 'sif': return (core?.fields?.sif ?? 0) >= s.min - 1e-6;
      case 'scrub': return core?.atmo?.scrubbers === s.mode;
      case 'repair': return !!ship && ship.hp(s.sys) >= s.min;
      case 'reactor': return !!core && (s.max != null ? core.reactor.setting <= s.max + 1e-6 : core.reactor.setting >= s.min - 1e-6);
      case 'alert': { const lv = core?.alert?.level || 'green'; return s.exact ? lv === s.level : LEVELS[lv] >= LEVELS[s.level]; }
      case 'hold': return s.need === 'shields' ? !!core?.shields?.up : s.need === 'sif' ? (core?.fields?.sif ?? 0) >= s.min - 1e-6 : s.need === 'scrub' ? core?.atmo?.scrubbers === s.mode : s.need === 'red' ? core?.alert?.level === 'red' : true;
    }
    return false;
  }

  // ctx: { core, alerts, ship, plan }. Returns this tick's news: [{ what, text }]
  tick(dt, ctx = {}, t = 0) {
    const out = [];
    if (!this.active) {
      this.drain(ctx, out); if (!this.enabled) return out;
      this.gap -= dt; if (this.gap > 0 || ctx.quiet) return out;
      this.gap = (420 + this.r() * 360) * this.pace; const r = this.start(this.pickType(), ctx, t); if (r.ok) out.push({ what: 'start', text: r.text, type: r.event.type });
      return out;
    }
    const a = this.active, ship = ctx.ship || ctx.core?.state, T = EVENT_TYPES[a.type]; a.spent += dt;
    this.worsen(dt, ctx, out, t); this.crewStep(dt, ctx, t);
    for (let guard = 0; guard < 8 && this.active === a; guard++) {
      const s = this.step(); if (!s || s.k === 'order' || s.k === 'answer') break;
      if (s.k === 'hold') { if (this.met(s, ctx)) s.held += dt; if (s.held < s.secs) break; }
      else if (!this.met(s, ctx)) break;
      const k = SETS[s.k]; if (k && !(k in a.gave) && JSON.stringify(settings(ctx)[k]) !== JSON.stringify(a.pre[k])) a.yours = true;   // you set it, not the watch
      if (k && k in a.pre && !(k in a.was)) a.was[k] = a.pre[k];   // set by hand for this event: if the watch changes it later, it goes back to what it was before all this
      this.advance(t, `Done: ${s.text}.`, ctx);
    }
    // the crew's own work: the grid comes back while Engineering reroutes and the reactor stays low
    if (this.active === a && a.type === 'power_cascade' && a.i >= 2 && ship && (ctx.core?.reactor.setting ?? 1) <= 0.7 + 1e-6) { const hp = ship.hp('eps') + 0.01 * dt; if (hp < 0.75) ship.sys.eps.hp = hp; else if (ship.hp('eps') < 0.75) ship.repair('eps', { hp: 0.8, by: 'npc' }); }   // quiet until it is back, then one 'patched' event
    // someone mended the grid properly with their own hands (a crew patch never gets this far): nothing left to cascade
    if (this.active === a && a.type === 'power_cascade' && ship && ship.hp('eps') > 0.9) { for (const s of a.steps) s.done = true; a.yours = true; this.finish(t, ctx, null); }
    // left far too long: it ends badly
    if (this.active === a && a.spent > T.par * 3) this.fail(t, ctx);
    return this.drain(ctx, out);
  }

  // the watch does not wait for you: a step left alone for ctx.crew seconds is done by whoever has the post (main.js gives longer when you are the one in command). No ctx.crew: nobody helps
  crewStep(dt, ctx, t) {
    const a = this.active, s = this.step(), core = ctx.core; if (!a || !s || !(ctx.crew > 0) || !core) return;
    if (s.k !== 'order' && s.k !== 'answer' && this.met(s, ctx)) { a.idle = 0; return; }
    a.idle += dt; if (a.idle < ctx.crew) return; a.idle = 0; this.helped = core;
    const was = (k, v) => { if (!(k in a.was)) a.was[k] = v; }, need = s.k === 'hold' ? { shields: 'shields', sif: 'sif', scrub: 'scrub', red: 'alert' }[s.need] : s.k;
    if (need === 'shields') { was('shields', core.shields.manual); core.setShields(s.up ?? true); a.gave.shields = core.shields.manual; }
    else if (need === 'slow') { if (core.helm.warp > 0 || core.helm.impulse > s.max) { was('helm', { ...core.helm }); core.setWarp(0); core.setImpulse(s.max); a.gave.helm = `${core.helm.warp}/${core.helm.impulse}`; } }   // still slowing down: the helm is already set
    else if (need === 'sif') { was('sif', core.fields.sif); core.setSif(1); a.gave.sif = core.fields.sif; }
    else if (need === 'scrub') { was('scrub', core.atmo.scrubbers); core.setScrubbers(s.mode); a.gave.scrub = core.atmo.scrubbers; }
    else if (need === 'reactor') { was('reactor', core.reactor.setting); core.setReactor(s.max ?? Math.max(s.min, a.was.reactor)); a.gave.reactor = core.reactor.setting; }
    else if (need === 'alert') { was('alert', core.alert.manual); core.setAlert(s.level ?? 'red'); a.gave.alert = core.alert.manual; if (s.exact && s.level === 'green' && !a.pre.red && !ctx.quiet) ctx.alerts?.clear('red'); }   // standing down takes the drill's own red alert off the list too
    else if (need === 'answer') { this.watch = true; this.answer('greet', ctx, t); this.watch = false; }
    else if (need === 'order') { this.watch = true; const o = this.order(t); this.watch = false; if (o.ok) this.queue.unshift({ what: 'order', dept: o.dept, room: o.room, text: o.text }); }
  }
  /** over: the settings the watch changed go back to what they were, but only those nobody has touched since */
  putBack(a, core) {
    const w = a.was, g = a.gave; if (!core) return;   // the watch never had to step in
    const mine = (k, now) => k in w && g[k] === now;
    if (mine('shields', core.shields.manual)) core.setShields(w.shields);
    if (mine('helm', `${core.helm.warp}/${core.helm.impulse}`)) { if (w.helm.warp > 0) core.setWarp(w.helm.warp); else core.setImpulse(w.helm.impulse); }
    if (mine('sif', core.fields.sif)) core.setSif(w.sif);
    if (mine('scrub', core.atmo.scrubbers)) core.setScrubbers(w.scrub);
    if (mine('reactor', core.reactor.setting)) core.setReactor(w.reactor);
    if (mine('alert', core.alert.manual)) core.setAlert(w.alert);
  }
  /** someone patched the breach, or put the fire out, with their own hands: that ends it */
  seal(ctx = {}, t = 0, type = 'hull_breach') { const a = this.active; if (a?.type !== type) return false; for (const s of a.steps) s.done = true; a.yours = a.byHand = true; this.finish(t, ctx, null); return true; }

  // what happens while it is not handled
  worsen(dt, ctx, out, t) {
    const a = this.active, ship = ctx.ship || ctx.core?.state, core = ctx.core; a.hitT += dt;
    if (a.hitT < 15) return; a.hitT = 0;
    let text = null;
    if (a.type === 'ion_storm' && !core?.shields?.up) { const id = STORM_HITS[Math.floor(this.r() * STORM_HITS.length)]; ship?.damage(id, 0.12, { part: 'ion strike' }); a.harm++; text = `The storm hits us unshielded: damage to ${SYSTEMS.find(x => x.id === id)?.name || id}.`; }
    else if (a.type === 'hull_breach' && !((core?.fields?.sif ?? 0) >= 0.95 - 1e-6)) { a.hits++; if (a.hits % 2 === 0) { a.harm++; text = `The breach is widening. ${a.hits / 2 === 1 ? 'One crew member' : `${a.hits / 2} crew`} hurt.`; } }
    else if (a.type === 'fire' && a.i === 0) { a.hits++; if (a.hits % 2 === 0) { a.harm++; ship?.damage('lighting', 0.1, { part: 'scorched wiring' }); text = `The fire in the ${ROOM_NAME[a.x.room] || a.x.room} is spreading.`; } }
    else if (a.type === 'outbreak' && a.i < 2) { a.hits++; if (a.hits % 2 === 0) { a.harm++; text = `More crew are falling sick (${2 + a.hits} now).`; } }
    else if (a.type === 'power_cascade' && a.i === 0) { ship?.damage('lighting', 0.08, { part: 'cascade' }); ship?.damage('eps', 0.04, { part: 'cascade' }); a.harm++; text = 'The cascade spreads: lights failing on another deck.'; }
    if (text) { this.note(t, text); this.queue.push({ what: 'worse', text }); }
  }

  advance(t, text, ctx = {}) {
    const a = this.active, s = a.steps[a.i]; s.done = true; a.i++; a.idle = 0; this.note(t, text);
    if (a.i < a.steps.length) { const ev = { what: 'step', text: `Next: ${a.steps[a.i].text}.` }; this.queue.push(ev); return ev; }
    return this.finish(t, ctx, null);
  }
  /** over without a word or a mark: something bigger has begun (the career's story). The active event, or null */
  drop(ctx = {}) { const a = this.active; if (!a) return null; if (EVENT_TYPES[a.type].alert) this.toClear.push([EVENT_TYPES[a.type].alert, a.id]); this.active = null; this.putBack(a, this.helped); this.helped = null; this.drain(ctx); return a; }
  finish(t, ctx, forced) {
    const a = this.active, T = EVENT_TYPES[a.type], secs = a.spent;
    let grade = forced || (secs <= T.par && a.harm === 0 ? 'Commendation' : secs <= T.par * 2 && a.harm <= 2 ? 'Handled' : 'Handled late');
    if (!forced && a.type === 'first_contact') grade = { friendly: 'Commendation', warned: 'Handled', tense: 'Handled late', ignored: 'Missed' }[a.result] || grade;
    const watch = !forced && !a.yours && !!this.helped; if (watch) grade = 'By the watch';   // you had no part in it: nothing to commend you for
    if (T.alert) this.toClear.push([T.alert, a.id]);
    this.record.push({ title: a.title, type: a.type, grade, mins: Math.round(secs / 60), harm: a.harm }); this.trim();
    const done = { ion_storm: 'The storm has passed.', hull_breach: 'The breach is sealed.', outbreak: 'The outbreak is contained.', power_cascade: 'The EPS grid is stable.', first_contact: 'Contact logged.', drill: 'Drill over.', fire: 'The fire is out.' }[a.type];
    const text = forced ? `${a.title}: ${forced.toLowerCase()}. ${a.harm} harmed along the way.` : watch ? `${done} The watch dealt with it.` : `${a.byHand ? '' : `${done} `}${a.title}: ${grade}.`;   // by hand: you were told that it is out / sealed as you did it
    this.note(t, text); this.active = null; this.putBack(a, this.helped); this.helped = null;
    const ev = { what: forced ? 'fail' : 'done', text, grade, type: a.type }; this.queue.push(ev); this.drain(ctx); return ev;
  }
  // the clock ran out: the event ends on its own, badly (and leaves its damage behind)
  fail(t, ctx) {
    const a = this.active, ship = ctx.ship || ctx.core?.state;
    if (a.type === 'hull_breach') ship?.damage('life', 0.25, { part: 'decompression' });
    if (a.type === 'power_cascade') ship?.damage('eps', 0.3, { part: 'cascade burnout' });
    if (a.type === 'first_contact' && !a.result) a.result = 'ignored';
    return this.finish(t, ctx, a.type === 'first_contact' ? 'Missed' : a.type === 'drill' ? 'Drill failed' : 'Failed');
  }
  // alerts this class raised come down once their event is over (also when it ended from a button, with no alerts at hand); news goes out
  drain(ctx, out) {
    if (ctx?.alerts) for (const [id, eid] of this.toClear.splice(0)) { const al = ctx.alerts.get(id); if (al && al.fromEvent === eid) ctx.alerts.release(id); }
    if (out !== undefined) out.push(...this.queue.splice(0)); return out;
  }
  stats() { const ok = this.record.filter(r => /^Commend|^Handled/.test(r.grade)); const o = this.old; return { handled: o.handled + ok.length, commended: o.commended + ok.filter(r => r.grade === 'Commendation').length, total: o.total + this.record.length }; }

  /** the event under way, for a career's save at any moment (js/main.js careerSnap): steps, words and alert are built again from its kind and place. null when there is none */
  pause() {
    const a = this.active, keep = (o) => Object.fromEntries(['sif', 'scrub', 'reactor'].filter(k => k in o).map(k => [k, o[k]])); if (!a) return null;   // the shields, the helm and the alert switch start afresh on a load, these three do not
    return { type: a.type, x: { ...a.x }, i: a.i, held: a.steps[a.i].held, spent: a.spent, idle: a.idle, hits: a.hits, harm: a.harm, hitT: a.hitT, yours: !!a.yours, helped: !!this.helped, red: !!a.pre.red, pre: keep(a.pre), was: keep(a.was), gave: keep(a.gave) };
  }
  static clean(o) {
    if (!o || typeof o !== 'object' || !Object.hasOwn(EVENT_TYPES, o.type)) return null;
    const n = (v, hi) => Number.isFinite(v) ? Math.max(0, Math.min(hi, v)) : 0, q = o.x && typeof o.x === 'object' ? o.x : {}, x = {}, set = (s) => { const r = {}; for (const k of ['sif', 'reactor']) if (Number.isFinite(s?.[k])) r[k] = n(s[k], 2); if (/^[a-z]{1,12}$/.test(s?.scrub ?? '')) r.scrub = s.scrub; return r; };
    if (o.type === 'fire' || o.type === 'hull_breach') { if (!(o.type === 'fire' ? FIRE_ROOMS : BREACH_ROOMS).includes(q.room)) return null; x.room = q.room; x.deck = n(q.deck, 20) | 0; }
    if (o.type === 'first_contact') { const [v, ...h] = String(q.vessel).split(' '); if (!VESSELS.includes(v) || !HULLS.includes(h.join(' '))) return null; x.vessel = q.vessel; x.wary = q.wary === true; }
    const i = n(o.i, 9) | 0; if (i >= stepsFor(o.type, x).length) return null;
    return { type: o.type, x, i, held: n(o.held, 999), spent: n(o.spent, 1e4), idle: n(o.idle, 1e4), hits: n(o.hits, 999) | 0, harm: n(o.harm, 999) | 0, hitT: n(o.hitT, 15), yours: o.yours === true, helped: o.helped === true, red: o.red === true, pre: set(o.pre), was: set(o.was), gave: set(o.gave) };
  }
  /** and back: it goes on where it was, with its alert up. The first blow is not struck again */
  resume(o, ctx = {}) {
    const c = ShipEvents.clean(o); if (!c || this.active) return false; this.seq = Math.max(0, this.seq - 1); this.start(c.type, { core: ctx.core, alerts: ctx.alerts }, 0, c.x); this.log.pop();
    const a = this.active; for (const s of a.steps.slice(0, c.i)) s.done = true; for (const k of ['i', 'spent', 'idle', 'hits', 'harm', 'hitT', 'yours', 'was', 'gave']) a[k] = c[k];
    a.steps[a.i].held = c.held; a.pre = { ...a.pre, ...c.pre, red: c.red }; this.helped = c.helped ? ctx.core : null; const al = ctx.alerts?.get(EVENT_TYPES[c.type].alert); if (al?.fromEvent === a.id) al.since -= c.spent;   // a fire has spread as far as it had
    return true;
  }
  toJSON() { return { seq: this.seq, gap: Math.round(this.gap), log: this.log.slice(-40), record: this.record.slice(-50), old: { ...this.old } }; }
  load(o) {
    if (!o || typeof o !== 'object') return this;
    if (Number.isFinite(+o.seq)) this.seq = Math.max(0, Math.min(1e6, +o.seq | 0));
    if (Number.isFinite(+o.gap)) this.gap = Math.max(this.pace > 1 ? 540 : 120, Math.min(900 * this.pace, +o.gap));
    if (Array.isArray(o.log)) this.log = o.log.filter(e => e && typeof e.text === 'string').slice(-40).map(e => ({ t: +e.t || 0, text: e.text.slice(0, 160) }));
    if (o.old && typeof o.old === 'object') for (const k of Object.keys(this.old)) this.old[k] = Math.max(0, Math.min(1e6, +o.old[k] | 0));
    if (Array.isArray(o.record)) this.record = o.record.filter(e => e && typeof e.title === 'string').slice(-50).map(e => ({ title: e.title.slice(0, 80), type: EVENT_TYPES[e.type] ? e.type : 'drill', grade: String(e.grade || '').slice(0, 20), mins: Math.max(0, +e.mins | 0), harm: Math.max(0, +e.harm | 0) }));
    return this;
  }
}
