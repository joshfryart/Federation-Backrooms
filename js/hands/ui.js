// The hands-on close-up (docs/hands.md): press E / Use at a marked site and you are looking at the work itself, with the tool in your hands. Your finger or the
// mouse IS the hand: drag to sweep, haul, wipe, turn; press to push. Arrow keys / WASD + E or Space do the same (and so does a gamepad).
//   const H = new Hands({ G, P, CFG, sound, caption, paint(roomType), store })     G.hands = H
//   H.start(run, site, { room, done() })   open at a site of a js/hands/run.js run     H.close()     H.open     H.tick(dt)     H.render(renderer)
// The world keeps running behind it (js/ui-mode.js live layer): a call, an alert or a crewmate at the door still happens. Esc / Back steps away; what you did stays done.
import { autoStep, make } from './acts.js';
import { R as RECIPES } from './plan.js';
import { Stage } from './stage.js';
import { show } from './views.js';
import { handsRun } from './run.js';
import { setInkHeight } from '../ink.js';

const CSS = `#hands{position:fixed;inset:0;z-index:19;display:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:none;color:#fff;font:600 1rem/1.25 var(--f-d,Arial,sans-serif)}#hands.on{display:block}#hands.off{display:none}
body.hands-on>:not(#view):not(#hands):not(#tc):not(.screen):not(#fade):not(#danger):not(#caps):not(#ws-result):not(#padhint):not(script):not(style){visibility:hidden!important}body.hands-on #caps{z-index:20;bottom:6%!important}
#hands .hw-top{position:absolute;left:50%;top:calc(.7rem + env(safe-area-inset-top));transform:translateX(-50%);width:min(34rem,calc(100vw - 1.4rem));box-sizing:border-box;padding:.55rem 1.1rem .6rem;text-align:center;pointer-events:none;color:var(--cink,#1a1420);background:#f6e9cb;border:3px solid #120a18;border-radius:.9rem}
#hands .hw-j{font:700 .92rem/1.1 var(--f-d,Arial);opacity:.75;margin-bottom:.22rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#hands .hw-j:empty{display:none}
#hands .hw-n{font:800 1rem/1 var(--f-t,Impact);letter-spacing:.05em;text-transform:uppercase;color:#a8481a;display:flex;gap:.5rem;justify-content:center;align-items:center}
#hands .hw-n i{width:.62rem;height:.62rem;border-radius:50%;border:2px solid #120a18;box-sizing:border-box;background:#fff}#hands .hw-n i.d{background:#2fa85a}#hands .hw-n i.c{background:#ffd43a;width:1.5rem;border-radius:.4rem}
#hands .hw-s{font:700 1.3rem/1.15 var(--f-d,Arial);margin-top:.25rem;min-height:1.15em;text-wrap:balance}
#hands .hw-b{height:.42rem;margin-top:.4rem;border:2px solid #120a18;border-radius:.3rem;background:#d8c8a4;overflow:hidden}#hands .hw-b b{display:block;height:100%;width:0;background:#2fa85a}
#hands .hw-h{display:none;margin:.4rem -.4rem 0;padding:.15rem .5rem;border-radius:.4rem;background:#c02818;color:#fff;font:700 1.05rem/1.2 var(--f-d,Arial)}#hands .hw-h.on{display:block}
#hands .hw-f{position:absolute;left:50%;bottom:calc(1rem + env(safe-area-inset-bottom));transform:translateX(-50%);max-width:min(30rem,88vw);padding:.5rem 1rem;background:#c02818;border:3px solid #120a18;border-radius:.8rem;font-weight:700;font-size:1.1rem;text-align:center;display:none;pointer-events:none}#hands .hw-f.on{display:block}
#hands .hw-x{position:absolute;left:calc(.7rem + env(safe-area-inset-left));bottom:calc(.8rem + env(safe-area-inset-bottom));min-height:2.9rem;padding:.4rem 1rem;border:3px solid #120a18;border-radius:.8rem;background:#2c3450;color:#fff;font:700 1.05rem var(--f-d,Arial);cursor:pointer}
#hands .hw-ok{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-7deg) scale(.6);opacity:0;padding:.2rem 1.6rem;background:#2fa85a;border:4px solid #120a18;border-radius:1rem;font:800 3rem/1.1 var(--f-t,Impact);letter-spacing:.05em;pointer-events:none;transition:opacity .12s,transform .18s cubic-bezier(.2,1.8,.5,1)}#hands .hw-ok.on{opacity:1;transform:translate(-50%,-50%) rotate(-7deg) scale(1)}
#hands .hw-g{position:absolute;left:0;top:0;width:3.4rem;height:3.4rem;margin:-1.7rem 0 0 -1.7rem;border-radius:50%;border:4px solid #ffe14a;background:rgba(255,225,74,.18);box-shadow:0 0 0 3px #120a18;box-sizing:border-box;pointer-events:none;display:none}#hands .hw-g.on{display:block}#hands .hw-g.dn{background:rgba(255,225,74,.75);scale:.72}
#hands .hw-g::after{content:'Like this';position:absolute;left:50%;top:115%;transform:translateX(-50%);white-space:nowrap;background:#120a18;color:#ffe14a;font:700 .95rem var(--f-d,Arial);padding:.05rem .5rem;border-radius:.4rem}
#hands .hw-w{position:absolute;inset:0;background:#0b0d14;opacity:0;pointer-events:none;transition:opacity .16s}#hands .hw-w.on{opacity:1;transition:none}
@media (max-height:480px){#hands .hw-top{left:calc(.7rem + env(safe-area-inset-left));transform:none;width:15.5rem;text-align:left}#hands .hw-n{justify-content:flex-start;flex-wrap:wrap}#hands .hw-s{font-size:1.15rem}}
#hands .hw-k{position:absolute;right:1rem;bottom:1rem;padding:.35rem .8rem;border-radius:.6rem;background:rgba(18,10,24,.82);color:#ffe8c4;font:700 1rem/1.3 var(--f-d,Arial);pointer-events:none}#hands .hw-k:empty,#hands.tch .hw-x,#hands.tch .hw-k{display:none}@media (max-height:480px){body.hands-on #tc-back{right:auto!important;left:calc(.7rem + env(safe-area-inset-left))!important}}`;
const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] }, GRIP = ['KeyE', 'Space', 'Enter'], SLOW = ['ShiftLeft', 'ShiftRight'];

export class Hands {
  constructor(o) { Object.assign(this, o); this.run = null; this.K = null; this.q = { x: 0, y: -0.3, down: false }; this.keys = new Set(); this.acc = 0; this.log = []; }
  get open() { return !!this.run; }
  mount() {
    if (this.el) return; const st = document.createElement('style'); st.id = 'hands-css'; st.textContent = CSS; document.head.appendChild(st);
    const el = this.el = document.createElement('div'); el.id = 'hands'; el.className = 'ui-layer'; el.innerHTML = '<div class="hw-w"></div><div class="hw-g"></div><div class="hw-top"><div class="hw-j"></div><div class="hw-n"></div><div class="hw-s" aria-live="polite"></div><div class="hw-b"><b></b></div><div class="hw-h" role="status"></div></div><div class="hw-ok">Done</div><div class="hw-f" role="status"></div><div class="hw-k"></div><button type="button" class="hw-x">Step away [Esc]</button>'; document.body.appendChild(el);
    const $ = (c) => el.querySelector('.' + c); this.$ = { w: $('hw-w'), g: $('hw-g'), top: $('hw-top'), n: $('hw-n'), j: $('hw-j'), s: $('hw-s'), h: $('hw-h'), b: el.querySelector('.hw-b b'), ok: $('hw-ok'), f: $('hw-f'), x: $('hw-x'), k: $('hw-k') };
    const at = (e, down) => { const p = this.K?.toPlane(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (p) this.target = { x: Math.max(-0.75, Math.min(0.75, p.x)), y: Math.max(-0.75, Math.min(0.75, p.y)) }; if (down != null) this.want = down; this.byKeys = false; };
    el.addEventListener('pointerdown', (e) => { if (e.target === this.$.x || this.pid != null || e.button > 0) return; e.preventDefault(); this.pid = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch { } at(e, true); this.q.x = this.target?.x ?? this.q.x; this.q.y = this.target?.y ?? this.q.y; });
    el.addEventListener('pointermove', (e) => { if (this.pid == null ? e.pointerType === 'mouse' : e.pointerId === this.pid) { e.preventDefault(); at(e); } });
    const up = (e) => { if (e.pointerId !== this.pid) return; this.pid = null; this.want = false; this.lifted = true; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
    this.$.x.addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    for (const t of ['mousedown', 'contextmenu', 'touchmove']) el.addEventListener(t, (e) => { if (t !== 'mousedown') e.preventDefault(); e.stopPropagation(); }, { passive: false });
    addEventListener('keyup', (e) => this.keys.delete(e.code), true); addEventListener('blur', () => { this.keys.clear(); this.want = false; this.pid = null; });
  }
  // build the close-ups' shader programs ahead of time, one kind of view per idle moment, while `go()` holds (the title screen): the first job then opens without a hitch
  warm(R, go = () => true) {
    const L = ['sweep', 'mop', 'wipetable', 'wipeglass', 'wipescreen', 'wipecase', 'release', 'curtain', 'meds', 'torchlook', 'torchcrate'], idle = (f) => typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 500 }) : setTimeout(f, 40);
    return new Promise((ok) => { const next = () => { const k = L.shift(); if (!k || this.run || !go()) { ok(L.length); return; } try { this.K ||= new Stage(); const q = RECIPES[k]; show(this.K, make(q.act, q.p, () => 0.5, {}), q.p, {}); this.K.compile(R); this.K.clear(); } catch (e) { console.warn('hands warm', k, e.message); } idle(next); }; idle(next); });
  }
  start(run, site, o = {}) {
    if (this.run) this.close(true); this.mount(); this.K ||= new Stage(); this.run = run; this.site = site; this.o = o; this.keys.clear(); this.kt = 0; this.want = false; this.pid = null; this.target = null; this.byKeys = false; this.faultT = 0;
    this.G.menus?.UI.open('hands', { live: true, keep: true, pause: () => this.pause(), close: () => this.close(), key: (e) => { if (SLOW.includes(e.code)) this.keys.add(e.code); else if (KEYS[e.code] || GRIP.includes(e.code)) { this.keys.add(e.code); this.byKeys = true; } } });
    document.body.classList.add('hands-on'); this.el.classList.add('on'); this.el.classList.toggle('tch', !!document.querySelector('#tc[data-mode=play],#tc[data-mode=menu]')); this.next(); return true;
  }
  // a desk or console job: no sites to walk between, the close-up opens where the station is and the job ends when its steps are done
  //   H.desk(mod, steps, { seed, paint, fault, apply(outcome), cancelled() })
  desk(mod, steps, o = {}) {
    if (this.run) return false; const run = this.bench = handsRun(mod, [{ act: 'job' }], steps, o.seed, { calm: !!this.CFG?.calm });
    if (o.label) run.def.name = o.label; return this.start(run, 0, { paint: o.paint, fault: o.fault, closed: () => { this.bench = null; run.cancel(); o.cancelled?.(); }, done: () => { this.bench = null; try { o.apply?.(run.outcome(), run.result()); } catch (e) { console.warn(e); } } });
  }
  cancel() { this.close(); }
  next() {   // the next step at this site: a fresh view
    const r = this.run, i = this.site, s = r.stepAt(i); this.step = s; this.act = r.act(i); this.room = { ...this.o.paint, sleeve: this.sleeve?.() }; this.draw = show(this.K, this.act, s.p, this.room); this.q = { x: 0, y: -0.25, down: false }; this.target = null; this.okT = 0; this.idle = 0; this.prog0 = this.act.prog; this.ghost = null; this.size = '';
    this.$.j.textContent = r.def?.name || ''; const S = r.steps(i); this.$.n.innerHTML = (S.length > 1 ? S.map((_, k) => `<i class="${k < r.cur[i] ? 'd' : k === r.cur[i] ? 'c' : ''}"></i>`).join('') : '') + `<span></span>`; this.$.n.lastChild.textContent = s.name; this.$.ok.classList.remove('on'); this.$.w.classList.add('on'); requestAnimationFrame(() => this.$?.w.classList.remove('on')); this.text = ''; this.say(); this.showGhost = true; this.log.push(s.act); this.$.k.textContent = this.log.length <= 4 ? 'Hold the mouse button and move. Or use the arrow keys and E; Shift goes slower' : '';   // the first few times on a PC
  }
  // the step on screen is done: count it. True when it was the last one here, and then the job is finished too
  passStep() { this.okT = 0; if (!this.run.stepDone(this.site)) return false; const o = this.o; this.close(true); o.done?.(); return true; }
  // the game is paused: the job waits behind the pause screen (tick() brings it back), and the hand lets go
  pause() { this.keys.clear(); this.want = false; this.pid = null; this.stick = null; this.q.down = false; this.el.classList.add('off'); }
  close(silent) { if (!this.run) return; if (!silent && this.okT > 0 && this.G.phase === 'play' && this.passStep()) return;   // leaving while "Done" shows: it is done
    this.hp0 = undefined; this.hurtT = 0; const o = this.o; this.run = null; this.act = null; this.draw = null; this.K.clear(); this.okT = 0; this.el.classList.remove('on', 'off'); this.$.g.classList.remove('on'); this.$.f.classList.remove('on'); document.body.classList.remove('hands-on'); this.keys.clear(); this.G.menus?.UI.closed('hands'); if (!silent) o.closed?.(); }
  say() { const a = this.act, t = this.step.p.note || a.note, u = a.note && a.note !== t && a.prog > 0 ? a.note : a.said && !a.prog ? a.said : a.note || t; if (u !== this.text) { this.text = u; this.$.s.textContent = u; } }
  layout() { const k = innerWidth + 'x' + innerHeight; if (k === this.size) return; this.size = k; const W = innerWidth, H = innerHeight, short = H <= 480, r = this.$.top.getBoundingClientRect(); this.K.fit(W / H, short ? { t: 0.02, b: 0.02, l: Math.min(0.42, (r.right || 260) / W), r: 0.02 } : { t: Math.min(0.3, ((r.bottom || 110) + 10) / H), b: Math.min(0.14, 76 / H), l: 0.01, r: 0.01 }); }
  tick(dt) {
    const a = this.act; if (!a) return; if (this.G.phase === 'paused') return; if (this.G.phase !== 'play') { this.close(); return; } this.el.classList.remove('off'); this.layout();
    // the health bar is out of sight here, so say so when something is hurting you
    const hp = this.G.hp; if (hp < (this.hp0 ?? hp) - 0.01) this.hurtT = 2.5; else if (this.hurtT > 0) this.hurtT -= dt; this.hp0 = hp; const hh = this.hurtT > 0 ? `You are being hurt. Health ${Math.max(0, Math.ceil(hp))}` : ''; if (hh !== this.hurtS) { this.hurtS = hh; this.$.h.textContent = hh; this.$.h.classList.toggle('on', !!hh); }
    if (this.faultT > 0 && (this.faultT -= dt) <= 0) this.$.f.classList.remove('on');
    if (this.okT > 0) { this.okT -= dt; this.draw(dt); if (this.okT <= 0 && !this.passStep()) this.next(); return; }
    // the hand: finger / mouse, or the keys
    const q = this.q; const J = this.stick; let mx = J?.x || 0, my = J?.y || 0, grip = !!J?.down; if (mx || my || grip) this.byKeys = true; for (const k of this.keys) { if (KEYS[k]) { mx += KEYS[k][0]; my += KEYS[k][1]; } if (GRIP.includes(k)) grip = true; }
    let tx = this.target?.x ?? q.x, ty = this.target?.y ?? q.y, down = !!this.want; if (this.byKeys) { this.kt = mx || my ? this.kt + dt : 0; const v = SLOW.some(k => this.keys.has(k)) ? 0.35 : Math.min(a.kv && grip ? a.kv : 0.85, 0.3 + this.kt * 2.4);   // a tap nudges the hand, a held key moves it
      tx = q.x + mx * v * dt; ty = q.y + my * v * dt; const w = a.w / 2 + 0.06, h = a.h / 2 + 0.06; tx = Math.max(-w, Math.min(w, tx)); ty = Math.max(-h, Math.min(h, ty)); this.target = { x: tx, y: ty }; down = grip; }
    const d = Math.hypot(tx - q.x, ty - q.y), n = Math.max(1, Math.min(12, Math.ceil(d / 0.035))), x0 = q.x, y0 = q.y, f0 = a.faults;
    for (let i = 1; i <= n && !a.done; i++) { q.x = x0 + (tx - x0) * i / n; q.y = y0 + (ty - y0) * i / n; q.down = down; a.tick(dt / n, q); }
    this.run.sync(this.site); if (down) { this.idle = 0; if (a.prog > this.prog0 + 0.04) this.showGhost = false; } else this.idle += dt; if (this.idle > 7) { this.showGhost = true; this.prog0 = a.prog; this.idle = 0; }
    this.sounds(dt); if (a.faults > f0) { this.$.f.textContent = a.why; this.$.f.classList.add('on'); this.faultT = 3.2; this.o.fault?.(a.why); }
    this.say(); this.$.b.style.width = Math.round(a.prog * 100) + '%'; this.draw(dt); this.demo(dt, down);
    if (a.done) { this.okT = 0.75; this.$.ok.classList.add('on'); this.$.g.classList.remove('on'); this.$.b.style.width = '100%'; }
  }
  demo(dt, down) {   // the ghost finger: the same motion played by a good worker, until you have the hang of it
    const g = this.$.g, on = this.showGhost && !down && !this.CFG?.noGhost; g.classList.toggle('on', on); if (!on) { this.ghost = null; return; }
    let D = this.ghost; if (!D || D.t > 4.2 || D.a.done) { D = this.ghost = { a: this.run.fresh(this.site), h: { x: 0, y: -0.25, down: false }, t: 0 }; } D.t += dt; autoStep(D.a, D.h, dt); D.a.tick(dt, D.h); D.a.ev.length = 0; const [x, y] = this.K.toScreen(D.h.x, D.h.y); g.style.translate = `${(x + 1) / 2 * innerWidth}px ${(1 - y) / 2 * innerHeight}px`;   /* its own property: 'scale' while it presses would pull a transform towards the corner */ g.classList.toggle('dn', D.h.down); if (this.act.speak || D.a.speak) g.classList.remove('on');   // while somebody talks there is nothing to do but listen
   
  }
  buzz(ms) { if (this.CFG?.calm) return; try { navigator.vibrate?.(ms); } catch { } }
  sounds(dt) {
    const a = this.act, S = this.sound, E = { fault: () => { S.denied?.(); this.buzz([40, 40, 40]); this.caption?.('fault buzz'); }, done: () => { S.chip?.(); this.buzz(30); this.caption?.('chime'); }, tick: (v) => { S.noise(0.02, 0.07 * v, 2600, 5); this.buzz(4); }, ticks: (v) => S.noise(0.02, 0.06 * v, 2200, 5), ratchet: (v) => { S.noise(0.03, 0.1 * v, 1500, 6); S.tone(300 + 200 * v, 0.03, 'square', 0.02); this.buzz(8); }, clunk: () => { S.thud(0.18); S.noise(0.06, 0.12, 700, 2); this.buzz(25); this.caption?.('clunk'); }, clang: () => { S.clang(0.2); this.caption?.('clang'); }, snap: () => { S.noise(0.03, 0.2, 2400, 3); S.tone(520, 0.05, 'square', 0.05, -200); this.buzz(20); this.caption?.('click'); }, thunk: () => { S.thud(0.2); this.buzz(18); }, slip: () => { S.sweep?.(0.2, 0.1, 900, 300); this.buzz([15, 30, 15]); this.caption?.('it slips'); }, press: () => { S.noise(0.025, 0.12, 1300, 3); this.buzz(10); }, chime: () => { S.tone(880, 0.12, 'triangle', 0.1); S.tone(1320, 0.16, 'triangle', 0.08, 0, 0.07); }, voice: (v) => S.tone(150 + (a.who || 0) * 34 + ((v * 977) % 1) * 60, 0.07, 'triangle', 0.07, -20), beep: () => S.tone(1200, 0.1, 'sine', 0.1), low: () => { S.tone(300, 0.18, 'square', 0.05); this.caption?.('low tone'); }, blip: (v) => { S.tone(500 + 900 * v, 0.05, 'sine', 0.05 + 0.05 * v); if (v > 0.75) this.buzz(6); }, pop: () => { S.noise(0.05, 0.2, 900, 1); this.buzz(15); }, puff: () => S.noise(0.16, 0.12, 900, 0.8), hiss: () => S.noise(0.5, 0.14, 4000, 0.7, 'highpass'), splash: () => { S.splash(0.14); this.caption?.('splash'); }, wring: () => { S.splash(0.08); S.drip(); }, dip: () => S.splash(0.05), plop: () => S.splash(0.06), patter: () => S.noise(0.03, 0.06, 1800 + Math.random() * 900, 3), drop: () => { S.thud(0.1); S.noise(0.04, 0.08, 900, 1); }, set: (v) => { S.thud(0.13 * v); S.noise(0.04, 0.07, 600, 1); this.buzz(12); }, lift: () => S.noise(0.05, 0.05, 500, 0.8, 'lowpass'), pluck: () => { S.noise(0.05, 0.14, 1500, 1.5); S.tone(240, 0.05, 'sine', 0.06, 120); this.buzz(15); }, snip: () => { S.noise(0.03, 0.16, 4200, 3); S.noise(0.03, 0.12, 3000, 3, 'bandpass', 0.05); this.buzz(12); }, chop: () => { S.noise(0.04, 0.2, 1100, 1); S.thud(0.13); this.buzz(14); }, ring: () => { S.tone(620, 0.7, 'triangle', 0.13); S.tone(1240, 0.4, 'sine', 0.05); this.buzz(12); this.caption?.('rings'); }, dead: () => { S.tone(110, 0.12, 'sine', 0.24, -30); S.noise(0.05, 0.1, 260, 1, 'lowpass'); this.buzz(40); this.caption?.('dull thud'); }, mark: () => S.noise(0.14, 0.08, 3200, 1.5), pencil: () => S.noise(0.12, 0.07, 3600, 1.5), tap: (v) => S.tone(420 + v * 45, 0.07, 'triangle', 0.1), whoosh: () => S.sweep?.(0.25, 0.1, 400, 1400), heart: () => { S.heartbeat(0.3); this.buzz(20); this.caption?.('heartbeat'); }, cloth1: () => S.noise(0.12, 0.06, 1400, 0.6) };
    for (const [n, v] of a.ev.splice(0)) (E[n] || E.tick)(v);
    this.acc -= dt; if (!a.loop || this.acc > 0) return; const [n, v] = a.loop, L = { sweep: () => S.noise(0.13, 0.05 + 0.09 * v, 2600, 0.7), mop: () => { S.noise(0.14, 0.04 + 0.06 * v, 700, 0.8); }, wipe: () => S.noise(0.11, 0.03 + 0.05 * v, 1700, 1.2), scrub: () => S.noise(0.07, 0.05 + 0.09 * v, 2300, 0.9), spray: () => S.noise(0.13, 0.1, 5200, 0.6, 'highpass'), turn: () => S.noise(0.06, 0.03 + 0.05 * v, 420, 2.5), strain: () => S.tone(70 + 60 * v, 0.09, 'sawtooth', 0.02 + 0.025 * v), creak: () => S.tone(110 + Math.random() * 50, 0.08, 'sawtooth', 0.025), pump: () => S.noise(0.1, 0.05 + 0.09 * v, 500, 0.9), suck: () => S.noise(0.09, 0.05, 1300, 1), web: () => S.noise(0.08, 0.09, 1900, 1.4), scrape: () => S.noise(0.07, 0.06, 1300, 2), pour: () => { S.noise(0.12, 0.05 + 0.06 * v, 900 + 600 * a.prog, 1.2); }, stir: () => S.noise(0.13, 0.03 + 0.06 * v, 500, 1), hum: () => S.tone(200 + 260 * v, 0.1, 'sine', 0.035), hiss: () => S.noise(0.1, 0.09, 4500, 0.7, 'highpass'), weld: () => S.noise(0.1, 0.1, 3000 + Math.random() * 1500, 0.5), tape: () => S.noise(0.08, 0.07, 2900, 1.8), cloth: () => S.noise(0.11, 0.03 + 0.05 * v, 1200, 0.6), roll: () => S.noise(0.12, 0.04 + 0.08 * v, 170, 1, 'lowpass'), pencil: () => S.noise(0.06, 0.05, 3400, 1.4), ticks: () => S.noise(0.02, 0.06, 2200, 5) }; (L[n] || L.wipe)(); this.acc = 0.085;
  }
  render(R) { if (!this.draw) return false; setInkHeight(innerHeight * R.getPixelRatio()); this.layout(); this.K.render(R); return true; }
}
