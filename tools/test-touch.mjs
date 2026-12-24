// Touch / mobile controls (js/touch.js).   node tools/test-touch.mjs [--shots]   (standalone: own static server + Chromium, a phone profile)
//   touchTests(fail)              node: the pure helpers (enable rule, stick vector / dead zone, screen zones)
//   touchBrowser(page, fail, opt) browser: real touch events (CDP Input.dispatchTouchEvent) on a mobile context (hasTouch, isMobile,
//                                 deviceScaleFactor 1): the stick moves the player, a drag turns the view, the buttons fire their actions
//                                 (jump, duty board, map, wheel, pause / resume, Back), a console mini-game is played to the end by tapping
//                                 its on-screen buttons, a room job (scrub) progresses with Use held and the view swung by drag, Calm visuals.
//   --shots writes docs/screenshots/touch-*.png (deviceScaleFactor 1).
import { join, dirname, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function touchTests(fail) {
  const T = await imp('js/touch.js'), ck = (c, m) => { if (!c) fail('touch: ' + m); };
  ck(T.touchWanted(null, true) && !T.touchWanted(null, false), 'on for a coarse pointer only');
  ck(T.touchWanted('1', false) && !T.touchWanted('0', true), '?touch=1 forces on, ?touch=0 forces off');
  const z = T.stickVec(0, 5); ck(z.x === 0 && z.z === 0 && z.mag === 0, 'dead zone');
  const f = T.stickVec(0, -56); ck(Math.abs(f.z + 1) < 1e-9 && Math.abs(f.x) < 1e-9 && f.mag === 1, 'full up = forward (z -1)');
  const c = T.stickVec(200, 0); ck(Math.abs(c.x - 1) < 1e-9 && c.mag === 1, 'clamped to the unit circle');
  const h = T.stickVec(28, 0); ck(h.mag > 0.3 && h.mag < 0.5 && Math.abs(Math.hypot(h.x, h.z) - h.mag) < 1e-9, 'half deflection is a partial vector');
  { const c0 = T.ctxShown(null), b = T.ctxShown({ away: { trip: { by: 'beam' } } }), sh = T.ctxShown({ away: { trip: { by: 'shuttle' } } }), tr = T.ctxShown({ coach: { step: 2 } }), done = T.ctxShown({ coach: { step: 5 } }), fly = T.ctxShown({ coach: { step: -1, voyShown: true } });
    ck(!c0.home && !c0.skip && b.home && !sh.home && tr.skip && fly.skip && !done.skip && T.CTX.map(d => d[2]).join() === 'KeyG,KeyU,KeyY' && T.ctxShown({ carry: {} }).putdown && !c0.putdown, 'context buttons: Beam home on a beamed away trip only, Skip during training only, Put down while carrying'); }
  ck(T.zoneOf(50, 300, 800, 400) === 'stick' && T.zoneOf(600, 300, 800, 400) === 'look' && T.zoneOf(50, 20, 800, 400) === 'look', 'zones: left = stick (below the top strip), right = look');
}

// ---- a tiny CDP touch driver: points stay down until released (multi-touch: the stick thumb + the look thumb + a held button)
async function touchDriver(page) {
  const cdp = await page.context().newCDPSession(page), live = new Map();
  const pts = () => [...live.entries()].map(([id, [x, y]]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 }));
  return {
    async down(id, x, y) { live.set(id, [x, y]); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts() }); },
    async move(id, x, y) { live.set(id, [x, y]); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() }); },
    async up(id) { live.delete(id); await cdp.send('Input.dispatchTouchEvent', live.size ? { type: 'touchMove', touchPoints: pts() } : { type: 'touchEnd', touchPoints: [] }); },
    async tap(x, y, id = 90) { await this.down(id, x, y); await this.up(id); },
  };
}
const center = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, sel);

export async function touchBrowser(page, fail, { shots = null } = {}) {
  const ck = (c, m) => { if (!c) fail('touch: ' + m); return !!c; };
  const { installHelpers } = await import('./test-helpers.mjs'); await installHelpers(page);
  const td = await touchDriver(page);
  const ev = (fn, a) => page.evaluate(fn, a);
  const step = (n = 1) => ev((n) => { const g = __game; window.__tt = window.__tt || 0; for (let i = 0; i < n; i++) { window.__tt += 1 / 30; g.step(1 / 30, window.__tt); g.menus?.frame(1 / 30); } __touch.sync(); }, n);
  const btn = async (id) => { await ev(() => __touch.sync()); return center(page, `#tc [data-tc="${id}"]`); };
  const tapBtn = async (id) => { if (id !== 'more' && await ev((id) => { __touch.sync(); return __touch.mode === 'play' && !__touch.more && !!document.querySelector(`#tc-more [data-tc="${id}"]`); }, id)) await tapBtn('more');   // drawer buttons: open the drawer first
    const p = await btn(id); if (!ck(p, `button ${id} on screen`)) return false; await td.tap(p[0], p[1]); await ev(() => __touch.sync()); return true; };
  const shot = async (name) => { if (!shots) return; await ev(() => __game.renderOnce()); await page.screenshot({ path: join(shots, name) }); console.log('wrote', name); };

  const s0 = await ev(() => {
    const g = __game, G = g.G; G.manual = true; G.forceShip = 1; g.newRun(); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); g.setQuality('low');
    G.phase = 'play'; G.hp = G.maxHp = 1e6; g.CFG.learned = {}; g.CFG.calm = false; window.__tq = __T.quiet();
    const a = __T.arena(); if (a) { g.P.x = a[0]; g.P.z = a[1]; g.P.vx = g.P.vz = 0; }
    __touch.sync(); const vp = { w: innerWidth, h: innerHeight };
    return { on: __touch.on, mode: __touch.mode, body: document.body.classList.contains('touch'), shown: getComputedStyle(document.getElementById('tc')).display, vp, arena: !!a, dpr: devicePixelRatio, lock: document.getElementById('view').requestPointerLock() instanceof Promise };
  });
  ck(s0.on && s0.body && s0.shown === 'block' && s0.mode === 'play', 'touch controls on in play ' + JSON.stringify(s0));
  ck(s0.lock, 'pointer lock request is stubbed (resolves) on touch');
  const cx = await ev(() => { const b = [...document.querySelectorAll('#tc-top .ctx')]; const G = __game.G, was = G.away; G.away = { trip: { by: 'beam' } }; __touch.sync(); const on = document.querySelector('[data-tc=home]').classList.contains('on'), vis = getComputedStyle(document.querySelector('[data-tc=home]')).display; G.away = was; __touch.sync(); return { n: b.length, lit0: b.filter(x => x.classList.contains('on')).length, on, vis, off: !document.querySelector('[data-tc=home]').classList.contains('on') }; });
  ck(cx.n === 3 && cx.on && cx.vis !== 'none' && cx.off, 'context buttons (Beam home / Skip training) show only when they apply ' + JSON.stringify(cx));
  const W = s0.vp.w, H = s0.vp.h;
  await step(3);
  // the Conduit layout: upright and sideways, on a small phone and a common one, no control or box covers another and none leaves the view
  { const vp = page.viewportSize(), bad = [];
    for (const [w, h] of [[360, 640], [390, 844], [640, 360], [844, 390]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(120);
      bad.push(...await ev(([w, h]) => { window.__conduit?.tick(); __touch.sync();
        const R = [['#topleft'], ['#nv-compass'], ['.cds .bx'], ['#tc-top button:not(.ctx)'], ['#tc-act button'], ['#tc-hint'], ['#bars'], ['#cdt-ask.on']].flatMap(([q]) => [...document.querySelectorAll(q)].map((e, i) => ({ n: q + (i || ''), r: e.getBoundingClientRect() }))).filter(x => x.r.width > 1), out = [];
        R.forEach((a, i) => { if (a.r.left < -1 || a.r.top < -1 || a.r.right > w + 1 || a.r.bottom > h + 1) out.push(`${w}x${h}: ${a.n} leaves the view`); for (const b of R.slice(i + 1)) if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 3 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 3) out.push(`${w}x${h}: ${a.n} over ${b.n}`); }); return out; }, [w, h]));
    }
    await page.setViewportSize(vp); await page.waitForTimeout(120); ck(!bad.length, 'nothing overlaps on a phone: ' + bad.join('; ')); }

  // ---- 1) the stick: thumb down on the left, push up -> the player walks forward along the view
  const p0 = await ev(() => ({ x: __game.P.x, z: __game.P.z, yaw: __game.P.yaw }));
  const sx = W * 0.2, sy = H * 0.68; await td.down(1, sx, sy); await td.move(1, sx, sy - 30); await td.move(1, sx, sy - 60);
  const mv = await ev(() => ({ ...__touch.state(), knob: document.querySelector('#tc-stick').classList.contains('on') }));
  ck(mv.stick && mv.move && mv.move.z < -0.9 && Math.abs(mv.move.x) < 0.1 && mv.knob, 'stick up sets a forward move vector ' + JSON.stringify(mv));
  if (shots) await shot('touch-play.png');
  await step(30);
  const p1 = await ev(() => ({ x: __game.P.x, z: __game.P.z }));
  const fwd = (p1.x - p0.x) * -Math.sin(p0.yaw) + (p1.z - p0.z) * -Math.cos(p0.yaw), dist = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  ck(dist > 1 && fwd > 0.7 * dist, `stick walks the player forward (moved ${dist.toFixed(2)} m, forward ${fwd.toFixed(2)})`);
  // sprint latch while the stick is held
  await tapBtn('sprint'); const sp = await ev(() => __touch.state().sprint); await step(10); const spP = await ev(() => !!__game.P.sprint);
  ck(sp && spP, `sprint latch: on ${sp}, player sprinting ${spP}`);
  await td.up(1); await step(1);
  const mv2 = await ev(() => __touch.state()); ck(!mv2.stick && !mv2.move && !mv2.sprint, 'lifting the thumb stops (and drops the sprint latch) ' + JSON.stringify(mv2));

  // ---- 2) look: drag on the right half turns the view (left drag = turn left = yaw up)
  const y0 = await ev(() => __game.P.yaw); await td.down(2, W * 0.62, H * 0.45); await td.move(2, W * 0.62 - 50, H * 0.45); await td.move(2, W * 0.62 - 100, H * 0.45); await td.up(2);
  const y1 = await ev(() => __game.P.yaw); ck(y1 - y0 > 0.3 && y1 - y0 < 0.8, `drag left turns left (yaw ${(y1 - y0).toFixed(3)})`);
  // two thumbs at once: stick + look in the same touch sequence
  await td.down(1, sx, sy); await td.down(2, W * 0.62, H * 0.45); await td.move(1, sx + 60, sy); await td.move(2, W * 0.62, H * 0.45 + 40);
  const both = await ev(() => ({ ...__touch.state(), pitch: __game.P.pitch })); ck(both.stick && both.look && both.move?.x > 0.9, 'multi-touch: stick and look together ' + JSON.stringify(both));
  await td.up(2); await td.up(1); await ev(() => { __game.P.pitch = 0; });

  // ---- 2a) a quick tap on a round in the list on the left: the guide leads there; a thumb that rests or moves there is still the stick
  { const at = await center(page, '#bd-board .cds[data-go]'); if (ck(at, 'the rounds are listed on the left')) {
      const pin = () => ev(() => { const p = __game.G.nav.pin; return p && p.kind + ':' + p.id; }), clear = () => ev(() => { __game.G.nav.setPin(null, false); }), want = await ev(() => document.querySelector('#bd-board .cds[data-go]').dataset.go);
      await clear(); await td.tap(at[0], at[1]); const a = await pin(); await clear(); await td.down(5, at[0], at[1]); await td.move(5, at[0] + 40, at[1]); const st = await ev(() => __touch.state().stick); await td.up(5); const b = await pin();
      ck(a?.endsWith(':' + want) && b !== a, 'a tap on a round sets the guide, a drag does not ' + JSON.stringify({ want, a, b })); ck(at[0] >= W * 0.42 || at[1] <= H * 0.18 || st, 'the stick still starts over the list'); await clear(); } }

  // ---- 2b) the answer to what you just did is shown before the prompt, then the prompt comes back
  { const r = await ev(async () => { const wait = (ms) => new Promise(r => setTimeout(r, ms)), vis = (id) => getComputedStyle(document.getElementById(id)).display !== 'none', p = document.getElementById('prompt'), o = p.textContent, G = __game.G;
      const hold = setInterval(() => { p.textContent = '[E] Read the board'; }, 20); await wait(200); G.say('The reactor log is still due.', ''); await wait(350); const a = { toast: vis('toast'), ask: vis('cdt-ask') }; await wait(2900); const b = { ask: vis('cdt-ask') }; clearInterval(hold); p.textContent = o; return { a, b }; });
    ck(r.a.toast && !r.a.ask && r.b.ask, 'a fresh message goes before the prompt, which then returns ' + JSON.stringify(r)); }

  // ---- 2c) an alert may last for minutes: prompts and messages still show under it
  { const r = await ev(async () => { const p = document.getElementById('prompt'), o = p.textContent, hold = setInterval(() => { p.textContent = '[E] Read the board'; }, 20); __game.alerts.raise('red', { source: 'auto', reason: 'Test' }); await new Promise(r => setTimeout(r, 300)); document.getElementById('toast').style.opacity = 0; await new Promise(r => setTimeout(r, 300));
      const q = getComputedStyle(document.getElementById('cdt-ask')).display !== 'none'; clearInterval(hold); p.textContent = o; __game.alerts.clearAll(); return q; });
    ck(r, 'the prompt shows during an alert'); }

  // ---- 3) buttons fire their actions
  await ev(() => { const g = __game, a = __T.arena(); if (a) { g.P.x = a[0]; g.P.z = a[1]; } g.P.vx = g.P.vz = g.P.vy = 0; g.G.stamina = 100; }); await step(15);   // back on open floor, settled
  const y0j = await ev(() => __game.P.y); const jb = await btn('jump'); await td.down(3, jb[0], jb[1]);
  let jumped = { maxY: y0j, air: false }; for (let k = 0; k < 8; k++) { await step(1); const s = await ev(() => ({ y: __game.P.y, g: __game.P.grounded })); jumped.maxY = Math.max(jumped.maxY, s.y); jumped.air ||= !s.g; }
  await td.up(3); await step(30);
  ck(jumped.air && jumped.maxY > y0j + 0.15, 'Jump button jumps ' + JSON.stringify({ y0: y0j, ...jumped }));
  await tapBtn('duty'); await step(1);
  const bd = await ev(() => ({ open: document.getElementById('bd-panel')?.classList.contains('show'), frozen: __game.ui.frozen, mode: __touch.mode, back: getComputedStyle(document.getElementById('tc-back')).display, act: getComputedStyle(document.getElementById('tc-act')).display }));
  ck(bd.open && bd.frozen && bd.mode === 'menu' && bd.back === 'block' && bd.act === 'none', 'Duty button opens the board; only Back shows ' + JSON.stringify(bd));
  // LCARS panel by touch: tap a block on the board -> its popover (the panel's own mousedown handler, via the tap's compatibility events)
  const blk = await center(page, '#bd-panel .dpl'); ck(!!blk, 'the duty board lists the duties as rows to tap');
  if (blk) { await td.tap(blk[0], blk[1]); const pop = await ev(() => !!document.querySelector('#bd-panel .dp-pop')); ck(pop, 'tapping a duty opens its choices under the row'); }
  if (shots) await shot('touch-board.png');
  if (blk) await tapBtn('back');
  await tapBtn('back'); await step(1);
  const bd2 = await ev(() => ({ open: document.getElementById('bd-panel')?.classList.contains('show'), frozen: __game.ui.frozen, mode: __touch.mode, phase: __game.G.phase }));
  ck(!bd2.open && !bd2.frozen && bd2.mode === 'play' && bd2.phase === 'play', 'Back closes the board, back to play (no pause) ' + JSON.stringify(bd2));
  await tapBtn('map'); const mo = await ev(() => ({ map: !!__game.G.nav?.mapOpen, mode: __touch.mode })); ck(mo.map && mo.mode === 'menu', 'Map button opens the deck map ' + JSON.stringify(mo));
  await tapBtn('back'); ck(!(await ev(() => !!__game.G.nav?.mapOpen)), 'Back closes the map');
  // phone manners (js/phone.js): full screen from Begin / Resume, awake on watch, quiet and paused when hidden, vibration, two settings
  { const ph = await ev(async () => { const G = __game.G, F = G.phone, out = {}, real = navigator.wakeLock, asks = []; const el = document.documentElement; el.requestFullscreen = (o) => { asks.push(o); return Promise.resolve(); };
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async (w) => ({ w, addEventListener() {}, release: async () => {} }) } }); const buzz = []; navigator.vibrate = (m) => { buzz.push(m); return true; };
      const go = document.createElement('button'); go.id = 'ui-resume'; const had = document.getElementById('ui-resume'); (had || document.body.appendChild(go)).dispatchEvent(new MouseEvent('click', { bubbles: true })); if (!had) go.remove(); out.full = asks.length === 1 && asks[0].navigationUI === 'hide';
      const fb = document.getElementById('ph-full'); fb.checked = false; fb.dispatchEvent(new Event('change')); out.off = F.full() === false; fb.checked = true; fb.dispatchEvent(new Event('change'));
      G.phase = 'play'; F.tick(4); await new Promise(r => setTimeout(r, 20)); out.awake = F.state.awake; const n0 = F.state.buzzes; const hp = G.hp; F.tick(0.01); G.hp = hp - 10; F.tick(0.01); G.hp = hp; F.tick(0.01); out.hurt = F.state.buzzes > n0 || !navigator.userActivation?.hasBeenActive;
      const hide = (v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }; hide('hidden'); out.paused = G.phase === 'paused' && !F.state.awake; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); G.menus.scriptPaused = false; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', cancelable: true })); out.back = G.phase === 'play';
      delete el.requestFullscreen; if (real) delete navigator.wakeLock; return out; });
    ck(ph.full && ph.off && ph.awake && ph.hurt && ph.paused && ph.back, 'phone: full screen, stays awake, vibrates, pauses when you switch away ' + JSON.stringify(ph)); await step(3); }
  { const so = await ev(() => { __game.stowUI.show({ key: 'touch:locker', room: 'corridor', kind: 'locker' }); const el = document.getElementById('sn-stow'), b = [...el.querySelectorAll('button')].map(x => x.getBoundingClientRect().height), t = el.textContent; __touch.sync(); const mode = __touch.mode; __touch.press('back'); __touch.sync(); return { b, t, mode, shut: !__game.stowUI.open && __touch.mode === 'play' }; });
    ck(so.mode === 'menu' && so.shut, 'an open container gives way to Back, not to walking buttons that do nothing ' + JSON.stringify(so));
    ck(so.b.length > 1 && Math.min(...so.b) >= 40 && !/\[E\]|Esc|press 1/.test(so.t), 'a container on a phone: buttons for a thumb, no key names ' + JSON.stringify(so)); }
  { const h = await ev(() => { const H = __game.hud2; H.openMenu('Who is about', [{ label: 'Someone' }], 'You are shown the way. [E] talks to them.'); const t = H.menuEl.querySelector('.hint').textContent; H.closeMenu(); return t; });
    ck(h === 'You are shown the way. Use talks to them.', 'the line under a menu names the button, not the key: ' + h); }
  { const pn = await ev(() => { __game.G.panels.show('helm'); const el = document.getElementById('sn-panel'), r = el.getBoundingClientRect(), b = [...el.querySelectorAll('button:not(.x)')].map(x => x.getBoundingClientRect()).filter(x => x.width); return { w: r.left >= 0 && r.right <= innerWidth, tall: b.every(x => x.height >= 40), inside: b.every(x => x.right <= r.right), keys: /\[\w\]/.test(el.innerText) }; }); await step(3);
    ck(pn.w && pn.tall && pn.inside && !pn.keys, 'a station screen fits the phone: thumb-sized buttons, no key names ' + JSON.stringify(pn)); await tapBtn('back'); await step(2); ck(!(await ev(() => __game.G.panels.open || __game.ui.frozen)), 'Back stands up from a station'); }
  { const fl = await ev(() => { const g = __game.G; g.seat = { pid: 'helm', kind: 'console', tx: 1, ty: 1 }; g.panels.show('helm'); [...document.querySelectorAll('#sn-panel button')].find(b => /Outside view/.test(b.textContent)).click(); const c = g.shipCore, hit = (k, t) => document.querySelector(`#pilothud [data-fly=${k}]`).dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: k === 'KeyW' ? 8 : 9 }));
      const out = { on: g.pilot?.active, fit: [...document.querySelectorAll('#pilothud .fly button')].filter(b => b.offsetWidth).every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.height >= 40; }) };
      hit('KeyX', 'pointerdown'); hit('KeyX', 'pointerup'); c.setImpulse(0.2); hit('KeyW', 'pointerdown'); hit('KeyD', 'pointerdown'); out.held = !!g.pilot.keys.KeyW; const h0 = c.helm.heading, i0 = c.helm.impulse; for (let i = 0; i < 20; i++) g.pilot.steer(1 / 30, c); hit('KeyW', 'pointerup'); out.faster = c.helm.impulse > i0; out.turn = c.helm.heading !== h0; out.freed = !g.pilot.keys.KeyW;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', cancelable: true })); out.key = g.pilot.assist === false; g.pilot.assist = true;
      const pe = (t, id) => document.querySelector('canvas').dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: id, clientX: 200, clientY: 200 })); pe('pointerdown', 21); const dr = !!g.pilot.drag; pe('pointercancel', 21); out.cancel = dr && !g.pilot.drag;
      const S = c.space; S.cancel(); c.allStop(); hit('KeyN', 'pointerdown'); hit('KeyN', 'pointerup'); const a = S.target; g.pilot.drawHud(c); out.course = !!a && !document.querySelector('[data-fly=KeyQ]').hidden; hit('KeyN', 'pointerdown'); hit('KeyN', 'pointerup'); out.next = S.target !== a; hit('KeyQ', 'pointerdown'); hit('KeyQ', 'pointerup'); g.pilot.drawHud(c); out.engaged = document.querySelector('[data-fly=KeyQ]').hidden; S.cancel(); c.allStop(); return out; });
    ck(fl.on && fl.fit && fl.held && fl.faster && fl.turn && fl.freed && fl.key && fl.cancel && fl.course && fl.next && fl.engaged, 'the outside view flies by thumb, and its keys work over the helm panel ' + JSON.stringify(fl)); await ev(() => { __touch.press('back', true); __touch.press('back', false); }); await step(2); ck(await ev(() => !__game.G.pilot.active && __game.G.panels.open), 'Back goes from the outside view to the helm'); await ev(() => { __game.G.panels.hide(); __game.G.seat = null; }); }
  await tapBtn('wheel'); const wh = await ev(() => { const o = [...document.querySelectorAll('#bd-menu.show .o')], r = { n: o.length, tall: o.every(x => x.offsetHeight >= 40), title: document.querySelector('#bd-menu h3')?.textContent }; const i = o.findIndex(x => /^Tools|^Radio/.test(x.textContent.replace(/^\d+/, ''))); r.i = i; __game.G.hud2.choose(i); r.sub = document.querySelectorAll('#bd-menu.show .o').length; r.subTitle = document.querySelector('#bd-menu h3')?.textContent; return r; });
  ck(wh.title === 'Quick menu' && wh.n >= 5 && wh.tall && wh.i >= 0 && wh.sub > 0 && wh.subTitle !== wh.title, 'Quick menu opens as a list and a row opens its choices ' + JSON.stringify(wh));
  await tapBtn('back'); await tapBtn('back'); await step(1); ck(!(await ev(() => __game.ui.frozen)), 'Back twice closes the quick menu');
  await tapBtn('radio'); ck(await ev(() => __game.commsHud?.panel === 'radio'), 'Radio button opens the radio cards'); await tapBtn('back');
  await tapBtn('more'); const mr = await ev(() => getComputedStyle(document.getElementById('tc-more')).display); ck(mr === 'flex', 'More opens the drawer');
  const dr = await ev(() => { const vis = () => [...document.querySelectorAll('#tc-more button')].filter(b => b.offsetWidth).map(b => b.dataset.tc), G = __game.G, K = G.kit, h = K.hand, o = {}; K.hand = -1; __touch.press('more'); __touch.press('more'); o.empty = vis(); K.hand = 0; const has = !!K.inst; __touch.press('more'); __touch.press('more'); o.tool = has ? vis() : ['throw', 'usetool']; K.hand = h; return o; });
  ck(!dr.empty.includes('throw') && !dr.empty.includes('cart') && dr.empty.includes('duty') && dr.tool.includes('throw') && dr.tool.includes('usetool'), 'the drawer offers what can be done now ' + JSON.stringify(dr));
  const torch0 = await ev(() => !!__game.P.torch); await tapBtn('torch'); const torch1 = await ev(() => ({ t: !!__game.P.torch, more: __touch.state().more }));
  ck(torch1.t !== torch0 && !torch1.more, 'drawer Torch toggles the torch and closes the drawer');
  // Ship status: a tap opens it as a list, Back closes it
  await tapBtn('status'); const vs = () => ev(() => { __touch.sync(); const e = document.getElementById('shipstatus'); return { up: getComputedStyle(e).display !== 'none', mode: __touch.mode, names: e.querySelectorAll('.stl-ok span, .stl-b').length, over: e.scrollWidth > e.clientWidth + 1 }; }), ss = await vs();
  await tapBtn('back'); const ss2 = await vs(); ck(ss.up && ss.mode === 'menu' && ss.names > 15 && !ss.over && !ss2.up && ss2.mode === 'play', 'Ship status opens as a list on a tap, Back closes it ' + JSON.stringify([ss, ss2]));
  { const r = await ev(() => { const d = document.createElement('div'); d.id = 'tk'; d.innerHTML = '<div class="plate"></div>'; document.body.append(d); const m = parseFloat(getComputedStyle(d.firstChild).minHeight) || 0; d.remove(); return { finger: getComputedStyle(document.getElementById('shipstatus')).pointerEvents, m }; });
    ck(r.finger === 'auto', 'a finger can scroll the ship status list'); ck(r.m === 0, 'the name plate in a close-up is no taller than its text, so the speech box does not cover the rank ' + r.m); }
  // Pause -> the pause screen; a tap on Resume resumes (no pointer lock needed)
  await tapBtn('pause'); const pz = await ev(() => ({ phase: __game.G.phase, shown: document.getElementById('pause').classList.contains('show'), mode: __touch.mode }));
  ck(pz.phase === 'paused' && pz.shown && pz.mode === 'off', 'Pause button pauses ' + JSON.stringify(pz));
  if (shots) await shot('touch-pause.png');
  const rs = await center(page, '#resume'); if (rs) await td.tap(rs[0], rs[1]); await ev(() => __touch.sync());
  const rz = await ev(() => ({ phase: __game.G.phase, chip: document.getElementById('ui-resume')?.classList.contains('on'), mode: __touch.mode })); ck(rz.phase === 'play' && !rz.chip && rz.mode === 'play', 'tap Resume -> play, no "click to resume" chip ' + JSON.stringify(rz));

  // ---- 4) a console mini-game, played to the end by tapping its on-screen buttons (the instruction card's Begin too)
  const jg0 = await ev(() => {
    const g = __game, G = g.G, D = g.duty, l = D.loops[0]; if (D.busy) D.busy = null;
    Object.assign(l, { label: 'Balance grid load against reactor output', spot: 'console', sys: '', state: 'due', dueAt: D.t }); D.setPlace(G.shipDeck + 1, l.room);
    const r = g.startJob(l, { console: true }); __touch.sync(); return { ok: r.ok, phase: g.jobgame.phase, mode: __touch.mode, tool: g.jobgame.active?.tool.id };
  });
  ck(jg0.ok && jg0.phase === 'intro' && jg0.mode === 'menu', 'console job opens the instruction card ' + JSON.stringify(jg0));
  const begin = await center(page, '#jobgame [data-k="Enter"]'); if (begin) await td.tap(begin[0], begin[1]);
  const jg1 = await ev(() => ({ phase: __game.jobgame.phase, kind: __game.jobgame.game?.kind })); ck(jg1.phase === 'play', 'tapping Begin starts the game ' + JSON.stringify(jg1));
  if (shots) { await ev(() => { __game.jobgame.tick(1 / 30); }); await shot('touch-jobgame.png'); }
  // each test frame: press every key the game's hint() wants held / pressed now (a finger on its button), tick, lift the fingers
  const missing = new Set(); let frames = 0, presses = 0;
  for (; frames < 30 * 90; frames++) {
    const st = await ev(() => { const J = __game.jobgame; if (J.phase !== 'play' || !J.game || J.game.state !== 'play') return null;
      return J.game.hint().filter(([, d]) => d !== false).map(([c]) => { const e = document.querySelector(`#jobgame [data-k="${c}"]`), r = e?.getBoundingClientRect(); return [c, r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null]; }); });
    if (!st) break;
    const ids = []; for (const [c, p] of st) { if (!p) { missing.add(c); continue; } const id = 100 + ids.length; ids.push(id); await td.down(id, p[0], p[1]); presses++; }
    await ev(() => __game.jobgame.tick(1 / 30));
    for (const id of ids.reverse()) await td.up(id);
  }
  const jg2 = await ev(() => { const J = __game.jobgame; for (let i = 0; i < 60 && J.active; i++) J.tick(1 / 30); return { active: !!J.active, layer: __game.ui.has('jobgame'), busy: __game.duty.busy?.q || null, log: J.log.slice(-2), held: __touch.state().held }; });
  if (process.env.TOUCH_VERBOSE) console.log("mini-game", jg1.kind, frames, presses, JSON.stringify(jg2));
  ck(!missing.size, 'every hinted key has an on-screen button: missing ' + [...missing].join(','));
  ck(!jg2.active && !jg2.layer && jg2.busy && !jg2.held.length, `mini-game played to the end by touch (${frames} frames, ${presses} presses) ` + JSON.stringify(jg2));
  await ev(() => { const D = __game.duty; D.busy = null; }); await step(1);

  // ---- 5) a room job: tap Use at a site -> the close-up opens (js/hands/ui.js), a finger dragged over the work does it, the yellow Back steps away
  const rj = await ev(async () => {
    const HH = await import('/js/handhelds.js'), g = __game, G = g.G, P = g.P, w = g.world, d = w.d, D = g.duty, l = D.loops[0]; if (D.busy) D.busy = null;
    const inRoom = (r) => { for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const [cx, cz] = w.center(x, y); if (__T.open(cx, cz, 0.3)) return [cx, cz]; } return null; };
    const room = d.rooms.find(r => r.w >= 3 && r.h >= 3 && inRoom(r)); if (!room) return { err: 'no room' };
    Object.assign(l, { billet: 'cook', jtype: 'loop', label: 'Scrub and sanitise the galley', room: room.type, spot: 'console', sys: '', state: 'due', dueAt: D.t }); D.setPlace(G.shipDeck + 1, room.type);
    if (!G.kit.belt.some(b => b.id === 'mop')) G.kit.belt.push(HH.newInstance('mop', 7));   // on the belt: the first Use at a site takes it out
    const [x, z] = inRoom(room); P.x = x; P.z = z; P.vx = P.vz = 0; g.step(1 / 30, (window.__tt += 1 / 30));
    const r = g.startJob(l), run = g.sites.run; if (!run) return { err: 'no run ' + JSON.stringify(r) };
    const i = run.sites.findIndex(s => s.act !== 'fetch'); const s = run.sites[i];
    const [cx, cz] = w.center(s.tx, s.ty), o = s.prop ? __T.openSideOf(cx, cz, 1.6, 1.3) : { x: cx + 0.6, z: cz }; if (o) { P.x = o.x; P.z = o.z; P.yaw = o.yaw ?? Math.atan2(-(cx - o.x), -(cz - o.z)); } P.pitch = -0.35;
    for (let k = 0; k < 3; k++) { window.__tt += 1 / 30; g.step(1 / 30, window.__tt); }
    __touch.sync(); return { i, act: s.act, at: g.sites.at, n: run.sites.length, def: run.def.id, mode: __touch.mode };
  });
  if (ck(!rj.err && rj.i >= 0, 'room job set up ' + JSON.stringify(rj))) {
    const ub = await btn('use'); for (let k = 0; k < 2 && !(await ev(() => __game.G.hands.open)); k++) { await td.tap(ub[0], ub[1]); await step(3); } await ev(() => __touch.sync());   // the first Use takes the mop off the belt
    const up = await ev(() => { const H = __game.G.hands; return { open: H.open, act: H.step?.act, mode: __touch.mode }; });
    ck(up.open && up.mode === 'menu', 'Use at a site opens the hands-on close-up ' + JSON.stringify({ ...up, ...(await ev(() => ({ at: __game.sites.at, hint: __game.sites.hint(), inst: __game.G.kit.inst?.id, log: __game.sites.log?.slice(-4) }))) }));
    const at = (x, y) => ev(([x, y]) => { const [a, b] = __game.G.hands.K.toScreen(x, y); return [(a + 1) / 2 * innerWidth, (1 - b) / 2 * innerHeight]; }, [x, y]);
    let down = false; const plan = await ev(async () => { const { autoFinger } = await import('/js/hands/acts.js'); window.__auto = { autoFinger, h: { x: 0, y: -0.25, down: false } }; return true; });
    let prog = null; for (let k = 0; k < 150; k++) {   // a real finger following what a good worker would do
      const h = await ev(() => { const H = __game.G.hands, q = __auto; if (!H.act || H.act.done) return null; q.autoFinger(H.act, q.h, 1 / 30); return q.h; }); if (!h) break;
      const [x, y] = await at(h.x, h.y); if (h.down && !down) await td.down(6, x, y); else if (h.down) await td.move(6, x, y); else if (down) await td.up(6); down = h.down; await step(1); }
    if (down) await td.up(6); prog = await ev((i) => { const r = __game.sites.run; return r ? { p: r.sites[i].prog, done: r.sites[i].done, faults: r.faults } : { gone: true }; }, rj.i);
    ck(plan && !prog.gone && (prog.p > 0.05 || prog.done) && !prog.faults, `the finger does the work in the close-up (${rj.act}) ` + JSON.stringify(prog));
    if (shots) await shot('touch-roomjob.png');
    await ev(() => { __game.sites.cancel?.('test'); __game.duty.busy = null; });
  }

  // ---- 5b) a keypad under two thumbs: the next key goes down before the last one is up, and every digit counts; on anything you drag the first finger keeps it
  const keys = await ev(async () => { const { R: RECIPES } = await import('/js/hands/plan.js'), H = __game.G.hands, el = () => document.getElementById('hands'), send = (t, id, k) => { const [a, b] = H.K.toScreen(k[0], k[1]); el().dispatchEvent(new PointerEvent(t, { pointerId: id, pointerType: 'touch', clientX: (a + 1) / 2 * innerWidth, clientY: (1 - b) / 2 * innerHeight, bubbles: true, cancelable: true })); }, o = {};
    const mod = { id: 't', title: 'Job', dept: 'ops' }; H.desk(mod, [[RECIPES.kcode]], { seed: 2 }); H.tick(1 / 30); const T = H.act, at = [...T.code].map(c => T.keys.find(k => k[2] === c)); at.forEach((k, i) => { send('pointerdown', 70 + i, k); H.tick(1 / 30); if (i) send('pointerup', 69 + i, at[i - 1]); H.tick(1 / 30); }); send('pointerup', 70 + at.length - 1, at[at.length - 1]); o.code = T.code; o.txt = T.txt; H.close();
    H.desk(mod, [[RECIPES.dialfield]], { seed: 2 }); H.tick(1 / 30); send('pointerdown', 90, [0, 0]); H.tick(1 / 30); send('pointerdown', 91, [0.2, 0.2]); o.first = H.pid === 90; H.close(); __game.duty && (__game.duty.busy = null); return o; });
  ck(keys.txt === keys.code && keys.first, 'two thumbs on the keypad: every digit counts, a drag keeps its first finger ' + JSON.stringify(keys));
  // ---- 5c) a hold: one tap on Grab takes it and keeps it, the buttons say what they do now, the next tap lets go
  const hold = await ev(() => { const g = __game, C = g.G.combat, P = g.P, w = g.world, e = g.ents.find(e => e.kind === 'crew' && e.person); if (!e || !C) return null; const at = [P.x, P.z, P.yaw], T = (id) => document.querySelector(`[data-tc=${id}] span`).textContent; __touch.sync(); const o = { before: T('grab') + T('strike') };
    e.walk = null; e.x = P.x - Math.sin(P.yaw); e.z = P.z - Math.cos(P.yaw); e.mesh.position.x = e.x; e.mesh.position.z = e.z; g.duty && (g.duty.busy = null); __touch.press('grab', true); __touch.press('grab', false); o.kept = !!C.g; if (C.g) C.g.gs.state = 'held'; __touch.sync(); o.held = T('grab') + ',' + T('strike') + ',' + T('crouch');
    __touch.press('grab', true); __touch.press('grab', false); o.let = !C.g; __touch.sync(); o.after = T('grab') + T('strike'); [P.x, P.z, P.yaw] = at; C.reset(); return o; });
  ck(hold && hold.kept && hold.held === 'Let go,Throw,Subdue' && hold.let && hold.after === hold.before, 'one tap holds a person, the next lets go, and the buttons say so ' + JSON.stringify(hold));
  // ---- 5d) the map: the rooms of the chosen deck by name, a tap on one shows the way there
  const map = await ev(() => { const N = __game.G.nav, i = (__game.G.shipDeck + 1) % __game.G.ship.decks; N.toggleMap(true); N.selectDeck(i); const b = [...document.querySelectorAll('#nv-map .rm')], o = { n: b.length, tall: b.every(x => x.offsetHeight >= 40), name: b[0]?.querySelector('span').textContent }; b[0]?.click(); o.deck = N.pin?.deck === i; o.label = N.pin?.label; o.shut = !N.mapOpen; N.setPin(null, false); return o; });
  ck(map.n > 1 && map.tall && map.name.startsWith(map.label) && map.deck && map.shut, 'map: a room picked by name shows the way there ' + JSON.stringify(map));
  // ---- 6) Calm visuals: the overlay drops its press animation
  const calm = await ev(() => { __game.CFG.calm = true; __touch.sync(); const on = document.body.classList.contains('tc-calm'); __game.CFG.calm = false; __touch.sync(); return on && !document.body.classList.contains('tc-calm'); });
  ck(calm, 'Calm visuals toggles the calm touch styling');
  // ---- 7) phases with no world input hide the overlay (death / title screens)
  const off = await ev(() => { const G = __game.G, ph = G.phase; G.phase = 'dead'; __touch.sync(); const m = __touch.mode, act = getComputedStyle(document.getElementById('tc-act')).display; G.phase = ph; __touch.sync(); return { m, act }; });
  ck(off.m === 'off' && off.act === 'none', 'overlay hidden outside play ' + JSON.stringify(off));
  await ev(() => window.__tq?.());
}

// ---- standalone
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { createServer } = await import('node:http'), { readFile } = await import('node:fs/promises'), { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url), { chromium, devices } = require('playwright');
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.svg': 'image/svg+xml', '.ktx2': 'image/ktx2', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
  const server = createServer(async (req, res) => { try { const p = join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); const b = await readFile(p); res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' }); res.end(b); } catch { res.writeHead(404); res.end(); } }).listen(0);
  const fails = []; const fail = (m) => { fails.push(m); console.log('FAIL', m); };
  await touchTests(fail);
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const page = await browser.newPage({ ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 }); page.setDefaultTimeout(180000);
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/index.html?test=1`);   // no ?touch=1: the mobile profile's coarse pointer turns it on
    await page.waitForFunction(() => window.__game && window.__touch, null, { timeout: 180000 }); await page.evaluate(async () => { await __game.ready; await __game.warmed; });
    await touchBrowser(page, fail, { shots: process.argv.includes('--shots') ? join(ROOT, 'docs/screenshots') : null });
    for (const e of errs) fail('page error: ' + e);
  } finally { await browser.close(); server.close(); }
  console.log(fails.length ? `touch: ${fails.length} FAIL` : 'touch: OK'); process.exit(fails.length ? 1 : 0);
}
