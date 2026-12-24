// Ship events (js/events.js) and their board controls (js/panels.js groups 'Ship events' and 'Hails'): node unit tests.
//   node tools/test.mjs --only events
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function eventsTests(fail) {
  const { ShipEvents, EVENT_TYPES, EVENT_ORDER } = await imp('js/events.js'), PN = await imp('js/panels.js'), { AlertState } = await imp('js/alerts.js');
  const { ShipCore } = await imp('js/shipcore.js'), { ShipState, SYSTEMS } = await imp('js/crew.js'), { SAINT_JOHN } = await imp('js/ships.js'), { cleanShip } = await imp('js/save.js');
  const bad = [], ck = (c, m) => { if (!c) bad.push(m); return !!c; };
  const fresh = () => { const ss = new ShipState(SAINT_JOHN, 5); for (const s of SYSTEMS) ss.repair(s.id); const core = new ShipCore({ shipState: ss, mission: 'cargo_run' }); const alerts = new AlertState(); core.events = new ShipEvents({ seed: 3, enabled: false }); return { core, alerts, ship: ss, plan: SAINT_JOHN.plan }; };
  const run = (ctx, secs, fn) => { const ev = []; for (let t = 0; t < secs && ctx.core.events.active; t++) { fn?.(t); ctx.core.tick(1, ctx.alerts.condition()); ev.push(...ctx.core.events.tick(1, ctx, t)); } return ev; };
  // do what the current step asks, the way a player would
  const doStep = (ctx, t) => {
    const E = ctx.core.events, s = E.step(), c = ctx.core; if (!s) return;
    if (s.k === 'shields') c.setShields(s.up);
    else if (s.k === 'slow') { c.setWarp(0); c.setImpulse(0.2); }
    else if (s.k === 'sif') c.setSif(1);
    else if (s.k === 'scrub') c.setScrubbers(s.mode);
    else if (s.k === 'order') { const r = E.order(t); ck(r.ok && r.dept === s.dept && r.room === s.room, `order ${s.dept} to ${s.room}`); }
    else if (s.k === 'reactor') c.setReactor(s.max != null ? s.max : 1);
    else if (s.k === 'alert') c.setAlert(s.level);
    else if (s.k === 'answer') { c.setShields(false); const r = E.answer('greet', ctx, t); ck(r.ok, `answer the hail: ${r.why}`); }
  };

  { // every kind runs from start to done, quick handling is commended, its alert goes up and comes down again
    for (const type of EVENT_ORDER) {
      const ctx = fresh(), E = ctx.core.events, r = E.start(type, ctx, 0); if (!ck(r.ok, `start ${type}: ${r.why}`)) continue;
      ck(E.start('drill', ctx).ok === false, 'one event at a time');
      const al = EVENT_TYPES[type].alert; if (al) ck(ctx.alerts.has(al), `${type} raises ${al}`);
      const cur = E.current(); ck(cur && cur.n === 1 && cur.of === E.active.steps.length && cur.step, `${type}: current() shows step 1`);
      const ev = run(ctx, 600, (t) => doStep(ctx, t)), end = E.record.at(-1);
      ck(!E.active && end?.type === type, `${type} finishes (stuck at: ${E.step()?.text})`);
      ck(end?.grade === 'Commendation', `${type} handled at once is commended (got ${end?.grade}, harm ${end?.harm})`);
      ck(ev.some(e => e.what === 'done'), `${type} says it is done`);
      if (al) ck(!ctx.alerts.has(al), `${type} clears its ${al} alert`);
    }
  }
  { // a career saved in the middle of one: it comes back with its alert, goes on, and ends the same way; one that is over does not
    for (const type of EVENT_ORDER) {
      const ctx = fresh(), E = ctx.core.events; ctx.crew = 12; E.start(type, ctx, 0); run(ctx, 20); if (!ck(E.active, `${type}: still under way after 20 s`)) continue; const back = fresh(), F = back.core.events.load(JSON.parse(JSON.stringify(E.toJSON()))); back.crew = 12;
      const hp = JSON.stringify(SYSTEMS.map(s => back.ship.hp(s.id))); ck(F.resume(JSON.parse(JSON.stringify(E.pause())), back), `${type}: resumes`); ck(JSON.stringify(SYSTEMS.map(s => back.ship.hp(s.id))) === hp, `${type}: does not strike twice`);
      ck(F.active.id === E.active.id && F.active.title === E.active.title && F.active.i === E.active.i && F.active.spent === E.active.spent && F.log.length === E.log.length, `${type}: is the same event`); const al = EVENT_TYPES[type].alert; if (al) ck(back.alerts.has(al) && back.alerts.get(al).deck === ctx.alerts.get(al).deck, `${type}: its ${al} alert is back`);
      run(back, 900); ck(!F.active && F.record.at(-1)?.type === type && !(al && back.alerts.has(al)) && F.pause() === null, `${type}: ends after the load, and its alert with it`);
    }
    for (const o of [undefined, null, 5, {}, { type: 'constructor' }, { type: 'fire' }, { type: 'fire', x: { room: '<b>', deck: 1 } }, { type: 'drill', i: 9 }, { type: 'first_contact', x: { vessel: '<b>x' } }]) ck(ShipEvents.clean(o) === null, `no event out of ${JSON.stringify(o)}`);
  }
  { // ion storm with shields down: systems get hit, the grade drops
    const ctx = fresh(), E = ctx.core.events; E.start('ion_storm', ctx); ctx.core.setShields(false);
    const before = ctx.ship.faulted().length; const ev = run(ctx, 60);
    ck(ev.some(e => e.what === 'worse') && E.active.harm >= 3, `unshielded storm hits systems (harm ${E.active?.harm})`);
    ck(ctx.ship.faulted().length >= before, 'storm damage shows as faults');
    run(ctx, 900, (t) => doStep(ctx, t)); ck(E.record.at(-1)?.grade !== 'Commendation', 'a battered ship is not commended'); }
  { // hull breach left alone: crew hurt, then it fails, life support takes the decompression, the alert comes down
    const ctx = fresh(), E = ctx.core.events; ctx.core.setSif(0.5); E.start('hull_breach', ctx); const room = E.active.x.room;
    ck(SAINT_JOHN.plan[E.active.x.deck].includes(room), `breach room ${room} is on deck ${E.active.x.deck + 1}`);
    const hp0 = ctx.ship.hp('life'), ev = run(ctx, EVENT_TYPES.hull_breach.par * 3 + 5);
    ck(ev.some(e => e.what === 'worse'), 'breach widens'); ck(E.record.at(-1)?.grade === 'Failed', 'neglected breach fails');
    ck(ctx.ship.hp('life') < hp0, 'decompression hurts life support'); ck(!ctx.alerts.has('hull_breach'), 'breach alert cleared at the end'); }
  { // power cascade: the grid only comes back with the reactor low and Engineering on it
    const ctx = fresh(), E = ctx.core.events; E.start('power_cascade', ctx); ck(ctx.ship.status('eps') !== 'nominal', 'cascade knocks the EPS grid down');
    ctx.core.setReactor(0.6); run(ctx, 3); E.order(0); run(ctx, 10); ctx.core.setReactor(1); const hp = ctx.ship.hp('eps'); run(ctx, 20); ck(ctx.ship.hp('eps') === hp, 'no recovery with the reactor high');
    ctx.core.setReactor(0.6); run(ctx, 60); ck(ctx.ship.hp('eps') >= 0.75, 'grid recovers with the reactor low'); }
  { // first contact: the answers and how they grade; a wary ship fires a warning shot at raised shields
    const grades = {};
    for (const [choice, shields] of [['greet', false], ['warn', false], ['ignore', false]]) {
      const ctx = fresh(), E = ctx.core.events; E.start('first_contact', ctx); ck(E.answer(choice, ctx).ok === false, 'answer waits for yellow alert');
      ctx.core.setAlert('yellow'); run(ctx, 2); ctx.core.setShields(shields); const r = E.answer(choice, ctx); ck(r.ok && r.text, `answer ${choice}`); grades[choice] = E.record.at(-1)?.grade;
    }
    ck(grades.greet === 'Commendation' && grades.warn === 'Handled' && grades.ignore === 'Missed', `hail grades ${JSON.stringify(grades)}`);
    let wary = null; for (let sd = 1; sd < 40 && !wary; sd++) { const ctx = fresh(); ctx.core.events = new ShipEvents({ seed: sd, enabled: false }); ctx.core.events.start('first_contact', ctx); if (ctx.core.events.active.x.wary) wary = ctx; }
    if (ck(wary, 'some hails are wary')) { const E = wary.core.events; wary.core.setAlert('yellow'); run(wary, 2); wary.core.setShields(true); const h = wary.ship.hp('helm'), r = E.answer('greet', wary); ck(r.result === 'tense' && wary.ship.hp('helm') < h, 'wary ship fires on raised shields'); }
    const ctx = fresh(), E = ctx.core.events; E.start('first_contact', ctx); run(ctx, EVENT_TYPES.first_contact.par * 3 + 5); ck(E.record.at(-1)?.grade === 'Missed', 'unanswered hail is missed'); }
  { // the scheduler: off means nothing starts; on starts one after the gap and then waits again
    const off = fresh(); for (let i = 0; i < 2000; i++) off.core.events.tick(1, off); ck(!off.core.events.active, 'disabled: no events');
    const on = fresh(); on.core.events = new ShipEvents({ seed: 9, enabled: true }); let first = null;
    for (let i = 0; i < 600 && !first; i++) { const ev = on.core.events.tick(1, on, i); if (ev.some(e => e.what === 'start')) first = i; }
    ck(first != null && first >= 290, `first event after the opening gap (at ${first})`);
    const seen = new Set(); const E = on.core.events; for (let i = 0; i < 40; i++) { if (E.active) E.finish(0, on, 'Failed'); seen.add(E.pickType()); E.lastType = [...seen].at(-1); }
    ck(seen.size >= 5, `the kinds vary (${[...seen].join(',')})`); }
  // nobody at the board: the watch works through it, and the settings they changed go back. Without ctx.crew nothing is done for you
  for (const k of EVENT_ORDER) { const ctx = fresh(), C = ctx.core, set = () => JSON.stringify([C.persist(), C.helm, C.alert.manual, C.shields.manual]); ctx.crew = 20; C.setWarp(3); const was = set(); C.events.start(k, ctx); const ev = run(ctx, EVENT_TYPES[k].par * 2);
    ck(!C.events.active && !ev.some(e => e.what === 'fail'), `${k}: the watch handles it`); ck(set() === was, `${k}: settings go back`); }
  { // what you set yourself in the middle stays: only the settings nobody touched since go back
    const ctx = fresh(), C = ctx.core; ctx.crew = 20; C.setWarp(3); C.events.start('ion_storm', ctx); run(ctx, 70); ck(C.helm.warp === 0, 'the watch slows the ship'); C.allStop(); run(ctx, 400); ck(!C.events.active && C.helm.warp === 0 && C.helm.impulse === 0, `all stop holds after the storm (warp ${C.helm.warp})`);
    const o = fresh(), K = o.core; o.crew = 20; K.events.start('hull_breach', o); run(o, 25); K.setSif(0.85); run(o, 15); K.setSif(0.95); run(o, 300); ck(K.fields.sif === 0.95, `your own field setting stays (${K.fields.sif})`); }
  { // the first step by hand, the rest by the watch: the ship goes back to how it was before the event, not to the emergency setting
    const d = fresh(), D = d.core; d.crew = 20; D.events.start('drill', d); d.alerts.raise('red', { source: 'player' }); run(d, 400);
    ck(!D.events.active && D.alert.manual === null && !d.alerts.get('red'), `a drill you called red for ends with no red alert (${D.alert.manual}, ${!!d.alerts.get('red')})`);
    const e = fresh(), F = e.core; e.crew = 20; F.events.start('drill', e); F.setAlert('red'); run(e, 400); ck(!F.events.active && F.alert.manual === null, `the same from the alert lever (${F.alert.manual})`);
    const h = fresh(), H = h.core; h.crew = 20; h.alerts.raise('red', { source: 'player' }); H.events.start('drill', h); run(h, 400); ck(!!h.alerts.get('red'), 'a red alert from before the drill is not the drill\'s to clear');
    const p = fresh(), P = p.core, at = P.reactor.setting; p.crew = 20; P.events.start('power_cascade', p); P.setReactor(0.7); run(p, 600); ck(!P.events.active && P.reactor.setting === at, `the reactor goes back to ${at}, not 0.7 (${P.reactor.setting})`); }
  for (const type of EVENT_ORDER) {   // nobody is commended for what the watch did; one step of your own and it is yours
    const a = fresh(); a.crew = 20; a.core.events.start(type, a); const e = run(a, 900).at(-1); ck(a.core.events.record.at(-1)?.grade === 'By the watch' && /The watch dealt with it/.test(e?.text), `${type}: left to the watch (${a.core.events.record.at(-1)?.grade}, ${e?.text})`);
    const b = fresh(); b.crew = 20; b.core.events.start(type, b); let n = 0; run(b, 900, (t) => { if (b.core.events.active.i < 2 && !n++) doStep(b, t); }); ck(b.core.events.record.at(-1)?.grade !== 'By the watch', `${type}: you did the first step`); }
  { const ctx = fresh(), E = ctx.core.events; E.start('hull_breach', ctx); ck(ctx.alerts.get('hull_breach').deck === E.active.x.deck, 'the alert names the deck of the breach'); ck(E.seal(ctx, 5) && !E.active && !ctx.alerts.has('hull_breach'), 'patched by hand: over, alert down'); ck(!/^The breach is sealed/.test(E.log.at(-1)?.text || E.log.at(-1) || 'x'), 'you sealed it yourself: the news does not say so again'); ck(!E.seal(ctx), 'nothing left to patch'); }
  { const ctx = fresh(), E = ctx.core.events; ctx.crew = 20; E.start('power_cascade', ctx); run(ctx, 25); ck(E.active && ctx.core.reactor.setting <= 0.71, 'the watch turns the reactor down'); ctx.ship.repair('eps'); run(ctx, 2); ck(!E.active && ctx.core.reactor.setting > 0.9, 'the grid mended by hand ends the cascade'); }
  { // save: the log and record survive, an event in progress does not
    const ctx = fresh(), E = ctx.core.events; E.start('drill', ctx); run(ctx, 300, (t) => doStep(ctx, t)); E.start('outbreak', ctx);
    const j = JSON.parse(JSON.stringify(E.toJSON())), F = new ShipEvents({ seed: 1, enabled: false }).load(j);
    ck(F.record.length === 1 && F.log.length >= 2 && !F.active, 'record and log load, no active event');
    F.load({ record: [{ title: '<b>x</b>', type: 'nope', grade: 'Commendation' }], gap: 1e9 }); ck(F.record[0].type === 'drill' && F.gap <= 900, 'load clamps bad data');
    const sv = cleanShip({ core: ctx.core.persist(), events: j }); ck(sv?.events?.record?.length === 1, 'save keeps the events slot'); }
  { // board controls: the command chair's Ship events group and the comms station's Hails
    const cmd = PN.PANELS.command?.groups.find(g => g.title === 'Ship events'), hails = PN.PANELS.comms?.groups.find(g => g.title === 'Hails');
    if (ck(cmd && hails, 'Ship events and Hails groups exist')) {
      const ctx = fresh(), c = ctx.core, said = [], pctx = { say: (m) => said.push(m), now: () => 0, alerts: () => ctx.alerts, plan: () => SAINT_JOHN.plan, orderCrew: () => said.push('crew') };
      const btn = (g, id) => g.controls.find(x => x.id === id);
      ck(/none/.test(btn(cmd, 'ro_evt').get(c)), 'readout says none'); btn(cmd, 'evt_drill').run(c, pctx); ck(c.events.active?.type === 'drill', 'drill button starts a drill');
      ck(/General quarters/.test(btn(cmd, 'ro_evt').get(c)), 'readout shows the drill'); btn(cmd, 'evt_orders').run(c, pctx); ck(said.some(m => /Nothing to order/.test(m)), 'orders button explains');
      c.events.active = null; c.events.start('first_contact', ctx); c.setAlert('yellow'); c.events.tick(1, ctx); ck(/Teshari|Ovonn|Qellan|Marrish|Ithrae|Velk|Sundari|Haskaan/.test(btn(hails, 'ro_hail').get(c)), 'hail readout names the ship');
      btn(hails, 'hail_greet').run(c, pctx); ck(!c.events.active && c.events.record.at(-1)?.type === 'first_contact', 'greet answers the hail'); }
  }
  if (bad.length) fail('events', bad.join('; '));
}
