// Research missions (js/research.js) and the mission board (js/panels.js group 'Missions'): node unit tests.
//   node tools/test.mjs --only research
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function researchTests(fail) {
  const { Research, RESEARCH_TYPES, RESEARCH_ORDER } = await imp('js/research.js'), SP = await imp('js/space.js'), PN = await imp('js/panels.js');
  const { ShipCore } = await imp('js/shipcore.js'), { ShipState, SYSTEMS } = await imp('js/crew.js'), { SAINT_JOHN } = await imp('js/ships.js'), { cleanShip } = await imp('js/save.js');
  const bad = [], ck = (c, m) => { if (!c) bad.push(m); return !!c; };
  const fresh = (seed = 7) => { const ss = new ShipState(SAINT_JOHN, 5); for (const s of SYSTEMS) ss.repair(s.id); const core = new ShipCore({ shipState: ss, mission: 'quiet_watch' }); core.space = new SP.Space({ seed }); core.research = new Research(); core.allStop(); core.flight.impulse = 0; return core; };
  const place = (S, p, km) => { S.pos = [p.pos[0], p.pos[1], p.pos[2] + km]; };
  // do what the current step asks, the way a player would (short cuts for flying: the ship is put there)
  const doStep = (core, t) => {
    const R = core.research, S = core.space, s = R.step(); if (!s) return null; const p = s.poi ? S.poi(s.poi) : null;
    if (s.k === 'go') place(S, p, SP.arriveAt(p));
    else if (s.k === 'scan') S.scans[p.id] = Math.max(S.scans[p.id] ?? -1, s.tier);
    else if (s.k === 'beam') { place(S, p, p.r + 1e4); core.setShields(false); const r = S.beam(p.id, core); ck(r.ok, `beam a sample from ${p.name}: ${r.why}`); }
    else if (s.k === 'order') { const r = R.order(t); ck(r.ok && r.dept === s.dept && r.room === s.room, `order ${s.dept} to ${s.room}`); return 'order'; }
    else if (s.k === 'shields') core.setShields(s.up);
    else if (s.k === 'transport') { place(S, p, p.r + 1e4); core.setShields(false); const r = R.transport(core, t); ck(r.ok && r.survivors === s.n, `energize at ${p.name}: ${r.why}`); return 'transport'; }
    else if (s.k === 'hold') place(S, p, SP.arriveAt(p));
    return s.k;
  };
  const finish = (core, maxSecs = 600) => { const ev = []; let t = 0; for (; t < maxSecs && core.research.active; t += 1) { doStep(core, t); ev.push(...core.research.tick(1, core, t)); } return { ev, t }; };

  { // offers: three per sector, deterministic, every type turns up across sectors, a pick is set
    const a = new Research(), b = new Research(), S = new SP.Space({ seed: 7 });
    const oa = a.offers(S), ob = b.offers(S); ck(oa.length === 3 && JSON.stringify(oa) === JSON.stringify(ob), 'three offers, same for the same sector');
    ck(a.pick === oa[0].id && new Set(oa.map(o => o.type)).size === 3, 'pick set to the first offer, three different kinds');
    const seen = new Set(); for (let sd = 1; sd < 40; sd++) for (const o of new Research().offers(new SP.Space({ seed: sd }))) { seen.add(o.type); ck(S && o.title && o.brief && o.poi, `offer ${o.id} has title, brief, target`); }
    for (const t of RESEARCH_ORDER) ck(seen.has(t), `the ${t} kind turns up in some sector`); }
  { // every kind runs from accept to done, graded, logged; the next offers move on
    const done = new Set();
    for (let sd = 1; sd < 40 && done.size < RESEARCH_ORDER.length; sd++) {
      const probe = new Research().offers(new SP.Space({ seed: sd }));
      for (const o of probe) { if (done.has(o.type)) continue;
        const core = fresh(sd), R = core.research; R.offers(core.space); const r = R.accept(o.id, core.space, 0); if (!ck(r.ok, `accept ${o.id}: ${r.why}`)) continue;
        ck(R.accept(o.id, core.space).ok === false, 'one mission at a time');
        const { ev } = finish(core); const end = R.record.at(-1);
        ck(!R.active && end && RESEARCH_TYPES[o.type] && /Commendation|Completed/.test(end.grade), `${o.type} at ${o.poi} completes (${ev.map(e => e.what).join(',')}, left: ${R.current()?.step})`);
        ck(R.record.at(-1)?.title === o.title && R.log.some(l => l.text.startsWith('Accepted')), `${o.type}: in the service record and the log`);
        ck(R.offers(core.space)[0]?.id !== o.id, `${o.type}: new offers after it`); done.add(o.type); } }
    ck(done.size === RESEARCH_ORDER.length, `all five kinds run end to end (${[...done]})`); }
  { // six missions in a row in one sector: no offer sends you somewhere with nothing left to do, and a sample mission wants a new sample
    let samples = 0;
    for (let sd = 1; sd <= 12; sd++) { const core = fresh(sd), R = core.research, S = core.space;
      for (let k = 0; k < 6; k++) { const os = R.offers(S); ck(os.length === 3, `sector ${sd}, board ${k + 1}: three offers`);
        for (const o of os) ck(!R.finished(o.type, S.poi(o.poi), S), `sector ${sd}, board ${k + 1}: ${o.title} still has work to do`);
        const o = os.find(x => x.type === 'sample') || os[k % 3], had = S.hold.length; R.accept(o.id, S); finish(core);
        ck(!R.active, `sector ${sd}: ${o.title} finishes`); if (o.type === 'sample') { samples++; ck(S.hold.length === had + 1, `sector ${sd}: ${o.title} brought a new sample aboard`); } } }
    ck(samples > 12, `sample missions played (${samples})`); }
  { // the board's buttons say no out of turn; hold needs time near the target; the step bar fills
    const core = fresh(7), R = core.research, o = R.offers(core.space)[0]; R.accept(o.id, core.space);
    ck(!R.order().ok && !R.transport(core).ok, 'orders / energize refused when the step is something else');
    let guard = 0; while (R.active && R.step().k !== 'hold' && guard++ < 12) { doStep(core, 0); R.tick(1, core); }
    if (R.active && R.step().k === 'hold') { const s = R.step(), p = core.space.poi(s.poi); place(core.space, p, s.km * 3); R.tick(30, core); ck(s.held === 0, 'hold: far away does not count');
      place(core.space, p, SP.arriveAt(p)); R.tick(s.secs / 2, core); ck(R.current().progress > 0.4 && R.current().progress < 0.6, 'hold: half way shows half a bar'); } }
  { // rescue: transporter conditions
    let sd = 1, o; for (; sd < 60; sd++) { o = new Research().offers(new SP.Space({ seed: sd })).find(x => x.type === 'rescue'); if (o) break; }
    if (ck(o, 'a rescue offer exists')) { const core = fresh(sd), R = core.research, S = core.space; R.offers(S); R.accept(o.id, S);
      while (R.active && R.step().k !== 'transport') { doStep(core, 0); R.tick(1, core); }
      const p = S.poi(o.poi); place(S, p, p.r + 1e4); core.setShields(true); if (core.shields.up) ck(/Shields/.test(R.transport(core).why), 'energize: shields up refused');
      core.setShields(false); place(S, p, p.r + 2e5); ck(/range/.test(R.transport(core).why), 'energize: out of range refused');
      place(S, p, p.r + 1e4); ck(R.transport(core).ok && !R.active, 'energize in range finishes the rescue'); } }
  { // leaving the sector calls it off; abandon is logged
    const core = fresh(7), R = core.research; R.accept(R.offers(core.space)[0].id, core.space); core.space.newSector(8); const ev = R.tick(1, core);
    ck(ev[0]?.what === 'off' && !R.active && R.record.at(-1).grade === 'Called off', 'a new sector calls the mission off');
    R.accept(R.offers(core.space)[0].id, core.space); ck(R.abandon(5).ok && R.record.at(-1).grade === 'Abandoned' && !R.abandon().ok, 'abandon logs and ends'); }
  { // every kind of contact can be scanned in every mode from where the helm stops there (a nebula's middle was out of range from its own edge)
    const core = fresh(7), S = core.space, seen = new Set();
    for (const p of S.sector.pois) { if (seen.has(p.kind)) continue; seen.add(p.kind); place(S, p, SP.arriveAt(p)); for (const m of Object.keys(SP.SCAN_MODES)) { core.sensors.mode = m; const c = S.canScan(p.id, core); ck(c.ok, `${m} scan of a ${p.kind} on arrival: ${c.why}`); } }
    ck(seen.size >= 9, `kinds of contact tried (${seen.size})`); }
  { // save: round trip, hostile data, cleanShip keeps it, wrong sector drops the active mission
    const core = fresh(7), R = core.research; R.accept(R.offers(core.space)[0].id, core.space); doStep(core, 0); R.tick(1, core);
    const j = JSON.parse(JSON.stringify(R)), again = new Research().load(j, core.space);
    const canon = (v) => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x);
    ck(canon(again.toJSON()) === canon(R.toJSON()), 'research save round trip');
    ck(new Research().load(j, new SP.Space({ seed: 9 })).active === null, 'a saved mission from another sector is dropped');
    const junk = new Research().load({ seq: 'x', log: [5, { text: 1 }, { t: 3, text: 'ok' }], record: [{ title: 'a'.repeat(500), type: 'evil', grade: 7, mins: -4 }], active: { type: 'survey', steps: [{ k: 'rm -rf', text: 'x' }] } });
    ck(junk.seq === 0 && junk.log.length === 1 && junk.record[0].title.length === 80 && junk.record[0].type === 'survey' && junk.record[0].mins === 0 && !junk.active, 'hostile research data cleaned');
    const sh = cleanShip({ core: {}, research: { ...j, record: [{ title: '<b>x</b>', type: 'survey', grade: 'Completed', mins: 3 }] } });
    ck(sh.research && sh.research.active?.type === j.active.type && !/[<>]/.test(sh.research.record[0].title), 'cleanShip keeps research, strips markup');
    ck(!cleanShip({ core: {}, research: 'nope' }).research, 'cleanShip drops a bad research slot'); }
  { // the panel: controls on the command chair work through the core
    const core = fresh(7), said = []; const ctx = { say: (m, c) => said.push([m, c]), now: () => 12, orders: [], orderCrew: (r) => ctx.orders.push(r), missionChanged: () => (ctx.changed = (ctx.changed || 0) + 1) };
    const all = PN.ALL_CONTROLS().filter(c => c.id.startsWith('msn_') || c.id.startsWith('ro_msn')); ck(all.length === 11 && all.every(c => c.pid === 'command'), `11 mission controls on the command panel (${all.length})`);
    const offs = PN.optsOf(all.find(c => c.id === 'msn_offer'), core, ctx); ck(offs.length === 3, 'offers listed in the select');
    PN.setControl(core, 'command', 'msn_offer', offs[1][0], ctx); ck(core.research.pick === offs[1][0], 'select picks an offer');
    PN.setControl(core, 'command', 'msn_accept', true, ctx); ck(core.research.active?.id === offs[1][0] && ctx.changed === 1, 'accept button starts the picked mission');
    { const w = fresh(7); w.setWarp(6); PN.setControl(w, 'command', 'msn_accept', true, ctx); ck(w.research.active && w.helm.warp === 0, 'accepting at warp with no course: the helm holds, so the mission is not left behind');
      const v = fresh(7); v.space.courseTo(v.space.sector.pois.find(p => p.kind === 'nebula').id, v); v.space.engage(v); PN.setControl(v, 'command', 'msn_accept', true, ctx); ck(v.research.active && v.helm.warp > 0, 'accepting on a plotted course: she flies on'); }
    ck(/step 1 of/.test(PN.controlValue(core, 'command', 'ro_msn', ctx)), 'mission readout shows the step');
    PN.setControl(core, 'command', 'msn_course', true, ctx); ck(core.space.target === core.research.current().poi, 'course button plots to the target');
    const model = PN.panelModel(core, 'command', ctx); ck(JSON.stringify(model).includes('Missions'), 'panel model has the Missions group');
    for (const c of all) { try { c.type === 'readout' ? PN.controlValue(core, 'command', c.id, ctx) : null; } catch (e) { ck(false, `${c.id} throws: ${e.message}`); } }
    const bare = fresh(7); delete bare.research; for (const c of all) { try { c.type === 'readout' ? PN.controlValue(bare, 'command', c.id, ctx) : c.type === 'button' ? PN.setControl(bare, 'command', c.id, true, ctx) : null; } catch (e) { ck(false, `${c.id} throws with no board: ${e.message}`); } } }
  { // a long voyage: the list keeps 50, the totals go on (they pay merit), through a save too
    const { ShipEvents } = await imp('js/events.js');
    for (const [X, k, g] of [[Research, 'done', 'Completed'], [ShipEvents, 'handled', 'Handled']]) { const E = new X(); for (let i = 0; i < 70; i++) { E.record.push({ title: 't' + i, type: 'survey', grade: i % 2 ? 'Commendation' : g, mins: 1 }); E.trim(); }
      const F = new X().load(JSON.parse(JSON.stringify(E.toJSON()))); for (const q of [E, F]) { const s = q.stats(); ck(q.record.length === 50 && s[k] === 70 && s.commended === 35 && s.total === 70, `70 records counted (${JSON.stringify(s)})`); } } }
  console.log(`research: ${bad.length} problems`); if (bad.length) fail('research: ' + bad.slice(0, 8).join('; '));
}
