// Loading overlay (#boot in index.html): one full-screen layer used twice — at page start (models, textures, lighting, crew files, uniform prewarm) and when a run
// starts (ship / crew / deck 1 generation, shader compile, every crew portrait for the radio / duty menus). The overlay's markup is static HTML and its motion is pure CSS,
// so it is on screen and animating before any module runs and keeps moving while the main thread is busy; the bar and status line are updated between chunks of work.
//   Loading.show(title, sub)       show the overlay with a fresh bar
//   Loading.set(frac, status)      0..1 bar + status text (never goes backwards within one show())
//   Loading.crew(url, name, role)  crossfade to a crew portrait + name (url null hides the card): the person being generated right now
//   Loading.ready(label, onGo, { until, onPress })   bar full: show an "enter" button; onGo() runs on click (a user gesture, so pointer lock works), then the overlay hides.
//                                  With `until` (a promise: work still finishing, e.g. the GPU warm-up), a click before it settles runs onPress() at once (the gesture: pointer
//                                  lock) and keeps the overlay up ("Almost ready…") until it settles, then onGo()
//   Loading.hide(instant)          hide now (instant = no fade; tests)
//   paint()                        resolves after the browser has had a chance to paint (rAF + a timeout fallback so a hidden tab cannot stall it)
const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
export const paint = () => new Promise((res) => { let done = false; const go = () => { if (!done) { done = true; res(); } }; if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(go, 0)); setTimeout(go, 80); });
let high = 0, slot = 0;
// one useful line while the ship is made: true in every mode and on every kind of control
const TIPS = ['The arrows on the floor lead to your next duty.', 'A yellow duty on the left is due now.', 'Running is loud and it tires you. Walking is neither.', 'Take your time on a job. Three slips and it counts as rushed.', 'Everyone aboard has a name, a post and a schedule.',
  'Lockers, crates and first-aid boxes really hold what they list. Look inside.', 'Stepping away from a marked spot keeps what you did there.', 'Broken hardware can be mended by hand. Look for sparks.', 'The lift goes straight to the deck your duty is on. That deck is marked in the lift.', 'You can sit down at any station on the bridge.'];
export const loadTip = () => 'Tip: ' + TIPS[Math.floor(Math.random() * TIPS.length)];
export const Loading = {
  show(title = 'Loading', sub = '') {
    const el = $('boot'); if (!el) return; high = 0;
    $('boot-title').textContent = title; $('boot-sub').textContent = sub; $('boot-fill').style.transform = 'scaleX(0)'; $('boot-pct').textContent = '0%'; $('boot-status').textContent = '';
    $('boot-go').style.display = 'none'; Loading.crew(null); el.classList.remove('instant'); el.classList.add('show');
  },
  set(frac, status) {
    const el = $('boot'); if (!el) return; high = Math.max(high, Math.max(0, Math.min(1, frac)));
    $('boot-fill').style.transform = `scaleX(${high.toFixed(4)})`; $('boot-pct').textContent = Math.round(high * 100) + '%'; if (status !== undefined) $('boot-status').textContent = status;
  },
  crew(url, name = '', role = '') {   // two stacked slots: the next face fades in while the previous one fades out, so it stays smooth even when it runs very fast
    const box = $('boot-crew'); if (!box) return;
    if (!url) { box.classList.remove('on'); $('boot-slot0')?.classList.remove('on'); $('boot-slot1')?.classList.remove('on'); return; }
    box.classList.add('on'); const next = $('boot-slot' + (slot ^ 1)), prev = $('boot-slot' + slot); slot ^= 1;
    next.querySelector('img').src = url; next.querySelector('b').textContent = name; next.querySelector('span').textContent = role;
    next.classList.add('on'); prev.classList.remove('on');
  },
  ready(label, onGo, { until = null, onPress = null } = {}) {
    const el = $('boot'), b = $('boot-go'); if (!el || !b) { onGo?.(); return; }
    let done = !until; until?.then(() => { done = true; });
    Loading.crew(null); Loading.set(1, 'Ready'); b.textContent = label; b.style.display = 'inline-block'; b.focus?.();
    b.onclick = (e) => {
      e.stopPropagation(); b.onclick = null;
      if (done) { Loading.hide(); onGo?.(); return; }
      onPress?.(); b.style.display = 'none'; $('boot-status').textContent = 'Almost ready…';   // still finishing (GPU warm-up): keep the overlay until it is done
      until.then(() => { Loading.hide(); onGo?.(); });
    };
  },
  hide(instant = false) { const el = $('boot'); if (!el) return; if (instant) el.classList.add('instant'); el.classList.remove('show'); },
  get visible() { return !!$('boot')?.classList.contains('show'); },
};
