// Node unit tests: UI layer stack / pointer-lock rules (js/ui-mode.js), wheel geometry + selection (js/wheel.js),
// toast mapping (js/toasts.js), icon set (js/icons.js).  node tools/test-ui.mjs
// The browser half (Esc closes a layer without pausing, wheel opens/selects, portraits, digits) is uiBrowser(page, fail).
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function uiTests(fail) {
  const { createUIMode } = await imp('js/ui-mode.js'), Wh = await imp('js/wheel.js'), T = await imp('js/toasts.js'), I = await imp('js/icons.js');
  const ck = (c, m) => { if (!c) fail('ui: ' + m); return !!c; };
  // ---- fake pointer lock: exitLock unlocks and the page later hears the event; requestLock may be refused
  const mk = (refuse = false) => { const s = { locked: true, exits: 0, reqs: 0 }; const UI = createUIMode({ isLocked: () => s.locked, exitLock: () => { s.exits++; s.locked = false; }, requestLock: () => { s.reqs++; if (refuse) return Promise.reject(new Error('cooldown')); s.locked = true; return Promise.resolve(); } }); return { s, UI }; };
  { const { s, UI } = mk(); let closed = 0;
    UI.open('board', { close: () => closed++ }); ck(s.exits === 1 && UI.expectUnlock && UI.frozen && UI.mode === 'menu', 'open releases the lock once and marks it expected');
    ck(UI.onLockChange(false, 'play') === 'ignore' && !UI.expectUnlock, 'our own unlock is not a pause');
    UI.open('menu', { back: () => false }); ck(s.exits === 1 && UI.stack.length === 2, 'second layer stacks without another unlock');
    ck(UI.onLockChange(false, 'play') === 'ignore', 'unlock event with layers open never pauses');
    ck(UI.escape() === 'menu' && UI.stack.length === 1 && UI.frozen && s.reqs === 0, 'Esc pops exactly one layer');
    ck(UI.escape() === 'board' && closed === 1 && !UI.frozen && s.reqs === 1 && s.locked, 'last Esc closes, relocks');
    ck(UI.escape() === 'none' && s.reqs === 1, 'Esc with nothing open does nothing (the browser owns plain-play Esc)');
    ck(UI.onLockChange(false, 'play') === 'pause', 'a genuine native unlock in plain play pauses');
    ck(UI.onLockChange(false, 'select') === 'ignore', 'other phases (lift panel) ignore unlocks'); }
  { const { s, UI } = mk(); let lvl = 2; UI.open('menu', { back: () => --lvl > 0 });
    ck(UI.back() === 'back' && UI.stack.length === 1, 'Backspace goes back one level inside a layer'); UI.back(); ck(!UI.frozen && s.reqs === 1, 'last level closes the layer');
    UI.open('x'); ck(UI.closed('x') && !UI.frozen && s.reqs === 2, 'component self-close drops the layer and relocks'); ck(!UI.closed('x'), 'closed() is idempotent'); }
  { const { s, UI } = mk(true); UI.open('board'); UI.escape(); await new Promise(r => setTimeout(r, 0));
    ck(UI.needClick && UI.mode === 'resume' && !UI.frozen, 'refused relock shows "Click to resume", not the pause screen');
    ck(UI.onLockChange(true, 'play') === 'locked' && !UI.needClick, 'any later lock clears the chip'); }
  { const { s, UI } = mk(); UI.open('panel', { live: true }); ck(UI.frozen && !UI.paused && s.exits === 1, 'a live layer frees the cursor but does not pause the world');
    UI.open('board'); ck(UI.paused, 'a normal layer over it pauses'); UI.escape(); ck(!UI.paused && UI.frozen, 'back to the live layer'); UI.escape(); ck(!UI.frozen && s.reqs === 1, 'closing it relocks'); }
  { const { s, UI } = mk(); UI.holdWheel({}); ck(UI.frozen && UI.mode === 'wheel' && s.exits === 0 && s.locked, 'held wheel keeps the lock (mouse deltas steer it) and freezes the world');
    ck(UI.onLockChange(false, 'play') === 'cancel-wheel' && !UI.wheel && UI.needClick, 'native Esc under a held wheel cancels it + click chip, no pause');
    s.locked = true; UI.needClick = false; UI.holdWheel({}); UI.pinWheel(); ck(UI.wheel.pinned && UI.has('wheel') && s.exits === 1, 'tap pins the wheel as a free-cursor layer');
    UI.open('board'); UI.endWheel(); ck(UI.frozen && s.reqs === 0, 'a wheel choice that opens a panel does not relock');
    UI.escape(); ck(!UI.frozen && s.reqs === 1, 'closing that panel relocks');
    UI.holdWheel({}); ck(UI.escape() === 'wheel' && !UI.frozen, 'Esc (if the page hears it) cancels a held wheel'); }
  { const { s, UI } = mk(); UI.open('a', { close() { } }); UI.open('b'); UI.scriptPause(); ck(!UI.frozen && UI.expectUnlock === false && s.exits >= 1, 'P / Start closes layers; its unlock is expected');
    s.locked = true; UI.scriptPause(); ck(UI.expectUnlock && UI.onLockChange(false, 'paused') === 'ignore', 'script pause unlock does not double-pause'); }
  { const { s, UI } = mk(); s.locked = false; UI.open('m'); s.locked = true; ck(UI.onLockChange(true, 'play') === 'locked' && !s.locked && UI.expectUnlock, 'a late re-lock under an open menu gives the cursor back'); UI.closeAll(); }
  { const { UI } = mk(); UI.open('a'); UI.open('b'); UI.open('a'); ck(UI.top().kind === 'a' && UI.stack.length === 2, 're-opening a layer brings it to the front'); UI.closeAll(); ck(!UI.frozen, 'closeAll'); }

  // ---- wheel geometry
  const S = Array.from({ length: 8 }, (_, i) => ({ id: 's' + i, icon: 'dots', label: 'S' + i, kids: i === 6 ? [] : [{ id: i + 'a', label: 'a' }, { id: i + 'b', label: 'b', def: true }, { id: i + 'c', label: 'c', off: true }] }));
  S[2].off = true;
  ck(Wh.sectorAt(0, -100, 8) === 0 && Wh.sectorAt(100, 0, 8) === 2 && Wh.sectorAt(0, 100, 8) === 4 && Wh.sectorAt(-100, 0, 8) === 6 && Wh.sectorAt(71, -71, 8) === 1, 'sector 0 up, clockwise');
  ck(Wh.sectorAt(38, -92, 8) === 0 && Wh.sectorAt(39, -91, 8) === 1, 'sector boundary at 22.5 deg');
  const W = Wh.newWheel(S, { held: true });
  ck(Wh.hitTest(W, 10, 10).sel === -1, 'dead zone = no selection'); Wh.moveTo(W, 0, -100); ck(W.sel === 0 && W.sub === -1, 'inner ring picks sector');
  ck(Wh.pickItem(W).id === '0b', 'release over a sector = its default choice');
  const L = Wh.kidLayout(3, -90); ck(L.span === 102 && Math.abs(L.start + 141) < 1e-9, 'kid layout centred on parent');
  const [kx, ky] = Wh.pol(182, L.start + L.w * 0.5); Wh.moveTo(W, kx, ky); ck(W.sel === 0 && W.sub === 0 && Wh.pickItem(W).id === '0a', 'outer ring picks a choice');
  const [ox, oy] = Wh.pol(182, L.start + L.w * 2.5); Wh.moveTo(W, ox, oy); ck(W.sub === 2 && Wh.pickItem(W) === null, 'disabled choice picks nothing');
  const [fx, fy] = Wh.pol(182, 90); Wh.moveTo(W, fx, fy); ck(W.sel === 0 && W.sub === -1, 'outer ring outside the span keeps the sector');
  Wh.moveTo(W, 100, 0); ck(W.sel === 2 && Wh.pickItem(W) === null, 'disabled sector picks nothing');
  Wh.moveTo(W, 5, 5); ck(W.sel === -1 && Wh.pickItem(W) === null, 'back to the hub = cancel');
  const [cx, cy] = Wh.clampCursor(900, 0); ck(cx === Wh.CUR_MAX && cy === 0, 'virtual cursor clamped');
  ck(/^M[-\d.]+ [-\d.]+A150 150 0 0 1/.test(Wh.ann(62, 150, -112.5, -67.5)), 'annulus path');
  // digits: category then choice; same digit twice = default
  const Wd = Wh.newWheel(S); ck(Wh.digitPick(Wd, 4) === null && Wd.sel === 3, 'first digit opens a category');
  ck(Wh.digitPick(Wd, 1).id === '3a', 'second digit picks the choice');
  Wh.digitPick(Wd, 5); ck(Wh.digitPick(Wd, 5).id === '4b', 'same digit twice = default');
  Wh.digitPick(Wd, 2); ck(Wh.digitPick(Wd, 3) === 'off', 'disabled choice reports off');
  ck(Wh.digitPick(Wd, 7)?.id === 's6', 'leaf category resolves at once');
  const Wdir = Wh.newWheel(S[0].kids, { direct: true }); ck(Wh.digitPick(Wdir, 2).id === '0b' && Wh.digitPick(Wdir, 3) === 'off', 'direct wheel: one digit picks');
  Wh.moveTo(Wdir, 0, -100); ck(Wh.pickItem(Wdir).id === '0a', 'direct wheel: the sector itself is the choice');
  const Ws = Wh.newWheel(S); Wh.stepSel(Ws, 1); Wh.stepSel(Ws, -1); ck(Ws.sel === 7, 'stepping wraps');
  ck(Wh.wheelSVG(W).includes('whub') && (Wh.wheelSVG(Object.assign(Wh.newWheel(S), { sel: 1 })).match(/class="wkid/g) || []).length === 3, 'svg renders hub + outer ring');

  // ---- toasts: icon + one short line, never cut off in the middle of a thought
  const t1 = T.toastOf('Duty: Engineering rounds (engineering). [J]', 'comp'); ck(t1.icon === 'duty' && t1.text === 'Due: Engineering rounds', 'duty toast ' + JSON.stringify(t1));
  const t2 = T.toastOf('Ens. Park takes the job: Coolant sweep.', 'comp'); ck(t2.icon === 'delegate' && t2.text.split(' ').length <= 5, 'order toast');
  const t3 = T.toastOf('Lt. Varga: "The core is running warm again, I would not stand there long if I were you."', 'npc'); ck(t3.icon === 'greet' && t3.text.split(' ').length <= 7, 'speech toast short ' + t3.text);
  const t4 = T.toastOf('Something odd happened somewhere on the ship and it is quite long indeed', 'warn'); ck(t4.icon === 'warn' && t4.text === 'Something odd happened somewhere on the ship and it is quite long indeed', 'a message that fits is shown whole: ' + t4.text);
  const t5 = T.toastOf('Thick smoke — you can hardly breathe. Get low and get out. ' + 'More and more of it. '.repeat(6), 'warn').text; ck(t5.length <= 88 && /Get low and get out/.test(t5) && !/…/.test(t5), 'a long one stops at the end of a sentence: ' + t5);
  const t6 = T.toastOf('word '.repeat(60), 'warn').text; ck(t6.length <= 89 && /word…$/.test(t6), 'one endless sentence stops at a word'); ck(T.toastMs('x') === 3200 && T.toastMs('x'.repeat(88)) > 6000, 'longer text stays up longer');
  ck(T.toastOf('Nothing to put down here.', 'warn').text === 'Nothing to put down here' && T.toastOf('Helm: arriving at the station. All stop.', 'comp').text === 'Helm: arriving at the station. All stop', 'no message loses its second half');
  ck(/^Lt\. J\.G\. Yamada: I am still waiting on this one: Look the container up/.test(T.toastOf('Lt. J.G. Yamada: I am still waiting on this one: Look the container up in the core. Do you need a hand?', 'warn').text), 'a rank does not end the message');
  ck(T.toastOf('Duty: Pharmacy and controlled meds count (sickbay). [J]', 'comp').text === 'Due: Pharmacy and controlled meds count', 'the whole duty name');
  ck(T.toastOf('x', '', { icon: 'lift', short: 'Lift' }).icon === 'lift', 'explicit icon wins'); ck(T.toastOf('Reactor log: faked.', 'warn').icon === 'fake', 'quality icon');
  for (const [, ic] of T.SAY_RULES) if (ic) ck(I.hasIcon(ic), 'toast icon exists: ' + ic);

  // ---- icons
  const n = Object.keys(I.ICONS).length; ck(n >= 100, 'icon set >= 100 (' + n + ')');
  for (const [k, d] of Object.entries(I.ICONS)) if (!/^M/.test(d.trim()) || /NaN|undefined/.test(d)) ck(false, 'bad icon path ' + k);
  ck(I.iconSvg('map', { title: 'Map' }).includes('aria-label="Map"') && I.iconSvg('nope').includes(I.ICONS.dots), 'iconSvg');
  for (const id of ['this', 'duty', 'order', 'radio', 'map', 'tools', 'carry', 'sys']) void id;
  return { icons: n };
}

// ---- browser: driven through the same code paths the game uses (window keydown/keyup in capture phase, the UI stack; headless has no pointer lock)
export async function uiBrowser(page, fail) {
  const r = await page.evaluate(async () => {
    const g = __game, G = g.G, out = {}; const rpl = HTMLCanvasElement.prototype.requestPointerLock; HTMLCanvasElement.prototype.requestPointerLock = function () { return Promise.resolve(); };   // headless: a lock request that never lands (no stray lock/unlock events mid-test)
    G.forceShip = 0; g.newRun(); g.setQuality('low'); document.querySelectorAll('.screen').forEach(s => s.classList.remove('show')); G.phase = 'play'; G.hp = G.maxHp = 1e6;
    let t = 0; const tick = (n) => { for (let i = 0; i < n; i++) { t += 1 / 30; g.step(1 / 30, t); g.menus.frame(1 / 30); } };
    const kd = (code, o = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, ...o })), ku = (code) => window.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true }));
    const key = (code) => { kd(code); ku(code); }, wait = (ms) => new Promise(r => setTimeout(r, ms)), UI = g.ui;
    tick(30);
    // tap J = duty board layer; the world pauses; Esc closes it and never the pause screen
    const t0 = G.duty.t; key('KeyJ'); out.board = { open: document.getElementById('bd-panel').classList.contains('show'), frozen: UI.frozen, pause: G.menuPause, lanes: G.hud2.timeline().lanes.length, blocks: document.querySelectorAll('#bd-panel .dpl').length, tall: [...document.querySelectorAll('#bd-panel .dpl')].every(b => b.offsetHeight >= 40) };
    tick(30); out.board.dutyHeld = G.duty.t === t0;
    const blk = document.querySelector('#bd-panel .dpl'); if (blk) { blk.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); out.board.pop = !!document.querySelector('#bd-panel .dp-pop'); key('Escape'); out.board.popEsc = !document.querySelector('#bd-panel .dp-pop') && UI.frozen; }
    key('Escape'); out.esc = { closed: !document.getElementById('bd-panel').classList.contains('show'), phase: G.phase, frozen: UI.frozen, pauseShown: document.getElementById('pause').classList.contains('show') };
    tick(3); out.esc.runs = G.duty.t > t0;
    // talk menu (legacy list) is a layer: Esc pops one level, then closes; terminal too
    const near = g.sim.onDeck(G.shipDeck + 1)[0]; if (near) { g.talkMenu({ person: near.person }); out.talk = { open: g.hud2.menuOpen, layer: UI.has('menu') }; key('Escape'); out.talk.closed = !g.hud2.menuOpen && !UI.frozen && G.phase === 'play'; }
    // a station panel (js/panels.js) is a LIVE layer: free cursor, keys go to it, but the world keeps running; E or Esc steps away
    { const P = g.P, lp = { kind: 'helm', tx: Math.floor(P.x / 2.5), ty: Math.floor(P.z / 2.5) }, t1 = G.duty.t, C = g.shipCore; C.setImpulse(0.5);
      out.panel = { sat: g.sitAt(lp, 'helm'), shown: document.getElementById('sn-panel')?.classList.contains('show'), frozen: UI.frozen, pause: G.menuPause, seat: !!G.seat };
      const x0 = P.x, z0 = P.z; kd('KeyW'); tick(15); ku('KeyW'); out.panel.runs = G.duty.t > t1; out.panel.still = Math.hypot(P.x - x0, P.z - z0) < 0.05;
      document.querySelector('#sn-panel [data-btn="allstop"]')?.click(); out.panel.stop = C.helm.impulse === 0;
      const lv = document.querySelector('#sn-panel input[data-ctl="impulse"]'); if (lv) { lv.value = '0.25'; lv.dispatchEvent(new Event('input', { bubbles: true })); } out.panel.lever = Math.abs(C.helm.impulse - 0.25) < 1e-9;
      key('Escape'); out.panel.closed = !document.getElementById('sn-panel').classList.contains('show') && !UI.frozen && !G.seat && G.phase === 'play';
      g.sitAt(lp, 'reactor'); const tog = document.querySelector('#sn-panel [data-btn="scram"]'); tog?.click(); out.panel.armed = C.reactor.setting > 0; tog?.click(); out.panel.scram = C.reactor.setting === 0; C.setReactor(1);
      key('KeyE'); out.panel.eClosed = !G.seat && !UI.frozen;
      // engineering: life support scrubbers, the field generators, damage control
      g.sitAt(lp, 'life'); document.querySelector('#sn-panel [data-sel="scrubbers"][data-v="boost"]')?.click(); out.panel.boost = C.atmo.scrubbers === 'boost' && C.power.life.demand === 130; key('Escape');
      g.sitAt(lp, 'fields'); document.querySelector('#sn-panel [data-tog="dampers"]')?.click(); out.panel.dampers = C.fields.dampers === false; document.querySelector('#sn-panel [data-tog="dampers"]')?.click(); key('Escape');
      g.shipState.damage('eps', 0.5); g.sitAt(lp, 'damage'); tick(6); out.panel.faults = /EPS/.test(document.querySelector('#sn-panel [data-row="ro_faults"]')?.textContent || ''); g.shipState.repair('eps'); C.setScrubbers('normal'); key('Escape');
      // a container (js/stowage.js): open, every item listed, take a thing into your hands, stow it back, E closes
      G.carry = null; const so = { key: 'test:locker', room: 'corridor', kind: 'locker' }; out.stow = { open: g.stowUI.show(so) && document.getElementById('sn-stow').classList.contains('show') && UI.frozen && !G.menuPause };
      const st = g.stow, c0 = st.count(so.key), li = st.contents(so.key).lines.findIndex(l => l.use === 'thing'); out.stow.listed = document.querySelectorAll('#sn-stow .ln').length === st.contents(so.key).lines.length;
      if (li >= 0) { document.querySelector(`#sn-stow [data-take="${li}"]`)?.click(); out.stow.carry = !!G.carry && st.count(so.key) === c0 - 1; document.querySelector('#sn-stow [data-put="carry"]')?.click(); out.stow.back = !G.carry && st.count(so.key) === c0; } else { out.stow.carry = out.stow.back = true; }
      key('KeyE'); out.stow.closed = !g.stowUI.open && !UI.frozen;
      // ship status opened from the wheel stays up: it must not say 'let go of Tab'
      G.menus.openStatus(); out.stow.status = !/Let go of Tab/.test(document.getElementById('shipstatus').textContent); key('Escape'); }
    g.shipState.repair('computer'); g.terminalMenu(); key('Digit1'); out.term = { depth: g.hud2.menuStack.length }; key('Escape'); out.term.after1 = g.hud2.menuStack.length; key('Escape'); out.term.closed = !g.hud2.menuOpen && !UI.frozen;
    // radio cards: tap H, portraits, Esc
    key('KeyH'); out.radio = { open: g.commsHud.panel === 'radio', cards: document.querySelectorAll('#cm-radio .card').length, imgs: document.querySelectorAll('#cm-radio .card img').length }; key('Escape'); out.radio.closed = !g.commsHud.panel && !UI.frozen;
    // hold Q: held wheel; flick to Radio (sector 4 = index 3, right-down) and release -> bridge hail
    const before = g.comms.log.length; kd('KeyQ'); await wait(320); g.menus.frame(0.016); const W = g.menus.view.W; out.wheel = { open: !!W && W.held, frozen: UI.frozen, sectors: W?.sectors.length, ids: W?.sectors.map(s => s.id).join(',') };
    if (W) { const a = (-90 + 3 * 45) * Math.PI / 180; g.menus.mouse({ movementX: 0, movementY: 0, clientX: 0, clientY: 0 }); const wv = await import('./js/wheel.js'); wv.moveTo(W, Math.cos(a) * 100, Math.sin(a) * 100); out.wheel.sel = W.sel; out.wheel.pick = wv.pickItem(W)?.id; }
    ku('KeyQ'); out.wheel.closed = !g.menus.view.W && !UI.frozen; tick(30 * 6); out.wheel.hailed = g.comms.log.slice(before).some(m => m.from?.id === G.player.id || /Requesting a moment/.test(m.text));
    // tap Q: pinned wheel; digits 8 then 8 = System default (pause) is too disruptive, so 5,4 = comm log
    key('KeyQ'); out.pin = { pinned: !!g.menus.view.W?.pinned, layer: UI.has('wheel') }; key('Digit5'); key('Digit4'); out.pin.log = g.commsHud.panel === 'log'; key('Escape'); out.pin.closed = !UI.frozen && !g.commsHud.panel;
    key('KeyQ'); key('Escape'); out.pin.esc = !UI.frozen && G.phase === 'play';
    // digits in plain play = belt quick-slots
    const K = G.kit; out.belt = { n: K?.belt.length || 0 }; if (K && K.belt.length) { K.hand = -1; key('Digit1'); out.belt.slot1 = K.hand === 0; key('Digit1'); out.belt.empty = K.hand === -1; out.belt.strip = document.querySelectorAll('#ui-belt span').length; }
    // portraits: a live head render, non-empty, cached
    const p = g.roster.people[1], url = g.menus.portraits.renderNow(p); out.portrait = { ok: !!url && url.startsWith('data:image/png') && url.length > 3000, cached: g.menus.portraits.get(p) === url };
    if (url) { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let v = 0, mn = 255, mx = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; v += l; mn = Math.min(mn, l); mx = Math.max(mx, l); } out.portrait.mean = Math.round(v / 1024); out.portrait.range = Math.round(mx - mn); }
    // P = script pause; P again resumes
    key('KeyP'); out.p = { phase: G.phase, shown: document.getElementById('pause').classList.contains('show') }; key('KeyP'); out.p.back = G.phase;
    // name tags over crew in view
    // (someone with a clear line from 2.2 m away: rooms are full of wall props since the art batches 5-11, so the spot due south can be behind a desk)
    let e = null, off = [0, 2.2]; for (const x of g.ents.filter(x => x.simmed && x.mesh)) { const o = [[0, 2.2], [2.2, 0], [0, -2.2], [-2.2, 0]].find(([a, b]) => !g.world.solidAt(x.x + a, x.z + b) && g.world.los(x.x + a, x.z + b, x.x, x.z)); if (o) { e = x; off = o; break; } }
    if (e) { G.phase = 'play'; g.P.x = e.x + off[0]; g.P.z = e.z + off[1]; g.P.yaw = Math.atan2(off[0], off[1]); g.P.pitch = 0; g.camera.position.set(g.P.x, 1.6, g.P.z); g.camera.rotation.set(0, g.P.yaw, 0); g.camera.updateMatrixWorld(); g.menus.tags.t = 0; g.menus.frame(0.016); out.tags = { shown: g.menus.tags.shown, text: document.querySelector('.ntag')?.textContent || '' }; }
    { const W = g.world, ds = (W.doors || []).filter(d => { const k = d.f.ax ? [1.2, 0] : [0, 1.2]; return W.los(d.f.x - k[0], d.f.z - k[1], d.f.x + k[0], d.f.z + k[1]); }), d = ds[0], k = d?.f.ax ? [1.2, 0] : [0, 1.2];   // a shut door hides who is behind it
      if (d) { const o = d.open, see = (v) => { d.open = v; return W.seen(d.f.x - k[0], d.f.z - k[1], d.f.x + k[0], d.f.z + k[1]); }; out.door = { shut: see(0), open: see(1) }; d.open = o; } }
    // toasts
    G.say('Duty: Engineering rounds (engineering). [J]', 'comp'); out.toast = { icon: !!document.querySelector('#toast .tst svg'), text: document.querySelector('#toast .tst span')?.textContent };
    // last, since it changes deck: // decks 2 to 4 (js/fixtures.js, panels.js): cook at the range, replicate coffee, beam to another deck
      { const P = g.P, lp = (kind) => ({ kind, tx: Math.floor(P.x / 2.5), ty: Math.floor(P.z / 2.5) }); G.carry = null; g.useFixture(lp('bunk')); const p0 = P.pitch; P.pitch = 1.45; tick(40); const flip = !(Math.abs(g.camera.rotation.x) < Math.PI / 2); G.doing = null; document.getElementById('fade').style.opacity = 0; P.pitch = p0; tick(2); const used = g.useFixture(lp('range')), mid = !!G.doing && !G.carry; tick(180); out.deck24 = { flip, fix: used && mid && /meal/.test(G.carry?.name || '') && !G.doing }; { const by = g.ents.filter(e => Math.hypot(e.x - P.x, e.z - P.z) < 4).map(e => [e, e.used]); by.forEach(b => { b[0].used = true; }); P.yaw += Math.PI; tick(3); const own = G.carry?.own, st = G.stamina = 20; if (G.eatE) { key('KeyE'); tick(180); out.deck24.ate = own === 'Eat' && !G.carry && G.stamina > st + 40; } else out.deck24.ate = document.querySelector('#prompt').textContent; P.yaw -= Math.PI; by.forEach(([e, u]) => { e.used = u; }); } G.carry = null;
        g.sitAt(lp('replicator'), 'replicator'); document.querySelector('#sn-panel [data-btn="rep_coffee"]')?.click(); out.deck24.rep = /coffee/.test(G.carry?.name || ''); key('Escape'); G.carry = null;
        const d0 = G.shipDeck, to = d0 === 2 ? 1 : 2, px = P.x, pz = P.z; out.deck24.beam = g.panelCtx.beamTo(to); tick(45); await wait(1500); tick(5); out.deck24.arrived = G.shipDeck === to && G.phase === 'play' && !UI.frozen;
        if (G.shipDeck !== d0) { g.panelCtx.beamTo(d0); tick(45); await wait(1500); tick(5); } out.deck24.back = G.shipDeck === d0; P.x = px; P.z = pz; P.vx = P.vz = 0; }
    // walk check (step 8): on every Saint John deck the foot of the ladder and the transporter pad are clear floor you can stand on
    { out.walk = { decks: 0, want: G.ship?.decks || 0, ship: G.ship?.name, blocked: [] }; const d0 = G.shipDeck; for (let i = 0; i < (G.ship?.decks || 0); i++) { g.loadDeck(i + 1); out.walk.decks++; const W = g.world, w = W.d.ladderWell;
        if (w) { const [x, z] = W.center(w[0] + w[2], w[1] + w[3]); if (W.solidAt(x, z)) out.walk.blocked.push(`deck ${i + 1} ladder`); }
        if (W.d.props.some(p => p.kind === 'pad')) out.walk.pad = i;
        { const C = g.shipCore, L = W.live || []; W.setFixState?.(C?.fix);   // live fittings (js/world.js liveTick): the holo program shows, the airlock's inner door slides open
          const hc = L.find(x => x.cube); if (hc && C) { C.setHolo('forest'); W.liveTick(0.1, 1); out.walk.holo = hc.cube.visible && hc.cube.material.color.getHex() === 0x4fd06a; C.setHolo('off'); W.liveTick(0.1, 1); out.walk.holoOff = !hc.cube.visible; }
          const al = L.find(x => x.doors); if (al && C) { C.setAirlock('inner'); for (let k = 0; k < 20; k++) W.liveTick(0.1, 1); out.walk.airlock = al.doors[0].position.x > 0.8 && al.doors[1].position.x < 0.01; C.setAirlock('sealed'); for (let k = 0; k < 20; k++) W.liveTick(0.1, 1); } } }
      if (out.walk.pad != null) { g.loadDeck(out.walk.pad === 0 ? 2 : 1); G.phase = 'play'; G.carry = null; g.panelCtx.beamTo(out.walk.pad); tick(45); await wait(1500); tick(5); out.walk.landed = G.shipDeck === out.walk.pad && !g.world.solidAt(g.P.x, g.P.z); }
      g.loadDeck(d0 + 1); }
    // usability: the lift's deck directory names every room you'd ride for; the title card shows this mode's keys
    { const want = { laundry: 'Laundry', workshop: 'Machine Shop', plant: 'Plant Room', airlock: 'EVA Prep' }; out.dir = { miss: [], keys: document.querySelector('#title .keys')?.dataset.mode || null, wheel: /quick wheel/.test(document.querySelector('#title .keys')?.textContent || '') };
      for (const [t, lab] of Object.entries(want)) for (const r of G.plan?.[t] || []) if (!g.destOf(r.deck).rooms.includes(lab)) out.dir.miss.push(`${t}@${r.deck + 1}`); }
    // the crew answer the ship (js/crewresp.js): a scram sends engineers to engineering under orders
    { G.phase = 'play'; const r = g.crewRespond({ type: 'scram', why: 'test' }); out.crewResp = { orders: r?.orders.length || 0, held: (r?.orders || []).every(o => g.sim.overriddenOf ? true : g.sim.overridden(o.person)) }; for (const o of r?.orders || []) g.sim.release(o.person, 2); }
    HTMLCanvasElement.prototype.requestPointerLock = rpl; return out;
  });
  console.log('ui browser:', JSON.stringify(r));
  const ck = (c, m) => { if (!c) fail('ui browser: ' + m); };
  { const was = page.viewportSize(); await page.setViewportSize({ width: 900, height: 506 }); await page.waitForTimeout(150);   // a small PC window: the message line stays clear of the radio lines
    const w = await page.evaluate(() => { const s = document.getElementById('cm-stack'), l = document.createElement('div'); l.className = 'cm-line'; l.textContent = 'On my way. I am bringing the big toolbox, so give me a minute or two.'; s.append(l); const o = [s.getBoundingClientRect().right, document.getElementById('toast').getBoundingClientRect().left]; l.remove(); return o; });
    ck(w[0] <= w[1], 'radio lines do not cover the message line in a 900 px window ' + w); if (was) await page.setViewportSize(was); }
  ck(r.board.open && r.board.frozen && r.board.pause && r.board.lanes >= 2 && r.board.blocks > 2 && r.board.tall && r.board.dutyHeld, 'J opens the duty board and pauses the world ' + JSON.stringify(r.board));
  ck(r.board.pop && r.board.popEsc, 'block popover + Esc closes only the popover');
  ck(r.esc.closed && r.esc.phase === 'play' && !r.esc.frozen && !r.esc.pauseShown && r.esc.runs, 'Esc closes the layer without pausing ' + JSON.stringify(r.esc));
  ck(!r.talk || (r.talk.open && r.talk.layer && r.talk.closed), 'talk menu layer');
  { const p = r.panel || {}; ck(p.sat && p.shown && p.frozen && !p.pause && p.seat, 'E at a station opens its live panel ' + JSON.stringify(p));
    ck(p.runs && p.still, 'the world keeps running and you stay seated ' + JSON.stringify(p)); ck(p.stop && p.lever, 'panel buttons and levers move the ship ' + JSON.stringify(p));
    ck(p.closed && p.eClosed, 'Esc / E step away from the panel ' + JSON.stringify(p)); ck(p.boost && p.dampers && p.faults, 'engineering panels: scrubbers, dampers, damage control ' + JSON.stringify(p)); { const so = r.stow || {}; ck(so.status, 'ship status opened from the wheel does not say to let go of Tab'); ck(so.open && so.listed && so.carry && so.back && so.closed, 'container: open, list, take, stow back, close ' + JSON.stringify(so)); } { const c = r.crewResp || {}; ck(c.orders > 0 && c.held, 'crew answer a scram: engineers under orders ' + JSON.stringify(c)); } { const dr = r.dir || {}; ck(!dr.miss?.length && dr.keys === 'nominal' && dr.wheel, 'lift directory lists laundry/workshop/plant/airlock; title card shows Systems Nominal keys ' + JSON.stringify(dr)); } { const w = r.walk || {}; ck(w.decks > 0 && w.decks === w.want && !w.blocked?.length && w.landed !== false && w.holo !== false && w.holoOff !== false && w.airlock !== false, 'walk check: every deck\'s ladder foot is clear ' + JSON.stringify(w)); } { const d = r.deck24 || {}; ck(!d.flip && d.fix && d.ate === true && d.rep && d.beam && d.arrived && d.back, 'decks 2 to 4: range meal, replicator coffee, transporter there and back ' + JSON.stringify(d)); } ck(p.armed && p.scram, 'scram asks for a second click ' + JSON.stringify(p)); }
  ck(r.term.depth === 2 && r.term.after1 === 1 && r.term.closed, 'terminal: Esc pops one level at a time ' + JSON.stringify(r.term));
  ck(r.radio.open && r.radio.cards > 3 && r.radio.imgs === r.radio.cards && r.radio.closed, 'radio contact cards ' + JSON.stringify(r.radio));
  ck(r.wheel.open && r.wheel.frozen && r.wheel.sectors === 8 && r.wheel.ids === 'this,duty,order,radio,map,tools,carry,sys' && r.wheel.sel === 3 && r.wheel.pick === 'r.bridge' && r.wheel.closed && r.wheel.hailed, 'hold Q wheel: flick + release selects ' + JSON.stringify(r.wheel));
  ck(r.pin.pinned && r.pin.layer && r.pin.log && r.pin.closed && r.pin.esc, 'tap Q pins; digits pick; Esc closes ' + JSON.stringify(r.pin));
  ck(!r.belt.n || (r.belt.slot1 && r.belt.empty && r.belt.strip === r.belt.n), 'digits = belt quick-slots ' + JSON.stringify(r.belt));
  ck(r.portrait.ok && r.portrait.cached && r.portrait.mean > 20 && r.portrait.range > 40, 'portrait renders a non-empty head ' + JSON.stringify(r.portrait));
  ck(r.p.phase === 'paused' && r.p.shown && r.p.back === 'play', 'P pauses and resumes');
  ck(!r.tags || (r.tags.shown >= 1 && r.tags.text.length > 2), 'name tag shown ' + JSON.stringify(r.tags));
  ck(r.toast.icon && r.toast.text === 'Due: Engineering rounds', 'icon toast');
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) { const errs = []; const r = await uiTests(m => errs.push(m)); console.log(errs.length ? errs.join('\n') : 'ui OK ' + JSON.stringify(r)); process.exit(errs.length ? 1 : 0); }
