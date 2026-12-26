// Conduit: the ship's own console look (css/conduit.css, docs/conduit.md). A pipe runs round the edge of the view and every box is bolted to it.
// Presentation only: this file reads the DOM the game already writes and never changes game state.
//   - body.cdt switches the look on; css/conduit.css is scoped to it
//   - setRoom(id, stripe) (js/main.js, every frame): the pipes take the room's paint colour, so the frame belongs to the room you stand in
//   - the eight-sided panels are nine-slice SVG pictures (border-image), rebuilt when the colour changes
//   - two side columns (#cdt-l, #cdt-r) hold the corner panels, so nothing in a corner can cover its neighbour
//   - key names in prompts become key caps; on a phone they become the name of the on-screen button
//   - on a phone there is one message slot: the most important message shows, the others wait
// No imports: the start screen is dressed before the game itself has loaded.

export const INK = '#17131f', CREAM = '#ffe9c2', PANEL = '#241d33', YELLOW = '#ffd23c', CORAL = '#ff8069', HALL = 0x5f82d8;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** '#rrggbb' or 0xrrggbb -> [h 0..360, s 0..1, l 0..1] */
export function toHsl(c) {
  const n = typeof c === 'number' ? c : parseInt(String(c).slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l];
  const h = M === r ? (g - b) / d + (g < b ? 6 : 0) : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
export function fromHsl(h, s, l) {
  const f = (n) => { const k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
}
/** pipe colours for a room's paint: { band, shade, shine }. Lightness is held in one range, so a very dark or very pale room still reads as a painted pipe */
export function pipeColours(c) { const [h, s, l] = toHsl(c), L = clamp(l, 0.5, 0.64), S = clamp(s, 0.25, 0.9); return { band: fromHsl(h, S, L), shade: fromHsl(h, S * 0.85, L * 0.66), shine: fromHsl(h, Math.min(1, S + 0.1), Math.min(0.86, L + 0.17)) }; }

const oct = (x, y, w, h, c) => `M${x + c} ${y}H${x + w - c}L${x + w} ${y + c}V${y + h - c}L${x + w - c} ${y + h}H${x + c}L${x} ${y + h - c}V${y + c}z`;
const uri = (body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">${body}</svg>`)}")`;
/** nine-slice picture of a panel (slice 20 of 64): ink edge, coloured band, ink line, fill */
export const boxArt = (band, fill) => uri(`<path d="${oct(1.8, 1.8, 60.4, 60.4, 15)}" fill="${band}" stroke="${INK}" stroke-width="3.6"/><path d="${oct(8.6, 8.6, 46.8, 46.8, 11)}" fill="${fill}" stroke="${INK}" stroke-width="2.6"/>`);
/** nine-slice picture of a plain sign: ink edge and one flat fill */
export const signArt = (fill, edge = INK) => uri(`<path d="${oct(2.2, 2.2, 59.6, 59.6, 15)}" fill="${fill}" stroke="${edge}" stroke-width="4.4"/>`);

// ---- keys -> words. On a phone '[E]' means nothing: the text names the button instead
export const TOUCH_NAME = { E: 'Use', 'Hold E': 'Hold Use', C: 'Crouch', SPACE: 'Jump', SHIFT: 'Run', LMB: 'Strike', CLICK: 'Strike', RMB: 'Grab', G: 'Put down', V: 'Tool', X: 'More, Use tool', T: 'More, Throw', R: 'More, Cart', J: 'More, Duty', H: 'More, Radio', M: 'Map', Q: 'More, Quick menu', TAB: 'More, Ship', P: 'Pause', ESC: 'Back', K: 'More, Alert', L: 'More, Log', U: 'Beam home', Y: 'Skip training', B: 'More, HUD', F: 'More, Torch' };
/** the on-screen button for a key name, or null */
export const touchName = (k) => { const h = /^hold (.+)$/i.exec(k); if (h) { const n = touchName(h[1]); return n && `Hold ${n}`; } return TOUCH_NAME[String(k).trim().toUpperCase()] || null; };
// with a gamepad in hand: the pad button that does the key's job (js/gamepad.js), or null
const PAD_NAME = { E: 'X', C: 'B', SPACE: 'A', SHIFT: 'L3', LMB: 'RT', CLICK: 'RT', RMB: 'LT', G: '→', F: '←', M: '↓', H: '↑', X: 'R3', V: 'RB', J: 'Y', Q: 'LB', TAB: 'Back', P: 'Start', ESC: 'B' };
export const padName = (k) => { const h = /^hold (.+)$/i.exec(k); if (h) { const n = padName(h[1]); return n && `Hold ${n}`; } return PAD_NAME[String(k).trim().toUpperCase()] || null; };
/** split 'text [E] text' into [{ key }, { text }] parts */
export function keyParts(s) { return String(s).split(/(\[[^\]]{1,12}\])/).filter(t => t.trim()).map(t => /^\[[^\]]+\]$/.test(t) ? { key: t.slice(1, -1) } : { text: t.trim() }); }
/** the same line for a phone: '[E] Talk to Fraser' -> 'Use: Talk to Fraser' */
export function touchText(s) { return String(s).replace(/ \[G\] put it down(, or hand it to someone)?\.?/, '')   /* the Put down button is up while you carry something: no need to say it */.replace(/\[G\] (?:to )?put/g, 'Put').replace(/\[((?:Hold )?(?:[A-Z]|LMB|RMB|click|Tab|Esc|Space|Shift))\](\s*)/gi, (all, k, sp, at) => { const n = touchName(k); return n ? (at === 0 ? `${n}: ` : n + sp) : all; }).replace(/\b([Hh]old|[Tt]ap|[Pp]ress) ([EJKPV])\b/g, (all, how, k) => `${how} ${touchName(k)}`).replace(/\b(Strike|Grab|Use|Jump|Crouch)(:?) +\1\b/gi, '$1'); }   // 'Grab grab' says it once

// ------------------------------------------------------------------------------------------------ browser half
const has = typeof document !== 'undefined' && !!document.body;
export const conduitOn = () => has && document.body.classList.contains('cdt');
const $ = (id) => document.getElementById(id);
let curCol = null, curRoom = null; const roomSubs = new Set();
export const colours = { band: '#5f82d8', shade: '#3c58a8', shine: '#8fb0ff' };
function paint(c) {
  if (c === curCol) return; curCol = c; Object.assign(colours, pipeColours(c)); const s = document.documentElement.style;
  s.setProperty('--kb', colours.band); s.setProperty('--ks', colours.shade); s.setProperty('--kh', colours.shine);
  s.setProperty('--cd-box', boxArt(colours.band, PANEL)); s.setProperty('--cd-lit', boxArt(colours.band, CREAM)); s.setProperty('--cd-dim', boxArt(colours.shade, '#4b4262'));
  for (const f of roomSubs) f(colours);
}
/** the room the player stands in: id (null = corridor) and its paint colour (null = the hall blue) */
export function setRoom(id, stripe) {
  if (window.__game?.G?.comms?.alerts?.has?.('red')) { id = 'alert'; stripe = 0xe2412f; }   // red alert: the whole frame turns with the walls
  if (!conduitOn() || (id === curRoom && (stripe ?? HALL) === curCol)) return; curRoom = id; paint(stripe ?? HALL);
}

function mount() {
  document.body.classList.add('cdt'); const S = document.documentElement.style;
  for (const [n, f] of [['key', CREAM], ['yel', YELLOW], ['red', CORAL], ['ink', INK], ['drk', PANEL], ['mut', '#4b4262'], ['wht', '#fbfbf7'], ['grn', '#58d68d'], ['blu', '#7cc8ff']]) S.setProperty(`--cd-${n}`, signArt(f));
  paint(HALL);
  const mk = (id, tag = 'div') => { const e = document.createElement(tag); e.id = id; document.body.appendChild(e); return e; };
  const L = mk('cdt-l'), R = mk('cdt-r'), ask = mk('cdt-ask'); ask.setAttribute('role', 'status'); L.className = R.className = ask.className = 'hud';
  const pipe = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); pipe.id = 'cdt-pipe'; pipe.setAttribute('aria-hidden', 'true'); document.body.insertBefore(pipe, L);

  const draw = () => {   // the frame: up the left edge, across the top, down the right edge, with a few pipe clamps
    const W = innerWidth, H = innerHeight, r = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, up = H > W, sl = parseFloat(getComputedStyle(L).marginLeft) || 0, sr = parseFloat(getComputedStyle(R).marginRight) || 0;   // the notch, from env(safe-area-inset-*)
    const x0 = 1.375 * r + sl, x1 = W - 1.375 * r - sr, y = 1.4 * r, c = 1.5 * r, w = r * (up || H < 480 ? 0.75 : 1), d = `M${x0} ${H + 20}V${y + c}L${x0 + c} ${y}H${x1 - c}L${x1} ${y + c}V${H + 20}`;
    const cl = (x, q, v) => v ? `<rect x="${x - 0.44 * r}" y="${q - 0.88 * r}" width="${0.88 * r}" height="${1.76 * r}" rx="3"/>` : `<rect x="${x - 0.88 * r}" y="${q - 0.44 * r}" width="${1.76 * r}" height="${0.88 * r}" rx="3"/>`;
    pipe.setAttribute('viewBox', `0 0 ${W} ${H}`);
    pipe.innerHTML = `<g fill="none" stroke-linejoin="round"><path d="${d}" stroke="${INK}" stroke-width="${w + 7}"/><path d="${d}" style="stroke:var(--kb)" stroke-width="${w}"/><path d="${d}" style="stroke:var(--kh)" stroke-width="${w * 0.19}" transform="translate(${-w * 0.2} ${-w * 0.2})"/></g>`
      + `<g fill="#8a86a0" stroke="${INK}" stroke-width="3">${up ? '' : cl(W * 0.29, y, 1) + cl(W * 0.71, y, 1)}${cl(x0, H * 0.7, 0)}${cl(x1, H * (up ? 0.42 : 0.56), 0)}${up ? '' : cl(x1, H * 0.8, 0)}</g>`;
  };
  draw(); addEventListener('resize', () => setTimeout(draw, 60)); document.fonts?.ready?.then(draw);

  // corner panels move into the columns. The game rebuilds some of them on a new run, so this is checked again on the slow tick
  const adopt = () => { for (const [col, ids] of [[L, ['topleft', 'bd-board']], [R, ['mapframe', 'nv-card', 'faults', 'ac-pa', 'nv-legend']]]) for (const id of ids) { const e = $(id); if (e && e.parentNode !== col) { e.remove(); col.appendChild(e); } } };
  const touch = () => document.body.classList.contains('touch'), pad = () => document.body.classList.contains('pad-on');

  // the prompt line: the game writes '[E] Talk to ...' into #prompt every frame; this shows it as a sign with a key cap
  let asked = null;
  const askTick = () => {
    const t = $('prompt')?.textContent || '', k = (pad() ? 'p' : touch() ? 't' : 'k') + t; if (k === asked) return; asked = k;
    ask.textContent = ''; ask.classList.toggle('on', !!t.trim()); if (!t.trim()) return;
    let first = true;   // 'take the broom' beside a button reads 'Take the broom'
    for (const p of keyParts(t)) { if (p.text && first) { p.text = p.text[0].toUpperCase() + p.text.slice(1); first = false; } const n = p.key && (pad() ? padName(p.key) : touch() ? touchName(p.key) : p.key.replace(/^RMB$/, 'Right click').replace(/^LMB$/, 'Click')), e = document.createElement(p.key ? 'b' : 'span'); e.textContent = p.key ? n || p.key : p.text; ask.appendChild(e); }
  };
  // hints, tips and messages on a phone: button names instead of keys
  const words = (el) => {
    if (!el || !touch()) return; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const t = touchText(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
    for (const kb of el.querySelectorAll('kbd,.nv-k')) { const n = touchName(kb.textContent); if (n && kb.textContent !== n) kb.textContent = n; }
    for (const x of el.querySelectorAll('.x')) if (/Esc/.test(x.textContent)) x.textContent = 'Close';
  };
  const WORDS = ['toast', 'ac-banner', 'keyhint', 'nv-card', 'liftfoot', 'cb-hint', 'ac-details', 'bd-panel', 'cm-radio', 'cm-log'];
  // one message at a time on a phone, most important first (the alert card has its own place at the top: it may stand for minutes)
  const SLOT = ['cb-hint', 'cdt-ask', 'subs', 'toast', 'ac-pa', 'bd-hint', 'cm-stack'], SAID = ['cb-hint', 'toast', 'cdt-ask', 'subs', 'ac-pa', 'bd-hint', 'cm-stack'];
  const live = (e) => { if (!e || !e.textContent.trim()) return false; if (e.id === 'cdt-ask') return e.classList.contains('on'); if (e.id === 'ac-pa') return e.classList.contains('on'); if (e.id === 'cm-stack') return !!e.querySelector('.cm-line:not(.fade)'); return e.style.display !== 'none' && e.style.opacity !== '0'; };
  // a fresh message goes before the prompt for a few seconds: the prompt stays as long as you stand there, the answer to what you just did would never be seen
  let said = '', saidAt = 0;
  // somebody on the badge talks to you: their words come before a standing prompt, like a fresh message does, and other people's traffic does not push them out
  const MINE = ['cb-hint', 'cm-stack', ...SAID.filter(id => id !== 'cb-hint' && id !== 'cm-stack')];
  const mine = () => { const s = $('cm-stack'), on = !!s?.querySelector('.cm-line.me:not(.fade)') && performance.now() - (window.__game?.G?.comms?.hud?.mineAt || -1e9) < 6000; s?.classList.toggle('mine', on); return on; };
  const BOSS = ['cb-hint', 'subs', ...SAID.filter(id => id !== 'cb-hint' && id !== 'subs')];   // your boss in a career: orders and the end of the story come while you stand at something you can use
  const order = () => {
    if (mine()) return MINE; if (performance.now() < (window.__game?.G?.bossUntil || 0)) return BOSS;
    const e = $('toast'), t = live(e) ? e.textContent : ''; if (t !== said) { said = t; saidAt = performance.now(); } if (!t || e.classList.contains('npc') || performance.now() - saidAt > (e.classList.contains('warn') ? 4500 : 2600)) return SLOT;
    return SAID;
  };
  const slot = () => { if (!touch()) return; let got = false; for (const id of order()) { const e = $(id); if (!e) continue; const on = !got && live(e); got = got || on; e.classList.toggle('cdt-wait', !on); } };
  // the plate in the top left corner: how long the watch still runs
  const left = document.createElement('span'); left.id = 'cdt-left';
  const watch = () => { const D = window.__game?.G?.duty, el = $('decklbl'); if (el && !left.isConnected) el.after(left); const s = D?.shiftLen ? Math.max(0, Math.round(D.shiftLen - D.t)) : null, t = s == null ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`; if (left.textContent !== t) left.textContent = t; document.body.classList.toggle('cdt-away', !!window.__game?.G?.away); };
  const fast = () => { askTick(); slot(); };
  adopt(); setInterval(fast, 100); setInterval(() => { adopt(); watch(); for (const id of WORDS) words($(id)); }, 300);
  window.__conduit = { draw, adopt, tick() { adopt(); watch(); for (const id of WORDS) words($(id)); fast(); }, colours };
}
if (has) mount();
