// Accessibility options (release polish, step 11): text size and reduce motion. Pure helpers plus the CSS they switch;
// main.js wires the pause / title Options controls. Calm visuals, sound captions and the colour-blind palette live in main.js.
export const TEXT_SIZES = [[1, 'Normal'], [1.15, 'Large'], [1.3, 'Larger'], [1.5, 'Largest']];
export const textScale = (v) => { const n = +v; let best = 1; for (const [s] of TEXT_SIZES) if (Math.abs(s - n) < Math.abs(best - n)) best = s; return Number.isFinite(n) ? best : 1; };
// reduce motion: the saved choice, or the system setting when the player never chose
export const reduceMotion = (cfg, sysReduce) => cfg?.rm === true || (cfg?.rm !== false && !!sysReduce);
const CSS = `
body.ts-on .screen .in, body.ts-on #sn-panel, body.ts-on #fc-card, body.ts-on #fc-keys, body.ts-on #toast, body.ts-on #prompt, body.ts-on #caps > *, body.ts-on #liftui, body.ts-on #bd-end .scr, body.ts-on #bd-brief .bdc, body.ts-on #bd-menu .o, body.ts-on #tk .subt .tx, body.ts-on #tk .tl button, body.ts-on #bd-end .acts button, body.ts-on #subs > *, body.ts-on #bd-board > *, body.ts-on #cdt-ask > *, body.ts-on #ac-banner > * { zoom: var(--ui-text, 1); }
body.ts-on.touch :is(#subs, #bd-board, #ac-banner) > * { zoom: min(var(--ui-text, 1), 1.2); }   /* a phone has no room for more: what they say has to stay on the screen */
body.rm *, body.rm *::before, body.rm *::after { animation-duration: .001s !important; animation-iteration-count: 1 !important; transition-duration: .001s !important; scroll-behavior: auto !important; }
body.ts-on #bd-end .card { overflow: auto; } body.ts-on #bd-end .card > * { flex: none; } body.ts-on #bd-end :is(.scr, .acts) { overflow: visible; max-height: none; } body.ts-on #bd-end .morebelow { position: sticky; bottom: 0; background: #3b3357; }
#bd-end .scr:focus { outline: none; }
#bd-end button:focus-visible, .morebelow:focus-visible, .btn:focus-visible, .settings :focus-visible, .pace button:focus-visible { outline: 2px solid #58c9b9; outline-offset: 2px; }
`;
// doc: a document (or a stand-in with body.classList / documentElement.style / createElement / head)
export function applyA11y(doc, cfg, sysReduce = false) {
  const s = textScale(cfg?.ts ?? 1), rm = reduceMotion(cfg, sysReduce);
  if (doc.head && doc.createElement && !doc.getElementById?.('a11y-css')) { const st = doc.createElement('style'); st.id = 'a11y-css'; st.textContent = CSS; doc.head.appendChild(st); }
  doc.documentElement.style.setProperty('--ui-text', String(s));
  doc.body.classList.toggle('ts-on', s !== 1); doc.body.classList.toggle('rm', rm);
  return { ts: s, rm };
}
