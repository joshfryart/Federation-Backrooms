// Station control panels (Systems Nominal). Walk up to a station, press E: you sit (or stand) at it and its panel
// opens. Every control on the panel can be clicked, and each one does something to the ship (js/shipcore.js):
//   button   a push button (all stop, scram)                 toggle   a breaker or switch (on / off)
//   lever    a slide lever with a range (impulse, warp)      valve    a turn valve 0..100 % (drag or scroll it)
//   select   a row of lit keys, one is on (alert level)      readout  a live number or bar, no input
//   chart    a drawing, no input (the star chart)
//
// Two halves:
//   * the logic (PANELS, stationFor, controlValue, setControl, panelModel) is plain data, no DOM, so tools/test.mjs
//     (node section 'panels') checks every control on every panel moves the ship the way it says;
//   * PanelUI draws a panel as an LCARS-style sheet over the game, live while you sit there (the world keeps
//     running: crew walk, the ship flies), and hands clicks / drags / wheel turns to setControl.
// The ship's engineering settings (reactor, coolant valve, breakers) are kept between shifts by js/save.js (main.js
// calls core.persist() after a change and core.loadPersist() when a shift starts).
import { POWER_GROUPS, ALERT_LEVELS, MAX_WARP, REACTOR_MW, SENSOR_MODES, VIEWSCREEN_MODES, SCRUBBER_MODES, HOLO_PROGRAMS, AIRLOCK } from './shipcore.js';
import { fmtKm, KIND_NAME, SCAN_MODES } from './space.js';
import { COMM_KM } from './traffic.js';
import { chartSVG, jumpSecs } from './galaxy.js';

const pct = (x) => `${Math.round(x * 100)} %`;
const breakerRow = (g) => ({ id: 'brk_' + g.id, type: 'toggle', label: g.name, on: 'On', off: 'Off',
  get: (c) => c.breakers[g.id], set: (c, v) => c.setBreaker(g.id, v),
  note: (c) => { const p = c.power[g.id]; return p ? `${Math.round(p.got)}/${Math.round(p.demand)} MW` : ''; },
  warn: (c) => c.breakers[g.id] && c.sat(g.id) < 0.6 });
const R = {   // readouts used on several panels
  heading: { id: 'ro_heading', type: 'readout', label: 'Heading', get: (c) => `${String(Math.round(c.flight.heading)).padStart(3, '0')}°` },
  speed: { id: 'ro_speed', type: 'readout', label: 'Speed', get: (c) => c.summary().speed },
  alert: { id: 'ro_alert', type: 'readout', label: 'Condition', get: (c) => c.alert.level.toUpperCase(), warn: (c) => c.alert.level !== 'green' },
  output: { id: 'ro_output', type: 'readout', label: 'Reactor output', get: (c) => `${Math.round(c.reactor.output)} MW`, bar: (c) => c.reactor.output / REACTOR_MW },
  spare: { id: 'ro_spare', type: 'readout', label: 'Spare power', get: (c) => `${Math.round(c.power.spare || 0)} MW`, warn: (c) => (c.power.spare || 0) < 40 },
  heat: { id: 'ro_heat', type: 'readout', label: 'Core heat', get: (c) => pct(c.reactor.heat), bar: (c) => c.reactor.heat, warn: (c) => c.reactor.heat >= 0.9 },
  shields: { id: 'ro_shields', type: 'readout', label: 'Shields', get: (c) => c.shields.up ? `up ${pct(c.shields.strength)}` : 'down' },
};
const cap = (w) => w[0].toUpperCase() + w.slice(1);
// ---- the sector outside (js/space.js, on core.space in the game): contacts, course, scans, the transporter's finds
const SP = (c) => c.space || null;
// the eight nearest, and always the course, the mission's target, and any ship that called or can be hailed: a distress call you hear is one you can answer
const contacts = (c) => { const S = SP(c); return S ? S.nearest(8, [S.target, S.focus, c.research?.current?.()?.poi, ...S.sector.pois.filter(p => p.kind === 'ship' && (p.ship?.called || S.dist(p) < COMM_KM)).map(p => p.id)].filter(Boolean)).map(p => [p.id, `${S.label(p)} · ${fmtKm(S.dist(p))}`]) : []; };
const secs = (t) => t == null ? '' : t < 90 ? `${Math.round(t)} s` : t < 5400 ? `${Math.round(t / 60)} min` : `${(t / 3600).toFixed(1)} h`;
const SPACE = {
  dest: { id: 'dest', type: 'select', label: 'Plot course to', opts: contacts, get: (c) => SP(c)?.target ?? null, set: (c, v) => SP(c)?.courseTo(v, c) || { ok: false, why: 'no sector data' } },
  ro_dest: { id: 'ro_dest', type: 'readout', label: 'Course', get: (c) => { const S = SP(c), t = S?.poi(S.target); if (!t) return S?.arrived ? 'arrived' : 'none plotted'; const e = S.eta(c); return `${S.label(t)}, ${fmtKm(S.dist(t))}${e != null ? `, ${secs(e)}` : ''}`; } },
  engage: { id: 'engage', type: 'button', label: 'Engage', run: (c, ctx) => { const r = SP(c)?.engage(c); if (r && !r.ok) ctx?.say?.(`Helm: ${r.why}.`, 'warn'); else if (r) ctx?.say?.(r.warp ? `Helm: course laid in. Warp ${r.warp}, engage.` : 'Helm: course laid in. Full impulse.', 'comp'); } },
  clear: { id: 'clear_course', type: 'button', label: 'Clear course', run: (c, ctx) => { const S = SP(c), had = !!(S?.target || S?.auto); S?.cancel(); ctx?.say?.(had ? 'Helm: course cleared.' : 'Helm: no course to clear.', 'comp'); } },
  contact: { id: 'contact', type: 'select', label: 'Contact', opts: contacts, get: (c) => SP(c)?.focus ?? null, set: (c, v) => SP(c)?.setFocus(v) },
  ro_contact: { id: 'ro_contact', type: 'readout', label: 'Contact data', get: (c) => { const S = SP(c), p = S?.poi(S.focus); if (!p) return 'no sensor data'; return `${S.known(p) ? cap(KIND_NAME[p.kind]) : 'Unidentified'}, ${fmtKm(S.dist(p))}${S.scans[p.id] != null ? `, ${['identified', 'scanned', 'surveyed'][S.scans[p.id]]}` : ''}`; } },
  scan: { id: 'scan_contact', type: 'button', label: 'Scan contact', run: (c, ctx) => { const S = SP(c); if (!S) return ctx?.say?.('Science: no sensor data.', 'warn'); const r = S.startScan(S.focus, c); ctx?.say?.(r.ok ? `Science: ${r.mode} scan of ${S.label(S.focus)}, ${r.secs} seconds.` : `Science: ${r.why}`, r.ok ? 'comp' : 'warn'); } },
  ro_scan: { id: 'ro_scan', type: 'readout', label: 'Scan', get: (c) => { const s = SP(c)?.scanning; return s ? `${s.mode} ${Math.round(100 * s.t / SCAN_MODES[s.mode].secs)} %` : 'idle'; }, bar: (c) => { const s = SP(c)?.scanning; return s ? s.t / SCAN_MODES[s.mode].secs : 0; } },
  ro_finds: { id: 'ro_finds', type: 'readout', label: 'Found there', get: (c) => { const S = SP(c), f = S ? S.findsAt(S.focus) : []; return f.length ? f.map(x => `${x.name}${x.taken ? ' (aboard)' : x.beam ? '' : ' (data)'}`).join(', ') : 'nothing yet'; } },
  beam: { id: 'beam_find', type: 'button', label: 'Beam a find aboard', confirm: true, run: (c, ctx) => { const S = SP(c); if (!S) return ctx?.say?.('Transporter: no target.', 'warn'); const r = S.beam(S.focus, c); ctx?.say?.(r.ok ? `Transporter: ${r.item.name} aboard, on the pad.` : `Transporter: ${r.why}`, r.ok ? 'good' : 'warn'); } },
  ro_pad: { id: 'ro_pad', type: 'readout', label: 'On the pad', get: (c) => { const h = SP(c)?.hold || []; return h.length ? h.map(x => x.name).join(', ') : 'empty'; } },
  take: { id: 'take_pad', type: 'button', label: 'Take one off the pad', run: (c, ctx) => { const S = SP(c), it = S?.hold[0]; if (!it) return ctx?.say?.('The pad is empty.', 'warn'); if (ctx?.takeFind && !ctx.takeFind(it)) return; S.takeFromPad(); if (!ctx?.takeFind) ctx?.say?.(`You take: ${it.name}.`, 'good'); } },
};
// ---- the star chart (js/galaxy.js, on core.space.galaxy): systems, lanes, warp jumps to the next system
const GX = (c) => c.space?.galaxy || null;
const CHART = {
  chart: { id: 'star_chart', type: 'chart', label: 'Star chart', svg: (c) => { const g = GX(c); return g ? chartSVG(g, { jump: c.space.jump }) : ''; }, get: (c) => GX(c)?.cur ?? null },
  ro_sys: { id: 'ro_system', type: 'readout', label: 'System', get: (c) => { const g = GX(c); if (!g) return 'no chart'; const s = g.current(); return `${s.name}: ${g.describe(s)}`; } },
  dest: { id: 'jump_dest', type: 'select', label: 'Warp to system', opts: (c) => { const g = GX(c); return g ? g.neighbours().map(s => [s.id, `${g.label(s)} · ${g.ly(s).toFixed(1)} ly`]) : []; },
    get: (c) => GX(c)?.pick ?? null, set: (c, v) => { const g = GX(c); if (!g) return { ok: false, why: 'no chart' }; g.pick = v; } },
  ro_dest: { id: 'ro_jump_dest', type: 'readout', label: 'Destination', get: (c) => { const g = GX(c), s = g?.sys(g.pick); return s ? `${g.label(s)}: ${g.describe(s)}, ${g.ly(s).toFixed(1)} ly, ${jumpSecs(g.ly(s))} s at warp` : 'pick a system one lane away'; } },
  jump: { id: 'jump_go', type: 'button', label: 'Engage warp jump', run: (c, ctx) => { const S = SP(c), g = GX(c); if (!S || !g) return ctx?.say?.('Helm: no star chart.', 'warn'); const r = S.jumpTo(g.pick, c); ctx?.say?.(r.ok ? `Helm: course laid in for ${r.name}, ${r.ly.toFixed(1)} light years. Engage.` : `Helm: ${r.why}`, r.ok ? 'comp' : 'warn'); } },
  ro_jump: { id: 'ro_jump', type: 'readout', label: 'Warp jump', get: (c) => { const S = SP(c), J = S?.jump; return J ? `to ${S.galaxy.label(J.to)}, ${Math.round(S.jumpLeft())} s left` : 'none'; }, bar: (c) => { const J = SP(c)?.jump; return J ? J.t / J.secs : 0; } },
};
// ---- away teams and the tractor beam (js/away.js, on core.away in the game)
const AW = (c) => c.away || null;
const goAway = (by) => (c, ctx) => { const W = AW(c), S = SP(c); if (!W || !S) return ctx?.say?.('No away team aboard.', 'warn'); const r = W.canGo(S.focus, S, c, by); if (!r.ok) return ctx?.say?.(`${by === 'shuttle' ? 'Flight control' : 'Transporter'}: ${r.why}`, 'warn'); ctx?.goAway?.(by); };
const AWAY = {
  ro_away: { id: 'ro_away', type: 'readout', label: 'Away team', get: (c) => { const W = AW(c); if (!W) return 'none'; if (W.trip) return `out: ${W.trip.name}, ${W.trip.finds.filter(f => f.got).length} of ${W.trip.finds.length} finds`; const s = W.stats(); return `aboard${s.trips ? ` · ${s.trips} trips, ${s.finds} finds` : ''}`; } },
  beam: { id: 'away_beam', type: 'button', label: 'Energize: away team to the contact', confirm: true, run: goAway('transporter') },
  shuttle: { id: 'away_shuttle', type: 'button', label: 'Launch shuttle to the contact', confirm: true, run: goAway('shuttle') },
  ro_tow: { id: 'ro_tow', type: 'readout', label: 'Tractor beam', get: (c) => { const W = AW(c), S = SP(c); if (!W || !S) return 'offline'; if (W.tow) return `locked: ${W.tow.item}, ${Math.round(100 * W.tow.t / 25)} %`; const it = W.towAt(S.focus, S); return it ? `ready: ${it} at ${S.label(S.focus)}` : 'idle'; }, bar: (c) => AW(c)?.tow ? AW(c).tow.t / 25 : 0 },
  lock: { id: 'tow_lock', type: 'button', label: 'Lock tractor beam', run: (c, ctx) => { const W = AW(c), S = SP(c); if (!W || !S) return; const r = W.lock(S.focus, S, c); ctx?.say?.(r.ok ? `Tractor beam locked on the ${r.item.toLowerCase()}. Hold her steady, ${r.secs} seconds.` : `Tractor beam: ${r.why}`, r.ok ? 'comp' : 'warn'); } },
  release: { id: 'tow_release', type: 'button', label: 'Release tractor beam', run: (c, ctx) => { const w = AW(c)?.release(); ctx?.say?.(w ? `Tractor beam released: ${w.item.toLowerCase()} let go.` : 'Tractor beam: nothing in the beam.', 'comp'); } },
};
// ---- research missions (js/research.js, on core.research in the game): the mission board at the command chair
const RS = (c) => c.research || null;
const now = (ctx) => ctx?.now?.() ?? 0;
const MSN = {
  ro_msn: { id: 'ro_msn', type: 'readout', label: 'Mission', get: (c) => { const m = RS(c)?.current(); return m ? `${m.title} (step ${m.n} of ${m.of})` : 'none under way'; } },
  ro_step: { id: 'ro_msn_step', type: 'readout', label: 'Next step', get: (c) => RS(c)?.current()?.step || 'pick an offer and accept it', bar: (c) => RS(c)?.current()?.progress || 0 },
  offer: { id: 'msn_offer', type: 'select', label: 'Offers', opts: (c) => RS(c) && c.space ? RS(c).offers(c.space).map(o => [o.id, o.title]) : [],
    get: (c) => RS(c)?.pick ?? null, set: (c, v) => { const R = RS(c); if (!R) return { ok: false, why: 'no mission board' }; R.pick = v; } },
  ro_brief: { id: 'ro_msn_brief', type: 'readout', label: 'Orders from the Fleet', /* the mission under way, or else the offer picked */ get: (c) => { const R = RS(c), o = R?.active || (R && c.space ? R.offers(c.space).find(x => x.id === R.pick) : null); return o ? o.brief : 'no offers'; } },
  accept: { id: 'msn_accept', type: 'button', label: 'Accept mission', run: (c, ctx) => { const R = RS(c); if (!R || !c.space) return ctx?.say?.('No mission board.', 'warn'); const r = R.accept(R.pick, c.space, now(ctx)), hold = r.ok && c.helm.warp > 0 && !c.space.auto && !c.space.jump; if (hold) c.allStop();   // cruising at warp she would leave the system, and lose the mission, before a course is plotted
    ctx?.say?.(r.ok ? `Mission accepted: ${r.mission.title}. First: ${r.mission.steps[0].text}.${hold ? ' Helm is holding here until you plot a course.' : ''}` : r.why, r.ok ? 'good' : 'warn'); if (r.ok) ctx?.missionChanged?.(); } },
  course: { id: 'msn_course', type: 'button', label: 'Plot course to mission target', run: (c, ctx) => { const m = RS(c)?.current(); if (!m?.poi) return ctx?.say?.(m ? 'This step needs no course.' : 'No mission under way.', 'warn'); const r = SP(c)?.courseTo(m.poi, c); ctx?.say?.(r?.ok ? `Helm: course plotted to ${SP(c).label(m.poi)}. Engage at the helm.` : 'Helm: cannot plot that.', r?.ok ? 'comp' : 'warn'); } },
  orders: { id: 'msn_orders', type: 'button', label: 'Give the crew their orders', run: (c, ctx) => { const R = RS(c); if (!R) return; const r = R.order(now(ctx)); if (!r.ok) return ctx?.say?.(r.why, 'warn'); if (ctx?.orderCrew) ctx.orderCrew(r); else ctx?.say?.(`Ordered: ${r.text}.`, 'comp'); ctx?.missionChanged?.(); } },
  energize: { id: 'msn_energize', type: 'button', label: 'Energize (rescue)', run: (c, ctx) => { const R = RS(c); if (!R) return; const r = R.transport(c, now(ctx)); ctx?.say?.(r.ok ? `Transporter: ${r.survivors} survivors aboard.` : `Transporter: ${r.why}`, r.ok ? 'good' : 'warn'); if (r.ok) { ctx?.survivors?.(r.survivors); ctx?.missionChanged?.(); } } },
  abandon: { id: 'msn_abandon', type: 'button', label: 'Abandon mission', danger: true, confirm: true, run: (c, ctx) => { const r = RS(c)?.abandon(now(ctx)); ctx?.say?.(r?.ok ? 'Mission abandoned. Logged.' : (r?.why || 'No mission board.'), 'warn'); if (r?.ok) ctx?.missionChanged?.(); } },
  ro_log: { id: 'ro_msn_log', type: 'readout', label: 'Mission log', get: (c) => RS(c)?.log.slice(-1)[0]?.text || 'empty' },
  ro_record: { id: 'ro_msn_record', type: 'readout', label: 'Service record', get: (c) => { const s = RS(c)?.stats(); return s ? `${s.done} completed, ${s.commended} commended` : 'none'; } },
};
// ---- ship events (js/events.js, on core.events in the game): storms, breaches, outbreaks, cascades, hails, drills
const EV = (c) => c.events || null;
const evCtx = (c, ctx) => ({ core: c, ship: c.state, alerts: ctx?.alerts?.() || null, plan: ctx?.plan?.() || null });
const EVT = {
  ro_evt: { id: 'ro_evt', type: 'readout', label: 'Ship event', get: (c) => { const e = EV(c)?.current(); return e ? `${e.title} (step ${e.n} of ${e.of})` : 'none under way'; }, warn: (c) => !!EV(c)?.active },
  ro_step: { id: 'ro_evt_step', type: 'readout', label: 'What to do', get: (c) => EV(c)?.current()?.step || 'nothing', bar: (c) => EV(c)?.current()?.progress || 0 },
  orders: { id: 'evt_orders', type: 'button', label: 'Give the crew their orders', run: (c, ctx) => { const E = EV(c); if (!E) return; const r = E.order(now(ctx)); if (!r.ok) return ctx?.say?.(r.why, 'warn'); if (ctx?.orderCrew) ctx.orderCrew(r); else ctx?.say?.(`Ordered: ${r.text}.`, 'comp'); ctx?.eventsChanged?.(); } },
  drill: { id: 'evt_drill', type: 'button', label: 'Call a general quarters drill', run: (c, ctx) => { const E = EV(c); if (!E) return ctx?.say?.('No drills here.', 'warn'); const r = E.start('drill', evCtx(c, ctx), now(ctx)); ctx?.say?.(r.ok ? r.text : r.why, r.ok ? 'comp' : 'warn'); if (r.ok) ctx?.eventsChanged?.(); } },
  ro_record: { id: 'ro_evt_record', type: 'readout', label: 'Events handled', get: (c) => { const s = EV(c)?.stats(); return s ? `${s.handled} of ${s.total}, ${s.commended} commended` : 'none'; } },
};
const hailAnswer = (choice) => (c, ctx) => { const E = EV(c); if (!E) return; const r = E.answer(choice, evCtx(c, ctx), now(ctx)); ctx?.say?.(r.ok ? `Comms: ${r.text}` : r.why, r.ok ? (r.result === 'friendly' ? 'good' : 'comp') : 'warn'); if (r.ok) ctx?.eventsChanged?.(r); };
const HAIL = {
  ro_hail: { id: 'ro_hail', type: 'readout', label: 'Incoming hail', get: (c) => { const e = EV(c)?.current(); return e?.hail ? `The ${e.hail} is hailing us` : 'no hails'; }, warn: (c) => !!EV(c)?.current()?.hail },
  greet: { id: 'hail_greet', type: 'button', label: 'Answer: greet them', run: hailAnswer('greet') },
  warn: { id: 'hail_warn', type: 'button', label: 'Answer: warn them off', run: hailAnswer('warn') },
  ignore: { id: 'hail_ignore', type: 'button', label: 'Do not answer', run: hailAnswer('ignore') },
};
// ---- other ships (js/traffic.js, on core.traffic in the game): hails and talk (comms), phasers (ops), docking (helm)
const TR = (c) => c.traffic || null;
const SHIPS = {
  hail: { id: 'hail', type: 'button', label: 'Open hailing frequencies', run: (c, ctx) => { const T = TR(c); if (!T) return ctx?.say?.('Comms: hailing frequencies open. No reply: nothing in range.', 'comp'); const r = T.hail(c); if (!r.ok) ctx?.say?.(`Comms: ${r.why}`, 'warn'); else ctx?.say?.(r.text, 'comp'); } },
  ro_talk: { id: 'trf_talk', type: 'readout', label: 'Channel', get: (c) => { const T = TR(c), S = SP(c); if (!T || !S) return 'closed'; if (T.talk) return T.talk.text; const p = T.ship(S, T.incoming); return p ? `The ${S.label(p)} is calling` : 'closed'; }, warn: (c) => { const T = TR(c); return !!(T && !T.talk && T.incoming); } },
  reply: { id: 'trf_reply', type: 'select', label: 'Reply', opts: (c) => TR(c)?.talk?.opts || [], get: (c) => TR(c)?.reply ?? null, set: (c, v) => TR(c)?.answer(c, v) || { ok: false, why: 'no channel open' } },
  trade: { id: 'trf_trade', type: 'button', label: 'Trade a find from the pad', run: (c, ctx) => { const T = TR(c); if (!T) return ctx?.say?.('Comms: nobody to trade with.', 'warn'); const r = T.trade(c); if (!r.ok) ctx?.say?.(`Comms: ${r.why}`, 'warn'); } },
  help: { id: 'trf_help', type: 'button', label: 'Beam engineers to a ship in distress', confirm: true, run: (c, ctx) => { const T = TR(c); if (!T) return ctx?.say?.('Transporter: no ship needs help.', 'warn'); const r = T.help(c); if (!r.ok) ctx?.say?.(`Transporter: ${r.why}`, 'warn'); } },
};
const TAC = {
  ro_target: { id: 'tac_target', type: 'readout', label: 'Target', get: (c) => { const T = TR(c), S = SP(c); return T && S ? T.status(c) : 'no sensor data'; }, warn: (c) => { const T = TR(c), S = SP(c); return !!(T && S && T.hostile(S)); } },
  ro_charge: { id: 'tac_charge', type: 'readout', label: 'Phasers', get: (c) => { const T = TR(c); if (!T) return 'offline'; return T.charge >= 1 ? 'charged' : `charging ${pct(T.charge)}`; }, bar: (c) => TR(c)?.charge ?? 0 },
  fire: { id: 'tac_fire', type: 'button', label: 'Fire phasers at the contact', danger: true, run: (c, ctx) => { const T = TR(c); if (!T) return ctx?.say?.('Tactical: phasers offline.', 'warn'); const r = T.fire(c); if (!r.ok) ctx?.say?.(`Tactical: ${r.why}`, 'warn'); } },
  evade: { id: 'tac_evade', type: 'button', label: 'Evasive pattern', run: (c, ctx) => { const T = TR(c); if (!T) return; const r = T.evasive(c); ctx?.say?.(r.ok ? `Helm: evasive pattern, ${r.secs} seconds.` : `Helm: ${r.why}`, r.ok ? 'comp' : 'warn'); } },
};
const DOCK = {
  ro_dock: { id: 'dock_status', type: 'readout', label: 'Docking clamps', get: (c) => { const T = TR(c), S = SP(c); if (!T || !S) return 'clear'; const d = T.dock, p = d && T.ship(S, d.id); if (!p) return 'clear'; return d.done ? `docked: ${p.name}` : `docking with ${p.name}, ${Math.round(100 * d.t / 10)} %`; }, bar: (c) => { const d = TR(c)?.dock; return d ? (d.done ? 1 : d.t / 10) : 0; } },
  go: { id: 'dock_go', type: 'button', label: 'Dock with the contact', run: (c, ctx) => { const T = TR(c); if (!T) return ctx?.say?.('Helm: nothing to dock with.', 'warn'); const r = T.startDock(c); ctx?.say?.(r.ok ? `Helm: docking with the ${r.name}. Clamps in ${r.secs} seconds.` : `Helm: ${r.why}`, r.ok ? 'comp' : 'warn'); } },
  undock: { id: 'dock_undock', type: 'button', label: 'Undock', run: (c, ctx) => { const T = TR(c); const r = T?.undock(c); if (r && !r.ok) ctx?.say?.(`Helm: ${r.why}`, 'warn'); } },
};
// condition: in the game it goes through the ship's alert system (ctx.condition: crew go to stations, klaxon, lockdown);
// with no game around (tests) it sets the core's manual level
const CONDITION = { id: 'alert', type: 'select', label: 'Set condition', opts: ALERT_LEVELS.map(l => [l, cap(l)]),
  get: (c) => c.alert.level, set: (c, v, ctx) => ctx?.condition ? ctx.condition(v) : c.setAlert(v) };
const SHIELDS = { id: 'shields', type: 'select', label: 'Shields', opts: [['auto', 'Auto'], ['up', 'Raise'], ['down', 'Lower']],
  get: (c) => c.shields.manual == null ? 'auto' : c.shields.manual ? 'up' : 'down', set: (c, v) => c.setShields(v === 'auto' ? null : v === 'up'),
  note: (c) => c.shields.up ? `up ${pct(c.shields.strength)}` : 'down' };

export const PANELS = {
  helm: { title: 'Helm', sub: 'Flight control', seat: true, groups: [
    { title: 'Course', controls: [
      R.heading,
      { id: 'course', type: 'lever', label: 'Ordered heading', min: 0, max: 359, step: 1, unit: '°', get: (c) => c.helm.heading, set: (c, v) => c.setCourse(v) },
      { id: 'turn_port', type: 'button', label: 'Port 10°', run: (c) => c.setCourse(c.helm.heading - 10) },
      { id: 'turn_stbd', type: 'button', label: 'Starboard 10°', run: (c) => c.setCourse(c.helm.heading + 10) },
    ] },
    { title: 'Speed', controls: [
      R.speed,
      { id: 'impulse', type: 'lever', label: 'Impulse', min: 0, max: 1, step: 0.05, fmt: pct, get: (c) => c.helm.impulse, set: (c, v) => c.setImpulse(v), note: (c) => c.impulseCap() < 1 ? `max ${pct(c.impulseCap())}` : '' },
      { id: 'warp', type: 'lever', label: 'Warp factor', min: 0, max: MAX_WARP, step: 0.5, fmt: (v) => v < 1 ? 'off' : `warp ${(+v).toFixed(1)}`, get: (c) => c.helm.warp, set: (c, v) => c.setWarp(v), note: (c) => c.warpCap() < 1 ? 'no warp' : c.warpCap() < MAX_WARP ? `max warp ${c.warpCap().toFixed(1)}` : '', warn: (c) => c.helm.warp > 0 && c.warpCap() < 1 },
      { id: 'allstop', type: 'button', label: 'All stop', danger: true, run: (c) => c.allStop() },
    ] },
    { title: 'Plotted course', controls: [SPACE.ro_dest, CHART.ro_jump, SPACE.engage, SPACE.clear, { id: 'pilot_view', type: 'button', label: 'Outside view [V]', run: (c, ctx) => ctx?.pilotView?.() }] },
    { title: 'Docking', controls: [SPACE.contact, DOCK.ro_dock, DOCK.go, DOCK.undock] },
  ] },
  ops: { title: 'Operations', sub: 'Power and condition', seat: true, groups: [
    { title: 'Condition', controls: [R.alert, CONDITION, SHIELDS] },
    { title: 'Power', controls: [R.output, R.spare, ...POWER_GROUPS.map(breakerRow)] },
    { title: 'Tactical', controls: [SPACE.contact, TAC.ro_target, TAC.ro_charge, TAC.fire, TAC.evade] },
  ] },
  nav: { title: 'Navigation', sub: 'Course plotting', seat: true, groups: [
    { title: 'Course', controls: [
      R.heading,
      { id: 'ro_pitch', type: 'readout', label: 'Pitch', get: (c) => `${Math.round(c.flight.pitch)}°` },
      { id: 'course', type: 'lever', label: 'Plot heading', min: 0, max: 359, step: 1, unit: '°', get: (c) => c.helm.heading, set: (c, v) => c.setCourse(v) },
      { id: 'pitch', type: 'lever', label: 'Plot pitch', min: -30, max: 30, step: 1, unit: '°', get: (c) => c.helm.pitch, set: (c, v) => c.setCourse(c.helm.heading, v) },
    ] },
    { title: 'Plots', controls: [
      { id: 'mission_course', type: 'button', label: 'Resume mission course', run: (c, ctx) => { c.setCourse(c.missionHeading(), 0); ctx?.say?.(`Helm: coming about to ${String(Math.round(c.missionHeading()) % 360).padStart(3, '0')}.`, 'comp'); } },
      { id: 'reverse', type: 'button', label: 'Reverse course', run: (c) => c.setCourse(c.helm.heading + 180, -c.helm.pitch) },
      { id: 'level', type: 'button', label: 'Level off', run: (c) => c.setCourse(c.helm.heading, 0) },
      R.speed,
    ] },
    { title: 'Sector', controls: [SPACE.dest, SPACE.ro_dest, SPACE.engage, SPACE.clear] },
    { title: 'Star chart', controls: [CHART.chart, CHART.ro_sys, CHART.dest, CHART.ro_dest, CHART.jump, CHART.ro_jump] },
    { title: 'Tractor beam', controls: [SPACE.contact, AWAY.ro_tow, AWAY.lock, AWAY.release] },
  ] },
  command: { title: 'Command chair', sub: 'Captain\'s arm panel', seat: true, groups: [
    { title: 'Ship', controls: [R.alert, CONDITION, SHIELDS, R.heading, R.speed,
      { id: 'allstop', type: 'button', label: 'All stop', danger: true, run: (c) => c.allStop() }] },
    { title: 'Viewscreen', controls: [
      { id: 'viewscreen', type: 'select', label: 'Show', opts: VIEWSCREEN_MODES.map(m => [m, cap(m)]), get: (c) => c.viewscreen, set: (c, v) => c.setViewscreen(v) },
      { id: 'ship_call', type: 'button', label: 'All hands: to stations', run: (c, ctx) => ctx?.announce?.('All hands, report to your stations.') },
      { id: 'ship_ease', type: 'button', label: 'All hands: stand easy', run: (c, ctx) => ctx?.announce?.('All hands, stand easy. Resume normal duties.') },
    ] },
    { title: 'Missions', controls: [MSN.ro_msn, MSN.ro_step, MSN.offer, MSN.ro_brief, MSN.accept, MSN.course, MSN.orders, MSN.energize, MSN.abandon, MSN.ro_log, MSN.ro_record] },
    { title: 'Ship events', controls: [EVT.ro_evt, EVT.ro_step, EVT.orders, EVT.drill, EVT.ro_record] },
  ] },
  comms: { title: 'Communications', sub: 'Internal comm and hails', seat: true, groups: [
    { title: 'Internal', controls: [
      { id: 'radio', type: 'button', label: 'Open comm channels', run: (c, ctx) => ctx?.openRadio?.() },
      { id: 'pa_stations', type: 'button', label: 'All hands: to stations', run: (c, ctx) => ctx?.announce?.('All hands, report to your stations.') },
      { id: 'pa_ease', type: 'button', label: 'All hands: stand easy', run: (c, ctx) => ctx?.announce?.('All hands, stand easy. Resume normal duties.') },
      { id: 'pa_status', type: 'button', label: 'Broadcast ship status', run: (c, ctx) => { const m = c.summary(); ctx?.announce?.(`Ship status: condition ${m.alert}, ${m.speed}, heading ${String(m.heading).padStart(3, '0')}.`); } },
      { id: 'ro_last', type: 'readout', label: 'Last message', get: (c, ctx) => ctx?.lastMessage?.() || 'none' },
    ] },
    { title: 'Hails', controls: [HAIL.ro_hail, HAIL.greet, HAIL.warn, HAIL.ignore] },
    { title: 'Ships', controls: [SHIPS.ro_talk, SHIPS.reply, SHIPS.trade, SHIPS.help] },
    { title: 'External', controls: [
      SHIPS.hail,
      { id: 'ro_sat', type: 'readout', label: 'Comm array power', get: (c) => pct(c.sat('computer')), warn: (c) => c.sat('computer') < 0.6 },
    ] },
  ] },
  science: { title: 'Science station', sub: 'Sensors', seat: true, groups: [
    { title: 'Sensors', controls: [
      { id: 'sensors', type: 'select', label: 'Sensor mode', opts: SENSOR_MODES.map(m => [m, cap(m)]), get: (c) => c.sensors.mode, set: (c, v) => c.setSensors(v),
        note: (c) => `${Math.round(c.power.sensors?.demand || 0)} MW` },
      { id: 'ro_sens', type: 'readout', label: 'Sensor power', get: (c) => pct(c.sat('sensors')), bar: (c) => c.sat('sensors'), warn: (c) => c.sat('sensors') < 0.6 },
    ] },
    { title: 'Scans', controls: [
      { id: 'scan_internal', type: 'button', label: 'Internal scan', run: (c, ctx) => ctx?.internalScan?.(c.sat('sensors') < 0.6 || c.sensors.mode === 'passive' ? 'coarse' : 'fine') },
      { id: 'scan_long', type: 'button', label: 'Long-range scan', run: (c, ctx) => { const S = SP(c), n = S ? S.sector.pois.filter(p => S.dist(p) < 20 * 1.496e8).length : 0; if (c.sat('sensors') < 0.6) return ctx?.say?.('Science: not enough power to the sensors for a long-range scan.', 'comp'); const ch = S?.galaxy ? S.galaxy.longRange() : 0; ctx?.say?.((n ? `Science: long-range scan complete. ${n} contacts within 20 AU${S.sector ? `, ${S.sector.name}` : ''}.` : 'Science: long-range scan complete. No contacts in range.') + (ch ? ` ${ch} new star system${ch > 1 ? 's' : ''} charted.` : ''), 'comp'); } },
    ] },
    { title: 'Contacts', controls: [SPACE.contact, SPACE.ro_contact, SPACE.scan, SPACE.ro_scan, SPACE.ro_finds] },
  ] },
  reactor: { title: 'Reactor control', sub: 'Main reactor', seat: false, groups: [
    { title: 'Core', controls: [
      R.output, R.heat,
      { id: 'reactor', type: 'lever', label: 'Reactor setting', min: 0, max: 1, step: 0.05, fmt: pct, get: (c) => c.reactor.setting, set: (c, v) => c.setReactor(v) },
      { id: 'scram', type: 'button', label: 'Scram', danger: true, confirm: true, run: (c) => c.scram() },
    ] },
    { title: 'Cooling', controls: [
      { id: 'coolant', type: 'valve', label: 'Coolant valve', min: 0, max: 1, step: 0.05, fmt: pct, get: (c) => c.reactor.coolant, set: (c, v) => c.setCoolant(v) },
      { id: 'ro_target', type: 'readout', label: 'Heat heading to', get: (c) => pct(Math.min(1.5, c.heatTarget())), warn: (c) => c.heatTarget() >= 1 },
    ] },
  ] },
  power: { title: 'Power distribution', sub: 'EPS breakers', seat: false, groups: [
    { title: 'Supply', controls: [R.output, R.spare, R.heat] },
    { title: 'Breakers', controls: POWER_GROUPS.map(breakerRow) },
    { title: 'Feed order', controls: [
      { id: 'priority', type: 'select', label: 'Feed first', opts: POWER_GROUPS.map(g => [g.id, g.name]), get: (c) => c.priority[0], set: (c, v) => c.setPriority(v) },
      { id: 'priority_reset', type: 'button', label: 'Standard order', run: (c) => c.setPriority('reset') },
      { id: 'ro_order', type: 'readout', label: 'Order', get: (c) => c.priority.map((id, i) => `${i + 1} ${POWER_GROUPS.find(g => g.id === id).name}`).join(', ') },
    ] },
  ] },
  fields: { title: 'Field generators', sub: 'Structural integrity, dampers, gravity', seat: false, groups: [
    { title: 'Structural integrity', controls: [
      { id: 'sif', type: 'lever', label: 'SIF strength', min: 0, max: 1, step: 0.05, fmt: pct, get: (c) => c.fields.sif, set: (c, v) => c.setSif(v),
        note: (c) => c.sif() < 0.4 ? 'too weak for warp' : c.sif() < 0.6 ? 'warp 5 at most' : '', warn: (c) => c.sif() < 0.4 },
      { id: 'ro_sif', type: 'readout', label: 'Field holding', get: (c) => pct(c.sif()), bar: (c) => c.sif(), warn: (c) => c.sif() < 0.4 },
    ] },
    { title: 'Inertia and gravity', controls: [
      { id: 'dampers', type: 'toggle', label: 'Inertial dampers', on: 'On', off: 'Off', get: (c) => c.fields.dampers, set: (c, v) => c.setDampers(v), warn: (c) => !c.dampersOn() },
      { id: 'gravity', type: 'lever', label: 'Deck gravity', min: 0.3, max: 1, step: 0.05, fmt: (v) => `${(+v).toFixed(2)} g`, get: (c) => c.fields.gravity, set: (c, v) => c.setGravity(v), note: (c) => c.gravityNow() < c.fields.gravity ? `holding ${c.gravityNow().toFixed(2)} g` : '' },
      { id: 'ro_fieldpw', type: 'readout', label: 'Generator power', get: (c) => { const p = c.power.fields; return p ? `${Math.round(p.got)}/${Math.round(p.demand)} MW` : ''; }, warn: (c) => c.sat('fields') < 0.6 },
    ] },
  ] },
  life: { title: 'Life support', sub: 'CO2 scrubbers and air', seat: false, groups: [
    { title: 'Air', controls: [
      { id: 'ro_co2', type: 'readout', label: 'CO2', get: (c) => `${Math.round(c.atmo.co2)} ppm`, bar: (c) => Math.min(1, c.atmo.co2 / 15000), warn: (c) => c.atmo.co2 >= 5000 },
      { id: 'ro_o2', type: 'readout', label: 'Oxygen', get: (c) => `${c.o2().toFixed(1)} %`, warn: (c) => c.o2() < 19 },
      { id: 'ro_co2to', type: 'readout', label: 'CO2 heading to', get: (c) => `${Math.round(Math.min(40000, c.co2Target()))} ppm`, warn: (c) => c.co2Target() >= 5000 },
    ] },
    { title: 'Scrubbers', controls: [
      { id: 'scrubbers', type: 'select', label: 'Scrubber mode', opts: SCRUBBER_MODES.map(m => [m, cap(m)]), get: (c) => c.atmo.scrubbers, set: (c, v) => c.setScrubbers(v), note: (c) => `${Math.round(c.power.life?.demand || 0)} MW` },
      breakerRow(POWER_GROUPS.find(g => g.id === 'life')),
    ] },
  ] },
  damage: { title: 'Engineering', sub: 'Damage control', seat: false, groups: [
    { title: 'Ship systems', controls: [
      { id: 'ro_faults', type: 'readout', label: 'Faults', get: (c, ctx) => { const f = ctx?.faults?.() || []; return f.length ? f.map(x => `${x.name} ${x.status}`).join(', ') : 'none: all systems nominal'; }, warn: (c, ctx) => (ctx?.faults?.() || []).length > 0 },
      { id: 'ro_jobs', type: 'readout', label: 'Repair teams', get: (c, ctx) => ctx?.repairs?.() || 'none out' },
      { id: 'dc_send', type: 'button', label: 'Send a repair team', run: (c, ctx) => ctx?.sendTeam?.() },
      { id: 'dc_report', type: 'button', label: 'Damage report to the bridge', run: (c, ctx) => { const f = ctx?.faults?.() || []; ctx?.announce?.(f.length ? `Engineering to bridge: ${f.map(x => `${x.name} ${x.status}`).join(', ')}.` : 'Engineering to bridge: all systems nominal.'); } },
    ] },
    { title: 'Plant', controls: [R.output, R.heat, R.spare,
      { id: 'ro_sif2', type: 'readout', label: 'Structural integrity', get: (c) => pct(c.sif()), warn: (c) => c.sif() < 0.4 },
      { id: 'ro_air', type: 'readout', label: 'Air CO2', get: (c) => `${Math.round(c.atmo.co2)} ppm`, warn: (c) => c.atmo.co2 >= 5000 },
    ] },
  ] },
  coolant: { title: 'Coolant loop', sub: 'Heat exchanger and pumps', seat: false, groups: [
    { title: 'Loop', controls: [
      R.heat,
      { id: 'coolant', type: 'valve', label: 'Coolant valve', min: 0, max: 1, step: 0.05, fmt: pct, get: (c) => c.reactor.coolant, set: (c, v) => c.setCoolant(v) },
      { id: 'ro_target', type: 'readout', label: 'Heat heading to', get: (c) => pct(Math.min(1.5, c.heatTarget())), warn: (c) => c.heatTarget() >= 1 },
    ] },
  ] },
  // ---- decks 2 to 4 ----
  transporter: { title: 'Transporter', sub: 'Site-to-site transport', seat: false, groups: [
    { title: 'Energize', controls: [
      { id: 'ro_tr', type: 'readout', label: 'Transporter', get: (c) => ['ready', 'degraded: pattern lock unsure', 'offline'][c.lvl('transport')], warn: (c) => c.lvl('transport') > 0 },
      ...[1, 2, 3, 4, 5].map(n => ({ id: 'beam' + n, type: 'button', label: `Beam to deck ${n}`, confirm: true, hide: (c, ctx) => n > (ctx?.decks?.() ?? 5), run: (c, ctx) => c.lvl('transport') === 2 ? ctx?.say?.('Transporter: offline. No pattern lock.', 'warn') : ctx?.beamTo?.(n - 1) })),
    ] },
    { title: 'Away finds', controls: [SPACE.contact, SPACE.ro_contact, SPACE.ro_finds, SPACE.beam, SPACE.ro_pad, SPACE.take] },
    { title: 'Away team', controls: [AWAY.ro_away, AWAY.beam] },
  ] },
  security: { title: 'Security', sub: 'Brig and internal sensors', seat: true, groups: [
    { title: 'Brig', controls: [
      { id: 'brig', type: 'toggle', label: 'Cell force fields', on: 'Up', off: 'Down', get: (c) => c.fix.brig, set: (c, v) => c.setFix('brig', v), warn: (c) => !c.fix.brig },
    ] },
    { title: 'Internal sensors', controls: [
      { id: 'isensors', type: 'toggle', label: 'Internal sensors', on: 'On', off: 'Off', get: (c) => c.fix.sensors, set: (c, v) => c.setFix('sensors', v), warn: (c) => !c.fix.sensors },
      { id: 'sec_scan', type: 'button', label: 'Locate all crew', run: (c, ctx) => c.fix.sensors ? ctx?.internalScan?.('fine') : ctx?.say?.('Security: internal sensors are off.', 'warn') },
      { id: 'sec_call', type: 'button', label: 'Security team: report', run: (c, ctx) => ctx?.announce?.('Security team, report to the security office.') },
    ] },
  ] },
  shuttlebay: { title: 'Shuttle bay control', sub: 'Bay doors and force field', seat: false, groups: [
    { title: 'Bay', controls: [
      { id: 'bayfield', type: 'toggle', label: 'Atmospheric force field', on: 'Up', off: 'Down', get: (c) => c.fix.bayField, set: (c, v) => c.setFix('bayField', v), warn: (c) => !c.fix.bayField && c.fix.bayDoors },
      { id: 'baydoors', type: 'toggle', label: 'Bay doors', on: 'Open', off: 'Shut', get: (c) => c.fix.bayDoors, set: (c, v) => c.setFix('bayDoors', v), note: (c) => c.fix.bayDoors && !c.fix.bayField ? 'bay open to space' : '' },
      { id: 'ro_bay', type: 'readout', label: 'Bay', get: (c) => !c.fix.bayDoors ? 'sealed' : c.fix.bayField ? 'doors open, field holding air' : 'OPEN TO SPACE', warn: (c) => c.fix.bayDoors && !c.fix.bayField },
      { id: 'launch', type: 'button', label: 'Clear shuttle for launch', run: (c, ctx) => ctx?.say?.(c.fix.bayDoors ? 'Flight control: pick a contact below and launch the away team.' : 'Flight control: open the bay doors first.', 'comp') },
    ] },
    { title: 'Shuttle trip', controls: [SPACE.contact, SPACE.ro_contact, AWAY.ro_away, AWAY.shuttle] },
    { title: 'Tractor beam', controls: [AWAY.ro_tow, AWAY.lock, AWAY.release] },
  ] },
  holo: { title: 'Holo-playroom', sub: 'Program and safeties', seat: false, groups: [
    { title: 'Program', controls: [
      { id: 'program', type: 'select', label: 'Program', opts: HOLO_PROGRAMS.map(p => [p, cap(p)]), get: (c) => c.fix.holo, set: (c, v) => c.setHolo(v) },
      { id: 'safeties', type: 'toggle', label: 'Safety interlocks', on: 'On', off: 'Off', get: (c) => c.fix.holoSafe, set: (c, v) => c.setFix('holoSafe', v), warn: (c) => !c.fix.holoSafe },
    ] },
  ] },
  replicator: { title: 'Replicator', sub: 'Matter synthesis', seat: false, groups: [
    { title: 'Make', controls: [
      ...[['rep_coffee', 'Coffee, black, hot', 'cup'], ['rep_drink', 'Synthehol', 'glass'], ['rep_meal', 'A hot meal', 'tray'], ['rep_padd', 'A PADD', 'padd'], ['rep_lamp', 'A hand lamp', 'flashlight'], ['rep_spanner', 'A spanner', 'spanner']]
        .map(([id, label, what]) => ({ id, type: 'button', label, run: (c, ctx) => c.sat('hotel') < 0.6 ? ctx?.say?.('Replicator: not enough power.', 'warn') : c.lvl('replicators') === 2 ? ctx?.say?.('Replicator: offline.', 'warn') : ctx?.replicate?.(what, label) })),
      { id: 'ro_rep', type: 'readout', label: 'Power', get: (c) => pct(c.sat('hotel')), warn: (c) => c.sat('hotel') < 0.6 },
    ] },
  ] },
  airlock: { title: 'Airlock', sub: 'Interlocked doors', seat: false, groups: [
    { title: 'Doors', controls: [
      { id: 'airlock', type: 'select', label: 'Open', opts: AIRLOCK.map(a => [a, a === 'sealed' ? 'Both shut' : `${cap(a)} door`]), get: (c) => c.fix.airlock, set: (c, v) => c.setAirlock(v) },
      { id: 'ro_airlock', type: 'readout', label: 'Chamber', get: (c) => c.fix.airlock === 'outer' ? 'VACUUM' : c.fix.airlock === 'inner' ? 'pressurised, open to the ship' : 'sealed, pressurised', warn: (c) => c.fix.airlock === 'outer' },
    ] },
  ] },
  computer: { title: 'Computer core', sub: 'Isolinear stacks', seat: false, groups: [
    { title: 'Core', controls: [
      { id: 'ro_cpu', type: 'readout', label: 'Core power', get: (c) => pct(c.sat('computer')), bar: (c) => c.sat('computer'), warn: (c) => c.sat('computer') < 0.6 },
      { id: 'diag', type: 'button', label: 'Run a level 3 diagnostic', run: (c, ctx) => { const f = ctx?.faults?.() || []; ctx?.say?.(f.length ? `Computer: diagnostic found ${f.length} fault${f.length > 1 ? 's' : ''}: ${f.map(x => x.name).join(', ')}.` : 'Computer: diagnostic complete. All systems nominal.', f.length ? 'warn' : 'comp'); } },
      { id: 'terminal', type: 'button', label: 'Open a terminal', run: (c, ctx) => ctx?.terminal?.() },
    ] },
  ] },
  sickbay: { title: 'Sickbay', sub: 'Biobed and nurse station', seat: false, groups: [
    { title: 'Patient: you', controls: [
      { id: 'med_scan', type: 'button', label: 'Scan me', run: (c, ctx) => ctx?.medScan?.() },
      { id: 'med_treat', type: 'button', label: 'Treat me', run: (c, ctx) => c.lvl('sickbay') === 2 ? ctx?.say?.('Sickbay: biobeds offline.', 'warn') : ctx?.heal?.(c.lvl('sickbay') ? 20 : 40, 'The biobed knits you up.') },
      { id: 'med_call', type: 'button', label: 'Call a medic', run: (c, ctx) => ctx?.announce?.('Medical team to sickbay.') },
    ] },
  ] },
};
export const ALL_CONTROLS = () => Object.entries(PANELS).flatMap(([pid, p]) => p.groups.flatMap(g => g.controls.map(c => ({ pid, ...c }))));

// which panel a station opens: by prop kind, and for a plain console by the room it stands in
const BY_KIND = { helm: 'helm', navstation: 'nav', opsstation: 'ops', commsstation: 'comms', captain_chair: 'command', reactorstation: 'reactor', warpcore: 'reactor', plottable: 'power', heatexch: 'coolant', pumpskid: 'coolant', fieldgen: 'fields', fieldgen_damp: 'fields', scrubber: 'life',
  pad: 'transporter', beampedestal: 'transporter', secdesk: 'security', cellfield: 'security', baycontrol: 'shuttlebay', holocube: 'holo', replicator: 'replicator', fabricator: 'replicator',
  airlock_doors: 'airlock', servers: 'computer', relayrack: 'comms', sensorstation: 'science', charttable: 'nav', nursestation: 'sickbay', biobed: 'sickbay' };
const CONSOLE_IN = { bridge: 'science', engineering: 'damage', plant: 'coolant' };
export function stationFor(kind, room) { return BY_KIND[kind] || (kind === 'console' ? CONSOLE_IN[room] || null : kind === 'chair' && room === 'bridge' ? 'command' : null); }

const DARK_WITHOUT_COMPUTER = new Set(['helm', 'nav', 'ops', 'command', 'comms', 'science', 'transporter', 'security', 'holo', 'replicator', 'sickbay']);   // bridge consoles run on the computer core; hand valves and breakers do not
export const optsOf = (c, core, ctx) => typeof c.opts === 'function' ? c.opts(core, ctx) : c.opts;   // a select's keys: fixed, or (contacts) worked out from the ship
const find = (pid, id) => PANELS[pid]?.groups.flatMap(g => g.controls).find(c => c.id === id) || null;
export function controlValue(core, pid, id, ctx) { const c = find(pid, id); return c?.get ? c.get(core, ctx) : null; }
// set a control: lever / valve -> number (snapped, clamped), toggle -> bool (or 'flip'), select -> option key, button -> press. Returns { ok, value, why }
export function setControl(core, pid, id, v, ctx = null) {
  const c = find(pid, id); if (!c || !core) return { ok: false, why: 'no such control' };
  if (core.state?.status?.('computer') === 'offline' && DARK_WITHOUT_COMPUTER.has(pid)) return { ok: false, why: 'The console is dark. Computer Core offline.' };
  switch (c.type) {
    case 'button': c.run(core, ctx); return { ok: true };
    case 'toggle': { const to = v === 'flip' ? !c.get(core) : !!v; c.set(core, to, ctx); return { ok: true, value: c.get(core) }; }
    case 'select': { if (!optsOf(c, core, ctx).some(o => o[0] === v)) return { ok: false, why: 'no such setting' }; const r = c.set(core, v, ctx); if (r && r.ok === false) return { ok: false, why: r.why, value: c.get(core) }; return { ok: true, value: c.get(core) }; }
    case 'lever': case 'valve': {
      let x = +v; if (!Number.isFinite(x)) return { ok: false, why: 'not a number' };
      x = Math.max(c.min, Math.min(c.max, Math.round((x - c.min) / c.step) * c.step + c.min)); c.set(core, x, ctx); return { ok: true, value: c.get(core) };
    }
    default: return { ok: false, why: 'read-only' };
  }
}
// the panel as plain rows (what PanelUI draws; tests read it too)
export function panelModel(core, pid, ctx = null) {
  const p = PANELS[pid]; if (!p) return null;
  return { id: pid, title: p.title, sub: p.sub, seat: p.seat, groups: p.groups.map(g => ({ title: g.title, controls: g.controls.map(c => {
    const v = c.get ? c.get(core, ctx) : null, opts = c.type === 'select' ? optsOf(c, core, ctx) : undefined;
    return { id: c.id, type: c.type, label: c.label, value: v, text: c.type === 'chart' ? c.label : c.type === 'toggle' ? (v ? c.on : c.off) : c.type === 'select' ? opts.find(o => o[0] === v)?.[1] ?? 'none' : c.fmt ? c.fmt(v) : c.type === 'readout' ? v : `${Math.round(v)}${c.unit || ''}`,
      svg: c.type === 'chart' ? c.svg(core, ctx) : undefined, min: c.min, max: c.max, step: c.step, opts, danger: !!c.danger, confirm: !!c.confirm, hide: !!c.hide?.(core, ctx), note: c.note?.(core, ctx) || '', warn: !!c.warn?.(core, ctx), bar: c.bar?.(core, ctx) };
  }) })) };
}

// ---------------------------------------------------------------- the panel on screen
const CSS = `
#sn-panel{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);min-width:min(720px,94vw);max-width:96vw;max-height:88vh;overflow:auto;z-index:60;display:none;
  font:14px/1.3 'Antonio','Arial Narrow',sans-serif;color:#f3d9a9;background:rgba(6,8,14,.93);border:2px solid #f7a541;border-radius:22px 6px 22px 6px;padding:14px 18px 16px;box-shadow:0 0 40px #0009}
#sn-panel.show{display:block}
#sn-panel h2{margin:0 0 2px;font-size:22px;letter-spacing:.06em;color:#f7a541;text-transform:uppercase}
#sn-panel .sub{color:#9aa7c7;font-size:12px;margin-bottom:10px;text-transform:uppercase;letter-spacing:.1em}
#sn-panel .grp{display:inline-block;vertical-align:top;margin:0 14px 10px 0;min-width:300px}
#sn-panel .grp h3{margin:0 0 6px;font-size:13px;color:#0b0b10;background:#9aa7ff;border-radius:10px 2px 2px 10px;padding:2px 10px;text-transform:uppercase;letter-spacing:.08em}
#sn-panel .row{display:flex;align-items:center;gap:8px;margin:5px 0}
#sn-panel .row[hidden]{display:none}
#sn-panel .lab{flex:0 0 120px;color:#c9b48d;font-size:13px}
#sn-panel .val{min-width:74px;max-width:62%;text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
#sn-panel .sp{flex:1}
#sn-panel .note{color:#8a93ad;font-size:12px;min-width:70px}
#sn-panel .warn .val,#sn-panel .warn .note{color:#ff6a4d}
#sn-panel button{font:inherit;cursor:pointer;border:0;border-radius:12px;padding:5px 12px;background:#f7a541;color:#111;text-transform:uppercase;letter-spacing:.05em}
#sn-panel button:hover,#sn-panel button:focus-visible{background:#ffd08a;outline:none}
#sn-panel button.danger{background:#d64a3a;color:#fff}
#sn-panel button.on{background:#7fd37a}
#sn-panel button.off{background:#555b6e;color:#ddd}
#sn-panel .seg button{border-radius:3px;margin-right:2px;background:#454b60;color:#ddd}
#sn-panel .seg button.sel{background:#f7a541;color:#111}
#sn-panel input[type=range]{flex:1;accent-color:#f7a541;min-width:120px}
#sn-panel .bar{flex:1;height:8px;background:#232838;border-radius:4px;overflow:hidden}
#sn-panel .bar i{display:block;height:100%;background:#9aa7ff}
#sn-panel .warn .bar i{background:#ff6a4d}
#sn-panel .valve{width:46px;height:46px;border-radius:50%;border:3px solid #f7a541;position:relative;cursor:grab;flex:0 0 46px;background:radial-gradient(#2a2f40,#11131b)}
#sn-panel .valve i{position:absolute;left:50%;top:4px;width:3px;height:19px;margin-left:-1.5px;background:#ffd08a;transform-origin:50% 19px;border-radius:2px}
#sn-panel .chart .svg{width:100%;max-width:340px}#sn-panel .chart svg{width:100%;height:auto;display:block}
#sn-panel .foot{margin-top:8px;color:#7d86a0;font-size:12px}
#sn-panel .x{position:absolute;right:14px;top:12px}
`;
export class PanelUI {
  // o: { getCore, getCtx (game hooks: condition, announce, openRadio, internalScan, lastMessage, say), onChange(pid, id, result), onClose(), ui (js/ui-mode.js router), say(msg, cls) }
  constructor(o = {}) {
    this.o = o; this.pid = null; this.el = null; this.armed = null;
    if (typeof document === 'undefined') return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.el = document.createElement('div'); this.el.id = 'sn-panel'; this.el.className = 'ui-layer'; document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.addEventListener('input', (e) => { const t = e.target; if (t.dataset?.ctl) this.apply(t.dataset.ctl, +t.value); });
    this.el.addEventListener('wheel', (e) => { const t = e.target.closest?.('[data-turn]'); if (!t) return; e.preventDefault(); this.nudge(t.dataset.turn, e.deltaY < 0 ? 1 : -1); }, { passive: false });
    this.el.addEventListener('pointerdown', (e) => { const t = e.target.closest?.('[data-turn]'); if (!t) return; t.setPointerCapture?.(e.pointerId); this.drag = { id: t.dataset.turn, y: e.clientY, v: controlValue(this.core, this.pid, t.dataset.turn) }; });
    this.el.addEventListener('pointermove', (e) => { if (!this.drag) return; const c = find(this.pid, this.drag.id); this.apply(this.drag.id, this.drag.v + (this.drag.y - e.clientY) / 160 * (c.max - c.min)); });
    this.el.addEventListener('pointerup', () => { this.drag = null; });
  }
  get core() { return this.o.getCore?.(); }
  get ctx() { return this.o.getCtx?.() || null; }
  get open() { return !!this.pid; }
  show(pid) {
    if (!PANELS[pid] || !this.el) return false; this.pid = pid; this.armed = null; this.built = null; this.render(true); this.el.classList.add('show');
    const gs = this.el.querySelector('.grps'), used = new Set([...gs.children].map(c => Math.round(c.getBoundingClientRect().left))).size; if (used === 2 && gs.clientWidth > 700) gs.style.columns = '2';   // groups that fill two of three columns get two wide ones, not an empty third
    this.o.ui?.open('panel', { live: true, close: () => this.hide(true), key: (e) => this.key(e) }); return true;
  }
  hide(fromUI = false) { if (!this.pid) return; const was = this.pid; this.pid = null; this.el?.classList.remove('show'); if (!fromUI) this.o.ui?.closed('panel'); this.o.onClose?.(was); }
  key(e) { if (e.code === 'KeyE' && !e.repeat) { this.hide(); return true; } if (e.code === 'KeyV' && !e.repeat && this.pid === 'helm') { this.apply?.('pilot_view', true); return true; } return true; }   // V at the helm: the outside view (js/pilotview.js)   // E stands up again; every other key stays with the panel
  nudge(id, dir) { const c = find(this.pid, id); if (c) this.apply(id, controlValue(this.core, this.pid, id) + dir * c.step); }
  click(e) {
    const b = e.target.closest?.('button'); if (!b) return;
    if (b.dataset.close != null) { this.hide(); return; }
    const id = b.dataset.btn || b.dataset.tog || b.dataset.sel; if (!id) return;
    if (b.dataset.btn) { const c = find(this.pid, id); if (c?.confirm && this.armed !== id) { this.armed = id; this.render(); return; } this.armed = null; this.apply(id, true); }
    else if (b.dataset.tog) this.apply(id, 'flip');
    else this.apply(id, b.dataset.v);
  }
  apply(id, v) { const r = setControl(this.core, this.pid, id, v, this.ctx); if (!r.ok && r.why) this.o.say?.(r.why, 'warn'); this.o.onChange?.(this.pid, id, r); this.render(); return r; }
  // live: the structure is built once, values refresh in place (so a drag on a lever is never interrupted)
  render(full = false) {
    if (!this.el || !this.pid) return; const m = panelModel(this.core, this.pid, this.ctx); if (!m) return;
    const esc = (s) => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const T = document.body.classList.contains('touch'), txt = (l) => T ? String(l).replace(/\s*\[\w+\]$/, '') : l;   // no key names on a phone
    if (full || !this.built) {
      const row = (c) => {
        let mid = '';
        if (c.type === 'readout') mid = c.bar != null ? `<span class="bar"><i></i></span>` : '<span class="sp"></span>';
        else if (c.type === 'button') mid = `<button data-btn="${c.id}" class="${c.danger ? 'danger' : ''}">${esc(txt(c.label))}</button><span class="sp"></span>`;
        else if (c.type === 'toggle') mid = `<button data-tog="${c.id}"></button><span class="sp"></span>`;
        else if (c.type === 'select') mid = `<span class="seg">${c.opts.map(([k, l]) => `<button data-sel="${c.id}" data-v="${k}">${esc(l)}</button>`).join('')}</span><span class="sp"></span>`;
        else if (c.type === 'lever') mid = `<input type="range" class="lc-range" data-ctl="${c.id}" min="${c.min}" max="${c.max}" step="${c.step}" aria-label="${esc(c.label)}">`;
        else if (c.type === 'chart') return `<div class="row chart" data-row="${c.id}"><div class="svg" aria-label="${esc(c.label)}"></div></div>`;
        else if (c.type === 'valve') mid = `<span class="valve" data-turn="${c.id}" title="Drag up or down, or scroll"><i></i></span><span class="sp"></span>`;
        return `<div class="row t-${c.type}" data-row="${c.id}"><span class="lab">${c.type === 'button' ? '' : esc(c.label)}</span>${mid}<span class="val"></span><span class="note"></span></div>`;
      };
      this.el.innerHTML = `<button class="x" data-close>${txt('Stand up [E]')}</button><h2>${esc(m.title)}</h2><div class="sub">${esc(m.sub)}</div><div class="grps">` +
        m.groups.map(g => `<div class="grp"><h3>${esc(g.title)}</h3>${g.controls.map(row).join('')}</div>`).join('') +
        `</div><div class="foot">${T ? 'Drag a dial up or down to turn it' : 'Click a control · drag or scroll a valve · E or Esc to step away'}</div>`;
      this.built = this.pid;
    }
    for (const g of m.groups) for (const c of g.controls) {
      const r = this.el.querySelector(`[data-row="${c.id}"]`); if (!r) continue;
      r.classList.toggle('warn', c.warn);
      const val = r.querySelector('.val'); if (val) val.textContent = c.type === 'button' ? '' : c.type === 'select' || c.type === 'toggle' ? '' : c.text ?? '';
      const nt = r.querySelector('.note'); if (nt) nt.textContent = c.note;
      if (c.type === 'readout' && c.bar != null) r.querySelector('.bar i').style.width = `${Math.max(0, Math.min(100, c.bar * 100))}%`;
      if (c.type === 'toggle') { const b = r.querySelector('button'); b.textContent = c.text; b.className = c.value ? 'on' : 'off'; }
      if (c.type === 'select') {   // a contact list changes as the ship flies: new keys rebuild the keys, new distances relabel them
        const seg = r.querySelector('.seg'), keys = c.opts.map(o => o[0]).join('|');
        if (seg && (seg.dataset.k ?? keys) !== keys) seg.innerHTML = c.opts.map(([k, l]) => `<button data-sel="${c.id}" data-v="${esc(k)}">${esc(l)}</button>`).join('');
        if (seg) { seg.dataset.k = keys; c.opts.forEach(([, l], i) => { const b = seg.children[i]; if (b && b.textContent !== String(l)) b.textContent = l; }); }
        for (const b of r.querySelectorAll('button')) b.classList.toggle('sel', b.dataset.v === c.value);
        r.hidden = !c.opts.length;   // nothing to choose from yet
      }
      if (c.type === 'lever') { const i = r.querySelector('input'); if (document.activeElement !== i && !this.drag) i.value = c.value; i.style.setProperty('--lc-v', `${(i.value - c.min) / (c.max - c.min) * 100}%`); }
      if (c.type === 'chart') { const box = r.querySelector('.svg'); if (box && box.dataset.s !== c.svg) { box.innerHTML = c.svg; box.dataset.s = c.svg; } }
      if (c.type === 'valve') r.querySelector('.valve i').style.transform = `rotate(${(c.value - c.min) / (c.max - c.min) * 270 - 135}deg)`;
      if (c.type === 'button') { const b = r.querySelector('button'); r.hidden = c.hide; b.textContent = this.armed === c.id ? `${txt(c.label)}: ${T ? 'tap' : 'click'} again` : txt(c.label); }
    }
  }
  // per frame (main.js tickWorld): redraw values ~8 times a second; a lift ride / death / end of watch closes the panel
  frame(dt, phase) { if (!this.pid) return; if (phase !== 'play') { this.hide(); return; } this.t = (this.t || 0) + dt; if (this.t >= 0.12) { this.t = 0; this.render(); } }
}
