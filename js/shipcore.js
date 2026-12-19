// Ship core state (Systems Nominal): where the ship is going and how fast, how much power the reactor makes and where it
// goes, the alert condition and the shields. Pure data and logic, no three.js and no DOM, so it runs in node
// (tools/test.mjs, section ship-core) as well as in the game (js/main.js keeps one per run as G.shipCore).
//
// It sits on top of ShipState (js/crew.js), which keeps the health of the 21 ship systems: a damaged reactor makes less
// power, damaged EPS loses some on the way, a damaged helm cannot hold warp. In return the core feeds its own results
// back into the gameplay effects (effects(base)): a power group that gets less than it needs browns out, and the deck
// feels it (dim lights, weak life support, slow scans).
//
// The station panels (js/panels.js) call the setters below: helm, ops, reactor and breaker controls.

export const ALERT_LEVELS = ['green', 'yellow', 'red'];
// power groups in priority order (1 = fed first). demand(core) is in megawatts; the reactor's output is shared out in this order.
export const POWER_GROUPS = [
  { id: 'life',     name: 'Life support',        demand: () => 80 },
  { id: 'computer', name: 'Computer core',       demand: () => 60 },
  { id: 'sensors',  name: 'Sensors',             demand: (c) => SENSOR_MW[c.sensors.mode] ?? 90 },
  { id: 'shields',  name: 'Shields',             demand: (c) => c.shields.up ? 260 : 20 },
  { id: 'engines',  name: 'Engines',             demand: (c) => c.flight.warp > 0 || c.helm.warp > 0 ? 320 + 70 * Math.max(c.flight.warp, c.helm.warp) : 40 + 160 * Math.max(c.flight.impulse, c.helm.impulse) },
  { id: 'hotel',    name: 'Lights and services', demand: () => 120 },   // lighting, replicators, galley, holo-playroom
];
export const SENSOR_MODES = ['passive', 'active', 'survey'];
const SENSOR_MW = { passive: 40, active: 90, survey: 130 };
export const VIEWSCREEN_MODES = ['forward', 'aft', 'status', 'off'];
export const REACTOR_MW = 1200;   // a Saint John's reactor at 100 % output
export const MAX_WARP = 7.5;      // the class's rated top speed (warp 6 cruising)
const C_KMS = 299792;
// km/s for a warp factor (an original curve, not a canon formula: warp 1 = light speed, each step a good deal faster)
export const warpSpeed = (wf) => wf > 0 ? C_KMS * Math.pow(wf, 3.2) : 0;
export const IMPULSE_KMS = 0.25 * C_KMS;   // full impulse: a quarter of light speed

// how a mission starts the watch: course and speed set by the bridge before you came on duty
const MISSION_FLIGHT = {
  quiet_watch: { heading: 90, impulse: 0.1, warp: 0 },
  survey: { heading: 214, impulse: 0.25, warp: 0 },
  cargo_run: { heading: 47, impulse: 0, warp: 4 },
  medical_relief: { heading: 302, impulse: 0, warp: 6 },
  shakedown: { heading: 0, impulse: 0.5, warp: 0 },
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const approach = (x, to, step) => x < to ? Math.min(to, x + step) : Math.max(to, x - step);
const wrap360 = (a) => ((a % 360) + 360) % 360;
const turnToward = (from, to, step) => { const d = ((to - from + 540) % 360) - 180; return wrap360(Math.abs(d) <= step ? to : from + Math.sign(d) * step); };

export class ShipCore {
  // shipState: js/crew.js ShipState (system health); mission: js/bridge.js MISSIONS key
  constructor({ shipState, mission = 'quiet_watch' } = {}) {
    this.state = shipState; this.mission = mission; this.listeners = []; this.t = 0;
    const m = MISSION_FLIGHT[mission] || MISSION_FLIGHT.quiet_watch;
    this.helm = { heading: m.heading, pitch: 0, impulse: m.impulse, warp: m.warp };              // what the helm has ordered
    this.flight = { heading: m.heading, pitch: 0, impulse: m.impulse, warp: m.warp, kms: 0 };    // what the ship is doing
    this.reactor = { setting: 1, output: 0, heat: 0.3, coolant: 0.7, scram: false };            // setting 0..1 (engineering), output in MW; heat 0..1.2 (1 = trip), coolant valve 0..1
    this.breakers = Object.fromEntries(POWER_GROUPS.map(g => [g.id, true]));                    // power group breakers (true = closed, fed)
    this.power = {};                                                                             // per group: { demand, got, sat }
    this.alert = { level: 'green', manual: null };                                               // manual: a level set by hand (bridge), else follows the alerts
    this.shields = { up: false, manual: null, strength: 1 };                                     // strength 0..1 (charge of the emitters)
    this.sensors = { mode: mission === 'survey' ? 'survey' : 'active' };                         // science station: passive (quiet, short range) / active / survey (deep scans, most power)
    this.viewscreen = 'forward';                                                                 // command chair: forward / aft / status / off
    this.brown = new Set();                                                                      // groups browned out (got < 60 % of demand)
    this.flight.kms = this.speedOf(this.flight);
    this.distribute();
  }
  on(fn) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter(f => f !== fn); }; }
  emit(ev) { for (const f of this.listeners) f(ev); }
  lvl(id) { return this.state ? this.state.level(id) : 0; }   // 0 nominal, 1 degraded, 2 offline

  // ---- orders (the helm, engineering and bridge controls of later steps call these) ----
  setCourse(heading, pitch = this.helm.pitch) { this.helm.heading = wrap360(+heading || 0); this.helm.pitch = clamp(+pitch || 0, -90, 90); return this.helm; }
  setImpulse(frac) { this.helm.impulse = clamp(+frac || 0, 0, 1); if (this.helm.impulse > 0) this.helm.warp = 0; return this.helm; }
  setWarp(wf) { const w = clamp(+wf || 0, 0, MAX_WARP); this.helm.warp = w < 1 ? 0 : Math.round(w * 10) / 10; if (this.helm.warp > 0) this.helm.impulse = 0; return this.helm; }
  setSensors(mode) { if (!SENSOR_MODES.includes(mode)) return false; this.sensors.mode = mode; this.distribute(); return true; }
  setViewscreen(mode) { if (!VIEWSCREEN_MODES.includes(mode)) return false; const was = this.viewscreen; this.viewscreen = mode; if (was !== mode) this.emit({ type: 'viewscreen', mode }); return true; }
  missionHeading() { return (MISSION_FLIGHT[this.mission] || MISSION_FLIGHT.quiet_watch).heading; }
  allStop() { this.helm.impulse = 0; this.helm.warp = 0; return this.helm; }
  setReactor(setting) { this.reactor.setting = clamp(+setting, 0, 1); if (this.reactor.setting > 0) this.reactor.scram = false; this.distribute(); return this.reactor; }
  setCoolant(open) { this.reactor.coolant = clamp(+open, 0, 1); return this.reactor; }
  scram() { this.reactor.setting = 0; this.reactor.scram = true; this.emit({ type: 'scram', why: 'manual' }); this.distribute(); return this.reactor; }
  setBreaker(group, closed) { if (!(group in this.breakers)) return false; const was = this.breakers[group]; this.breakers[group] = !!closed; if (was !== !!closed) { this.emit({ type: 'breaker', group, closed: !!closed }); this.distribute(); } return true; }
  setAlert(level) { this.alert.manual = level && ALERT_LEVELS.includes(level) ? level : null; this.updateAlert(this.alertFromConditions); }
  setShields(up) { this.shields.manual = up == null ? null : !!up; this.updateShields(); }

  // ---- derived numbers ----
  speedOf(f) { return f.warp > 0 ? warpSpeed(f.warp) : f.impulse * IMPULSE_KMS; }
  // the reactor's output after damage, and what the EPS grid delivers of it
  output() {
    const reactor = [1, 0.55, 0.22][this.lvl('reactor')], eps = [1, 0.85, 0.5][this.lvl('eps')];
    return REACTOR_MW * this.reactor.setting * reactor * eps;
  }
  distribute() {
    let left = this.reactor.output = this.output(); const was = new Set(this.brown);
    this.brown.clear();
    for (const g of POWER_GROUPS) {
      const demand = this.breakers[g.id] ? g.demand(this) : 0, got = Math.min(demand, Math.max(0, left)); left -= got;
      const sat = this.breakers[g.id] ? (demand > 0 ? got / demand : 1) : 0; this.power[g.id] = { demand, got, sat };
      if (sat < 0.6) this.brown.add(g.id);
    }
    this.power.spare = Math.max(0, left);
    for (const id of this.brown) if (!was.has(id)) this.emit({ type: 'brownout', group: id, name: POWER_GROUPS.find(g => g.id === id).name, breaker: !this.breakers[id] });
    for (const id of was) if (!this.brown.has(id)) this.emit({ type: 'powered', group: id, name: POWER_GROUPS.find(g => g.id === id).name });
  }
  sat(id) { return this.power[id]?.sat ?? 1; }
  // the highest warp the engines and the helm can hold right now
  warpCap() {
    if (this.lvl('helm') === 2 || this.lvl('reactor') === 2) return 0;
    const e = this.sat('engines'); if (e < 0.6) return 0;
    return Math.min(MAX_WARP, MAX_WARP * e * (this.lvl('helm') ? 0.75 : 1));
  }
  impulseCap() { return this.lvl('helm') === 2 ? 0.25 : clamp(this.sat('engines'), 0.25, 1); }

  // ---- alert and shields ----
  // conditions: AlertState.condition() of js/alerts.js (severity 0 green .. 5), or null
  updateAlert(cond) {
    const sev = cond?.severity ?? 0, auto = sev >= 4 ? 'red' : sev >= 1 ? 'yellow' : 'green', lv = this.alert.manual || auto;
    if (lv !== this.alert.level) { const was = this.alert.level; this.alert.level = lv; this.emit({ type: 'alert', level: lv, was }); this.updateShields(); }
  }
  updateShields() {
    const want = this.shields.manual ?? this.alert.level === 'red', can = this.lvl('reactor') < 2 && this.breakers.shields;
    const up = want && can;
    if (up !== this.shields.up) { this.shields.up = up; this.emit({ type: 'shields', up, why: want && !can ? 'no power' : null }); this.distribute(); }
  }

  // ---- time ----
  // dt in seconds of game time; conditions: AlertState.condition() or null
  tick(dt, conditions = null) {
    this.t += dt; this.alertFromConditions = conditions;
    this.updateAlert(conditions); this.updateShields(); this.distribute();
    const f = this.flight, h = this.helm;
    // heading and pitch swing toward the order at a turn rate that drops at warp and with a damaged helm
    const turn = (f.warp > 0 ? 2 : 6) * (this.lvl('helm') ? 0.5 : 1) * dt;
    f.heading = turnToward(f.heading, h.heading, turn); f.pitch = approach(f.pitch, h.pitch, turn);
    // warp: engage, change and drop toward what the engines can hold; impulse eases up and down
    const cap = this.warpCap(), want = Math.min(h.warp, cap);
    if (h.warp > 0 && want < 1) { if (f.warp > 0) this.emit({ type: 'warp', state: 'dropped', why: this.lvl('helm') === 2 ? 'helm offline' : 'not enough power to the engines' }); f.warp = 0; }
    else if (want >= 1) { if (f.warp === 0) { f.warp = 1; f.impulse = 0; this.emit({ type: 'warp', state: 'engaged', warp: want }); } f.warp = approach(f.warp, want, 0.8 * dt); }
    else if (f.warp > 0) { f.warp = 0; this.emit({ type: 'warp', state: 'dropped', why: 'ordered' }); }
    if (f.warp === 0) f.impulse = approach(f.impulse, Math.min(h.impulse, this.impulseCap()), 0.08 * dt);
    f.kms = this.speedOf(f);
    this.tickHeat(dt);
    const sh = this.shields; sh.strength = clamp(sh.strength + (sh.up ? (this.sat('shields') - 0.5) * 0.05 : 0.02) * dt, 0, 1);
  }

  // reactor heat: what the ship draws from the core against what the coolant valve carries away. Above 1.0 the core trips back to 40 %.
  heatTarget() { const r = this.reactor, load = Math.max(0, r.output - (this.power.spare || 0)) / REACTOR_MW, cool = 0.3 + 0.9 * r.coolant * [1, 0.8, 0.5][this.lvl('reactor')]; return load * 0.75 / cool; }
  tickHeat(dt) {
    const r = this.reactor, want = this.heatTarget(); r.heat = approach(r.heat, want, 0.04 * dt);
    if (r.heat >= 1 && r.setting > 0.4) { r.setting = 0.4; this.emit({ type: 'scram', why: 'overheat' }); this.distribute(); }
    else if (r.heat >= 0.9 && !this._hot) { this._hot = true; this.emit({ type: 'heat', level: 'high' }); }
    else if (r.heat < 0.8) this._hot = false;
  }

  // ---- what it does to the deck (adds to ShipState.effects()) ----
  effects(base) {
    const e = { ...base }, s = (id) => this.sat(id);
    if (s('life') < 0.6) e.staminaRegen = Math.min(e.staminaRegen ?? 1, 0.55);
    if (s('life') < 0.2) e.suffocate = Math.max(e.suffocate || 0, 0.35);
    if (s('hotel') < 0.6) { e.lightFlicker = Math.max(e.lightFlicker || 0, s('hotel') < 0.2 ? 2 : 1); e.holoMul = Math.max(e.holoMul || 1, 1.3); e.supplies = Math.min(e.supplies || 0, -1); }
    if (s('sensors') < 0.6) e.scanMul = Math.min(e.scanMul ?? 1, 0.5);
    else if (this.sensors.mode === 'passive') e.scanMul = Math.min(e.scanMul ?? 1, 0.75);   // passive sensors: quieter, coarser scans
    if (s('computer') < 0.6) { e.mapItems = false; if (s('computer') < 0.2) e.mapOff = true; }
    e.power = Math.min(e.power ?? 1, this.reactor.output / REACTOR_MW);
    return e;
  }

  // a short read-out for the status screen and the bridge
  summary() {
    const f = this.flight, speed = f.warp > 0 ? `warp ${f.warp.toFixed(1)}` : f.impulse > 0 ? `${Math.round(f.impulse * 100)} % impulse` : 'all stop';
    return { heading: Math.round(f.heading), pitch: Math.round(f.pitch), speed, kms: Math.round(f.kms), alert: this.alert.level, shields: this.shields.up ? `up ${Math.round(this.shields.strength * 100)} %` : 'down',
      reactor: Math.round(this.reactor.output), heat: Math.round(this.reactor.heat * 100), spare: Math.round(this.power.spare || 0), brownouts: [...this.brown] };
  }
  toJSON() { return { mission: this.mission, sensors: { ...this.sensors }, viewscreen: this.viewscreen, helm: { ...this.helm }, flight: { ...this.flight }, reactor: { setting: this.reactor.setting, coolant: this.reactor.coolant, heat: this.reactor.heat }, breakers: { ...this.breakers }, alert: { manual: this.alert.manual }, shields: { manual: this.shields.manual, strength: this.shields.strength } }; }
  // what stays set between shifts (the engineering side; the helm and alert are set fresh by each mission)
  persist() { return { reactor: { setting: this.reactor.setting, coolant: this.reactor.coolant }, breakers: { ...this.breakers } }; }
  loadPersist(o) {
    if (!o) return this;
    if (o.reactor) { if (Number.isFinite(+o.reactor.setting)) this.reactor.setting = clamp(+o.reactor.setting, 0, 1); if (Number.isFinite(+o.reactor.coolant)) this.reactor.coolant = clamp(+o.reactor.coolant, 0, 1); }
    for (const k in o.breakers || {}) if (k in this.breakers) this.breakers[k] = !!o.breakers[k];
    this.breakers.life = true;   // the night watch never leaves life support off
    this.reactor.heat = Math.min(this.reactor.heat, 0.8); this.distribute(); return this;
  }
  load(o) {
    if (!o) return this;
    if (o.sensors && SENSOR_MODES.includes(o.sensors.mode)) this.sensors.mode = o.sensors.mode; if (VIEWSCREEN_MODES.includes(o.viewscreen)) this.viewscreen = o.viewscreen;
    Object.assign(this.helm, o.helm || {}); Object.assign(this.flight, o.flight || {}); if (o.reactor) { this.reactor.setting = clamp(+o.reactor.setting, 0, 1); if (o.reactor.coolant != null) this.reactor.coolant = clamp(+o.reactor.coolant, 0, 1); if (o.reactor.heat != null) this.reactor.heat = clamp(+o.reactor.heat, 0, 1.2); }
    for (const k in o.breakers || {}) if (k in this.breakers) this.breakers[k] = !!o.breakers[k];
    if (o.alert) this.alert.manual = o.alert.manual ?? null; if (o.shields) { this.shields.manual = o.shields.manual ?? null; this.shields.strength = clamp(+o.shields.strength || 0, 0, 1); }
    this.distribute(); return this;
  }
}
