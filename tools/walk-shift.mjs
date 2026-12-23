// Walks one whole watch on foot, the way a player does: held keys, a head that turns at a human speed, the lift panel, the floor chevrons and the guide.
// Nothing is teleported. It takes every duty that comes due "properly", walks the guide's route to it, works it, and goes on to the next.
//   node tools/walk-shift.mjs [--role counselor] [--mission survey] [--ship saint-john|fredericton] [--seed 1] [--pace standard] [--secs 1200] [--phone upright|sideways] [--coach] [--live] [--out dir] [--shots]
// --live: the ship's troubles, events and raiders run too, as they do for a player (they are off under automation).
// Prints one line per walk (metres on the floor against the route's own length, seconds, how often the guide changed its mind) and every place the walker
// got caught on something, stood without being told where to go, or was sent the wrong way. Not part of tools/test.mjs (about 5 minutes for a standard watch).
import { mkdirSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path'; import { createRequire } from 'node:module';
import { startServer } from './bot-lib.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, flag = (k) => argv.includes('--' + k);
const o = { role: arg('role', ''), mission: arg('mission', ''), ship: arg('ship', 'saint-john'), seed: +arg('seed', 1), pace: arg('pace', 'standard'), secs: +arg('secs', 1200), phone: arg('phone', ''), out: resolve(arg('out', '/tmp/walk-shift')) };
mkdirSync(o.out, { recursive: true });
const { server, port } = await startServer(0), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(flag('coach') ? ['--disable-blink-features=AutomationControlled'] : [])] });
const ctx = await browser.newContext(o.phone ? { ...devices[o.phone === 'sideways' ? 'iPhone 13 landscape' : 'iPhone 13'], defaultBrowserType: undefined } : { viewport: { width: 1280, height: 720 } }), page = await ctx.newPage(); page.setDefaultTimeout(300000);
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.addInitScript((s) => { let a = s >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, o.seed);
const q = new URLSearchParams({ test: 1, brief: 0, pace: o.pace, ...(o.role ? { role: o.role, billet: o.role } : {}), ...(o.mission ? { mission: o.mission } : {}), ...(flag('live') ? { phases: 1, events: 1, raids: 1 } : {}) });
await page.goto(`http://localhost:${port}/index.html?${q}`);
const head = await page.evaluate(async ({ ship, seed }) => {
  const g = __game, G = g.G; const SP = await import('/js/ships.js'); window.__ship = (n) => SP.NOMINAL_SHIPS.find((s) => s.name.toLowerCase().replace(/^usf /, '').replace(' ', '-') === n).hull; await g.ready; await g.warmed; G.manual = true; G.shipChoice = window.__ship(ship); G.forceSeed = seed; g.newRun(); g.setQuality('low'); document.querySelectorAll('.screen').forEach((s) => s.classList.remove('show')); G.phase = 'play';
  window.__auto = (await import('/js/hands/acts.js')).autoStep; const N = await import('/js/nav.js'), P = g.P, TS = 2.5;
  const key = (code, down) => { if (!!W.held[code] === down) return; W.held[code] = down; if (document.body.classList.contains('touch') && /^Key[WASD]$/.test(code)) { const H = W.held; G.touchMove = { x: (H.KeyD ? 1 : 0) - (H.KeyA ? 1 : 0), z: (H.KeyS ? 1 : 0) - (H.KeyW ? 1 : 0) }; return; }   // a phone walks with the stick
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace('Key', '').toLowerCase(), bubbles: true })); };
  const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.replace('Key', '').replace('Digit', ''), bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), txt = (id) => { const e = document.getElementById(id); return e && getComputedStyle(e).display !== 'none' ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  const W = window.__W = { t: 0, held: {}, log: [], legs: [], leg: null, stuck: [], hist: [], evade: 0, idle: 0, idleMax: 0, tel: 0, wait: 0, says: [], total: 0, dbl: 0, h: { x: 0, y: -0.25, down: false }, mode: '' };
  HTMLCanvasElement.prototype.requestPointerLock = () => {};   // headless Chromium drops the lock by itself, which pauses the game
  for (const [ob, k] of [[G.nav, 'drawMini'], [G.nav.compass, 'draw']]) { const f = ob[k]; let n = 0; ob[k] = function (...a) { if (n++ % 40 === 0) return f.apply(this, a); }; }   // the deck plan and compass are drawn now and then: nobody is looking, and drawing them is most of the cost
  const say0 = G.say; G.say = (m, c) => { W.says.push([Math.round(W.t), String(m), c || '']); return say0(m, c); };
  const where = () => { const [x, y] = g.world.tile(P.x, P.z); return `D${G.shipDeck + 1} ${x},${y} ${g.world.d.room[y]?.[x] || 'corridor'}`; };
  const note = (k, m) => W.log.push([Math.round(W.t), k, m, where()]);
  const endLeg = (why) => { const l = W.leg; if (!l) return; l.end = why; l.secs = +(W.t - l.t0).toFixed(1); l.walked = Math.round(l.walked); W.legs.push(l); W.leg = null; };
  const startLeg = (name) => { const p = G.nav.plan; W.leg = { name, t0: W.t, at: Math.round(W.t), from: where(), planned: p ? Math.round(p.metres) : null, rides: p?.rides ?? null, walked: 0, cards: 0, flips: 0, lastTurn: '', repins: 0, pin: '', stuck: 0, still: 0 }; };
  const stop = () => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft']) key(k, false); };
  function steer(tx, ty, dt, near = 0.4) {   // turn the head toward a point (tile units) at a human speed and walk at it
    const dx = tx * TS - P.x, dz = ty * TS - P.z, d = Math.hypot(dx, dz), want = Math.atan2(-dx, -dz), a = wrap(want - P.yaw), max = 3.6 * dt; P.yaw += Math.max(-max, Math.min(max, a));
    const go = d > near && Math.abs(a) < 0.9; if (W.evade > 0) { W.evade -= dt; key('KeyW', false); key('KeyS', W.evade > 0.8); key(W.side ? 'KeyA' : 'KeyD', true); key(W.side ? 'KeyD' : 'KeyA', false); return d; }
    key('KeyA', false); key('KeyD', false); key('KeyS', false); key('KeyW', go); return d;
  }
  W.tick = (dt) => {
    W.t += dt; const D = G.duty, S = G.sites, J = G.jobgame, H = G.hands, nv = G.nav; let mode = 'idle';
    if (G.phase === 'select') { stop(); mode = 'lift'; if ((W.wait += dt) > 1.2) { W.wait = 0; const r = nv.rideTarget(); if (r == null) { note('lift-no-target', txt('nv-card')); tap('Escape'); W.leaveCar = 2; } else { tap('Digit' + (r + 1)); if (W.leg) W.leg.rode = (W.leg.rode || 0) + 1; } } }
    else if (G.seat) { stop(); mode = 'seated'; if (W.mode !== 'seated') note('E-sat-me-down', W.lastE || ''); if ((W.wait += dt) > 1) { W.wait = 0; tap('Escape'); } }
    else if (G.phase === 'talk') { stop(); mode = 'talk'; if (W.mode !== 'talk') note('E-opened-a-talk', W.lastE || ''); if ((W.wait += dt) > 1.5) { W.wait = 0; tap('Escape'); } }
    else if (G.phase !== 'play') { stop(); mode = G.phase; }
    else if (J?.active) { stop(); mode = 'work'; if (J.phase === 'intro') J.key('Enter'); else if (J.game) for (const [c, dn] of J.game.hint()) J.key(c, dn); J.tick(dt); }
    else if (H?.open) { stop(); mode = 'work'; if (H.act && !H.act.done) { __auto(H.act, W.h, dt); H.target = { x: W.h.x, y: W.h.y }; H.want = W.h.down; } }
    else if (S.active) {
      const r = S.run, s = S.target(); if (W.leg && W.leg.kind !== 'site') { note('arrived', W.leg.name); endLeg('job started'); }
      if (!s) { stop(); mode = 'work'; } else if (S.at === r.next && S.wants()) {
        stop(); mode = 'work'; if (W.leg) endLeg('at site'); const a = wrap(Math.atan2(-(s.x * TS - P.x), -(s.y * TS - P.z)) - P.yaw);
        if (r.hands || r.sites[r.next].act === 'fetch' || !S.hasItem()) { if ((W.wait += dt) > 0.6) { W.wait = 0; g.interact(); W.presses = (W.presses || 0) + 1; if (W.presses === 8) note('E-does-nothing', `${r.sites[r.next].name} | ${S.hint()}`); } }
        else { const h = r.hint(r.next, W.f = (W.f || 0) + 1); S.inputOverride = { ...h, at: r.next, hasItem: undefined }; W.ov = true; } void a;
      } else { W.presses = 0; if (W.ov) { S.inputOverride = null; W.ov = false; } mode = 'walk'; if (!W.leg) { startLeg('site: ' + s.name); W.leg.kind = 'site'; } const rt = nv.route; const d = Math.hypot(s.x * TS - P.x, s.y * TS - P.z); if (rt && rt.len > 1.2 && d > 2.2) { const a = N.along(rt, 0.9); steer(a.x, a.y, dt); } else steer(s.x, s.y, dt, 0.8); }
    }
    else if (D.busy) { stop(); mode = 'logging'; if (W.leg) endLeg('logging'); }
    else {
      if (S.inputOverride) S.inputOverride = null;
      if (W.leaveCar > 0) { W.leaveCar -= dt; const c = g.world.car; steer(c.tx + 0.5 + c.dx * 2, c.ty + 0.5 + c.dy * 2, dt); mode = 'walk'; }
      else {
        if (!G.jobGo && (W.pickT = (W.pickT || 0) + dt) > 1.5) { W.pickT = 0; const due = nv.pins.due(N.dutyItems(D)); if (due[0]) { const it = D.loops.find((l) => l.id === due[0].id && due[0].kind === 'duty') || D.tasks.find((x) => x.id === due[0].id); const r = G.goJob(it); note('pick', `${due[0].kind} ${due[0].label} -> ${it.room}/${it.spot} ${JSON.stringify(r)}`); if (r.routed) { nv.tick(); endLeg('new pick'); startLeg(it.label || it.task); } } }
        const rt = nv.route, pin = nv.pin;
        if (pin && !W.leg) startLeg(`(guide) ${pin.label}`);
        if (!pin) { stop(); mode = 'idle'; if (W.leg) endLeg('pin gone'); }
        else if (!rt) { stop(); mode = 'noroute'; }
        else { mode = 'walk'; const L = rt.len; key('ShiftLeft', L > 5 && (W.held.ShiftLeft ? G.stamina > 8 : G.stamina > 60)); const a = N.along(rt, 0.9); if (L * TS > (nv.dest?.at && nv.plan.legs.length === 1 ? 2.3 : nv.plan.legs.length > 1 ? 0.3 : 0.7)) steer(a.x, a.y, dt, 0.1); else { stop(); mode = 'at-end'; const hint = G.hud2?.hintEl?.innerText || '', ride = nv.plan?.legs[0]?.to.type === 'lift'; if (/ to start it/.test(hint)) P.yaw += 1.5 * dt;   // somebody is in the way of E
          const well = nv.plan?.legs[0]?.to.ladder ? g.world.d.ladderWell : null; if (well) P.yaw = Math.atan2(-((well[0] + 0.5) * TS - P.x), -((well[1] + 0.5) * TS - P.z));   // the lift is out: up or down the service ladder
          if ((W.wait += dt) > 0.6) { W.wait = 0; if (ride || (hint.includes(pin.label) && !/turn to/.test(hint))) { W.lastE = `wanted: ${pin.label} | ${hint} | ${txt('prompt')}`; g.interact(); } } } }
      }
    }
    // stuck: pushing forward and not moving
    const now = [P.x, P.z]; if (W.last) { const m = Math.hypot(now[0] - W.last[0], now[1] - W.last[1]); if (m < 3) { W.total += m; if (W.leg) W.leg.walked += m; } } W.last = now;
    if (mode === 'walk' && W.held.KeyW) { W.hist.push([W.t, ...now]); while (W.hist[0][0] < W.t - 1.2) W.hist.shift(); const h = W.hist[0]; if (W.t - h[0] > 1.1 && Math.hypot(now[0] - h[1], now[1] - h[2]) < 0.35) {
      const [tx, ty] = g.world.tile(P.x, P.z), near = g.world.d.props.filter((p) => Math.abs(p.tx - tx) < 2 && Math.abs(p.ty - ty) < 2).map((p) => `${p.kind}@${p.tx - tx},${p.ty - ty}`), who = g.ents.filter((e) => e.x != null && Math.hypot(e.x - P.x, e.z - P.z) < 1.3).map((e) => e.person?.short || e.kind);
      W.stuck.push({ t: Math.round(W.t), at: where(), off: [+(P.x / TS - tx).toFixed(2), +(P.z / TS - ty).toFixed(2)], near, who, leg: W.leg?.name, say: txt('nv-card'), pmode: P.mode, y: +P.y.toFixed(1), door: g.world.doorLock || null }); if (W.leg) W.leg.stuck++; W.side = !W.side; W.evade = 1.1; W.hist = []; } } else W.hist = [];
    // what the guide says
    if (mode === 'walk' && W.leg) { const c = document.querySelector('#nv-card .say')?.textContent || '', kind = c.replace(/\d+/g, '#'); if (kind !== W.leg.lastTurn) { W.leg.cards++; if (kind === 'Turn around') W.leg.flips++; W.leg.lastTurn = kind; (W.leg.path ||= []).push(`${(W.t - W.leg.t0).toFixed(0)}s ${c}`); } const pk = N.pinKey(nv.pin); if (pk !== W.leg.pin) { if (W.leg.pin) { W.leg.repins++; note('guide changed', `${W.leg.pin} -> ${pk}`); } W.leg.pin = pk; } }
    if (Math.floor(W.t / 2) !== W.trT) { W.trT = Math.floor(W.t / 2); const s = S.target?.(); (W.trace ||= []).push([W.trT * 2, mode, where(), +(P.x / TS).toFixed(1), +(P.z / TS).toFixed(1), nv.route ? +(nv.route.len * TS).toFixed(1) : null, s ? [s.x, s.y, S.at, S.run.next, S.hint()] : null, nv.pin?.label, W.held.KeyW ? 'W' : '', txt('nv-card'), G.hud2?.hintEl?.innerText || '', txt('prompt'), G.carry?.name || '']); }
    if (mode !== W.mode) { if (['idle', 'noroute', 'at-end'].includes(W.mode) && W.t - W.modeT > 6) note(W.mode + '-for', `${(W.t - W.modeT).toFixed(0)}s | card: ${txt('nv-card')} | next due in ${Math.round(Math.min(...D.loops.map((l) => l.state === 'idle' ? l.next - D.t : 0)))}s`); W.mode = mode; W.modeT = W.t; }
    (W.secs ||= {})[mode] = (W.secs[mode] || 0) + dt;
    g.advance(dt, W.t); if ((W.n = (W.n || 0) + 1) % 3 === 0) { G.menus?.frame?.(dt * 3); }
  };
  return { ship: G.ship.name, who: G.player.title, billet: G.player.billet, mission: G.mission, loops: G.duty.loops.map((l) => `${l.label} @${l.room}/${l.spot}`), tasks: G.duty.tasks.map((l) => `${l.task} @${l.room}/${l.spot}`), touch: document.body.classList.contains('touch') };
}, { ship: o.ship, seed: o.seed });
console.log(JSON.stringify(head));
if (flag('prof')) { const c = await ctx.newCDPSession(page); await c.send('Profiler.enable'); await c.send('Profiler.start'); await page.evaluate(() => { for (let i = 0; i < 1800; i++) __W.tick(1 / 30); }); const { profile } = await c.send('Profiler.stop'); const self = {}; const dt = profile.timeDeltas; profile.samples.forEach((id, i) => { self[id] = (self[id] || 0) + dt[i]; }); const agg = {}; for (const n of profile.nodes) { const k = n.callFrame.functionName + ' ' + n.callFrame.url.split('/').pop() + ':' + n.callFrame.lineNumber; agg[k] = (agg[k] || 0) + (self[n.id] || 0) / 1000; } console.log(Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => v.toFixed(0) + ' ms ' + k).join('\n')); process.exit(0); }
let t = 0; const t0 = Date.now(), seen = { stuck: 0 };
while (t < o.secs) {
  const r = await page.evaluate(({ n }) => { const W = __W; for (let i = 0; i < n && !['end', 'dead'].includes(__game.G.phase); i++) W.tick(1 / 30); return { t: W.t, phase: __game.G.phase, mode: W.mode, stuck: W.stuck.length }; }, { n: 30 * 15 });
  t = r.t; if (flag('shots') && (r.stuck > seen.stuck || Math.round(t) % 60 < 15)) { seen.stuck = r.stuck; await page.evaluate(() => __game.renderOnce()); await page.screenshot({ path: join(o.out, `t${String(Math.round(t)).padStart(4, '0')}-${r.mode}.png`) }); }
  if (['end', 'dead'].includes(r.phase)) break;
}
const res = await page.evaluate(() => { endOf(); function endOf() { const l = __W.leg; if (l) { l.end = 'watch over'; l.secs = +(__W.t - l.t0).toFixed(1); l.walked = Math.round(l.walked); __W.legs.push(l); } } const { log, legs, stuck, secs, total, says, t } = __W; return { trace: __W.trace, log, legs, stuck, secs, total, says, t, stats: __game.duty.stats, phase: __game.G.phase }; });
writeFileSync(join(o.out, 'walk.json'), JSON.stringify({ o, head, ...res, errs }, null, 1));
console.log(`walked ${Math.round(res.total)} m in ${Math.round(res.t)} s (${Math.round((Date.now() - t0) / 1000)} s real), ended ${res.phase}; seconds by mode ${JSON.stringify(Object.fromEntries(Object.entries(res.secs).map(([k, v]) => [k, Math.round(v)])))}; ${JSON.stringify(res.stats)}`);
for (const l of res.legs) if (l.walked > 3 || l.stuck || l.flips) console.log(`${String(l.at).padStart(5)}s ${l.name.slice(0, 46).padEnd(46)} ${String(l.walked).padStart(4)} m of ${l.planned} rides ${l.rides}/${l.rode || 0} ${l.secs}s cards ${l.cards} back ${l.flips} repin ${l.repins} stuck ${l.stuck} [${l.from}] ${l.end}`);
for (const s of res.stuck.slice(0, 12)) console.log('STUCK', JSON.stringify(s)); for (const n of res.log.filter((n) => !['pick', 'arrived', 'guide changed'].includes(n[1])).slice(0, 15)) console.log('NOTE', JSON.stringify(n));
if (errs.length) console.log('ERRORS', errs.slice(0, 5)); await browser.close(); server.close();
