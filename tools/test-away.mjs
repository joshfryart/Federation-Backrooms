// Away teams, sites and the tractor beam (js/away.js): node unit tests.
//   node tools/test.mjs --only away
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function awayTests(fail) {
  const A = await imp('js/away.js'), SP = await imp('js/space.js'), PN = await imp('js/panels.js');
  const { ShipCore } = await imp('js/shipcore.js'), { ShipState, SYSTEMS, makeComplement } = await imp('js/crew.js'), { SAINT_JOHN } = await imp('js/ships.js'), { cleanShip } = await imp('js/save.js');
  const bad = [], ck = (c, m) => { if (!c) bad.push(m); return !!c; };
  const fresh = (seed = 7) => { const ss = new ShipState(SAINT_JOHN, 5); for (const s of SYSTEMS) ss.repair(s.id); const core = new ShipCore({ shipState: ss, mission: 'quiet_watch' }); core.space = new SP.Space({ seed }); core.away = new A.AwayTeam({ seed }); core.setShields(false); return core; };
  const place = (S, p, km) => { S.pos = [p.pos[0], p.pos[1], p.pos[2] + p.r + km]; };
  const of = (S, k) => S.sector.pois.find(p => p.kind === k);

  { // every site kind builds a walkable map, the same for the same contact, finds reachable and spread out
    for (let sd = 1; sd <= 12; sd++) { const S = new SP.Space({ seed: sd });
      for (const k of ['planet', 'moon', 'derelict', 'station']) { const p = of(S, k); if (!p) continue; const kind = A.siteKind(p), d = A.siteData(p);
        if (!ck(d && d.site === kind, `site for ${k} ${p.name}`)) continue;
        ck(JSON.stringify(A.siteData(p).grid) === JSON.stringify(d.grid), `same map for ${p.name}`);
        ck(d.grid[d.start[1]][d.start[0]] === 0 && d.openTiles.length > 40, `${kind} ${p.name}: start open, ${d.openTiles.length} open tiles`);
        const t = A.findTiles(d, 5); ck(t.length === 5, `${kind} ${p.name}: 5 find tiles (${t.length})`);
        ck(t.every(([x, y]) => d.dist[x + y * d.W] > 0) && new Set(t.map(q => q.join())).size === t.length, `${kind} ${p.name}: find tiles reachable and distinct`);
        if (kind === 'caves') ck(d.rooms.length === 0 && d.props.every(q => ['tree', 'plant', 'crate', 'growbed', 'barrel'].includes(q.kind)), 'caves have no rooms or furniture'); } }
    ck(['giant', 'star', 'nebula', 'anomaly', 'asteroids', 'comet'].every(k => A.siteKind({ kind: k }) === null), 'no site at a giant, star, nebula, anomaly, belt or comet');
  }
  { // the team: one each from sciences, engineering, medical (security if you are one of them), never a department head, never you
    const R = makeComplement(SAINT_JOHN, 3), me = R.people.find(p => p.dept === 'command'), T = new A.AwayTeam().pickTeam(R, me);
    ck(T.length === 3 && T.map(m => m.role).join() === 'science,engineer,medic', 'team of three: science, engineer, medic ' + T.map(m => m.role));
    ck(T.every(m => m.person !== me && !R.heads.includes(m.person)), 'not you, not a department head');
    const sci = R.people.find(p => p.dept === 'sciences' && !R.heads.includes(p)), T2 = new A.AwayTeam().pickTeam(R, sci);
    ck(T2.map(m => m.role).join() === 'engineer,medic,security', 'a science officer takes security instead ' + T2.map(m => m.role));
  }
  { // transporter trip: needs a scan, range, shields down, transporters; finds go to the pad; research counts the samples
    const c = fresh(3), S = c.space, W = c.away, p = of(S, 'derelict'), team = W.pickTeam(makeComplement(SAINT_JOHN, 3));
    place(S, p, 30000);
    ck(/Scan it first/.test(W.canGo(p.id, S, c).why), 'unscanned: no trip');
    S.scans[p.id] = 2; place(S, p, 9e4); ck(/Out of transporter range/.test(W.canGo(p.id, S, c).why), 'too far for the transporter');
    ck(/bay doors/.test(W.canGo(p.id, S, c, 'shuttle').why), 'shuttle: bay doors shut'); c.setFix('bayDoors', true);
    ck(W.canGo(p.id, S, c, 'shuttle').ok, 'a shuttle reaches it from 90 000 km');
    place(S, p, 30000); c.setShields(true); ck(/Shields are up/.test(W.canGo(p.id, S, c).why), 'shields up: no beaming'); c.setShields(false);
    const g = W.go(p.id, S, c, team, 'transporter', 100); ck(g.ok && W.trip.kind === 'derelict' && W.trip.power === false, 'beamed down to the derelict, unpowered');
    ck(!W.canGo(p.id, S, c).ok, 'one trip at a time');
    const want = S.findsAt(p.id).filter(x => x.beam).length + 2; ck(W.trip.finds.length === want, `finds: scanned beamables + 2 site extras (${W.trip.finds.length} vs ${want})`);
    W.placeFinds(A.findTiles(A.siteData(p), W.trip.finds.length)); ck(W.trip.finds.every(f => f.tile), 'every find has a tile');
    const lines = []; let healed = 0, power = false, mark = 0;
    for (let t = 0; t < 120; t += 0.5) for (const o of W.help(0.5, { near: { dist: t < 30 ? 14 : 14 + t / 4, dx: 5, dz: -9 }, hp: t > 60 ? 40 : 100, maxHp: 100 })) { lines.push(o.text); if (o.heal) healed++; if (o.power) power = true; if (o.mark) mark++; }
    { const T = W.trip, keep = [T.time, T.calls]; T.time = 0; T.calls = {}; let same = 0; for (let t = 0; t < 85; t += 0.5) same += W.help(0.5, { near: { dist: 14, dx: 5, dz: -9 }, hp: 100, maxHp: 100 }).filter(o => o.mark).length; [T.time, T.calls] = keep; ck(same === 1, `stand still and the same reading is not read out again and again (${same})`); }
    ck(power && W.trip.power, 'the engineer gets the lights on'); ck(mark >= 3, `science calls out finds (${mark})`); ck(healed === 1 || healed === 2, `the medic patches you up when hurt (${healed})`);
    ck(lines.some(l => /14 metres north/.test(l)), 'the call-out gives distance and direction');
    const f0 = W.collect(0, S), f1 = W.collect(1, S); ck(f0 && f1 && W.collect(0, S) === null && W.left() === W.trip.finds.length - 2, 'collect twice, not the same one again');
    ck(!f0.poi || S.taken[`${p.id}|${f0.name}`], 'a scanned find picked up counts as taken (research samples)');
    c.setShields(true); ck(/shields up/.test(W.back(S, c, 300).why), 'no beam up through the shields'); c.setShields(false);
    const b = W.back(S, c, 300); ck(b.ok && b.items.length === 2 && S.hold.slice(-2).map(h => h.name).join() === [f0.name, f1.name].join(), 'back aboard: the two finds on the pad');
    ck(W.trip === null && W.stats().trips === 1 && W.stats().finds === 2 && W.log[0].secs === 200, 'trip logged');
  }
  { // shuttle trip: slow down first, return always works; caves at a planet; no site on a gas giant
    const c = fresh(5), S = c.space, W = c.away, p = of(S, 'planet'); S.scans[p.id] = 1; place(S, p, 1e6); c.setFix('bayDoors', true);
    c.flight.kms = 70000; ck(/quarter impulse/.test(W.canGo(p.id, S, c, 'shuttle').why), 'too fast to launch'); c.flight.kms = 0;
    ck(/Out of transporter range/.test(W.canGo(p.id, S, c).why) && W.go(p.id, S, c, [], 'shuttle').ok && W.trip.kind === 'caves', 'shuttle to the caves');
    c.setShields(true); ck(W.canReturn(c).ok && W.canReturn(c).secs === A.SHUTTLE_SECS, 'the shuttle flies back whatever the shields'); W.back(S, c, 10);
    const gi = of(S, 'giant'); if (gi) { S.scans[gi.id] = 1; place(S, gi, 1e4); ck(/Nowhere to set down/.test(W.canGo(gi.id, S, c).why), 'no site on a gas giant'); }
  }
  { // tractor beam: scanned, slow, close, shields down, field power; held 25 s it is towed in; drifting off loses it
    const c = fresh(9), S = c.space, W = c.away, p = of(S, 'derelict'); place(S, p, 15000);
    ck(/Scan it first/.test(W.canTow(p.id, S, c).why), 'tow: scan first'); S.scans[p.id] = 1;
    ck(W.towAt(p.id, S) === 'Escape pod', 'an active scan shows the escape pod');
    place(S, p, 3e4); ck(/Out of tractor range/.test(W.canTow(p.id, S, c).why), 'tow: range'); place(S, p, 15000);
    const l = W.lock(p.id, S, c); ck(l.ok && l.secs === A.TOW_SECS, 'locked on');
    let ev = []; for (let t = 0; t < 10; t++) ev.push(...W.tick(1, S, c)); ck(!ev.length && W.tow, 'reeling in');
    place(S, p, 5e4); ev = W.tick(1, S, c); ck(ev[0]?.what === 'lost' && !W.tow, 'drifted out of range: lost');
    place(S, p, 15000); W.lock(p.id, S, c); ev = []; for (let t = 0; t < 30; t++) ev.push(...W.tick(1, S, c));
    ck(ev.some(e => e.what === 'towed' && e.item === 'Escape pod') && W.towAt(p.id, S) === null && /Already towed/.test(W.canTow(p.id, S, c).why), 'towed in once');
    ck(S.log.some(s => /Escape pod: towed in/.test(s)), 'tow logged');
    for (const q of S.sector.pois.filter(x => ['derelict', 'comet', 'station'].includes(x.kind))) {   // the autopilot's own stopping place is in range
      S.courseTo(q.id, c); S.engage(c); for (let k = 0; k < 2400 && S.auto; k++) c.tick(0.25); S.scans[q.id] = 1; const why = W.canTow(q.id, S, c).why || ''; ck(!/range/.test(why), `tow at ${q.name} after the autopilot stops: ${why}`); }
    const pl = of(S, 'planet'); S.scans[pl.id] = 1; ck(/Nothing there to tow/.test(W.canTow(pl.id, S, c).why), 'nothing to tow at a planet');
  }
  { // a long voyage: the list keeps 30 trips, the count goes on, through a save too
    const W = new A.AwayTeam(); for (let i = 0; i < 35; i++) { W.trip = { poi: 'x', name: 'X', kind: 'caves', by: 'shuttle', t0: 0, finds: [], team: [] }; W.back(null, null, 1); }
    ck(W.log.length === 30 && W.stats().trips === 35 && new A.AwayTeam().load(JSON.parse(JSON.stringify(W.toJSON()))).stats().trips === 35, 'trips past the list still count'); }
  { // save round trip and clean
    const W = new A.AwayTeam(); W.trips = 4; W.got = 6; W.towed = ['7|derelict9']; W.log = [{ poi: 'x', name: 'SS Kalinda', kind: 'derelict', by: 'shuttle', items: ['a'], secs: 40 }];
    const o = JSON.parse(JSON.stringify(W.toJSON())), W2 = new A.AwayTeam().load(o); ck(JSON.stringify(W2.toJSON()) === JSON.stringify(W.toJSON()), 'away team save round trip');
    W.towed = Array.from({ length: 70 }, (_, i) => `7|c${i}`); const W3 = new A.AwayTeam().load(JSON.parse(JSON.stringify(W.toJSON()))); ck(W3.towed.length === 60 && W3.towed.includes('7|c69') && !W3.towed.includes('7|c9'), 'a save keeps the newest tows');
    const junk = new A.AwayTeam().load({ trips: -5, got: 'x', towed: [3, 'ok'], log: [{ name: 'y', kind: 'bogus' }, null] }); ck(junk.trips === 0 && junk.towed.join() === 'ok' && !junk.log.length, 'junk save cleaned');
    const cs = cleanShip({ core: {}, away: o }); ck(cs.away && cs.away.trips === 4 && cs.away.log.length === 1, 'cleanShip keeps the away slot ' + JSON.stringify(cs.away));
  }
  { // panels: the away team controls at the transporter, shuttle bay and helm
    const c = fresh(3), S = c.space, p = of(S, 'station'); S.scans[p.id] = 1; S.focus = p.id; place(S, p, 2e4);
    const said = []; let went = null; const ctx = { say: (m) => said.push(m), goAway: (by) => { went = by; return true; }, team: () => c.away.pickTeam(makeComplement(SAINT_JOHN, 3)), now: () => 0 };
    const all = Object.values(PN.PANELS).flatMap(P => P.groups.flatMap(g => g.controls)), get = (id) => all.find(x => x.id === id);
    for (const id of ['ro_away', 'away_beam', 'away_shuttle', 'ro_tow', 'tow_lock', 'tow_release']) ck(get(id), `panel control ${id}`);
    get('away_beam').run(c, ctx); ck(went === 'transporter', 'beam the team down from the transporter ' + said.join(' | '));
    went = null; place(S, p, 5e5); get('away_beam').run(c, ctx); ck(went === null && /Out of transporter range/.test(said.at(-1)), 'out of range: says why');
    get('away_shuttle').run(c, ctx); ck(went === null && /bay doors/.test(said.at(-1)), 'shuttle: doors shut'); c.setFix('bayDoors', true); get('away_shuttle').run(c, ctx); ck(went === 'shuttle', 'launch a shuttle from the bay');
    c.away.trip = null; const d = of(S, 'derelict'); S.scans[d.id] = 1; S.focus = d.id; place(S, d, 1e4); get('tow_lock').run(c, ctx); ck(c.away.tow?.item === 'Escape pod', 'lock the tractor beam from the panel ' + said.at(-1));
    ck(/Escape pod/.test(get('ro_tow').get(c)), 'tow readout'); get('tow_release').run(c, ctx); ck(!c.away.tow, 'release');
  }
  if (bad.length) fail('away: ' + bad.join('; '));
}
