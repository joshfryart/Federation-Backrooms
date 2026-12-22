// First-shift coach (Systems Nominal): a persistent, step-by-step "what do I do now" card plus an always-on controls card.
// Steps advance on what the player actually does (look, walk, sprint, map, first duty round); the last one routes them to a real duty (G.goJob).
// After training (or when already done once, localStorage fb_coach) the card becomes a slim "next duty" line. [?] toggles the controls card, [Y] skips training.
// DOM only; injects its own CSS. Off under webdriver / ?coach=0 (tests). Ticked from js/main.js nomTick.
import { VoyageCoach } from './voyagecoach.js';
const CSS = `
#fc-card{position:fixed;left:50%;top:138px;transform:translateX(-50%);z-index:6;pointer-events:none;width:min(560px,92vw);font:14px/1.4 'Helvetica Neue',Arial,sans-serif;color:#e6eef7;text-shadow:0 1px 2px #000;display:none}
#fc-card.show{display:block}
#fc-card .in{background:rgba(5,8,14,.82);border-left:4px solid var(--lc1,#f2a03d);padding:9px 14px 10px;clip-path:polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,0 100%)}
#fc-card .h{display:flex;justify-content:space-between;font:700 10px var(--f-d,Arial);letter-spacing:.22em;text-transform:uppercase;color:var(--lc1,#f2a03d)}
#fc-card .h em{font-style:normal;color:#8fa0b6;letter-spacing:.08em}
#fc-card .t{font:700 20px var(--f-d,Arial);margin:3px 0 1px;color:#fff}#fc-card .s{font-size:13px;color:#b9c8da}
#fc-card kbd,#fc-keys kbd{display:inline-block;min-width:22px;padding:1px 7px;margin:0 2px;border:1px solid var(--lc1,#f2a03d);border-radius:4px;background:rgba(7,11,19,.85);color:var(--lc4,#ffd9a0);font:700 .9em var(--f-m,monospace);text-align:center}
#fc-card .bar{height:3px;background:#1f2b3d;margin-top:7px}#fc-card .bar i{display:block;height:100%;background:var(--lc1,#f2a03d);transition:width .4s}
#fc-card.ok .in{border-left-color:#4fd18b}#fc-card.ok .t{color:#7dffb0}
#fc-card.slim .in{padding:5px 12px}#fc-card.slim .t{font-size:14px;margin:0}#fc-card.slim .s,#fc-card.slim .bar{display:none}
#fc-card.pulse .t{animation:fcp 1.4s ease-in-out infinite}@keyframes fcp{50%{text-shadow:0 0 12px rgba(255,200,120,.9)}}
#fc-keys{position:fixed;right:14px;bottom:14px;columns:2;column-gap:16px;max-width:360px;z-index:6;pointer-events:none;display:none;background:rgba(5,8,14,.8);border-left:3px solid var(--lc1,#f2a03d);padding:8px 12px;font:12px/1.75 'Helvetica Neue',Arial,sans-serif;color:#cfe0f0;text-shadow:0 1px 2px #000}
#fc-keys.show{display:block}#fc-keys b{display:block;font:700 10px var(--f-d,Arial);letter-spacing:.22em;color:var(--lc1,#f2a03d);margin-bottom:2px}
#fc-tag{position:fixed;right:14px;bottom:14px;z-index:6;pointer-events:none;display:none;font:700 10px var(--f-d,Arial);letter-spacing:.2em;color:#8fa0b6;text-shadow:0 1px 2px #000}
#fc-tag.show{display:block}
body.bd-menu-open #fc-card,body.bd-menu-open #fc-keys{display:none!important}
`;
const KEYS = [['W A S D', 'move'], ['Mouse', 'look'], ['Shift', 'run (loud)'], ['C', 'creep'], ['Space', 'jump / climb'], ['E', 'use · hold E: repair'], ['J', 'duty board'], ['M', 'map'], ['Q', 'quick wheel (hold)'], ['G', 'guide pin · put down'], ['Tab', 'ship status'], ['H', 'radio'], ['P / Esc', 'pause']];
const k = (t) => `<kbd>${t}</kbd>`;
const mkEl = (id, cls = '') => { const e = document.createElement('div'); e.id = id; if (cls) e.className = cls; document.body.appendChild(e); return e; };

export class Coach {
  constructor({ G, P, getPhase }) {
    this.G = G; this.P = P; this.getPhase = getPhase; this.keys = new Set(); this.look = 0; this.walked = 0; this.sprinted = 0; this.mapped = false; this.t = 0; this.stepT = 0; this.ev = [];
    let done = false; try { done = !!localStorage.getItem('fb_coach'); } catch { /* private window */ }
    let vdone = false; try { vdone = !!localStorage.getItem('fb_vcoach'); } catch { /* private window */ }
    this.voy = new VoyageCoach(vdone);   // tutorial voyage: starts the first time you sit at Navigation / Helm
    this.step = done ? -1 : 0; this.fin = 0; this.lastP = null; this.routeT = 0; this.taskDone = false; this.keysOn = !done;
    if (!document.getElementById('fc-css')) { const st = document.createElement('style'); st.id = 'fc-css'; st.textContent = CSS; document.head.appendChild(st); }
    this.card = mkEl('fc-card'); this.keysEl = mkEl('fc-keys'); this.tag = mkEl('fc-tag'); this.tag.innerHTML = `${k('?')} CONTROLS`;
    this.keysEl.innerHTML = '<b style="column-span:all">CONTROLS</b>' + KEYS.map(([a, b]) => `${a.split(' ').length > 1 ? a.split(' ').map(k).join('') : k(a)} ${b}<br>`).join('') + `<span style="column-span:all;display:block">${k('?')} hide</span>`;
    this.onKey = (e) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.keys.add('Shift');
      if (e.repeat || this.getPhase() !== 'play') return;
      if (e.key === '?') { this.keysOn = !this.keysOn; this.userKeys = true; this.render(true); }
      else if (e.code === 'KeyM') this.mapped = true;
      else if (e.code === 'KeyY' && this.step >= 0 && this.step < 5) this.finish(true);
      else if (e.code === 'KeyY' && this.voy.active) { this.voy.skip(); this.saveVoy(); this.render(true); }
    };
    this.onUp = (e) => { if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.keys.delete('Shift'); };
    this.onMove = (e) => { if (this.getPhase() === 'play') this.look += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0); };
    addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.onUp, true); addEventListener('mousemove', this.onMove, true);
    this.G.duty?.on((ev) => { if ((ev.type === 'done' && !ev.auto) || ev.type === 'taskdone') this.taskDone = true; });
    this.poll = setInterval(() => { if (this.G.nav?.mapOpen) this.mapped = true; this.render(); }, 250);   // the map's own key handler runs first and swallows M, so watch its state instead this.render(true);
  }
  destroy() { clearInterval(this.poll); removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.onUp, true); removeEventListener('mousemove', this.onMove, true); for (const e of [this.card, this.keysEl, this.tag]) e.remove(); }
  finish(skip = false) { this.step = 5; this.fin = skip ? 0.1 : 9; this.stepT = 0; try { localStorage.setItem('fb_coach', '1'); } catch { /* private window */ } this.render(true); }
  saveVoy() { try { localStorage.setItem('fb_vcoach', '1'); } catch { /* private window */ } }
  voyQ() { const G = this.G, S = G.shipCore?.space, X = S?.galaxy; return { space: !!X, seat: G.seat?.pid || null, pick: X?.pick || null, cur: X?.cur || null, jumping: !!S?.jump }; }
  // the first real duty round: routed (pin + auto-start on arrival) through main.js goJob
  firstLoop() { const D = this.G.duty; return D.loops.find(l => this.G.plan?.[l.room]?.length) || D.loops[0] || D.tasks[0]; }
  steps() {
    const G = this.G, D = G.duty, L = this.firstLoop();
    return [
      { t: `Move the ${k('Mouse')} to look around`, s: 'You are the crew member on the HUD. The mouse turns your head.', done: () => this.look > 700 },
      { t: `Walk with ${['W', 'A', 'S', 'D'].map(k).join('')}`, s: 'Go forward, back, left and right. Walk a few steps.', done: () => this.walked > 6 },
      { t: `Hold ${k('Shift')} while walking to run`, s: 'Running is loud: people hear it. Walking is quiet.', done: () => this.sprinted > 3 },
      { t: `Press ${k('M')} to open the map`, s: 'Shows the deck, the lift and where your duty is. Press M or Esc to close it.', done: () => this.mapped },
      { t: L ? `Do your first duty: ${L.label || L.task}` : 'Do your first duty', done: () => this.taskDone,
        s: () => G.jobgame?.active || G.sites?.active || D?.busy ? `Working. Follow the prompts on screen to finish. ${k('J')} opens the duty board; work stops if you walk away.` : G.jobGo ? `Follow the cyan route + floor arrows to the ${G.jobGo.where}. The job starts when you get there.` : `Press ${k('J')}, pick the duty, then "Do it properly". It routes you there.` },
    ];
  }
  deckOf(room) { const G = this.G, here = G.shipDeck + 1, l = (G.plan?.[room] || []).slice().sort((a, b) => Math.abs(a.deckNo - here) - Math.abs(b.deckNo - here)); return l.length && l[0].deckNo !== undefined ? ` (deck ${l[0].deckNo})` : ''; }
  slim() {   // after training: always show what is next
    const D = this.G.duty; if (!D) return null; const due = D.loops.find(l => l.state === 'due') || D.tasks.find(t => t.state === 'active');
    if (due) return `DUE NOW: ${due.label || due.task} → ${due.room}${this.deckOf(due.room)}   ${k('J')}`;
    const nx = D.loops.filter(l => l.state === 'idle').sort((a, b) => a.next - b.next)[0]; if (nx && nx.next - D.t < 120) return `Next duty: ${nx.label} in ${Math.max(1, Math.round(nx.next - D.t))}s → ${nx.room}${this.deckOf(nx.room)}`;
    return null;
  }
  tick(dt) {
    if (this.getPhase() !== 'play') return; this.t += dt; this.stepT += dt; const P = this.P;
    if (this.lastP) { const d = Math.hypot(P.x - this.lastP[0], P.z - this.lastP[1]); if (d < 3) { this.walked += d; if (this.keys.has('Shift')) this.sprinted += d; } } this.lastP = [P.x, P.z];
    if (this.step >= 3 && !this.userKeys) this.keysOn = false;   // the card has done its job once you know the map key; [?] brings it back
    if (this.step >= 0 && this.step < 5) {
      const st = this.steps()[this.step];
      if (this.step === 4 && !this.routed) { this.routed = true; const L = this.firstLoop(); if (L) this.G.goJob?.(L); }
      if (this.step === 4 && !this.G.jobGo && !this.G.duty?.busy && !this.G.jobgame?.active && !this.G.sites?.active && !this.taskDone && (this.routeT += dt) > 20) { this.routeT = 0; const L = this.firstLoop(); if (L) this.G.goJob?.(L); }
      if (this.ok > 0) { this.ok -= dt; if (this.ok <= 0) { this.step++; this.stepT = 0; if (this.step >= 5) this.finish(); } }
      else if (st.done()) { this.ok = 1.1; }
    } else if (this.step === 5 && this.fin > 0) { this.fin -= dt; if (this.fin <= 0) { this.step = -1; this.keysOn = false; } }
    else if (this.step === -1 && this.voy.tick(dt, this.voyQ()) === 'finished') this.saveVoy();
    this._r = (this._r || 0) - dt; if (this._r <= 0) { this._r = 0.3; this.render(); }
  }
  render(force = false) {
    const c = this.card; if (!c) return; let html = '', cls = '', v;
    if (this.getPhase() !== 'play' && this.getPhase() !== 'paused') { c.className = ''; this._sig = null; this.keysEl.classList.remove('show'); this.tag.classList.remove('show'); return; }   // not over the briefing / lift / loading
    if (this.step >= 0 && this.step < 5) {
      const st = this.steps()[this.step], sub = typeof st.s === 'function' ? st.s() : st.s, ok = this.ok > 0;
      html = `<div class="in"><div class="h"><span>First shift training</span><em>${this.step + 1} / 5 · ${k('Y')} skip</em></div><div class="t">${ok ? '✓ Good.' : st.t}</div><div class="s">${ok ? '&nbsp;' : sub}</div><div class="bar"><i style="width:${(this.step + (ok ? 1 : 0)) / 5 * 100}%"></i></div></div>`; cls = 'show' + (ok ? ' ok' : ' pulse');
    } else if (this.step === 5) { html = `<div class="in"><div class="h"><span>Training complete</span></div><div class="t">You know the loop.</div><div class="s">Rings top-left show duty rounds as they come due. ${k('J')} duty board · ${k('Tab')} ship status · ${k('?')} controls.</div></div>`; cls = 'show ok'; }
    else if ((v = this.voy.view(this.voyQ()))) { html = `<div class="in"><div class="h"><span>${v.head}</span>${v.of ? `<em>${v.of} · ${k('Y')} skip</em>` : ''}</div><div class="t">${v.t}</div><div class="s">${v.s || '&nbsp;'}</div>${v.end ? '' : `<div class="bar"><i style="width:${v.frac * 100}%"></i></div>`}</div>`; cls = 'show' + (v.ok ? ' ok' : ' pulse'); }
    else { const m = this.slim(); if (m) { html = `<div class="in"><div class="t">${m}</div></div>`; cls = 'show slim'; } }
    const sig = cls + html; if (force || sig !== this._sig) { this._sig = sig; c.innerHTML = html; c.className = cls; }
    const kk = this.keysOn; this.keysEl.classList.toggle('show', kk); this.tag.classList.toggle('show', !kk);
  }
}
