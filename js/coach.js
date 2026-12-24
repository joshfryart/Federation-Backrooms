// First-shift coach (Systems Nominal): a persistent, step-by-step "what do I do now" card plus an always-on controls card.
// Steps advance on what the player actually does (look, walk, sprint, map, first duty round); the last one routes them to a real duty (G.goJob).
// After training (or when already done once, localStorage fb_coach) the card goes away: the duty list on the left says what is next and where. [?] toggles the controls card, [Y] skips training.
// DOM only; injects its own CSS. Off under webdriver / ?coach=0 (tests). Ticked from js/main.js nomTick.
import { VoyageCoach } from './voyagecoach.js';
import { theRoom } from './data.js';
const CSS = `
#fc-card{position:fixed;left:50%;top:138px;transform:translateX(-50%);z-index:6;pointer-events:none;box-sizing:border-box;width:min(35rem,92vw);font:600 1.0625rem/1.3 var(--f-d,Arial,sans-serif);color:var(--csoft,#cfc6e4);display:none}
#fc-card.show{display:block}
#fc-card .in,#fc-keys{border:1px solid transparent;border-image:var(--cd-box) 20 fill / 1rem / 0 stretch;background:none}
#fc-card .in{padding:.75rem 1.3rem .85rem}
#fc-card .h{display:flex;justify-content:space-between;gap:1rem;font-size:.9375rem;color:#ffc98a}
#fc-card .h em{font-style:normal;color:var(--csoft,#cfc6e4)}
#fc-card .t{font-size:1.375rem;font-weight:700;line-height:1.25;margin:.1rem 0;color:#fff}
#fc-card kbd,#fc-keys kbd,#fc-tag kbd{display:inline-block;min-width:1.1em;padding:0 .35em;margin:0 .1em;text-align:center}
#fc-card .fcb{display:flex;gap:.3rem;margin-top:.45rem}#fc-card .fcb i{flex:1;height:.35rem;border-radius:.2rem;background:var(--cmute,#4b4262)}#fc-card .fcb i.on{background:var(--cyel,#ffd23c)}
#fc-card.ok .t{color:#7fe3a8}
#fc-keys{position:fixed;left:50%;transform:translateX(-50%);bottom:.8rem;width:27rem;max-width:44vw;box-sizing:border-box;columns:3;column-gap:.7rem;z-index:6;pointer-events:none;display:none;padding:.7rem 1.1rem .75rem;font:600 .9375rem/1.55 var(--f-d,Arial,sans-serif);color:#fff;white-space:nowrap}
#fc-keys.show{display:block}
#fc-tag{position:fixed;left:50%;transform:translateX(-50%);bottom:.8rem;z-index:6;pointer-events:none;display:none;font:600 .9375rem/1 var(--f-d,Arial,sans-serif);color:#fff;text-shadow:0 1px 2px #000,0 0 4px #000}
#fc-tag.show{display:block}
body.bd-menu-open :is(#fc-card,#fc-keys,#fc-tag),body.ui-menu :is(#fc-card,#fc-keys,#fc-tag),body.hands-on :is(#fc-card,#fc-keys,#fc-tag),body.touch :is(#fc-keys,#fc-tag),body.pad-on :is(#fc-keys,#fc-tag){display:none!important}
/* phones: under the compass, clear of the thumbs. Upright, the lesson takes the place of the duty times until it is done */
body.touch #fc-card{top:calc(4.6rem + env(safe-area-inset-top));width:min(23rem,var(--slotw,23rem))}body.touch #fc-card .in{padding:.55rem 1rem .65rem}body.touch #fc-card .t{font-size:1.25rem}
@media (orientation:landscape) and (max-width:780px){body.touch #fc-card{left:calc(50% - 3.4rem)}body.touch #fc-card .s{font-size:1rem;line-height:1.2}}
@media (orientation:portrait){body.touch #fc-card{top:calc(9.6rem + env(safe-area-inset-top));width:94vw}body.touch #fc-card.fin{top:auto;bottom:calc(var(--slotb,16rem) + 4.6rem)}body.touch.fc-on .cds{visibility:hidden}body.touch.fc-on #tc #tc-top [data-tc=skip]{position:absolute;top:18.2rem;right:0}}
/* a short phone upright: Skip training sits at the height of the message line, so that line keeps to its left */
@media (orientation:portrait) and (max-height:760px){body.touch.fc-on:has([data-tc=skip].on):not(#lc-0):not(#lc-1):not(#lc-2):not(#lc-3) :is(#cdt-ask,#toast,#subs,#ac-pa,#bd-hint,#cb-hint,#cm-stack){left:.6rem;transform:none;max-width:calc(100vw - 9rem)}}
`;
const KEYS = [['W A S D', 'move'], ['Mouse', 'look'], ['Shift', 'run'], ['C', 'creep'], ['Space', 'jump / climb'], ['E', 'use · repair'], ['J', 'duty board'], ['M', 'map'], ['Q', 'wheel (hold)'], ['G', 'guide · put down'], ['Tab', 'ship status'], ['H', 'radio'], ['P / Esc', 'pause']];
/** what the player holds right now: 'touch', 'pad' or 'keys' */
const how = () => { const c = document.body.classList; return c.contains('pad-on') ? 'pad' : c.contains('touch') ? 'touch' : 'keys'; };
const k = (t) => `<kbd>${t}</kbd>`;
const mkEl = (id, cls = '') => { const e = document.createElement('div'); e.id = id; if (cls) e.className = cls; document.body.appendChild(e); return e; };

/** Options, Replay training: the lessons play again with the next watch, or the next morning of a career */
export const askTraining = () => { try { localStorage.setItem('fb_coach', 'again'); localStorage.removeItem('fb_vcoach'); } catch { /* private window */ } };
/** a career teaches on its first day, and on the morning after you asked for it; never once you have reported in */
export const teachToday = (file) => { if (file.snap && file.snap.duty.shift !== 'report') return false; if (file.day === 1) return true; try { return localStorage.getItem('fb_coach') === 'again'; } catch { return false; } };

export class Coach {
  constructor({ G, P, getPhase }) {
    this.G = G; this.P = P; this.getPhase = getPhase; this.career = !!G.duty?.career;   // a career's first day: the same lessons, and the last one is to find your boss
    this.keys = new Set(); this.look = 0; this.walked = 0; this.sprinted = 0; this.mapped = false; this.t = 0; this.stepT = 0; this.ev = [];
    let done = false; try { done = localStorage.getItem('fb_coach') === '1'; } catch { /* private window */ }
    let vdone = false; try { vdone = !!localStorage.getItem('fb_vcoach'); } catch { /* private window */ }
    this.voy = new VoyageCoach(vdone || this.career);   // tutorial voyage: starts the first time you sit at Navigation / Helm
    this.step = done ? -1 : 0; this.fin = 0; this.lastP = null; this.routeT = 0; this.taskDone = false; this.keysOn = !done;
    if (!document.getElementById('fc-css')) { const st = document.createElement('style'); st.id = 'fc-css'; st.textContent = CSS; document.head.appendChild(st); }
    this.card = mkEl('fc-card'); this.keysEl = mkEl('fc-keys'); this.tag = mkEl('fc-tag'); this.tag.innerHTML = `${k('?')} controls`;
    this.keysEl.innerHTML = '' + KEYS.map(([a, b]) => `${a.split(' ').length > 1 ? a.split(' ').map(k).join('') : k(a)} ${b}<br>`).join('') + `${k('?')} hide`;
    this.onKey = (e) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.keys.add('Shift');
      if (e.repeat || this.getPhase() !== 'play') return;
      if ((e.key === '?' || (e.code === 'Slash' && e.shiftKey))) { this.keysOn = !this.keysOn; this.userKeys = true; this.render(true); }
      else if (e.code === 'KeyM') this.mapped = true;
      else if (e.code === 'KeyY' && this.step >= 0 && this.step < 5) this.finish(true);
      else if (e.code === 'KeyY' && this.voyShown) { this.voy.skip(); this.saveVoy(); this.render(true); }
    };
    this.onUp = (e) => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.keys.delete('Shift'); };
    addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.onUp, true);
    this.G.duty?.on((ev) => { if ((ev.type === 'done' && !ev.auto) || ev.type === 'taskdone') this.taskDone = true; });
    this.poll = setInterval(() => { if (this.G.nav?.mapOpen) this.mapped = true; this.render(); }, 250);   // the map's own key handler runs first and swallows M, so watch its state instead this.render(true);
  }
  destroy() { clearInterval(this.poll); removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.onUp, true); for (const e of [this.card, this.keysEl, this.tag]) e.remove(); document.body.classList.remove('fc-on'); }
  finish(skip = false) { this.step = 5; this.fin = skip ? 0.1 : 9; this.stepT = 0; try { localStorage.setItem('fb_coach', '1'); } catch { /* private window */ } this.render(true); }
  get voyShown() { return this.step === -1 && this.voy.shown && !(how() === 'touch' && (this.G.sites?.active || this.G.jobgame?.active)); }   // the flying lesson's card is up: Y and the touch button skip it
  saveVoy() { try { localStorage.setItem('fb_vcoach', '1'); } catch { /* private window */ } }
  voyQ() { const G = this.G, S = G.shipCore?.space, X = S?.galaxy; return { space: !!X, seat: G.seat?.pid || null, pick: X?.pick || null, cur: X?.cur || null, jumping: !!S?.jump }; }
  // the first real duty round: routed (pin + auto-start on arrival) through main.js goJob
  firstLoop() { const D = this.G.duty; if (this.first && D.loops.includes(this.first)) return this.first; const has = D.loops.filter(l => this.G.plan?.[l.room]?.length).sort((a, b) => (a.dueAt ?? a.next ?? 0) - (b.dueAt ?? b.next ?? 0)); return this.first = has[0] || D.loops[0] || D.tasks[0]; }   // the one that comes due first, and the same one all through the lesson
  steps() {
    const G = this.G, D = G.duty, L = this.firstLoop(), me = G.player, H = how(), say = (keys, touch, pad) => H === 'touch' ? touch : H === 'pad' ? pad : keys, board = say(k('J'), 'More, then Duty,', 'the duty button'), ride = () => G.nav?.rideTarget?.() ?? null;   // the deck to ride to first, if the job is not on this one
    return [
      { t: say(`Move the ${k('Mouse')} to look around`, 'Drag on the right side to look around', 'Look around with the right stick'), s: me ? `You are ${me.full || me.short}, ${me.title}. ${this.career ? G.file?.day > 1 ? 'Here are the basics again.' : 'This is your first day.' : 'This is your watch.'}` : 'This is your watch.', done: () => this.look > 0.8 },
      { t: say(`Walk with ${['W', 'A', 'S', 'D'].map(k).join('')}`, 'Push the stick to walk', 'Walk with the left stick'), s: 'Take a few steps.', done: () => this.walked > 6 },
      { t: say(`Hold ${k('Shift')} while walking to run`, 'Press Run, then push the stick', 'Press the left stick in to run'), s: 'Running tires you, and people hear it.', done: () => this.sprinted > 3 },
      { t: say(`Press ${k('M')} to open the map`, 'Press the map button at the top', 'Press down on the d-pad for the map'), s: say(`It shows the deck, the lift and your next duty. ${k('M')} closes it.`, 'It shows the deck, the lift and your next duty. Back closes it.', 'It shows the deck, the lift and your next duty. Press it again to close.'), done: () => this.mapped && !G.nav?.mapOpen },
      this.career ? { t: `Report to ${D.boss?.short || 'your boss'}`, done: () => D.shift !== 'report', s: () => ride() != null ? `They are on deck ${ride() + 1}. Follow the arrows to the lift, then press ${say(k('E'), 'Use', 'the use button')} and pick deck ${ride() + 1}.` : `Follow the arrows on the floor to ${theRoom(D.placeOf?.(D.meetRoom) || D.meetRoom)}. Go up to them and press ${say(k('E'), 'Use', 'the use button')}.` } :
      { t: L ? `Your first duty: ${L.label || L.task}` : 'Do your first duty', done: () => this.taskDone,
        s: () => G.jobgame?.active || G.sites?.active || G.hands?.open || D?.busy ? 'Follow the prompts to finish it. If you walk away, the work stops.' : G.jobGo && ride() != null ? `It is on deck ${ride() + 1}. Follow the arrows to the lift, then press ${say(k('E'), 'Use', 'the use button')} and pick deck ${ride() + 1}.`
          : G.jobGo ? `Follow the arrows on the floor to ${theRoom(G.jobGo.where.replace(' · ', ', '))}. The job starts when you get there.` : `Open ${board} pick the duty, then "Do it properly". It shows you the way.` },
    ];
  }
  tick(dt) {
    if (this.getPhase() !== 'play') return; this.t += dt; this.stepT += dt; const P = this.P;
    if (this.lastA) this.look += Math.abs(P.yaw - this.lastA[0]) + Math.abs(P.pitch - this.lastA[1]); this.lastA = [P.yaw, P.pitch];   // whatever turned the head: mouse, finger or stick
    if (this.lastP) { const d = Math.hypot(P.x - this.lastP[0], P.z - this.lastP[1]); if (d < 3) { this.walked += d; if (this.keys.has('Shift')) this.sprinted += d; } } this.lastP = [P.x, P.z];
    if (this.step >= 3 && !this.userKeys) this.keysOn = false;   // the card has done its job once you know the map key; [?] brings it back
    if (this.step >= 0 && this.step < 5) {
      const st = this.steps()[this.step];
      if (this.career && this.G.duty.shift !== 'report') { this.finish(); return; }   // they found their boss: from here the day itself says what is next
      if (!this.career && this.step === 4 && !this.routed) { this.routed = true; const L = this.firstLoop(); if (L) this.G.goJob?.(L, true); }
      if (!this.career && this.step === 4 && !this.G.jobGo && !this.G.duty?.busy && !this.G.jobgame?.active && !this.G.sites?.active && !this.taskDone && (this.routeT += dt) > 20) { this.routeT = 0; const L = this.firstLoop(); if (L) this.G.goJob?.(L); }
      if (this.ok > 0) { this.ok -= dt; if (this.ok <= 0) { this.step++; this.stepT = 0; if (this.step >= 5) this.finish(); } }
      else if (st.done()) { this.ok = 1.1; }
    } else if (this.step === 5 && this.fin > 0) { this.fin -= dt; if (this.fin <= 0) { this.step = -1; this.keysOn = false; } }
    else if (this.step === -1 && this.voy.tick(dt, this.voyQ()) === 'finished') this.saveVoy();
    this._r = (this._r || 0) - dt; if (this._r <= 0) { this._r = 0.3; this.render(); }
  }
  render(force = false) {
    const c = this.card; if (!c) return; let html = '', cls = '', v;
    if (this.getPhase() !== 'play' && this.getPhase() !== 'paused') { c.className = ''; this._sig = null; this.keysEl.classList.remove('show'); this.tag.classList.remove('show'); return; }   // not over the briefing / lift / loading
    if (how() === 'touch' && (this.G.sites?.active || this.G.jobgame?.active)) { /* a phone has room for one card, and the job's own card says what to do */ }
    else if (this.step >= 0 && this.step < 5) {
      const st = this.steps()[this.step], sub = typeof st.s === 'function' ? st.s() : st.s, ok = this.ok > 0;
      html = `<div class="in"><div class="h"><span>First shift training</span><em>${this.step + 1} of 5${how() === 'keys' ? ` · ${k('Y')} skip` : ''}</em></div><div class="t">${ok ? '✓ Good.' : st.t}</div><div class="s">${ok ? '&nbsp;' : sub}</div><div class="fcb">${[0, 1, 2, 3, 4].map(i => `<i class="${i < this.step + (ok ? 1 : 0) ? 'on' : ''}"></i>`).join('')}</div></div>`; cls = 'show' + (ok ? ' ok' : ' pulse');
    } else if (this.step === 5) { html = `<div class="in"><div class="h"><span>Training complete</span></div><div class="t">${this.career ? 'You know the basics.' : 'You know the loop.'}</div><div class="s">${this.career ? `What to do next is always listed ${how() === 'touch' && innerHeight > innerWidth ? 'at the top' : 'on the left'}. Your boss calls when there is more.` : 'Your duties are listed on the left. A yellow one is due.'}${how() === 'keys' ? ` ${k('J')} duty board · ${k('?')} controls` : ''}</div></div>`; cls = 'show ok fin'; }
    else if ((v = this.voy.view(this.voyQ()))) { html = `<div class="in"><div class="h"><span>${v.head}</span>${v.of ? `<em>${v.of}${how() === 'touch' ? '' : ` · ${k('Y')} skip`}</em>` : ''}</div><div class="t">${v.t}</div><div class="s">${v.s || '&nbsp;'}</div>${v.end ? '' : `<div class="fcb">${[1, 2, 3].map(i => `<i class="${v.frac * 3 >= i - 0.01 ? 'on' : ''}"></i>`).join('')}</div>`}</div>`; cls = 'show' + (v.ok ? ' ok' : ' pulse'); }
    const sig = cls + html; if (force || sig !== this._sig) { this._sig = sig; c.innerHTML = html; c.className = cls; }
    document.body.classList.toggle('fc-on', (this.step >= 0 && this.step < 5) || this.voyShown); const kk = this.keysOn; this.keysEl.classList.toggle('show', kk); this.tag.classList.toggle('show', !kk);
  }
}
