// Containers and what is in them (Systems Nominal). Every locker, cabinet, first-aid box, shelf, rack, tool board and
// hose reel on a wall, and every drawer unit, crate, shelving bay, sample fridge, suit rack and desk on the floor, holds
// a fixed list of real things (docs/ship-inventory via assets/data/ship-items.json). Open it with E, see every item,
// take one, put one back. What you take does something:
//   tool    a handheld (tricorder, spanner, hand lamp, hypospray...) goes on your belt (js/kit.js), five at most
//   heal    first-aid stock: you patch yourself up (+15 health), one used
//   cell    a charged power cell: +1 zapper charge
//   thing   anything else: you carry it in your hands ([G] puts it down, or stow it in another container)
// Contents are made once per container from the run's seed (the same locker always holds the same things in a run) and
// then remembered: what you take is gone from it, what you stow is there when you come back.
//
// Two halves, as in js/panels.js: Stowage (plain data, no DOM: tools/test.mjs node section 'stowage') and StowUI (the
// sheet on screen, a live ui layer like a station panel: the ship keeps running while you rummage).
import { fixtureList } from './items.js';
import { HANDHELDS } from './handhelds.js';

// floor props that open like a container: name, which fixture's stock list they draw from, how many lines they hold
export const STOW_PROPS = {
  drawers: { name: 'drawer unit', fx: 'locker', cap: 8 },
  crate: { name: 'cargo crate', fx: 'rack', cap: 8 },
  shelving: { name: 'shelving bay', fx: 'shelf', cap: 10 },
  samplefridge: { name: 'sample fridge', fx: 'medcab', cap: 6 },
  suitrack: { name: 'EV suit rack', fx: 'locker', cap: 5, extra: [['EV suit, sized, with helmet', 3]] },
  injector_crate: { name: 'injector crate', fx: 'rack', cap: 5, extra: [['Plasma injector, spare, sealed', 2]] },
  desk: { name: 'desk drawer', fx: 'locker', cap: 4 },
  locker: { name: 'locker', fx: 'locker', cap: 6 },
  workbench: { name: 'workbench drawers', fx: 'toolboard', cap: 7 },
};
// wall fixtures (world.searchSites): their own stock lists
export const STOW_FIXTURES = { locker: 'locker', medcab: 'medicine cabinet', kit: 'first-aid box', shelf: 'shelf', rack: 'storage rack', toolboard: 'tool board', hose: 'hose reel' };
export const stowName = (kind) => STOW_PROPS[kind]?.name || STOW_FIXTURES[kind] || kind;
export const isStowProp = (kind) => !!STOW_PROPS[kind];

const TRICORDER = { engineering: 'tricorder_eng', plant: 'tricorder_eng', workshop: 'tricorder_eng', sickbay: 'tricorder_med', morgue: 'tricorder_med', lab: 'tricorder_sci', arboretum: 'tricorder_sci', armory: 'tricorder_sec', brig: 'tricorder_sec' };
// what a stock line is, by its words: [pattern, use, handheld id (for tools)]
const USES = [
  [/hydrospanner/i, 'tool', 'hydrospanner'], [/plasma torch|cutting torch/i, 'tool', 'plasma_torch'], [/hypospray/i, 'tool', 'hypospray'], [/dermal/i, 'tool', 'dermal'],
  [/laser scalpel/i, 'tool', 'scalpel'], [/\bpry bar|crowbar/i, 'tool', 'crowbar'], [/extinguisher/i, 'tool', 'extinguisher'], [/\bbroom\b/i, 'tool', 'broom'], [/\bmop\b/i, 'tool', 'mop'],
  [/tricorder|scan-o-matic/i, 'tool', 'tricorder'], [/\bpadd\b(?!.*stack)/i, 'tool', 'padd'], [/tool ?bag|tool ?kit\b|service toolkit/i, 'tool', 'toolbag'],
  [/\bspanner\b|\bwrench\b/i, 'tool', 'spanner'], [/flashlight|hand lamp|tactical torch|work light/i, 'tool', 'flashlight'], [/cargo hook/i, 'tool', 'cargo_hook'],
  [/first.?aid|trauma kit|burn gel|dressing|bandage|medkit/i, 'heal', null], [/power cell|battery pack|charged cell/i, 'cell', null],
];
export function classifyStock(name, room = 'corridor') {
  for (const [re, use, id] of USES) if (re.test(name)) {
    const h = id === 'tricorder' ? TRICORDER[room] || 'tricorder_eng' : id;
    if (use === 'tool' && !HANDHELDS[h]) continue;
    return { use, tool: use === 'tool' ? h : null };
  }
  return { use: 'thing', tool: null };
}
const short = (s) => String(s).replace(/\s*\((on|in) [^)]*\)\s*$/i, '').trim();
// string hash -> 0..1 stream (the same container gives the same contents for a run seed)
function rng(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export class Stowage {
  // data: optional ship-items.json (tests); without it the loaded game data (js/items.js) is used
  constructor({ seed = 1, data = undefined } = {}) { this.seed = seed; this.data = data; this.map = new Map(); }
  // a stable key for a container: deck number, tile, kind
  static key(deck, tx, ty, kind) { return `${deck}:${tx},${ty}:${kind}`; }
  // the container's lines, made on first look. room: the room type it stands in; kind: fixture or prop kind
  contents(key, room = 'corridor', kind = 'locker') {
    if (this.map.has(key)) return this.map.get(key);
    const P = STOW_PROPS[kind], fx = P?.fx || kind, own = fixtureList(room, fx, this.data), list = own.length >= 3 ? own : [...own, ...fixtureList('corridor', fx, this.data).filter(x => !own.includes(x))], r = rng(`${this.seed}|${key}|${room}`);
    const cap = P?.cap || 6, n = Math.min(list.length, Math.max(3, Math.round(cap * (0.55 + r() * 0.45)))), pick = new Set();
    for (let g = 0; g < 60 && pick.size < n; g++) pick.add(Math.floor(r() * list.length));
    const lines = [...(P?.extra || []), ...[...pick].sort((a, b) => a - b).map(i => list[i])].map(([name, qty]) => {
      const nm = short(name), c = classifyStock(nm, room);
      return { name: nm, qty: Math.max(1, Math.min(+qty || 1, c.use === 'thing' ? 99 : 4)), ...c };
    });
    const out = { key, room, kind, name: stowName(kind), lines }; this.map.set(key, out); return out;
  }
  // take one of line i: returns { name, use, tool } (what you now have) or null. The line goes when its last one is taken.
  take(key, i) {
    const c = this.map.get(key), l = c?.lines[i]; if (!l || l.qty <= 0) return null;
    l.qty--; if (l.qty <= 0) c.lines.splice(i, 1);
    const inst = l.insts?.pop();
    return { name: l.name, use: l.use, tool: l.tool, ...(l.own && { own: l.own }), ...(inst && { inst }) };
  }
  // is there room for it? 24 lines at most, more of what is there already always fits
  room(key, name) { const c = this.map.get(key); return !!c && (c.lines.length < 24 || c.lines.some(l => l.name === name)); }
  // put one back (or something new in): merges with a line of the same name
  put(key, item) {
    const c = this.map.get(key); if (!c || !item?.name || !this.room(key, item.name)) return false;
    const l = c.lines.find(x => x.name === item.name); if (l) l.qty++; else c.lines.push({ name: item.name, qty: 1, use: item.use || classifyStock(item.name, c.room).use, tool: item.tool || null });
    if (item.own) (l || c.lines[c.lines.length - 1]).own = item.own;   // a meal or a drink of yours stays one ('Eat' / 'Drink')
    if (item.inst) { const m = l || c.lines[c.lines.length - 1]; (m.insts ||= []).push(item.inst); }   // a tool of yours keeps its wear and charge
    return true;
  }
  count(key) { return (this.map.get(key)?.lines || []).reduce((s, l) => s + l.qty, 0); }
  toJSON() { return { seed: this.seed, map: [...this.map.values()] }; }
  load(o) { if (!o || !Array.isArray(o.map)) return this; this.map = new Map(o.map.filter(c => c && typeof c.key === 'string' && Array.isArray(c.lines)).map(c => [c.key, c])); return this; }
}

// ---------------------------------------------------------------- the container on screen
const CSS = `
#sn-stow{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,94vw);max-height:84vh;overflow:auto;z-index:60;display:none;
  font:14px/1.3 'Antonio','Arial Narrow',sans-serif;color:#f3d9a9;background:rgba(6,8,14,.93);border:2px solid #9aa7ff;border-radius:6px 22px 6px 22px;padding:14px 18px 16px;box-shadow:0 0 40px #0009}
#sn-stow.show{display:block}
#sn-stow h2{margin:0;font-size:22px;letter-spacing:.06em;text-transform:uppercase;color:#9aa7ff}
#sn-stow .sub{color:#9aa7c7;margin:0 0 8px}
#sn-stow .ln{display:flex;align-items:center;gap:8px;margin:3px 0;padding:3px 6px;border-radius:8px;background:#ffffff08}
#sn-stow .ln .k{width:18px;color:#9aa7c7;text-align:right}
#sn-stow .ln .n{flex:1}
#sn-stow .ln .q{min-width:34px;text-align:right;font-variant-numeric:tabular-nums;color:#ffd08a}
#sn-stow .ln .u{min-width:54px;font-size:12px;color:#9aa7c7;text-transform:uppercase}
#sn-stow button{font:inherit;color:#05070c;background:#f7a541;border:0;border-radius:12px;padding:3px 12px;cursor:pointer}
#sn-stow button:hover{filter:brightness(1.15)}
#sn-stow .x{float:right;background:#555b6e;color:#f3d9a9}
#sn-stow .put{margin-top:10px;display:flex;gap:8px;flex-wrap:wrap}
#sn-stow .put button{background:#9aa7ff}
#sn-stow .empty{color:#9aa7c7;font-style:italic;margin:6px 0}
body.touch #sn-stow button{min-height:40px;min-width:64px}
#sn-stow .foot{margin-top:10px;color:#9aa7c7;font-size:12px}`;
const USE_LABEL = { tool: 'belt', heal: 'use', cell: 'carry', thing: 'carry' };

export class StowUI {
  // o: { stow: () => Stowage, take(item, cont) -> { ok, why } (the game gives you the thing), stowables() -> [{ id, name, use, tool }]
  //      (what you could put in: your carried item, the tool in your hand), put(id, cont) -> item or null (takes it off you), ui, say }
  constructor(o = {}) {
    this.o = o; this.cur = null; this.el = null;
    if (typeof document === 'undefined') return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.el = document.createElement('div'); this.el.id = 'sn-stow'; this.el.className = 'ui-layer'; document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (!b) return; if (b.dataset.close != null) this.hide(); else if (b.dataset.take != null) this.takeAt(+b.dataset.take); else if (b.dataset.put) this.putIn(b.dataset.put); });
  }
  get open() { return !!this.cur; }
  // c: { key, room, kind } of a container
  show(c) { if (!this.el || !this.o.stow?.()) return false; this.cur = this.o.stow().contents(c.key, c.room, c.kind); this.render(); this.el.classList.add('show'); this.o.ui?.open('stow', { live: true, close: () => this.hide(true), key: (e) => this.key(e) }); return true; }
  hide(fromUI = false) { if (!this.cur) return; this.cur = null; this.el?.classList.remove('show'); if (!fromUI) this.o.ui?.closed('stow'); }
  key(e) {
    if (e.code === 'KeyE' && !e.repeat) { this.hide(); return true; }
    const m = /^Digit([1-9])$/.exec(e.code); if (m) this.takeAt(+m[1] - 1);
    return true;
  }
  takeAt(i) {
    const c = this.cur, l = c?.lines[i]; if (!l) return null;
    const r = this.o.take?.({ name: l.name, use: l.use, tool: l.tool, own: l.own, inst: l.insts?.at(-1) }, c) || { ok: false, why: 'Nothing happens.' };
    if (!r.ok) { this.o.say?.(r.why, 'warn'); this.render(); return r; }
    this.o.stow().take(c.key, i); this.render(); return r;
  }
  putIn(id) { const c = this.cur; if (!c) return null; const w = this.o.stowables?.().find(s => s.id === id); if (w && !this.o.stow().room(c.key, w.name)) { this.o.say?.(`The ${c.name} is full.`, 'warn'); return null; } const it = this.o.put?.(id, c); if (it) { this.o.stow().put(c.key, it); this.o.say?.(`You stow the ${it.name} in the ${c.name}.`, 'good'); } this.render(); return it; }
  render() {
    if (!this.el || !this.cur) return; const c = this.cur, esc = (s) => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const lines = c.lines.map((l, i) => `<div class="ln"><span class="k">${i < 9 ? i + 1 : ''}</span><span class="n">${esc(l.name)}</span><span class="q">×${l.qty}</span><span class="u">${USE_LABEL[l.use]}</span><button data-take="${i}">Take</button></div>`).join('');
    const puts = (this.o.stowables?.() || []).map(s => `<button data-put="${esc(s.id)}">Stow ${esc(s.name)}</button>`).join('');
    const T = document.body.classList.contains('touch');   // no key names on a phone
    this.el.innerHTML = `<button class="x" data-close>${T ? 'Close' : 'Close [E]'}</button><h2>${esc(c.name)}</h2><div class="sub">${esc(c.room === 'corridor' ? 'corridor' : this.o.place?.(c.room) || c.room)} · ${c.lines.reduce((s, l) => s + l.qty, 0)} items</div>` +
      (lines || '<div class="empty">Empty.</div>') + (puts ? `<div class="put">${puts}</div>` : '') + `<div class="foot">${T ? 'Tap Take, or stow what you carry' : 'Click Take or press 1 to 9 · stow what you carry · E or Esc to close'}</div>`;
  }
}
