// Being a good guest on a phone (and not humming on from a hidden tab on a PC):
//   - away: another app, a locked screen or another tab stops the sound; on a phone the watch pauses too, so you come back to where you were
//   - full screen: Begin, Resume and the like take the whole screen (Settings: Full screen). Leaving it with the phone's back gesture pauses
//   - awake: the screen does not dim while you are on watch
//   - touch: a short tick under the thumb, a longer one when you are hurt, two when something will not work (Settings: Vibration)
// Everything is asked for and may be refused; the game never waits for it.
//   mountPhone({ G, CFG, sound, touch, save, win })   -> { tick(dt), buzz(ms), full(), state }       tests: tools/test-touch.mjs
export const FULL_ON = '#begin, #resume, #cont, #whogo, #boot-go, #ui-resume, #bd-brief button';   // buttons that lead into the game

export function mountPhone({ G, CFG, sound, touch, save = () => {}, win = window }) {
  const doc = win.document, nav = win.navigator, state = { hidden: false, awake: false, full: 0, buzzes: 0 }; let lock = null, asking = false, t = 0, hp = null;
  const watching = () => ['play', 'talk', 'ride', 'lift', 'select'].includes(G.phase);
  const isFull = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);

  // ---- away and back
  doc.addEventListener('visibilitychange', () => {
    state.hidden = doc.visibilityState === 'hidden'; const c = sound.ctx;
    try { const r = c && (state.hidden ? c.suspend?.() : c.resume?.()); r?.catch?.(() => {}); if (state.hidden) win.speechSynthesis?.cancel?.(); } catch { /* the sound is not worth a stop */ }
    if (state.hidden) { lock = null; state.awake = false; if (touch) pause(); }
  });
  const pause = () => { if (G.phase === 'play' && !G.menuPause && !G.hands?.open && !G.jobgame?.active) G.menus?.scriptPause?.(); };

  // ---- the screen stays on during a watch; the browser drops the lock whenever the page is hidden
  const stayAwake = async () => {
    if (asking || lock || !nav.wakeLock || doc.visibilityState === 'hidden') return; asking = true;
    try { const l = await nav.wakeLock.request('screen'); lock = l; state.awake = true; l.addEventListener?.('release', () => { if (lock === l) { lock = null; state.awake = false; } }); } catch { /* battery saver, or not allowed */ }
    asking = false;
  };

  // ---- full screen
  const full = () => {
    const el = doc.documentElement, ask = el.requestFullscreen || el.webkitRequestFullscreen; if (!touch || CFG.full === false || isFull() || !ask) return false;
    state.full++; try { const r = ask.call(el, { navigationUI: 'hide' }); r?.catch?.(() => {}); } catch { /* refused */ } return true;
  };
  if (touch) {
    doc.addEventListener('click', (e) => { if (e.target.closest?.(FULL_ON)) full(); }, true);
    doc.addEventListener('fullscreenchange', () => { if (!isFull()) pause(); });
  }

  // ---- vibration
  const buzz = (ms) => { if (!touch || CFG.buzz === false || CFG.calm || !nav.vibrate) return false; if (nav.userActivation && !nav.userActivation.hasBeenActive) return false; state.buzzes++; try { return nav.vibrate(ms); } catch { return false; } };
  if (touch && sound.denied) { const was = sound.denied; sound.denied = function (...a) { buzz([18, 50, 18]); return was.apply(this, a); }; }

  // ---- settings: two rows that only a phone shows
  if (touch) {
    const box = doc.querySelector('.settings'); for (const [key, text, title] of [['full', 'Full screen', 'Hides the address bar while you play'], ['buzz', 'Vibration', 'A light tick when you press a button, longer when you are hurt']]) {
      if (!box) break; const l = doc.createElement('label'), i = doc.createElement('input'); l.title = title; i.type = 'checkbox'; i.id = 'ph-' + key; i.checked = CFG[key] !== false; l.append(i, ' ' + text); box.appendChild(l);
      i.addEventListener('change', () => { CFG[key] = i.checked; save(); if (key === 'full' && !i.checked && isFull()) doc.exitFullscreen?.()?.catch?.(() => {}); if (key === 'buzz') buzz(30); });
    }
  }
  return { state, buzz, full, tick(dt) {
    if (hp != null && G.hp < hp - 0.9) buzz(Math.min(120, 30 + (hp - G.hp) * 4)); if (watching() || hp == null) hp = G.hp ?? null;
    if ((t -= dt) > 0) return; t = 3; if (watching()) stayAwake(); else if (lock && G.phase !== 'paused') { lock.release?.()?.catch?.(() => {}); lock = null; state.awake = false; }
  } };
}
