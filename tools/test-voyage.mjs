// Voyage and career (js/voyage.js): node unit tests.
//   node tools/test.mjs --only voyage
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function voyageTests(fail) {
  const { Voyage, needFor, MAX_RANK } = await imp('js/voyage.js'), { makeComplement } = await imp('js/crew.js'), { SAINT_JOHN } = await imp('js/ships.js'), { cleanShip } = await imp('js/save.js');
  const bad = [], ck = (c, m) => { if (!c) bad.push(m); return !!c; };
  { // same seed, same crew: the roster is rebuilt from the voyage seed each watch
    const V = new Voyage({ seed: 4242 }), a = makeComplement(SAINT_JOHN, V.seed), b = makeComplement(SAINT_JOHN, V.seed);
    ck(a.people.map(p => p.full).join() === b.people.map(p => p.full).join(), 'same seed builds the same crew');
    ck(V.stardate > 52000 && V.stardate < 53000, 'first stardate ' + V.stardate);
  }
  { // a good watch gives merit; a promotion needs enough merit and two watches; titles change; capped at Commander
    const R = makeComplement(SAINT_JOHN, 9), me = R.people.find(p => p.rank === 1), V = new Voyage({ seed: 9 }); V.begin(me);
    const sd0 = V.stardate;
    const r1 = V.endWatch({ research: { done: 1, commended: 1 }, events: { handled: 1, commended: 0 }, away: { trips: 1, finds: 2 }, score: 80, avgTrust: 0.65, phase: 'nominal', person: me, trust: new Map([[3, 0.9], [5, 0.2]]) });
    ck(r1.merit === 2 + 2 + 1 + 1 + 1 + 1 + 1 && !r1.promoted, 'watch 1: merit 9, no promotion yet (two watches needed) ' + JSON.stringify(r1));
    ck(Math.abs(V.stardate - sd0 - 2.7) < 0.11, 'a watch moves the stardate a ship day');
    ck(V.trustOf(3) === 0.9 && V.trustOf(5) === 0.2 && V.trustOf(7) === null, 'trust in you is kept');
    ck(/Watch 1/.test(r1.entry.title) && /1 research mission completed, 1 commended/.test(r1.entry.text) && /1 away trip, 2 finds/.test(r1.entry.text), 'captain\'s log entry ' + r1.entry.text);
    const r2 = V.endWatch({ research: { done: 1, commended: 1 }, events: { handled: 1 }, away: { trips: 1, finds: 2 }, score: 50, phase: 'nominal', person: me });
    ck(r2.merit === 1 && r2.promoted && r2.promoted.from === 1 && r2.promoted.to === 2, 'watch 2: only new things count; promoted Ensign to Lt. J.G. ' + JSON.stringify(r2));
    ck(me.rank === 2 && /^Lt\. J\.G\. /.test(me.short) && /^Lieutenant J\.G\. /.test(me.full), 'titles follow the rank ' + me.short);
    ck(V.log.some(e => e.title === 'Promotion'), 'promotion in the log');
    const R2 = makeComplement(SAINT_JOHN, 9), again = R2.people[me.id]; ck(again.rank === 1 && V.dress(again).rank === 2, 'next watch: the rebuilt person is dressed at the new rank');
    for (let i = 0; i < 40; i++) V.endWatch({ research: { done: 3 + i, commended: 3 + i }, events: {}, away: {}, score: 90, avgTrust: 0.7, phase: 'nominal', person: again });
    ck(again.rank === MAX_RANK && V.promos.length === MAX_RANK - 1, 'promotions stop at Commander ' + again.rank);
    ck(needFor(0) === 4 && needFor(2) === 10, 'merit needed grows');
    ck(V.log.length <= 60, 'log trimmed');
  }
  { // a bad watch: no merit for nothing done
    const V = new Voyage({ seed: 2 }), R = makeComplement(SAINT_JOHN, 2), me = R.people[10]; V.begin(me);
    const r = V.endWatch({ score: 10, phase: 'critical', person: me }); ck(r.merit === 0 && /critical/.test(r.entry.text), 'nothing done, ship critical: no merit');
    const other = R.people[11]; V.died(me, 'plasma burn', other); ck(V.player.id === other.id && V.stats.deaths === 1 && /plasma burn/.test(V.log.at(-1).text), 'death logged, carry on as someone else');
    ck(V.rankFor(me) === me.rank, 'the dead officer no longer gets rank changes');
  }
  { // save: round trip and scrub
    const V = new Voyage({ seed: 77 }), R = makeComplement(SAINT_JOHN, 77), me = R.people[5]; V.begin(me); V.endWatch({ research: { done: 2 }, person: me, trust: { 4: 0.7 } });
    const W = new Voyage().load(JSON.parse(JSON.stringify(V.toJSON())));
    ck(JSON.stringify(W.toJSON()) === JSON.stringify(V.toJSON()) && W.stardate === V.stardate, 'voyage round trip');
    const evil = new Voyage().load({ seed: 'x', watches: -5, player: { id: 3, billet: '<b>', base: 99 }, trust: { '<a>': 1, 2: 'no', 3: 5 }, log: [{ text: '<img src=x>', title: 'a' }, 7], promos: 'no' });
    ck(evil.watches === 0 && evil.player.base === 6 && evil.player.billet === 'b' && Object.keys(evil.trust).join() === '3' && evil.trust[3] === 1 && !/[<>]/.test(evil.log[0].text) && evil.promos.length === 0, 'load scrubs bad data ' + JSON.stringify(evil.toJSON()));
    const sh = cleanShip({ core: { reactor: { setting: 1 } }, voyage: V.toJSON() }); ck(sh?.voyage?.seed === 77 && sh.voyage.watches === 1, 'ship save keeps the voyage');
    ck(!cleanShip({ core: {}, voyage: { seed: 1, log: 'x'.repeat(50000) } })?.voyage?.log?.length, 'oversized voyage dropped or scrubbed');
  }
  if (bad.length) fail('voyage: ' + bad.join('; '));
}
