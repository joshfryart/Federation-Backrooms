// Ship core state (Systems Nominal): where the ship is going and how fast, how much power the reactor makes and where it
// goes, the alert condition and the shields. Pure data and logic, no three.js and no DOM, so it runs in node
// (tools/test.mjs, section ship-core) as well as in the game (js/main.js keeps one per run as G.shipCore).
//
// It sits on top of ShipState (js/crew.js), which keeps the health of the 21 ship systems: a damaged reactor makes less
// power, damaged EPS loses some on the way, a damaged helm cannot hold warp. In return the core feeds its own results
// back into the gameplay effects (effects(base)): a power group that gets less than it needs browns out, and the deck
// feels it (dim lights, weak life support, slow scans).
//
// The station panels (js/panels.js) call the setters below: helm, ops, reactor and breaker controls; in engineering
// also the field generators (structural integrity field, inertial dampers, gravity plating), the life support scrubbers
// (the air's CO2 rises when they fall behind) and the order the EPS grid feeds the power groups in.

export const ALERT_LEVELS = ['green', 'yellow', 'red'];
// power groups in priority order (1 = fed first). demand(core) is in megawatts; the reactor's output is shared out in this order.
export const POWER_GROUPS = [
  { id: 'life',     name: 'Life support',        demand: (c) => SCRUB_MW[c.atmo?.scrubbers] ?? 80 },
  { id: 'computer', name: 'Computer core',       demand: () => 60 },
  { id: 'fields',   name: 'Field generators',    demand: (c) => c.fields ? 10 + 30 * c.fields.sif + (c.fields.dampers ? 20 : 0) + 20 * c.fields.gravity : 70 },   // structural integrity, inertial dampers, gravity plating
  { id: 'sensors',  name: 'Sensors',             demand: (c) => SENSOR_MW[c.sensors.mode] ?? 90 },
  { id: 'shields',  name: 'Shields',             demand: (c) => c.shields.up ? 260 : 20 },
  { id: 'engines',  name: 'Engines',             demand: (c) => c.flight.warp > 0 || c.helm.warp > 0 ? 320 + 70 * Math.max(c.flight.warp, c.helm.warp) : 40 + 160 * Math.max(c.flight.impulse, c.helm.impulse) },
  { id: 'hotel',    name: 'Lights and services', demand: () => 120 },   // lighting, replicators, galley, holo-playroom
];
export const SCRUBBER_MODES = ['standby', 'normal', 'boost'];
const SCRUB_MW = { standby: 30, normal: 80, boost: 130 }, SCRUB_RATE = { standby: 0.25, normal: 1, boost: 1.8 };
export const CREW_CO2 = 1200;   // ppm above outside air that the crew's breathing holds the air at with the scrubbers at normal
export const HOLO_PROGRAMS = ['off', 'forest', 'ocean', 'training', 'concert'];
export const AIRLOCK = ['inner', 'sealed', 'outer'];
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
    this.fields = { sif: 0.7, dampers: true, gravity: 1 };                                    // field generators: SIF strength 0..1, dampers on, gravity plating 0.3..1 g
    this.atmo = { scrubbers: 'normal', co2: 400 + CREW_CO2 };                                    // life support: scrubber mode, air CO2 in ppm
    this.priority = POWER_GROUPS.map(g => g.id);
    this.fix = { bayDoors: false, bayField: true, brig: true, sensors: true, holoSafe: true, holo: 'off', airlock: 'sealed' };   // decks 2 to 4: shuttle bay, brig, internal sensors, holo-playroom, airlock                                                 // the order the EPS grid feeds the groups in (engineering can move one to the front)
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
  setSif(v) { this.fields.sif = clamp(Math.round((+v || 0) * 20) / 20, 0, 1); this.distribute(); return this.fields; }
  setDampers(on) { const was = this.fields.dampers; this.fields.dampers = !!on; if (was !== !!on) this.emit({ type: 'dampers', on: !!on }); this.distribute(); return this.fields; }
  setGravity(g) { this.fields.gravity = clamp(Math.round((+g || 0) * 20) / 20, 0.3, 1); this.distribute(); return this.fields; }
  setScrubbers(mode) { if (!SCRUBBER_MODES.includes(mode)) return false; this.atmo.scrubbers = mode; this.distribute(); return true; }
  // put one group at the front of the EPS feed order (the rest keep their order); 'reset' puts the standard order back
  setPriority(id) { if (id === 'reset') { this.priority = POWER_GROUPS.map(g => g.id); this.distribute(); return true; } if (!this.priority.includes(id)) return false; this.priority = [id, ...this.priority.filter(x => x !== id)]; this.distribute(); return true; }
  // ---- decks 2 to 4: shuttle bay, security, holo-playroom, airlock ----
  setFix(k, v) { if (!(k in this.fix) || k === 'airlock' || k === 'holo') return false; const was = this.fix[k]; this.fix[k] = !!v; if (was !== !!v) this.emit({ type: 'fix', key: k, on: !!v, exposed: k === 'bayDoors' && v && !this.fix.bayField || k === 'bayField' && !v && this.fix.bayDoors }); return true; }
  setHolo(p) { if (!HOLO_PROGRAMS.includes(p)) return false; const was = this.fix.holo; this.fix.holo = p; if (was !== p) this.emit({ type: 'holo', program: p }); return true; }
  // the airlock's doors are interlocked: one opens only when the other is shut. sealed -> inner / outer
  setAirlock(st) { if (!AIRLOCK.includes(st)) return { ok: false, why: 'no such door state' }; const a = this.fix.airlock; if (st !== 'sealed' && a !== 'sealed' && a !== st) return { ok: false, why: `interlock: close the ${a} door first` }; if (a !== st) { this.fix.airlock = st; this.emit({ type: 'airlock', state: st }); } return { ok: true }; }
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
    for (const g of this.priority.map(id => POWER_GROUPS.find(x => x.id === id))) {
      const demand = this.breakers[g.id] ? g.demand(this) : 0, got = Math.min(demand, Math.max(0, left)); left -= got;
      const sat = this.breakers[g.id] ? (demand > 0 ? got / demand : 1) : 0; this.power[g.id] = { demand, got, sat };
      if (sat < 0.6) this.brown.add(g.id);
    }
    this.power.spare = Math.max(0, left);
    for (const id of this.brown) if (!was.has(id)) this.emit({ type: 'brownout', group: id, name: POWER_GROUPS.find(g => g.id === id).name, breaker: !this.breakers[id] });
    for (const id of was) if (!this.brown.has(id)) this.emit({ type: 'powered', group: id, name: POWER_GROUPS.find(g => g.id === id).name });
  }
  sat(id) { return this.power[id]?.sat ?? 1; }
  // what the field generators actually hold: the set strength, cut by a power shortfall (and damage to the plating / dampers)
  sif() { const s = this.sat('fields'); return this.fields.sif * (s >= 0.6 ? 1 : s); }
  dampersOn() { return this.fields.dampers && this.sat('fields') >= 0.6 && this.lvl('dampers') < 2; }
  gravityNow() { return this.sat('fields') >= 0.6 ? this.fields.gravity : Math.min(this.fields.gravity, 0.5); }
  // the highest warp the engines and the helm can hold right now
  warpCap() { return this.warpLimit().cap; }
  warpLimit() {
    if (this.lvl('helm') === 2) return { cap: 0, why: 'helm offline' };
    if (this.lvl('reactor') === 2) return { cap: 0, why: 'reactor offline' };
    const e = this.sat('engines'); if (e < 0.6) return { cap: 0, why: 'not enough power to the engines' };
    const sif = this.sif(); if (sif < 0.4) return { cap: 0, why: 'structural integrity field too weak for warp' };
    const cap = Math.min(MAX_WARP, MAX_WARP * e * (this.lvl('helm') ? 0.75 : 1), sif < 0.6 ? 5 : MAX_WARP);
    return { cap, why: sif < 0.6 && cap === 5 ? 'structural integrity field holds warp 5 at most' : null };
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
    const lim = this.warpLimit(), cap = lim.cap, want = Math.min(h.warp, cap), damp = this.dampersOn(), imp0 = f.impulse;
    if (h.warp > 0 && want < 1) { if (f.warp > 0) { this.emit({ type: 'warp', state: 'dropped', why: lim.why || 'not enough power to the engines' }); if (!damp) this.emit({ type: 'jolt', k: 1, why: 'warp' }); } f.warp = 0; }
    else if (want >= 1) { if (f.warp === 0) { f.warp = 1; f.impulse = 0; this.emit({ type: 'warp', state: 'engaged', warp: want }); if (!damp) this.emit({ type: 'jolt', k: 1, why: 'warp' }); } f.warp = approach(f.warp, want, 0.8 * dt); }
    else if (f.warp > 0) { f.warp = 0; this.emit({ type: 'warp', state: 'dropped', why: 'ordered' }); if (!damp) this.emit({ type: 'jolt', k: 1, why: 'warp' }); }
    if (f.warp === 0) f.impulse = approach(f.impulse, Math.min(h.impulse, this.impulseCap()), 0.08 * dt);
    // with the inertial dampers down every change of speed reaches the deck: a jolt for each 10 % of impulse
    this._dv = damp ? 0 : (this._dv || 0) + Math.abs(f.impulse - imp0); if (this._dv >= 0.1) { this._dv = 0; this.emit({ type: 'jolt', k: 0.5, why: 'impulse' }); }
    this.tickAir(dt);
    f.kms = this.speedOf(f);
    this.tickHeat(dt);
    const sh = this.shields; sh.strength = clamp(sh.strength + (sh.up ? (this.sat('shields') - 0.5) * 0.05 : 0.02) * dt, 0, 1);
    this.space?.tick(dt, this);   // where the ship is in the sector, the plotted course, scans (js/space.js), when the game gave her one
    this.traffic?.tick(dt, this); // other ships in the sector (js/traffic.js)
  }

  // reactor heat: what the ship draws from the core against what the coolant valve carries away. Above 1.0 the core trips back to 40 %.
  heatTarget() { const r = this.reactor, load = Math.max(0, r.output - (this.power.spare || 0)) / REACTOR_MW, cool = 0.3 + 0.9 * r.coolant * [1, 0.8, 0.5][this.lvl('reactor')]; return load * 0.75 / cool; }
  tickHeat(dt) {
    const r = this.reactor, want = this.heatTarget(); r.heat = approach(r.heat, want, 0.04 * dt);
    if (r.heat >= 1 && r.setting > 0.4) { r.setting = 0.4; this.emit({ type: 'scram', why: 'overheat' }); this.distribute(); }
    else if (r.heat >= 0.9 && !this._hot) { this._hot = true; this.emit({ type: 'heat', level: 'high' }); }
    else if (r.heat < 0.8) this._hot = false;
  }

  // life support: the crew breathe out CO2, the scrubbers take it out. Slow scrubbers, a power shortfall or a damaged
  // life support system let it build up; boost clears it faster (and draws more power).
  co2Target() { const a = this.atmo, rate = SCRUB_RATE[a.scrubbers] * this.sat('life') * [1, 0.6, 0.2][this.lvl('life')]; return 400 + CREW_CO2 / Math.max(0.04, rate); }
  tickAir(dt) {
    const a = this.atmo, want = this.co2Target(), was = a.co2; a.co2 = approach(a.co2, want, (want > a.co2 ? 25 : 60) * dt);
    for (const [lim, lv] of [[5000, 'stale'], [15000, 'danger']]) if (was < lim && a.co2 >= lim) this.emit({ type: 'air', level: lv, co2: Math.round(a.co2) });
    if (was >= 5000 && a.co2 < 5000) this.emit({ type: 'air', level: 'clear', co2: Math.round(a.co2) });
  }
  o2() { return Math.max(14, 21 - (this.atmo.co2 - 400) / 2500); }   // per cent: the scrubbers' CO2 comes out of the oxygen

  // ---- what it does to the deck (adds to ShipState.effects()) ----
  effects(base) {
    const e = { ...base }, s = (id) => this.sat(id);
    if (s('life') < 0.6) e.staminaRegen = Math.min(e.staminaRegen ?? 1, 0.55);
    if (s('life') < 0.2) e.suffocate = Math.max(e.suffocate || 0, 0.35);
    if (s('hotel') < 0.6) { e.lightFlicker = Math.max(e.lightFlicker || 0, s('hotel') < 0.2 ? 2 : 1); e.holoMul = Math.max(e.holoMul || 1, 1.3); e.supplies = Math.min(e.supplies || 0, -1); }
    if (s('sensors') < 0.6) e.scanMul = Math.min(e.scanMul ?? 1, 0.5);
    else if (this.sensors.mode === 'passive') e.scanMul = Math.min(e.scanMul ?? 1, 0.75);   // passive sensors: quieter, coarser scans
    if (s('computer') < 0.6) { e.mapItems = false; if (s('computer') < 0.2) e.mapOff = true; }
    const co2 = this.atmo.co2;   // stale air: tired; bad air: you slowly suffocate
    if (co2 >= 5000) e.staminaRegen = Math.min(e.staminaRegen ?? 1, co2 >= 15000 ? 0.3 : 0.55);
    if (co2 >= 15000) e.suffocate = Math.max(e.suffocate || 0, 0.35);
    e.gravity = Math.min(e.gravity ?? 1, this.gravityNow());
    if (!this.fix.holoSafe) e.holoMul = Math.max(e.holoMul ?? 1, 1.65);   // safeties off: Mr. Grinsworth is quicker
    if (!this.fix.sensors) e.lifeScan = false;                            // internal sensors off: the lifeform scanner is blind
    if (!this.dampersOn()) { e.lurchMul = Math.max(e.lurchMul ?? 1, 2.4); e.knockMul = Math.max(e.knockMul ?? 1, 2.1); e.lurchHurts = true; }
    e.power = Math.min(e.power ?? 1, this.reactor.output / REACTOR_MW);
    return e;
  }

  // a short read-out for the status screen and the bridge
  summary() {
    const f = this.flight, speed = f.warp > 0 ? `warp ${f.warp.toFixed(1)}` : f.impulse > 0 ? `${Math.round(f.impulse * 100)} % impulse` : 'all stop';
    return { heading: Math.round(f.heading), pitch: Math.round(f.pitch), speed, kms: Math.round(f.kms), alert: this.alert.level, shields: this.shields.up ? `up ${Math.round(this.shields.strength * 100)} %` : 'down',
      reactor: Math.round(this.reactor.output), heat: Math.round(this.reactor.heat * 100), sif: Math.round(this.sif() * 100), co2: Math.round(this.atmo.co2), spare: Math.round(this.power.spare || 0), brownouts: [...this.brown] };
  }
  toJSON() { return { mission: this.mission, sensors: { ...this.sensors }, viewscreen: this.viewscreen, helm: { ...this.helm }, flight: { ...this.flight }, reactor: { setting: this.reactor.setting, coolant: this.reactor.coolant, heat: this.reactor.heat }, breakers: { ...this.breakers }, fields: { ...this.fields }, atmo: { ...this.atmo }, priority: [...this.priority], fix: { ...this.fix }, alert: { manual: this.alert.manual }, shields: { manual: this.shields.manual, strength: this.shields.strength } }; }
  // what stays set between shifts (the engineering side; the helm and alert are set fresh by each mission)
  persist() { return { reactor: { setting: this.reactor.setting, coolant: this.reactor.coolant }, breakers: { ...this.breakers }, fields: { ...this.fields }, scrubbers: this.atmo.scrubbers, priority: [...this.priority] }; }
  loadEng(o) {   // the engineering settings shared by load() and loadPersist()
    if (o.fields) { const f = o.fields; if (Number.isFinite(+f.sif)) this.fields.sif = clamp(+f.sif, 0, 1); if (f.dampers != null) this.fields.dampers = !!f.dampers; if (Number.isFinite(+f.gravity)) this.fields.gravity = clamp(+f.gravity, 0.3, 1); }
    const sc = o.scrubbers ?? o.atmo?.scrubbers; if (SCRUBBER_MODES.includes(sc)) this.atmo.scrubbers = sc;
    if (Array.isArray(o.priority)) { const ids = POWER_GROUPS.map(g => g.id), p = o.priority.filter((id, i, a) => ids.includes(id) && a.indexOf(id) === i); this.priority = [...p, ...ids.filter(id => !p.includes(id))]; }
  }
  loadPersist(o) {
    if (!o) return this;
    if (o.reactor) { if (Number.isFinite(+o.reactor.setting)) this.reactor.setting = clamp(+o.reactor.setting, 0, 1); if (Number.isFinite(+o.reactor.coolant)) this.reactor.coolant = clamp(+o.reactor.coolant, 0, 1); }
    for (const k in o.breakers || {}) if (k in this.breakers) this.breakers[k] = !!o.breakers[k];
    this.loadEng(o);
    this.breakers.life = true;   // the night watch never leaves life support off
    if (this.atmo.scrubbers === 'standby') this.atmo.scrubbers = 'normal';   // nor the scrubbers on standby
    this.fields.sif = Math.max(this.fields.sif, 0.4); this.fields.dampers = true; this.fields.gravity = Math.max(this.fields.gravity, 0.6);
    this.reactor.heat = Math.min(this.reactor.heat, 0.8); this.distribute(); return this;
  }
  load(o) {
    if (!o) return this;
    if (o.sensors && SENSOR_MODES.includes(o.sensors.mode)) this.sensors.mode = o.sensors.mode; if (VIEWSCREEN_MODES.includes(o.viewscreen)) this.viewscreen = o.viewscreen;
    Object.assign(this.helm, o.helm || {}); Object.assign(this.flight, o.flight || {}); if (o.reactor) { this.reactor.setting = clamp(+o.reactor.setting, 0, 1); if (o.reactor.coolant != null) this.reactor.coolant = clamp(+o.reactor.coolant, 0, 1); if (o.reactor.heat != null) this.reactor.heat = clamp(+o.reactor.heat, 0, 1.2); }
    for (const k in o.breakers || {}) if (k in this.breakers) this.breakers[k] = !!o.breakers[k];
    if (o.fix) { for (const k of ['bayDoors', 'bayField', 'brig', 'sensors', 'holoSafe']) if (o.fix[k] != null) this.fix[k] = !!o.fix[k]; if (HOLO_PROGRAMS.includes(o.fix.holo)) this.fix.holo = o.fix.holo; if (AIRLOCK.includes(o.fix.airlock)) this.fix.airlock = o.fix.airlock; }
    this.loadEng(o); if (Number.isFinite(+o.atmo?.co2)) this.atmo.co2 = clamp(+o.atmo.co2, 400, 40000);
    if (o.alert) this.alert.manual = o.alert.manual ?? null; if (o.shields) { this.shields.manual = o.shields.manual ?? null; this.shields.strength = clamp(+o.shields.strength || 0, 0, 1); }
    this.distribute(); return this;
  }
}
