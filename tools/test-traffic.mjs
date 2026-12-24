// Other ships in the sector (js/traffic.js) and their board controls (js/panels.js groups 'Ships', 'Tactical', 'Docking'): node unit tests.
//   node tools/test.mjs --only traffic
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function trafficTests(fail) {
  const { Traffic, DOCK_KM, PHASER_KM } = await imp('js/traffic.js'), { Space, BEAM_KM } = await imp('js/space.js'), PN = await imp('js/panels.js');
  const { ShipCore } = await imp('js/shipcore.js'), { ShipState, SYSTEMS } = await imp('js/crew.js'), { SAINT_JOHN } = await imp('js/ships.js'), { cleanShip } = await imp('js/save.js');
  const bad = [], ck = (c, m) => { if (!c) bad.push(m); return !!c; };
  const fresh = (seed = 7) => {
    const ss = new ShipState(SAINT_JOHN, 5); for (const s of SYSTEMS) ss.repair(s.id);
    const core = new ShipCore({ shipState: ss }); core.space = new Space({ seed }); core.traffic = new Traffic({ seed }); core.traffic.sync(core.space);
    const ev = []; core.on(e => { if (e.type === 'traffic') ev.push(e); }); return { core, ev, S: core.space, T: core.traffic };
  };
  const of = (ctx, type) => ctx.T.ships(ctx.S).find(p => p.ship.type === type);
  const park = (ctx, p, km) => { const S = ctx.S; S.pos = [p.pos[0] + km, p.pos[1], p.pos[2]]; ctx.core.allStop(); ctx.core.flight.impulse = 0; ctx.core.flight.warp = 0; S.setFocus(p.id); };
  const run = (ctx, secs, fn) => { for (let t = 0; t < secs; t++) { fn?.(t); ctx.core.tick(1); } };

  { // a sector gets a trader and a science ship; ships are contacts that show by name, with ids that do not clash
    const ctx = fresh(), sh = ctx.T.ships(ctx.S);
    ck(of(ctx, 'trader') && of(ctx, 'science'), 'trader and science ship spawn');
    ck(new Set(ctx.S.sector.pois.map(p => p.id)).size === ctx.S.sector.pois.length, 'contact ids unique');
    ck(sh.every(p => ctx.S.label(p) === p.name), 'friendly ships show by name');
    ck(ctx.S.nearest(50).some(p => p.kind === 'ship'), 'ships are in the contact list');
    const n = sh.length; ctx.T.sync(ctx.S); ck(ctx.T.ships(ctx.S).length === n, 'sync does not double up');
    ctx.S.newSector(ctx.S.sector.seed + 1); ctx.T.sync(ctx.S); ck(of(ctx, 'trader'), 'new sector gets its own ships');
    let any = 0; for (let s = 1; s < 30; s++) if (of(fresh(s), 'distress')) any++; ck(any > 5 && any < 29, `distress ships some of the time (${any}/29)`);
  }
  { // hail a trader: news reveals a contact once; dock and trade a find for repairs, then for goods
    const ctx = fresh(), p = of(ctx, 'trader'); park(ctx, p, 2e5);
    const h = ctx.T.hail(ctx.core); ck(h.ok && /trade/i.test(h.text), `hail trader: ${h.why}`);
    const before = Object.keys(ctx.S.scans).length, n1 = ctx.T.answer(ctx.core, 'news'); ck(n1.ok && Object.keys(ctx.S.scans).length === before + 1, 'news reveals a contact');
    ctx.T.talk = { id: p.id, ...ctx.T.talkFor(ctx.core, p) }; ctx.T.answer(ctx.core, 'news'); ck(Object.keys(ctx.S.scans).length === before + 1, 'news only once');
    ck(!ctx.T.startDock(ctx.core).ok, 'cannot dock from far away');
    park(ctx, p, DOCK_KM * 0.5); ctx.core.setImpulse(0.5); ck(!ctx.T.startDock(ctx.core).ok, 'cannot dock while the helm orders impulse');
    ctx.core.allStop(); ctx.core.flight.impulse = 0; const d = ctx.T.startDock(ctx.core); ck(d.ok, `dock: ${d.why}`); run(ctx, 12);
    ck(ctx.T.docked(ctx.S)?.id === p.id && ctx.ev.some(e => e.what === 'docked'), 'docked after the clamps');
    ck(!ctx.T.trade(ctx.core).ok, 'trade needs a find on the pad');
    ctx.S.hold.push({ name: 'Ore sample', from: 'x' }); ctx.core.state.damage('sensors', 0.5); const t1 = ctx.T.trade(ctx.core);
    ck(t1.ok && t1.fixed === 'sensors' && ctx.core.state.hp('sensors') >= 1 && !ctx.S.hold.length, 'trade for a repair');
    ctx.S.hold.push({ name: 'Ore sample', from: 'x' }); const t2 = ctx.T.trade(ctx.core); ck(t2.ok && t2.got && ctx.S.hold[0]?.name === t2.got, 'trade for goods onto the pad');
    ctx.core.setImpulse(0.3); run(ctx, 2); ck(!ctx.T.dock && ctx.ev.some(e => e.what === 'undocked'), 'thrust undocks');
  }
  // a ship she is under way to goes to warp: the helm stops instead of flying on out of the system
  { const ctx = fresh(), p = of(ctx, 'trader'), sec = ctx.S.sector; ctx.S.courseTo(p.id, ctx.core); ctx.S.engage(ctx.core); run(ctx, 1); p.ship.state = 'leaving'; p.ship.t = 20; run(ctx, 60); ck(!ctx.S.poi(p.id) && !ctx.S.auto && ctx.core.flight.kms === 0 && ctx.S.sector === sec, 'all stop when the ship ahead is gone'); }
  { // the science ship shares surveys of two contacts
    const ctx = fresh(), p = of(ctx, 'science'); park(ctx, p, 1e6); ctx.T.hail(ctx.core);
    const r = ctx.T.answer(ctx.core, 'share'); ck(r.ok && Object.values(ctx.S.scans).filter(v => v === 2).length === 2, 'science ship shares two surveys');
  }
  { // a ship in distress calls, engineers beam over, she is saved and leaves; a save remembers her
    let ctx = null; for (let s = 1; s < 40 && !ctx; s++) { const c = fresh(s); if (of(c, 'distress')) ctx = c; }
    if (ck(ctx, 'found a distress sector')) {
      const p = of(ctx, 'distress'); park(ctx, p, 5e6); ctx.T.quiet = true; run(ctx, 1); ck(!ctx.ev.some(e => e.what === 'distress'), 'no new call while the ship has trouble enough'); ctx.T.quiet = false; run(ctx, 1); ck(ctx.ev.some(e => e.what === 'distress') && ctx.T.incoming === p.id, 'distress call heard');
      ctx.core.setShields(true); park(ctx, p, BEAM_KM * 0.5); ck(/Shields/.test(ctx.T.canHelp(ctx.core).why || ''), 'shields block the engineers');
      ctx.core.setShields(false); ck(ctx.T.help(ctx.core).ok, 'engineers beam over'); run(ctx, 31);
      ck(ctx.ev.some(e => e.what === 'saved') && ctx.T.stats.helped === 1, 'ship saved'); run(ctx, 40); ck(!of(ctx, 'distress'), 'saved ship leaves');
      const j = JSON.parse(JSON.stringify(ctx.T.toJSON())), T2 = new Traffic({ seed: 1 }).load(j); ck(T2.helped.length === 1 && T2.stats.helped === 1, 'helped ships saved');
      const S2 = new Space({ seed: ctx.S.sector.seed }); new Traffic({ seed: ctx.T.seed }).load(j).sync(S2); ck(!S2.sector.pois.some(q => q.ship?.type === 'distress'), 'a saved ship does not call again');
    }
  }
  const raid = (ctx) => { ctx.T.raidT = 1; run(ctx, 2); return of(ctx, 'raider'); };
  { // a raider runs dark, closes, demands; comply loses cargo and it leaves
    const ctx = fresh(); const r = raid(ctx); ck(r && ctx.S.label(r) !== r.name, 'raider shows as unknown');
    run(ctx, 40); ck(r.ship.state === 'demand' && ctx.S.label(r) === r.name && ctx.ev.some(e => e.what === 'demand'), `raider demands (${r.ship.state})`);
    ctx.S.hold.push({ name: 'Ore sample', from: 'x' }); ctx.T.hail(ctx.core); const c = ctx.T.answer(ctx.core, 'comply');
    ck(c.ok && !ctx.S.hold.length && ctx.T.stats.robbed === 1, 'comply hands over the cargo'); run(ctx, 40); ck(!of(ctx, 'raider'), 'raider leaves');
  }
  { // refuse: it attacks; shields soak hits, without shields systems take damage
    const ctx = fresh(); const r = raid(ctx); run(ctx, 40); ctx.T.hail(ctx.core); const rf = ctx.T.answer(ctx.core, 'refuse'); ck(rf.ok && r.ship.state === 'attack', 'refuse starts a fight');
    ctx.core.setShields(true); ctx.core.shields.strength = 1; run(ctx, 40); ck(ctx.core.shields.strength < 1 && SYSTEMS.every(s => ctx.core.state.hp(s.id) >= 1), 'shields take the hits');
    ctx.core.setShields(false); run(ctx, 40); ck(SYSTEMS.some(s => ctx.core.state.hp(s.id) < 1), 'unshielded hits damage systems');
    ck(ctx.T.stats.hits > 0 && ctx.ev.some(e => e.what === 'hull'), 'hull hit reported');
  }
  { // phasers: range, charge, out of warp; beat the raider and it yields, then let it go
    const ctx = fresh(); const r = raid(ctx); run(ctx, 60); ctx.S.setFocus(r.id);
    ck(PHASER_KM >= ctx.S.dist(r) || !ctx.T.canFire(ctx.core).ok, 'range checked');
    let shots = 0; for (let i = 0; i < 200 && r.ship.state !== 'disabled'; i++) { if (ctx.T.canFire(ctx.core).ok) { ctx.T.fire(ctx.core); shots++; } ctx.core.setShields(true); ctx.core.tick(1); }
    ck(r.ship.state === 'disabled' && ctx.T.stats.beaten === 1, `raider beaten (${r.ship.state}, ${shots} shots)`);
    ck(!ctx.T.canFire(ctx.core).ok, 'phasers recharge between shots');
    ctx.T.hail(ctx.core); ck(ctx.T.answer(ctx.core, 'letgo').ok && r.ship.state === 'fleeing', 'let them go'); run(ctx, 40); ck(!of(ctx, 'raider'), 'beaten raider leaves');
  }
  { // nobody at the board: the watch fights the raider off, then puts the shields back; without a watch it goes on
    const ctx = fresh(); ctx.T.crew = 6; raid(ctx); run(ctx, 200); ck(ctx.T.stats.beaten === 1, 'the watch beats the raider'); ck(ctx.core.shields.manual == null && ctx.T.stats.hits < 12, `shields back to automatic, ${ctx.T.stats.hits} hits taken`);
    const lone = fresh(); const r = raid(lone); run(lone, 120); ck(r.ship.state === 'attack' && lone.T.stats.beaten === 0, 'no watch: nobody shoots for you'); }
  { // leaving the system while a ship calls for help: the call is passed on, once
    let ctx = null; for (let sd = 1; sd < 40 && !ctx; sd++) { const c = fresh(sd); if (of(c, 'distress')) ctx = c; }
    park(ctx, of(ctx, 'distress'), 5e6); run(ctx, 1); ctx.S.newSector(ctx.S.sector.seed + 1000); run(ctx, 3); ck(ctx.ev.filter(e => e.what === 'passed').length === 1, 'the distress call is passed on when we leave'); }
  { // a distress call nobody answers is answered by somebody else, once there is a watch
    let done = 0; for (let s = 1; s < 30 && !done; s++) { const ctx = fresh(s), p = of(ctx, 'distress'); if (!p) continue; done = 1; ctx.T.crew = 6; park(ctx, p, 1e5); run(ctx, 300); ck(ctx.ev.some(e => e.what === 'towed') && !of(ctx, 'distress'), 'a tug picks them up'); } ck(done, 'a distress call was tried'); }
  { // evasive pattern needs impulse; warp leaves a raider behind; firing on a friend drives it off
    const ctx = fresh(); ctx.core.allStop(); ctx.core.flight.impulse = 0; ck(!ctx.T.evasive(ctx.core).ok, 'evasive needs impulse'); ctx.core.flight.impulse = 0.5; ck(ctx.T.evasive(ctx.core).ok && !ctx.T.evasive(ctx.core).ok, 'evasive has a cooldown');
    const r = raid(ctx); ctx.core.flight.impulse = 0; ctx.core.setWarp(6); run(ctx, 40); ck(!of(ctx, 'raider') && ctx.T.stats.escaped === 1, 'warp outruns the raider');
    const ctx2 = fresh(), p = of(ctx2, 'science'); park(ctx2, p, 1e5); const f = ctx2.T.fire(ctx2.core); ck(f.ok && p.ship.state === 'leaving', 'firing on a friend sends it off');
  }
  { // calls for help go on for as long as you travel, and the ship that just called does not call again in the next system
    const ctx = fresh(3), S = ctx.S, calls = []; ctx.core.on(e => { if (e.type === 'traffic' && e.what === 'distress') calls.push(ctx.T.ship(S, e.id).ship.short); });
    for (let i = 0; i < 40; i++) { S.newSector(9000 + i * 17); ctx.T.sync(S); ctx.T.raidT = 0; const p = of(ctx, 'distress'); if (p) { park(ctx, p, 5e6); run(ctx, 1); } }
    ck(calls.length > 8, `distress calls do not run out (${calls.length} in 40 systems)`); ck(calls.every((c, i) => !i || c !== calls[i - 1]), 'never the same ship twice running');
  }
  { // a jump to another system ends the attack out loud (the red alert it raised stands down on that event), and nobody shoots in the corridor
    const ctx = fresh(), S = ctx.S, r = raid(ctx); S.pos = [5e8, 0, 0]; r.pos = [5e8 + 5e4, 0, 0]; run(ctx, 1); ctx.T.hail(ctx.core); ctx.T.answer(ctx.core, 'refuse'); ck(r.ship.state === 'attack', `under attack (${r.ship.state})`);
    const j = S.jumpTo(S.galaxy.neighbours()[0].id, ctx.core); ck(j.ok, `jump under attack: ${j.why}`); run(ctx, 3); const hits = ctx.T.stats.hits; run(ctx, 40);
    ck(!S.jump && S.galaxy.cur !== 's0', 'came out in the other system'); ck(ctx.ev.filter(e => e.what === 'escaped').length === 1 && ctx.T.stats.escaped === 1, 'the jump ends the attack as escaped, once'); ck(ctx.T.stats.hits === hits, 'no hits in the corridor');
  }
  { // board controls: Ships (comms), Tactical (ops), Docking (helm) all answer on a ship with traffic
    const ctx = fresh(), all = PN.ALL_CONTROLS(), mine = all.filter(c => /^(trf_|tac_|dock_)/.test(c.id)), said = [], pctx = { say: (t) => said.push(t) };
    ck(mine.length >= 9, `traffic controls on the boards (${mine.length})`);
    for (const c of mine.filter(x => x.type === 'readout')) { try { ck(PN.controlValue(ctx.core, c.pid, c.id, pctx) != null, `${c.id} reads`); } catch (e) { ck(false, `${c.id} threw ${e.message}`); } }
    const p = of(ctx, 'trader'); park(ctx, p, 2e5); const r = PN.setControl(ctx.core, 'comms', 'hail', true, pctx); ck(r.ok && ctx.T.talk && said.length, 'hail from the board');
    const sel = all.find(c => c.id === 'trf_reply'), opts = PN.optsOf(sel, ctx.core, pctx).map(o => o[0]); ck(opts.includes('news'), `reply options follow the talk (${opts})`);
    const a = PN.setControl(ctx.core, 'comms', 'trf_reply', 'news', pctx); ck(a.ok && a.value === 'news', `answer from the board (${a.why || a.value})`);
    ctx.core.flight.impulse = 0.5; ck(PN.setControl(ctx.core, 'ops', 'tac_evade', true, pctx).ok && ctx.T.evade > 0, 'evasive from the board');
  }
  { // save: the slot survives cleanShip, junk is dropped
    const t = new Traffic().load({ helped: ['1|Ekko', 5, 'x'.repeat(99)], stats: { traded: 3, helped: 'nope', hits: -4 }, log: ['ok'] });
    ck(t.helped.length === 1 && t.stats.traded === 3 && t.stats.helped === 0 && t.stats.hits === 0, 'load cleans junk');
    const sv = cleanShip({ core: {}, traffic: { helped: ['1|Ekko'], stats: { traded: 2 } } }); ck(sv?.traffic?.stats?.traded === 2, 'save keeps the traffic slot');
  }
  { // the long, calm First watch meets nobody hostile in its first eight minutes; the other two lengths are as they were
    const first = (pace) => { let lo = Infinity; for (let i = 0; i < 80; i++) { const t = new Traffic({ seed: i, pace }); t.sync(new Space({ seed: i })); if (t.raidT) lo = Math.min(lo, t.raidT); } return lo; };
    ck(first(2.5) >= 480 && first(1) < 150 && first(0.7) === first(1), `raiders wait on a First watch (${Math.round(first(2.5))} s, ${Math.round(first(1))} s)`);
  }
  if (bad.length) fail(`traffic: ${bad.join('; ')}`);
}
