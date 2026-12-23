// The galaxy around the sector (Systems Nominal): about forty star systems joined by warp lanes, made from the run's seed,
// so every voyage has its own map. The ship starts in the home system (the sector js/space.js has always made for the seed);
// every other system gets its own star class and a theme that adds contacts (a wreck field, a trade hub, a nebula, more
// anomalies), and so its own away sites. Plain data and logic, no DOM: js/space.js owns one (space.galaxy) and saves it
// with the sector; the Navigation panel (js/panels.js) shows the star chart and lays in a warp jump along a lane.
//
// A jump goes to a system one lane away. The ship has to be clear of the star (half an AU) with warp to spare; it sits in the
// warp corridor for a few seconds per light year and comes out near the new system's home planet. Drop out of warp on the
// way and the jump is lost (the ship stays where it was). Flying out past the edge of a system still works: the ship comes
// into the next system along a lane, the one that lies closest to the way she was going.
//
// What the chart knows: systems visited, and systems charted (one lane from where you have been, or picked up by a
// long-range scan within 20 ly). Uncharted stars show as plain dots with no name, class or theme.

export const N_SYSTEMS = 40;
export const RADIUS_LY = 46;
export const SCAN_LY = 20;
export const JUMP_CLEAR_AU = 0.5;
export const jumpSecs = (ly) => Math.round(5 + ly * 1.4);

// star classes: [weight, colour, radius km, planets min..max, label]
export const STAR_CLASSES = {
  M: { w: 28, color: 0xff9a6a, r: 3e5, planets: [3, 5], label: 'red dwarf' },
  K: { w: 22, color: 0xffc58a, r: 5.5e5, planets: [4, 6], label: 'orange star' },
  G: { w: 16, color: 0xffe2a8, r: 7e5, planets: [4, 7], label: 'yellow star' },
  F: { w: 10, color: 0xfff3d6, r: 9e5, planets: [4, 7], label: 'white star' },
  A: { w: 6, color: 0xe6eeff, r: 1.3e6, planets: [3, 6], label: 'blue-white star' },
  B: { w: 3, color: 0xa8c4ff, r: 3e6, planets: [2, 5], label: 'blue giant' },
  D: { w: 4, color: 0xdfe8ff, r: 1e4, planets: [1, 3], label: 'white dwarf' },
  binary: { w: 5, color: 0xffd8a0, r: 6e5, planets: [3, 6], label: 'binary star' },
};
// themes: what the system holds beyond its planets (js/space.js makeSector adds the contacts)
export const THEMES = {
  quiet: { w: 30, label: 'quiet system' },
  frontier: { w: 12, label: 'frontier outpost' },
  trade: { w: 10, label: 'trade hub' },
  graveyard: { w: 9, label: 'wreck field' },
  nebula: { w: 10, label: 'inside a nebula' },
  belt: { w: 10, label: 'rich asteroid belts' },
  anomaly: { w: 8, label: 'subspace anomalies' },
};
const SYL1 = ['Ka', 'Ve', 'Tor', 'Mi', 'Sal', 'Dre', 'Or', 'Bel', 'Ix', 'Qua', 'Ren', 'Tha', 'Ul', 'Zan', 'Cor', 'Ae', 'Nev', 'Phi', 'Sor', 'Lyr'];
const SYL2 = ['ra', 'len', 'tis', 'mor', 'vek', 'dun', 'sai', 'qor', 'bis', 'nol', 'thar', 'ven', 'cai', 'dra', 'mia', 'ros'];
const SYL3 = ['', '', '', ' Prime', ' Minor', 'ia', 'on', 'us', 'ar', ' Reach'];

function rng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const weighted = (r, table) => { const e = Object.entries(table), tot = e.reduce((s, [, v]) => s + v.w, 0); let x = r() * tot; for (const [k, v] of e) if ((x -= v.w) < 0) return k; return e[0][0]; };
export const lyBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// the map: systems [{ id, name, x, y, seed, cls, theme, home }], lanes [[i, j]]. Deterministic for a seed.
// homeName: the name js/space.js gave the home system's star (so the chart and the sector agree).
export function makeGalaxy(seed = 1, homeName = 'Home') {
  const r = rng(hash(`galaxy|${seed}`)), sys = [], names = new Set([homeName]);
  sys.push({ id: 's0', name: homeName, x: 0, y: 0, seed: seed >>> 0, cls: 'G', theme: 'quiet', home: true });
  for (let tries = 0; sys.length < N_SYSTEMS && tries < 4000; tries++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * RADIUS_LY, x = Math.cos(a) * d, y = Math.sin(a) * d;
    if (sys.some(s => Math.hypot(s.x - x, s.y - y) < 4.5)) continue;
    let name; do { name = SYL1[Math.floor(r() * SYL1.length)] + SYL2[Math.floor(r() * SYL2.length)] + SYL3[Math.floor(r() * SYL3.length)]; } while (names.has(name));
    names.add(name);
    const i = sys.length;
    sys.push({ id: `s${i}`, name, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, seed: hash(`${seed}|sys|${i}`), cls: weighted(r, STAR_CLASSES), theme: weighted(r, THEMES), home: false });
  }
  // lanes: a spanning tree (so every system can be reached) plus each system's two nearest neighbours
  const key = (i, j) => i < j ? `${i}-${j}` : `${j}-${i}`, lanes = new Map(), inTree = new Set([0]);
  while (inTree.size < sys.length) {
    let best = null;
    for (const i of inTree) for (let j = 0; j < sys.length; j++) if (!inTree.has(j)) { const d = lyBetween(sys[i], sys[j]); if (!best || d < best[2]) best = [i, j, d]; }
    lanes.set(key(best[0], best[1]), [Math.min(best[0], best[1]), Math.max(best[0], best[1])]); inTree.add(best[1]);
  }
  sys.forEach((s, i) => sys.map((t, j) => [j, lyBetween(s, t)]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]).slice(0, 2)
    .forEach(([j, d]) => { if (d < 14) lanes.set(key(i, j), [Math.min(i, j), Math.max(i, j)]); }));
  return { seed, systems: sys, lanes: [...lanes.values()] };
}

export class Galaxy {
  constructor({ seed = 1, homeName = 'Home' } = {}) {
    this.map = makeGalaxy(seed, homeName); this.cur = 's0'; this.visited = new Set(['s0']); this.charted = new Set(); this.pick = null; this.chartAround('s0');
  }
  get systems() { return this.map.systems; }
  sys(id) { return this.map.systems.find(s => s.id === id) || null; }
  current() { return this.sys(this.cur); }
  bySeed(seed) { return this.map.systems.find(s => s.seed === (seed >>> 0)) || null; }
  idx(id) { return +String(id).slice(1); }
  neighbours(id = this.cur) { const i = this.idx(id); return this.map.lanes.filter(l => l[0] === i || l[1] === i).map(l => this.map.systems[l[0] === i ? l[1] : l[0]]).sort((a, b) => lyBetween(this.sys(id), a) - lyBetween(this.sys(id), b)); }
  linked(a, b) { const i = this.idx(a), j = this.idx(b); return this.map.lanes.some(l => (l[0] === i && l[1] === j) || (l[0] === j && l[1] === i)); }
  ly(a, b = this.cur) { const s = typeof a === 'string' ? this.sys(a) : a, t = typeof b === 'string' ? this.sys(b) : b; return s && t ? lyBetween(s, t) : Infinity; }
  known(id) { return this.visited.has(id) || this.charted.has(id); }
  chartAround(id) { for (const n of this.neighbours(id)) this.charted.add(n.id); }
  longRange() { const c = this.current(); let n = 0; for (const s of this.map.systems) if (!this.known(s.id) && lyBetween(c, s) <= SCAN_LY) { this.charted.add(s.id); n++; } return n; }
  // the profile makeSector uses for a system (null for the home system: it keeps the sector it always had)
  profile(s) { s = typeof s === 'string' ? this.sys(s) : s; return !s || s.home ? null : { name: s.name, cls: s.cls, theme: s.theme }; }
  label(s) { s = typeof s === 'string' ? this.sys(s) : s; if (!s) return 'none'; return this.known(s.id) ? s.name : `Uncharted star (${s.id})`; }
  describe(s) { s = typeof s === 'string' ? this.sys(s) : s; if (!s) return ''; if (!this.known(s.id)) return 'no data'; return s.home ? 'yellow star, home system' : `${STAR_CLASSES[s.cls].label}, ${THEMES[s.theme].label}`; }
  // arrived in a system (by a jump, or flying out past the edge)
  enter(id) { if (!this.sys(id)) return false; if (id !== this.cur) this.prev = this.cur; this.cur = id; this.visited.add(id); this.charted.delete(id); this.chartAround(id); if (this.pick && !this.linked(this.cur, this.pick)) this.pick = null; return true; }
  // flying out of the system heading dx, dz (km, the sector's x and z): the lane that points most nearly that way, somewhere new
  // before somewhere seen, and back where she just came from only when she points straight at it or there is no other lane (she used to swing between two systems all watch)
  exitToward(dx, dz) { const c = this.current(), L = Math.hypot(dx, dz) || 1; let best = null; for (const n of this.neighbours()) { const vx = n.x - c.x, vy = n.y - c.y, cos = (vx * dx + vy * dz) / ((Math.hypot(vx, vy) || 1) * L), score = cos - (cos > 0.97 ? 0 : n.id === this.prev ? 3 : this.visited.has(n.id) ? 1.2 : 0); if (!best || score > best[1]) best = [n, score]; } return best?.[0] || null; }
  stats() { return { visited: this.visited.size, charted: this.charted.size, total: this.map.systems.length }; }
  toJSON() { return { seed: this.map.seed, cur: this.cur, visited: [...this.visited], charted: [...this.charted], pick: this.pick }; }
  load(o) {
    if (!o || typeof o !== 'object') return this;
    const ok = (id) => typeof id === 'string' && !!this.sys(id);
    if (Array.isArray(o.visited)) for (const id of o.visited.slice(0, 64)) if (ok(id)) this.visited.add(id);
    if (Array.isArray(o.charted)) for (const id of o.charted.slice(0, 64)) if (ok(id)) this.charted.add(id);
    if (ok(o.cur)) { this.cur = o.cur; this.visited.add(o.cur); this.charted.delete(o.cur); this.chartAround(o.cur); }
    if (ok(o.pick) && this.linked(this.cur, o.pick)) this.pick = o.pick;
    return this;
  }
}

// the star chart as an SVG string (the Navigation panel draws it). Visited and charted systems with their lanes, uncharted
// stars as dim dots; the ship's system ringed, the picked destination marked, a jump under way drawn as a dashed line.
export function chartSVG(g, { w = 320, h = 240, jump = null } = {}) {
  const s = Math.min(w, h) / (RADIUS_LY * 2 + 8), cx = w / 2, cy = h / 2, P = (q) => [Math.round((cx + q.x * s) * 10) / 10, Math.round((cy - q.y * s) * 10) / 10];
  const hex = (n) => '#' + n.toString(16).padStart(6, '0'), esc = (t) => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Star chart" style="background:#05070d;border-radius:10px">`;
  for (const [i, j] of g.map.lanes) { const a = g.map.systems[i], b = g.map.systems[j]; if (!(g.known(a.id) && g.known(b.id))) continue; const [x1, y1] = P(a), [x2, y2] = P(b), lit = a.id === g.cur || b.id === g.cur;
    o += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${lit ? '#9aa7ff' : '#3a4260'}" stroke-width="${lit ? 1.4 : 0.8}"/>`; }
  if (jump) { const a = g.current(), b = g.sys(jump.to); if (a && b) { const [x1, y1] = P(a), [x2, y2] = P(b); o += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#f7a541" stroke-width="2" stroke-dasharray="4 3"/>`; } }
  for (const q of g.map.systems) {
    const [x, y] = P(q), k = g.known(q.id), here = q.id === g.cur;
    o += `<circle cx="${x}" cy="${y}" r="${here ? 3.4 : k ? 2.6 : 1.4}" fill="${k ? hex(STAR_CLASSES[q.cls].color) : '#4a5066'}" data-sys="${q.id}"/>`;
    if (here) o += `<circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#7fd37a" stroke-width="1.5"/>`;
    if (q.id === g.pick) o += `<circle cx="${x}" cy="${y}" r="6" fill="none" stroke="#f7a541" stroke-width="1.5"/>`;
    if (here || q.id === g.pick || (k && g.linked(g.cur, q.id))) o += `<text x="${x + 6}" y="${y - 5}" font-size="9" fill="${here ? '#7fd37a' : '#f3d9a9'}" font-family="Antonio, Arial Narrow, sans-serif">${esc(g.label(q))}</text>`;
  }
  const st = g.stats();
  o += `<text x="8" y="${h - 8}" font-size="9" fill="#8a93ad" font-family="Antonio, Arial Narrow, sans-serif">${st.visited} visited · ${st.charted} charted · ${st.total} stars</text></svg>`;
  return o;
}
