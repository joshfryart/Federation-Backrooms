// Node unit tests: phase machine and failure modes.  node tools/test-phases.mjs
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);
export async function phaseTests(fail) {
  const { SHIPS } = await imp('js/ships.js'), C = await imp('js/crew.js'), A = await imp('js/alerts.js'), P = await imp('js/phases.js'), { ShipEvents } = await imp('js/events.js');
  const ck = (c, m) => { if (!c) fail('phases: ' + m); return !!c; }, out = { modes: new Set(), collapse: 0, hazards: 0 };
  for (let seed = 1; seed <= 24; seed++) {
    const ship = SHIPS[seed % SHIPS.length], roster = C.makeComplement(ship, seed), ss = new C.ShipState(ship, seed); ss.auto = false; for (const s of C.SYSTEMS) ss.repair(s.id);
    const al = new A.AlertState(), say = []; const ph = new P.Phases({ shipState: ss, alerts: al, roster, seed, say: (t) => say.push(t) });
    const seq = []; ph.on(e => { if (e.type === 'phase') seq.push(e.to); }); let ended = false; ph.on(e => { if (e.type === 'end') ended = true; });
    let lethal = null;
    for (let t = 0; t < 1210; t += 1) { ph.tick(1); if (ph.index === 4 && !lethal) { for (let d = 1; d <= ship.decks && !lethal; d++) lethal = ph.hazard(d, { zone: 'engineering' }); } }
    ck(seq.join() === 'anomalies,degraded,crisis,collapse', `phase order ${seq}`); ck(ended, 'run ends at 20 min'); ck(ph.mode, 'a mode was chosen'); out.modes.add(ph.mode);
    ck(ss.faulted().length > 0, 'ship degraded'); if (ph.index === 4) out.collapse++; if (lethal) out.hazards++;
    ck(say.length >= 3, 'crew-visible text'); ck(al.active().length > 0, 'alerts raised');
    // repair relieves the mode
    const sev = ph.severity; ph.onRepair(ph.modeDef.watch); ck(ph.severity < sev || sev === 0, 'repair lowers severity');
  }
  // mended things hold for a moment, and a frightened crew does not say the same thing over and over
  { const ship = SHIPS[0], roster = C.makeComplement(ship, 3), ss = new C.ShipState(ship, 3); ss.auto = false; for (const s of C.SYSTEMS) ss.repair(s.id); const said = [], ph = new P.Phases({ shipState: ss, roster, seed: 3, say: (t) => said.push(t) });
    const at = {}; let soon = 0; ph.on(e => { if (e.type === 'pulse' && ph.t - (at[e.sys] ?? -1e9) < 40) soon++; });
    for (let t = 0; t < 1190; t++) { ph.tick(1); if (ph.mode && t > 150) ph.mode = 'psychological'; if (t % 20 === 0) for (const s of ph.modeDef?.systems || []) if (ss.status(s) !== 'nominal') { ss.repair(s, { hp: 0.85, by: 'npc' }); ph.onRepair(s, { npc: true }); at[s] = ph.t; } }
    ck(!soon, `a system broke again within 40 s of being mended, ${soon} times`); const l = said.filter(t => P.NERVES.includes(t)); ck(l.length > 3 && l.length < 16 && new Set(l).size >= Math.min(l.length, P.NERVES.length), `nerves: ${l.length} lines, ${new Set(l).size} different`); }
  // a tired hull opens on a deck the ship has, the alert names that deck, and patching it by hand makes it safe
  for (const S of [...SHIPS.slice(0, 4), { ...SHIPS[0], decks: 3, plan: [['bridge'], ['mess'], ['engineering']] }]) for (let seed = 1; seed < 9; seed++) { const ss = new C.ShipState(S, seed); ss.auto = false; const al = new A.AlertState(), ph = new P.Phases({ shipState: ss, alerts: al, roster: C.makeComplement(SHIPS[0], 3), seed, say() {} }); ph.chooseMode = () => 'hull_fatigue'; for (let t = 0; t < 1190 && ph.index < 4; t++) ph.tick(1); const n = S.plan?.length || S.decks;
    ck(ph.breachDeck >= 1 && ph.breachDeck <= n, `breach on deck ${ph.breachDeck} of ${n}`); ck(al.get('hull_breach')?.deck === ph.breachDeck - 1, 'the alert names the deck'); for (let t = 0; t < 100; t++) ph.tick(1); ck(ph.hazard(ph.breachDeck), 'it is deadly there'); ck(ph.patchBreach() && !ph.hazard(ph.breachDeck) && !al.has('hull_breach'), 'patched: safe, alert down'); }
  // free roam: easing off takes down only the alerts that phase put up, not a condition the bridge ordered or an emergency of its own
  { const ship = SHIPS[0], ss = new C.ShipState(ship, 3); ss.auto = false; for (const s of C.SYSTEMS) ss.repair(s.id); const al = new A.AlertState(), ph = new P.Phases({ shipState: ss, alerts: al, roster: C.makeComplement(ship, 3), seed: 3, roam: true });
    ph.advance(4); ph.easeOff(); ck(!al.has('red'), 'the collapse alert comes down'); ph.easeOff(); ph.easeOff(); ck(!al.active().length, 'nothing left up'); al.raise('red', { source: 'bridge' }); al.raise('yellow', { source: 'bridge' }); ph.easeOff(); ck(al.has('red') && al.has('yellow'), 'the bridge\'s own alert stays'); }
  // the story and the ship can both want the yellow alert: it comes down with the last of the two
  for (const first of ['story', 'ship']) { const al = new A.AlertState(), o = (w) => ({ source: 'auto', reason: w + ' trouble' }), other = first === 'story' ? 'ship' : 'story'; al.hold('yellow', first, o(first)); al.hold('yellow', other, o(other)); ck(al.active().length === 1, 'one alert for both');
    al.drop('yellow', 'ship'); ck(al.get('yellow')?.reason === 'story trouble', `the ship eases, ${first} first: the story keeps its alert`); al.drop('yellow', 'story'); ck(!al.has('yellow'), 'both over: down'); al.hold('yellow', 'ship', o('ship')); al.clear('yellow'); ck(!al.has('yellow') && !al.drop('yellow', 'ship'), 'the bridge takes it down for everybody'); }
  // a tired hull gives way while a ship event's breach is open: the alert is the hull's now, so the end of the event leaves it up (it is what the hole to patch hangs on)
  { const ship = SHIPS[0], ss = new C.ShipState(ship, 3); ss.auto = false; const al = new A.AlertState(), ph = new P.Phases({ shipState: ss, alerts: al, roster: C.makeComplement(ship, 3), seed: 3 }), E = new ShipEvents({ seed: 1 }), ctx = { alerts: al, ship: ss, plan: [['lounge'], [], [], ['bridge']] };
    ph.mode = 'hull_fatigue'; ph.breachDeck = 4; ph.index = 2; E.start('hull_breach', ctx); const a = al.get('hull_breach'); a.smokeDeck = a.deck; ph.advance(4); ck(a.deck === 3 && a.smokeDeck == null, 'the breach and its smoke are on the hull\'s deck'); E.seal(ctx); ck(al.has('hull_breach'), 'the alert outlives the event'); ph.patchBreach(); ck(!al.has('hull_breach') && !ph.hazard(4), 'and is patched by hand'); }
  // debt pushes phases early
  const ship = SHIPS[0], roster = C.makeComplement(ship, 3), ss = new C.ShipState(ship, 3); for (const s of C.SYSTEMS) ss.repair(s.id);
  const ph = new P.Phases({ shipState: ss, roster, seed: 3, duty: { debt: 12, ledger: { reactor: 4 } } }); ph.tick(1); ck(ph.index >= 2, 'debt accelerates phases'); ck(ph.mode === 'reactor_drift', 'neglected system picks the mode: ' + ph.mode);
  ck(out.modes.size >= 4, 'varied modes ' + [...out.modes]); ck(out.hazards > 0, 'collapse can be lethal');
  return { modes: [...out.modes], hazards: out.hazards };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) { const errs = []; const r = await phaseTests(m => errs.push(m)); console.log(errs.length ? errs.join('\n') : 'phases OK ' + JSON.stringify(r)); process.exit(errs.length ? 1 : 0); }
