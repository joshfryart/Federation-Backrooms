// Free roam (js/roam.js, js/looks.js, js/whoscreen.js).   node tools/test-roam.mjs   or   node tools/test.mjs --only roam-unit,roam
//   roamTests(fail)          no browser: two hours of ship time where the player does nothing (missions finish, trouble comes and goes, the ship holds), picking
//                            work up and handing it back, your own work counts, taking over as someone else, looks and your own crew member
//   roamBrowser(page, fail)  the title's mode switch, both ways to choose who you are, the live picture, going aboard, the work menu, a job done, dying and carrying on
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function roamTests(fail) {
  const SH = await imp('js/ships.js'), C = await imp('js/crew.js'), K = await imp('js/clock.js'), S = await imp('js/sim.js'), GEN = await imp('js/gen.js'), RP = await imp('js/repair.js'), PH = await imp('js/phases.js'), A = await imp('js/alerts.js'), PC = await imp('js/pace.js'), RO = await imp('js/roam.js'), L = await imp('js/looks.js');
  const json = (f) => JSON.parse(readFileSync(join(ROOT, 'assets/data', f), 'utf8')), data = json('comms.json'), duties = json('duties.json'), ck = (c, m) => { if (!c) fail('roam: ' + m); return !!c; }, out = {};
  const world = (seed, ship) => {
    const roster = C.makeComplement(ship, seed), clock = new K.ShipClock({ seed }); clock.assign(roster); clock.setPace(1); const decks = GEN.genShip(ship, seed), plan = GEN.shipPlan(ship, seed, decks), sim = new S.CrewSim({ roster, clock, plan, data, seed, decks: ship.decks, lifts: decks.map(d => d.exit) });
    const player = roster.people[(seed * 7) % roster.people.length]; player.isPlayer = true; sim.setPlayer(player); const ss = new C.ShipState(ship, seed); ss.auto = false; for (const s of C.SYSTEMS) ss.repair(s.id);
    const alerts = new A.AlertState(), o = { roster, clock, sim, duties, shipState: ss, seed, mission: 'survey' }, duty = new RO.RoamDuty({ ...o, player }), phases = new PH.Phases({ shipState: ss, alerts, roster, duty, seed, roam: true });
    const rc = new RP.RepairCrew({ roster, sim, shipState: ss, clock, duties, decks, ship, seed, pace: PC.PACES.standard, phases, duty, player }), log = []; duty.on(e => log.push(e)); phases.on(e => log.push(e));
    const w = { o, roster, sim, ss, duty, phases, player, log, step(dt) { sim.tick(dt); clock.advance(dt); phases.tick(dt); ss.cascade(dt); rc.tick(dt); duty.phaseIndex = phases.index; duty.tick(dt); }, run(secs) { for (let t = 0; t < secs; t += 0.5) w.step(0.5); } }; return w;
  };
  // nobody plays: the crew finish missions, faults come and are repaired, and the ship neither falls apart nor stands still
  for (const [seed, ship] of [[1, SH.NOMINAL_SHIPS[0]], [2, SH.NOMINAL_SHIPS[1]]]) {
    const w = world(seed, ship), at = [0, 0, 0, 0, 0]; for (let t = 0; t < 7200; t += 0.5) { w.step(0.5); at[w.phases.index]++; }
    const c = w.duty.crew, n = (type) => w.log.filter(e => e.type === type).length; ck(c.stats.missions >= 4, `${ship.name}: the crew finish missions on their own (${c.stats.missions} in 2 h)`); ck(c.stats.rounds > 400, `rounds get done (${c.stats.rounds})`);
    ck(at[0] / 14400 > 0.1 && at[0] / 14400 < 0.9, `quiet spells and trouble both (${at})`); ck((at[3] + at[4]) / 14400 < 0.15, `a crisis is rare (${at})`); ck(n('consequence') > 5, 'things wear out'); ck(n('recover') > 1, 'and the crew get on top of it again'); ck(!n('end') && !w.phases.ended, 'the watch never ends');
    ck(!n('due') && !n('task') && !n('missed') && c.stats.mine === 0, 'nothing is ever due for the player'); out[ship.hull] = { missions: c.stats.missions, rounds: c.stats.rounds, phases: at.map(x => Math.round(x / 144)) };
  }
  // on duty is awake: no activity name of a working block reads as sleep ('restock' has 'rest' in it)
  for (const [b, B] of Object.entries(data.billets)) for (const x of B.day || []) if (x[0] < 8) ck(!RO.asleep(x[4]), `${b} counts as asleep during ${x[4]}`);
  // work you pick up
  { const w = world(3, SH.NOMINAL_SHIPS[0]), D = w.duty, c = D.crew; w.run(60); ck(!D.loops.length && !D.tasks.length && D.shiftLeft === Infinity && !D.firstTask(), 'an empty list of duties'); ck(D.own().every(o => o.own && o.src.billet === w.player.billet), 'your post\'s rounds are on offer');
    const o = D._loops().find(x => x.sys && x.room !== 'quarters'), k = D.pick(o); D.setPlace(1, 'lift'); ck(!D.perform(k.id, 'proper').ok, 'not from another room'); D.setPlace(1, o.room); c.ledger[o.sys] = 2; const r = D.perform(k.id, 'proper'); ck(r.ok, 'a picked round starts in its room');
    c.wear = {}; for (let t = 0; t < 200 && D.busy; t += 0.5) D._work(0.5); ck(!D.busy && !D.picked && Math.abs(c.ledger[o.sys] - 0.4) < 0.01 && c.stats.mine === 1, `your round takes wear off its system (${c.ledger[o.sys]})`);
    c.ledger[o.sys] = 1; D.pick(o); D.perform(D.picked.id, 'faked'); D._work(30); ck(c.ledger[o.sys] > 1.2, 'a faked round makes it worse');
    const m = D.missionWork()[0]; if (ck(m, 'the mission has work open')) { D.pick(m); ck(m.src.state === 'taken' && !c.open().includes(m.src), 'the crew leave it to you'); D.drop(); ck(m.src.state === 'open', 'handed back'); w.run(5); D.pick(m); D.setPlace(1, m.room); const b = c.progress().done; ck(D.doTask(D.picked.id).ok && c.progress().done === b + 1, 'your job counts for the mission'); }
    const p2 = w.roster.people.find(p => p !== w.player && p.billet !== w.player.billet), D2 = new RO.RoamDuty({ ...w.o, player: p2, crew: c }).inherit(D); D.placeOf = () => 'Bridge'; D.atJob = () => true; ck(new RO.RoamDuty({ ...w.o, player: p2, crew: c }).inherit(D).placeOf?.() === 'Bridge' && new RO.RoamDuty({ ...w.o, player: p2, crew: c }).inherit(D).atJob?.(), 'the next person keeps the room names and the job check'); ck(D2.crew === c && c.player === p2 && D2.stats.proper === D.stats.proper, 'someone else carries on in the same ship');
  }
  // the ship's own trouble goes down again
  { const w = world(5, SH.NOMINAL_SHIPS[0]), P = w.phases; P.roam = true; w.duty.crew.ledger = { computer: 40 }; P.tick(1); ck(P.index >= 3 && P.mode, 'worn out: a crisis'); w.duty.crew.ledger = {}; for (let i = 0; i < 400; i++) P.tick(1); ck(P.index === 0 && !P.mode && !P.alerts.has('yellow') && !P.alerts.has('red'), `and back to quiet (${P.phase}, ${P.mode})`); }
  // looks
  { let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 200; i++) { const l = L.randomLook(rnd); ck(L.LOOK_KEYS.every(k => L.optionsFor(k, l).some(x => x.key === l[k])), 'a random look is made of known parts'); }
    const l = L.cleanLook({ body: 'crew_m', cut: 'beehive', skin: 99, tall: 'tall' }); ck(l.cut === 'pomp' && l.skin === 5 && l.tall === 'tall' && l.build === 'average', 'unknown parts are replaced: ' + JSON.stringify(l)); ck(L.cleanCharacter(null).look.body, 'an empty save works');
    const st = new Map(), store = { getItem: (k) => st.get(k) ?? null, setItem: (k, v) => st.set(k, v) }, me = { given: 'Robin <b>', family: '', billet: 'cmo', look: L.randomLook(rnd) }; L.saveCharacter(me, store); const back = L.readCharacter(store); ck(back.given === 'Robin b' && back.family === 'Roy' && back.billet === 'cmo' && back.look.cut === me.look.cut, 'your person is kept: ' + JSON.stringify(back)); st.set('fb_own_crew', '{bad'); ck(L.readCharacter(store) === null, 'a broken save is ignored');
    const r = C.makeComplement(SH.NOMINAL_SHIPS[0], 4), n = r.people.length, was = r.people.find(p => p.billet === 'cmo'), p = L.putAboard(r, back); ck(p === was && r.people.length === n && p.full.endsWith('Robin b Roy') && p.body === back.look.body && p.look && p.voice && p.reportsTo === was.reportsTo, 'your person takes over the post');
    { const q = C.makeComplement(SH.NOMINAL_SHIPS[0], 4), other = q.people.find(x => x.billet === 'cook'), old = q.people.find(x => x.billet === 'cmo').family, me = L.putAboard(q, { ...back, billet: 'cmo', family: other.family }); ck(q.people.filter(x => x.family === me.family).length === 1 && other.family === old && other.short.endsWith(old), 'you are the only one aboard with your last name'); }
    for (const b of L.POSTS) for (const ship of SH.NOMINAL_SHIPS) ck(L.putAboard(C.makeComplement(ship, 4), { ...back, billet: b.key })?.billet === b.key, `${b.key} exists on ${ship.name}`); }
  return out;
}

export async function roamBrowser(page, fail) {
  const r = await page.evaluate(async () => {
    const g = __game, G = g.G, o = {}, $ = (q) => document.querySelector(q), wait = (ms) => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 20000) => { const t0 = performance.now(); while (!f() && performance.now() - t0 < ms) await wait(50); return !!f(); };
    const man0 = G.manual, fs = G.forceShip; G.forceShip = null; G.forceSeed = 4242; g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); G.phase = 'title'; $('#title').classList.add('show');
    let own0 = null; try { own0 = localStorage.getItem('fb_own_crew'); } catch { /* none */ }
    $('#modesel [data-mode=roam]').click(); o.hidden = ['pacesel', 'rolesel'].every(id => $('#' + id).hidden) && getComputedStyle($('#pacesel')).display === 'none'; o.begin = $('#begin').textContent;
    $('#begin').click(); const W = G.who; o.open = $('#who').classList.contains('show') && W.isOpen; o.first = W.state.pick?.full; W.state.pick = W.state.crew.people.find(p => p.billet === 'co'); W.repaint();   // always the same person: how much of the picture someone fills differs a lot
    o.drawn = await until(() => { W.view.draw(0.03); return W.view.person; });
    const cv = $('#whopic'), px = () => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 40) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 40) n++; return n / (d.length / 40); }; W.view.snap(); W.view.draw(0.03); o.filled = px(); o.size = cv.width + 'x' + cv.height;
    const shown = W.state.pick.full; $('[data-do=another]').click(); o.other = W.state.pick?.full !== shown && $('#whobody').textContent.includes(W.state.pick.family);
    $('[data-tab=own]').click(); const nm = $('#whogiven'); nm.value = 'Robin'; nm.dispatchEvent(new Event('input', { bubbles: true })); $('#whofamily').value = 'Vale'; $('#whofamily').dispatchEvent(new Event('input', { bubbles: true })); const post = $('#whopost'); post.value = 'cmo'; post.dispatchEvent(new Event('change', { bubbles: true })); o.posts = post.options.length;
    const click = (k, v) => $(`#whobody [data-k=${k}][data-v="${v}"]`).click(); $('[data-sec=body]').click(); click('body', 'crew_f'); click('skin', 3); $('[data-sec=hair]').click(); click('cut', 'beehive'); click('dye', 1); click('dyeAs', 'all'); $('[data-sec=face]').click(); click('nose', 'hook'); $('[data-sec=wear]').click(); click('glasses', 'cat');
    W.view.draw(0.03); const cut = []; W.view.person?.traverse(x => { if (x.isMesh) cut.push(x.name); }); o.shell = cut.includes('hairshell'); const who = []; W.view.person?.traverse(x => { if (x.userData.who) who.push(x.userData.who.nose); }); o.nose = who[0];
    // aboard (newRun directly, as the other sections: the loading screen has its own checks)
    G.roam = { seed: 4242, kind: 'own', character: structuredClone(W.state.own) }; W.close(); g.newRun(); await wait(200); G.phase = 'play'; const D = G.duty;
    o.me = `${G.player.full}|${G.player.billet}|${G.player.look?.cut}|${G.player.body}`; o.roam = !!D.roam && !G.voyage && !G.coach && G.phases.roam; o.none = !D.loops.length && !D.tasks.length; G.manual = true;
    for (let i = 0; i < 400; i++) g.advance(0.05); g.G.nav.t = 0; for (let i = 0; i < 10; i++) G.nav.frame(0.05); { const c = $('#nv-compass'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; o.compass = d.some((v, i) => i % 4 === 3 && v > 0) && G.nav.on(); } G.hud2.renderBoard(); o.hud = $('#bd-board').textContent; o.crewBusy = D.crew.stats.rounds + D.crew.doing.size > 0;
    G.hud2.toggleBoard(); o.menu = [...document.querySelectorAll('#bd-menu .o')].map(e => e.textContent); o.board = G.hud2.boardOpen; const at = (re) => [...document.querySelectorAll('#bd-menu .o')].findIndex(e => re.test(e.textContent)); G.hud2.choose(at(/Where the ship|Help with/)); o.second = document.querySelectorAll('#bd-menu .o').length; G.hud2.closeMenu();
    const of = D.own()[0]; D.pick(of); const res = g.goJob(D.picked); o.go = res.ok && (res.routed || res.sites || res.game || res.hands); G.hands?.close?.(); G.sites?.cancel?.('test'); G.jobgame?.active && G.jobgame.cancel?.(); D.setPlace(1, of.room); D.busy = null; if (!D.picked) D.pick(of); const pr = D.perform(D.picked.id, 'proper'); o.start = pr.ok; const mine = D.crew.stats.mine; for (let t = 0; t < 200 && D.busy; t += 0.5) D._work(0.5); o.mine = D.crew.stats.mine - mine; G.clearJobGo();
    const saves = JSON.stringify(g.SAVE.ship?.(G.ship.hull) || null); g.recordRun({ cause: 'x' }); o.noSave = saves === JSON.stringify(g.SAVE.ship?.(G.ship.hull) || null);
    G.hp = 0; g.nomDie('a test'); o.dead = G.phase === 'nomdead' && $('#bd-end').textContent.includes('Mission') && !/score|duties \d/.test($('#bd-end').textContent); const crew = D.crew; $('#bd-end button').click(); o.next = G.phase === 'play' && G.duty !== D && G.duty.crew === crew && G.player.full !== 'Robin';
    o.leave = !$('#leavebtn').hidden; $('#leavebtn').click(); o.title = G.phase === 'title' && $('#title').classList.contains('show');
    $('#modesel [data-mode=career]').click(); o.back = $('#pacesel').hidden && $('#shipsel').hidden && $('#begin').textContent === 'Choose a file' && !$('#modesel [data-mode=nominal]'); g.setMode('nominal'); G.carry = { name: 'cup of coffee', real: 'cup' }; g.newRun(); o.empty = !G.carry; await wait(200); o.normal = !G.duty.roam && G.duty.loops.length > 0 && $('#leavebtn').hidden;
    try { if (own0) localStorage.setItem('fb_own_crew', own0); else localStorage.removeItem('fb_own_crew'); localStorage.removeItem('fb_mode'); } catch { /* none */ } G.roam = null; G.manual = man0; G.forceShip = fs; G.phase = 'play'; return o;
  });
  console.log('roam:', JSON.stringify(r)); const ck = (c, m) => { if (!c) fail('roam: ' + m); };
  ck(r.hidden && r.begin === 'Choose who you are', `the title in free roam (${r.begin})`); ck(r.open && r.first && r.other, 'a random crew member, and another'); ck(r.drawn && r.filled > 0.03 && r.filled < 0.9, `the picture shows a person (${r.filled})`); ck(r.posts > 30, `positions to pick (${r.posts})`); ck(r.shell && r.nose === 'hook', `the look is worn (${r.nose})`);
  ck(r.compass, 'the compass and the guide work in free roam'); ck(/Robin Vale\|cmo\|beehive\|crew_f/.test(r.me), `your person is aboard (${r.me})`); ck(r.roam && r.none, 'no duties, no voyage, no training'); ck(/jobs done/.test(r.hud) && r.crewBusy, `the crew work (${r.hud})`); ck(!r.board && r.menu.length >= 5 && r.second > 0, `the work menu (${r.menu})`);
  ck(r.go && r.start && r.mine === 1, 'work you pick up gets done'); ck(r.noSave, 'nothing is saved to the voyage'); ck(r.dead && r.next, 'dying: carry on as someone else, same ship'); ck(r.leave && r.title, 'leave from the pause menu'); ck(r.empty, 'a new run starts with empty hands'); ck(r.back && r.normal, 'Systems Nominal is unchanged');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) { const errs = []; const r = await roamTests(m => errs.push(m)); console.log(errs.length ? errs.join('\n') : 'roam OK ' + JSON.stringify(r)); process.exit(errs.length ? 1 : 0); }
