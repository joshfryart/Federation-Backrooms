// Headless test suite:  node tools/test.mjs [--node | --gate] [--only a,b] [--seed N] [--ship i] [--list]   (needs `playwright` + its Chromium (new headless, `npx playwright install chromium`); starts its own static server)
//   full (default)  every section: node-only checks, then the browser sections page by page (one live page at a time), then the seed-set smoke
//   --node          the node-only sections only (no browser is launched; CI's node job)
//   --gate          the node-only sections + one browser smoke (load, newRun, 300 test-clock frames, lift one deck down, one high-quality render); target < 2 min
//   --only a,b      just these sections (names: --list); a browser section runs on a fresh page of its kind
//   --seed N        Math.random seed for every page (env TEST_SEED; default 1); each browser section re-seeds from (N, its name) before it runs,
//                   so `--only <section> --seed N` replays the section with the same random draws as in a full run
//   --ship i        pin G.forceShip to SHIPS[i] for the whole run (sections that pick a ship themselves are overridden)
// Pages run on the test clock: G.manual = true stops main.js frame() from stepping or drawing the world; sections tick with __game.step / __game.advance
// (game timers run on that clock too; env TEST_REALTIME=1 brings back the wall-clock loop for comparison).
// ?test=1 gives a cheap renderer (no antialias / shadow maps, pixel ratio 1) and no background portrait rendering (js/menus.js).
// A FAIL prints ship / run seed / deck and a replay line. Each section prints its wall time and JS heap.
// Sections (in order): node unit suites (tools/test-*.mjs), room props, generator, ship decks, inventory rooms, fault cascade, crew voices, pace presets;
//   nominal page: Systems Nominal ship / turbolift / billet / duty / NPC walking / equipment / handhelds / doors, voices speech, NPC lift riders;
//   voices.html; nominal page 3: nav HUD, NPC walking, comms HUD, UI, talk, combat, wiring, job mini-games, pace / crew repair / shift end; smoke on the seed set (tools/seed-scan.mjs).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : (argv[i + 1] ?? d); };
const SEED = +(arg('seed', process.env.TEST_SEED ?? 1)) >>> 0, SHIP = arg('ship', null) == null ? null : +arg('ship'), GATE = argv.includes('--gate'), NODE = argv.includes('--node'), ONLY = arg('only', null) ? String(arg('only')).split(',') : null;
// seed set for the full run's smoke (tools/seed-scan.mjs: smallest deck, a ring / twin hull, a large hull): [ship index, run seed]
const SEED_SET = [[3, 56], [4, 2], [2, 7]];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.exr': 'application/octet-stream', '.css': 'text/css', '.json': 'application/json' };
let errors = [], failed = false, cur = '', curPage = null, ctx = {};
const replay = (name) => `node tools/test.mjs --only ${name} --seed ${SEED}${SHIP != null ? ' --ship ' + SHIP : ''}`;
const where = () => `  ship=${ctx.ship ?? '-'} seed=${ctx.runSeed ?? '-'} (--seed ${SEED}) deck=${ctx.deck ?? '-'}   replay: ${replay(cur)}`;
let secFails = 0; const fail = (m) => { failed = true; secFails++; console.log('FAIL', m); if (!curPage) console.log(where()); };   // browser sections: the ship / seed / deck line follows once the section has ended (the page state it failed in)
const sections = [], S = (name, page, fn) => sections.push({ name, page, fn });   // page: null = node only

// ---- node-only sections ----
import { unitTests as commsUnit, hudTests as commsHud } from './test-comms.mjs';   // alerts / comm bus / bridge model / HUD (tools/test-comms.mjs)
import { simTests } from './test-sim.mjs';
import { walkTests, walkBrowser } from './test-walk.mjs';   // NPC walking between schedule blocks: sim.bodies, lift, sealed doors, friends (tools/test-walk.mjs)
import { dutyTests } from './test-duty.mjs';
import { socialTests } from './test-social.mjs';   // social tracker + sim/duty hooks (tools/test-social.mjs)
import { gaitTests } from './test-gait.mjs';
import { movementTests } from './test-movement.mjs';
import { equipmentTests } from './test-equipment.mjs';   // equipment motions / carry items (tools/test-equipment.mjs)
import { roleTests } from './test-role.mjs';   // role choice: URL > storage > random (tools/test-role.mjs)
import { careerTests, careerBrowser } from './test-career.mjs';   // career: the files, orders, saving anywhere, death (tools/test-career.mjs)
import { roamTests, roamBrowser } from './test-roam.mjs';   // free roam: the crew's own work, picking work up, the character builder (tools/test-roam.mjs)
import { repairTests } from './test-repair.mjs';   // NPC repair response, sim priorities, pace, speech etiquette (tools/test-repair.mjs)
import { handheldTests } from './test-handhelds.mjs';   // handheld job equipment / improvised weapons (tools/test-handhelds.mjs)
import { navTests, navBrowser } from './test-nav.mjs';   // routing / cross-deck plans / pins + nav HUD (tools/test-nav.mjs)
import { uiTests, uiBrowser } from './test-ui.mjs';   // UI layer stack / Esc / pointer lock, wheel maths, toasts, icons (tools/test-ui.mjs)
import { talkTests, talkBrowser } from './test-talk.mjs';   // conversation close-up: state machine, framing, pause rules, intents (tools/test-talk.mjs)
import { combatTests, combatBrowser } from './test-combat.mjs';   // grapple + melee rules / bodies / security (tools/test-combat.mjs)
import { wiringTests, wiringBrowser } from './test-wiring.mjs';   // art wiring pass: system hosts, art carts, wear glue, animations, stretcher, icons (tools/test-wiring.mjs)
import { padBrowser } from './test-gamepad.mjs';   // gamepad: mocked navigator.getGamepads (tools/test-gamepad.mjs)
import { handsTests, planTests, handsBrowser } from './test-hands.mjs';   // jobs done by hand in the close-up (docs/hands.md)
import { coachBrowser } from './test-coach.mjs';   // first-shift training by finger, mouse and pad
import { jobgameTests, jobgameBrowser, jobsiteBrowser, jobmoduleBrowser } from './test-jobgames.mjs';   // job mini-games + first-use tool instructions (tools/test-jobgames.mjs)
import { saveTests, saveBrowser } from './test-save.mjs';   // versioned save, boards, export/import/reset (tools/test-save.mjs)
import { conduitTests } from './test-conduit.mjs';   // the console look: room colours, key names on a phone, duty stops, list form of the talk choices
import { touchTests, touchBrowser } from './test-touch.mjs';   // touch / mobile controls: stick, look drag, buttons, mini-game + room job by touch (tools/test-touch.mjs)
import { lodTests } from './test-lod.mjs';
import { eventsTests } from './test-events.mjs';   // ship events: storms, breaches, outbreaks, cascades, hails, drills (js/events.js)
import { awayTests } from './test-away.mjs';
import { voyageTests } from './test-voyage.mjs';
import { trafficTests } from './test-traffic.mjs';   // other ships: traders, science ships, distress calls, raiders (js/traffic.js)
import { soundTests } from './test-sound.mjs';   // music bars, mixer settings (js/music.js, js/save.js)   // voyage and career (js/voyage.js)   // away teams, sites, tractor beam (js/away.js)
import { researchTests } from './test-research.mjs';   // research missions + the mission board (js/research.js, tools/test-research.mjs)   // crowd LOD simplifier + distance hysteresis (js/meshlod.js, tools/test-lod.mjs)
import { installHelpers } from './test-helpers.mjs';   // in-page __T helpers: standNear / openSideOf / nearestProp / farFrom / clearSite / quiet / arena (tools/test-helpers.mjs)
for (const [n, f] of [['comms', commsUnit], ['sim', simTests], ['walk-unit', walkTests], ['duty', dutyTests], ['social', socialTests], ['gait', gaitTests], ['movement', movementTests],
  ['hands-unit', async (f) => { handsTests(f); await planTests(f); }], ['equipment-unit', equipmentTests], ['repair-unit', repairTests], ['roam-unit', roamTests], ['career-unit', careerTests], ['role', roleTests], ['handhelds-unit', handheldTests], ['nav-unit', navTests], ['ui-unit', uiTests], ['conduit-unit', conduitTests], ['talk-unit', talkTests], ['combat-unit', combatTests], ['wiring-unit', wiringTests], ['jobgames-unit', jobgameTests], ['save-unit', saveTests], ['touch-unit', touchTests], ['crowd-lod', lodTests], ['research', researchTests], ['events', eventsTests], ['away', awayTests], ['voyage', voyageTests], ['sound', soundTests], ['traffic', trafficTests]]) S(n, null, () => f(fail));

// room layouts with the art-batch props (js/gen.js, docs/propart-integration.md): each room type gets its new furniture often enough, props stay reachable
S('room-props', null, async () => {
  const { generate, genShip } = await import(new URL('../js/gen.js', import.meta.url)), { SHIPS, deckOptions } = await import(new URL('../js/ships.js', import.meta.url));
  const WANT = { bridge: ['helm'], engineering: ['reactorstation', 'fieldgen'], shuttlebay: ['baycontrol'], transporter: ['beampedestal'], holodeck: ['holodesk'], brig: ['secdesk'], sickbay: ['nursestation'],
    mess: ['range', 'servery'], lounge: ['bar'], plant: ['pumpskid', 'heatexch', 'scrubber'], workshop: ['fabricator'], morgue: ['autopsy_table'], quarters: ['desk'] };
  // batches 5-11 (docs/propart-integration.md "Batches 5-11"): the set each room should usually get
  Object.assign(WANT, { bridge: [...WANT.bridge, 'navstation', 'opsstation'], engineering: [...WANT.engineering, 'plottable'], shuttlebay: [...WANT.shuttlebay, 'workpod', 'maint_stand'],
    arboretum: ['growbed', 'nutrient_tanks', 'tree'], lab: ['charttable', 'spectrometer'], armory: ['issuecounter'], gym: ['sparring_set', 'dumbbell_rack'], laundry: ['dryer'], lounge: [...WANT.lounge, 'arcade'],
    readyroom: ['briefing_table'], datacore: ['commsstation'], workshop: [...WANT.workshop, 'drill_press'], airlock: ['airlock_doors'] });
  const rooms = {}, has = {}, D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]; let levels = 0, stranded = 0, big5 = 0, big5full = 0, exitInRoom = 0;
  const BIGSET = { lab: ['charttable', 'spectrometer', 'fumehood', 'sensorstation'], shuttlebay: ['workpod', 'maint_stand'], gym: ['sparring_set', 'dumbbell_rack', 'exercise_bike', 'rower'], lounge: ['bar', 'pool_table', 'card_table', 'arcade'], datacore: ['relayrack', 'commsstation'], workshop: ['knee_mill', 'drill_press'] }, bigN = {}, bigFull = {};   // 5x5+ rooms get the batch 5-11 set
  for (let i = 0; i < 320; i++) {
    const ship = SHIPS[i % SHIPS.length], sd = i % ship.decks, d = generate(sd, i * 4057 + 17, deckOptions(ship, sd, { require: i % 2 === 0 })); levels++;
    const W = d.W, seen = new Uint8Array(W * d.H), q = [d.start]; seen[d.start[0] + d.start[1] * W] = 1;
    while (q.length) { const [x, y] = q.pop(); for (const [a, b] of D4) { const nx = x + a, ny = y + b; if (nx < 0 || ny < 0 || nx >= W || ny >= d.H || seen[nx + ny * W] || d.grid[ny][nx] !== 0) continue; seen[nx + ny * W] = 1; q.push([nx, ny]); } }
    if (d.room[d.exit[1]][d.exit[0]]) exitInRoom++;
    for (const r of d.rooms) {
      rooms[r.type] = (rooms[r.type] || 0) + 1; const inR = d.props.filter(p => p.tx >= r.x && p.tx < r.x + r.w && p.ty >= r.y && p.ty < r.y + r.h);
      for (const k of new Set(inR.map(p => p.kind))) has[r.type + '/' + k] = (has[r.type + '/' + k] || 0) + 1;
      for (const p of inR) if (p.wall && !D4.some(([a, b]) => seen[p.tx + a + (p.ty + b) * W])) stranded++;   // wall-placed props always keep a reachable side
      if (BIGSET[r.type] && r.w >= 5 && r.h >= 5) { bigN[r.type] = (bigN[r.type] || 0) + 1; if (BIGSET[r.type].every(k => inR.some(p => p.kind === k))) bigFull[r.type] = (bigFull[r.type] || 0) + 1; }
      if (r.type === 'sickbay' && r.w >= 5 && r.h >= 5) { big5++; if (['surgical_table', 'exam_couch', 'steriliser', 'med_dispenser'].every(k => inR.some(p => p.kind === k))) big5full++; }
    }
  }
  const low = []; for (const [room, ks] of Object.entries(WANT)) for (const k of ks) { const n = rooms[room] || 0, h = has[room + '/' + k] || 0; if (n >= 4 && h < n * (room === 'plant' ? 0.25 : 0.6)) low.push(`${room}/${k} ${h}/${n}`); }
  const bigLow = Object.keys(bigN).filter(t => (bigFull[t] || 0) < bigN[t] * 0.9).map(t => `${t} ${bigFull[t] || 0}/${bigN[t]}`);
  console.log(`room props: ${levels} levels, ${Object.keys(has).length} room/prop pairs, wall props stranded ${stranded}, big sickbays with the medical set ${big5full}/${big5}, big rooms with their set ${Object.keys(bigN).map(t => t + ' ' + (bigFull[t] || 0) + '/' + bigN[t]).join(' ')}, lift in a room ${exitInRoom}${low.length ? ', too rare: ' + low.join('; ') : ''}${bigLow.length ? ', big rooms short: ' + bigLow.join('; ') : ''}`);
  if (low.length || stranded || exitInRoom || big5full < big5 || bigLow.length) fail('room props');
});
const GEN = await imp('js/gen.js'), SHIPSM = await imp('js/ships.js'), TUBEM = await imp('js/tube.js');
S('generator', null, async () => {   // every chip and the exit are reachable on decks 0-11 x 25 seeds (js/gen.js in node)
const gen = (() => {
  const { generate } = GEN, { SHIPS, deckOptions } = SHIPSM; const bad = []; let masked = 0, minOpen = 1e9; let n = 0, tubes = 0, withTubes = 0, ladders = 0, bigRooms = 0, bends = 0, bendLadders = 0, twoBends = 0, junctions = 0, xJunctions = 0;
  for (let deck = 0; deck < 12; deck++) for (let seed = 1; seed <= 25; seed++) {
    const ship = SHIPS[(deck + seed) % SHIPS.length], sd = Math.round(Math.min(deck, 7) / 7 * (ship.decks - 1)); const d = generate(deck, seed * 7919 + deck, deckOptions(ship, sd)); n++;
    const wallCount = d.grid.reduce((a, r) => a + r.reduce((b, c) => b + (c === 1 ? 1 : 0), 0), 0); if (d.W > 2 * Math.min(6 + Math.floor(deck * 0.7), 11) + 1) masked++; minOpen = Math.min(minOpen, d.openTiles.length);
    const W = d.W, H = d.H, seen = new Uint8Array(W * H), q = [d.start]; if (d.chips.length < 2) bad.push(`deck ${deck} seed ${seed}: only ${d.chips.length} chips`); seen[d.start[0] + d.start[1] * W] = 1;
    while (q.length) { const [x, y] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + a, ny = y + b; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen[nx + ny * W] || d.grid[ny][nx] !== 0 || !TUBEM.tubeStep(d, x + y * W, nx + ny * W, a, b)) continue; seen[nx + ny * W] = 1; q.push([nx, ny]); } }   // tubes are entered / left only through their open ends
    // the exit tile itself may be a special tile; accept it if a neighbour is reachable
    const ok = ([x, y]) => seen[x + y * W] || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen[x + a + (y + b) * W]);
    if (!d.chips.every(ok) || !ok(d.exit)) bad.push(`deck ${deck} seed ${seed}`);
    // every tube is a chain a -> tiles -> b of open tiles: contiguous, consistent per-tile axis / bend data, at most one 90-degree bend (never a ladder shaft), both mouths open non-tube tiles,
    // and the open-edge rule lets you walk it end to end but never leave it sideways
    for (const t of d.tubes) {
      const where = `deck ${deck} seed ${seed} tube ${t.a}->${t.b}`, chain = [t.a, ...t.tiles, t.b], id = ([x, y]) => x + y * W; let turns = 0;
      if (t.branch) { if (t.tiles.length < 1 || d.tubeAxis[id(t.a)] !== 'xy' || !(d.tubeBend[id(t.a)]?.length >= 3) || d.tubeAxis[id(t.b)] || d.grid[t.b[1]][t.b[0]] !== 0 || t.ladder !== -1 || t.bends.length) bad.push(where + ': a branch starts at a three-way junction tile and ends on an open non-tube tile'); junctions++; if (d.tubeBend[id(t.a)]?.length === 4) xJunctions++; }
      else if (t.tiles.length < 1 || d.tubeAxis[id(t.a)] || d.tubeAxis[id(t.b)] || d.grid[t.a[1]][t.a[0]] !== 0 || d.grid[t.b[1]][t.b[0]] !== 0) bad.push(where + ': mouths must be open non-tube tiles');
      for (let i = 1; i < chain.length; i++) { const [dx, dy] = [chain[i][0] - chain[i - 1][0], chain[i][1] - chain[i - 1][1]]; if (Math.abs(dx) + Math.abs(dy) !== 1) { bad.push(where + ': not contiguous'); break; } if (!TUBEM.tubeStep(d, id(chain[i - 1]), id(chain[i]), dx, dy) || !TUBEM.tubeStep(d, id(chain[i]), id(chain[i - 1]), -dx, -dy)) bad.push(where + `: mouth chain blocked at step ${i}`); }
      t.tiles.forEach((tl, i) => {
        const k = id(tl), pv = chain[i], nx = chain[i + 2], din = [tl[0] - pv[0], tl[1] - pv[1]], dout = [nx[0] - tl[0], nx[1] - tl[1]], straight = din[0] === dout[0] && din[1] === dout[1], ax = d.tubeAxis[k];
        if (d.grid[tl[1]][tl[0]] !== 0 || d.room[tl[1]][tl[0]] !== 'jefferies' || !d.tubeLevel[k]) bad.push(where + ': tile not a jefferies tile');
        const jn = ax === 'xy' && d.tubeBend[k]?.length >= 3;   // a T junction on this tube: the chain's two directions plus the branch
        if (jn) { if (!straight || !d.tubeBend[k].some(([a2, b2]) => a2 === -din[0] && b2 === -din[1]) || !d.tubeBend[k].some(([a2, b2]) => a2 === dout[0] && b2 === dout[1])) bad.push(where + `: junction tile ${i} does not carry the chain directions`); }
        else if (straight ? ax !== (din[0] ? 'x' : 'y') : (ax !== 'xy' || JSON.stringify(d.tubeBend[k]) !== JSON.stringify([[-din[0], -din[1]], dout]))) bad.push(where + `: tile ${i} axis ${ax} does not match its neighbours`);
        if (!straight) { turns++; if (!(t.bends || []).includes(i)) bad.push(where + ': t.bends index'); if (d.tubeLevel[k] === 'lad') bad.push(where + ': ladder on the bend'); }
        // sealed sides: every neighbour that is not the previous / next tile of the chain must be unreachable from this tile
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [tl[0] + a, tl[1] + b]; if ((n[0] === pv[0] && n[1] === pv[1]) || (n[0] === nx[0] && n[1] === nx[1]) || (jn && d.tubeBend[k].some(([a2, b2]) => a2 === a && b2 === b))) continue; if (d.grid[n[1]]?.[n[0]] === 0 && TUBEM.tubeStep(d, k, id(n), a, b)) bad.push(where + `: tile ${i} leaks sideways to ${n}`); }
      });
      if (turns > 2) bad.push(where + ': more than two bends'); if ((t.bend >= 0) !== (turns >= 1) || (t.bends || []).length !== turns) bad.push(where + ': t.bend flag'); if (turns === 2) twoBends++;
      const lv = t.tiles.map(tl => d.tubeLevel[id(tl)]).join(' '); if (!/^lo( lo)*( lad( up)+)?$/.test(lv)) bad.push(where + ': level order ' + lv);
      if (turns) { bends++; if (t.ladder > 0) bendLadders++; }
    }
    tubes += d.tubes.length; if (d.tubes.length) withTubes++; ladders += d.tubes.filter(t => t.ladder > 0).length; bigRooms += d.rooms.filter(r => r.big).length;
  }
  return { n, bad, tubes, withTubes, ladders, bigRooms, masked, minOpen, bends, bendLadders, twoBends, junctions, xJunctions };
})();
console.log(`generator: ${gen.n} levels, ${gen.bad.length} unreachable, ${gen.tubes} Jiffy tubes on ${gen.withTubes} levels (${gen.ladders} with ladders, ${gen.bends} with a bend (${gen.twoBends} with two), ${gen.junctions} junction branches (${gen.xJunctions} on X junctions), ${gen.bendLadders} bent + laddered), ${gen.bigRooms} large rooms, ${gen.masked} hull-shaped decks, smallest deck ${gen.minOpen} open tiles`); if (gen.withTubes < gen.n * 0.5) fail('too few tubes'); if (gen.bends < gen.tubes * 0.15) fail('too few bent tubes'); if (gen.bad.length) fail('generator: ' + gen.bad.slice(0, 5).join('; '));
{ // tall rooms: catwalks and atria generate, everything still reachable
  const { generate: gen2 } = await import('../js/gen.js'); let n = 0, bad = 0, catwalks = 0, atria = 0;
  for (let d = 2; d < 11; d++) for (let s = 1; s <= 40; s++) { const g = gen2(d, s * 31, { weights: { atrium: 2, lounge: 3, lab: 3, quarters: 3, cargo: 2, engineering: 2, shuttlebay: 2 } }); n++; catwalks += g.props.filter(p => p.kind === 'catwalk').length; atria += g.rooms.filter(r => r.type === 'atrium').length;
    if (g.chips.some(c => !(g.dist[(c.x ?? c[0]) + (c.y ?? c[1]) * g.W] >= 0))) bad++; }
  console.log(`tall rooms: ${n} decks, ${catwalks} catwalks, ${atria} atria, ${bad} with unreachable chips`); if (bad || !catwalks || !atria) fail('tall rooms');
}
{ // catwalk ship ladders (js/rooms/_tall.js): beside their module on the same wall, pulled to the deck's end, foot pointing away, room still walkable
  const { generate: gen3 } = await import('../js/gen.js'); const { isTall, LADDER_PULL } = await import('../js/rooms/_tall.js'); let n = 0, rooms = 0, lads = 0, bad = [];
  for (let d = 1; d < 9; d++) for (let s = 1; s <= 30; s++) { const g = gen3(d, s * 37, { weights: { atrium: 3, cargo: 2, engineering: 2, shuttlebay: 2 } }); n++;
    rooms += g.rooms.filter(isTall).length;
    for (const p of g.props.filter(q => q.kind === 'ship_ladder' && q.cw)) { lads++;
      const c = g.props.find(q => q.kind === 'catwalk' && q.tx === p.cw[0] && q.ty === p.cw[1]), ax = p.tx - p.cw[0], ay = p.ty - p.cw[1], room = g.rooms.find(r => p.tx >= r.x && p.tx < r.x + r.w && p.ty >= r.y && p.ty < r.y + r.h);
      if (!c || Math.abs(ax) + Math.abs(ay) !== 1) bad.push(`d${d} s${s}: ladder ${p.tx},${p.ty} not beside its catwalk`);
      else if (Math.abs(Math.sin(p.rot) - ax) > 1e-6 || Math.abs(Math.cos(p.rot) - ay) > 1e-6) bad.push(`d${d} s${s}: ladder foot does not point away from the catwalk`);
      else if (Math.abs(p.off[0] + ax * LADDER_PULL) > 1e-9 || Math.abs(p.off[1] + ay * LADDER_PULL) > 1e-9) bad.push(`d${d} s${s}: ladder offset ${p.off}`);
      else if (Math.abs(Math.cos(c.rot) * ax - Math.sin(c.rot) * ay) < 0.99) bad.push(`d${d} s${s}: ladder at the catwalk's railed side, not its end`);   // catwalk +x (its long axis, open ends) = (cos rot, -sin rot) in (x, z)
      else if (!room || !isTall(room)) bad.push(`d${d} s${s}: ladder outside a tall room`);
      if (g.rooms.filter(r => isTall(r) && p.tx >= r.x && p.tx < r.x + r.w && p.ty >= r.y && p.ty < r.y + r.h).length !== 1) bad.push(`d${d} s${s}: ladder room`);
    }
    if (g.chips.some(c => !(g.dist[(c.x ?? c[0]) + (c.y ?? c[1]) * g.W] >= 0))) bad.push(`d${d} s${s}: unreachable chip`);
    for (const r of g.rooms.filter(isTall)) if (g.props.filter(q => q.kind === 'ship_ladder' && q.cw && q.tx >= r.x && q.tx < r.x + r.w && q.ty >= r.y && q.ty < r.y + r.h).length > 1) bad.push(`d${d} s${s}: more than one catwalk ladder in a room`);
  }
  console.log(`catwalk ladders: ${lads} on ${n} decks (${rooms} tall rooms)`); if (!lads || bad.length) fail('catwalk ladders: ' + (bad.slice(0, 4).join('; ') || 'none placed'));
}
});
S('ship-decks', null, async () => {   // every deck of every ship generates, ship-level rooms exist per shipPlan (js/gen.js in node)
const shipTest = (() => {
  const { SHIPS } = SHIPSM, { genShip, shipPlan } = GEN;
  const NEED = ['bridge', 'readyroom', 'engineering', 'sickbay', 'mess', 'lounge', 'gym', 'holodeck', 'lab', 'quarters', 'shuttlebay', 'cargo', 'transporter', 'armory', 'brig', 'datacore', 'arboretum', 'stores'];
  const bad = [], dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]]; let decks = 0;
  for (const ship of [...SHIPS, ...SHIPSM.NOMINAL_SHIPS]) for (const seed of [0, 1, 2, 3, 4, 5]) {
    const ds = genShip(ship, seed), plan = shipPlan(ship, seed, ds); decks += ds.length;
    if (ds.length !== ship.decks) bad.push(`${ship.name}: ${ds.length} decks`);
    for (const t of NEED) if (!plan[t]) bad.push(`${ship.name}/${seed}: no ${t}`); else for (const r of plan[t]) if (ds[r.deck].room[r.ty][r.tx] !== t) bad.push(`${ship.name}/${seed}: ${t} not at ${r.deck},${r.tx},${r.ty}`);
    if (plan.bridge?.[0].deck !== 0 || plan.readyroom?.[0].deck !== 0) bad.push(`${ship.name}/${seed}: bridge/ready room not on the Command deck`);
    if ((plan.quarters || []).length < 3) bad.push(`${ship.name}/${seed}: few quarters`);
    if (!ds.some(d => d.props.some(p => p.kind === 'warpcore'))) bad.push(`${ship.name}/${seed}: no warp core`);
    ds.forEach((d, i) => { if (!d.exitBlocks) bad.push(`${ship.name}/${seed}/${i}: lift is not a dead-end car`); });
  }
  for (const SJ of SHIPSM.NOMINAL_SHIPS) { // Systems Nominal's ships (USF Saint John, USF Fredericton): the same decks every run, exactly the rooms its plan lists, deck by deck
    const key = (ds) => JSON.stringify(ds.map(d => [d.rooms, d.exit])), a = genShip(SJ, 1), b = genShip(SJ, 4242);
    if (key(a) !== key(b)) bad.push(`${SJ.name}: layout changes with the run seed`);
    a.forEach((d, i) => { const got = d.rooms.filter(r => r.type !== 'jefferies').map(r => r.type).sort().join(), want = SJ.plan[i].slice().sort().join(); if (got !== want) bad.push(`${SJ.name} D${i + 1}: rooms ${got} != plan ${want}`); });
  }
  return { decks, bad };
})();
console.log(`ship decks: ${shipTest.decks} generated, ${shipTest.bad.length} problems`); if (shipTest.bad.length) fail('ship decks: ' + shipTest.bad.slice(0, 6).join('; '));
});
S('inventory-rooms', null, async () => {   // the new room types turn up across 120 generated decks (was the first half of the in-game inventory probe)
  const NEW = new Set(['readyroom', 'brig', 'armory', 'gym', 'lab', 'laundry', 'lounge', 'workshop', 'plant', 'morgue', 'datacore', 'stores', 'washroom', 'airlock']), seen = new Set();
  { const { generate } = GEN, { SHIPS, deckOptions } = SHIPSM;
    for (let i = 0; i < 120; i++) { const ship = SHIPS[i % SHIPS.length], sd = i % ship.decks, d = generate(sd, i * 7919 + 3, deckOptions(ship, sd)); for (const r of d.rooms) if (NEW.has(r.type)) seen.add(r.type); } }
  const newRooms = [...seen]; console.log('inventory rooms:', JSON.stringify(newRooms)); if (!(newRooms.length >= 12)) fail('inventory in game: new room types ' + newRooms.length);
});
S('fault-cascade', null, async () => {   // ShipState: a dead coolant loop drags the reactor down with it
  const { ShipState } = await imp('js/crew.js'), { SHIPS } = SHIPSM;
  const SS = new ShipState(SHIPS[0], 5); SS.repair('reactor'); SS.damage('coolant', 1); for (let i = 0; i < 450; i++) SS.tick(0.1, { deckTime: 0, tension: 0, deck: 1 });
  console.log('fault cascade: reactor', SS.status('reactor')); if (SS.status('reactor') === 'nominal') fail('fault-cascade');
});
S('ship-core', null, async () => {   // flight, power, alert and shields (js/shipcore.js) on top of ShipState, in node
  const { ShipCore, POWER_GROUPS } = await imp('js/shipcore.js'), { ShipState, SYSTEMS } = await imp('js/crew.js'), { SAINT_JOHN } = SHIPSM, bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  const fresh = (mission) => { const ss = new ShipState(SAINT_JOHN, 3); for (const s of SYSTEMS) ss.repair(s.id); return { ss, core: new ShipCore({ shipState: ss, mission }) }; };
  const run = (core, secs, cond = null) => { for (let t = 0; t < secs; t += 0.1) core.tick(0.1, cond); };
  { const { core } = fresh('cargo_run'), ev = []; core.on(e => ev.push(e)); run(core, 10); ck(core.flight.warp === 4, `cargo run cruises at warp 4 (${core.flight.warp})`); ck(core.flight.kms > 299792, 'warp is faster than light');
    core.setWarp(6); run(core, 5); ck(Math.abs(core.flight.warp - 6) < 1e-9, `warp 6 reached (${core.flight.warp})`); ck(!core.brown.size, `nominal ship has no brownouts (${[...core.brown]})`);
    core.setCourse(120); run(core, 60); ck(core.flight.heading === 120, `course 120 reached (${core.flight.heading})`);
    core.state.damage('reactor', 0.9); run(core, 1); ck(core.flight.warp === 0 && ev.some(e => e.type === 'warp' && e.state === 'dropped'), 'reactor offline drops warp');
    ck(core.reactor.output < 300, `damaged reactor makes less power (${core.reactor.output})`); ck(core.brown.has('hotel'), 'low-priority group browns out first');
    ck(!core.brown.has('life'), 'life support is fed first'); }
  { const { core } = fresh('quiet_watch'), ev = []; core.on(e => ev.push(e)); core.setBreaker('life', false); run(core, 1);
    ck(core.brown.has('life') && ev.some(e => e.type === 'brownout' && e.group === 'life' && e.breaker), 'open breaker browns out its group');
    ck(core.effects({ staminaRegen: 1, power: 1 }).staminaRegen <= 0.55, 'life support brownout slows stamina'); core.setBreaker('life', true); run(core, 1); ck(!core.brown.has('life') && ev.some(e => e.type === 'powered'), 'closing the breaker restores power');
    run(core, 1, { severity: 4 }); ck(core.alert.level === 'red' && core.shields.up, 'red alert raises shields'); ck(core.power.shields.demand > 200, 'raised shields draw more power');
    run(core, 1, { severity: 1 }); ck(core.alert.level === 'yellow' && !core.shields.up, 'yellow alert lowers them again');
    core.setAlert('red'); run(core, 1, null); ck(core.alert.level === 'red', 'a manual alert holds with no alert condition'); core.setAlert(null); run(core, 1, null); ck(core.alert.level === 'green', 'clearing it goes back to the conditions');
    core.setImpulse(0.5); run(core, 20); ck(Math.abs(core.flight.impulse - 0.5) < 1e-9, `impulse eases to half (${core.flight.impulse})`);
    const saved = JSON.parse(JSON.stringify(core)), again = new ShipCore({ shipState: core.state, mission: 'quiet_watch' }).load(saved); ck(JSON.stringify(again.toJSON()) === JSON.stringify(core.toJSON()), 'save round trip'); }
  { const { core } = fresh('medical_relief'), ev = []; core.on(e => ev.push(e)); run(core, 300); ck(core.reactor.heat < 0.9 && core.flight.warp === 6, `warp 6 runs cool with the valve at 70 % (${core.reactor.heat.toFixed(2)})`);
    core.setCoolant(0.1); run(core, 400); ck(ev.some(e => e.type === 'scram' && e.why === 'overheat') && core.reactor.setting <= 0.4, 'a nearly shut coolant valve overheats the core and trips it');
    ck(core.flight.warp === 0, 'the trip drops warp'); core.setCoolant(1); core.setReactor(1); run(core, 300); ck(core.reactor.heat < 0.9, `cooling again (${core.reactor.heat.toFixed(2)})`);
    core.scram(); ck(core.reactor.output === 0 && core.brown.has('life'), 'scram: no power at all');
    const keep = core.persist(); keep.breakers.life = false; keep.breakers.hotel = false; const next = fresh('quiet_watch').core.loadPersist(JSON.parse(JSON.stringify(keep)));
    ck(next.reactor.setting === 0 && next.breakers.life && !next.breakers.hotel, 'engineering settings carry to the next shift, but life support is closed again'); }
  { const { core } = fresh('cargo_run'), ev = []; core.on(e => ev.push(e)); run(core, 5); core.setSif(0.5); run(core, 1); ck(core.warpCap() === 5, `a half-strength SIF holds warp 5 at most (${core.warpCap()})`);
    core.setWarp(7); run(core, 10); ck(core.flight.warp <= 5 + 1e-9, `warp held at 5 (${core.flight.warp})`);
    core.setSif(0.2); run(core, 1); ck(core.flight.warp === 0 && ev.some(e => e.type === 'warp' && e.state === 'dropped' && /structural integrity/.test(e.why)), 'a weak SIF drops warp and says why');
    core.setSif(0.7); core.setDampers(false); ck(ev.some(e => e.type === 'dampers' && !e.on), 'dampers off is announced'); run(core, 3); ck(ev.some(e => e.type === 'jolt' && e.why === 'warp'), 'warp with the dampers down jolts the deck');
    ck(core.effects({}).lurchHurts && core.effects({}).knockMul >= 2, 'dampers down: lurches hurt');
    const n = ev.length; core.setWarp(0); core.setImpulse(0.6); run(core, 15); ck(ev.slice(n).filter(e => e.type === 'jolt' && e.why === 'impulse').length >= 3, 'speeding up on impulse with the dampers down jolts too');
    core.setDampers(true); const m = ev.length; core.setImpulse(0); run(core, 15); ck(!ev.slice(m).some(e => e.type === 'jolt'), 'dampers on: no jolts');
    core.setGravity(0.5); ck(core.effects({ gravity: 1 }).gravity === 0.5, 'gravity plating set to 0.5 g'); core.setGravity(0.1); ck(core.fields.gravity === 0.3, 'gravity floor 0.3 g'); core.setGravity(1); }
  { const { core } = fresh('quiet_watch'), ev = []; core.on(e => ev.push(e)); ck(core.atmo.co2 < 2000, `the air starts clean (${core.atmo.co2})`);
    core.setScrubbers('standby'); ck(core.power.life.demand === 30, 'scrubbers on standby draw less'); run(core, 300); ck(core.atmo.co2 >= 5000 && ev.some(e => e.type === 'air' && e.level === 'stale'), `scrubbers on standby: CO2 builds (${Math.round(core.atmo.co2)})`);
    ck(core.effects({ staminaRegen: 1 }).staminaRegen <= 0.55, 'stale air slows stamina'); ck(core.o2() < 20, 'oxygen falls as CO2 rises');
    core.setScrubbers('boost'); run(core, 200); ck(core.atmo.co2 < 1500 && ev.some(e => e.type === 'air' && e.level === 'clear'), `boost clears the air (${Math.round(core.atmo.co2)})`);
    core.setScrubbers('normal'); core.setBreaker('life', false); run(core, 900); ck(core.atmo.co2 >= 15000 && core.effects({}).suffocate > 0, `life support breaker open: the air goes bad (${Math.round(core.atmo.co2)})`); core.setBreaker('life', true);
    ck(!core.setScrubbers('max'), 'no such scrubber mode'); }
  { const { core } = fresh('quiet_watch'); core.state.damage('reactor', 0.9); run(core, 1); ck(core.brown.has('sensors'), 'a damaged reactor starves sensors in the standard order');
    core.setPriority('sensors'); run(core, 1); ck(core.priority[0] === 'sensors' && !core.brown.has('sensors'), 'sensors fed first once moved to the front'); ck(!core.setPriority('warpdrive'), 'no such group');
    const keep = JSON.parse(JSON.stringify(core.persist())); keep.fields = { sif: 0.1, dampers: false, gravity: 0.3 }; keep.scrubbers = 'standby';
    const next = fresh('quiet_watch').core.loadPersist(keep); ck(next.priority[0] === 'sensors' && next.priority.length === POWER_GROUPS.length, 'the feed order carries to the next shift');
    ck(next.fields.sif >= 0.4 && next.fields.dampers && next.fields.gravity >= 0.6 && next.atmo.scrubbers === 'normal', 'the next shift starts with safe fields and scrubbers');
    core.setPriority('reset'); ck(core.priority.join() === POWER_GROUPS.map(g => g.id).join(), 'standard order back');
    const again = new ShipCore({ shipState: core.state }).load(JSON.parse(JSON.stringify(core))); ck(JSON.stringify(again.toJSON()) === JSON.stringify(core.toJSON()), 'save round trip with fields, air and feed order'); }
  ck(POWER_GROUPS.length === 7, 'seven power groups');
  console.log(`ship core: ${bad.length} problems`); if (bad.length) fail('ship core: ' + bad.slice(0, 6).join('; '));
});
S('stowage', null, async () => {   // containers (js/stowage.js): fixed contents per container, take and stow, every kind on the Saint John opens
  const ST = await imp('js/stowage.js'), { HANDHELDS } = await imp('js/handhelds.js'), data = JSON.parse(readFileSync(join(ROOT, 'assets/data/ship-items.json'), 'utf8')), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  const a = new ST.Stowage({ seed: 7, data }), b = new ST.Stowage({ seed: 7, data }), k = ST.Stowage.key(4, 10, 3, 'locker');
  const ca = a.contents(k, 'engineering', 'locker'), cb = b.contents(k, 'engineering', 'locker'); ck(ca.lines.length >= 3 && JSON.stringify(ca.lines) === JSON.stringify(cb.lines), 'the same locker holds the same things for a run seed');
  ck(JSON.stringify(new ST.Stowage({ seed: 8, data }).contents(k, 'engineering', 'locker').lines) !== JSON.stringify(ca.lines), 'another run fills it differently');
  const n0 = a.count(k), first = { ...ca.lines[0] }, got = a.take(k, 0); ck(got && got.name === first.name && a.count(k) === n0 - 1, 'take one');
  ck(a.put(k, got) && a.count(k) === n0 && a.contents(k).lines.find(l => l.name === first.name).qty === first.qty, 'stow it back: same line again');
  ck(a.put(k, { name: 'mug of coffee' }) && a.contents(k).lines.some(l => l.name === 'mug of coffee'), 'stow something new');
  ck(a.put(k, { name: 'meal tray, hot', use: 'thing', own: 'Eat' }) && a.take(k, a.contents(k).lines.findIndex(l => l.name === 'meal tray, hot')).own === 'Eat', 'a stowed meal can still be eaten');
  { const worn = { id: 'phaser1', dur: 3, charge: 0 }, key = 'z'; a.contents(key, 'corridor', 'locker'); a.put(key, { name: 'type-1 hand phaser', use: 'tool', tool: 'phaser1' }); a.put(key, { name: 'type-1 hand phaser', use: 'tool', tool: 'phaser1', inst: worn }); const at = () => a.contents(key).lines.findIndex(l => l.name === 'type-1 hand phaser'); ck(a.take(key, at()).inst === worn && !a.take(key, at()).inst, 'a stowed tool comes back as worn as it went in'); }
  { const s2 = new ST.Stowage({ seed: 2, data }); s2.contents('y', 'corridor', 'locker'); for (let i = 0; i < 40; i++) s2.put('y', { name: 'thing ' + i }); let held = { id: 'carry', name: 'one too many' }; const said = [], U = new ST.StowUI({ stow: () => s2, stowables: () => held ? [held] : [], put: () => { const h = held; held = null; return h; }, say: (m) => said.push(m) }); U.cur = s2.contents('y'); U.putIn('carry');
    ck(held && /full/.test(said[0]), 'a full container turns a thing away and you keep it'); }
  const back = new ST.Stowage({ seed: 7, data }).load(JSON.parse(JSON.stringify(a))); ck(back.count(k) === a.count(k), 'contents survive a save round trip');
  { const s1 = new ST.Stowage({ seed: 1, data }), k1 = 'x', c1 = s1.contents(k1, 'corridor', 'kit'), all = c1.lines.reduce((x, l) => x + l.qty, 0); for (let i = 0; i < all + 3; i++) s1.take(k1, 0); ck(s1.count(k1) === 0 && s1.take(k1, 0) === null, 'empty it: nothing left to take'); }
  ck(ST.classifyStock('Junction spanner, adjustable, 300 mm', 'engineering').tool === 'spanner' && ST.classifyStock('hand scan-o-matic, security issue', 'armory').tool === 'tricorder_sec' && ST.classifyStock('First-aid kit, trauma-capable').use === 'heal'
    && ST.classifyStock('battery packs, medical device, charged').use === 'cell' && ST.classifyStock('Bucket, 10 L, spare').use === 'thing', 'stock lines are tools, first aid, cells or things');
  ck(ST.classifyStock('medical reference library padd stack').use === 'thing', 'a stack of PADDs is not one PADD');
  // every container kind the Saint John puts down has stock in every room it stands in, and every tool line names a real handheld
  { const decks = GEN.genShip(SHIPSM.SAINT_JOHN, 1), S = new ST.Stowage({ seed: 3, data }); let props = 0, tools = 0;
    decks.forEach((d, dn) => { for (const p of d.props) if (ST.isStowProp(p.kind)) { props++; const room = d.room[p.ty]?.[p.tx] || 'corridor', c = S.contents(ST.Stowage.key(dn, p.tx, p.ty, p.kind), room, p.kind);
      ck(c.lines.length >= 3, `${p.kind} in ${room} on deck ${dn + 1} has stock (${c.lines.length})`); for (const l of c.lines) if (l.use === 'tool') { tools++; ck(!!HANDHELDS[l.tool], `${l.name}: ${l.tool} is a handheld`); } } });
    ck(props >= 15, `the Saint John has floor containers (${props})`);
    for (const kind of Object.keys(ST.STOW_FIXTURES)) for (const room of Object.keys(data.rooms)) { const c = S.contents(`f:${room}:${kind}`, room, kind); ck(c.lines.length >= 3, `${kind} in ${room} has stock`); for (const l of c.lines) if (l.use === 'tool') { tools++; ck(!!HANDHELDS[l.tool], `${l.name} -> ${l.tool}`); } }
    ck(tools >= 20, `containers hold handheld tools (${tools})`); }
  console.log(`stowage: ${bad.length} problems`); if (bad.length) fail('stowage: ' + bad.slice(0, 6).join('; '));
});
S('fixtures', null, async () => {   // everyday fittings (js/fixtures.js): every one does something, and the Saint John puts each one down
  const FX = await imp('js/fixtures.js'), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  const mk = () => { const o = { carried: null, st: 50, said: [], cycles: new Map(), now: 100 }; o.ctx = { carry: () => o.carried, setCarry: (c) => { o.carried = c; }, rest: (k) => { o.st = Math.max(0, Math.min(100, o.st + 100 * k)); }, say: (m) => o.said.push(m), cycles: o.cycles, t: () => o.now, later: () => {}, score: () => 1500 }; return o; };
  for (const [kind, f] of Object.entries(FX.FIXTURES)) { const o = mk(), r = f.run(o.ctx, 'mess', 'k:' + kind); ck(typeof f.verb === 'string' && f.verb.length > 2, `${kind} has a verb`); ck(r && typeof r.text === 'string' && r.text.length > 5, `${kind} answers`); }
  { const o = mk(); FX.FIXTURES.bunk.run(o.ctx); ck(o.st === 100, 'a bunk restores stamina'); FX.FIXTURES.treadmill.run(o.ctx); ck(o.st === 70, 'the treadmill costs stamina'); }
  { const o = mk(); FX.FIXTURES.range.run(o.ctx); ck(o.carried?.name === 'meal tray, hot', 'the range cooks a meal to carry'); ck(/full/.test(FX.FIXTURES.bar.run(o.ctx).text), 'hands full: no drink'); FX.FIXTURES.wastebin.run(o.ctx); ck(o.carried === null, 'bin what you carry'); }
  { const o = mk(), a = FX.FIXTURES.washer.run(o.ctx, 'laundry', 'w1'), b = FX.FIXTURES.washer.run(o.ctx, 'laundry', 'w1'); ck(/start/.test(a.text) && /running: 45 s/.test(b.text), 'the washer runs a timed cycle'); o.now = 200; ck(/start/.test(FX.FIXTURES.washer.run(o.ctx, 'laundry', 'w1').text), 'and can run again once done'); }
  { const o = mk(); o.carried = { name: 'specimen vial' }; ck(/biological/.test(FX.FIXTURES.labbench.run(o.ctx).text), 'the lab bench analyses a sample you carry'); }
  { const decks = GEN.genShip(SHIPSM.SAINT_JOHN, 1), seen = new Set(); for (const d of decks) for (const p of d.props) if (FX.fixtureFor(p.kind)) seen.add(p.kind); ck(seen.size >= 15, `the Saint John has everyday fittings (${seen.size}: ${[...seen].join(' ')})`); }
  { const D = await imp('js/doing.js'), SND = (await imp('js/audio.js')).Sound?.prototype || {};   // js/doing.js: every act ends (or rests until you get up), gives its result once, and puts the view back where it was
    for (const k of Object.keys(D.ACTS)) if (!['look', 'eat', 'drink'].includes(k)) ck(FX.FIXTURES[k], `act ${k} has a fitting`);
    for (const k of Object.keys(FX.FIXTURES)) { const act = D.actFor(k); let done = 0, dark = 0, heard = 0; const snd = new Proxy({}, { get: (_, fn) => () => { heard++; if (Object.keys(SND).length && !SND[fn]) bad.push(`${k}: no sound ${String(fn)}`); } });
      const d = new D.Doing({ act, start: { x: 0, z: 0, eye: 1.7, yaw: 0, pitch: 0 }, target: { x: 1.5, z: 0 }, sound: snd, dark: (v) => { dark = v; }, done: () => done++ }); let n = 0, on = true; while (on && n < 900) { on = d.tick(1 / 30); n++; if (act.stay && n === 300) { ck(done === 1 && d.resting, `${k}: rests until you get up`); d.stop(); } }
      ck(!on && done === 1 && dark === 0 && Math.hypot(d.view.x, d.view.y, d.view.z) < 0.02 && Math.abs(d.view.pitch) < 0.02, `${k}: ends once and lets go ${JSON.stringify([on, done, dark, d.view])}`); ck(act.stay || heard > 0, `${k}: makes a sound`);
      const e = new D.Doing({ act, start: { x: 0, z: 0, eye: 1.7, yaw: 0, pitch: 0 }, target: { x: 1.5, z: 0 }, done: () => done++ }); e.tick(0.4); e.stop(); for (let i = 0; i < 30; i++) e.tick(1 / 30); ck(done === 1, `${k}: stopped early gives nothing`); } }
  console.log(`fixtures: ${Object.keys(FX.FIXTURES).length} kinds, ${bad.length} problems`); if (bad.length) fail('fixtures: ' + bad.slice(0, 6).join('; '));
});
S('saint-john-walk', null, async () => {   // step 8 walk check: every room on every Saint John deck can be walked to from the lift, and every fitting does something
  const PN = await imp('js/panels.js'), ST = await imp('js/stowage.js'), FX = await imp('js/fixtures.js'), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  const DECOR = new Set(['table', 'ship_ladder', 'console', 'cart', 'viewscreen']);   // a table holds clutter to take; ladders climb; a plain console is a terminal; carts are pushed (js/haul.js); the viewscreen is set from the bridge
  for (const SH of SHIPSM.NOMINAL_SHIPS) for (const seed of [1, 7, 42]) { const decks = GEN.genShip(SH, seed); ck(decks.length === SH.decks, `${SH.name} seed ${seed}: ${SH.decks} decks`);
    decks.forEach((d, i) => { const W = d.W, H = d.H, seen = new Set([d.start.join()]), q = [d.start];
      while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(k) || d.grid[ny][nx] !== 0) continue; seen.add(k); q.push([nx, ny]); } }
      for (const r of d.rooms) { let ok = false; for (let y = r.y; y < r.y + r.h && !ok; y++) for (let x = r.x; x < r.x + r.w; x++) if (seen.has(x + ',' + y)) { ok = true; break; } ck(ok, `seed ${seed} deck ${i + 1}: ${r.type} can be walked to`); }
      { const open = d.openTiles.filter(([x, y]) => d.grid[y][x] === 0).length; ck(seen.size >= open * 0.97, `seed ${seed} deck ${i + 1}: the open deck joins up (${seen.size} of ${open})`); }
      if (d.ladderWell) { const [wx, wy, dx, dy] = d.ladderWell; ck(seen.has(`${wx + dx},${wy + dy}`), `seed ${seed} deck ${i + 1}: ladder well reachable`); }
      for (const p of d.props) { const room = d.room[p.ty]?.[p.tx] || 'corridor'; ck(PN.stationFor(p.kind, room) || ST.isStowProp(p.kind) || FX.fixtureFor(p.kind) || DECOR.has(p.kind), `seed ${seed} deck ${i + 1}: ${p.kind} in ${room} does nothing`); } }); }
  console.log(`saint john walk: ${bad.length} problems`); if (bad.length) fail('saint john walk: ' + [...new Set(bad)].slice(0, 8).join('; '));
});
S('crew-response', null, async () => {   // the crew answer the ship (js/crewresp.js): engineers respond, the bay and holo-playroom clear, lines do not repeat
  const { CrewResponse, AlertMood, RESPONSE_LINES } = await imp('js/crewresp.js'), { ShipCore } = await imp('js/shipcore.js'), { ShipState, SYSTEMS, makeComplement } = await imp('js/crew.js'), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  const R = makeComplement(SHIPSM.SAINT_JOHN, 3), people = R.people.slice(1), rooms = new Map(people.map((p, i) => [p.id, i % 5 === 0 ? 'shuttlebay' : i % 7 === 0 ? 'holodeck' : 'mess'])), held = new Set();
  const ctx = (t) => ({ people, where: (p) => ({ room: rooms.get(p.id), deckNo: 1 }), overridden: (p) => held.has(p.id), t });
  const cr = new CrewResponse({ seed: 3 });
  { const r = cr.on({ type: 'scram', why: 'ordered' }, ctx(0)); ck(r.orders.length === 2 && r.orders.every(o => o.person.dept === 'engineering' && o.room === 'engineering' && o.prio === 2), 'a scram sends two engineers ' + r.orders.map(o => o.person.dept)); ck(r.bark && RESPONSE_LINES.heat.includes(r.bark.line), 'and someone says so');
    ck(cr.on({ type: 'heat' }, ctx(10)).bark === null, 'the same kind of line waits before it is said again'); ck(cr.on({ type: 'heat' }, ctx(60)).bark, 'then it comes back'); }
  { held.add(people.find(p => p.dept === 'engineering').id); const r = cr.on({ type: 'air', level: 'danger', co2: 16000 }, ctx(100)); ck(r.orders.length === 2 && !r.orders.some(o => held.has(o.person.id)), 'anyone already under orders is left alone'); held.clear(); }
  ck(cr.on({ type: 'air', level: 'stale', co2: 6000 }, ctx(200)).orders.length === 0, 'stale air is a grumble, not an order');
  { const r = cr.on({ type: 'fix', key: 'bayDoors', on: true, exposed: true }, ctx(300)), inBay = people.filter(p => rooms.get(p.id) === 'shuttlebay'); ck(r.orders.length === inBay.length && r.orders.every(o => o.prio === 3 && o.activity === 'evacuating'), 'the shuttle bay clears when it is open to space'); }
  { const r = cr.on({ type: 'fix', key: 'holoSafe', on: false }, ctx(400)); ck(r.orders.length === people.filter(p => rooms.get(p.id) === 'holodeck').length && r.orders.length > 0, 'the holo-playroom empties without its safeties'); }
  ck(cr.on({ type: 'brownout', group: 'hotel', name: 'Lights and services' }, ctx(500)).bark?.kind === 'lights' && cr.on({ type: 'brownout', group: 'life', name: 'Life support' }, ctx(501)).orders.length === 1, 'brownouts: lights grumble, life support gets an engineer');
  ck(cr.on({ type: 'warp', state: 'engaged' }, ctx(600)).orders.length === 0, 'ordinary events leave the crew to their day');
  { const M = new AlertMood(), up = (t) => people.filter(p => M.looking(t, p.id)).length; ck(M.tick(0, null) === null && !M.strain(0), 'a quiet ship: nobody looks up');
    ck(M.tick(10, 'yellow') === 'yellow' && !up(10) && up(12) > people.length * 0.9 && !up(16) && M.strain(500) === 1, 'yellow alert: everybody looks up for a moment, faces stay serious'); ck(M.tick(600, null) === 'clear' && M.strain(610) === -1 && M.strain(640) === 0, 'then lighter, then as always');
    ck(M.tick(700, 'red') === null && !up(702) && M.tick(710, 'yellow') === null && !up(712), 'a red alert stops nobody, nor does stepping down from it'); const L = new AlertMood(); ck(L.tick(5, 'yellow') === null && !L.looking(7, 1), 'nor does a save loaded in the middle of one'); }
  ck(cr.on({ type: 'alert', kind: 'yellow' }, ctx(700)).bark?.kind === 'yellow' && !cr.on({ type: 'alert', kind: 'yellow' }, ctx(800)).bark, 'one line for an alert, not one a minute');
  // the real core's events go through without a throw, end to end
  { const ss = new ShipState(SHIPSM.SAINT_JOHN, 5); for (const s of SYSTEMS) ss.repair(s.id); const core = new ShipCore({ shipState: ss, mission: 'quiet_watch' }), got = []; const c2 = new CrewResponse(); core.on?.((ev) => got.push(c2.on(ev, ctx(0))));
    core.setFix('bayField', false); core.setFix('bayDoors', true); core.setReactor?.(0); for (let i = 0; i < 10; i++) core.tick(0.1); ck(!core.on || got.length > 0, 'core events reach the crew'); }
  console.log(`crew response: ${bad.length} problems`); if (bad.length) fail('crew response: ' + bad.slice(0, 6).join('; '));
});
S('space', null, async () => {   // the sector outside (js/space.js): course to a contact and arrive, scans by sensor mode, finds beamed aboard, saves, panels
  const SP = await imp('js/space.js'), PN = await imp('js/panels.js'), { ShipCore } = await imp('js/shipcore.js'), { ShipState, SYSTEMS } = await imp('js/crew.js'), { cleanShip } = await imp('js/save.js'), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  const fresh = (seed = 7) => { const ss = new ShipState(SHIPSM.SAINT_JOHN, 5); for (const s of SYSTEMS) ss.repair(s.id); const core = new ShipCore({ shipState: ss, mission: 'quiet_watch' }); core.space = new SP.Space({ seed }); core.allStop(); core.flight.impulse = 0; return core; };
  const run = (core, secs, dt = 0.1) => { for (let t = 0; t < secs; t += dt) core.tick(dt); };
  // the sector: deterministic, every kind there, every contact has finds, the ship starts near its home planet
  { const a = SP.makeSector(5), b = SP.makeSector(5); ck(JSON.stringify(a) === JSON.stringify(b), 'same seed, same sector');
    for (const k of ['star', 'derelict', 'station', 'nebula', 'anomaly', 'comet', 'asteroids', 'moon']) ck(a.pois.some(p => p.kind === k), `sector has a ${k}`);
    ck(a.pois.every(p => p.finds.length >= 2 && p.finds.every(f => f.tier >= 1)), 'every contact has two or more finds'); ck(new Set(a.pois.map(p => p.id)).size === a.pois.length, 'contact ids unique');
    for (let sd = 1; sd < 30; sd++) { const s = SP.makeSector(sd); ck(s.pois.length >= 12 && s.pois.length <= 30, `sector ${sd}: ${s.pois.length} contacts`); } }
  // a short hop at impulse: plot, engage, arrive and stop, with the course followed by the helm
  { const c = fresh(), S = c.space, moon = S.nearest(20).find(p => p.kind === 'moon' || p.kind === 'derelict'), r = S.courseTo(moon.id, c); ck(r.ok && Math.abs(c.helm.heading - r.heading) < 1e-6, 'plotting a course turns the helm');
    const e = S.engage(c); ck(e.ok && c.helm.impulse === 1 && c.helm.warp === 0, `a near contact is an impulse hop (${JSON.stringify(e)})`); const got = []; c.on(ev => ev.type === 'space' && got.push(ev.what));
    run(c, 240); ck(got.includes('arrive') && S.arrived && c.flight.kms === 0 && c.helm.impulse === 0, `arrives and stops at ${moon.name} (${got}, ${SP.fmtKm(S.dist(moon))})`);
    ck(Math.abs(S.dist(moon) - SP.arriveAt(moon)) < 2000, `stops at the arrival distance (${Math.round(S.dist(moon))} vs ${Math.round(SP.arriveAt(moon))})`);
    c.setCourse(c.helm.heading + 180); c.setImpulse(1); run(c, 60); c.allStop(); run(c, 20); ck(S.engage(c).ok, 'engage again after flying off by hand'); run(c, 240); ck(Math.abs(S.dist(moon) - SP.arriveAt(moon)) < 2000, `and she goes back there (${SP.fmtKm(S.dist(moon))})`); PN.setControl(c, 'nav', 'clear_course', true); ck(PN.controlValue(c, 'nav', 'ro_dest') === 'none plotted', 'a cleared course reads none plotted'); }
  // a long hop at warp: lines up first, drops out of warp short of it, arrives without overshooting
  { const c = fresh(), S = c.space, far = S.sector.pois.filter(p => p.kind === 'planet' || p.kind === 'giant').sort((a, b) => S.dist(b) - S.dist(a))[0]; S.courseTo(far.id, c); const e = S.engage(c), got = []; c.on(ev => ev.type === 'space' && got.push(ev.what));
    ck(e.ok && c.helm.warp >= 1, 'a far contact is a warp hop'); run(c, 600, 0.05); ck(got.includes('dropout') && got.includes('arrive'), `drops out of warp and arrives at ${far.name} (${got})`); ck(S.dist(far) < SP.arriveAt(far) + 5e4, `ends near ${far.name} (${SP.fmtKm(S.dist(far))})`); }
  // every contact of eight systems, one after the other: the autopilot arrives at each (she circled some moons for good, and outer nebulae lay past the edge of the system)
  for (let sd = 17; sd < 25; sd++) { const c = fresh(), S = c.space; S.newSector(sd); let lost = null; c.on(ev => { if (ev.what === 'sector') lost = 'left the system'; });
    for (const p of S.sector.pois) { if (p.kind === 'star') continue; S.courseTo(p.id, c); if (!S.engage(c).ok) continue; let t = 0; while (S.auto && t < 300 && !lost) { c.tick(0.25); t += 0.25; }
      if (!ck(!lost && S.arrived, `system ${sd}: arrives at ${p.name} (${lost || SP.fmtKm(S.dist(p)) + ' off after ' + t + ' s'})`)) break; } }
  // turning the helm by hand lets the autopilot go
  { const c = fresh(), S = c.space; S.courseTo(S.sector.pois[0].id, c); c.tick(0.1); PN.setControl(c, 'helm', 'turn_port', true); c.tick(0.1); ck(!S.auto && S.target == null, 'a hand on the helm cancels the plotted course'); }
  // scans: range by mode, power, time; passive identifies, active finds tier 1, survey finds the rest
  { const c = fresh(), S = c.space, p = S.nearest(20).find(q => q.kind === 'derelict'); S.setFocus(p.id); c.setSensors('survey');
    if (S.dist(p) > SP.SCAN_MODES.survey.range) ck(!S.startScan(p.id, c).ok, 'survey is short range');
    c.setSensors('active'); ck(S.startScan(p.id, c).ok, `active scan in range (${SP.fmtKm(S.dist(p))})`); run(c, 3); ck(S.scans[p.id] == null, 'a scan takes time'); run(c, 3); ck(S.scans[p.id] === 1 && S.findsAt(p.id).length === p.finds.filter(f => f.tier === 1).length, 'active scan shows tier-one finds');
    S.courseTo(p.id, c); S.engage(c); run(c, 200); c.setSensors('survey'); ck(S.startScan(p.id, c).ok, 'survey in range once there'); run(c, 11); ck(S.findsAt(p.id).length === p.finds.length, 'survey shows every find');
    c.setSensors('active'); S.startScan(p.id, c); c.setSensors('passive'); c.tick(0.1); ck(!S.scanning, 'changing the sensor mode drops a scan');
    // the transporter: shields, warp, range; beamed finds wait on the pad; nothing twice
    c.setShields(true); c.tick(0.1); if (c.shields.up) ck(!S.beam(p.id, c).ok, 'no beaming through raised shields'); c.setShields(false); c.tick(0.1);
    const n = p.finds.filter(f => f.beam).length; let k = 0; while (S.beam(p.id, c).ok) k++; ck(k === n && S.hold.length === n, `beams each find once (${k}/${n})`); ck(!S.beam(p.id, c).ok, 'nothing left to beam');
    const it = S.takeFromPad(); ck(it && S.hold.length === n - 1, 'a find comes off the pad');
    // saves: round trip, and the save slot keeps it clean
    const again = new SP.Space({ seed: 1 }).load(JSON.parse(JSON.stringify(S))); ck(JSON.stringify(again.toJSON()) === JSON.stringify(S.toJSON()), 'space save round trip');
    const cl = cleanShip({ core: c.persist(), space: S.toJSON() }); ck(cl.space && new SP.Space().load(cl.space).hold.length === S.hold.length, 'the ship slot keeps the sector');
    ck(cleanShip({ core: {}, space: { seed: 'x', pos: [1, 'a'], hold: [{ name: 5 }, 'bad'], scans: { 'x y': 1 } } }).space.hold.length === 0, 'the ship slot drops a bad sector');
    // transporter far away refuses
    const far = S.sector.pois.find(q => S.dist(q) > 1e7 && q.finds.some(f => f.beam)); S.setFocus(far.id); S.scans[far.id] = 2; ck(/range/.test(S.beam(far.id, c).why || ''), 'out of transporter range'); }
  // panels: nav plots and engages, science scans, the transporter beams and hands a find over
  { const c = fresh(), said = [], held = [], ctx = { say: (t) => said.push(t), takeFind: (it) => (held.push(it), true) }, S = c.space, d = S.nearest(20).find(p => p.kind === 'derelict');
    const opts = PN.panelModel(c, 'nav').groups.flatMap(g => g.controls).find(x => x.id === 'dest').opts; ck(opts.length >= 8 && opts.some(o => o[0] === S.focus), 'nav lists the nearest contacts');
    ck(PN.setControl(c, 'nav', 'dest', d.id).ok && S.target === d.id, 'nav plots a course'); PN.setControl(c, 'nav', 'engage', true, ctx); ck(c.helm.impulse === 1, 'nav engages'); run(c, 200);
    PN.setControl(c, 'science', 'contact', d.id); c.setSensors('survey'); PN.setControl(c, 'science', 'scan_contact', true, ctx); run(c, 11); ck(/Hull|log|Alien|beacon/.test(PN.controlValue(c, 'science', 'ro_finds')), `science shows the finds (${PN.controlValue(c, 'science', 'ro_finds')})`);
    PN.setControl(c, 'transporter', 'beam_find', true, ctx); ck(S.hold.length === 1 && /aboard/.test(said.at(-1)), `transporter beams a find (${said.at(-1)})`); PN.setControl(c, 'transporter', 'take_pad', true, ctx); ck(held.length === 1 && !S.hold.length, 'a find off the pad goes into your hands'); }
  // flying out of the system: a new one comes up ahead
  { const c = fresh(), S = c.space, s0 = S.sector.name, got = []; c.on(ev => ev.what === 'sector' && got.push(ev.name)); S.pos = [SP.EDGE * 0.999, 0, 0]; c.setCourse(270, 0); c.flight.heading = 270; c.setWarp(7); run(c, 30); ck(got.length === 1 && S.sector.name !== s0 && Math.hypot(...S.pos) < SP.EDGE, `leaving the system enters the next (${got})`); }
  console.log(`space: ${bad.length} problems`); if (bad.length) fail('space: ' + bad.slice(0, 6).join('; '));
});
S('cel-materials', 'nominal', async (page) => {   // the cel look is in the materials (js/gi.js CEL_FRAG), so it shows on every graphics level, not only with the post chain
  const r = await page.evaluate(async () => {
    const T = await import('three'), G = await import('./js/gi.js'), { LOOK } = await import('./js/look.js'), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
    const R0 = Math.random; let rs = 9; Math.random = () => ((rs = (rs * 16807) % 2147483647) - 1) / 2147483646; try {   // private random stream: three's uuids must not shift the page's seeded stream (crowd sim checks later on this page)
    for (const id of ['standard', 'physical', 'lambert', 'phong']) {
      const lib = T.ShaderLib[id], sh = { uniforms: T.UniformsUtils.clone(lib.uniforms), vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader };
      G.giPatch(sh); ck(sh.uniforms.uCel === LOOK, `${id}: uCel is the shared LOOK uniform`); ck(sh.fragmentShader.includes('uniform float uCel;'), `${id}: uCel declared`);
      ck(sh.fragmentShader.indexOf(G.CEL_FRAG) > sh.fragmentShader.indexOf('#include <aomap_fragment>'), `${id}: banding after the lights and AO`);
      ck(sh.uniforms.uWash === G.CEL_WASH && sh.fragmentShader.indexOf(G.WASH_FRAG) >= 0 && sh.fragmentShader.indexOf(G.WASH_FRAG) < sh.fragmentShader.indexOf('#include <opaque_fragment>'), `${id}: TV set wash for Low, before the output`);
      const n = sh.fragmentShader.length; G.giPatch(sh); ck(sh.fragmentShader.length === n, `${id}: patching twice adds nothing`);
    }
    { const { holoGrid } = await import('./js/roompaint.js'), v = LOOK.value; LOOK.value = 1; const get = () => Object.getOwnPropertyDescriptor(holoGrid([], [[0, 0]], 2, 3, () => 3).material, 'visible').get;   // three.js keeps every ShaderMaterial for good: a getter of its own would keep the whole old deck in memory
      ck(get() === get(), 'holoGrid: the visible getter holds no deck'); LOOK.value = v; }
    { const b = T.ShaderLib.basic, sh = { uniforms: {}, vertexShader: b.vertexShader, fragmentShader: b.fragmentShader }; G.giPatch(sh); ck(!sh.uniforms.uCel, 'unlit materials are left alone'); }
    // compile and draw: a lit sphere, banded (look on) and smooth (classic) differ, and the toggle needs no new program
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const R = new T.WebGLRenderer({ canvas: cv, preserveDrawingBuffer: true });
    const sc = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.1, 10); cam.position.set(0, 0, 3); const pl = new T.PointLight(0xffffff, 6, 0, 1); pl.position.set(1.5, 1.2, 2); sc.add(pl, new T.HemisphereLight(0x8899aa, 0x221a14, 0.4));
    const mats = [new T.MeshStandardMaterial({ color: 0xc0a080, roughness: 0.8 }), new T.MeshLambertMaterial({ color: 0x80a0c0 }), new T.MeshPhongMaterial({ color: 0xa0c080 })];
    const read = () => { const gl = R.getContext(), px = new Uint8Array(64 * 64 * 4); gl.readPixels(0, 0, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const out = {}; const keep = LOOK.value;
    for (const m of mats) { const mesh = new T.Mesh(new T.SphereGeometry(1, 48, 32), m); sc.add(mesh);
      LOOK.value = 1; R.render(sc, cam); const on = read(), progs = R.info.programs.length; LOOK.value = 0; R.render(sc, cam); const off = read();
      ck(R.info.programs.length === progs, `${m.type}: switching the look made no new program`);
      let diff = 0, lit = 0; for (let i = 0; i < on.length; i += 4) { if (off[i] + off[i + 1] + off[i + 2] > 30) lit++; if (Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]) > 6) diff++; }
      out[m.type] = { lit, diff }; ck(lit > 400, `${m.type}: sphere drawn`); ck(diff > 40, `${m.type}: cel bands change the shading`);
      sc.remove(mesh); }
    LOOK.value = keep; R.dispose();
    return { bad, out };
    } finally { Math.random = R0; }
  });
  console.log(`cel materials: ${JSON.stringify(r.out)}, ${r.bad.length} problems`); if (r.bad.length) fail('cel materials: ' + r.bad.slice(0, 6).join('; '));
});S('ink-outlines', 'nominal', async (page) => {   // the cel look's ink: crew carry inverted-hull outlines (js/ink.js) that draw on any graphics level and vanish in the classic look
  const r = await page.evaluate(async () => {
    await __game.ready; const T = await import('three'), m = await import('/js/humans.js'), I = await import('/js/ink.js'), { LOOK } = await import('/js/look.js'), bad = [], ck = (c, msg) => { if (!c) bad.push(msg); };
    const R0 = Math.random; let rs = 9; Math.random = () => ((rs = (rs * 16807) % 2147483647) - 1) / 2147483646; try {   // private random stream: three's uuids must not shift the page's seeded stream (crowd sim checks later on this page)
    const h = m.makeHuman({ kind: 'crew_m', seed: 11 }); ck(!!h, 'human built');
    let ink = 0, srcSk = 0; h?.traverse(o => { if (!o.userData.ink) return; ink++; const twin = o.parent.children.find(q => q !== o && q.isMesh && !q.userData.ink && q.geometry === o.geometry); ck(!!twin, 'ink shares its mesh geometry');
      if (twin?.isSkinnedMesh) { srcSk++; ck(o.isSkinnedMesh && o.skeleton === twin.skeleton, 'ink rides the same skeleton'); }
      if (twin?.morphTargetInfluences) ck(o.morphTargetInfluences === twin.morphTargetInfluences, 'ink follows the face morphs'); ck(!o.castShadow, 'ink casts no shadow'); ck(o.material.side === T.BackSide, 'ink is back faces'); });
    ck(ink >= 2, `ink on body and uniform (${ink})`); ck(srcSk >= 2, 'ink on the skinned meshes');
    // drawn: a sphere with a hull gets a dark ring at look 1 and none in the classic look
    const cv = document.createElement('canvas'); cv.width = cv.height = 96; const R = new T.WebGLRenderer({ canvas: cv, preserveDrawingBuffer: true });
    const sc = new T.Scene(); sc.background = new T.Color(0.8, 0.8, 0.8); const cam = new T.PerspectiveCamera(40, 1, 0.1, 20); cam.position.set(0, 0, 4);
    const ball = new T.Mesh(new T.SphereGeometry(1, 48, 32), new T.MeshBasicMaterial({ color: 0xd0d0d0 })); ball.material.name = 'ball'; sc.add(ball); I.addInk(sc, (n) => n === 'ball'); I.setInkHeight(96);
    const dark = () => { R.render(sc, cam); const gl = R.getContext(), px = new Uint8Array(96 * 96 * 4); gl.readPixels(0, 0, 96, 96, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 120) n++; return n; };
    const keep = LOOK.value; LOOK.value = 1; const on = dark(); LOOK.value = 0; const off = dark(); LOOK.value = keep; R.dispose(); I.setInkHeight(innerHeight * devicePixelRatio);
    ck(on > 60, `ink ring drawn (${on} dark px)`); ck(off === 0, `no ink in the classic look (${off} dark px)`);
    m.releaseHuman?.(h); return { bad, ink, on, off };
    } finally { Math.random = R0; }
  });
  console.log(`ink outlines: ${r.ink} hulls, ring ${r.on} px on / ${r.off} off, ${r.bad.length} problems`); if (r.bad.length) fail('ink outlines: ' + r.bad.slice(0, 6).join('; '));
});S('low-ink', 'nominal', async (page) => {   // the cel look on Low: props and walls get the colour-aware ink too (js/fx.js LowInk), drawn to the canvas with tone mapping
  const r = await page.evaluate(async () => {
    const T = await import('three'), F = await import('/js/fx.js'), bad = [], ck = (c, msg) => { if (!c) bad.push(msg); };
    const R0 = Math.random; let rs = 9; Math.random = () => ((rs = (rs * 16807) % 2147483647) - 1) / 2147483646; try {   // private random stream (see cel-materials)
    const cv = document.createElement('canvas'); cv.width = cv.height = 96; const R = new T.WebGLRenderer({ canvas: cv, preserveDrawingBuffer: true }); R.setSize(96, 96, false);
    R.toneMapping = T.ACESFilmicToneMapping; R.outputColorSpace = T.SRGBColorSpace;
    const sc = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.1, 20); cam.position.set(0, 0, 4);
    const wall = new T.Mesh(new T.PlaneGeometry(20, 20), new T.MeshBasicMaterial({ color: 0x8c8c8c })); wall.position.z = -2; sc.add(wall);   // a lit-looking wall, not the clear colour (both draws tone map it)
    const box = new T.Mesh(new T.BoxGeometry(1.4, 1.4, 1.4), new T.MeshBasicMaterial({ color: 0xc03030 })); box.rotation.set(0.5, 0.7, 0); sc.add(box);   // red box on grey: a colour edge
    const read = () => { const gl = R.getContext(), px = new Uint8Array(96 * 96 * 4); gl.readPixels(0, 0, 96, 96, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const dark = (px) => { let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 30 && px[i + 1] < 30 && px[i + 2] < 30) n++; return n; };
    R.render(sc, cam); const plain = read();
    // the pass also puts paint colour back after the tone map (js/fx.js celPop): apply the same curve to the plain draw, so 'same' still means untouched by ink
    const toL = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, toS = (v) => 255 * ((v = Math.min(1, Math.max(0, v))) <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
    const base = Uint8Array.from(plain); for (let i = 0; i < base.length; i += 4) { const c = [0, 1, 2].map(k => toL(plain[i + k])), l = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; for (let k = 0; k < 3; k++) { const v = Math.max(0, l + (c[k] - l) * 1.26) ** 0.88; base[i + k] = toS((v + (v * v * (3 - 2 * v) - v) * 0.32) * 1.06); } }
    const L = new F.LowInk(R); L.render(sc, cam); const inked = read(); L.dispose(); R.dispose();
    const lum = (px, i) => px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11, pd = dark(plain); let id = 0; for (let i = 0; i < plain.length; i += 4) if (lum(inked, i) < lum(base, i) - 30) id++;   /* ink: pixels the pass darkened */ let same = 0; for (let i = 0; i < plain.length; i += 4) if (Math.abs(base[i] - inked[i]) < 6 && Math.abs(base[i + 1] - inked[i + 1]) < 6 && Math.abs(base[i + 2] - inked[i + 2]) < 6) same++;
    ck(pd === 0, `no ink without the pass (${pd})`); ck(id > 40, `ink round the box (${id} px darkened)`); ck(same > 96 * 96 * 0.8, `away from the edges the picture matches the plain draw (${same} px same)`);
    return { bad, pd, id, same };
    } finally { Math.random = R0; }
  });
  console.log(`low ink: ${r.id} px inked (plain dark ${r.pd}), ${r.same} px unchanged, ${r.bad.length} problems`); if (r.bad.length) fail('low ink: ' + r.bad.slice(0, 6).join('; '));
});
S('ink-solid', 'nominal', async (page) => {   // a phone draws the scene at 70 % and the last pass scales it up: the outline of a person must be one unbroken line there, not speckle (js/fx.js InkMask, WholeComposer)
  const r = await page.evaluate(async () => {
    const T = await import('three'), F = await import('/js/fx.js'), bad = [], ck = (c, msg) => { if (!c) bad.push(msg); };
    const R0 = Math.random; let rs = 9; Math.random = () => ((rs = (rs * 16807) % 2147483647) - 1) / 2147483646; try {   // private random stream (see cel-materials)
    const P = __game.post, k0 = P.scale, c0 = P.composer, w0 = c0._width, h0 = c0._height; P.setSize(836, 327); P.setScale(0.7);   // 585.2 x 228.9 texels
    ck([c0.renderTarget1, c0.renderTarget2].every(t => t.width % 1 === 0 && t.height % 1 === 0), `whole texels at 70 % (${c0.renderTarget1.width} x ${c0.renderTarget1.height})`); P.setScale(k0); P.setSize(w0, h0);
    // a person (tagged alpha) in front of a wall, a slanted edge between them with 4x MSAA quarters, 70 texels drawn on 100 canvas pixels
    const n = 70, d = new Float32Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = Math.round(4 * Math.min(1, Math.max(0, x + 0.5 - (24 + y * 0.31)))) / 4, i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = 0.5; d[i + 3] = 2.6 * (1 - q) + (2.2 - 16) * q; }
    const tx = new T.DataTexture(d, n, n, T.RGBAFormat, T.FloatType); tx.minFilter = tx.magFilter = T.LinearFilter; tx.needsUpdate = true;
    const cv = document.createElement('canvas'); cv.width = cv.height = 100; const R = new T.WebGLRenderer({ canvas: cv, preserveDrawingBuffer: true }); R.setSize(100, 100, false); R.getContext().getExtension('OES_texture_float_linear');
    const X = new F.FinalPass(); X.renderToScreen = true; X.uniforms.bloomOn.value = 0; X.uniforms.calm.value = 1; X.uniforms.dither.value = 0; X.render(R, null, { texture: tx, width: n, height: n });
    const gl = R.getContext(), px = new Uint8Array(4e4); gl.readPixels(0, 0, 100, 100, gl.RGBA, gl.UNSIGNED_BYTE, px); X.dispose(); tx.dispose(); R.dispose();
    let broken = 0, wide = 0; for (let y = 6; y < 94; y++) { let runs = 0, len = 0, on = false; const paper = px[(y * 100 + 8) * 4]; for (let x = 6; x < 94; x++) { const v = px[(y * 100 + x) * 4] < paper * 0.5; if (v) len++; if (v && !on) runs++; on = v; } if (runs !== 1) broken++; if (len > 6) wide++; }
    ck(broken === 0, `one line on every row (${broken} rows of 88 broken)`); ck(wide === 0, `no wider than 6 px (${wide} rows)`);
    return { bad, broken };
    } finally { Math.random = R0; }
  });
  console.log(`ink solid: ${r.broken} broken rows, ${r.bad.length} problems`); if (r.bad.length) fail('ink solid: ' + r.bad.join('; '));
});
S('toon-body', 'nominal', async (page) => {   // round 3 crew build (js/toonbody.js): bigger head, broader shoulders, narrower waist, in the bind pose, joints blended
  const r = await page.evaluate(async () => {
    await __game.ready; const T = await import('three'), TB = await import('/js/toonbody.js'), m = await import('/js/humans.js'), bad = [], ck = (c, msg) => { if (!c) bad.push(msg); };
    const R0 = Math.random; let rs = 9; Math.random = () => ((rs = (rs * 16807) % 2147483647) - 1) / 2147483646; try {   // private random stream: three's uuids must not shift the page's seeded stream (crowd sim checks later on this page)
    // a tiny rig: pelvis > spine_01 > neck_01 > Head, spine_01 > clavicle_l; one vertex on each bone, one split half head / half neck, plus a head morph
    const mk = (n, p, y, x = 0) => { const b = new T.Bone(); b.name = n; b.position.set(x, y, 0); if (p) p.add(b); return b; };
    const pel = mk('pelvis', null, 1), sp = mk('spine_01', pel, 0.2), nk = mk('neck_01', sp, 0.4), hd = mk('Head', nk, 0.1), cl = mk('clavicle_l', sp, 0.35, 0.05);
    const bones = [pel, sp, nk, hd, cl], P = [[0.15, 1.1, 0.1], [0.14, 1.25, 0.1], [0, 1.85, 0.1], [0.05, 1.95, 0], [0.2, 1.55, 0], [0, 1.72, 0.05]];
    const W = [[0, 1], [1, 1], [3, 1], [3, 1], [4, 1], [3, 0.5, 2, 0.5]];
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.flat(), 3));
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(W.flatMap(w => [w[0], w[2] ?? 0, 0, 0]), 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(W.flatMap(w => [w[1], w[3] ?? 0, 0, 0]), 4));
    g.morphAttributes.position = [new T.Float32BufferAttribute(P.flatMap((p, i) => i === 3 ? [0, 0.01, 0] : [0, 0, 0]), 3)]; g.morphTargetsRelative = true;
    const mesh = new T.SkinnedMesh(g, new T.MeshBasicMaterial()); mesh.add(pel); mesh.updateMatrixWorld(true); mesh.bind(new T.Skeleton(bones));
    const before = P.map(p => p.slice()); const n = TB.toonBody(mesh, { ...TB.TOON, bulk: null, muscle: 0 }); const at = (i) => [g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i)];
    const hy = (i) => at(i)[1] - 1.7, by = (i) => before[i][1] - 1.7;   // above the Head bone (bind y 1.7)
    ck(n === 6, `moved the shaped vertices (${n})`);
    const lift = 0.1 * TB.TOON.neck;   // the neck (neck_01 to Head) is 0.1 long here
    ck(Math.abs((hy(2) - lift) / by(2) - TB.TOON.head) < 1e-4 && Math.abs((hy(3) - lift) / by(3) - TB.TOON.head) < 1e-4, 'head scales about the neck and rises by its share of the neck');
    ck(Math.abs(at(5)[1] - (1.7 + 0.02 * (1 + (TB.TOON.head - 1) * 0.5) + lift * 0.5)) < 1e-4, 'a half head / half neck vertex rises half as far');
    ck(Math.abs(at(4)[0] - 0.2 * (1 + TB.TOON.shoulder)) < 1e-4, 'shoulder moves out');
    ck(Math.abs(at(1)[0] - 0.14 * (1 - TB.TOON.waist)) < 1e-4 && Math.abs(at(0)[0] - 0.15 * (1 - TB.TOON.waist / 2)) < 1e-4, 'waist (spine_01) pulls in, pelvis half');
    ck(Math.abs((at(5)[2] - 0) / 0.05 - (1 + (TB.TOON.head - 1) * 0.5)) < 1e-4, 'a half head / half neck vertex blends');
    ck(Math.abs(g.morphAttributes.position[0].getY(3) - 0.01 * TB.TOON.head) < 1e-6, 'head morph deltas scale with the head');
    // the real crew: build, pose and animate without NaNs; the head is a bit bigger against the body than the old build
    let nan = 0; for (const kind of ['crew_m', 'crew_f']) { const h = m.makeHuman({ kind, seed: 3 }); ck(!!h, kind + ' built'); if (!h) continue; h.userData.human.update(0.2); h.updateMatrixWorld(true);
      h.traverse(o => { if (o.isSkinnedMesh) { const a = o.geometry.attributes.position.array; for (let i = 0; i < a.length; i += 97) if (!Number.isFinite(a[i])) nan++; } }); m.releaseHuman(h); }
    ck(nan === 0, 'no NaN positions');
    return { bad };
    } finally { Math.random = R0; }
  });
  console.log(`toon body: ${r.bad.length} problems`); if (r.bad.length) fail('toon body: ' + r.bad.slice(0, 6).join('; '));
});


S('galaxy', null, async () => {   // the bigger galaxy (js/galaxy.js + js/space.js): ~40 systems, lanes, jumps, star chart, themed sectors, world sites, saves
  const GX = await imp('js/galaxy.js'), SP = await imp('js/space.js'), AW = await imp('js/away.js'), PN = await imp('js/panels.js'), { ShipCore } = await imp('js/shipcore.js'), { ShipState, SYSTEMS } = await imp('js/crew.js'), { cleanShip } = await imp('js/save.js'), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  const fresh = (seed = 7) => { const ss = new ShipState(SHIPSM.SAINT_JOHN, 5); for (const s of SYSTEMS) ss.repair(s.id); const c = new ShipCore({ shipState: ss, mission: 'quiet_watch' }); c.space = new SP.Space({ seed }); return c; };
  // the map: same seed same map, other seed other map; every system reachable; names unique
  for (const seed of [1, 7, 12345, 99]) {
    const g = GX.makeGalaxy(seed, 'Home'), g2 = GX.makeGalaxy(seed, 'Home');
    ck(JSON.stringify(g) === JSON.stringify(g2), `galaxy ${seed} is deterministic`);
    ck(g.systems.length === GX.N_SYSTEMS, `galaxy ${seed} has ${GX.N_SYSTEMS} systems (${g.systems.length})`);
    ck(new Set(g.systems.map(s => s.name)).size === g.systems.length, `galaxy ${seed} names are unique`);
    ck(new Set(g.systems.map(s => s.seed)).size === g.systems.length, `galaxy ${seed} seeds are unique`);
    const seen = new Set([0]), q = [0]; while (q.length) { const i = q.shift(); for (const [a, b] of g.lanes) { const j = a === i ? b : b === i ? a : -1; if (j >= 0 && !seen.has(j)) { seen.add(j); q.push(j); } } }
    ck(seen.size === g.systems.length, `galaxy ${seed}: every system reachable by lanes (${seen.size})`);
    ck(new Set(g.systems.map(s => s.cls)).size >= 4 && new Set(g.systems.map(s => s.theme)).size >= 5, `galaxy ${seed} mixes star classes and themes`);
  }
  ck(JSON.stringify(GX.makeGalaxy(1).systems.map(s => s.name)) !== JSON.stringify(GX.makeGalaxy(2).systems.map(s => s.name)), 'another voyage seed, another map');
  // the home system is the sector the seed always made; other systems differ by class and theme
  { const S = new SP.Space({ seed: 7 }), old = SP.makeSector(7); ck(JSON.stringify(S.sector) === JSON.stringify(old), 'home sector unchanged by the galaxy');
    ck(S.galaxy.current().name === old.pois[0].name, 'chart names the home system after its star');
    const G = S.galaxy, kinds = new Set(); let worlds = 0, binary = 0;
    for (const s of G.systems.slice(1)) { const sec = SP.makeSector(s.seed, G.profile(s)); ck(sec.pois[0].name.startsWith(s.name), `${s.name}: star named for the system`); ck(sec.pois.filter(p => p.kind === 'planet' || p.kind === 'giant').length >= 1, `${s.name} has planets`);
      ck(sec.pois.every(p => Array.isArray(p.finds) && Number.isFinite(p.r) && p.pos.every(Number.isFinite)), `${s.name}: every contact sane`);
      if (s.theme === 'graveyard') ck(sec.pois.filter(p => p.kind === 'derelict').length >= 4, `${s.name}: a wreck field has wrecks`);
      if (s.theme === 'trade') ck(sec.pois.filter(p => p.kind === 'station').length >= 3, `${s.name}: a trade hub has stations`);
      if (s.cls === 'binary') { binary++; ck(sec.pois.filter(p => p.kind === 'star').length === 2, `${s.name}: binary has two stars`); }
      for (const p of sec.pois) { if (p.world) { worlds++; kinds.add(p.world); ck(SP.WORLD_COLOR[p.world] === p.color, `${p.name}: world colour`); } } }
    ck(kinds.size >= 4 && worlds > 30, `worlds vary (${[...kinds]}, ${worlds})`);
    // away sites: planets of different worlds have different caves; wreck-field wrecks are hulks
    const looks = new Set(); for (const s of G.systems.slice(1, 14)) { const sec = SP.makeSector(s.seed, G.profile(s)); for (const p of sec.pois) { const k = AW.siteKind(p); if (!k) continue; const l = AW.siteLook(p, k); looks.add(l.label || k); if (k === 'caves' && p.world && p.world !== 'rocky') ck(l.label === AW.WORLD_SITES[p.world].label && l.extra.length === 3, `${p.name}: ${p.world} caves`); } }
    ck(looks.size >= 5, `away sites vary by world (${[...looks]})`);
    const ice = { id: 'planet3', name: 'Test III', kind: 'planet', world: 'ice' }, d = AW.siteData(ice); ck(d && d.pal.fog === AW.WORLD_SITES.ice.pal.fog && /^Ice caves/.test(d.siteName), `an ice world's site is ice caves (${d?.siteName})`); }
  // jumps: refused near the star, without warp, off-lane; a jump takes time, drops you in the new system, charts its neighbours
  { const c = fresh(), S = c.space, G = S.galaxy, n = G.neighbours()[0], far = G.systems.find(s => s.id !== G.cur && !G.linked(G.cur, s.id));
    ck(!S.canJump(far.id, c).ok, 'no jump off the lanes'); ck(!S.canJump(G.cur, c).ok, 'no jump to where you are');
    const keep = S.pos; S.pos = [0, 0, 0.1 * SP.AU]; ck(/star/.test(S.canJump(n.id, c).why || ''), 'too close to the star'); S.pos = keep;
    const got = []; c.on(ev => ev.type === 'space' && got.push(ev.what));
    G.pick = n.id; const r = PN.setControl(c, 'nav', 'jump_go', true); ck(r.ok && S.jump?.to === n.id && c.helm.warp >= 1, `nav panel engages the jump (${JSON.stringify(S.jump)})`);
    ck(/^to /.test(PN.controlValue(c, 'nav', 'ro_jump')), 'jump readout shows the jump');
    const was = S.sector.seed; for (let i = 0; i < 10; i++) { c.tick(0.5); S.tick(0.5, c); } ck(S.sector.seed === was && S.jump, 'still in the corridor after 5 s');
    for (let i = 0; i < 120 && S.jump; i++) { c.tick(0.5); S.tick(0.5, c); }
    ck(!S.jump && G.cur === n.id && S.sector.seed === n.seed && got.includes('system'), `arrived at ${n.name} (${got})`);
    ck(c.helm.warp === 0 && G.visited.has(n.id) && G.neighbours().every(x => G.known(x.id)), 'out of warp, visited, neighbours charted');
    ck(S.sector.pois[0].name.startsWith(n.name), 'the sector is the new system');
    // a course plotted in this system cannot be engaged from the corridor to the next
    { const c = fresh(), S = c.space; S.jumpTo(S.galaxy.neighbours()[0].id, c); c.tick(0.5); S.courseTo(S.nearest(1)[0].id, c); ck(!S.engage(c).ok && S.jump && c.helm.warp >= 1, 'engaging a local course does not drop the jump'); }
    // a dropped jump stays home
    const c2 = fresh(), S2 = c2.space, n2 = S2.galaxy.neighbours()[0]; S2.jumpTo(n2.id, c2); for (let i = 0; i < 4; i++) S2.tick(0.5, c2); c2.setWarp(0); S2.tick(0.5, c2); ck(!S2.jump && S2.galaxy.cur === 's0', 'dropping out of warp loses the jump');
    const c9 = fresh(), S9 = c9.space; S9.jumpTo(S9.galaxy.neighbours()[0].id, c9); c9.tick(0.5); c9.scram(); for (let i = 0; i < 80; i++) c9.tick(0.5); ck(!S9.jump && S9.galaxy.cur === 's0', 'so does losing the engines on the way');
    // save and load: the system, chart and sector come back
    const j = cleanShip({ core: c.persist(), space: S.toJSON() }); ck(j.space.galaxy?.cur === n.id, 'save keeps the chart');
    const L = new SP.Space({ seed: 7 }).load(j.space); ck(L.galaxy.cur === n.id && L.sector.seed === n.seed && JSON.stringify(L.sector.pois.map(p => p.name)) === JSON.stringify(S.sector.pois.map(p => p.name)), 'load puts you back in that system');
    ck(L.galaxy.visited.size === 2, 'load keeps visited systems');
    const L2 = new SP.Space({ seed: 4242 }).load(j.space); ck(L2.galaxy.map.seed === 7 && L2.galaxy.cur === n.id && L2.sector.seed === n.seed, 'a new run loads the saved voyage chart');
    const junk = cleanShip({ core: {}, space: { seed: 7, galaxy: { cur: '<x>', visited: ['s99', 'zz', 's1'], charted: 'no' } } }); ck(!junk.space.galaxy.cur && junk.space.galaxy.visited.length === 2, 'junk chart ids dropped');
    // flying past the edge comes in along a lane
    const c3 = fresh(), S3 = c3.space, G3 = S3.galaxy; S3.pos = [SP.EDGE * 0.999, 0, 0]; c3.setCourse(270, 0); c3.flight.heading = 270; c3.setWarp(7); for (let i = 0; i < 40 && G3.cur === 's0'; i++) { c3.tick(0.5); S3.tick(0.5, c3); }
    ck(G3.cur !== 's0' && G3.linked('s0', G3.cur) && S3.sector.seed === G3.current().seed, `past the edge: into a neighbour (${G3.cur})`);
    // long-range scan charts more; the chart svg marks the ship and pick
    const c4 = fresh(), G4 = c4.space.galaxy, before = G4.charted.size; PN.setControl(c4, 'science', 'scan_long', true); ck(G4.charted.size >= before, 'long-range scan charts nearby systems');
    G4.pick = G4.neighbours()[0].id; const svg = GX.chartSVG(G4); ck(/stroke="#7fd37a"/.test(svg) && /stroke="#f7a541"/.test(svg) && (svg.match(/data-sys=/g) || []).length === GX.N_SYSTEMS, 'chart draws every star, the ship and the pick');
  }
  console.log(`galaxy: ${bad.length} problems`); if (bad.length) fail('galaxy: ' + bad.slice(0, 6).join('; '));
});
S('release-polish', null, async () => {   // step 11 release polish: tutorial voyage (js/voyagecoach.js), text size / reduce motion (js/a11y.js), options + share + credits markup
  const VC = await imp('js/voyagecoach.js'), A = await imp('js/a11y.js'), { createSave } = await imp('js/save.js'), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  // tutorial voyage: silent until seated at nav / helm, then pick -> jump -> arrive; a lost jump goes back to "engage"
  { const v = new VC.VoyageCoach(false), q = { space: true, seat: null, pick: 's0', cur: 's0', jumping: false }, run = (n = 2) => { let r = null; for (let i = 0; i < n * 10; i++) r = v.tick(0.1, q) || r; return r; };
    run(); ck(!v.active && !v.view(q), 'voyage coach waits off the console');
    q.seat = 'ops'; run(); ck(!v.active, 'voyage coach ignores other stations');
    q.seat = 'nav'; run(); ck(v.active && v.step === 0 && /Warp to system/.test(v.view(q).s), 'starts at nav on the pick step');
    q.pick = 's3'; run(); ck(v.step === 1 && v.view(q).t === VC.VOYAGE_STEPS[1].t, 'pick done -> engage');
    q.jumping = true; run(); ck(v.step === 2, 'jump started -> arrive');
    q.jumping = false; run(); ck(v.step === 1, 'jump lost -> engage again');
    q.jumping = true; run(); q.jumping = false; q.cur = 's3'; const r = run(); ck(r === 'finished' && !v.active && v.view(q)?.end, `arrival finishes (${r}, step ${v.step})`);
    run(10); ck(!v.view(q), 'finish card times out');
    const d = new VC.VoyageCoach(true); q.cur = 's0'; for (let i = 0; i < 5; i++) d.tick(0.1, q); ck(!d.active && !d.view(q), 'done coach stays quiet');
    const s = new VC.VoyageCoach(false); q.seat = 'helm'; q.pick = null; s.tick(0.1, q); ck(s.active && /Navigation/.test(s.view(q).s), 'helm points to navigation'); ck(s.skip() && !s.active, 'Y skips');
    const aw = new VC.VoyageCoach(false); aw.tick(0.1, q); q.seat = null; for (let i = 0; i < 250; i++) aw.tick(0.1, q); ck(aw.active && !aw.view(q), 'lesson card goes when you leave the console'); q.seat = 'helm'; aw.tick(0.1, q); ck(!!aw.view(q), 'and comes back when you sit again');
    const ns = new VC.VoyageCoach(false); ns.tick(0.1, { space: false, seat: 'nav' }); ck(!ns.active, 'no galaxy, no voyage training'); }
  // accessibility helpers
  ck(A.textScale(1.16) === 1.15 && A.textScale('1.5') === 1.5 && A.textScale('x') === 1 && A.textScale(9) === 1.5, 'text size snaps to the steps');
  ck(A.reduceMotion({}, true) && !A.reduceMotion({ rm: false }, true) && A.reduceMotion({ rm: true }, false) && !A.reduceMotion({}, false), 'reduce motion follows the system until chosen');
  { const cls = new Set(), vars = {}, doc = { body: { classList: { toggle: (c, on) => on ? cls.add(c) : cls.delete(c) } }, documentElement: { style: { setProperty: (k, v) => { vars[k] = v; } } } };
    let r = A.applyA11y(doc, { ts: 1.3, rm: true }); ck(r.ts === 1.3 && r.rm && cls.has('ts-on') && cls.has('rm') && vars['--ui-text'] === '1.3', 'applyA11y sets classes and scale');
    r = A.applyA11y(doc, { ts: 1 }, false); ck(!cls.has('ts-on') && !cls.has('rm') && vars['--ui-text'] === '1', 'applyA11y clears them'); }
  // the save keeps text size and reduce motion clean
  { const mem = new Map(), st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) }, S = createSave(st);
    S.setCfg({ ...S.cfg(), ts: 1.3, rm: true }); const c = createSave(st).cfg(); ck(c.ts === 1.3 && c.rm === true, `cfg keeps ts / rm (${c.ts}, ${c.rm})`);
    S.setCfg({ ...S.cfg(), ts: 'huge', rm: 'yes' }); const c2 = createSave(st).cfg(); ck(c2.ts === 1 && c2.rm === undefined, `cfg cleans bad ts / rm (${c2.ts}, ${c2.rm})`); }
  // markup: options screen, a11y controls, share button, link preview tags, credits
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  for (const id of ['optbtn', 'options', 'optslot', 'optback', 'sharebtn', 'sharemsg', 'tssel', 'rmon', 'coachreset']) ck(html.includes(`id="${id}"`), 'index.html has #' + id);
  for (const m of ['og:title', 'og:description', 'og:image', 'og:url', 'twitter:card', 'name="description"']) ck(html.includes(m), 'link preview tag ' + m);
  const img = html.match(/og:image" content="[^"]*\/(assets\/[^"]+)"/)?.[1]; let buf = null; try { buf = img && readFileSync(join(ROOT, img)); } catch { /* missing */ }
  ck(buf && buf[0] === 0xff && buf[1] === 0xd8 && buf.length < 400e3, `share image ${img} is a small jpeg`);
  ck(/Ships &amp; galaxy/.test(html) && /<b>Sound:<\/b>/.test(html), 'credits name ships, galaxy and sound');
  ck(readFileSync(join(ROOT, 'js/coach.js'), 'utf8').includes("from './voyagecoach.js'"), 'coach draws the voyage training');
  console.log(`release-polish: ${bad.length} problems`); if (bad.length) fail('release-polish: ' + bad.slice(0, 6).join('; '));
});
S('panels', null, async () => {   // station panels (js/panels.js): every control does what it says, and the save keeps the ship slot clean
  const SP = await imp('js/space.js'), PN = await imp('js/panels.js'), { ShipCore, MAX_WARP } = await imp('js/shipcore.js'), { ShipState, SYSTEMS } = await imp('js/crew.js'), { createSave, cleanShip } = await imp('js/save.js'), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  const fresh = () => { const ss = new ShipState(SHIPSM.SAINT_JOHN, 5); for (const s of SYSTEMS) ss.repair(s.id); return new ShipCore({ shipState: ss, mission: 'quiet_watch' }); };
  let n = 0;
  for (const c of PN.ALL_CONTROLS()) {
    const core = fresh(); n++;
    if (c.type === 'readout') { ck(PN.setControl(core, c.pid, c.id, 1).ok === false, `${c.pid}.${c.id} readout takes no input`); ck(PN.controlValue(core, c.pid, c.id) != null, `${c.pid}.${c.id} reads`); continue; }
    if (c.type === 'toggle') { const v0 = PN.controlValue(core, c.pid, c.id), r = PN.setControl(core, c.pid, c.id, 'flip'); ck(r.ok && r.value === !v0, `${c.pid}.${c.id} flips`); continue; }
    if (c.type === 'select') { core.space = new SP.Space({ seed: 3 }); for (const [k] of PN.optsOf(c, core)) { const r = PN.setControl(core, c.pid, c.id, k); ck(r.ok && r.value === k, `${c.pid}.${c.id} -> ${k} (${r.value})`); } ck(!PN.setControl(core, c.pid, c.id, 'nope').ok, `${c.pid}.${c.id} refuses a bad key`); continue; }
    if (c.type === 'lever' || c.type === 'valve') { for (const x of [c.min, c.max, (c.min + c.max) / 2]) { const r = PN.setControl(core, c.pid, c.id, x); ck(r.ok && r.value >= c.min - 1e-9 && r.value <= c.max + 1e-9, `${c.pid}.${c.id} = ${x} -> ${r.value}`); }
      ck(PN.setControl(core, c.pid, c.id, c.max * 9 + 5).value <= c.max, `${c.pid}.${c.id} clamps`); continue; }
    if (c.type === 'button') { ck(PN.setControl(core, c.pid, c.id, true).ok, `${c.pid}.${c.id} presses`); continue; }
    if (c.type === 'chart') { core.space = new SP.Space({ seed: 3 }); ck(PN.setControl(core, c.pid, c.id, 1).ok === false, `${c.pid}.${c.id} chart takes no input`); const m = PN.panelModel(core, c.pid).groups.flatMap(g => g.controls).find(x => x.id === c.id); ck(/^<svg[\s\S]*<\/svg>$/.test(m.svg || ''), `${c.pid}.${c.id} draws an svg`); continue; }
    bad.push(`${c.pid}.${c.id}: unknown type ${c.type}`);
  }
  { const c = fresh(); PN.setControl(c, 'helm', 'warp', 6); for (let i = 0; i < 100; i++) c.tick(0.1); ck(c.flight.warp > 1, 'helm warp lever engages warp'); PN.setControl(c, 'helm', 'allstop', true); for (let i = 0; i < 20; i++) c.tick(0.1); ck(c.flight.warp === 0, 'all stop drops warp');
    PN.setControl(c, 'helm', 'turn_port', true); ck(c.helm.heading === 80, `port 10 from 090 is 080 (${c.helm.heading})`); PN.setControl(c, 'helm', 'warp', 0.6); ck(c.helm.warp === 0, 'warp under 1 is off');
    PN.setControl(c, 'ops', 'brk_hotel', false); c.tick(0.1); ck(c.brown.has('hotel'), 'ops breaker opens a power group'); PN.setControl(c, 'ops', 'alert', 'red'); c.tick(0.1); ck(c.alert.level === 'red' && c.shields.up, 'ops red alert raises shields');
    PN.setControl(c, 'reactor', 'coolant', 0.3); ck(Math.abs(PN.controlValue(c, 'coolant', 'coolant') - 0.3) < 1e-9, 'one coolant valve, seen from two panels');
    c.state.damage('computer', 0.95); ck(!PN.setControl(c, 'helm', 'allstop', true).ok && PN.setControl(c, 'reactor', 'coolant', 0.5).ok, 'computer offline darkens bridge consoles, not hand valves'); }
  { const c = fresh(), said = [], ctx = { condition: (v) => said.push('cond:' + v), announce: (t) => said.push('pa:' + t), openRadio: () => said.push('radio'), internalScan: (g) => said.push('scan:' + g), say: (t) => said.push('say:' + t), lastMessage: () => 'Bridge: hello' };
    PN.setControl(c, 'command', 'alert', 'red', ctx); ck(said.includes('cond:red') && c.alert.level === 'green', 'the chair sets the condition through the alert system, not the core directly');
    PN.setControl(c, 'comms', 'pa_stations', true, ctx); PN.setControl(c, 'comms', 'radio', true, ctx); ck(said.some(x => x.startsWith('pa:All hands')) && said.includes('radio'), 'comms announces and opens the radio');
    ck(PN.controlValue(c, 'comms', 'ro_last', ctx) === 'Bridge: hello', 'comms shows the last message');
    PN.setControl(c, 'science', 'sensors', 'passive'); PN.setControl(c, 'science', 'scan_internal', true, ctx); ck(said.includes('scan:coarse') && c.power.sensors.demand === 40, 'passive sensors: low draw, coarse internal scan');
    PN.setControl(c, 'science', 'sensors', 'survey'); ck(c.power.sensors.demand === 130, 'survey sensors draw the most');
    PN.setControl(c, 'command', 'viewscreen', 'status'); ck(c.viewscreen === 'status', 'the chair switches the viewscreen');
    PN.setControl(c, 'nav', 'course', 200); PN.setControl(c, 'nav', 'reverse', true); ck(c.helm.heading === 20, `reverse course from 200 is 020 (${c.helm.heading})`); PN.setControl(c, 'nav', 'mission_course', true); ck(c.helm.heading === 90, 'mission course for a quiet watch is 090');
    ck(PN.controlValue(c, 'damage', 'ro_faults', { faults: () => [] }).startsWith('none') && PN.controlValue(c, 'damage', 'ro_faults', { faults: () => [{ name: 'EPS Power Grid', status: 'degraded' }] }) === 'EPS Power Grid degraded', 'damage control lists the faults');
    const sent = []; PN.setControl(c, 'damage', 'dc_send', true, { sendTeam: () => sent.push(1) }); PN.setControl(c, 'damage', 'dc_report', true, { faults: () => [], announce: (t) => sent.push(t) }); ck(sent[0] === 1 && /all systems nominal/.test(sent[1]), 'damage control sends a team and reports to the bridge');
    PN.setControl(c, 'life', 'scrubbers', 'boost'); ck(c.power.life.demand === 130, 'life support boost draws more'); PN.setControl(c, 'fields', 'sif', 0.3); ck(c.warpCap() === 0 && PN.panelModel(c, 'fields').groups[0].controls[0].note === 'too weak for warp', 'SIF lever: too weak for warp');
    PN.setControl(c, 'power', 'priority', 'shields'); ck(c.priority[0] === 'shields' && PN.panelModel(c, 'power').groups[2].controls[2].text.startsWith('1 Shields'), 'power panel moves shields to the front of the feed');
    ck(PN.panelModel(c, 'damage', { faults: () => [{ name: 'x', status: 'offline' }] }).groups[0].controls[0].warn, 'readout warnings see the game context'); }
  { const beams = (n) => PN.panelModel(fresh(), 'transporter', { decks: () => n }).groups[0].controls.filter(x => /^beam\d/.test(x.id) && !x.hide).length; ck(beams(5) === 5 && beams(3) === 3, `a beam button per deck aboard (${beams(5)}, ${beams(3)})`); }
  { const c = fresh(), got = [], ctx = { beamTo: (i) => got.push('beam' + i), replicate: (w) => got.push('rep:' + w), terminal: () => got.push('term'), medScan: () => got.push('scan'), heal: (n) => got.push('heal' + n), say: (t, k) => got.push('say:' + t), internalScan: (g) => got.push('iscan:' + g), announce: (t) => got.push('pa:' + t), faults: () => [] };
    PN.setControl(c, 'transporter', 'beam3', true, ctx); PN.setControl(c, 'replicator', 'rep_coffee', true, ctx); PN.setControl(c, 'replicator', 'rep_spanner', true, ctx); PN.setControl(c, 'computer', 'terminal', true, ctx); PN.setControl(c, 'sickbay', 'med_scan', true, ctx); PN.setControl(c, 'sickbay', 'med_treat', true, ctx);
    ck(['beam2', 'rep:cup', 'rep:spanner', 'term', 'scan', 'heal40'].every(x => got.includes(x)), 'deck 2 to 4 panels reach the game: ' + got.join());
    c.state.damage('transport', 0.99); got.length = 0; PN.setControl(c, 'transporter', 'beam1', true, ctx); ck(!got.includes('beam0'), 'transporter offline: no beam (' + got.join() + ')');
    PN.setControl(c, 'security', 'isensors', false); PN.setControl(c, 'security', 'sec_scan', true, ctx); ck(!got.includes('iscan:fine') && c.effects({}).lifeScan === false, 'internal sensors off: no crew scan');
    ck(PN.setControl(c, 'airlock', 'airlock', 'inner').ok && !PN.setControl(c, 'airlock', 'airlock', 'outer').ok && c.fix.airlock === 'inner', 'airlock interlock: never both doors');
    PN.setControl(c, 'shuttlebay', 'bayfield', false); PN.setControl(c, 'shuttlebay', 'baydoors', true); ck(PN.controlValue(c, 'shuttlebay', 'ro_bay') === 'OPEN TO SPACE', 'bay doors open with the field down: open to space');
    PN.setControl(c, 'holo', 'safeties', false); ck(c.effects({}).holoMul > 1, 'holo safeties off: the holo-playroom bites');
    c.setBreaker('hotel', false); c.tick(0.1); got.length = 0; PN.setControl(c, 'replicator', 'rep_meal', true, ctx); ck(!got.includes('rep:tray'), 'replicator without hotel power makes nothing');
    const j = JSON.parse(JSON.stringify(c)), c2 = fresh(); c2.load(j); ck(c2.fix.airlock === 'inner' && c2.fix.bayDoors === true && c2.fix.holoSafe === false, 'deck 2 to 4 settings survive a save round trip'); }
  ck(PN.stationFor('pad', 'transporter') === 'transporter' && PN.stationFor('replicator', 'mess') === 'replicator' && PN.stationFor('biobed', 'sickbay') === 'sickbay' && PN.stationFor('holocube', 'holodeck') === 'holo' && PN.stationFor('servers', 'computer') === 'computer', 'deck 2 to 4 fittings open their panels');
  ck(PN.stationFor('helm', 'bridge') === 'helm' && PN.stationFor('console', 'bridge') === 'science' && PN.stationFor('chair', 'bridge') === 'command' && PN.stationFor('chair', 'mess') === null && PN.stationFor('navstation', 'bridge') === 'nav' && PN.stationFor('commsstation', 'bridge') === 'comms' && PN.stationFor('console', 'engineering') === 'damage' && PN.stationFor('scrubber', 'engineering') === 'life' && PN.stationFor('fieldgen', 'engineering') === 'fields' && PN.stationFor('heatexch', 'plant') === 'coolant' && PN.stationFor('console', 'mess') === null, 'stations map to panels');
  { const m = PN.panelModel(fresh(), 'ops'); ck(m.groups.flatMap(g => g.controls).filter(c => c.type === 'toggle').length === 7, 'ops shows seven breakers'); ck(m.groups[1].controls.some(c => c.note.includes('MW')), 'breakers show their draw'); }
  // every station kind the Saint John's (and the Fredericton's) rooms put down opens a panel somewhere on the ship
  for (const SH of SHIPSM.NOMINAL_SHIPS) { const decks = GEN.genShip(SH, 1), got = new Set(); for (const d of decks) for (const p of d.props) { const st = PN.stationFor(p.kind, d.room[p.ty]?.[p.tx]); if (st) got.add(st); }
    for (const pid of Object.keys(PN.PANELS)) ck(got.has(pid), `the ${SH.name} has a station for the ${pid} panel`); }
  { const mem = new Map(), st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) }, S = createSave(st), core = fresh();
    core.setBreaker('hotel', false); core.setCoolant(0.35); ck(S.setShip({ core: core.persist() }), 'ship slot saves'); const S2 = createSave(st), back = S2.ship();
    ck(back.core.breakers.hotel === false && back.core.reactor.coolant === 0.35, 'ship slot reloads ' + JSON.stringify(back)); ck(cleanShip({ core: { reactor: { setting: 'x<script>' }, breakers: { 'bad key!': 1 } } }).core.reactor.setting === undefined, 'junk is dropped');
    const ce = cleanShip({ core: { fields: { sif: 9, dampers: 0, gravity: 0 }, scrubbers: 'boost', priority: ['sensors', 'BAD', 4] } }).core; ck(ce.fields.sif === 1 && ce.fields.gravity === 0.3 && ce.fields.dampers === false && ce.scrubbers === 'boost' && ce.priority.join() === 'sensors', 'fields, scrubbers and feed order are kept, clamped ' + JSON.stringify(ce));
    ck(JSON.parse(S2.exportJSON()).ship?.core, 'export carries the ship slot'); S2.reset(); ck(S2.ship() === null, 'reset clears it'); }
  console.log(`panels: ${n} controls, ${bad.length} problems`); if (bad.length) fail('panels: ' + bad.slice(0, 6).join('; '));
});
S('voices', null, async () => {   // crew voices / tags / lift lines over every ship x 3 seeds (js/voice.js + js/crew.js in node; personas from assets/data/personas.json)
const V = await imp('js/voice.js'); V.setPersonas(JSON.parse(readFileSync(join(ROOT, 'assets/data/personas.json'), 'utf8')));
const vox = await (async () => {
  const { SHIPS } = SHIPSM, { makeComplement } = await imp('js/crew.js');
  const bad = [], all = V.allTags(), sig = (r) => r.people.map(p => V.voiceSig(p.voice, p.tags)); let people = 0, tagTotal = 0, personas = 0;
  if (!V.havePersonas()) bad.push('personas.json not loaded');
  for (const ship of SHIPS) for (const seed of [1, 7, 4242]) {
    const a = makeComplement(ship, seed), b = makeComplement(ship, seed), sa = sig(a);
    if (JSON.stringify(sa) !== JSON.stringify(sig(b)) || JSON.stringify(a.people.map(p => p.persona)) !== JSON.stringify(b.people.map(p => p.persona))) bad.push(`${ship.name}/${seed}: voices not deterministic`);
    if (new Set(sa).size !== sa.length) bad.push(`${ship.name}/${seed}: two people share a voice+tag set`);
    if (new Set(a.people.map(p => p.voice.hash)).size !== a.people.length) bad.push(`${ship.name}/${seed}: voice hash collision`);
    for (const p of a.people) {
      people++; tagTotal += p.tags.length; if (p.persona) personas++;
      if (p.tags.length < 8 || p.tags.length > 14) bad.push(`${p.short}: ${p.tags.length} tags`);
      for (const c of V.CATEGORIES) if (!p.tags.some(t => V.catOf(t) === c)) bad.push(`${p.short}: no ${c} tag`);
      const cf = V.conflictsIn(p.tags); if (cf.length) bad.push(`${p.short}: conflicts ${JSON.stringify(cf)}`);
      for (const t of p.tags) if (!all.includes(t)) bad.push(`${p.short}: unknown tag ${t}`);
      const v = p.voice; if (!(v.pitch >= 0.5 && v.pitch <= 1.8 && v.rate >= 0.7 && v.rate <= 1.5 && v.volume >= 0.5 && v.volume <= 1 && v.formant >= 0.8 && v.formant <= 1.25 && v.breath >= 0 && v.breath <= 1 && v.rough >= 0 && v.rough <= 1 && v.vibrato >= 0 && v.vibrato <= 1 && Number.isInteger(v.hash))) bad.push(`${p.short}: voice out of range`);
    }
    if (bad.length > 8) break;
  }
  const noFx = all.filter(t => !V.hasEffect(t)), extra = Object.keys(V.TAG_EFFECTS).filter(t => !all.includes(t));
  let asym = 0; for (const [t, cs] of Object.entries(V.CONFLICTS)) for (const c of cs) if (!V.CONFLICTS[c]?.includes(t)) asym++;
  const bodies = {}; for (const p of makeComplement(SHIPS[0], 1).people) (bodies[p.body] ||= []).push(p.voice.pitch); const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  // lift lines: 30 sampled people x random destinations
  const ship = SHIPS[2], R = makeComplement(ship, 3), lines = [], lbad = []; let sd = 5; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 30; k++) {
    const p = R.people[Math.floor(rnd() * R.people.length)], rooms = ['Bridge', 'Engineering', 'Sickbay', 'Galley', 'Cargo', 'Lab'].filter(() => rnd() < 0.4), d = { deckNo: 1 + Math.floor(rnd() * 9), zone: ['Command', 'Habitat', 'Services', 'Engineering'][Math.floor(rnd() * 4)], rooms };
    const l = V.liftLine(p, d), lo = l.toLowerCase(), place = V.pickPlace(p, d).toLowerCase(); lines.push(l);
    if (!l || !(lo.includes(V.numWord(d.deckNo)) || lo.includes(String(d.deckNo)) || (place && lo.includes(place.slice(2))))) lbad.push(`${p.short}: "${l}" for deck ${d.deckNo} ${place}`);
    if (V.liftLine(p, d) !== l) lbad.push('liftLine not deterministic');
  }
  // tag-shaped examples from the spec
  const mk = (tags, extra = {}) => ({ id: 1, rank: 2, dept: 'command', body: 'crew_m', voice: { hash: 5 }, tags, ...extra }), D1 = { deckNo: 1, zone: 'Command', rooms: ['Bridge'] }, DE = { deckNo: 5, zone: 'Engineering', rooms: ['Engineering'] };
  const ex = { terse: V.liftLine(mk(['speech:terse', 'lift:one-word']), D1), formal: V.liftLine(mk(['speech:formal', 'lift:full-sentence']), D1), casual: V.liftLine(mk(['speech:casual', 'lift:names-place']), DE), mumble: V.liftLine(mk(['lift:mumbles', 'lift:names-place']), DE), please: V.liftLine(mk(['lift:says-please', 'lift:says-deck-number']), D1) };
  const exOk = /^Bridge\.$/.test(ex.terse) && /^Deck one, the bridge, please\.$/.test(ex.formal) && /^(Uh|Yeah|Okay), engineering\.$/.test(ex.casual) && /^…ngineering\.$/.test(ex.mumble) && /please/.test(ex.please);
  return { people, avgTags: +(tagTotal / people).toFixed(1), personas, bad, noFx, extra, asym, tags: all.length, pitch: Object.fromEntries(Object.entries(bodies).map(([k, a]) => [k, +avg(a).toFixed(2)])), lbad, sample: lines.slice(0, 4), ex, exOk };
})();
console.log('voices:', JSON.stringify({ ...vox, bad: vox.bad.slice(0, 4) }));
{ const o = vox; if (!(o.bad.length === 0 && o.noFx.length === 0 && o.extra.length === 0 && o.asym === 0 && o.personas === o.people && o.lbad.length === 0 && o.exOk && o.pitch.crew_heavy < o.pitch.crew_m && o.pitch.crew_m < o.pitch.crew_f2)) fail('crew voices: ' + JSON.stringify({ bad: o.bad.slice(0, 3), noFx: o.noFx.slice(0, 3), extra: o.extra, asym: o.asym, lbad: o.lbad.slice(0, 3), exOk: o.exOk, ex: o.ex })); }
});
S('second-ship', null, async () => {   // step 9: USF Fredericton (a 3-deck scout) next to the Saint John, the title-screen pick, a save slot per ship, and other ships hail you by name
  const SP = await imp('js/shippick.js'), { createSave } = await imp('js/save.js'), { Traffic } = await imp('js/traffic.js'), C = await imp('js/crew.js'), bad = [], ck = (c, m) => { if (!c) bad.push(m); };
  const { SAINT_JOHN, FREDERICTON, NOMINAL_SHIPS, CLASSES } = SHIPSM, mem = new Map(), st = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
  ck(NOMINAL_SHIPS[0] === SAINT_JOHN && NOMINAL_SHIPS.includes(FREDERICTON), 'Saint John first, Fredericton on the list');
  ck(FREDERICTON.decks === 3 && CLASSES.fredericton.length < CLASSES.saintjohn.length, 'the Fredericton is the smaller ship');
  { const a = GEN.genShip(SAINT_JOHN, 1), b = GEN.genShip(FREDERICTON, 1), open = (ds) => ds.reduce((n, d) => n + d.openTiles.length, 0); ck(open(b) < open(a) * 0.8, `less deck to walk (${open(b)} vs ${open(a)} tiles)`); }
  ck(SP.readShipChoice('', null) === 'saintjohn', 'default ship: Saint John'); ck(SP.readShipChoice('?ship=fredericton', null) === 'fredericton', '?ship= picks the ship');
  ck(SP.readShipChoice('?ship=nope', null) === 'saintjohn', 'a bad ?ship= falls back'); SP.saveShipChoice('fredericton', st); ck(SP.readShipChoice('', st) === 'fredericton', 'the pick is remembered');
  ck(SP.nominalShip('fredericton') === FREDERICTON && SP.nominalShip('x') === SAINT_JOHN, 'nominalShip maps ids'); ck(/Fredericton Class scout · 92 m · 3 decks/.test(SP.shipSummary('fredericton')), 'summary line: ' + SP.shipSummary('fredericton'));
  { const S = createSave(st); S.setShip({ core: { reactor: { setting: 0.5 } } }); S.setShip({ core: { reactor: { setting: 0.8 } } }, 'fredericton');
    const S2 = createSave(st); ck(S2.ship()?.core.reactor.setting === 0.5 && S2.ship('saintjohn')?.core.reactor.setting === 0.5, 'Saint John keeps the plain slot');
    ck(S2.ship('fredericton')?.core.reactor.setting === 0.8, 'Fredericton has its own slot'); S2.setShip(null, 'fredericton'); ck(S2.ship('fredericton') === null && S2.ship()?.core.reactor.setting === 0.5, 'a new voyage on one ship leaves the other'); }
  { const T = new Traffic({ seed: 3, shipName: 'Fredericton' }); ck(T.shipName === 'Fredericton' && new Traffic().shipName === 'Saint John', 'other ships know which ship you are'); }
  { const r = C.makeComplement(FREDERICTON, 5); ck(r.people.length >= 30 && r.people.length <= C.makeComplement(SAINT_JOHN, 5).people.length, `crew of ${r.people.length}`); }
  console.log(`second ship: ${bad.length} problems`); if (bad.length) fail('second ship: ' + bad.slice(0, 6).join('; '));
});
S('pace-presets', null, async () => {   // First watch / Crunch / Standard scale the clock, duty, tasks and phases (js/pace.js through the modules newRun wires them into)
  const PC = await imp('js/pace.js'), K = await imp('js/clock.js'), C = await imp('js/crew.js'), D = await imp('js/duty.js'), PH = await imp('js/phases.js'), { SHIPS } = SHIPSM;
  const duties = JSON.parse(readFileSync(join(ROOT, 'assets/data/duties.json'), 'utf8')), ship = SHIPS[0], seed = 4242, roster = C.makeComplement(ship, seed), player = D.pickBillet(roster, seed); player.isPlayer = true;
  const snap = (id) => { const pace = PC.paceFor(id), clock = new K.ShipClock({ seed }); clock.assign(roster); clock.setPace(pace.T); const ss = new C.ShipState(ship, seed); ss.paceT = pace.T;   // as js/main.js setupDuty
    const duty = new D.Duty({ player, roster, clock, duties, shipState: ss, seed, mission: D.pickMission ? D.pickMission(seed) : 'quiet_watch', pace }), ph = new PH.Phases({ shipState: ss, roster, duty, seed, pace });
    return { id: pace.id, T: clock.paceT, rate: +clock.rate.toFixed(5), firstDue: Math.round(Math.min(...duty.loops.map(l => l.next))), period0: duty.loops[0]?.period, run: ph.runLength, phaseAt: ph.phaseAt[4], firstTask: Math.round(Math.min(...duty.tasks.map(t => t.at_s), 1e9)), cascadeT: ss.paceT }; };
  const r = { first: snap('first'), crunch: snap('crunch'), std: snap('standard'), read: [PC.readPace('?pace=crunch', null).id, PC.readPace('', null, true).id, PC.paceFor('nope').id] };
  console.log('pace presets:', JSON.stringify(r));
  if (!(r.first.T === 2.5 && r.first.firstDue >= 180 && r.first.firstTask >= 240 && r.first.run === 3000 && r.first.phaseAt === 2400 && r.crunch.T === 0.7 && r.crunch.run === 840 && r.std.T === 1 && r.std.run === 1200 && r.first.rate < r.std.rate && r.std.rate < r.crunch.rate && r.read.join() === 'crunch,standard,standard')) fail('pace presets ' + JSON.stringify(r));
});

S('perf-governor', null, async () => {   // auto-quality ladder (js/perfgov.js): steps down in order, recovers with hysteresis, ignores spikes, honours a manual choice
  const { Governor, LEVELS, applyLevel } = await imp('js/perfgov.js'), run = (g, ms, secs) => { let ch = []; for (let i = 0; i < secs * 1000 / ms; i++) { const r = g.tick(ms); if (r >= 0) ch.push(r); } return ch; };
  const r = {}; let g = new Governor();
  r.smooth = run(g, 16.7, 60).length;                                  // a healthy 60 fps machine never moves
  g = new Governor(); r.slow = run(g, 40, 40); r.slowEnd = g.level;     // steady 25 fps: walks down rung by rung to 3 (high at 55 %) and stops: 40 ms is under the 45 ms Performance bar
  g = new Governor(); r.vslow = run(g, 100, 10);                         // 10 fps: straight to Performance within seconds
  g = new Governor(); run(g, 40, 20); const lv = g.level; r.recov = run(g, 14, 40); r.recovEnd = g.level; r.lv = lv;   // machine recovers (e.g. a busy scene is left): climbs back to High
  g = new Governor(); r.spike = [...Array(50)].map(() => g.tick(900)).filter(x => x >= 0).length + run(g, 16, 5).length;   // tab-switch stalls are ignored
  g = new Governor(); r.crawl = run(g, 320, 15).join(); if (r.crawl !== String(LEVELS.length - 1)) fail('perf-governor: a steady 3 fps never reaches Performance: ' + r.crawl);   // over the spike limit, but no spike
  g = new Governor(); r.paused = [...Array(2000)].map(() => g.tick(100, false)).filter(x => x >= 0).length;   // not judged outside the world
  g.setManual('low'); r.pinned = [...Array(3000)].map(() => g.tick(10)).filter(x => x >= 0).length + '/' + g.level; g.setManual('high'); r.manualHigh = g.level + '/' + g.auto;
  g = new Governor(); const seq = []; for (let k = 0; k < 6; k++) { seq.push(...run(g, 40, 14), ...run(g, 12, 40)); } r.flaps = g.changes.filter(c => c[0] === 'down').length; r.upMul = g.upMul;   // load oscillating around the thresholds: recoveries back off, so downs stay few
  const aoSeen = LEVELS.map(L => { let a = null; applyLevel(L, { post: { setScale() {}, allowAO(v) { a = v; } } }); return a; }); r.ao = aoSeen.join();   // optional GTAO (js/fx.js) is allowed on rung 0 only
  g = new Governor(); g.startAt(2); r.phone = g.level; r.phoneUp = run(g, 12, 40); r.phoneEnd = g.level; g = new Governor(); g.setManual('low'); g.startAt(2); r.phonePinned = g.level;   // touch start: rung 2, climbs to High when fast; a manual Performance pick wins
  if (!(r.phone === 2 && r.phoneEnd === 0 && r.phonePinned === LEVELS.length - 1)) fail('perf-governor phone start ' + JSON.stringify({ phone: r.phone, phoneUp: r.phoneUp, phoneEnd: r.phoneEnd, phonePinned: r.phonePinned }));
  const jit = (g, ms, secs, j) => { const ch = []; for (let i = 0; i < secs * 1000 / ms; i++) { const v = g.tick(ms + (i % 2 ? j : -j)); if (v >= 0) ch.push(v); } return ch.join(); };   // held at 30 frames a second: lowering wins nothing, so the picture size comes back and stays
  g = new Governor(); r.cap30 = jit(g, 33.3, 600, 0.6); r.capBusy = run(g, 42, 40).join(); r.capBack = jit(g, 33.3, 60, 0.6); g = new Governor(); g.startAt(2); r.capPhone = jit(g, 33.3, 600, 0.6);
  g = new Governor(); r.gpu30 = [...Array(200)].map(() => run(g, g.level < 2 ? 33.3 : 20, 1)).flat().join();   // a graphics card that misses every second refresh, but not at 70 %: stays there
  g = new Governor(); r.rough30 = jit(g, 33.3, 120, 9);   // the same average, but uneven: a machine that struggles
  if (!(r.cap30 === '1,2,3,0' && r.capBusy === '1,2,3' && r.capBack === '0' && r.capPhone === '3,2' && r.gpu30 === '1,2' && r.rough30 === '1,2,3')) fail('perf-governor cap ' + JSON.stringify(r));
  console.log('perf governor:', JSON.stringify(r));
  const ok = r.ao === 'true,' + LEVELS.slice(1).map(() => 'false').join() && r.smooth === 0 && r.slow.join() === '1,2,3' && r.slowEnd === 3 && r.vslow.join() === String(LEVELS.length - 1) && r.lv > 0 && r.recovEnd === 0 && r.spike === 0 && r.paused === 0 && r.pinned === '0/' + (LEVELS.length - 1) && r.manualHigh === '0/true' && r.upMul > 1 && LEVELS[0].scale === 1 && LEVELS[0].shadow === 1024 && LEVELS[0].cones;
  if (!ok) fail('perf-governor ' + JSON.stringify(r));
});
// ---- browser ----
const { chromium } = require('playwright');
const server = createServer(async (req, res) => {
  try { const p = join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); const b = await readFile(p); res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const port = server.address().port; let browser = null;
// Chromium's own memory (Linux only, /proc): VmRSS summed over the browser's processes (SystemInfo.getProcessInfo), sampled every second so each section
// line and the summary show the peak. The page JS heap alone hides native growth (e.g. the headless-shell pointer-lock input flood, see openPage).
let rssCdp = null, rssBusy = false, rssPeak = 0, rssSecPeak = 0;
const chromeRss = async () => {
  if (!browser || process.platform !== 'linux') return null;
  try { rssCdp ||= await browser.newBrowserCDPSession(); const { processInfo } = await rssCdp.send('SystemInfo.getProcessInfo'); let kb = 0;
    for (const p of processInfo) { try { kb += +readFileSync(`/proc/${p.id}/status`, 'utf8').match(/VmRSS:\s+(\d+)/)[1]; } catch { /* exited */ } }
    return kb / 1024; } catch { rssCdp = null; return null; }
};
const rssTick = async () => { if (rssBusy) return; rssBusy = true; const r = await chromeRss(); rssBusy = false; if (r != null) { rssPeak = Math.max(rssPeak, r); rssSecPeak = Math.max(rssSecPeak, r); } return r; };
setInterval(rssTick, 1000).unref();
const strSeed = (s) => { let h = SEED ^ 0x9e3779b9; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; return h >>> 0; };
// one browser for the whole run; ONE live page at a time (each page is its own renderer process, closed once its sections are done: every newRun() builds a ship).
// Page load + game ready get a generous timeout and ONE retry on a fresh page (logged as RETRY): a slow or crashed load is not a test result.
// Nothing else is retried here: a section that fails, fails.
const gameReady = async (p) => p.evaluate(async ({ ship, manual }) => { await __game.ready; await __game.warmed; __game.setQuality('low'); __game.G.manual = manual; if (ship != null) Object.defineProperty(__game.G, 'forceShip', { get: () => ship, set: () => { }, configurable: true }); }, { ship: SHIP, manual: !process.env.TEST_REALTIME });   // TEST_REALTIME=1: the old wall-clock frame loop (diagnostics only)
const openPage = async (path, tag = '', viewport = { width: 320, height: 180 }, ready = gameReady) => {
  // channel 'chromium' = Chromium's new headless mode, not the default chrome-headless-shell. In the headless shell an active pointer lock (the game takes
  // one on newRun / resume / E) makes the browser send the renderer ~45k synthetic input events a second (blink.mojom.WidgetInputHandler, 568 B each)
  // for as long as the lock is held: browser + renderer RSS grew ~0.5-1 GB every few seconds while the page JS heap stayed ~100 MB, peaks 4.5-6.5 GB
  // per run, OOM kills on smaller machines, and lock / unlock pauses mid-section. New headless holds the same lock without the flood.
  // TEST_CHANNEL=shell brings back the headless shell (comparison only).
  if (!browser) browser = await chromium.launch({ ...(process.env.TEST_CHANNEL === 'shell' ? {} : { channel: process.env.TEST_CHANNEL || 'chromium' }), args: ['--use-gl=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--autoplay-policy=no-user-gesture-required'] });   // a running AudioContext: in a suspended one (no user gesture) every scheduled sound node stays alive, gigabytes over a run
  for (let attempt = 1; ; attempt++) {
    const p = await browser.newPage(viewport.device ? { ...viewport.device, deviceScaleFactor: 1 } : { viewport });   // viewport.device: a Playwright device profile (touch page) p.setDefaultTimeout(120000); p.setDefaultNavigationTimeout(120000);
    await p.addInitScript((seed) => { window.__seedRandom = (s) => { let a = s >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }; window.__seedRandom(seed); }, SEED);   // Math.random seeded (the generator of tools/soak-walk.mjs); __seedRandom re-seeds per section
    const errs = []; p.on('pageerror', e => errs.push(tag + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(tag + m.text()); }); p.on('crash', () => errs.push(tag + 'renderer crashed'));
    try { await p.goto(`http://localhost:${port}/${path}`); await ready(p); p.on('pageerror', e => errors.push(tag + e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(tag + m.text()); }); p.on('crash', () => errors.push(tag + 'renderer crashed')); errors.push(...errs); return p; }
    catch (e) { await p.close().catch(() => { }); if (attempt >= 2) throw e; console.log(`RETRY page load ${path}: ${String(e.message || e).split('\n')[0]}${errs.length ? ' / ' + errs[0] : ''}`); }
  }
};
const PAGES = {   // page kinds: how to open one
  nominal: () => openPage('index.html?test=1', 'nominal: '),
  soundboard: () => openPage('soundboard.html', 'soundboard.html: ', { width: 900, height: 600 }, (p) => p.waitForFunction(() => window.__ready, null, { timeout: 60000 })),
  voices: () => openPage('voices.html?ship=3&seed=2', 'voices.html: ', { width: 900, height: 600 }, (p) => p.waitForFunction(() => window.__ready, null, { timeout: 60000 })),
  nominal3: async () => { const p = await openPage('index.html?test=1', 'nominal: '); await p.evaluate(() => { __game.G.forceShip = 1; }); return p; },   // forceShip 1 as the lift-rider section on the previous page leaves it
  smoke: () => openPage('index.html', 'smoke: '),
  touch: () => openPage('index.html?test=1', 'touch: ', { device: require('playwright').devices['Pixel 7 landscape'] }),   // phone profile: coarse pointer, touch events   // no ?test=1: the one high-quality render runs on the real renderer settings
};

S('frame-pacing', null, async () => {   // js/pacer.js: every n-th screen refresh is drawn, evenly, however late the callbacks run
  const { Pacer, everyNth } = await imp('js/pacer.js'), hz = [60, 75, 90, 100, 120, 144, 165, 240], r = {}; let bad = '';
  const shown = (rate, opt = {}, drop = null) => { const p = new Pacer(opt), gaps = [], T = 1000 / rate; for (let i = 0; i < rate * 4; i++) { if (drop?.(i)) continue; const ts = Math.round(i * T * 10) / 10, ms = p.tick(ts); if (ms && i > rate) gaps.push(ms); } return { fps: Math.round(1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)), spread: +(Math.max(...gaps) - Math.min(...gaps)).toFixed(1), n: p.n }; };
  for (const h of hz) { const s = shown(h); r[h] = s.fps; if (s.spread > 0.5) bad += ` ${h} Hz uneven by ${s.spread} ms`; }
  r.phone90 = shown(90, { keepSlow: true }).fps; r.phone120 = shown(120, { keepSlow: true }).fps;
  const busy = shown(60, {}, (i) => i % 7 === 3); r.busyN = busy.n;   // a page that misses refreshes is not mistaken for a slower screen
  console.log('frame pacing:', JSON.stringify(r));
  if (bad || JSON.stringify(hz.map(h => r[h])) !== '[60,75,90,100,60,72,82,80]' || r.phone90 !== 45 || r.phone120 !== 60 || r.busyN !== 1 || everyNth(1000 / 360) !== 5) fail('frame-pacing ' + JSON.stringify(r) + bad);
});

S('parkour', 'nominal', async (page) => {   // jump, mantle, grapple, Jiffy tube, ship-system repair
await installHelpers(page);
const park = await page.evaluate(async () => {
  const g = __game, P = g.P, r = {}; g.newRun(); const w = g.world; g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); g.G.phase = 'play'; g.G.hp = 1e6;
  const key = (code) => { g.G.phase = 'play'; for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code })); };
  let t = 100; const tick = (n) => { for (let i = 0; i < n; i++) { t += 1 / 60; g.step(1 / 60, t); } };
  const c = w.center(w.d.start[0], w.d.start[1]); P.x = c[0]; P.z = c[1]; tick(5);
  // jump: leaves the floor, comes back
  key('Space'); let peak = 0; for (let i = 0; i < 80; i++) { tick(1); peak = Math.max(peak, P.y); } r.jumpPeak = +peak.toFixed(2); r.landed = P.grounded && P.y === 0;
  // mantle: stand next to a climbable prop, face it, jump
  const reset = () => { P.y = 0; P.vx = P.vz = P.vy = 0; P.mode = 'ground'; P.grounded = true; P.grapCd = 0; g.G.stamina = 100; };
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const prop = w.d.props.find(p => isFinite(w.topAt(p.tx, p.ty)) && NB.some(([a, b]) => w.grid[p.ty + b]?.[p.tx + a] === 0));
  if (prop) { const [a, b] = NB.find(([a, b]) => w.grid[prop.ty + b]?.[prop.tx + a] === 0); const pc = w.center(prop.tx, prop.ty);
    reset(); P.x = pc[0] + a * 1.4; P.z = pc[1] + b * 1.4; P.yaw = Math.atan2(a, b); tick(3); key('Space'); tick(70);
    r.mantleTop = +w.topAt(prop.tx, prop.ty).toFixed(2); r.mantleY = +P.y.toFixed(2); r.mantled = Math.abs(P.y - w.topAt(prop.tx, prop.ty)) < 0.02; }
  // grapple: aim down the longest straight run from the start tile, slightly upward; expect to be reeled off the floor
  const [sx, sy] = w.d.start; let best = null;
  for (const [dx, dy, yaw] of [[1, 0, -Math.PI / 2], [-1, 0, Math.PI / 2], [0, 1, Math.PI], [0, -1, 0]]) { let n = 0; while (w.grid[sy + dy * (n + 1)]?.[sx + dx * (n + 1)] === 0) n++; if (!best || n > best.n) best = { n, yaw }; }
  reset(); P.x = c[0]; P.z = c[1]; P.yaw = best.yaw; P.pitch = 0.12; tick(3); g.fireGrapple(); let gp = 0, modes = new Set();
  for (let i = 0; i < 150; i++) { tick(1); gp = Math.max(gp, P.y); modes.add(P.mode); } r.grapplePeak = +gp.toFixed(2); r.modes = [...modes]; r.run = best.n; P.pitch = 0;
  // Jiffy tube: walk in from one mouth holding W; must auto-crouch and come out the other end
  let tw = null; for (let d = 2; d < 9 && !tw; d++) { g.loadDeck(d); if (g.world.d.tubes.some(t => t.ladder > 0 && t.bend < 0)) tw = g.world; }   // straight + laddered: W held along the axis
  if (tw) {
    const t = tw.d.tubes.find(t => t.ladder > 0 && t.bend < 0), ca = tw.center(t.a[0], t.a[1]), cb = tw.center(t.b[0], t.b[1]); reset(); P.x = ca[0]; P.z = ca[1]; P.yaw = Math.atan2(ca[0] - cb[0], ca[1] - cb[1]); g.G.phase = 'play';
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); let ducked = false, minD = 1e9, topY = 0;
    for (let i = 0; i < 60 * 12; i++) { tick(1); g.G.phase = 'play'; if (tw.isTube(...tw.tile(P.x, P.z)) && P.crouch) ducked = true; topY = Math.max(topY, P.y); minD = Math.min(minD, Math.hypot(P.x - cb[0], P.z - cb[1])); }
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); r.tube = { len: t.tiles.length, ladder: t.ladder, ducked, climbed: +topY.toFixed(2), reached: minD < 0.8 && topY > 1.6 }; }
  // Jiffy tube bend: crawl a bent, ladder-free tube end to end (yaw steered at each tile centre in turn, W held): must duck, stay inside the L, and come out of the far mouth
  { let bw = null, bt = null; for (const need of [1, 0]) for (let d = 1; d < 10 && !bt; d++) { g.loadDeck(d); const t = g.world.d.tubes.find(t => t.bend >= need && t.ladder < 0); if (t) { bw = g.world; bt = t; } }   // prefer a corner with straight tiles on both sides
    if (bt) {
      const pts = [bt.a, ...bt.tiles, bt.b].map(([x, y]) => bw.center(x, y)), ok = new Set([bt.a, ...bt.tiles, bt.b].map(([x, y]) => x + ',' + y)); reset(); P.x = pts[0][0]; P.z = pts[0][1]; g.G.phase = 'play';
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); let k = 1, ducked = false, strayed = 0, secs = 0, cornerDucked = false;
      for (let i = 0; i < 60 * 40 && k < pts.length; i++) { const [tx, tz] = pts[k]; P.yaw = Math.atan2(P.x - tx, P.z - tz); tick(1); g.G.phase = 'play'; secs++;
        const [px, py] = bw.tile(P.x, P.z); if (bw.isTube(px, py)) { if (P.crouch) ducked = true; if (px === bt.tiles[bt.bend][0] && py === bt.tiles[bt.bend][1] && P.crouch) cornerDucked = true; } if (!ok.has(px + ',' + py)) strayed++; if (Math.hypot(P.x - tx, P.z - tz) < 0.45) k++; }
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); r.bend = { len: bt.tiles.length, corner: bt.bend, ducked, cornerDucked, strayed, secs: +(secs / 60).toFixed(1), reached: k >= pts.length }; r.bend.ok = r.bend.reached && ducked && cornerDucked && strayed === 0; } }
  // ship systems: break life support, walk to its repair point on this deck, press E and mend it by hand in the close-up (js/hands/)
  { const S = g.shipState; reset(); g.G.hp = 100; g.G.phase = 'play';
    S.damage('life', 0.9); tick(2); const fx = g.G.fx; const rp = g.repairPts.find(p => p.sys === 'life');
    r.sys = { status: S.status('life'), suffocate: fx.suffocate, points: g.repairPts.length, junctions: g.repairPts.filter(p => !p.main).length };
    if (rp) { P.x = rp.x; P.z = rp.z; const hp0 = g.G.hp; const { autoStep } = await import('/js/hands/acts.js'), H = g.G.hands, h = { x: 0, y: -0.25, down: false }; tick(2); window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); tick(2); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); r.sys.opened = H.open;
      let i = 0; for (; i < 60 * 90 && S.status('life') !== 'nominal'; i++) { g.G.phase = 'play'; if (H.act && !H.act.done) { autoStep(H.act, h, 1 / 60); H.target = { x: h.x, y: h.y }; H.want = h.down; } tick(1); }
      r.sys.repaired = S.status('life') === 'nominal'; r.sys.secs = +(i / 60).toFixed(1); r.sys.hpLost = +(hp0 - g.G.hp).toFixed(1); }
    r.sys.roster = g.roster.people.length; r.sys.ship = g.G.ship.name; }
  return r;
});
console.log('parkour:', JSON.stringify(park)); if (!(park.jumpPeak > 0.5 && park.landed && park.mantled !== false && (park.run < 2 || park.grapplePeak > 0.4) && park.modes.includes('grapple') && (!park.tube || (park.tube.ducked && park.tube.reached)) && park.bend?.ok && park.sys.repaired && park.sys.suffocate > 0 && park.sys.points >= 20)) fail('parkour');
});
S('catwalk', 'nominal', async (page) => {   // tall rooms + catwalk climb (E at a module, the ship ladder), walk-under collision
await installHelpers(page);
const lim = await page.evaluate(async () => {
  const g = __game; g.setQuality('low'); const out = { catwalk: null, scanned: 0, withCat: 0 };
  for (let run = 0; run < 12 && !out.catwalk; run++) { g.G.forceSeed = 4000 + run * 977; g.G.forceShip = run % 10; g.newRun();
    for (let n = 1; n <= 8 && !out.catwalk; n++) { g.loadDeck(n); const w = g.world, P = g.P; out.scanned++; if (w.d.props.some(q => q.kind === 'catwalk')) out.withCat++;
      const cw = !out.catwalk && w.d.props.find(q => q.kind === 'catwalk');
      if (cw) { const top = w.topAt(cw.tx, cw.ty), spot = [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([a, b]) => [(cw.tx + 0.5) * 2.5 + a * 1.2, (cw.ty + 0.5) * 2.5 + b * 1.2]).find(([x, z]) => { const q = { x, z, y: 0 }; w.resolve(q, 0.3); return Math.hypot(q.x - x, q.z - z) < 0.02 && !w.solidAt(x, z); });
        if (spot) { P.x = spot[0]; P.z = spot[1]; P.y = 0; P.yaw = Math.atan2(-((cw.tx + 0.5) * 2.5 - P.x), -((cw.ty + 0.5) * 2.5 - P.z)); P.pitch = 0; g.G.phase = 'play'; g.step(0.05, 1);
          dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); for (let i = 0; i < 60; i++) { g.G.phase = 'play'; g.step(0.05, 2 + i * 0.05); }
          const q = { x: (cw.tx + 0.5) * 2.5, z: (cw.ty + 0.5) * 2.5, y: 0 }, x0 = q.x, z0 = q.z; w.resolve(q, 0.3);
          out.catwalk = { top, y: +P.y.toFixed(2), tall: w.isTall(cw.tx, cw.ty) || w.ceilAt(cw.tx, cw.ty) > 3.3, under: Math.hypot(q.x - x0, q.z - z0) < 0.01 };
          // the ship-ladder climb (main.js climbCatwalkLadder) from the same floor spot: a ladder record on the tile past the module's end toward the spot
          P.x = spot[0]; P.z = spot[1]; P.y = 0; P.mode = 'walk'; P.mant = null; g.G.phase = 'play'; g.step(0.05, 6);
          const ux = Math.sign(Math.round(spot[0] / 2.5 - 0.5) - cw.tx), uz = Math.sign(Math.round(spot[1] / 2.5 - 0.5) - cw.ty), lad = { kind: 'ship_ladder', tx: cw.tx + ux, ty: cw.ty + uz, cw: [cw.tx, cw.ty] };
          const started = g.G.climbCatwalkLadder(lad); for (let i = 0; i < 70; i++) { g.G.phase = 'play'; g.step(0.05, 7 + i * 0.05); }
          const [ptx, pty] = w.tile(P.x, P.z); out.ladderClimb = { started, y: +P.y.toFixed(2), onDeck: ptx === cw.tx && pty === cw.ty, far: g.G.climbCatwalkLadder({ ...lad, tx: cw.tx + ux * 3, ty: cw.ty + uz * 3 }) }; } }
    } }
  return out;
});
console.log('catwalk:', JSON.stringify(lim));
if (!(lim.catwalk && lim.catwalk.y >= lim.catwalk.top - 0.05 && lim.catwalk.tall && lim.catwalk.under)) fail('catwalk: climb / tall room / walk-under ' + JSON.stringify(lim.catwalk));
if (!(lim.ladderClimb && lim.ladderClimb.started && lim.ladderClimb.y >= 2.55 && lim.ladderClimb.onDeck && lim.ladderClimb.far === false)) fail('catwalk: ladder climb ' + JSON.stringify(lim.ladderClimb));
{ // a built catwalk ladder (gen deck 1 seed 333 has one): mesh pulled to the deck end, collision box follows it, tall-room panel lights carry the high-bay range / gain,
  // the thin rails cast no shadow, and the wall extensions / headers above 3.2 m are not shadow casters
  const b = await page.evaluate(async () => {
    const { generate } = await import('./js/gen.js'), { World } = await import('./js/world.js'), { TALL_LIGHT, tallLightMul } = await import('./js/rooms/_tall.js');
    const d = generate(1, 333, { weights: { atrium: 3, cargo: 2, engineering: 2, shuttlebay: 2 } }), l = d.props.find(p => p.kind === 'ship_ladder' && p.cw); if (!l) return { none: true };
    const w = new World(d, __game.G.ship), [cx, cz] = w.center(l.tx, l.ty); let mesh = null; w.group.traverse(o => { if (!mesh && o.name === 'ship_ladder' && o.parent?.name !== 'ship_ladder') mesh = o; });
    const ext = w.propBox(l.tx, l.ty), ax = l.tx - l.cw[0], az = l.ty - l.cw[1], along = ax ? ext[0] : ext[1];
    const tallP = w.panels.filter(p => w.isTall(Math.floor(p.x / 2.5), Math.floor(p.z / 2.5))), lowP = w.panels.filter(p => !w.isTall(Math.floor(p.x / 2.5), Math.floor(p.z / 2.5)));
    let railShadow = 0, deckShadow = 0; w.group.traverse(o => { if (o.isMesh && o.parent?.parent?.name === 'catwalk') { if (o.castShadow) deckShadow++; else railShadow++; } });
    let tallWallsCast = 0; w.group.traverse(o => { if (o.isInstancedMesh && o.geometry?.parameters?.height && Math.abs(o.geometry.parameters.height - (5.6 - 3.2)) < 1e-3 && o.castShadow) tallWallsCast++; });
    const r = { mesh: !!mesh, dx: mesh ? +(mesh.position.x - cx).toFixed(3) : null, dz: mesh ? +(mesh.position.z - cz).toFixed(3) : null, off: l.off, along: +along.toFixed(3), ax, az,
      tallPanels: tallP.length, tallOk: tallP.every(p => p.dist === TALL_LIGHT.dist && Math.abs(p.mul - tallLightMul()) < 1e-9 && p.y === TALL_LIGHT.y), lowOk: lowP.every(p => !p.dist && !p.mul), railShadow, deckShadow, tallWallsCast };
    w.dispose?.(); return r;
  });
  console.log('catwalk ladder build:', JSON.stringify(b));
  if (!(b.mesh && Math.abs(b.dx - b.off[0]) < 1e-6 && Math.abs(b.dz - b.off[1]) < 1e-6 && Math.sign(b.along) === -Math.sign(b.ax || b.az) && b.tallPanels > 0 && b.tallOk && b.lowOk && b.railShadow > 0 && b.deckShadow > 0 && b.tallWallsCast === 0)) fail('catwalk ladder build ' + JSON.stringify(b));
}
});
S('windows', 'nominal', async (page) => {   // windows sit only on the hull edge (open space behind the bulkhead, gen.js inHull), every deck gets some, and the space shader (nebula + escort ship) renders
const win = await page.evaluate(() => {
  const g = __game; g.setQuality('low'); const out = { decks: 0, withWin: 0, wins: 0, inner: [], render: false };
  for (let run = 0; run < 6; run++) { g.G.forceSeed = 6100 + run * 389; g.G.forceShip = (run * 3) % 10; g.newRun();
    for (let n = 1; n <= 3; n++) { g.loadDeck(n); const w = g.world, d = w.d, inH = d.inHull || (() => true); out.decks++;
      const ws = w.wallFaces.filter(f => f.win); out.wins += ws.length; if (ws.length) out.withWin++;
      for (const f of ws) { let ext = !inH(f.tx, f.ty); for (let k = 1; k <= 3 && !ext; k++) { const bx = f.tx - f.dx * k, by = f.ty - f.dy * k, c = d.grid[by]?.[bx]; if (c === undefined || !inH(bx, by)) ext = true; else if (c !== 1) break; } if (!ext && out.inner.length < 4) out.inner.push([g.G.forceShip, n, f.tx, f.ty, f.dx, f.dy]); } } }
  const w = g.world, f = w.wallFaces.find(f => f.win), P = g.P;
  if (f) { P.x = (f.tx + f.dx + 0.5) * 2.5 + f.dx * 0.2; P.z = (f.ty + f.dy + 0.5) * 2.5 + f.dy * 0.2; P.yaw = Math.atan2(f.dx, f.dy); P.pitch = 0; g.G.phase = 'play'; g.step(0.05, 300); g.renderOnce(); out.render = true; }
  return out;
});
console.log('windows:', JSON.stringify(win));
if (win.inner.length) fail('windows: window on an inner wall (ship, deck, tx, ty, dx, dy) ' + JSON.stringify(win.inner));
if (win.withWin < win.decks) fail(`windows: only ${win.withWin} / ${win.decks} decks have a window`);
if (!win.render) fail('windows: no window to render');
});
S('tube-bends2', 'nominal', async (page) => {   // a two-bend (S / U) ladder-free Jiffy tube is crawled end to end: ducks, stays inside the chain, comes out of the far mouth
await installHelpers(page);
const tb = await page.evaluate(async () => {
  const g = __game, G = g.G, P = g.P; g.setQuality('low'); let bw = null, bt = null;
  for (let run = 0; run < 12 && !bt; run++) { G.forceSeed = 9000 + run * 131; G.forceShip = run % 10; g.newRun(); for (let d = 1; d <= 9 && !bt; d++) { g.loadDeck(d); const t = g.world.d.tubes.find(t => (t.bends || []).length === 2 && t.ladder < 0); if (t) { bw = g.world; bt = t; } } }
  if (!bt) return { found: false };
 
  const pts = [bt.a, ...bt.tiles, bt.b].map(([x, y]) => bw.center(x, y)), ok = new Set([bt.a, ...bt.tiles, bt.b].map(([x, y]) => x + ',' + y));
  P.x = pts[0][0]; P.z = pts[0][1]; P.y = 0; P.vx = P.vz = 0; G.phase = 'play'; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  let k = 1, ducked = false, strayed = 0, secs = 0; const cornersHit = new Set();
  for (let i = 0; i < 60 * 50 && k < pts.length; i++) { const [tx, tz] = pts[k]; P.yaw = Math.atan2(P.x - tx, P.z - tz); G.phase = 'play'; g.step(1 / 60, 20 + i / 60); secs++;
    const [px, py] = bw.tile(P.x, P.z); if (bw.isTube(px, py)) { if (P.crouch) ducked = true; bt.bends.forEach(b => { if (px === bt.tiles[b][0] && py === bt.tiles[b][1] && P.crouch) cornersHit.add(b); }); } if (!ok.has(px + ',' + py)) strayed++; if (Math.hypot(P.x - tx, P.z - tz) < 0.45) k++; }
  dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
  return { found: true, len: bt.tiles.length, bends: bt.bends, ducked, corners: cornersHit.size, strayed, secs: +(secs / 60).toFixed(1), reached: k >= pts.length };
});
console.log('tube bends (two):', JSON.stringify(tb));
if (!(tb.found && tb.reached && tb.ducked && tb.corners === 2 && tb.strayed === 0)) fail('two-bend tube crawl ' + JSON.stringify(tb));
});
S('tube-junction', 'nominal', async (page) => {   // a T junction: crawl from the branch mouth through the junction and out of the parent tube's near mouth, staying inside the tube tiles
await installHelpers(page);
const tj = await page.evaluate(async () => {
  const g = __game, G = g.G, P = g.P; g.setQuality('low'); let bw = null, br = null, parent = null;
  for (let run = 0; run < 16 && !br; run++) { G.forceSeed = 12000 + run * 211; G.forceShip = run % 10; g.newRun(); for (let d = 1; d <= 9 && !br; d++) { g.loadDeck(d); const w = g.world, b = w.d.tubes.find(t => t.branch); if (b) { const par = w.d.tubes.find(t => !t.branch && t.tiles.some(([x, y]) => x === b.a[0] && y === b.a[1])); if (par) { bw = w; br = b; parent = par; } } } }
  if (!br) return { found: false };
 
  const ji = parent.tiles.findIndex(([x, y]) => x === br.a[0] && y === br.a[1]);
  const chain = [br.b, ...br.tiles.slice().reverse(), br.a, ...parent.tiles.slice(0, ji).reverse(), parent.a], pts = chain.map(([x, y]) => bw.center(x, y)), ok = new Set([...parent.tiles, ...br.tiles, parent.a, parent.b, br.b].map(([x, y]) => x + ',' + y));
  P.x = pts[0][0]; P.z = pts[0][1]; P.y = 0; P.vx = P.vz = 0; G.phase = 'play'; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  let k = 1, ducked = false, strayed = 0, secs = 0;
  for (let i = 0; i < 60 * 50 && k < pts.length; i++) { const [tx, tz] = pts[k]; P.yaw = Math.atan2(P.x - tx, P.z - tz); G.phase = 'play'; g.step(1 / 60, 20 + i / 60); secs++;
    const [px, py] = bw.tile(P.x, P.z); if (bw.isTube(px, py) && P.crouch) ducked = true; if (!ok.has(px + ',' + py)) strayed++; if (Math.hypot(P.x - tx, P.z - tz) < 0.45) k++; }
  dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
  return { found: true, branchLen: br.tiles.length, parentLen: parent.tiles.length, junction: ji, ducked, strayed, secs: +(secs / 60).toFixed(1), reached: k >= pts.length };
});
console.log('tube junction:', JSON.stringify(tj));
if (!(tj.found && tj.reached && tj.ducked && tj.strayed === 0)) fail('tube junction crawl ' + JSON.stringify(tj));
});
S('anims', 'nominal', async (page) => {   // authored clips (js/proc-anims.js): vault / climb exist on every body and visibly move the bones away from the idle pose
const an = await page.evaluate(async () => {
  await __game.ready; const m = await import('/js/humans.js'), out = { kinds: {} }, ang = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b))));
  for (const kind of ['crew_m', 'crew_f', 'crew_f2', 'crew_heavy']) { const h = m.makeHuman({ kind, kit: false }); if (!h) { out.kinds[kind] = null; continue; } const H = h.userData.human, r = { has: ['vault', 'climb'].every(k => H.has(k)) };
    H.pose('idle', 0.3); H.mixer.update(0.001); const base = { th: H.bones.thigh_l.quaternion.clone(), sp: H.bones.spine_02.quaternion.clone(), ua: H.bones.upperarm_l.quaternion.clone() };
    for (const [k, at] of [['vault', 0.5], ['climb', 0.02]]) { H.pose(k, at); H.mixer.update(0.001); r[k] = { thigh: +ang(base.th, H.bones.thigh_l.quaternion).toFixed(2), spine: +ang(base.sp, H.bones.spine_02.quaternion).toFixed(2), arm: +ang(base.ua, H.bones.upperarm_l.quaternion).toFixed(2) }; }
    out.kinds[kind] = r; }
  return out;
});
console.log('anims:', JSON.stringify(an));
for (const [kind, r] of Object.entries(an.kinds)) { if (!r || !r.has) fail('anims: ' + kind + ' lacks vault / climb'); else if (!(r.vault.thigh > 0.6 && r.vault.spine > 0.3 && r.climb.arm > 0.6)) fail('anims: ' + kind + ' clips do not move the rig ' + JSON.stringify(r)); }
});
S('mechanics', 'nominal', async (page) => {   // sound captions, first-person hands
await installHelpers(page);
const mech = await page.evaluate(async () => {
  const g = __game, G = g.G, P = g.P, out = {}; g.setQuality('low');
  g.newRun(); G.phase = 'play';
  // captions
  g.CFG.caps = true; G.caption('test roar', P.x + 5, P.z); const capEl = document.getElementById('caps'); out.caption = capEl?.lastChild?.textContent || null; g.CFG.caps = false;
  // hands: shown for parkour verbs, hidden otherwise
  const A = await import('/js/actors.js'), hd = A.makeHands(); for (let i = 0; i < 30; i++) hd.pose('mantle', 0.8, 0.05, { time: i * 0.05 }); const shown = hd.group.visible; for (let i = 0; i < 60; i++) hd.pose('none', 0, 0.05); out.hands = { shown, hiddenAgain: !hd.group.visible };
  return out;
});
console.log('mechanics:', JSON.stringify(mech));
if (!/^\[test roar\]/.test(mech.caption || '')) fail('mechanics: caption ' + JSON.stringify(mech.caption));
if (!(mech.hands?.shown && mech.hands.hiddenAgain)) fail('mechanics: hands ' + JSON.stringify(mech.hands));
});
S('breach', 'nominal', async (page) => {   // a hull breach pulls and hurts, and holding E at it seals it
await installHelpers(page);
const br = await page.evaluate(async () => {
  const g = __game, G = g.G, P = g.P; g.G.forceShip = null; g.newRun(); g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); await new Promise(r => setTimeout(r, 300)); G.phase = 'play';
  G.comms.alerts.raise('hull_breach'); for (let i = 0; i < 5; i++) { G.phase = 'play'; g.step(0.05, i * 0.05); }
  const B = G.breach; if (!B) return { breach: null };
  const w = g.world; let spot = null; for (const [a, b] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const x = B.x + a, z = B.z + b; if (!w.solidAt(x, z) && w.los(x, z, B.x, B.z)) { spot = [x, z]; break; } }
  G.nav.buildMarkers(); const mark = G.nav.markers.find(m => m.icon === 'breach'), onMap = !!mark && Math.hypot(mark.x * G.nav.TS - B.x, mark.y * G.nav.TS - B.z) < 0.1;   // the map and the compass show where it is
  if (!spot) return { breach: true, spot: null };
  P.x = spot[0]; P.z = spot[1]; G.hp = G.maxHp = 1e6; const hp0 = G.hp, d0 = Math.hypot(B.x - P.x, B.z - P.z); for (let i = 0; i < 20; i++) { G.phase = 'play'; g.step(0.05, 1 + i * 0.05); } const hpLost = hp0 - G.hp, d1 = Math.hypot(B.x - P.x, B.z - P.z);
  dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); for (let i = 0; i < 220 && !B.sealed; i++) { G.phase = 'play'; G.hp = 1e6; g.step(0.05, 5 + i * 0.05); } dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' }));
  // a fire: E does nothing from afar, holding it in the burning room puts the flames out and ends the emergency
  const fire = {}; { G.comms.alerts.clearAll(); const E = G.shipCore.events, ctx = { core: G.shipCore, alerts: G.comms.alerts, ship: G.shipState, plan: G.ship.plan }; E.active = null; E.start('fire', ctx, 0); const x = E.active.x; g.loadDeck(x.deck + 1); G.phase = 'play'; let t = 40; const run = (n) => { for (let i = 0; i < n; i++) { G.phase = 'play'; G.hp = 1e6; g.step(0.05, t += 0.05); } }; run(4);
    const F = G.smoke.srcs.find(s => s.id === 'fire'), R = F?.room; fire.room = R?.type === x.room; if (R) { const [cx, cz] = g.world.center(R.x + (R.w >> 1), R.y + (R.h >> 1)); P.x = cx; P.z = cz; run(2); fire.ask = /fire/i.test(document.getElementById('prompt').textContent);
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); run(100); fire.half = G.dousing?.k > 0.2 && !!E.active; run(220); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); fire.out = !E.active && !G.comms.alerts.has('fire'); } }
  // a raider that is gone by the time you are out of the lift: the red alert the fight raised comes down all the same
  const C = G.shipCore, q = C.traffic.add(C.space, 'raider', 'Test', [1e5, 0, 0]), al = G.comms.alerts; q.ship.state = 'attack'; G.phase = 'play'; C.setAlert(null); al.clearAll(); C.updateAlert(null); C.emit({ type: 'traffic', what: 'attack', text: 'raid' }); const up = al.has('red'); C.traffic.remove(C.space, q.id); g.step(0.05, 90.05); const raid = { up, down: !al.has('red') };
  // an alert that moves to another deck: its banner says so
  const sc = () => document.querySelector('#ac-banner .sc')?.textContent; al.clearAll(); al.raise('fire', { deck: 0 }); g.step(0.05, 91); const s0 = sc(); al.raise('fire', { deck: 3 }); g.step(0.05, 91.05); const moved = s0 === 'Deck 1' && sc() === 'Deck 4'; al.clearAll();
  return { breach: true, spot: true, onMap, raid, moved, fire, pulled: +(d0 - d1).toFixed(2), hpLost: +hpLost.toFixed(1), sealed: !!B.sealed };
});
console.log('breach:', JSON.stringify(br));
if (!(br.breach && br.spot && br.onMap && br.pulled > 0.5 && br.hpLost > 1 && br.sealed && br.fire.room && br.fire.ask && br.fire.half && br.fire.out && br.raid.up && br.raid.down && br.moved)) fail('breach ' + JSON.stringify(br));
});
S('away', 'nominal', async (page) => {   // away teams (js/away.js): beam / shuttle to a site of each kind, the team follows and helps, finds picked up come back to the pad
await installHelpers(page);
const aw = await page.evaluate(async () => {
  const g = __game, G = g.G, P = g.P; G.forceShip = null; G.forceSeed = 4242; g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
  g.newRun(); await new Promise(r => setTimeout(r, 300)); const man0 = G.manual; G.manual = true; G.phase = 'play';
  const C = G.shipCore, S = C.space, W = C.away, out = [], run = (n, t0 = 0) => { for (let i = 0; i < n; i++) { if (G.phase !== 'nomdead') G.hp = Math.max(G.hp, 50); g.step(0.05, t0 + i * 0.05); } };
  const kinds = { caves: ['planet', 'moon'], derelict: ['derelict'], station: ['station'] };
  for (const [kind, ks] of Object.entries(kinds)) {
    const by = kind === 'derelict' ? 'shuttle' : 'transporter', o = { kind, by };
    let p = S.sector.pois.find(q => ks.includes(q.kind)); if (!p) { for (let k = 1; k < 40 && !p; k++) { S.newSector(1000 + k); p = S.sector.pois.find(q => ks.includes(q.kind)); } }
    if (!p) { o.err = 'no contact'; out.push(o); continue; }
    S.pos = [p.pos[0], p.pos[1], p.pos[2] + p.r + 1000]; S.setFocus(p.id); S.scans[p.id] = 2; C.setShields(false); S.target = null; S.auto = false; C.helm.warp = C.helm.impulse = 0; C.flight.warp = C.flight.impulse = C.flight.kms = 0; if (C.fix) C.fix.bayDoors = true; C.tick(0.1);
    const hold0 = S.hold.length; o.can = W.canGo(p.id, S, C, by).ok; if (kind === 'caves') C.setWarp(3); g.panelCtx.goAway(by);   // warp just ordered: she must not leave with the team down
    for (let i = 0; i < 400 && !G.away; i++) { run(1, i * 0.05); if (document.querySelector('#flight.on svg')) o.flight = document.querySelector('#flight .nm').textContent; } o.flying = !!document.querySelector('#flight.on');
    o.left = C.helm.warp > 0 || C.flight.kms > 1; o.away = !!G.away; if (!G.away) { o.why = W.canGo(p.id, S, C, by).why; out.push(o); continue; }
    const w = g.world, ents = g.ents || [];
    const E = () => (g.ents || []).filter(e => e.kind?.startsWith('away'));
    G.hud2.renderBoard(); o.plate = /0 of \d/.test(document.getElementById('bd-board').textContent) || !W.trip.finds.length; { const c = document.getElementById('nv-compass'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); G.nav.drawT = 0; G.nav.awayFrame(1, E()); o.compass = x.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 0); }
    o.finds = W.trip.finds.length; o.team = W.trip.team.length; o.mates = E().filter(e => e.kind === 'awaymate').length; o.exit = E().some(e => e.kind === 'awayexit');
    { const D = G.duty, t0 = D.t, n0 = G.sayLog.length, trip = G.away.trip, pw = trip.power; G.comms.alerts.raise('red', { source: 'test' }); G.comms.alerts.raise('fire', { source: 'test', deck: G.shipDeck }); C.setAlert('red'); G.blackT = 0; G.shipState.damage('eps', 0.6); G.shipState.damage('life', 1); G.shipState.damage('gravity', 1); G.hp = 60; run(100); const air = G.hp < 60, grav = P.gMul !== 1; G.shipState.repair('life'); G.shipState.repair('gravity'); G.hp = 100;   // trouble on the ship stays on the ship: no blackout, no sealed doors, no red light down here, and your rounds wait
      const heard = G.sayLog.slice(n0).map(l => l.msg || '').join('|'); o.leaks = [air && 'bad air', G.smoke.srcs.length && 'smoke', grav && 'ship gravity', D.t !== t0 && 'the rounds ran on', w.alertTarget && 'red light', w.doorLock && 'doors sealed', !!w.powerTarget !== !!trip.power && 'ship power', /Main power failure|lockdown/.test(heard) && 'ship messages'].filter(Boolean).join(', ');
      G.comms.alerts.clear('red'); G.comms.alerts.clear('fire'); C.setAlert(null); G.shipState.repair('eps'); trip.power = pw; trip.time = 0; trip.calls = {}; w.setPower(!!pw); G.phase = 'play'; }
    o.onSolid = w.solidAt(P.x, P.z); o.power0 = w.powerTarget; o.label = document.getElementById('roomname').textContent;
    run(30, 100); const m0 = E().find(e => e.kind === 'awaymate'); const mz0 = m0 && [m0.x, m0.z];
    const runOf = ([a, b]) => { let k = 0; while (k < 40 && !w.solidAt(P.x + a * 0.1 * (k + 1), P.z + b * 0.1 * (k + 1))) k++; return k; }, dir = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort((u, v) => runOf(v) - runOf(u))[0];
    for (let k = 0, n = runOf(dir); k < n; k++) { P.x += dir[0] * 0.1; P.z += dir[1] * 0.1; run(1, 102 + k * 0.05); }
    run(40, 105); o.followed = !!m0 && Math.hypot(m0.x - mz0[0], m0.z - mz0[1]) > 0.2;
    if (kind === 'derelict') { run(400, 110); o.power1 = w.powerTarget; }
    const said0 = []; const sayWas = G.say; G.say = (m, c) => { said0.push(m); sayWas(m, c); };
    for (const f of E().filter(e => e.kind === 'awayfind')) { P.x = f.x; P.z = f.z; run(2, 200); }
    G.say = sayWas; o.got = W.trip.finds.filter(f => f.got).length; o.picked = said0.filter(m => /^Picked up/.test(m)).length; o.lines = said0.length;
    const ex = E().find(e => e.kind === 'awayexit'); if (by === 'shuttle') { P.x = ex.x; P.z = ex.z; g.interact(); } else dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyU' }));
    dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyU' }));
    for (let i = 0; i < 400 && (G.away || G.phase !== 'play'); i++) run(1, 300 + i * 0.05);
    o.home = !G.away && G.phase === 'play'; o.hold = S.hold.length - hold0; const [tx, ty] = g.world.tile(P.x, P.z); o.room = g.world.d.room[ty]?.[tx] || null;
    o.homeSolid = g.world.solidAt(P.x, P.z); o.log = W.log.length; o.awayEnts = E().length;
    out.push(o);
  }
  G.manual = man0; return out;
});
console.log('away:', JSON.stringify(aw));
for (const o of aw) {
  const bad = o.err || o.why || (!o.away ? 'did not go' : o.flying ? 'the flight is still on the screen' : o.left ? 'the ship flew on without the team' : o.leaks ? 'from the ship: ' + o.leaks : !o.exit ? 'no landing marker' : !o.plate || !o.compass ? "no count of the finds or no compass" : o.mates !== o.team ? 'team not all down' : o.onSolid ? 'landed in a wall' : !o.followed ? 'team did not follow' : o.got !== o.finds ? `picked up ${o.got}/${o.finds}` : o.picked !== o.finds ? 'pickup lines' : !o.home ? 'not home' : o.hold !== o.finds ? `pad has ${o.hold}/${o.finds}` : o.homeSolid ? 'home in a wall' : o.awayEnts ? 'site left behind' : (o.kind === 'derelict' && !(o.power0 === 0 && o.power1 === 1)) ? `derelict power ${o.power0}->${o.power1}` : (o.by === 'transporter' ? o.room !== 'transporter' : o.room !== 'shuttlebay') ? `came home to ${o.room}` : '');
  if (bad) fail(`away ${o.kind} (${o.by}): ${bad}`);
}
});
S('second-ship-browser', 'nominal', async (page) => {   // step 9: pick USF Fredericton on the title screen and board her: 3 decks load, other ships hail her by name, the pick is remembered
const v = await page.evaluate(async () => {
  const g = __game, G = g.G, o = {}; G.forceShip = null; G.forceSeed = 4242; g.setQuality('low');
  const box = document.getElementById('shipsel'); o.buttons = [...box.querySelectorAll('button')].map(b => b.dataset.ship).join();
  box.querySelector('button[data-ship="fredericton"]').click(); o.picked = G.shipChoice; o.stored = localStorage.getItem('fb_ship'); o.sum = document.getElementById('shipsum').textContent;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
  g.newRun(); await new Promise(r => setTimeout(r, 300));
  o.name = G.ship.name; o.decks = G.shipDecks.length; o.hull = G.ship.hull; o.hail = G.shipCore.traffic?.shipName; o.roster = G.roster.people.length;
  o.loaded = []; for (const n of [1, 2, 3]) { g.loadDeck(n); await new Promise(r => setTimeout(r, 100)); o.loaded.push(!!g.world && g.world.d.rooms.length > 0); }
  box.querySelector('button[data-ship="saintjohn"]').click(); g.newRun(); await new Promise(r => setTimeout(r, 300)); o.back = G.ship.name + ':' + G.shipDecks.length; return o;
});
console.log('second ship:', JSON.stringify(v));
const vbad = v.buttons !== 'saintjohn,fredericton' ? 'title buttons ' + v.buttons : v.picked !== 'fredericton' || v.stored !== 'fredericton' ? 'pick not kept' : !/Fredericton Class scout/.test(v.sum) ? 'no summary' : v.name !== 'USF Fredericton' || v.decks !== 3 ? `boarded ${v.name} (${v.decks} decks)` : v.hail !== 'Fredericton' ? 'other ships call her ' + v.hail : !v.loaded.every(Boolean) ? 'a deck did not load ' + v.loaded : v.back !== 'USF Saint John:5' ? 'could not go back to the Saint John: ' + v.back : null;
if (vbad) fail('second ship: ' + vbad);
});
S('release-polish-browser', 'nominal', async (page) => {   // step 11: title Options borrows the settings block, text size / reduce motion switch the page, link preview tags load
const v = await page.evaluate(async () => {
  const $ = (id) => document.getElementById(id), o = {}, set = document.querySelector('.settings');
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('show', s.id === 'title'));
  $('optbtn').click(); o.shown = $('options').classList.contains('show'); o.moved = $('optslot').contains(set);
  const ts = $('tssel'); ts.value = '1.3'; ts.dispatchEvent(new Event('change')); o.tsOn = document.body.classList.contains('ts-on'); o.scale = getComputedStyle(document.documentElement).getPropertyValue('--ui-text').trim();
  const rm = $('rmon'); rm.checked = true; rm.dispatchEvent(new Event('change')); o.rm = document.body.classList.contains('rm');
  ts.value = '1'; ts.dispatchEvent(new Event('change')); rm.checked = false; rm.dispatchEvent(new Event('change')); o.cleared = !document.body.classList.contains('ts-on') && !document.body.classList.contains('rm');
  $('optback').click(); o.back = document.querySelector('#pause .settings') === set && $('title').classList.contains('show');
  o.og = document.querySelector('meta[property="og:image"]')?.content || ''; o.cred = /Ships/.test($('credits').textContent);
  return o;
});
console.log('release-polish:', JSON.stringify(v));
const bad = !v.shown || !v.moved ? 'options screen did not take the settings' : !v.tsOn || v.scale !== '1.3' ? `text size did not apply (${v.scale})` : !v.rm ? 'reduce motion did not apply' : !v.cleared ? 'options did not clear' : !v.back ? 'settings did not go back to pause' : !v.og.endsWith('assets/share.jpg') || !v.cred ? 'share tags / credits missing' : '';
if (bad) fail('release polish browser: ' + bad);
});
S('panel-sweep', 'nominal', async (page) => {   // step 12 fixes: on both ships open every station panel, press every button and pick in every list; no throw, no NaN / undefined on screen
const v = await page.evaluate(async () => {
  const g = __game, G = g.G, { PANELS } = await import('./js/panels.js'), out = { ships: [], thrown: [], bad: [], pressed: 0, panels: 0 };
  const keep = { ...localStorage };   // the sweep flips breakers and systems; the ship slot is saved, so put the save back afterwards
  G.forceSeed = 4242; g.setQuality('low'); const box = document.getElementById('shipsel'), wait = (ms) => new Promise(r => setTimeout(r, ms));
  for (const ship of ['saintjohn', 'fredericton']) {
    box.querySelector(`button[data-ship="${ship}"]`)?.click(); G.forceShip = null; document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
    g.newRun(); await wait(300); out.ships.push(G.ship.name); const el = document.getElementById('sn-panel');
    for (const pid of Object.keys(PANELS)) {
      try { G.panels.show(pid); } catch (e) { out.thrown.push(`${ship}/${pid} show: ${e.message}`); continue; } out.panels++; await wait(20);
      const look = (when) => { const t = el.innerText; if (/\bNaN\b|\bundefined\b|\[object /.test(t)) out.bad.push(`${ship}/${pid} ${when}: ${(t.match(/.{0,40}(NaN|undefined|\[object).{0,20}/) || [''])[0].replace(/\s+/g, ' ')}`); };
      look('open');
      for (const row of [...el.querySelectorAll('[data-row]')]) { const b = row.querySelector('button[data-sel], [data-row] button'); if (b && !b.dataset.btn) { try { b.click(); out.pressed++; } catch (e) { out.thrown.push(`${ship}/${pid}/${row.dataset.row}: ${e.message}`); } } }
      for (const t of [...el.querySelectorAll('[data-tog]')]) { try { t.click(); out.pressed++; } catch (e) { out.thrown.push(`${ship}/${pid}/${t.dataset.tog}: ${e.message}`); } }
      for (const id of [...el.querySelectorAll('[data-btn]')].map(b => b.dataset.btn)) { const b = el.querySelector(`[data-btn="${id}"]`); if (!b || /abandon|scram|self|destruct|eject|pilot_view/i.test(id)) continue; try { b.click(); out.pressed++; } catch (e) { out.thrown.push(`${ship}/${pid}/${id}: ${e.message}`); } }
      await wait(20); try { for (let i = 0; i < 8; i++) G.shipCore.tick?.(0.25); } catch (e) { out.thrown.push(`${ship}/${pid} tick: ${e.message}`); }
      try { G.panels.render?.(); } catch (e) { out.thrown.push(`${ship}/${pid} render: ${e.message}`); } look('after');
      try { G.panels.hide(); } catch (e) { out.thrown.push(`${ship}/${pid} hide: ${e.message}`); }
    }
  }
  box.querySelector('button[data-ship="saintjohn"]')?.click(); localStorage.clear(); for (const [k, x] of Object.entries(keep)) localStorage.setItem(k, x); G.forceShip = null; g.newRun(); await wait(300);
  out.after = { away: !!G.away, awayKind: G.away?.kind || G.away?.site?.kind || null, alerts: G.comms?.alerts?.active?.().map(a => a.def.id) || [], rooms: g.world?.d?.rooms?.length, seat: G.seat?.pid || null, pilot: !!G.pilot?.active, panel: !!G.panels?.open, phase: G.phase, deck: G.shipDeck, ui: G.ui?.top?.() || null, sites: !!G.sites?.active };
  return out;
});
console.log('panel sweep:', JSON.stringify({ ships: v.ships, panels: v.panels, pressed: v.pressed, thrown: v.thrown.length, bad: v.bad.length, after: v.after }));
for (const t of [...v.thrown, ...v.bad].slice(0, 20)) console.log('  sweep: ' + t);
if (v.ships.join() !== 'USF Saint John,USF Fredericton' || v.panels < 20) fail('panel sweep: did not open the panels on both ships ' + v.ships + ' ' + v.panels);
if (v.after?.ui || v.after?.panel || v.after?.seat || v.after?.away) fail('panel sweep: a new run kept something open from the last one ' + JSON.stringify(v.after));
if (v.thrown.length) fail('panel sweep threw: ' + v.thrown.slice(0, 4).join('; '));
if (v.bad.length) fail('panel sweep shows bad text: ' + v.bad.slice(0, 4).join('; '));
});
S('galaxy-browser', 'nominal', async (page) => {   // step 10: the Navigation panel shows the star chart; a warp jump takes the ship to the next system and the save keeps it
const v = await page.evaluate(async () => {
  const g = __game, G = g.G, o = {}; G.forceShip = null; G.forceSeed = 4242; g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
  g.newRun(); await new Promise(r => setTimeout(r, 300));
  const C = G.shipCore, S = C.space, X = S.galaxy; o.sys = X.current().name; o.n = X.systems.length;
  G.panels.show('nav'); await new Promise(r => setTimeout(r, 50));
  const el = document.getElementById('sn-panel'); o.svg = el.querySelectorAll('.chart svg circle[data-sys]').length; o.keys = el.querySelectorAll('[data-row="jump_dest"] button').length;
  const k = el.querySelector('[data-row="jump_dest"] button'); k?.click(); o.pick = X.pick;
  S.pos = [S.pos[0] * 4, S.pos[1], S.pos[2] * 4]; if (Math.hypot(...S.pos) < 0.6 * 1.496e8) S.pos = [0, 0, 0.8 * 1.496e8];
  el.querySelector('[data-btn="jump_go"]').click(); o.jumping = !!S.jump; await new Promise(r => setTimeout(r, 80)); o.ring = el.querySelector('.chart svg line[stroke-dasharray]') ? 1 : 0;
  for (let i = 0; i < 200 && S.jump; i++) S.tick(0.25, C);
  o.cur = X.cur; o.now = X.current().name; o.sector = S.sector.name; o.saved = JSON.stringify(S.toJSON()).includes(`"cur":"${X.cur}"`);
  G.panels.hide(); return o;
});
console.log('galaxy:', JSON.stringify(v));
const vbad = v.n !== 40 ? 'systems ' + v.n : v.svg !== 40 ? 'chart stars ' + v.svg : !v.keys || !v.pick ? 'no jump keys' : !v.jumping || !v.ring ? 'jump did not start' : v.cur !== v.pick || !v.sector.startsWith(v.now) ? `did not arrive (${v.cur}, ${v.sector})` : !v.saved ? 'save lost the chart' : '';
if (vbad) fail('galaxy browser: ' + vbad);
});
S('career', 'nominal', async (page) => { await installHelpers(page); await careerBrowser(page, fail); });
S('roam', 'nominal', async (page) => { await installHelpers(page); await roamBrowser(page, fail); });
S('voyage', 'nominal', async (page) => {   // voyage and career (js/voyage.js): same crew next watch, trust carried, promotion, captain's log
await installHelpers(page);
const v = await page.evaluate(async () => {
  const g = __game, G = g.G, o = {}; G.forceShip = null; G.forceSeed = 4242; g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
  const man0 = G.manual; G.voyageTest = true; G.voyage = null;
  const crew = () => G.roster.people.map(p => p.given + ' ' + p.family).join();
  const win = (n) => { for (let i = 0; i < n; i++) G.shipCore.research.record.push({ title: 'Test survey', type: 'survey', grade: 'Commendation', mins: 3 }); };
  g.newRun(); await new Promise(r => setTimeout(r, 300));
  o.seed = g.voyage?.seed; o.crew0 = crew(); o.me = G.player.id; o.rank0 = G.player.rank; const other = G.roster.people.find(p => p !== G.player && p.status !== 'dead');
  G.duty.trustMap.set(other.id, 0.93); win(2); G.forceSeed = 5151;
  const e1 = g.voyageEnd({ phase: 'nominal' }); o.w1 = g.voyage.watches; o.p1 = !!e1.r?.promoted; o.html1 = /Captain's log, stardate/.test(e1.html);
  g.newRun(); await new Promise(r => setTimeout(r, 300));
  o.sameCrew = crew() === o.crew0; o.sameMe = G.player.id === o.me; o.trust = G.duty.trust(G.roster.people[other.id]); o.runSeedMoved = G.runSeed !== 4242;
  win(1); const e2 = g.voyageEnd({ phase: 'nominal' }); o.p2 = e2.r?.promoted; o.rank2 = G.player.rank;
  g.newRun(); await new Promise(r => setTimeout(r, 300));
  o.rank3 = G.player.rank; o.short3 = G.player.short; o.log = g.voyage.log.map(e => e.title);
  g.newVoyage(); await new Promise(r => setTimeout(r, 300)); o.newCrew = crew() !== o.crew0 && g.voyage.watches === 0;
  G.voyageTest = false; G.voyage = null; G.forceSeed = 4242; G.manual = man0; return o;
});
console.log('voyage:', JSON.stringify({ ...v, crew0: undefined }));
const vbad = !v.seed ? 'no voyage' : v.w1 !== 1 || v.p1 || !v.html1 ? 'first watch end wrong' : !v.sameCrew ? 'crew changed between watches' : !v.sameMe ? 'player changed between watches' : Math.abs(v.trust - 0.93) > 0.001 ? `trust not carried (${v.trust})` : !v.runSeedMoved ? 'run seed stuck' : !v.p2 && v.rank0 < 5 ? 'no promotion on watch 2' : v.rank0 < 5 && (v.rank2 !== v.rank0 + 1 || v.rank3 !== v.rank0 + 1) ? `rank not kept (${v.rank0} -> ${v.rank2} -> ${v.rank3})` : !v.log.includes('Watch 1') || !v.log.includes('Watch 2') ? 'log missing watches' : !v.newCrew ? 'new voyage did not reset' : '';
if (vbad) fail('voyage: ' + vbad);
});
S('sound', 'nominal', async (page) => {   // sound (js/audio.js mixer + console, js/music.js): music mood follows the ship, notes play into the music bus, the mixer sets the buses
await installHelpers(page);
const so = await page.evaluate(async () => {
  const g = __game, G = g.G, o = {}; G.forceShip = null; G.forceSeed = 4242; g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
  g.newRun(); await new Promise(r => setTimeout(r, 300)); G.phase = 'play'; const C = G.shipCore, s = g.sound;
  s.init(); try { await s.ctx?.resume?.(); } catch (e) { /* headless may keep it suspended */ }
  o.ctx = !!s.ctx; o.buses = ['sfxBus', 'ambBus', 'musicBus', 'voiceBus'].every(k => !!s[k]);
  C.helm.impulse = 0; C.helm.warp = 0; C.flight.impulse = 0; C.flight.warp = 0; o.quiet = g.musicMood();   // a new run may start under way: stop first
  C.flight.impulse = 0.5; o.travel = g.musicMood(); C.flight.impulse = 0; C.flight.warp = 0;
  G.comms.alerts.raise('red', { source: 'debug', reason: 'test' }); o.crisis = g.musicMood();   // stays up while the music plays: the frame loop sets the mood too
  const m = g.music; m.set('crisis'); const t0 = performance.now(); while (performance.now() - t0 < 2500 && m.mood !== 'crisis') { m.tick(); await new Promise(r => setTimeout(r, 50)); }
  for (let i = 0; i < 20; i++) { m.tick(); await new Promise(r => setTimeout(r, 30)); }
  o.mood = m.mood; o.played = m.played; G.comms.alerts.clear('red'); o.after = g.musicMood(); m.set(null); for (let i = 0; i < 50 && m.mood; i++) { m.tick(); await new Promise(r => setTimeout(r, 50)); } o.stopped = m.mood === null;
  s.setMix({ music: 0.2, sfx: 0.5 }); await new Promise(r => setTimeout(r, 400)); o.mixMusic = s.musicBus?.gain.value; o.mixSfx = s.sfxBus?.gain.value;
  try { s.console(true); s.console(false); s.panel(true); s.panel(false); o.console = true; } catch (e) { o.console = String(e); }
  o.sliders = ['mxsfx', 'mxamb', 'mxmus', 'mxvoc'].every(id => document.getElementById(id));
  o.limiter = !!s.limiter && !!s.glue && s.verbs?.length === 2;   // engine: limiter, glue, two reverb slots that follow the room
  s.roomKey = undefined; s.setRoom('cargo'); o.vCargo = s.verbKind; s.setRoom(null); o.vHall = s.verbKind; s.setMuffle(true); o.vTube = s.verbKind; s.setMuffle(false); o.vBack = s.verbKind;
  s.setListener(0, 0, 0); const hr = s.hrtf; s.hrtf = true; let made = null; const cp = s.ctx.createPanner.bind(s.ctx); s.ctx.createPanner = () => (made = cp()); s.at(-3, 0, () => s.tone(440, 0.05)); s.ctx.createPanner = cp; s.hrtf = hr;
  o.hrtf = made?.panningModel === 'HRTF' && (made.positionX ? made.positionX.value < -0.5 : true);   // a sound on the left sits on the left
  try { s.synth({ f: 220, dur: 0.2, det: [-7, 7], lp: [3000, 400], sub: 0.3 }); s.sweep(0.3, 0.05, 400, 3000, 1, 'bandpass', 0, 'pink'); s.sweep(0.3, 0.05, 300, 100, 1, 'lowpass', 0, 'brown'); o.prims = !!s.pinkBuf && !!s.brownBuf; } catch (e) { o.prims = String(e); }
  try { for (const k of ['beam', 'warp', 'shuttle', 'tractor', 'lift', 'klaxon', 'phaser', 'powerUp']) s[k](); s.door('open'); s.step(0.1, 'grate'); o.fx = true; } catch (e) { o.fx = String(e); }   // the remade effects on the real context
  o.floor = g.stepFloor(); o.sting = g.music.sting('win');
  { const prev = G.away; G.away = { trip: { kind: 'derelict' }, label: 'x' }; o.awayMood = g.musicMood(); G.away.trip.kind = 'caves'; o.caveMood = g.musicMood(); G.away = prev; }
  s.setSite('derelict'); o.siteBed = s.roomAmb === s.constructor.SITE_AMB.derelict && s.windG.gain.value >= 0; s.setSite(null); o.backBed = s.roomAmb !== s.constructor.SITE_AMB.derelict;   // away-site beds, then back aboard
  s.setDrive(0, 3); o.drive = s.driveQ > 10; s.setDrive(0, 0); try { for (const k of ['murmur', 'groan', 'rock', 'console']) s.ambEvent(k); o.amb = true; } catch (e) { o.amb = String(e); }
  s.setMix({ music: 0.6, sfx: 1 }); return o;
});
console.log('sound:', JSON.stringify(so));
const sbad = !so.ctx ? 'no audio context' : !so.buses ? 'mixer buses missing' : ![null, 'duty'].includes(so.quiet) ? 'music at rest: ' + so.quiet : so.travel !== 'travel' ? 'no travel music under way' : so.crisis !== 'crisis' ? 'no crisis music on red alert' : ![null, 'duty'].includes(so.after) ? 'crisis music after the alert cleared' : so.mood !== 'crisis' || !(so.played > 10) ? `music did not play (${so.mood}, ${so.played} notes)` : !so.stopped && so.after === null ? 'music did not stop' : Math.abs(so.mixMusic - 0.2) > 0.05 || Math.abs(so.mixSfx - 0.5) > 0.05 ? `mixer gains ${so.mixMusic} ${so.mixSfx}` : so.console !== true ? 'console sound threw ' + so.console : !so.sliders ? 'mixer sliders missing' : !so.limiter ? 'no limiter / reverb slots' : so.vCargo !== 'hall' || so.vHall !== 'corridor' || so.vTube !== 'tube' || so.vBack !== 'corridor' ? `reverb did not follow the room (${so.vCargo} ${so.vHall} ${so.vTube} ${so.vBack})` : !so.hrtf ? 'no head-related panning on High' : so.prims !== true ? 'synth / sweep: ' + so.prims : so.fx !== true ? 'effects: ' + so.fx : !['plate', 'carpet', 'grate'].includes(so.floor) ? 'step floor ' + so.floor : !so.siteBed || !so.backBed ? 'away-site bed did not switch' : !so.drive ? 'warp drive bed did not start' : so.amb !== true ? 'ambient events: ' + so.amb : !(so.sting >= 5) ? 'win sting did not play' : so.awayMood !== 'dread' || so.caveMood !== 'explore' ? `away music ${so.awayMood} ${so.caveMood}` : '';
if (sbad) fail('sound: ' + sbad);
});
S('flames-unit', null, async () => {   // where a fire alert's flames stand (js/flames.js): on open floor along a wall, never across a doorway, stable, capped
  const src = await (await import('node:fs/promises')).readFile(new URL('../js/flames.js', import.meta.url), 'utf8'), M = src.match(/export function flameSpots[\s\S]*?\n}\n/); if (!M) return fail('flames-unit: flameSpots missing');
  const flameSpots = new Function('MAX', M[0].replace('export ', '') + 'return flameSpots;')(18), g = ['111111', '100001', '100200', '100001', '111111'].map(r => [...r].map(Number)), r = { x: 1, y: 1, w: 4, h: 3 }, a = flameSpots(g, r);
  if (!a.length || a.some(s => g[Math.round(s.y)][Math.round(s.x)] !== 0)) fail('flames-unit: a flame off the open floor'); if (a.some(s => Math.round(s.y) === 2 && s.x > 4.2)) fail('flames-unit: a flame across the doorway');
  if (JSON.stringify(a) !== JSON.stringify(flameSpots(g, r))) fail('flames-unit: spots move'); if (a.length > 18 || flameSpots(g, r, 3).length !== 3) fail('flames-unit: cap');
});
S('cave-unit', null, async () => {   // the rock shell of an away-team cave (js/caveskin.js): one floor and one ceiling per open tile, a wall on every solid side, a flat floor, room to stand
  const src = await (await import('node:fs/promises')).readFile(new URL('../js/caveskin.js', import.meta.url), 'utf8'), cut = src.slice(src.indexOf('const h3'), src.indexOf('export function caveSkin')).replace('export function', 'function');
  const rockShell = new Function('TS', 'WH', cut + 'return rockShell;')(2.5, 3.2), g = ['11111', '10001', '10111', '11111'].map(r => [...r].map(Number)), { pos, kind } = rockShell(g, (x, y) => [x * 2.5, y * 2.5]), n = [0, 1, 2].map(k => kind.filter(q => q === k).length);
  if (pos.length !== kind.length * 9 || pos.some(v => !Number.isFinite(v))) fail('cave-unit: broken triangles'); if (n[1] !== 4 * 32 || n[2] !== 4 * 32 || n[0] !== 10 * 32) fail(`cave-unit: ${n} triangles (walls, floor, ceiling)`);
  kind.forEach((k, t) => { for (let i = 0; i < 3; i++) { const y = pos[t * 9 + i * 3 + 1]; if (k === 1 && y !== 0) fail('cave-unit: floor not flat'); if (k === 2 && y < 1.95) fail('cave-unit: ceiling too low ' + y.toFixed(2)); } });
});
S('smoke-unit', null, async () => {   // alert smoke maths (js/smoke.js): per-deck pinning, per-room density falloff, effects incl. breather / calm
  const M = await import('../js/smoke.js');
  const a = { id: 'fire', def: { id: 'fire' }, deck: null }, b = { def: { id: 'fire' }, deck: 4 };
  if (!(M.smokeDeckOf(a, 2) === 2 && M.smokeDeckOf(a, 5) === 2 && M.smokeDeckOf(b, 0) === 4)) fail('smoke-unit: deck pinning');
  if (M.smokeAlerts([{ def: { id: 'red' } }, a]).length !== 1) fail('smoke-unit: only smoking alerts');
  const rooms = [{ x: 2, y: 2, w: 4, h: 3, type: 'galley' }, { x: 10, y: 2, w: 3, h: 3, type: 'lab' }, { x: 0, y: 0, w: 1, h: 1, type: 'lift' }];
  const r1 = M.pickSourceRoom(rooms, 'k1'); if (!r1 || r1.type === 'lift' || M.pickSourceRoom(rooms, 'k1') !== r1) fail('smoke-unit: stable source room');
  const R = rooms[0], src = { id: 'fire', kind: 'room', room: R, age: 30, ts: 2.5 };
  const inR = M.densityAt(src, 0, 0, 3, 3), near = M.densityAt(src, 0, 0, 8, 3), far = M.densityAt(src, 0, 0, 20, 3), young = M.densityAt({ ...src, age: 1 }, 0, 0, 3, 3);
  if (!(inR >= M.DENSE && near < inR && near > 0 && far === 0 && young < inR)) fail('smoke-unit: density falloff ' + JSON.stringify({ inR, near, far, young }));
  const e = M.smokeEffects(1, 3, {}), eb = M.smokeEffects(1, 3, { breather: true }), ec = M.smokeEffects(1, 3, { calm: true }), e0 = M.smokeEffects(0.2, 3, {});
  if (!(e.dense && e.drain > 2 && e.slow < 0.8 && e.cough && eb.drain < e.drain / 2 && !eb.cough && ec.fog < e.fog && ec.fog > 1 && !e0.dense && e0.drain === 0 && e0.slow === 1)) fail('smoke-unit: effects ' + JSON.stringify({ e, eb, ec, e0 }));
});
S('audio-unit', null, async () => {   // positional audio for enemies (js/audio.js spatial / at / emitter): pan by bearing, falloff, occlusion, captions
  const A = await import('../js/audio.js'), L = { x: 0, z: 0, yaw: 0 };   // facing -z (forward is (-sin yaw, -cos yaw))
  const ahead = A.spatial(L, 0, -6), left = A.spatial(L, -6, 0), right = A.spatial(L, 6, 0), behind = A.spatial(L, 0, 6), far = A.spatial(L, 0, -30), occ = A.spatial(L, 0, -6, true);
  if (!(Math.abs(ahead.pan) < 0.01 && left.pan < -0.7 && right.pan > 0.7 && behind.cutoff < ahead.cutoff)) fail('audio-unit: pan / head shadow ' + JSON.stringify({ ahead, left, right, behind }));
  if (!(A.spatial(L, 0, -2).gain === 1 && far.gain < ahead.gain && far.cutoff < ahead.cutoff && occ.gain < ahead.gain && occ.cutoff <= 900)) fail('audio-unit: falloff / occlusion ' + JSON.stringify({ far, occ }));
  const turned = A.spatial({ x: 0, z: 0, yaw: Math.PI / 2 }, -6, 0); if (Math.abs(turned.pan) > 0.01) fail('audio-unit: listener yaw ' + JSON.stringify(turned));   // turned to face -x: a sound at -x is ahead
  if (!(A.spatial(L, 0, -20).heard && !A.spatial(L, 0, -20, true).heard && !A.spatial(L, 0, -40).heard)) fail('audio-unit: hearing range');
  // emitter: captions with position (no AudioContext), not when out of range / through walls past 16 m
  const s = new A.Sound(), caps = []; s.onCaption = (t, x, z) => caps.push([t, x, z]); s.setListener(0, 0, 0);
  let clear = true; const src = { x: 5, z: 0, w: { los: () => clear } }, em = s.emitter(src);
  em.growl(0.1); src.x = 40; em.growl(0.1); src.x = 20; clear = false; em.giggle(0.1); clear = true; em.giggle(0.1); em.stunned();
  if (JSON.stringify(caps) !== JSON.stringify([['growl', 5, 0], ['giggling', 20, 0]])) fail('audio-unit: emitter captions ' + JSON.stringify(caps));
  // routing: with a (mock) context, an emitter's tone() / noise() go through one panner -> lowpass -> gain chain into the master bus
  const node = (kind) => { const n = { kind, outs: [], connect(o) { n.outs.push(o); return o; }, disconnect() { }, start() { }, stop() { } }; for (const p of ['gain', 'pan', 'frequency', 'Q']) n[p] = { value: 0, setValueAtTime() { }, exponentialRampToValueAtTime() { }, cancelScheduledValues() { }, setTargetAtTime() { } }; return n; };
  const ctx = { currentTime: 0, createGain: () => node('gain'), createStereoPanner: () => node('pan'), createBiquadFilter: () => node('filter'), createOscillator: () => node('osc'), createBufferSource: () => node('buf') };
  const s2 = new A.Sound(); s2.ctx = ctx; s2.master = node('master'); s2.setListener(0, 0, 0); let P = null; const mk = ctx.createStereoPanner, made = []; ctx.createStereoPanner = () => (P = mk()); const mg = ctx.createGain; ctx.createGain = () => { const n = mg(); made.push(n); return n; };
  s2.emitter({ x: -6, z: 0 }).growl(0.1);
  const lp = P?.outs[0], g = lp?.outs[0], fed = made.filter(n => n.outs.includes(P)).length;   // envelope gains of the growl's tone + noise feed the panner
  if (!(P && P.pan.value < -0.7 && lp.kind === 'filter' && g.outs[0] === s2.master && fed === 2 && !s2._dest)) fail('audio-unit: chain ' + JSON.stringify({ pan: P?.pan.value, lp: lp?.kind, fed }));
  s2.growl(0.1); if (s2._dest) fail('audio-unit: _dest leaked');
});
S('smoke-haze', 'nominal', async (page) => {   // a fire fills one room on the player's deck: dense there (cough caption, HP drain, slow, thicker fog), clear on other decks
await installHelpers(page);
const r = await page.evaluate(async () => {
  const g = __game, G = g.G, P = g.P; g.G.forceShip = 0; g.newRun(); g.setQuality('low'); g.CFG.caps = true; document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); await new Promise(r => setTimeout(r, 300)); G.phase = 'play';
  const A = G.comms.alerts, a = A.raise('fire', { scope: 'deck', deck: G.shipDeck }); for (let i = 0; i < 3; i++) { G.phase = 'play'; g.step(0.05, i * 0.05); }
  const S = G.smoke, src = S.srcs[0]; if (!src) return { src: null, raised: !!a, al: A.active().map(x => `${x.def.id}@${x.deck}`), deck: G.shipDeck, away: !!G.away, mode: G.mode, phase: G.phase, world: !!g.world };
  A.t += 40;   // let the smoke build and spread
  const w = g.world, R = src.room; let spot = null; for (let y = R.y; y < R.y + R.h && !spot; y++) for (let x = R.x; x < R.x + R.w; x++) { const [cx, cz] = w.center(x, y); if (!w.solidAt(cx, cz)) { spot = [cx, cz]; break; } }
  if (!spot) return { src: true, spot: null };
  P.x = spot[0]; P.z = spot[1]; G.hp = G.maxHp = 1000; const fog0 = G.fogBase; let slow = 1;
  for (let i = 0; i < 60; i++) { G.phase = 'play'; g.step(0.05, 1 + i * 0.05); P.x = spot[0]; P.z = spot[1]; slow = Math.min(slow, P.smokeSlow); }
  const caps = [...document.querySelectorAll('#caps div')].map(d => d.textContent).join('|');
  const inRoom = { dens: +S.here.toFixed(2), hpLost: +(1000 - G.hp).toFixed(1), slow: +slow.toFixed(2), fog: +(w && g.scene.fog.density / fog0).toFixed(2), caps };
  // another deck: the same alert is pinned to its own deck, so this deck stays clear
  G.shipDeck = (G.shipDeck + 1) % 3; for (let i = 0; i < 3; i++) { G.phase = 'play'; g.step(0.05, 5 + i * 0.05); } const other = { srcs: G.smoke.srcs.length, dens: G.smoke.here };
  A.clear('fire'); return { src: true, spot: true, inRoom, other };
});
console.log('smoke-haze:', JSON.stringify(r));
const I = r.inRoom || {};
if (!(r.src && r.spot && I.dens >= 0.45 && I.hpLost > 2 && I.slow < 0.9 && I.fog > 1.5 && /you cough/.test(I.caps) && r.other.srcs === 0 && r.other.dens === 0)) fail('smoke-haze ' + JSON.stringify(r));
});
S('prompt-truth', 'nominal', async (page) => {   // the prompt names what E does: at every kind of fitting on two decks, with a loose item in front of it and without
await installHelpers(page);
const r = await page.evaluate(async () => {
  const g = __game, G = g.G, P = g.P; G.forceShip = null; G.forceSeed = 5; g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); g.newRun(); await new Promise(r => setTimeout(r, 150)); G.phase = 'play';
  const out = [], seen = new Set(); let t = 0, n = 0; const st = (k) => { for (let i = 0; i < k; i++) g.step(1 / 60, t += 1 / 60); };
  for (const d of [2, 3]) { if (d >= G.ship.decks) continue; g.loadDeck(d + 1);
    for (const L of g.world.d.props.slice()) for (const loose of [false, true]) {
      const key = L.kind + '|' + g.world.d.room[L.ty]?.[L.tx] + loose, o = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => !g.world.solid(L.tx + a, L.ty + b)); if (!o || seen.has(key) || ['ship_ladder', 'cart', 'viewscreen'].includes(L.kind)) continue; seen.add(key); n++;
      for (const e of g.ents) e.used = true; G.carry = null; G.kit.belt.length = 0; P.mode = 'walk'; P.x = (L.tx + .5) * 2.5 + o[0] * 1.9; P.z = (L.ty + .5) * 2.5 + o[1] * 1.9; P.vx = P.vz = 0; P.yaw = Math.atan2(o[0], o[1]); P.pitch = -.35;
      const W = g.world, clutter = W.clutter, take = W.takeClutter; W.clutter = loose ? [{ x: P.x - o[0] * .9, z: P.z - o[1] * .9, name: 'Test mug', real: 'mug' }] : []; W.takeClutter = () => true; st(3);
      const said = document.getElementById('prompt').textContent, belt = G.kit.belt.length; let msg = false; const say = G.say; G.say = () => { msg = true; };
      for (const ty of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(ty, { code: 'KeyE', key: 'e', cancelable: true })); st(1); G.say = say;
      const did = !!(G.carry || G.doing || G.menus.UI.stack.length || G.kit.belt.length > belt || G.phase !== 'play' || msg), took = !!G.carry; if (/\[E\]/.test(said) !== did || /Take the test mug/.test(said) !== took) out.push([d + 1, key, said, did, took]);
      G.doing = null; W.clutter = clutter; W.takeClutter = take; for (let i = 0; i < 4 && G.menus.UI.stack.length; i++) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', cancelable: true })); st(2); } g.standUp?.(); G.phase = 'play'; } }
  return { n, out: out.slice(0, 8) }; });
// Alt-Tab with a key held: the window loses it, and she stands still on the way back
await page.evaluate(() => { const g = __game; g.newRun(); for (let i = 0; i < 20; i++) g.step(1 / 60, i / 60); });
const went = () => page.evaluate(() => { const g = __game, P = g.P; let best = 0; for (let k = 0; k < 4; k++) { P.yaw = k * Math.PI / 2; P.vx = P.vz = 0; const x = P.x, z = P.z; for (let i = 0; i < 20; i++) g.step(1 / 60, i / 60); best = Math.max(best, Math.hypot(P.x - x, P.z - z)); } return best; });
await page.keyboard.down('w'); const held = await went(); await page.evaluate(() => { dispatchEvent(new Event('blur')); }); const left = await went(); await page.keyboard.up('w');
console.log('focus lost:', held.toFixed(2), 'm held,', left.toFixed(2), 'm after'); if (!(held > 0.3 && left < 0.05)) fail(`a held key is not let go when the window loses focus: ${held.toFixed(2)} m, then ${left.toFixed(2)} m`);
console.log('prompt truth:', JSON.stringify(r)); if (r.n < 30 || r.out.length) fail('prompt truth ' + JSON.stringify(r));
});
S('ladder-well', 'nominal', async (page) => {   // the service ladder in a dead-end corridor climbs to the next deck (and back up with Shift)
await installHelpers(page);
const lw = await page.evaluate(async () => {
  const g = __game, G = g.G, P = g.P; G.forceShip = 0; g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
  for (let run = 0; run < 10; run++) { G.forceSeed = 600 + run * 53; g.newRun(); await new Promise(r => setTimeout(r, 120)); if (G.shipDecks[0]?.data?.ladderWell && G.shipDecks[1]?.data?.ladderWell) break; }   // a ship whose first two decks both have a ladder well
  G.phase = 'play'; const out = { start: G.shipDeck, well: !!g.world.d.ladderWell, kind: null };
  const w0 = g.world.d.ladderWell; if (!w0) return out; out.kind = g.world.d.props.find(p => p.tx === w0[0] && p.ty === w0[1])?.kind;
  const [wx, wy, dx, dy] = w0, [cx, cz] = g.world.center(wx + dx, wy + dy); P.x = cx; P.z = cz; P.yaw = Math.atan2(dx, dy); P.pitch = 0; G.phase = 'play';
  out.climbed = G.climbWell(1); for (let i = 0; i < 80; i++) g.step(0.05, 1 + i * 0.05);   // 'later' runs on the test clock
  out.down = G.shipDeck; out.phase = G.phase; const w1 = g.world.d.ladderWell; out.well1 = !!w1;
  if (w1) { const [tx, ty] = g.world.tile(P.x, P.z); out.atWell = Math.abs(tx - (w1[0] + w1[2])) + Math.abs(ty - (w1[1] + w1[3])) === 0; }
  { const say = () => { for (let i = 0; i < 3; i++) g.step(1 / 60, 8 + i / 60); return document.getElementById('prompt').textContent; }, w = g.world.d.ladderWell; P.yaw = Math.atan2(w[2], w[3]); P.pitch = 0; const a = say(); P.pitch = 0.5; const b = say(); out.look = [a, b]; P.pitch = 0; }   // level: down, looking up: up (a phone has no Shift)
  out.up = G.climbWell(-1); for (let i = 0; i < 80; i++) g.step(0.05, 10 + i * 0.05); out.back = G.shipDeck;
  return out;
});
console.log('ladder well:', JSON.stringify(lw));
if (!(lw.well && lw.kind === 'ship_ladder' && lw.climbed && lw.down === lw.start + 1 && lw.phase === 'play' && lw.well1 && lw.atWell && lw.up && lw.back === lw.start && /Climb up to Deck 1$/.test(lw.look?.[1]) && (lw.look[0] === lw.look[1] || /Climb down to Deck 3/.test(lw.look[0])))) fail('ladder well ' + JSON.stringify(lw));
// every deck has the same number of lights (a dark stand-in lamp where there is no well): three.js keys lit shader programs on the light count, so one light
// more or less recompiled every lit material at the next lift arrival (js/world.js _ladderWellDress, tools/decktime.mjs)
const lc = await page.evaluate(() => {
  const g = __game, G = g.G, count = () => { const c = {}; g.scene.traverseVisible(o => { if (o.isLight) c[o.type] = (c[o.type] || 0) + 1; }); return JSON.stringify(c); };
  const here = G.shipDeck, a = count(), D = G.shipDecks[here].data, w = D.ladderWell; D.ladderWell = null;
  try { g.loadDeck(here + 1); return { withWell: a, without: count(), hadWell: !!w }; } finally { D.ladderWell = w; g.loadDeck(here + 1); G.phase = 'play'; }
});
console.log('ladder well lights:', JSON.stringify(lc));
if (!lc.hadWell || lc.withWell !== lc.without) fail('deck light count differs without a ladder well ' + JSON.stringify(lc));
});
S('search', 'nominal', async (page) => {   // open a wall fixture: this run's deck, the player in front of a fixture with a clear stand point, crew moved off, no damaged system in reach
await installHelpers(page);
const srch = await page.evaluate(async () => {
  const g = __game, P = g.P, T = __T, out = { sites: 0, kinds: {}, opened: false, prompt: '' };
  g.newRun(); g.setQuality('low'); out.sites = g.world.searchSites?.length || 0;
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); g.G.phase = 'play'; g.G.hp = g.G.maxHp = 1e6;
  T.quiet(); for (const r of g.repairPts) if (g.shipState.status(r.sys) !== 'nominal') g.shipState.repair(r.sys);   // a damaged system's [Hold E] Repair outranks Open by design (js/main.js prompt order)
  for (const s of g.world.searchSites) out.kinds[s.kind] = (out.kinds[s.kind] || 0) + 1;
  const stand = (s) => [s.x + s.nx * 0.9, s.z + s.nz * 0.9], site = g.world.searchSites.find(s => T.open(...stand(s), 0.25)) || g.world.searchSites[0]; if (site) {
    const [sx, sz] = stand(site); out.moved = T.clearSite(sx, sz, 3);   // nobody standing by (the prompt would offer a talk instead)
    P.x = sx; P.z = sz; P.yaw = Math.atan2(site.nx, site.nz); P.vx = P.vz = 0;   // stand in front, look at the wall
    g.step(1 / 60, 900); out.prompt = document.getElementById('prompt').textContent;
    for (const t of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(t, { code: 'KeyE', key: 'e', bubbles: true }));
    out.opened = !!g.stowUI?.open; g.G.menus?.UI?.closeAll?.();
  }
  return out;
});
console.log('search:', JSON.stringify(srch)); if (!(srch.sites > 0 && srch.opened && /Open/.test(srch.prompt))) fail('fixture search ' + JSON.stringify(srch));
});
S('inventory', 'nominal', async (page) => {   // look-at examine text on a prop, clutter prompts (the room-type scan is the node section inventory-rooms)
await installHelpers(page);
const inv = await page.evaluate(async () => {
  const g = __game, P = g.P, T = __T, out = { clutter: 0, examine: '', examineKind: '', clutterPrompt: '' };
  for (let i = 0; i < 4; i++) { g.newRun(); g.setQuality('low'); out.clutter += g.world.clutter?.length || 0; }   // clutter count over 4 runs (not a retry: every run counts)
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); g.G.phase = 'play'; g.G.hp = g.G.maxHp = 1e6;   // the probes run on the last of those runs
  T.quiet(); for (const r of g.repairPts) if (g.shipState.status(r.sys) !== 'nominal') g.shipState.repair(r.sys);
  const w = g.world, K4 = ['crate', 'table', 'bunk', 'biobed'];   // look at a crate / table / bunk / biobed from its open side (any floor prop with examine text when the deck has none of them)
  const look = (x, z, yaw, pitch) => { P.x = x; P.z = z; P.y = 0; P.yaw = yaw; P.pitch = pitch; P.vx = P.vz = 0; g.step(1 / 60, 950); g.step(1 / 60, 950.02); return document.getElementById('prompt').textContent; };
  for (const pr of [...w.d.props.filter(p => K4.includes(p.kind)), ...w.d.props.filter(p => !K4.includes(p.kind))]) { const [cx, cz] = w.center(pr.tx, pr.ty), sd = T.openSideOf(cx, cz, 1.7, 1.3); if (!sd) continue;
    T.clearSite(sd.x, sd.z, 3.5); const t = look(sd.x, sd.z, sd.yaw, -0.6); if (t && !/Search|\[E\]|\[Hold E\]|— nominal|Tubelift/.test(t)) { out.examine = t; out.examineKind = pr.kind; break; } if ((out.tried ||= []).length < 6) out.tried.push(pr.kind + ': ' + t); }
  const cands = (w.clutter || []).filter(c => !(w.searchSites || []).some(s => Math.hypot(s.x - c.x, s.z - c.z) < 3) && Math.hypot(w.liftPos.x - c.x, w.liftPos.z - c.z) > 4);   // away from search fixtures and the lift (their prompts outrank it)
  for (const c of cands) { const sd = T.openSideOf(c.x, c.z, 0.9); if (!sd) continue; T.clearSite(sd.x, sd.z, 3.5); const t = look(sd.x, sd.z, sd.yaw, 0); if (/^\[E\] Take /.test(t)) { out.clutterPrompt = t; break; } }
  return out;
});
console.log('inventory in game:', JSON.stringify(inv)); if (!(inv.clutter > 20 && inv.examine && inv.clutterPrompt)) fail('inventory in game ' + JSON.stringify(inv));
});
S('props', 'nominal', async (page) => {   // prop models: footprints, use points, tris, item art, shuttle cradle / bay door
const propsOk = await page.evaluate(async () => {
  if (!__game.world) { __game.newRun(); __game.setQuality('low'); }   // --only props on a fresh page
  const { PROP_KINDS, PROP_GALLERY, PROP_ART_FIXTURES, buildProp } = await import('./js/world.js'), { PROP_ART } = await import('./js/propart.js'), bad = []; let maxTris = 0, art = 0;
  const tris = (o) => { let n = 0; o.traverse(m => { if (m.isMesh) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return Math.round(n); };
  for (const k of PROP_GALLERY) { try { const g = buildProp(k); if (!g || !g.children.length) { bad.push(k); continue; }
    if (!PROP_ART[k]) continue; art++; const u = g.userData, n = tris(g); maxTris = Math.max(maxTris, n);
    if (n < 100 || n > 8000) bad.push(`${k}: ${n} tris`);   // galley props run 4,500-6,600 (stools, bottles, plate racks), the rest under 2,600
    if (u.top !== undefined && !(u.top > 0 && u.top < (k === 'catwalk' ? 2.7 : 2.5))) bad.push(`${k}: top ${u.top}`);
    if (PROP_KINDS.includes(k)) {   // floor props gen.js places: a footprint for collision, use points for crew, seat height on seated ones
      if (!(Array.isArray(u.box) && u.box.length === 4 && u.box[0] < u.box[1] && u.box[2] < u.box[3] && Math.max(-u.box[0], u.box[1], -u.box[2], u.box[3]) <= 1.25)) bad.push(`${k}: box ${JSON.stringify(u.box)}`);
      if (!(u.spots?.length || u.use)) bad.push(`${k}: no spots/use`);
      if (u.spots && !u.spots.every(sp => sp.length === 3 && sp.every(Number.isFinite))) bad.push(`${k}: spots`);
      if (g.getObjectByName('chair') && !(u.seat > 0.3)) bad.push(`${k}: seated station without a seat height`);
    } else if (!PROP_ART_FIXTURES.has(k) && !u.box && !u.seat && !u.size) bad.push(`${k}: no footprint`);
  } catch (e) { bad.push(k + ': ' + e.message); } }
  { const { makeJunction } = await import('./js/sysview.js'), j = makeJunction({ id: 'coolant', name: 'Coolant & Plumbing' }, 'JCT 01-01', 'Engineering', 0xc8a020); if (!j.lamp || !j.door || j.lamp.parent !== j.door || j.group.userData.insert !== 'manifold') bad.push('junction: lamp/door/insert'); }
  { const { buildItem, kindForName } = await import('./js/itemart.js'), { ITEMS } = await import('./js/equipment.js');   // batch items: built, in ITEMS, named by keyword
    for (const k of ['ladle', 'stockpot', 'fryingpan', 'stretcher', 'iv_bag', 'forceps', 'kidney_dish', 'bandage']) { const it = buildItem(k); if (!it || !ITEMS[k] || it.userData.tris > 1000) bad.push('item ' + k); }
    if (!ITEMS.stretcher.two) bad.push('stretcher not two-handed');
    for (const k of ['soil_meter', 'pruning_shears', 'harvest_tote', 'wheel_chocks', 'tiedown_strap', 'ratchet_strap', 'tag_scanner', 'coil_cartridge', 'patch_plate', 'pipe_clamp', 'seal_gauge', 'breather', 'cuffs', 'tether', 'headset', 'light_panel', 'injector_spare']) { const it = buildItem(k); if (!it || !ITEMS[k] || it.userData.tris > 1000) bad.push('item ' + k); }   // batches 5-11
    for (const k of ['coverall', 'scrubs', 'apron_fold', 'skullcap', 'gloves_nitrile', 'suit_bag', 'half_mask', 'stool', 'lamp', 'meter', 'snips', 'tape', 'frame']) if (!buildItem(k)) bad.push('item ' + k);   // clutter-only kinds (wear batch folded forms, batch 11 small things)
    for (const [nm, k] of [['pH and EC meter, handheld', 'soil_meter'], ['Wheel chocks', 'wheel_chocks'], ['restraints, flexible cuffs', 'cuffs'], ['radio headset', 'headset'], ['trauma shears', 'snips'], ['Handheld multimeter', 'meter'], ['Nitrile gloves box', 'gloves_nitrile'], ['spare coil module', 'coil_cartridge']]) if (kindForName(nm) !== k) bad.push(`kindForName ${nm} -> ${kindForName(nm)}`);
    for (const [nm, k] of [['soup ladle', 'ladle'], ['stock pot, 40 L', 'stockpot'], ['frying pan', 'fryingpan'], ['saline bag', 'iv_bag'], ['gauze dressing roll', 'bandage'], ['folding stretcher', 'stretcher']]) if (kindForName(nm) !== k) bad.push(`kindForName ${nm} -> ${kindForName(nm)}`); }
  { const { World } = await import('./js/world.js'), { generate } = await import('./js/gen.js');   // batches 5-11 add-ons: the shuttle on its cradle, the core's detail, the bay door and systems board on the walls
    let sh = 0, cradle = 0, bay = 0, bays = 0;
    for (let s = 1, built = 0; s < 80 && bays < 2 && built < 3; s++) { const d = generate(4, s * 131 + 7); if (!d.rooms.some(r => r.type === 'shuttlebay')) continue; built++;   // a few worlds only (each one is a full deck)
      const w = new World(d, __game.world.ship); w.group.traverse(o => { if (o.userData?.name === 'shuttle_cradle') cradle++; if (o.userData?.name === 'bay_door') bay++; });
      sh += d.props.filter(p => p.kind === 'shuttle').length; bays += d.rooms.filter(r => r.type === 'shuttlebay').length; w.dispose?.(); }
    if (cradle < sh) bad.push(`shuttles on cradles ${cradle}/${sh}`); if (bays && !bay) bad.push('no bay door in ' + bays + ' shuttlebays'); }
  return { n: PROP_KINDS.length, gallery: PROP_GALLERY.length, art, maxTris, bad };
});
console.log('props:', JSON.stringify(propsOk)); if (propsOk.bad.length || propsOk.n < 56 || propsOk.art < 34) fail('prop models');
});
// ---- Systems Nominal (default mode) ----
S('nominal', 'nominal', async (page2) => {   // calm start, lift doors, rides down / up / one deck, locked lift, billet / duty / phases / death, NPC walk, tubes, dodge, evacuation, equipment, handhelds, doors, terminal
await installHelpers(page2);
const nom = await page2.evaluate(async () => {
  const g = __game, P = g.P, out = { log: [] }; g.G.forceShip = 0; g.newRun(); g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); g.G.hp = g.G.maxHp = 1e6;
  const key = (code) => { for (const t of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true })); };
  let t = 0; const tick = (n) => { for (let i = 0; i < n; i++) { t += 1 / 30; g.step(1 / 30, t); } };
  const G = g.G, D = G.ship.decks;
  out.start = { mode: G.mode, deck: G.deck, shipDeck: G.shipDeck, inCar: g.inCarTile(), decks: G.shipDecks.length, D, auto: g.shipState.auto, };
  tick(900);   // 30 s: nothing goes wrong by itself
  out.calm = { faults: g.shipState.faulted().length, simBodies: g.ents.filter(e => e.simmed && !e.board && !e.walk?.vanish).length, simHere: g.sim.bodies(G.shipDeck + 1).size };   // bodies on their way into the lift have already left in the sim
  if (out.calm.simBodies > out.calm.simHere || (out.calm.simHere && !out.calm.simBodies)) out.simBad = out.calm;
  // walk out and back in: doors open as you approach, the panel opens when you step into the car
  const w = g.world, c = w.car; const far = (k) => { P.x = c.x + c.dx * k; P.z = c.z + c.dy * k; P.vx = P.vz = 0; };
  const loud = __T.quiet(); __T.clearSite(c.x, c.z, 9);   // nobody walks up to the car while the doors are under test (crew walking up / in the doorway keep them open by design)
  far(5.0); tick(5); const nearOpen = w.liftOpen; far(9); let held = 0; for (; held < 6 * 30 && w.liftOpen; held++) { far(9); tick(1); }   /* budget 6 s: npcT 1 s + the 1.6 s shut timer + up to 4 s for boarders already in the car (carStep) */ out.doors = { nearOpen, farShut: !w.liftOpen, heldSecs: +(held / 30).toFixed(1) }; loud();
  far(3.0); tick(5); P.x = c.x; P.z = c.z; tick(3); out.walkIn = { phase: G.phase, panel: document.getElementById('liftui').className, rows: [...document.querySelectorAll('#liftrows .lr')].map(r => r.textContent) };
  key('Escape'); tick(2); out.cancel = G.phase;
  // search a fixture on deck 1, ride down to the bottom deck and back up
  const site = w.searchSites[0]; if (site) site.used = true;
  const ride = (n) => { g.openLiftPanel(); if (G.phase !== 'select') return { err: 'panel did not open on deck ' + (G.shipDeck + 1) }; const from = G.shipDeck; key('Digit' + n); if (G.phase !== 'ride') return { err: 'no ride started', phase: G.phase }; let ticks = 0, shaken = false, seen = new Set(); const cam0 = g.camera.position.y;
    while (G.phase === 'ride' && ticks < 30 * 12) { tick(1); ticks++; seen.add(document.getElementById('liftbig').textContent); if (Math.abs(g.camera.position.y - (P.y + P.eye)) > 1e-4) shaken = true; }
    return { from, to: G.shipDeck, secs: +(ticks / 30).toFixed(1), phase: G.phase, inCar: g.inCarTile(), doorsOpening: g.world.liftOpen, indicator: seen.size, shaken }; };
  out.down = ride(D); tick(40); out.mid = { deck: G.deck, zone: document.getElementById('liftrows') && true };
  out.one = null; out.up = ride(1); tick(10);
  out.persist = site ? g.world.searchSites[0].used : null;
  // one deck at a time = the shortest ride
  out.hop = ride(2);
  // locked while the lifts system is offline
  g.shipState.damage('lifts', 1); tick(5); out.locked = { fx: G.fx.liftLocked, panel: (G.phase = 'play', g.openLiftPanel(), G.phase) }; g.shipState.repair('lifts'); tick(5);
  out.unlocked = (g.openLiftPanel(), G.phase); key('Escape'); tick(2);
  { // billet, duty, phases, death -> continue as someone else
    G.phase = 'play'; const D = g.duty, ph = g.phases, old = G.player; out.billet = { isPlayer: old.isPlayer, billet: old.billet, loops: D.loops.length, mission: G.mission, hud: !!document.getElementById('bd-board') };
    const l = D.loops[0]; D.setPlace(G.shipDeck + 1, l.room); l.state = 'due'; l.dueAt = D.t; const r = D.perform(l.id, 'proper'); tick(1); out.duty = { ok: r.ok, busy: !!D.busy }; { D.cancel(); const l2 = D.loops[1] || D.loops[0]; l2.spot = 'door'; l2.state = 'due'; l2.dueAt = D.t; D.setPlace(G.shipDeck + 1, l2.room); G.phase = 'play'; const before = l2.state, sx = P.x, sz = P.z; P.x = -40; P.z = -40; g.interact(); P.x = sx; P.z = sz; const jg = g.jobgame, H = G.hands, b = H?.bench, jgOpen = !!jg?.active || !!b; if (b) { let bad = 0; while (H.bench === b && bad++ < 9000) b.stepAt(0) ? b.stepDone(0) && (H.o.done(), H.close(true)) : 0; }   /* the desk job's hands-on close-up (js/hands/ui.js); played by finger in the hands section */ else if (jgOpen) { jg.key('Enter'); for (let i = 0; i < 2000 && jg.game?.state === 'play'; i++) { for (const [c, d] of jg.game.hint()) jg.key(c, d); jg.tick(1 / 30); } jg.tick(1); }   /* E at the door panel opens its wiring mini-game (js/jobgame-ui.js): play it through */ out.duty.quick = { before, after: l2.state, busy: !!D.busy && D.busy.loop === l2, game: jgOpen }; D.cancel(); }
    for (let i = 0; i < 40; i++) { D.tick(1); } out.duty.board = D.board().length;
    ph.enabled = true; for (let i = 0; i < 30; i++) ph.tick(30); out.phases = ph.status(); const hz = ph.hazard(G.shipDeck + 1, { zone: 'engineering' }); out.phases.hazard = !!hz || ph.modeDef?.lethal === null;
    g.nomDie('test'); out.dead = { phase: G.phase, btns: document.querySelectorAll('#bd-end button').length, shown: document.getElementById('bd-end').classList.contains('show') };
    document.querySelector('#bd-end button').click(); tick(5); out.cont = { phase: G.phase, changed: G.player !== old, newIsPlayer: G.player.isPlayer, oldDead: old.status, hp: G.hp, same: G.duty.debt === D.debt };
    { // NPC walking: a visible crew member walks a real path to another tile
      G.phase = 'play'; const w = g.world, e = g.ents.find(x => x.simmed); out.walk = { have: !!e };
      if (e) { const tiles = w.d.openTiles.filter(([x, y]) => w.d.grid[y][x] === 0 && !w.isTube(x, y)), here = w.tile(e.x, e.z), f0 = w.field(here[0], here[1], true);
        const far = tiles.filter(([x, y]) => f0[x + y * w.W] > 8 && f0[x + y * w.W] < 30)[0]; out.walk.far = !!far;
        if (far) { const f = g.pathField(far[0], far[1]), d0 = f[here[0] + here[1] * w.W]; P.x = e.x + 3; P.z = e.z; g.startWalk(e, far[0], far[1], false); tick(240); const now = w.tile(e.x, e.z), d1 = f[now[0] + now[1] * w.W]; out.walk.d0 = d0; out.walk.d1 = d1; out.walk.closer = d1 < d0 || !e.walk; out.walk.inside = w.d.grid[now[1]][now[0]] === 0; const tw = e.walk; for (let i = 0; i < 900 && e.walk === tw && tw; i++) tick(1); const fin = w.tile(e.x, e.z);   /* until this walk ends: afterwards the sim may walk the body back to its spot */ out.walk.gait = g.describeGait(g.gaitFor(e) && e.gaitBase); out.walk.fid = e.fid?.hist.length || 0; out.walk.add = !!e.mesh.userData.human.add; out.walk.arrived = e.walk !== tw && fin[0] === far[0] && fin[1] === far[1]; } }
    }
    { // running, dodging, crawling through tubes and climbing ladders, evacuation
      G.phase = 'play'; const di = G.shipDecks.findIndex((d, i) => d.data.tubes.some(tb => tb.tiles.length >= 3 && tb.ladder > 0) && g.sim.onDeck(i + 1).length > 1); if (di >= 0 && di !== G.shipDeck) { g.loadDeck(di + 1); tick(5); G.phase = 'play'; } g.simBodies(0, true);
      const w = g.world, es = g.ents.filter(x => x.simmed), r = { have: es.length, deck: G.shipDeck };
      const tube = w.d.tubes.find(t => t.tiles.length >= 3 && t.ladder > 0) || w.d.tubes[0]; r.tubes = w.d.tubes.length;
      if (tube && es[0]) { const e = es[0], a = tube.tiles[0], b = tube.tiles[tube.tiles.length - 1], [ax, az] = w.center(a[0], a[1]); e.walk = null; e.x = ax; e.z = az; e.mesh.position.set(ax, 0, az); P.x = ax + 25; P.z = az;
        g.startWalk(e, b[0], b[1], false, { tubes: true, run: false }); const clips = new Set(); let maxY = 0, n = 0; for (; n < 2400 && e.walk; n++) { tick(1); clips.add(e.clip); maxY = Math.max(maxY, e.y || 0); } r.tube = { len: tube.tiles.length, ladder: tube.ladder, secs: +(n / 30).toFixed(1), clips: [...clips], maxY: +maxY.toFixed(2), done: !e.walk, dbg: e.walk ? { inEnts: g.ents.includes(e), wsN: e.wsN, parent: !!e.mesh.parent, vis: e.mesh.visible, haul: !!e.haul, op: !!e.op, x: +e.x.toFixed(2), z: +e.z.toFixed(2), v: +(e.v || 0).toFixed(2), stuck: +(e.walk.stuck || 0).toFixed(1), pauseT: e.pauseT || 0, ghost: e.ghost || 0, heading: e.heading, tile: w.tile(e.x, e.z), tgt: [b[0], b[1]], fieldHere: g.pathField(b[0], b[1], true)[w.tile(e.x, e.z)[0] + w.tile(e.x, e.z)[1] * w.W], tubeAxis: w.d.tubeAxis[w.tile(e.x, e.z)[0] + w.tile(e.x, e.z)[1] * w.W] } : null }; }
      const cands2 = es.filter((x, i) => i > 0 && !x.haul && !x.op?.cart); let e2 = null; const ok2 = [];   /* a body that can dodge where it stands (not boxed in by a wall): probe each without moving it, then run the real check on the first that starts a walk */
      for (const c of cands2) { c.walk = null; c.dodgeCool = 0; const sv = [P.x, P.z, P.vx, P.vz]; P.x = c.x - 1.8; P.z = c.z; P.vx = 5.4; P.vz = 0; P.sprint = true; g.dodgeCheck(c, 0.016, 1.8); P.sprint = false; const started = !!c.walk; c.walk = null; c.dodgeCool = 0; [P.x, P.z, P.vx, P.vz] = sv; if (started) { ok2.push(c); if (ok2.length >= 3) break; } }
      /* the sim can send the chosen body's person off the deck mid-check (a lift walk, 26 m away: not a dodge result): then the check runs again on the next body that can dodge */
      for (const ec of ok2.length ? ok2 : cands2.slice(0, 1)) { e2 = ec; let left = false; G.simT = 1e9; if (g.haul) g.haul.t = 1e9; e2.walk = null; e2.dodgeCool = 0;   /* no cart job either: one starting on this body mid-check walks it off (js/haul.js, every 16-38 s) */   /* hold the schedule still: a body whose walk the test nulls (or whose block changes meanwhile) otherwise walks on to its sim spot, up to 40 m away (docs/pathing.md iteration 4) */ const [tx, ty] = w.tile(e2.x, e2.z), p0 = [e2.x, e2.z]; P.x = e2.x - 1.8; P.z = e2.z; P.vx = 5.4; P.vz = 0; P.sprint = true; g.dodgeCheck(e2, 0.016, 1.8); P.sprint = false; r.dodge = { started: !!e2.walk, run: !!e2.run }; { const e3 = es.find((x, i) => i > 0 && x !== e2); if (e3) { e3.walk = null; e3.dodgeCool = 0; P.x = e3.x - 1.8; P.z = e3.z; P.vx = 3.3; P.vz = 0; P.sprint = false; g.dodgeCheck(e3, 0.016, 1.8); r.walkNoScatter = !e3.walk; P.vx = 0; } } P.vx = 0; P.x += 30;
        const gone = () => { left = left || e2.simKey === 'lift' || e2.walk?.opts?.sim === 'lift'; };
        for (let i = 0; i < 400 && e2.walk; i++) { tick(1); gone(); } r.dodge.moved = +Math.hypot(e2.x - p0[0], e2.z - p0[1]).toFixed(2); for (let i = 0; i < 900 && (e2.walk || e2.retT > 0 || e2.returnTo); i++) { tick(1); gone(); } r.dodge.back = +Math.hypot(e2.x - p0[0], e2.z - p0[1]).toFixed(2); G.simT = 0; r.dodge.leftDeck = (r.dodge.leftDeck || 0) + (left ? 1 : 0); if (!left) break; }
      const ph = g.phases; ph.enabled = false; ph.index = 4; g.G.evacT = 0; g.evacuationStep(2); r.evac = g.sim.over.size; for (const p of g.roster.people) g.sim.release(p); ph.index = 0;
      out.move2 = r;
    }
    { // equipment motions, held items, carts, player carry (js/equipment.js, js/carry.js, js/haul.js)
      G.phase = 'play'; g.simBodies(0, true); if (g.ents.filter(x => x.simmed).length < 4) { const dn = G.shipDecks.findIndex((d, i) => g.sim.onDeck(i + 1).length >= 5); if (dn >= 0) { g.loadDeck(dn + 1); tick(5); G.phase = 'play'; g.simBodies(0, true); } }   // a deck with people on it
      G.simT = 1e9; if (g.haul) g.haul.t = 1e9;   // hold the schedule still while we watch one body (restored below)
      const simTick0 = g.sim?.tick; if (g.sim) g.sim.tick = () => { };   /* the crew schedule's lift departures (simDepart) otherwise send the watched body off mid-check; restored at out.equip */
      const w = g.world, HL = g.haul, q = { haul: !!HL }, hum = (x) => x?.mesh?.userData.human;
      const nb = (p) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [p.tx + a, p.ty + b]).find(([x, y]) => w.d.grid[y]?.[x] === 0 && !w.isTube(x, y));
      let e = g.ents.find(x => x.simmed && hum(x) && !x.walk); const cp = w.d.props.find(p => p.kind === 'console' && nb(p));
      if (e) { e.walk = null; e.haul = null; if (cp) { const [x, z] = w.center(...nb(cp)); e.x = x; e.z = z; e.mesh.position.set(x, 0, z); e.faceAt = w.center(cp.tx, cp.ty); } e.spot = 'console'; g.opEnd(e); g.opStart(e); }
      if (e?.op) { const st = new Set(), ge = new Set(), cl = new Set(), faced = !!e.opGoal && Math.abs(Math.atan2(Math.sin(e.opGoal.yaw - e.mesh.rotation.y), Math.cos(e.opGoal.yaw - e.mesh.rotation.y))) < 2; for (let i = 0; i < 30 * 30; i++) { P.x = e.x + 2.2; P.z = e.z; P.vx = P.vz = 0; tick(1); if (!e.op) break; st.add(e.opStep); cl.add(hum(e).current); if (Object.keys(hum(e).add || {}).length > 3) ge.add(e.opStep); }
        q.op = { key: e.op?.key, steps: st.size, gest: ge.size, clips: [...cl], faced, still: !e.walk };
        e.spot = 'workbench'; e.opProp = null; g.opEnd(e); g.opStart(e); for (let i = 0; i < 150 && !hum(e).held?.hand_r; i++) tick(1); const H = hum(e), h = H.held?.hand_r, bp = new (h?.position.constructor || Object)(); q.held = { id: h?.userData.id || null, bone: h?.parent?.name || null };
        if (h) { const a = h.children[0].getWorldPosition(bp.clone()), b = H.bones.hand_r.getWorldPosition(bp.clone()); q.held.dist = +a.distanceTo(b).toFixed(3); for (let i = 0; i < 20; i++) tick(1); q.held.follows = h.children[0].getWorldPosition(bp.clone()).distanceTo(H.bones.hand_r.getWorldPosition(bp.clone())) < 0.3; }
        g.opEnd(e); q.held.dropped = !H.held?.hand_r; }
      // NPC haul: walk to a cart, grab it, push it along a path, release it
      if (HL) { HL.t = 1e9; let job = null; for (const c of g.ents.filter(x => x.simmed && hum(x) && !x.walk)) { if (c.op) g.opEnd(c); job = HL.startJob(c, true); if (job) { if (job.kind !== 'cart') { HL.endJob(job); job = null; continue; } break; } }
        if (job) { const c = job.cart, e2 = job.e, c0 = [c.x, c.z], w0 = c.mesh.userData.wheels[0].rotation.x, ph = new Set(); let gap = 0, n = 0; P.x = e2.x + 30; P.z = e2.z;
          for (; n < 30 * 160 && HL.jobs.includes(job); n++) { tick(1); ph.add(job.phase); if (job.phase === 'push') gap = Math.max(gap, Math.hypot(c.x - e2.x, c.z - e2.z)); }
          q.cart = { phases: [...ph], moved: +Math.hypot(c.x - c0[0], c.z - c0[1]).toFixed(2), gap: +gap.toFixed(2), wheels: +Math.abs(c.mesh.userData.wheels[0].rotation.x - w0).toFixed(1), released: c.pusher === null && !e2.haul && !e2.pushing, secs: +(n / 30).toFixed(1) }; } }
      // player: grab a cart, push it, load/unload, carry weight, drop and pick up, let go
      if (HL) { const t = w.d.openTiles.find(([x, y]) => [0, 1, 2, 3].every(k => w.d.grid[y]?.[x + k] === 0 && !w.isTube(x + k, y) && !(w.car && w.car.tx === x + k && w.car.ty === y)) && [-1, 1].every(k => !w.isTube(x - 1, y + k))); if (t) { const [x0, z0] = w.center(t[0], t[1]); for (const e3 of g.ents) if (e3.simmed && Math.hypot(e3.x - x0 - 3, e3.z - z0) < 5) { e3.x += 40; e3.mesh.position.x = e3.x; }
        G.phase = 'play'; /* a pointer-lock loss during the long NPC checks above pauses the game (main.js lock error); pushing needs 'play' */ const c = HL.addCart('cargo', x0 + 1.6, z0, Math.PI / 2, false); P.x = x0 + 0.1; P.z = z0; P.y = 0; P.vx = P.vz = 0; P.yaw = -Math.PI / 2; P.mode = 'walk'; G.carry = null; const pr0 = HL.prompt();
        const grab = HL.interact(), d0 = c.x; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' })); let vmax = 0; for (let i = 0; i < 45; i++) { tick(1); vmax = Math.max(vmax, Math.hypot(P.vx, P.vz)); } dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' })); tick(3);
        q.push = { prompt: /Push/.test(pr0), grab, pushing: !!P.pushing, moved: +(c.x - d0).toFixed(2), ahead: +(c.x - P.x).toFixed(2), vmax: +vmax.toFixed(2), mul: P.carryMul };
        G.carry = { name: 'Field toolbox', real: '', item: 'toolbox' }; tick(1); q.carry = { vm: !!HL.vm, bonus: g.haul && G.carry.item === 'toolbox' }; const n0 = c.mesh.userData.load.length; HL.putDown(); q.carry.loaded = c.mesh.userData.load.length === n0 + 1 && !G.carry; HL.takeFromCart(); q.carry.unloaded = G.carry?.item === 'toolbox'; G.carry = { name: 'Faucet washers', real: '', item: null }; HL.putDown(); q.carry.plain = !G.carry && c.mesh.userData.load.length === n0 + 1; HL.takeFromCart(); q.carry.plain &&= G.carry?.name === 'Faucet washers';
        HL.interact(); q.push.released = !P.cart && !P.pushing && c.pusher === null; tick(1); q.push.mulAfter = P.carryMul;
        G.carry = { name: 'Supply crate', real: '', item: 'crate' }; tick(1); q.carry.slow = P.carryMul; P.yaw = Math.PI / 2; HL.putDown(); q.carry.dropped = HL.dropped.length === 1 && !G.carry; HL.interact(); q.carry.picked = G.carry?.item === 'crate' && !HL.dropped.length; { const wt = g.world.d.openTiles.find(([x, y]) => g.world.grid[y][x] === 0 && !g.world.isTube(x, y) && g.world.grid[y - 1]?.[x] === 1), was = [P.x, P.z, P.yaw]; [P.x, P.z] = g.world.center(...wt); P.z -= 0.85; P.yaw = 0; const n1 = HL.dropped.length; G.carry = { name: 'Bucket', real: '', item: null }; q.carry.atWall = HL.putDown() && HL.dropped.length === n1 + 1; q.carry.atWall &&= HL.interact() && G.carry?.name === 'Bucket'; [P.x, P.z, P.yaw] = was; } G.carry = null; tick(1); HL.keepCarts(); q.carry.kept = HL.kept['carts' + HL.deck].includes(c) && c.x !== c.home[0]; } }
      out.equip = q; G.simT = 0; if (g.sim && simTick0) g.sim.tick = simTick0;
    }
    { // handhelds: NPC kit on the body / in the hand, tricorder speeds a repair, improvised weapon stuns and breaks a foldable (js/handhelds.js, js/kit.js)
      G.phase = 'play'; g.simBodies(0, true); if (g.ents.filter(x => x.simmed && !x.walk && !x.cower).length < 3) { const dn = G.shipDecks.findIndex((d, i) => g.sim.onDeck(i + 1).length >= 5); if (dn >= 0) { g.loadDeck(dn + 1); tick(5); G.phase = 'play'; g.simBodies(0, true); } }   /* the evacuation probe above can empty this deck: go where people are (as the equipment block does) */
      const simTick1 = g.sim?.tick; if (g.sim) g.sim.tick = () => { };   /* as in the equipment block: no lift departures mid-check; restored at out.hh */ G.simT = 1e9; if (g.haul) g.haul.t = 1e9;   /* hold the schedule and the cart jobs: a haul job taking the picked body ends its op mid-check */ const HHm = await import('./js/handhelds.js'), K = g.kit, q = { kit: !!K }, hum = (x) => x?.mesh?.userData.human;
      const SEATED = new Set(['bar', 'table', 'sofa', 'bunk']), /* a body on a seat / bunk drops its op on the first tick (js/main.js SIT_SPOTS) */ belt = (x) => HHm.loadoutFor(x.person).some(i => ['belt', 'back'].includes(HHm.HANDHELDS[i].holster)); const pick = () => g.ents.find(x => x.simmed && hum(x) && !x.walk && !x.haul && !x.cower && !SEATED.has(x.spot) && belt(x)); let e = pick();
        for (let dn = 1; !e && dn <= G.shipDecks.length; dn++) { if (dn === G.deck || g.sim.onDeck(dn).length < 3) continue; g.loadDeck(dn); tick(5); G.phase = 'play'; g.simBodies(0, true); e = pick(); }   /* a body that actually carries a belt kit: this deck may have none (the generator changed), so look on other decks */
        e = e || g.ents.find(x => x.simmed && hum(x) && !x.walk && !x.haul && !x.cower && !SEATED.has(x.spot)); if (e) { g.opEnd(e); e.kitWorn = null; g.opStart(e); const worn = Object.values(e.kitWorn || {}); q.worn = { n: worn.length, bone: worn[0]?.holder.parent?.name || null };
        const ok = (await import('./js/equipment.js')), op = new ok.Operator('post', e.person, 3, { toolSteps: HHm.toolScript('tricorder_sec'), toolP: 1 }); e.op = op; e.opHeld = { hand_r: null, hand_l: null }; e.opGoal = e.opGoal || { x: e.mesh.position.x, z: e.mesh.position.z, yaw: e.mesh.rotation.y, y: 0 }; let held = null; for (let i = 0; i < 30 * 40 && !held; i++) { P.x = e.x + 2.5; P.z = e.z; tick(1); if (!e.op) { break; } held = hum(e).held?.hand_r?.userData.id === 'tricorder_sec' ? hum(e).held.hand_r.parent?.name : null; } q.inHand = held; g.opEnd(e); }
      if (K) { const rp = g.repairPts.find(r => r.sys) || g.repairPts[0]; K.hand = -1; G.carry = null; const t0 = rp ? g.repairTime(rp) : 0; if (!K.equip('tricorder_eng')) { K.add(HHm.newInstance('tricorder_eng', 5)); } const t1 = rp ? g.repairTime(rp) : 0; q.repair = { t0: +t0.toFixed(2), t1: +t1.toFixed(2), faster: t1 < t0 * 0.8 }; const r = K.useJob(); q.repair.scan = !!r?.ok;
        const v = g.ents.find(x => x.simmed && hum(x) && !x.cower && x !== e); if (v) { if (v.op) g.opEnd(v); v.walk = null; K.add(HHm.newInstance('tricorder_sci', 9)); const inst = K.inst, W = g.world; { const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => { const [tx, ty] = W.tile(v.x + a, v.z + b); return !W.solid(tx, ty) && !W.isTube(tx, ty) && W.los(v.x + a, v.z + b, v.x, v.z); }), [a, b] = sides[0] || [1, 0]; P.x = v.x + a; P.z = v.z + b; P.yaw = Math.atan2(a, b); }   /* 1 m off an open side of the victim, facing them (a wall at +x left the swings hitting nothing) */ let hits = 0; const stuns = [];
          while (!HHm.isBroken(inst) && hits < 12) { K.cd = 0; K.attack(); hits++; stuns.push(v.stunT || 0); tick(1); } q.weapon = { hits, stunned: stuns.some(s => s > 0), cower: !!v.cower, broken: HHm.isBroken(inst), jobAfter: !!K.useJob()?.ok, last: K.last?.target || null };
          for (let i = 0; i < 30 * 25; i++) tick(1); q.weapon.recovered = !v.cower; } K.hand = -1; }
      out.hh = q; G.simT = 0; if (g.sim && simTick1) g.sim.tick = simTick1;
    }
    { // sliding doors, clutter pick-up, terminal and talk menus
      const w = g.world, dr = w.doors?.[0]; out.doors2 = { n: w.doors?.length || 0 };
      if (dr) { w.setDoorLock(false);   // the phases ticked above can black the deck out (a power fault seals the doors, js/main.js step): start from powered doors, the seal is tested below
        w.slideDoors(0.5, dr.f.x, dr.f.z); w.slideDoors(0.5, dr.f.x, dr.f.z); out.doors2.open = dr.open > 0.5; w.slideDoors(0.5, dr.f.x + 40, dr.f.z); w.slideDoors(0.5, dr.f.x + 40, dr.f.z); w.slideDoors(0.5, dr.f.x + 40, dr.f.z); out.doors2.shut = dr.open < 0.2;  w.setDoorLock(true); for (let i = 0; i < 6; i++) w.slideDoors(0.5, dr.f.x, dr.f.z); out.doors2.sealed = dr.open < 0.2; const q = { x: dr.f.x + (dr.f.ax ? 0.3 : 0), z: dr.f.z + (dr.f.ax ? 0 : 0.3), y: 0 }; w.resolve(q, 0.3); out.doors2.blocked = dr.f.ax ? q.x > dr.f.x + 0.3 : q.z > dr.f.z + 0.3; let pr = 0; for (let i = 0; i < 14; i++) pr = Math.max(pr, w.pryDoor(dr.f.x, dr.f.z, 0.25)); for (let i = 0; i < 6; i++) w.slideDoors(0.5, dr.f.x, dr.f.z); out.doors2.pried = pr >= 1 && dr.open > 0.5; w.setDoorLock(false);
        { // red-alert lockdown ('alert'): seals like a blackout, a walker keys through in ~1 s (no 10 s forced-open window), it reseals behind them, the player pries it; sounds by material
          dr.pried = 0; for (let i = 0; i < 6; i++) w.slideDoors(0.5, dr.f.x, dr.f.z); const heard = []; const cb = (dd, o, k) => { if (o === dr) heard.push(k); };
          w.setDoorLock('alert'); for (let i = 0; i < 6; i++) w.slideDoors(0.5, dr.f.x + 8, dr.f.z, [], cb); const sealed = dr.open < 0.2, seal = heard.includes('seal');
          const crew = [{ x: dr.f.x + (dr.f.ax ? 1.2 : 0), z: dr.f.z + (dr.f.ax ? 0 : 1.2), w: true }]; let tk = 0; for (; tk < 40 && dr.open < 0.5; tk++) w.slideDoors(0.1, dr.f.x + 8, dr.f.z, crew, cb);
          const keyedOpen = dr.open > 0.5, keySecs = +(tk * 0.1).toFixed(1); for (let i = 0; i < 40; i++) w.slideDoors(0.1, dr.f.x + 8, dr.f.z, [], cb); const resealed = dr.open < 0.2 && !(dr.pried > 0);
          let pr2 = 0; for (let i = 0; i < 14; i++) pr2 = Math.max(pr2, w.pryDoor(dr.f.x, dr.f.z, 0.25)); for (let i = 0; i < 6; i++) w.slideDoors(0.5, dr.f.x, dr.f.z);
          out.doors2.lockdown = { sealed, seal, keyedOpen, keySecs, resealed, key: heard.includes('key'), pried: pr2 >= 1 && dr.open > 0.5, mat: dr.mat, mats: [...new Set(w.doors.map(o => o.mat))] }; w.setDoorLock(false); } }
      { // emergency lamps light the room in a blackout through the pooled panel lights (light count unchanged: no material recompiles)
        const nL = () => { let k = 0; g.scene.traverse(o => { if (o.isLight) k++; }); return k; }, em = w.emerg?.[0], pa0 = w.powerAmt, pt0 = w.powerTarget, x0 = P.x, z0 = P.z;
        if (em) { const n0 = nL(); P.x = em.x; P.z = em.z; w.powerAmt = 1; g.updatePanelLights(1);
          w.powerAmt = 0; g.updatePanelLights(1); const dark = g.panelLights.map(l => ({ i: l.intensity, r: l.color.r, g: l.color.g, d: Math.hypot(l.position.x - em.x, l.position.z - em.z) }));
          out.emergLight = { n0, n1: nL(), red: dark.filter(l => l.i > 1 && l.r > 0.9 && l.g < 0.3).length, near: dark.some(l => l.i > 1 && l.d < 0.5) }; }
        w.powerAmt = pa0; w.powerTarget = pt0; P.x = x0; P.z = z0; g.updatePanelLights(1); }
      const c = w.clutter[0], n0 = w.clutter.length; out.clutter = { took: c ? w.takeClutter(c) : null, left: w.clutter.length === n0 - 1 };
      G.phase = 'play'; g.shipState.repair('computer'); g.terminalMenu(); out.term = { open: document.getElementById('bd-menu').classList.contains('show'), rows: document.querySelectorAll('#bd-menu .o').length }; g.hud2.closeMenu();
      const ppl = g.sim.onDeck(G.shipDeck + 1)[0]; if (ppl) { g.talkMenu({ person: ppl.person }); out.talk = { open: document.getElementById('bd-menu').classList.contains('show'), rows: document.querySelectorAll('#bd-menu .o').length }; g.hud2.closeMenu(); }
    }
    g.shipState.repair('lifts'); ph.enabled = false;
  }
  out.tabs = { gun: G.phase };
  return out;
});
console.log('nominal:', JSON.stringify(nom));
{ const n = nom, D = n.start.D, checks = [
    ["n.start.mode === 'nominal'", () => n.start.mode === 'nominal'],
    ["n.start.deck === 1", () => n.start.deck === 1],
    ["n.start.shipDeck === 0", () => n.start.shipDeck === 0],
    ["n.start.inCar", () => n.start.inCar],
    ["n.start.decks === D", () => n.start.decks === D],
    ["n.start.auto === false", () => n.start.auto === false],
    ["!n.simBad", () => !n.simBad],
    ["n.billet.isPlayer", () => n.billet.isPlayer],
    ["n.billet.loops > 0", () => n.billet.loops > 0],
    ["n.billet.hud", () => n.billet.hud],
    ["n.duty.ok", () => n.duty.ok],
    ["n.duty.quick.after === 'doing'", () => n.duty.quick.after === 'doing'],
    ["n.duty.quick.game (E at a station opens its job mini-game)", () => n.duty.quick.game],
    ["n.phases.index >= 3", () => n.phases.index >= 3],
    ["n.phases.mode", () => n.phases.mode],
    ["n.dead.shown", () => n.dead.shown],
    ["n.dead.btns >= 2", () => n.dead.btns >= 2],
    ["n.cont.phase === 'play'", () => n.cont.phase === 'play'],
    ["n.cont.changed", () => n.cont.changed],
    ["n.cont.newIsPlayer", () => n.cont.newIsPlayer],
    ["n.cont.oldDead === 'dead'", () => n.cont.oldDead === 'dead'],
    ["n.cont.hp > 0", () => n.cont.hp > 0],
    ["n.cont.same", () => n.cont.same],
    ["(!n.walk.far || (n.walk.add && n.walk.closer && n.walk.insid", () => (!n.walk.far || (n.walk.add && n.walk.closer && n.walk.inside && n.walk.arrived))],
    ["n.move2.have > 1", () => n.move2.have > 1],
    ["(n.move2.tubes > 0 && n.move2.tube && (n.move2.tube.done && ", () => (n.move2.tubes > 0 && n.move2.tube && (n.move2.tube.done && n.move2.tube.clips.includes('crouch_fwd')))],
    ["n.move2.dodge.started", () => n.move2.dodge.started],
    ["n.move2.walkNoScatter !== false", () => n.move2.walkNoScatter !== false],
    ["n.move2.dodge.run", () => n.move2.dodge.run],
    ["n.move2.dodge.moved > 0.6", () => n.move2.dodge.moved > 0.6],
    ["n.move2.dodge.back < 1.3", () => n.move2.dodge.back < 1.3],
    ["n.move2.evac > 3", () => n.move2.evac > 3],
    ["n.doors2.n > 0", () => n.doors2.n > 0],
    ["n.doors2.open", () => n.doors2.open],
    ["n.doors2.shut", () => n.doors2.shut],
    ["n.doors2.sealed", () => n.doors2.sealed],
    ["n.doors2.blocked", () => n.doors2.blocked],
    ["n.doors2.pried", () => n.doors2.pried],
    ["n.emergLight (blackout: pooled lights turn red at the nearest emergency lamps, light count unchanged)", () => { const E = n.emergLight; return !!E && E.n0 === E.n1 && E.red >= 1 && E.near; }],
    ["n.doors2.lockdown (red alert: seals, crew key through in ~1 s and it reseals, player pries)", () => { const L = n.doors2.lockdown; return !!L && L.sealed && L.keyedOpen && L.keySecs <= 1.6 && L.resealed && L.key && L.pried && ['std', 'heavy', 'light'].includes(L.mat); }],
    ["n.clutter.took", () => n.clutter.took],
    ["n.clutter.left", () => n.clutter.left],
    ["n.term.open", () => n.term.open],
    ["n.term.rows >= 4", () => n.term.rows >= 4],
    ["(!n.talk || (n.talk.open && n.talk.rows >= 4))", () => (!n.talk || (n.talk.open && n.talk.rows >= 4))],
    ["n.calm.faults === 0", () => n.calm.faults === 0],
    ["n.doors.nearOpen", () => n.doors.nearOpen],
    ["n.doors.farShut", () => n.doors.farShut],
    ["n.walkIn.phase === 'select'", () => n.walkIn.phase === 'select'],
    ["n.walkIn.rows.length === D", () => n.walkIn.rows.length === D],
    ["/^1Deck 1: Command Bridge/.test(n.walkIn.rows[0])", () => /^1Deck 1: Command Bridge/.test(n.walkIn.rows[0])],
    ["n.cancel === 'play'", () => n.cancel === 'play'],
    ["n.down.to === D - 1", () => n.down.to === D - 1],
    ["n.down.secs >= 7.5", () => n.down.secs >= 7.5],
    ["n.down.secs <= 9", () => n.down.secs <= 9],
    ["n.down.inCar", () => n.down.inCar],
    ["n.down.indicator >= D - 1", () => n.down.indicator >= D - 1],
    ["n.down.shaken", () => n.down.shaken],
    ["n.up.to === 0", () => n.up.to === 0],
    ["n.up.secs >= 7.5", () => n.up.secs >= 7.5],
    ["n.up.inCar", () => n.up.inCar],
    ["n.persist !== false", () => n.persist !== false],
    ["n.hop.to === 1", () => n.hop.to === 1],
    ["n.hop.secs >= 2.8", () => n.hop.secs >= 2.8],
    ["n.hop.secs <= 4", () => n.hop.secs <= 4],
    ["n.locked.fx", () => n.locked.fx],
    ["n.locked.panel === 'play'", () => n.locked.panel === 'play'],
    ["n.unlocked === 'select'", () => n.unlocked === 'select']];
  const bad = checks.filter(([, f]) => { try { return !f(); } catch { return true; } }).map(([k]) => k);   // name the failing conditions
  if (bad.length) fail('nominal ship / turbolift: ' + bad.join(' | ')); }
{ const q = nom.equip || {}; console.log('equipment:', JSON.stringify(q));   // equipment motions / carts / carry (js/haul.js)
  if (!q.haul || !q.op || q.op.steps < 3 || q.op.gest < 1 || !q.op.faced || !q.op.still || !q.held || !q.held.id || q.held.bone !== 'hand_r' || !(q.held.dist < 0.3) || !q.held.follows || !q.held.dropped) fail('equipment operator / held item ' + JSON.stringify(q.op) + JSON.stringify(q.held));
  if (q.cart && !(q.cart.phases.includes('push') && q.cart.moved > 2 && q.cart.gap < 2.2 && q.cart.wheels > 3 && q.cart.released)) fail('equipment: NPC cart haul ' + JSON.stringify(q.cart));
  if (!q.cart) fail('equipment: no NPC cart haul could start');
  if (!q.push || !(q.push.prompt && q.push.grab && q.push.pushing && q.push.moved > 0.5 && q.push.ahead > 0.6 && q.push.vmax < 2.4 && q.push.mul === 0.6 && q.push.released && q.push.mulAfter > 0.9)) fail('equipment: player cart ' + JSON.stringify(q.push));
  if (!q.carry || !(q.carry.vm && q.carry.loaded && q.carry.unloaded && q.carry.plain && q.carry.slow < 0.9 && q.carry.dropped && q.carry.picked && q.carry.atWall && q.carry.kept)) fail('equipment: player carry ' + JSON.stringify(q.carry)); }
{ const q = nom.hh || {}; console.log('handhelds:', JSON.stringify(q));   // handheld job equipment / improvised weapons (js/kit.js)
  if (!q.kit || !q.worn || q.worn.bone !== 'pelvis' || q.inHand !== 'hand_r') fail('handhelds: NPC kit on the body / in hand ' + JSON.stringify(q.worn) + q.inHand);
  if (!q.repair || !q.repair.faster || !q.repair.scan) fail('handhelds: tricorder repair ' + JSON.stringify(q.repair));
  if (!q.weapon || !(q.weapon.stunned && q.weapon.cower && q.weapon.broken && !q.weapon.jobAfter && q.weapon.hits <= 6 && q.weapon.recovered)) fail('handhelds: improvised weapon ' + JSON.stringify(q.weapon)); }
});
S('room-cull', 'nominal', async (page) => {   // js/roomcull.js: what the walls hide is not drawn, and the picture stays the same
  const r = await page.evaluate(async () => {
    const { seenTiles } = await import('./js/roomcull.js'), g = __game, { G, P } = g, out = { bad: [], hidden: 0, tiles: 0, missed: 0, views: 0 };
    G.forceSeed = 11; G.forceShip = 0; g.newRun(); g.loadDeck(3); g.setQuality('low'); g.deckPrograms(); const w = g.world, fl = []; for (let y = 0; y < w.H; y++) for (let x = 0; x < w.W; x++) if (w.grid[y][x] === 0 && !w.isTube(x, y)) fl.push([x, y]);
    // no tile with a clear sight line to it may be missed
    for (let i = 0; i < 60; i++) { const [tx, ty] = fl[(i * 7919) % fl.length], x = tx + 0.1 + (i * 0.37) % 0.8, z = ty + 0.1 + (i * 0.61) % 0.8, T = seenTiles(w.W, w.H, x, z, (a, b) => w.grid[b][a] !== 1);
      for (let k = 0; k < 360; k++) { const a = k * Math.PI / 180; let lx = tx, ly = ty; for (let d = 0; d < 40; d += 0.05) { const X = Math.floor(x + Math.cos(a) * d), Y = Math.floor(z + Math.sin(a) * d); if (X < 0 || Y < 0 || X >= w.W || Y >= w.H || (X !== lx && Y !== ly)) break;   /* a step across a corner may have skipped a wall */ lx = X; ly = Y; out.tiles++; if (T[X + Y * w.W] !== 0) out.missed++; if (w.grid[Y][X] === 1) break; } } }
    // over a shut door only what is high enough: a 5-tile corridor with a door on the edge x = 2
    const D = seenTiles(5, 1, 0.5, 0.5, () => true, (x, y, v) => v && x === 2); out.door = [D[1], D[2] > 2.3 && D[2] < 2.4, D[4] > D[3] && D[3] > D[2]]; out.wall = seenTiles(5, 1, 0.5, 0.5, (x) => x !== 2)[3];
    // the same view drawn with and without
    const cv = document.createElement('canvas'), W = cv.width = 256, H = cv.height = 144, c = cv.getContext('2d', { willReadFrequently: true }), shot = (on, doors) => { g.roomCull.on = on; g.roomCull.doors = doors; g.renderOnce(); if (on) out.hidden += g.roomCull.hidden; c.drawImage(g.renderer.domElement, 0, 0, W, H); return c.getImageData(0, 0, W, H).data; };
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 3) n++; return n; };
    for (let i = 0; i < 8; i++) { const [tx, ty] = fl[(i * 7919 + 40) % fl.length]; P.x = (tx + 0.5) * 2.5; P.z = (ty + 0.5) * 2.5; P.yaw = i * 2.4; G.phase = 'play'; for (let k = 0; k < 3; k++) g.advance(1 / 60);
      shot(false, false); const a = shot(false, false), b = shot(true, false), d = shot(true, true), a2 = shot(false, false), noise = diff(a, a2); out.views++; if (diff(a, b) > noise || diff(a, d) > noise + 60) { out.bad.push([i, diff(a, b), diff(a, d), noise]);
        // name what went missing: hide each thing in turn and see whose absence changes the same pixels
        const px = []; for (let q = 0; q < a.length; q += 4) if (Math.max(Math.abs(a[q] - b[q]), Math.abs(a[q + 1] - b[q + 1]), Math.abs(a[q + 2] - b[q + 2])) > 3) px.push(q);
        let set = [...w.group.children, ...g.scene.children].filter(o => o.visible && o !== w.group && !o.isLight && !o.isCamera), hit = true;
        while (set.length > 1 && hit) { const half = set.slice(0, set.length >> 1), rest = set.slice(half.length); hit = false; for (const s of [half, rest]) { for (const o of s) o.visible = false; const h = shot(false, false); for (const o of s) o.visible = true; if (px.some(q => Math.abs(h[q] - a[q]) + Math.abs(h[q + 1] - a[q + 1]) + Math.abs(h[q + 2] - a[q + 2]) > 3)) { set = s; hit = true; break; } } }
        const o = set[0], names = []; o.traverse(c => { if (c.name) names.push(c.name); }); (out.lost ||= []).push([i, o.type, names.slice(0, 4).join('/'), o.position.toArray().map(v => +v.toFixed(2)), Object.keys(o.userData).slice(0, 6).join('/')]); } }
    // a door measured shut must still cover its leaves when somebody walks through (once hidden for up to 90 frames: an open leaf vanished)
    { const { measure, MARGIN } = await import('./js/roomcull.js'), { Box3 } = await import('three'); out.doorGrow = 0; for (const d of w.doors.slice(0, 12)) { const z = [d.L.position.z, d.R.position.z]; d.L.position.z = -d.hw / 2; d.R.position.z = d.hw / 2; const f = measure(d.L.parent), o = d.hw - 0.04; d.L.position.z -= o; d.R.position.z += o; const p = d.L.parent; p.updateWorldMatrix(true, true); const b = new Box3().setFromObject(p), m = p.matrixWorld.elements;
      out.doorGrow = Math.max(out.doorGrow, m[12] + f.x0 - b.min.x, b.max.x - m[12] - f.x1, m[14] + f.z0 - b.min.z, b.max.z - m[14] - f.z1); [d.L.position.z, d.R.position.z] = z; p.updateWorldMatrix(true, true); } out.doorOk = w.doors.length > 0 && out.doorGrow < MARGIN; }
    out.left = w.group.children.filter(o => Object.hasOwn(o, 'updateMatrixWorld')).length; g.roomCull.on = g.roomCull.doors = true; return out; });
  console.log('room cull:', JSON.stringify(r)); if (r.bad.length || !r.doorOk || r.missed || !(r.hidden > 200) || r.left || r.door.join() !== '0,true,true' || r.wall !== null && r.wall !== Infinity) fail('room-cull ' + JSON.stringify(r));
});
S('shared-materials', 'nominal', async (page) => {   // drawing a crew portrait must not dispose a material the people on the deck use: it deletes their shader programs, and each portrait drawn in play then cost a recompile
  const r = await page.evaluate(() => {
    const g = __game, G = g.G, used = new Set(), hit = {}; if (!G.roster) { g.newRun(); G.phase = 'play'; } for (const e of g.ents) e.mesh?.traverse?.(o => { if (o.isMesh) for (const m of [].concat(o.material)) used.add(m); });
    const off = [...used].map(m => { const f = () => { hit[m.name || m.type] = (hit[m.name || m.type] || 0) + 1; }; m.addEventListener('dispose', f); return () => m.removeEventListener('dispose', f); });
    const people = G.roster.people.slice(0, 12); for (const p of people) G.portraits.cache.delete(G.portraits.key(p)); const n = G.portraits.renderMany(people).filter(x => x.url).length; off.forEach(f => f()); return { used: used.size, drawn: n, hit };
  });
  console.log('shared materials:', JSON.stringify(r)); if (!(r.used > 10 && r.drawn === 12) || Object.keys(r.hit).length) fail('shared-materials: a portrait disposed the deck crew\'s materials ' + JSON.stringify(r));
});

S('deck-memory', 'nominal', async (page) => {   // clearing a deck frees what was built for it alone: junction cabinets, their label pictures and tribbles used to stay in graphics memory for good
  const r = await page.evaluate(() => {
    const g = __game, G = g.G; if (!G.ship) { g.newRun(); G.phase = 'play'; } const left = new Set(); let geos = 0, labels = 0;
    const watch = (o, kind) => { const n = `${kind} ${left.size}`; left.add(n); const f = () => { left.delete(n); o.removeEventListener('dispose', f); }; o.addEventListener('dispose', f); };
    for (let d = 1; d <= Math.min(3, G.ship.decks); d++) {
      g.loadDeck(d); const roots = g.ents.filter(e => e.kind === 'tribble').map(e => e.mesh); g.world.group.parent.traverse(o => { if (o.userData.junction) roots.push(o); });
      for (const root of roots) root.traverse(o => { if (o.geometry) { geos++; watch(o.geometry, 'geometry'); } if (root.userData.junction && o.material?.map?.isCanvasTexture) { labels++; watch(o.material.map, 'label'); } });
    }
    g.loadDeck(1); return { geos, labels, left: [...left].slice(0, 5), n: left.size };
  });
  console.log('deck memory:', JSON.stringify(r)); if (!(r.geos > 20 && r.labels > 2) || r.n) fail('deck-memory: graphics memory kept after a deck was cleared ' + JSON.stringify(r));
});

S('voices-speech', 'nominal', async (page2) => {   // speaking in headless: every mode works without throwing and leaves a subtitle (the voice / tag checks are the node section voices)
const o = await page2.evaluate(async () => {
  const V = await import('./js/voice.js'), SP = await import('./js/speech.js'), { SHIPS } = await import('./js/ships.js'), { makeComplement } = await import('./js/crew.js');
  const R = makeComplement(SHIPS[2], 3), sp = [], p0 = R.people[0]; for (const m of ['babble', 'synth', 'subs']) { SP.setMode(m); try { const r = SP.speak(p0, V.liftLine(p0, { deckNo: 4, zone: 'Habitat', rooms: ['Sickbay'] })); sp.push([m, r.mode, r.dur > 0]); SP.cue(p0, 'hum'); } catch (e) { sp.push([m, 'THREW ' + e.message]); } }
  try { SP.speak(null, 'Neutral voice test.'); SP.speak(p0, ''); } catch (e) { sp.push(['null', 'THREW']); } SP.setMode('babble');
  const subs = document.getElementById('subs')?.children.length || 0, desc = V.describeVoice(p0);
  return { sp, subs, desc };
});
console.log('voices speech:', JSON.stringify(o)); if (!(o.sp.every(x => x[1] !== undefined && !/THREW/.test(x[1])) && o.sp.length === 3 && o.subs > 0 && o.desc.length > 10)) fail('crew voices: ' + JSON.stringify({ sp: o.sp, subs: o.subs }));
});
S('lift-riders', 'nominal', async (page2) => {   // NPC riders: chance, board, speak, leave at their stop
const rid = await page2.evaluate(async () => {
  const g = __game, G = g.G, out = { rides: [] }; G.forceShip = 1; g.newRun(); g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); G.hp = G.maxHp = 1e6;
  let t = 0; const tick = (n) => { for (let i = 0; i < n; i++) { t += 1 / 30; g.step(1 / 30, t); } }; const D = G.ship.decks; tick(10);
  out.player = G.player && G.player.voice ? G.player.short : null;
  // chance: ~35% of the times someone walks up to the car
  let hits = 0, N = 120; G.riderChance = 0.35; for (let i = 0; i < N; i++) { if (g.rollRider()) { hits++; g.leaveRider(); } G.lift.rider = null; } out.rate = +(hits / N).toFixed(2);
  // the next deck is built during the ride, a stage per frame (js/main.js preDeckStep): it must be the same world as one built in one go at arrival. World
  // builds also draw on Math.random (prop sizes, canvas noise, lazily made shared caches), so for this check each World gets its own seeded Math.random while
  // it builds, and a throwaway build of the destination first fills the caches; then structure, placement and lights are compared.
  const W = g.world.constructor, bs = W.prototype.buildStep, geos = (w) => { const s = new Set(); w.group.traverse(o => { if (o.geometry) s.add(o.geometry); }); return s; };
  W.prototype.buildStep = function () { let a = this._rs ?? (this._rs = 12345); const r = Math.random; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; this._rs = a; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return bs.call(this); } finally { Math.random = r; } };
  const fp = (w) => { w.group.updateMatrixWorld(true); const c = {}; let n = 0, px = 0; w.group.traverse(o => { n++; const k = o.type + ':' + (o.isInstancedMesh ? o.count : '') + ':' + (o.geometry?.attributes.position?.count ?? '') + ':' + (o.material?.type || '') + ':' + (o.isLight ? o.color.getHexString() + o.intensity : ''); c[k] = (c[k] || 0) + 1; const e = o.matrixWorld.elements; px += Math.round(e[12] * 100) + Math.round(e[13] * 100) * 7 + Math.round(e[14] * 100) * 3; }); return n + '/' + px + '/' + Object.entries(c).sort().map(x => x.join('=')).join('|'); };
  out.pre = []; G.onPreDeck = (w, d) => { const f = new W(d, G.ship), a = fp(w), b = fp(f); f.dispose(geos(w)); const diff = (x, y) => { const X = new Set(x.split('|')), Y = new Set(y.split('|')); return [[...X].filter(k => !Y.has(k)).slice(0, 8), [...Y].filter(k => !X.has(k)).slice(0, 8)]; }; out.pre.push({ same: a === b, n: +a.split('/')[0], sig: a === b ? null : diff(a, b) }); };
  const warmCaches = (to) => { const f = new W(G.shipDecks[to].data, G.ship), x = fp(f); f.dispose(geos(g.world)); return x; };
  for (let i = 0; i < 60 && warmCaches(D - 1) !== warmCaches(D - 1); i++) await new Promise(r => setTimeout(r, 250));   // test pages start before every model has loaded: a build then changes as they arrive
  const ride = (to, midDest) => {
    G.riderChance = 1; G.lift.rider = null; const r = g.rollRider(true); if (!r) return { err: 'no rider' }; const inScene = !!r.mesh && g.scene.children.includes(r.mesh), who = r.person;
    warmCaches(to); g.openLiftPanel(); if (G.phase !== 'select') return { err: 'panel', phase: G.phase }; const from = G.shipDeck, logN = G.liftLog.length; g.liftTo(to); if (G.phase !== 'ride') return { err: 'no ride' };
    if (midDest !== undefined) g.boardLift(who, g.destOf(midDest));
    const spoke = G.lift.said, rd = g.rider.dest, rsaid = g.rider.said; let n = 0, leftAt = null, leftRiding = false, meshGone = false; const subsBefore = document.getElementById('subs')?.children.length || 0;
    while (G.phase === 'ride' && n < 30 * 14) { tick(1); n++; if (leftAt === null && g.rider?.left) { leftAt = G.lift.disp; leftRiding = G.phase === 'ride'; meshGone = !g.rider.mesh; } }
    const log = G.liftLog.slice(logN);
    return { from, to, phase: G.phase, deck: G.shipDeck, inScene, playerSaid: !!spoke && spoke.length > 0, riderSaid: !!rsaid && rsaid.length > 0, riderDest: rd.deckNo - 1, board: log.some(l => l.startsWith('board:' + who.id + ':' + rd.deckNo)), left: log.some(l => l.startsWith('leave:' + who.id)), leftAt, leftRiding, meshGone, cleared: !g.rider, };
  };
  out.rides.push(ride(D - 1));          // rider picks their own stop (on the way or the same deck)
  out.rides.push(ride(0, D - 3));       // the way back up: rider's stop is mid-ride; they get out there, the player rides on
  out.rides.push(ride(D - 1, 3));
  G.riderChance = 0; G.lift.rider = null; out.none = !g.rollRider(); G.onPreDeck = null; W.prototype.buildStep = bs; out.preDecks = G.preDecks || 0; return out;
});
console.log('lift riders:', JSON.stringify(rid));
{ const o = rid, ok = o.player && o.rate > 0.2 && o.rate < 0.5 && o.rides.length === 3 && o.rides.every(r => !r.err && r.inScene && r.playerSaid && r.riderSaid && r.board && r.left && r.cleared && r.phase === 'play') && o.rides[1].leftRiding && o.rides[1].leftAt === o.rides[1].riderDest && o.rides[1].deck === 0 && o.rides[2].leftRiding && o.rides[2].deck === o.rides[2].to && o.none;
  if (!ok) fail('NPC lift riders');
  if (!(o.pre.length === 3 && o.pre.every(x => x.same && x.n > 100))) fail('lift: the deck built during the ride differs from one built at arrival ' + JSON.stringify(o.pre)); }
});
S('voices-html', 'voices', async (vpage) => {   // voices.html: the roster table, chips, say, department filter
const vp = await vpage.evaluate(async () => { const rows = document.querySelectorAll('#rows tr').length, chips = document.querySelectorAll('.chip').length; document.querySelector('[data-say]').click(); await new Promise(r => setTimeout(r, 200)); const said = document.querySelector('.said').textContent; document.querySelector('#dept').value = 'engineering'; document.querySelector('#dept').dispatchEvent(new Event('input')); const eng = document.querySelectorAll('#rows tr').length; return { rows, chips, said, eng, total: window.__voices.roster.people.length }; });
console.log('voices.html:', JSON.stringify(vp)); if (!(vp.rows === vp.total && vp.chips > vp.rows * 8 && /\[/.test(vp.said) && vp.eng > 0 && vp.eng < vp.total)) fail('voices.html');
});
S('soundboard', 'soundboard', async (bp) => {   // soundboard.html: every button plays without a page error, beds and music switch
const o = await bp.evaluate(async () => { const bs = [...document.querySelectorAll('button')]; for (const b of bs) b.click(); document.querySelector('[data-group="bed"]:nth-child(5)')?.click(); for (const id of ['imp', 'wrp', 'mxsfx']) { const r = document.getElementById(id); r.value = '0.5'; r.dispatchEvent(new Event('input')); } await new Promise(r => setTimeout(r, 400)); const s = __board.sound; return { n: bs.length, ctx: !!s.ctx, room: typeof s.roomKey === 'string' ? s.roomKey : String(s.roomKey), mood: __board.music.want }; });
console.log('soundboard:', JSON.stringify(o)); if (!(o.n > 120 && o.ctx)) fail('soundboard: ' + JSON.stringify(o));
});
// ---- the browser sub-suites on a fresh nominal page ----
S('nav', 'nominal3', (p) => navBrowser(p, fail));
S('walk', 'nominal3', (p) => walkBrowser(p, fail));
S('comms-hud', 'nominal3', (p) => commsHud(p, fail));
S('gamepad', 'nominal3', (p) => padBrowser(p, fail));   // gamepad on a mocked navigator.getGamepads (tools/test-gamepad.mjs)
S('ui', 'nominal3', (p) => uiBrowser(p, fail));   // Esc closes a layer without pausing, wheel select, portraits, belt digits (tools/test-ui.mjs)
S('second-watch', 'nominal3', async (page) => {   // the clock starts again at 0: nothing may remember a time from the last watch, or its warning stays silent, and the log starts empty
  const o = await page.evaluate(() => { const g = __game, G = g.G; G.time = 1000; G.hazT = G.co2Said = G.lurchSaid = 1000; (G.smoke ||= { srcs: [], here: 0, fx: null, fog: 1, coughT: 0 }).sayT = 1000; G.say('Said in the first watch.');
    g.newRun(); return { time: G.time, late: [G.hazT, G.co2Said, G.lurchSaid, G.smoke.sayT].filter(x => x > G.time), old: G.sayLog.filter(x => /first watch/.test(x.msg)).length }; });
  console.log('second watch:', JSON.stringify(o)); if (o.time > 1 || o.late.length || o.old) fail(`second-watch: ${JSON.stringify(o)}`);
});
S('extinguisher', 'nominal3', async (page) => {   // a fire aboard: the extinguisher on the wall can be taken with E, and only then; the hint says where the nearest one is
  const o = await page.evaluate(async () => { const g = __game, G = g.G, P = g.P, w = () => g.world, wait = (ms) => new Promise(r => setTimeout(r, ms)); let t = 0; const run = (n) => { for (let i = 0; i < n; i++) { t += 0.05; g.step(0.05, t); } };
    g.newRun(); G.phase = 'play'; G.manual = true; await wait(300); run(5); const out = {};
    const E = w().extinguishers; out.n = E.length; if (!E.length) return out;
    const ask = () => { for (const e of E) { P.x = e.x + e.nx * 0.9; P.z = e.z + e.nz * 0.9; P.vx = P.vz = 0; P.yaw = Math.atan2(e.nx, e.nz); g.step(0.001, t); if (/Take the fire extinguisher/.test(document.getElementById('prompt').textContent)) return true; } return false; };
    const press = () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true })); };
    G.carry = null; out.before = ask(); G.comms.alerts.raise('fire', { source: 'test', deck: G.shipDeck }); run(3); out.burning = !!G.smoke.srcs.find(s => s.id === 'fire' && s.room);
    out.offered = ask(); G.carry = { name: 'Mug', real: 'mug', item: 'cup' }; press(); out.full = G.carry?.item; G.carry = null; press(); out.took = G.carry?.item; out.again = ask();
    G.carry = null; const f = G.smoke.srcs.find(s => s.room); P.x = f.cx; P.z = f.cz; const n0 = G.sayLog.length; G.dousing = null; G.hp = 100; run(2); out.hint = G.sayLog.slice(n0).map(x => x.msg).find(m => /Beat it out/.test(m)); G.comms.alerts.clear('fire'); G.carry = null; G.hp = 100; run(2); return out; });
  console.log('extinguisher:', JSON.stringify(o)); if (!(o.n > 1 && !o.before && o.burning && o.offered && o.full === 'cup' && o.took === 'extinguisher' && !o.again && /extinguisher .+, \d+ m away/.test(o.hint || ''))) fail(`extinguisher: ${JSON.stringify(o)}`);
});
S('early-enter', 'nominal3', async (page) => {   // Enter while Begin still says "Loading": nothing starts, and the title is still there to press when the files are in
  const p = await page.context().browser().newPage(), held = []; let hold = true;
  try {
    await p.route('**/assets/**', r => hold ? held.push(r) : r.continue()); await p.goto(new URL('index.html', page.url()).href, { waitUntil: 'commit' });
    await p.waitForFunction(() => window.__game && document.getElementById('title')?.classList.contains('show') && document.getElementById('begin').disabled, null, { timeout: 60000 });
    await p.keyboard.press('Enter'); await p.waitForTimeout(500); const early = await p.evaluate(() => __game.G.phase);
    hold = false; for (const r of held) r.continue(); await p.waitForFunction(() => !document.getElementById('begin').disabled, null, { timeout: 90000 });
    const after = await p.evaluate(() => ({ phase: __game.G.phase, title: document.getElementById('title').classList.contains('show') })); console.log('early Enter:', early, JSON.stringify(after));
    if (early !== 'title' || after.phase !== 'title' || !after.title) fail(`early-enter: ${early} ${JSON.stringify(after)}`);
  } finally { await p.close(); }
});
S('talk', 'nominal3', (p) => talkBrowser(p, fail));   // E -> close-up conversation, frozen world, trust, Esc restores (tools/test-talk.mjs)
S('combat', 'nominal3', (p) => combatBrowser(p, null, fail));   // strike / grab / drag / release, witnesses, security, player HP
S('wiring', 'nominal3', (p) => wiringBrowser(p, fail));
S('save', 'nominal3', (p) => saveBrowser(p, fail));
S('jobgames', 'nominal3', (p) => jobgameBrowser(p, fail));
S('jobsites', 'nominal3', (p) => jobsiteBrowser(p, fail));
S('hands', 'nominal3', (p) => handsBrowser(p, fail));   // the hands-on close-up in the real game: a desk job by finger, keys, Esc, mistakes (tools/test-hands.mjs)
S('coach', 'nominal3', (p) => coachBrowser(p, fail));   // the first-shift training can be finished on every kind of control (tools/test-coach.mjs)
S('jobmodules', 'nominal3', (p) => jobmoduleBrowser(p, fail));   // three jobs with their own mechanic module (js/jobs/) through startJob: two console overlays, one in-room (tools/test-jobgames.mjs)   // J board / J menu route to the job and start it on arrival; a work-site job end to end (tools/test-jobgames.mjs)   // job mini-games: instruction card once per tool (fb_cfg), win / fail -> quality + time, Esc cancels, no soft-lock (tools/test-jobgames.mjs)   // clothes cache, repair points, breathers, sleepers, pod / field / sight animation, stretcher bracket, art carts, handheld icons (tools/test-wiring.mjs)
S('pace-repair', 'nominal3', async (page3) => {   // pace wiring (title control, standard newRun), crew repair response, world pause, shift-end tasks (the preset maths is the node section pace-presets)
const rep = await page3.evaluate(async () => {
  const g = __game, G = g.G, out = {}, hide = () => document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
  const snap = () => ({ id: g.pace.id, T: g.clock.paceT, rate: +g.clock.rate.toFixed(5), firstDue: Math.round(Math.min(...g.duty.loops.map(l => l.next))), period0: g.duty.loops[0]?.period, run: g.phases.runLength, phaseAt: g.phases.phaseAt[4], firstTask: Math.round(Math.min(...g.duty.tasks.map(t => t.at_s), 1e9)), cascadeT: g.shipState.paceT });
  G.forceShip = 0; g.pace = 'standard'; g.newRun(); hide(); g.setQuality('low'); out.std = snap();
  out.title = { buttons: document.querySelectorAll('#pacesel [data-pace]').length, summary: document.getElementById('pacesum').textContent };
  G.hp = G.maxHp = 1e6; G.phase = 'play'; let t = 0; const tick = (n, dt = 0.1) => { for (let i = 0; i < n; i++) { t += dt; G.phase = 'play'; g.step(dt, t); } };
  // a system serviced on this deck breaks: a crew member is dispatched, walks to it (body), works (marker), patches it to ~0.85 and reports on the comm bus
  const here = G.shipDeck + 1, sys = ['helm', 'alert', 'lifts', 'computer', 'sensors'].find(s => g.repair.site(s)?.deckNo === here) || Object.keys(g.repair.sites).find(s => g.repair.sites[s].deckNo === here);
  const ev = []; let budget = 22, est = null; g.repair.on(e => { ev.push(e.type); if (e.type === 'assign' && est == null) { const j = g.repair.jobs.get(e.sys), p = g.roster.people.find(q => q.id === e.id); est = +(g.sim.estimate(p, j.site.room, j.site.tx != null ? j.site : null) || 0).toFixed(1);
    budget = t + est * 1.5 + 12 + (g.pace.setup?.[1] ?? 5) + e.need + 5; } });   // explicit budget once someone is sent: walk (+50 %, the body's pace) + up to 10 s of last metres off-screen + set-up + the work itself + 5 s
  const roll0 = g.repair.roll; g.repair.roll = () => 0;   // the patch holds the first time: failed patches / parts / escalation are the node tests (tools/test-repair.mjs); notice <= 22 s on every preset
  g.shipState.damage(sys, 0.5); let walked = false, posed = false, marker = false, lead = null, maxProg = 0, body = false;
  for (let i = 0; t < budget && !ev.includes('done'); i++) { tick(1); const j = [...g.repair.jobs.values()][0]; if (j?.lead) lead = j.lead.person; if (lead) { const e = g.ents.find(x => x.simmed && x.person === lead); if (e) body = true; if (e?.walk) walked = true; if (e?.repairing?.npc) posed = true; if (e?.repMark) marker = true; } if (j) maxProg = Math.max(maxProg, j.need ? j.progress / j.need : 0); }
  g.repair.roll = roll0; out.repair = { sys, budget: +budget.toFixed(0), est, events: [...new Set(ev)], lead: lead?.short || null, hp: +g.shipState.hp(sys).toFixed(2), walked, posed, marker, body, maxProg: +maxProg.toFixed(2), secs: +t.toFixed(0), report: g.comms.log.some(m => /patched/.test(m.text)), heading: g.comms.log.some(m => /heading to/.test(m.text)), released: lead ? !g.sim.overridden(lead) : null };
  // world pause: nothing ticks while a menu is open
  const st0 = g.sim.t, dt0 = g.duty.t; G.menuPause = true; tick(30); out.paused = g.sim.t === st0 && g.duty.t === dt0; G.menuPause = false;
  // tasks stay open to the end of the shift, then count
  const D = g.duty; for (let i = 0; i < 1300; i++) D.tick(1); out.tasks = { n: D.tasks.length, open: D.tasks.filter(x => x.state === 'active').length }; g.nomEnd(); out.tasks.after = D.tasks.filter(x => x.state === 'missed').length; out.tasks.chain = D.chain.some(c => /Unfinished at end of shift/.test(c)); out.tasks.end = /Mission tasks/.test(document.getElementById('bd-end')?.textContent || '');
  G.hud2?.hideEnd(); return out;
});
console.log('pace/repair:', JSON.stringify(rep));
{ const r = rep, R = r.repair; if (!(r.std.T === 1 && r.std.run === 1200 && r.title.buttons === 3 && /Standard/.test(r.title.summary))) fail('pace presets ' + JSON.stringify(r));
  // the lead can be dispatched from another deck (no body here, the job runs in the sim): the work marker is only required when their body was on this deck
  if (!(R.events.includes('assign') && R.events.includes('done') && Math.abs(R.hp - 0.85) < 0.01 && R.report && R.heading && (R.posed || !R.walked) && (R.marker || !R.body) && R.released && (R.walked || R.events.includes('arrive')))) fail('crew repair response ' + JSON.stringify(R));
  if (!r.paused) fail('world pause (G.menuPause)'); if (!(r.tasks.open === r.tasks.n && r.tasks.after === r.tasks.n && (r.tasks.n === 0 || (r.tasks.chain && r.tasks.end)))) fail('shift-end tasks ' + JSON.stringify(r.tasks)); }
});
// ---- browser smoke (the gate's one browser check; the full run repeats it on the seed set) ----
const smoke = (ship, seed) => async (page) => {
  const r = await page.evaluate(async ({ ship, seed }) => {
    const g = __game, G = g.G; if (ship != null) G.forceShip = ship; if (seed != null) G.forceSeed = seed; g.newRun(); g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); G.hp = G.maxHp = 1e6; G.phase = 'play';
    const out = { ship: G.ship.name, runSeed: G.runSeed, decks: G.ship.decks, open: g.world.d.openTiles.length }; { let n = 0; g.scene.traverse(o => { if (o.isLight) n++; }); out.lights0 = n; }
    let t = 0; for (let i = 0; i < 300; i++) { t += 1 / 30; G.phase = 'play'; g.advance(1 / 30, t); }
    out.bodies = g.ents.filter(e => e.simmed).length;
    const from = G.shipDeck; g.openLiftPanel(); out.panel = G.phase; if (G.phase === 'select') { g.liftTo(from + 1); let n = 0; for (; n < 30 * 12 && G.phase === 'ride'; n++) { t += 1 / 30; g.advance(1 / 30, t); } out.ride = { secs: +(n / 30).toFixed(1), to: G.shipDeck, phase: G.phase }; }
    await g.lodsSettled(); { const gs = []; g.ents.forEach(e => e.mesh?.userData.human && e.mesh.traverse(o => { if (o.isMesh) gs.push([o, o.geometry]); })); g.lodCfg.force = 2; g.renderOnce(); g.lodCfg.force = null;   // crowd LODs (js/meshlod.js): built in the worker, drawn, and the full meshes back after the draw
      out.lod = { done: g.lodStats.done, failed: g.lodStats.failed, drawn: g.cullStats.lod[2], restored: gs.every(([o, geo]) => o.geometry === geo && !geo.userData.lodOf), smaller: Object.values(g.lodStats.tris).every(t => t[2] < t[1] && t[1] <= t[0]) }; }
    g.setQuality('high'); g.renderOnce(); out.drawCalls = g.renderer.info.render.calls; out.cull = { ...g.cullStats }; out.humans = g.ents.filter(e => e.mesh?.userData.human).length; out.stuckHidden = g.ents.filter(e => e.mesh?.userData._culled).length; g.post.setScale(0.7); g.renderOnce(); out.scaled = g.post.scale; g.post.setScale(1);   // one high-quality frame through the post chain
    { let n = 0; g.scene.traverse(o => { if (o.isLight) n++; }); out.gi = { set: !!g.world.gi, off: g.GI?.u.giAmt.value.x, lights: n }; }   // baked deck GI (js/gi.js): built on loadDeck, on only inside the world scene's render
    { const lights = () => { let n = 0; g.scene.traverse(o => { if (o.isLight) n++; }); return n; }, gl = g.renderer.getContext(), cones = g.world.cones, l0 = lights(), dc0 = out.drawCalls;   // optional GTAO (js/fx.js): on, rung 0 only, no light added, glow kept out
      g.post.setAO(true); gl.getError(); g.renderOnce(); out.ao = { on: g.post.ao.enabled, err: gl.getError(), calls: g.renderer.info.render.calls, base: dc0, lights: lights() - l0, conesVis: cones ? cones.visible : null, noAO: !!cones?.userData.noAO || !cones, stuck: g.post.ao._visibilityCache.length };
      g.post.setScale(0.85); g.post.allowAO(false); out.ao.rung1 = g.post.ao.enabled; g.post.allowAO(true); g.post.setScale(1); g.post.setAO(false); out.ao.off = g.post.ao.enabled; }
    g.setQuality('low');
    delete G.forceSeed; return out;
  }, { ship, seed });
  console.log('smoke:', JSON.stringify(r));
  if (!(r.lod.done >= 10 && r.lod.failed === 0 && r.lod.restored && r.lod.smaller && (r.lod.drawn > 0 || r.cull.shown === 0) && r.panel === 'select' && r.ride && r.ride.to === 1 && r.ride.phase === 'play' && r.drawCalls > 0 && r.cull.hidden + r.cull.shown <= r.humans && r.stuckHidden === 0 && r.scaled === 0.7 && r.ao.on && r.ao.err === 0 && r.ao.lights === 0 && r.ao.noAO && r.ao.stuck === 0 && r.ao.conesVis !== false && !r.ao.rung1 && !r.ao.off && r.gi.set && r.gi.off === 0 && r.gi.lights === r.lights0)) fail('smoke: load / 300 frames / lift one deck down / render ' + JSON.stringify(r));
};
S('touch', 'touch', (p) => touchBrowser(p, fail));   // js/touch.js on a phone profile (tools/test-touch.mjs)
S('smoke', 'smoke', smoke(SHIP, null));
for (const [i, [ship, seed]] of SEED_SET.entries()) S('smoke-set' + i, 'smoke', smoke(ship, seed));

// ---- runner ----
if (argv.includes('--list')) { console.log(sections.map(s => `${s.name}${s.page ? ' [' + s.page + ']' : ' [node]'}`).join('\n')); process.exit(0); }
const pick = ONLY ? sections.filter(s => ONLY.includes(s.name)) : NODE ? sections.filter(s => !s.page) : GATE ? sections.filter(s => !s.page || s.name === 'smoke') : sections.filter(s => s.name !== 'smoke');
if (ONLY) for (const n of ONLY) if (!sections.some(s => s.name === n)) { console.log(`no section '${n}' (--list)`); process.exit(2); }
console.log(`test: ${ONLY ? 'only ' + ONLY.join(',') : NODE ? 'node' : GATE ? 'gate' : 'full'}, seed ${SEED}${SHIP != null ? ', ship ' + SHIP : ''}, ${pick.length} sections`);
const T0 = Date.now(), times = []; let page = null, pageKind = null;
const mb = (b) => (b / 1048576).toFixed(0);
const snap = (p) => p.evaluate(() => (window.gc?.(), { ship: __game.G.ship?.name, runSeed: __game.G.runSeed, deck: __game.G.shipDeck, heap: performance.memory?.usedJSHeapSize, gl: [__game.renderer.info.programs?.length, __game.renderer.info.memory.textures, __game.renderer.info.memory.geometries] }));
for (const sec of pick) {
  if (sec.page !== pageKind && sec.page) { if (page) await page.close().catch(() => { }); page = null; pageKind = sec.page; page = await PAGES[sec.page](); }
  cur = sec.name; curPage = sec.page; ctx = {}; secFails = 0; const t0 = Date.now(), e0 = errors.length; let threw = null;
  const game = page && sec.page !== 'voices' && sec.page !== 'soundboard';
  try { if (game) { const sd = strSeed(sec.name); await page.evaluate(([s, n, pinShip]) => { window.__seedRandom(s); const G = __game.G; G.forceSeed = s % 1000000; if (pinShip) G.forceShip = s % n; }, [sd, SHIPSM.SHIPS.length, SHIP == null && sec.page !== 'nominal3' && sec.page !== 'smoke']); ctx = await snap(page); } await sec.fn(page); } catch (e) { threw = e; }
  if (game) ctx = await snap(page).catch(() => ctx);
  if (threw) { fail(`${sec.name} threw: ${String(threw.message || threw).split('\n')[0]}`); if (page) await page.close().catch(() => { }); page = null; pageKind = null; }   // a crashed / wedged page: the next section opens a fresh one
  if (secFails && curPage) console.log(where());
  if (errors.length > e0) console.log(`  page errors in ${sec.name}: ${[...new Set(errors.slice(e0))].slice(0, 3).join(' | ').slice(0, 400)}`);
  const ms = Date.now() - t0; times.push([sec.name, ms]); const rss = sec.page ? await rssTick() : null;
  console.log(`  [${sec.name}] ${(ms / 1000).toFixed(1)} s, ${game ? `ship=${ctx.ship ?? '-'} seed=${ctx.runSeed ?? '-'} deck=${ctx.deck ?? '-'}, ` : ''}heap ${game && ctx.heap ? 'page ' + mb(ctx.heap) + ' MB (GL programs / textures / geometries ' + ctx.gl.join(' / ') + '), ' : ''}node ${mb(process.memoryUsage().heapUsed)} MB${rss != null ? `, chromium RSS ${rss.toFixed(0)} MB (section peak ${rssSecPeak.toFixed(0)})` : ''}`);
  rssSecPeak = 0;
}
if (page) await page.close().catch(() => { });
const tot = (Date.now() - T0) / 1000, slow = times.slice().sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, ms]) => `${n} ${(ms / 1000).toFixed(1)}`).join(', ');
console.log(`${rssPeak ? `chromium RSS peak ${rssPeak.toFixed(0)} MB; ` : ''}time: ${tot.toFixed(1)} s total (node ${(times.filter(([n]) => !sections.find(s => s.name === n).page).reduce((a, [, ms]) => a + ms, 0) / 1000).toFixed(1)} s); slowest: ${slow}`);
cur = 'page-errors'; curPage = null; ctx = {};
if (errors.length) fail('page errors:\n  ' + [...new Set(errors)].slice(0, 8).join('\n  '));
if (browser) await browser.close(); server.close();
console.log(failed ? 'FAILED' : 'OK'); process.exit(failed ? 1 : 0);
