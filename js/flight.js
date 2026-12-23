// The shuttle's eight seconds between the ship and an away site (js/main.js startAway / endAway): stars going by, the shuttle on a line
// from one name to the other. It covers the black of fade() and takes no input. Reduce motion (body.rm): the stars stand still.
const CSS = `
#flight{position:fixed;inset:0;z-index:40;overflow:hidden;background:#2b2650;opacity:0;pointer-events:none;transition:opacity .5s;color:#fff;font-family:var(--f-d,'Helvetica Neue',Arial,sans-serif)}
#flight.on{opacity:1}
#flight .st{position:absolute;inset:0 -70rem 0 0;background-repeat:repeat;animation:fl-st linear infinite}
@keyframes fl-st{to{transform:translateX(-60rem)}}
#flight .bx{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(86vw,38rem)}
#flight svg{position:relative;display:block;width:10rem;height:auto;animation:fl-go linear both}
@keyframes fl-go{from{left:0}to{left:calc(100% - 10rem)}}
#flight .ln{height:.5rem;margin:.7rem 0 .6rem;border:.2rem solid #17131f;outline:.15rem solid #5b7bd5;border-radius:1rem;background:#4b4262;overflow:hidden}
#flight .ln i{display:block;height:100%;width:100%;background:#ffd23c;transform-origin:0 50%;animation:fl-ln linear both}
@keyframes fl-ln{from{transform:scaleX(0)}}
#flight .nm{display:flex;justify-content:space-between;gap:1rem;font-weight:700;font-size:1.125rem;line-height:1.2}#flight .nm b:last-child{text-align:right;color:#ffd23c}
body.rm #flight .st{animation:none}`;
// a snub cream shuttle in the game's ink-line style, nose to the right
const SHUTTLE = `<svg viewBox="0 0 200 100" aria-hidden="true"><g stroke="#17131f" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"><path d="M24 66 6 74 24 82Z" fill="#7fe0ff"/><path d="M34 26 24 6h20l22 20Z" fill="#ff7a62"/><path d="M30 26h92q40 4 62 32 6 10-8 12H30q-12 0-12-12V38q0-12 12-12Z" fill="#ffe9c2"/><path d="M112 34q32 4 48 24h-48Z" fill="#46b8ff"/><path d="M34 40h18v14H34ZM64 40h18v14H64Z" fill="#46b8ff"/><rect x="24" y="66" width="118" height="17" rx="8" fill="#5b7bd5"/><path d="M120 66h14q8 0 8 8t-8 9h-14Z" fill="#ffd23c"/></g></svg>`;
/** one sheet of stars, 60 rem square, that joins up with itself: n dots of radius r (a fixed scatter, so every flight looks the same) */
function stars(n, r, seed) {
  let a = seed, out = ''; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647, col = ['#fff', '#dfe6ff', '#ffe9c2', '#9fb0ff'];
  for (let i = 0; i < n; i++) out += `<circle cx="${Math.round(10 + rnd() * 940)}" cy="${Math.round(10 + rnd() * 940)}" r="${(r * (0.6 + rnd() * 0.8)).toFixed(1)}" fill="${col[Math.floor(rnd() * 4)]}"/>`;
  return `background-image:url('data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="960" viewBox="0 0 960 960">${out}</svg>`)}');background-size:60rem 60rem`;
}
let el = null, off = 0;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** from / to: names. secs: how long the flight takes */
export function showFlight(from, to, secs) {
  if (typeof document === 'undefined') return; clearTimeout(off);
  if (!el) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); el = document.createElement('div'); el.id = 'flight'; document.body.appendChild(el); }
  el.innerHTML = `<div class="st" style="animation-duration:14s;${stars(70, 2, 7)}"></div><div class="st" style="animation-duration:6s;${stars(22, 3.4, 99)}"></div><div class="bx">${SHUTTLE}<div class="ln"><i></i></div><div class="nm"><b>${esc(from)}</b><b>${esc(to)}</b></div></div>`;
  for (const n of el.querySelectorAll('svg, .ln i')) n.style.animationDuration = `${secs}s`;
  void el.offsetWidth; el.classList.add('on'); off = setTimeout(hideFlight, (secs + 4) * 1000);   // never left standing if the landing fails
}
export function hideFlight() { clearTimeout(off); if (!el) return; el.classList.remove('on'); off = setTimeout(() => { if (el) el.innerHTML = ''; }, 600); }
