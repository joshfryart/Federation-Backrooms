// Career mode (js/career.js, js/files.js).   node tools/test-career.mjs   or   node tools/test.mjs --only career-unit,career
//   careerTests(fail)          no browser: whole days for all 13 starting posts on both ships, fair time, every answer to an order, running late, saving and
//                              loading in the middle of anything, damaged saves, the ways on from a death
//   careerBrowser(page, fail)  the title, the three files, making a crew member, the first day, talking to your boss, a save and a load, death and the end of a day
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function careerTests(fail) {
  const CA = await imp('js/career.js'), SH = await imp('js/ships.js'), C = await imp('js/crew.js'), K = await imp('js/clock.js'), S = await imp('js/sim.js'), GEN = await imp('js/gen.js'), SV = await imp('js/save.js'), L = await imp('js/looks.js');
  const json = (f) => JSON.parse(readFileSync(join(ROOT, 'assets/data', f), 'utf8')), data = json('comms.json'), duties = json('duties.json'), ck = (c, m) => { if (!c) fail('career: ' + m); return !!c; }, out = { days: 0 };
  let s0 = 11; const rnd = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647, WALK = 60;
  const file = (billet, hull = 'saintjohn') => CA.newCareer({ character: { given: 'Robin', family: 'Vale', billet, look: L.randomLook(rnd) }, hull, rnd, now: 5 });
  const world = (f) => {
    const ship = SH.NOMINAL_SHIPS.find(s => s.hull === f.hull), roster = C.makeComplement(ship, f.crewSeed), player = L.putAboard(roster, f.character), clock = new K.ShipClock({ seed: f.crewSeed }); clock.assign(roster); clock.setPace(1); player.isPlayer = true;
    const decks = GEN.genShip(ship, f.crewSeed), plan = GEN.shipPlan(ship, f.crewSeed, decks), sim = new S.CrewSim({ roster, clock, plan, data, seed: f.runSeed, decks: ship.decks, lifts: decks.map(d => d.exit) }); sim.setPlayer(player);
    const ss = new C.ShipState(ship, f.runSeed); ss.auto = false; for (const s of C.SYSTEMS) ss.repair(s.id);
    const D = new CA.CareerDuty({ roster, clock, sim, duties, shipState: ss, seed: f.runSeed, mission: 'survey', player, file: f, walk: () => WALK }), log = []; D.on(e => { if (e.type === 'career') log.push(e); });
    const w = { D, sim, ss, roster, player, plan, log, run(secs, dt = 0.5) { for (let t = 0; t < secs; t += dt) { sim.tick(dt); clock.advance(dt); D.tick(dt); } }, until(f2, max = 900) { let t = 0; while (!f2() && t < max) { w.run(0.5); t += 0.5; } return t; } }; return w;
  };
  const doJob = (w, q = 'proper') => { const D = w.D, k = D.picked; if (!ck(k, 'the order is in your hands')) return; D.setPlace(1, k.room); const r = k.task ? D.doTask(k.id, q) : D.perform(k.id, q); ck(r.ok, `the job starts: ${r.why || ''}`); w.until(() => !D.busy, 200); };

  // every starting post, on both ships: a day from reporting in to turning in, walking the full estimate each time
  ck(CA.START_POSTS.length === 13, `13 starting posts (${CA.START_POSTS.length})`);
  for (const hull of ['saintjohn', 'fredericton']) for (const post of CA.START_POSTS) {
    const f = file(post, hull), w = world(f), D = w.D, tag = `${post} on ${hull}`; if (!ck(w.player.billet === post, `${tag}: the post is aboard`)) continue;
    ck(D.boss && D.boss.rank > 0 && D.boss !== w.player, `${tag}: has a boss (${D.boss?.short})`); ck(w.plan[D.meetRoom]?.length, `${tag}: the meeting room exists (${D.meetRoom})`); ck(D.shift === 'report' && D.choices().map(c => c.id).join() === 'report', `${tag}: reports in first`);
    const first = D.answer('report'); ck(/\S/.test(first.text) && !/\{|undefined/.test(first.text), `${tag}: ${first.text}`); let n = 0; const seen = [];
    while (D.shift !== 'off' && n++ < 12) { w.until(() => D.order, 60); if (!ck(D.order?.state === 'asked', `${tag}: an order comes`)) break; seen.push(D.order.label); const a = D.answer('ack'); ck(a.go && D.order.state === 'active' && D.picked, `${tag}: taken on`); ck(D.order.left >= WALK * 1.5 + 60, `${tag}: enough time (${D.order.left})`); w.run(WALK); doJob(w); }
    ck(D.given === CA.ORDERS && D.shift === 'off', `${tag}: ${D.given} orders, then off duty`); ck(new Set(seen).size >= 3, `${tag}: not the same job all day (${seen.join(' | ')})`); ck(D.points === CA.ORDERS * CA.POINTS.proper, `${tag}: points (${D.points})`); ck(!w.log.some(e => e.what === 'call' || e.what === 'lost'), `${tag}: a walk at normal pace is never late`);
    for (const e of w.log) if (e.text) ck(!/\{|undefined|null|NaN/.test(e.text), `${tag}: a whole sentence: ${e.text}`);
    const r = D.turnIn(rnd); ck(r.whole && f.points === CA.ORDERS * 5 + CA.POINTS.day && f.day === 2 && !f.snap && f.record.length === 1, `${tag}: banked (${f.points}, day ${f.day})`); out.days++;
  }
  // answers: what is it, help, no (once), hand it back, more time; silence is a yes
  { const w = world(file('cook')), D = w.D; D.answer('report'); const o = D.order; ck(o.state === 'asked', 'the first order comes with the welcome'); ck(/\S/.test(D.answer('what').text) && D.order === o && o.state === 'asked', 'asking changes nothing'); const no = D.answer('no'); ck(/\S/.test(no.text) && !D.order && D.given === 0, 'a first no is accepted');
    w.until(() => D.order, 30); const o2 = D.order; ck(o2 && o2.label !== o.label, 'and another job comes'); D.answer('no'); ck(D.order === o2 && o2.state === 'asked', 'not twice a day'); const l0 = o2.limit; D.answer('help'); ck(D.order.state === 'active' && o2.limit > l0 && o2.left === o2.limit, 'help brings time'); ck(!D.choices().some(c => c.id === 'help'), 'once');
    const l1 = o2.left; D.answer('more'); ck(o2.left > l1, 'more time when you ask'); const l2 = o2.left; D.answer('more'); ck(o2.left === l2, 'once'); const p = D.points; D.answer('giveup'); ck(!D.order && !D.picked && D.points === p + CA.POINTS.gaveUp, 'handed back');
    w.until(() => D.order, 30); w.run(21); ck(D.order?.state === 'active' && w.log.some(e => e.what === 'silence'), 'silence is a yes');
    D.unsafe = () => true; ck(!D.candidates().length, 'nobody is sent where it is deadly'); D.unsafe = null; }
  // the clock: stands still while you work; late means a call first, then the job goes to someone else
  { const w = world(file('guard')), D = w.D; D.answer('report'); D.answer('ack'); const o = D.order, left = o.left; D.working = true; w.run(300); ck(o.left === left, 'no time passes with your hands on the job'); D.working = false; w.run(left + 1); ck(D.order === o && o.called && w.log.some(e => e.what === 'call'), 'over time: a call, not a loss'); w.run(20); doJob(w); ck(D.did.some(d => d.how === 'proper' && d.points === 4), `late but done: ${JSON.stringify(D.did)}`);
    w.until(() => D.order, 30); D.answer('ack'); w.run(D.order.limit * 1.5 + 5); ck(w.log.some(e => e.what === 'lost') && D.did.some(d => d.how === 'lost' && d.points === CA.POINTS.lost), 'much later: someone else does it'); ck(!D.picked, 'and it leaves your hands'); }
  // never reported in: a call, then the day starts over the badge
  { const w = world(file('lab')), D = w.D; w.run(D._reportTime() + 2); ck(w.log.some(e => e.what === 'nudge') && D.shift === 'report', 'they call you'); w.run(400); ck(D.shift === 'duty' && D.given >= 1, 'and start without you'); }
  // extra work, people, cutting corners
  { const w = world(file('cargo')), D = w.D; D.answer('report'); while (D.shift !== 'off') { w.until(() => D.order, 40); D.answer('ack'); doJob(w, 'rushed'); } ck(D.points === CA.ORDERS * 2, `rushed work is worth less (${D.points})`); const p = D.points; for (let i = 0; i < 5; i++) { D.pick(D.own()[0]); doJob(w); } ck(D.points === p + CA.CAP.extra, 'extra work counts, up to a point');
    const crew = w.roster.people.filter(x => x !== w.player).slice(0, 5); for (const x of crew) D.meet(x); ck(!D.meet(crew[0]) && D.met.length === 5 && D.points === p + CA.CAP.extra + CA.CAP.met, 'people you meet count once'); D._caught?.(crew[0], { id: 'x', label: 'x' }, 'faked'); ck(D.did.some(d => d.how === 'caught'), 'caught faking a log goes on the record'); }
  // save and load anywhere: the same day, the same order, the same time left
  { for (const when of ['report', 'asked', 'active', 'wait', 'off']) {
      const f = file('dc'), w = world(f), D = w.D; w.run(30); if (when !== 'report') { D.answer('report'); if (when !== 'asked') { D.answer('ack'); w.run(25); if (when !== 'active') { doJob(w); w.run(3); } } } if (when === 'off') while (D.shift !== 'off') { w.until(() => D.order, 40); D.answer('ack'); doJob(w); }
      D.crew.ledger.life = 1.5; f.snap = { deck: 2, at: [10, 12, 1], room: 'mess', hp: 80, stamina: 50, hour: 9.5, mission: D.crew.mission, sys: { life: 0.6 }, belt: ['commbadge'], phases: { t: 40, index: 1, mode: 'hull_fatigue', severity: 0.2, spells: 0, quietUntil: 0, breachDeck: null }, duty: D.toJSON() };
      const st = new Map(), store = { getItem: (k) => st.get(k) ?? null, setItem: (k, v) => st.set(k, v), removeItem: (k) => st.delete(k) }; D.keep(); ck(SV.createSave(store).setCareer(1, f), 'stored'); const sv = SV.createSave(store), g = sv.career(1); ck(!sv.career(0) && !sv.career(2) && g, 'one file of three'); ck(g.snap.deck === 2 && g.snap.at.join() === '10,12,1' && g.snap.sys.life === 0.6, 'the place is kept');
      const w2 = world(g), E = w2.D.restore(g.snap.duty); ck(E.shift === D.shift && E.given === D.given && E.points === D.points && Math.abs(E.crew.ledger.life - 1.5) < 1e-6, `${when}: the day is as it was`); ck((E.order?.label || null) === (D.order?.label || null) && (E.order?.left || 0) === (D.order?.left || 0) && !!E.picked === !!D.picked, `${when}: the order too (${E.order?.label} / ${D.order?.label})`);
      ck(E.crew.progress().done === D.crew.progress().done, `${when}: the mission stands where it stood`); if (when === 'active') { doJob(w2); ck(E.did.length === 1, 'and can be finished'); } w2.run(120); } }
  // damaged and foreign saves
  { ck(CA.cleanCareer(null) === null && CA.cleanCareer({}) === null && CA.cleanCareer({ character: 5 }) === null, 'rubbish is no file'); const g = CA.cleanCareer({ character: { given: '<b>x', billet: 'cook' }, hull: 'nope', day: 'x', points: -5, snap: { at: [1, 'a', 2], duty: { order: { room: '../x' }, shift: 'zzz' }, phases: 3 }, lost: [3], record: 'x' }, () => null); ck(g && g.hull === 'saintjohn' && g.points === 0 && g.day === 1 && !/</.test(g.character.given) && g.snap.at === null && g.snap.duty.order === null && g.snap.duty.shift === 'report', 'a damaged file is repaired: ' + JSON.stringify(g?.snap)); world(g).D.restore(g.snap.duty);
    const sv = SV.createSave(null); sv.setCareer(0, file('cook')); const text = sv.exportJSON(), sv2 = SV.createSave(null); ck(sv2.importJSON(text).ok && sv2.career(0)?.character.billet === 'cook', 'files travel with an exported save'); sv2.setCareer(0, null); ck(!sv2.career(0), 'erased'); }
  // death
  { const f = file('comp'), w = world(f), D = w.D; D.answer('report'); D.answer('ack'); f.points = 20; f.trust = { 3: 0.9 }; f.snap = CA.cleanCareer({ ...f, snap: { deck: 1, at: [1, 2, 0], hp: 1, hour: 23, sys: { life: 0.1 }, phases: { t: 100, index: 4, mode: 'hull_fatigue', severity: 1, breachDeck: 2 }, duty: D.toJSON() } }).snap; CA.markDead(f, 'decompression'); ck(CA.deathChoices(f).map(c => c.id).join() === 'sickbay,new,again,menu', 'four ways on');
    const a = CA.wakeInSickbay(structuredClone(f)); ck(!a.dead && a.points === 15 && a.snap.room === 'sickbay' && !a.snap.at && a.snap.phases.index === 0 && a.snap.sys.life >= 0.85 && !a.snap.duty.order && a.snap.hp > 50 && a.snap.hour === 1, 'sickbay: alive, safe and a little poorer'); world(a).D.restore(a.snap.duty);
    const b = CA.joinAsNew(structuredClone(f), { given: 'Noor', family: 'Lane', billet: 'co' }, rnd); ck(!b.dead && b.crewSeed === f.crewSeed && b.day === 2 && b.points === 0 && !Object.keys(b.trust).length && b.lost[0].name === 'Robin Vale' && CA.START_POSTS.includes(b.character.billet), 'someone new: the same crew, from the bottom');
    const c = CA.startAgain(structuredClone(f), rnd); ck(!c.dead && c.crewSeed !== f.crewSeed && c.day === 1 && c.points === 0 && c.character.given === 'Robin' && !c.lost.length, 'the voyage again'); }
  return out;
}

export async function careerBrowser(page, fail) {
  const r = await page.evaluate(async () => {
    const g = __game, G = g.G, P = g.P, o = {}, $ = (q) => document.querySelector(q), wait = (ms) => new Promise(r => setTimeout(r, ms)), man0 = G.manual, was = g.SAVE.careers(); let kept = null; try { kept = localStorage.getItem('fb_mode'); } catch { /* none */ }
    const run = (s) => { for (let t = 0; t < s; t += 0.05) g.advance(0.05); }, btn = (re) => [...document.querySelectorAll('#bd-end button')].find(b => re.test(b.textContent)), begun = async () => { for (let i = 0; i < 2400 && !['briefing', 'play'].includes(G.phase); i++) { const b = $('#boot-go'); if (b && getComputedStyle(b).display !== 'none') b.click(); await wait(50); } G.manual = true; };
    try {
      for (const i of [0, 1, 2]) g.SAVE.setCareer(i, null); G.menus?.UI?.closeAll?.(); G.hud2?.hideEnd(); G.phase = 'title'; document.querySelectorAll('.screen').forEach(s => s.classList.toggle('show', s.id === 'title')); $('#modesel [data-mode=roam]').click(); o.kept = localStorage.getItem('fb_mode'); $('#modesel [data-mode=career]').click(); o.kept += ' ' + localStorage.getItem('fb_mode'); o.modes = [...document.querySelectorAll('#modesel button')].map(b => b.dataset.mode).join();
      $('#begin').click(); o.files = $('#files').classList.contains('show') && document.querySelectorAll('.fcard.empty').length; $('[data-i="1"] [data-do=new]').click(); o.posts = document.querySelectorAll('#whopost option').length; const sel = $('#whopost'); sel.value = 'eps'; sel.dispatchEvent(new Event('change', { bubbles: true })); const nm = $('#whogiven'); nm.value = 'Robin'; nm.dispatchEvent(new Event('input', { bubbles: true }));
      G.manual = false; $('#whogo').click(); await begun(); const D = G.duty; o.start = `${G.mode} ${G.phase} ${G.player.billet} ${G.player.given} ${D.shift} ${!!g.SAVE.career(1)?.snap} ${!g.SAVE.career(0)}`; btn(/Start the day/).click(); o.pin = !!G.nav.pin; run(1);
      const b = D.boss; for (let i = 0; i < 40 && G.sim.where(b)?.room !== D.meetRoom; i++) run(5); const w = G.sim.where(b); o.boss = w.room === D.meetRoom; if (w.deckNo !== G.shipDeck + 1) g.loadDeck(w.deckNo); g.simBodies(0, true); run(2);
      const e = g.ents.find(x => x.person === b); for (const [dx, dz] of [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]]) if (e && !g.world.solidAt(e.x + dx, e.z + dz)) { P.x = e.x + dx; P.z = e.z + dz; break; } o.talk = !!e && G.talk.begin(e); run(2); o.ring = G.talk.W?.open != null ? G.talk.W.sectors[G.talk.W.open].id : 'none'; o.report = G.talk.choose('boss.report')?.text; o.order = D.order?.state; run(1); o.ack = !!G.talk.choose('boss.ack'); G.talk.end(); run(1.5);
      o.active = D.order?.state === 'active' && G.file.met.includes(b.id) === false && D.met.includes(b.id); G.hands?.close?.(true); G.sites?.cancel('test'); g.G.hud2.openBoard(); o.menu = G.hud2.menuStack[0]?.opts.map(x => x.label).join('|'); G.hud2.closeMenu();
      // save, leave, come back: the same place, job and time
      const at = () => [P.x, P.z].map(v => v.toFixed(1)).join() + `|${G.shipDeck}|${G.duty.order?.label}|${Math.round(G.duty.order?.left)}|${G.duty.points}`; $('#savebtn').click(); o.saved = $('#savemsg').textContent; const a = at(); $('#leavebtn').click(); o.card = $('[data-i="1"]').textContent.includes('Robin'); G.manual = false; $('[data-i="1"] [data-do=play]').click(); await begun(); o.same = a === at() ? 'yes' : `${a} -> ${at()}`; o.phase = G.phase;
      // death: the four ways, and the doctor
      g.nomDie('decompression'); o.ways = document.querySelectorAll('#bd-end .acts button').length; o.dead = g.SAVE.career(1).dead?.cause; btn(/menu/).click(); $('#begin').click(); $('[data-do=dead]').click(); G.manual = false; $('[data-way=sickbay]').click(); await begun(); run(0.3); o.woke = `${G.duty.place.room} ${G.hp > 50} ${G.duty.order} ${G.file.dead}`;
      // the end of the day
      const E = G.duty; E.shift = 'off'; const day = G.file.day; g.careerEnd(); o.end = $('#bd-end').textContent.includes('is done') && g.SAVE.career(1).day === day + 1 && !g.SAVE.career(1).snap; btn(/Leave/).click();
      const bt = () => $('[data-i="1"] [data-do=erase]'); bt().click(); o.once = !!g.SAVE.career(1); bt().click(); o.erased = !g.SAVE.career(1); $('#fileback').click(); o.title = $('#title').classList.contains('show');
    } catch (er) { o.error = er.stack; }
    was.forEach((f, i) => g.SAVE.setCareer(i, f)); try { if (kept == null) localStorage.removeItem('fb_mode'); else localStorage.setItem('fb_mode', kept); } catch { /* none */ } G.file = null; g.setMode('nominal'); G.manual = man0; g.newRun(); return o;
  });
  console.log('career:', JSON.stringify(r)); const ck = (c, m) => { if (!c) fail('career: ' + m); };
  if (r.error) { fail('career: ' + r.error); return; }
  ck(r.modes === 'career,roam', 'the title offers career and free roam: ' + r.modes); ck(r.kept === 'roam career', 'the chosen mode is remembered: ' + r.kept); ck(r.files === 3, 'three empty files'); ck(r.posts === 13, `13 starting posts (${r.posts})`); ck(r.start === 'career briefing eps Robin report true true', 'day 1: ' + r.start); ck(r.pin && r.boss, 'your boss waits where the guide leads'); ck(r.talk && r.ring === 'boss' && r.report && r.order === 'asked' && r.ack && r.active, 'the first order, face to face'); ck(/Show me the way/.test(r.menu) && /Call /.test(r.menu), 'the J menu: ' + r.menu);
  ck(/^Saved/.test(r.saved) && r.card && r.same === 'yes' && r.phase === 'play', 'save and come back: ' + r.same); ck(r.ways === 4 && r.dead === 'decompression', 'four ways on from a death'); ck(r.woke === 'sickbay true null null', 'sickbay: ' + r.woke); ck(r.end && r.once && r.erased && r.title, 'the day ends, a file is erased on the second press');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) { let n = 0; const r = await careerTests((m) => { n++; console.error('FAIL ' + m); }); console.log('career: ' + (n ? `${n} FAILED` : 'ok'), JSON.stringify(r)); process.exit(n ? 1 : 0); }
