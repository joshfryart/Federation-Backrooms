// Phase machine and failure modes (Systems Nominal). Pure logic: no three.js, no DOM.
// A run starts NOMINAL and slides through ANOMALIES -> DEGRADED -> CRISIS -> COLLAPSE. Time pushes it along, and so does the duty debt
// the player (and everyone else) lets pile up. One hidden failure mode grows underneath; the "director" is this class raising alerts.
//   new Phases({ shipState, alerts, roster, duty, seed, say, pace, roam })   say(text, kind) posts to the ship log / comms; pace = js/pace.js preset
//   roam: true (free roam, js/roam.js) = no clock: only debt and faults push it along, and it comes back down when the crew catch up; never ends
//   .tick(dt)  .onRepair(sysId, { npc })  .hazard(deckNo, zoneInfo)  .status()   emits via .on(fn): phase | mode | pulse | alert | sabotage | end
// Pace is applied here once, in the constructor: phaseAt (real seconds per preset), runLength = 1200*T, pulse interval x T (floor pulseMin),
// debt per phase step, collapse hazard multiplier, a lethal-zone onset delay and a warning window (rate 0, warn: true) before damage.
import { hash, hash01 } from './clock.js';
import { PACES } from './pace.js';

export const PHASES = ['nominal', 'anomalies', 'degraded', 'crisis', 'collapse'];
/** how the ship is, after 'The ship is': the phase names are the game's own and do not read as English */
export const shipIs = (phase) => ({ nominal: 'in good order', anomalies: 'playing up', degraded: 'running badly', crisis: 'in crisis', collapse: 'coming apart' })[phase] || phase || 'in good order';
export const PHASE_AT = [0, 150, 330, 540, 780];     // Standard pace: run seconds when time alone pushes the next phase (20 min = 1200 s); per preset in js/pace.js
export const RUN_LENGTH = 1200;
export const QUIET_FOR = 150;   // and once all is quiet, small troubles leave it alone this long
export const CALM_FOR = 45;   // free roam: seconds with less pressure than the phase before it drops a step
export const PHASE_TEXT = {
  anomalies: 'Minor anomalies are showing up in the logs.', degraded: 'Several systems are running degraded.',
  crisis: 'The ship is in crisis. Systems are failing faster than they are fixed.', collapse: 'The ship is coming apart. Survive.',
};
// failure modes: the systems they eat, the alert they raise in a crisis, how fast they grow, and what the crew sees first
export const FAILURE_MODES = {
  reactor_drift: { label: 'Reactor drift', systems: ['reactor', 'coolant', 'eps'], alert: 'power_failure', rate: 0.07, watch: 'reactor', first: 'Engineering: core temperature is drifting out of tolerance.', lethal: { rate: 5, cause: 'radiation burns in Engineering', zone: 'engineering' } },
  contamination: { label: 'Contamination', systems: ['life', 'hydro', 'sickbay'], alert: 'contamination', rate: 0.06, watch: 'life', first: 'Life support: scrubbers are reporting a contaminant in the air.', lethal: { rate: 1.3, cause: 'toxic atmosphere' } },
  computer_rot: { label: 'Computer rot', systems: ['computer', 'comms', 'lifts', 'sensors'], alert: 'yellow', rate: 0.075, watch: 'computer', first: 'Computer: isolinear stacks are returning corrupted records.', lethal: null },
  hull_fatigue: { label: 'Hull fatigue', systems: ['dampers', 'gravity', 'lighting'], alert: 'hull_breach', rate: 0.06, watch: 'dampers', first: 'Operations: stress readings on the hull are above tolerance.', lethal: { rate: 9, cause: 'decompression', breach: true } },
  sabotage: { label: 'Sabotage', systems: ['security', 'lifts', 'lighting', 'coolant'], alert: 'intruder', rate: 0.08, watch: 'security', first: 'Security: someone has tampered with a junction panel.', lethal: null },
  psychological: { label: 'Cabin fever', systems: ['holo', 'replicators', 'lighting'], alert: 'yellow', rate: 0.065, watch: 'holo', first: 'Medical: crew are reporting sleeplessness and paranoia.', lethal: null },
};
const MODE_KEYS = Object.keys(FAILURE_MODES);

// what a frightened crew does (failure mode 'psychological'): one every minute or so, all of them before any comes round again
export const NERVES = [
  '"Did you hear that?" A crewman stops and checks the corridor.', 'Someone in the galley is crying quietly.', 'Two crew argue over a replicator order and neither will back down.',
  'A petty officer has checked the same door three times.', 'Someone has left every light on in their quarters. They say it helps.', 'A crewman swears the hum of the deck changed. It did not.',
  'Two people have asked to sleep in sickbay tonight.', 'Someone laughs too loudly, then stops.', 'A crewman is counting the bulkheads under their breath.',
  'Nobody wants to ride the lift alone.', 'Someone reports footsteps behind a panel. There is no room for feet there.', 'A cup is thrown in the lounge. Nobody says why.',
  'Someone has written the same log entry four times.', 'A crewman asks what day it is, twice.'];

export class Phases {
  constructor({ shipState, alerts = null, roster, duty = null, seed = 1, say = () => {}, enabled = true, pace = PACES.standard, roam = false }) {
    Object.assign(this, { shipState, alerts, roster, duty, seed, say, enabled, pace, roam });
    this.phaseAt = pace.phaseAt || PHASE_AT; this.runLength = roam ? Infinity : RUN_LENGTH * (pace.T || 1); this.calm = 0; this.spells = 0; this.quietUntil = 0; this.collapseAt = null; this.weak = {}; this.holds = {};
    this.t = 0; this.index = 0; this.mode = null; this.severity = 0; this.pulseT = 0; this.listeners = []; this.ended = false; this.log = [];
    this.saboteur = null; this.breachDeck = null; this.stress = 0; this.fixed = 0;
  }
  on(fn) { this.listeners.push(fn); return this; }
  emit(ev) { this.log.push(ev); if (this.log.length > 60) this.log.shift(); for (const f of this.listeners) f(ev); }
  get phase() { return PHASES[this.index]; }
  get modeDef() { return this.mode ? FAILURE_MODES[this.mode] : null; }
  pressure() {   // 0..4: the later of the clock and the debt
    const byTime = this.roam ? 0 : this.phaseAt.reduce((n, at, i) => this.t >= at ? i : n, 0), debt = this.duty?.debt ?? 0, faults = this.shipState.faulted().length;
    return Math.min(4, Math.max(byTime, this.roam ? Math.floor(Math.max(0, debt - 4) / 11) : Math.floor(debt / (this.pace.debtPerPhase || 5)), Math.floor(faults / 3)));
  }
  chooseMode() {
    // the system with the most neglect decides; otherwise the seed does
    const led = Object.entries(this.duty?.ledger || {}).filter(([k, v]) => k !== 'misc' && v > 0.5).sort((a, b) => b[1] - a[1]);
    for (const [sys] of led) { const m = MODE_KEYS.find(k => FAILURE_MODES[k].systems[0] === sys || FAILURE_MODES[k].systems.includes(sys)); if (m) return m; }
    return MODE_KEYS[hash('mode', this.seed + this.spells) % MODE_KEYS.length];
  }
  tick(dt) {
    if (!this.enabled || this.ended) return; this.t += dt;
    const want = this.pressure();
    if (want > this.index && !(this.roam && this.index === 0 && want === 1 && this.t < this.quietUntil)) { this.advance(want); this.calm = 0; }
    else if (this.roam) { this.calm = want < this.index ? this.calm + dt : 0; if (this.calm > CALM_FOR) { this.calm = 0; this.easeOff(); } }
    if (this.mode) {
      this.pulseT -= dt; const def = this.modeDef;
      if (this.pulseT <= 0) { this.pulseT = Math.max(this.pace.pulseMin ?? 9, (34 - this.index * 7 - this.severity * 8) * (this.pace.T || 1) * (this.roam ? 2.2 : 1)); this.pulse(def); }
    }
    if (this.t >= this.runLength) { this.ended = true; this.emit({ type: 'end', phase: this.phase, mode: this.mode, severity: this.severity }); }
  }
  advance(to) {
    const from = this.index; this.index = to; if (to >= 4 && this.collapseAt == null) this.collapseAt = this.t;
    if (!this.mode && to >= 1) { this.mode = this.chooseMode(); const def = this.modeDef; this.pulseT = 6; this.emit({ type: 'mode', mode: this.mode, label: def.label }); this.say(def.first, 'warn'); if (this.mode === 'sabotage') this.pickSaboteur(); if (this.mode === 'hull_fatigue') { const S = this.shipState?.ship, n = S?.plan?.length || +S?.decks || 5; this.breachDeck = n > 1 ? 2 + (hash('breach', this.seed) % Math.min(4, n - 1)) : 1; } }
    if (to >= 2 && this.alerts && !this.alerts.has('yellow')) this.alerts.raise('yellow', { source: 'auto', reason: 'The ship is degrading.' });
    this.emit({ type: 'phase', from: PHASES[from], to: PHASES[to], text: PHASE_TEXT[PHASES[to]] }); if (PHASE_TEXT[PHASES[to]]) this.say(PHASE_TEXT[PHASES[to]], to >= 3 ? 'warn' : 'comp');
    if (to >= 3 && this.alerts && this.modeDef) { this.patched = false; const al = this.alerts.raise(this.modeDef.alert, { source: 'auto', reason: this.modeDef.label, ...(this.breachDeck ? { scope: 'deck', deck: this.breachDeck - 1 } : {}) }); if (al) al.fromEvent = null; }   // up already for a ship event: from here on it is this one's, and stays when the event is over
    if (to >= 4 && this.alerts) { this.alerts.raise('red', { source: 'auto', reason: 'Collapse' }); }
  }
  // free roam: the crew are on top of it again, one step at a time, back to a quiet ship
  easeOff() {
    const from = this.index, to = this.index = from - 1, A = this.alerts, def = this.modeDef;
    if (from === 4) { this.collapseAt = null; A?.clear('red'); } if (from === 3 && def) A?.clear(def.alert); if (from === 2) A?.clear('yellow');   // each step takes down only what it put up: a red alert the bridge called stays
    this.severity = Math.max(0, this.severity - 0.3);
    if (to === 0) { this.mode = null; this.severity = 0; this.saboteur = null; this.breachDeck = null; this.spells++; this.quietUntil = this.t + QUIET_FOR; }
    this.emit({ type: 'recover', from: PHASES[from], to: this.phase }); this.say(to === 0 ? 'The crew have it under control. All quiet again.' : 'The worst seems to be past.', 'good');
  }
  pickSaboteur() { const pool = this.roster.people.filter(p => !p.isPlayer && !['dead'].includes(p.status) && p.rank <= 3); this.saboteur = pool[hash('sab', this.seed) % Math.max(1, pool.length)] || null; }
  pulse(def) {
    // what was mended a moment ago holds for a while: 40 s for a crew patch, 90 s for your own work
    const up = def.systems.filter(s => (this.holds[s] || 0) <= this.t), n = hash01('pulse', this.seed, Math.floor(this.t)), sys = (up.length ? up : def.systems)[Math.floor(n * (up.length || def.systems.length))];
    this.severity = Math.min(1, this.severity + def.rate * (0.6 + this.index * 0.35));
    const amt = (0.12 + this.index * 0.08 + this.severity * 0.1) * ((this.weak[sys] || 0) > this.t ? 1.5 : 1);   // a crew patch (onRepair npc) is weak for a while
    if (this.index >= 1 && up.length && this.shipState.sys[sys] && this.shipState.status(sys) !== 'offline') { const ev = this.shipState.damage(sys, amt); this.emit({ type: 'pulse', sys, status: ev.status, name: ev.name, part: ev.part }); }
    if (this.mode === 'sabotage' && this.saboteur && this.index >= 2 && this.severity > 0.2 && this.t >= (this.badgeAt ?? 0)) { const again = this.badgeAt != null; this.badgeAt = this.t + 150; this.emit({ type: 'sabotage', who: this.saboteur.short, sys, again }); }
    if (this.mode === 'psychological') { this.stress += 1; this.duty?.roster?.people?.forEach?.(p => { if (!p.isPlayer && this.duty) this.duty._bump(p, -0.02); }); if (this.index >= 2 && this.t >= (this.nervesAt ?? 0)) { this.nervesAt = this.t + 60 + 40 * hash01('nerves', this.seed, this.stress); this.say(NERVES[(hash('nerves', this.seed) + (this.nerves = (this.nerves ?? -1) + 1)) % NERVES.length], 'warn'); } }
  }
  // called when any ship system is repaired. { npc: true } = a crew patch (js/repair.js): only 40% of the relief (the hidden failure
  // mode keeps growing, the player and specialists still matter) and the system stays 'weak' (next pulse x1.5) for pace.weakFor s
  onRepair(sysId, { npc = false } = {}) {
    this.holds[sysId] = this.t + (npc ? 40 : 90);
    if (npc) this.weak[sysId] = this.t + (this.pace.weakFor ?? 120);
    if (!this.mode) return; const def = this.modeDef;
    if (def.systems.includes(sysId)) { this.severity = Math.max(0, this.severity - (sysId === def.watch ? 0.22 : 0.1) * (npc ? 0.4 : 1)); this.fixed++; if (this.severity === 0 && this.index > 1 && this.shipState.faulted().length === 0 && !this.roam) { this.index = Math.max(1, this.index - 1); this.emit({ type: 'recover', to: this.phase }); this.say('The worst seems to be past.', 'good'); } }
  }
  /** the open breach was patched by hand: that deck is safe until the hull gives way again */
  patchBreach() { if (this.mode !== 'hull_fatigue' || this.index < 3) return false; this.patched = true; this.severity = Math.max(0, this.severity - 0.25); this.fixed++; this.alerts?.clear('hull_breach'); return true; }
  // damage per second the player takes right now (collapse only)
  hazard(deckNo, zones = {}) {
    if (this.index < 4 || !this.mode) return null; const l = this.modeDef.lethal; if (!l) return null;
    if (this.mode === 'contamination' && this.shipState.status('life') === 'nominal') return null;
    if (l.breach && (deckNo !== this.breachDeck || this.patched)) return null;
    if (l.zone && zones.zone !== l.zone) return null;
    if (this.mode === 'reactor_drift' && this.shipState.status('reactor') === 'nominal') return null;
    // pace: lethal zones start lethalDelay s into the collapse; then a hazardWarn s warning (rate 0) before any damage
    const since = this.t - (this.collapseAt ?? this.t) - (this.pace.lethalDelay || 0); if (since < 0) return null;
    if (since < (this.pace.hazardWarn || 0)) return { rate: 0, warn: true, in: Math.ceil((this.pace.hazardWarn || 0) - since), cause: l.cause };
    return { rate: l.rate * (0.6 + this.severity * 0.6) * (this.pace.hazardMul ?? 1), cause: l.cause };
  }
  status() { return { phase: this.phase, index: this.index, mode: this.mode, label: this.modeDef?.label || null, severity: +this.severity.toFixed(2), t: Math.round(this.t), left: this.roam ? null : Math.max(0, Math.round(this.runLength - this.t)), pace: this.pace.id }; }
}
