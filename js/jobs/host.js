// In-room host for job modules (docs/procedures.md): turns a room job's sites into tiles of the room and wraps the module's game in the run
// interface js/worksite-ui.js already drives (markers, nav pin, LCARS checklist, item in hand, fetch at a supply point). Pure logic.
//   resolveJobSites(game, ctx, seed, { fetch })  ctx: { rect, props: [{ kind, tx, ty }], free(tx, ty) } -> [{ tx, ty, kind, prop, name, act, gear? }]
//   jobRun(mod, game, sites)                     -> run { def, sites, next, left, faults, t, limit, state 'work'|'win'|'fail'|'cancel', events, item,
//                                                   step(dt, inp), fetched(), cancel(), result(), outcome(), hint(i, frame), bad(i, frame), mech, game }
import { mulberry32 } from '../data.js';
import { propName, SUPPLY } from '../worksites.js';
import { gearKind } from '../jobnames.js';

// objects that can stand in for one another when the exact one is not in this room: a bunk for a biobed, a desk for a console
const LIKE = [['biobed', 'exam_couch', 'surgical_table', 'bunk', 'infusion_stand'], ['console', 'opsstation', 'commsstation', 'navstation', 'helm', 'sensorstation', 'secdesk', 'baycontrol', 'nursestation', 'reactorstation', 'issuecounter', 'desk'],
  ['crate', 'pallet_loaded', 'pallet', 'injector_crate', 'hoversled', 'cart'], ['shelving', 'locker', 'weaponrack', 'suitrack', 'drawers', 'samplefridge', 'reachin_cooler', 'med_dispenser', 'chargerack'],
  ['labbench', 'workbench', 'fumehood', 'maint_stand', 'counter', 'table', 'card_table', 'servery'], ['growbed', 'tree', 'plant', 'nutrient_tanks'], ['pumpskid', 'heatexch', 'buffertank', 'tank', 'scrubber'], ['relayrack', 'servers', 'fieldgen', 'fieldgen_damp']];
const PERSON = /\b(crew|crewman|casualty|nurse|officer|handler|visitor|patient|team|ensign|berth|loader|engineer|watch|seat)\b/i, DOORISH = /\b(doors?|doorway|hatch|corridor|bulkhead|wall)\b/i, HAS_DOOR = /door|cell|locker|fridge|cooler|cabinet|rack|shuttle|workpod|panel|servery/;

/** ctx.doors (js/jobnames.js doorTiles) lets a place with no object of its own have one made for it: { gear: 'panel' | 'case' | 'plate' }. Without it: a free floor tile */
export function resolveJobSites(game, ctx, seed = 1, opts = {}) {
  const rnd = mulberry32(seed >>> 0), { rect, props = [], free = () => true, doors = null } = ctx, inR = (p) => p.tx >= rect.x && p.tx < rect.x + rect.w && p.ty >= rect.y && p.ty < rect.y + rect.h;
  const mine = props.filter(inR), got = game.sites.map(() => null), used = (x, y) => got.some(s => s && s.tx === x && s.ty === y), far = (x, y, d) => got.every(s => !s || Math.hypot(s.tx - x, s.ty - y) >= d);
  const tiles = []; for (let y = rect.y; y < rect.y + rect.h; y++) for (let x = rect.x; x < rect.x + rect.w; x++) if (free(x, y) && !mine.some(p => p.tx === x && p.ty === y)) tiles.push([x, y, rnd()]);
  const step = (x, y) => Math.min(9, ...(doors || []).map(([a, b]) => Math.hypot(a - x, b - y))), inDoor = (t) => step(t[0], t[1]) === 0 ? 1 : 0; tiles.sort((a, b) => inDoor(a) - inDoor(b) || a[2] - b[2]);   // the doorway stays clear while there is any other tile
  const take = (i, p) => { if (p) got[i] = { tx: p.tx, ty: p.ty, kind: p.kind, prop: true }; }, left = (kinds) => { for (const k of kinds) { const p = mine.find(q => q.kind === k && !used(q.tx, q.ty)); if (p) return p; } return null; };
  const elsewhere = (s) => doors && DOORISH.test(s.name) && !HAS_DOOR.test(s.prop || '');   // "Cabin 2 door" is not the bunk in cabin 2: its panel stands by the doorway
  game.sites.forEach((s, i) => { if (!elsewhere(s)) take(i, left([s.prop])); });
  if (doors) game.sites.forEach((s, i) => { if (got[i] || elsewhere(s)) return; take(i, left(LIKE.find(l => l.includes(s.prop)) || [])); if (!got[i] && PERSON.test(s.name)) take(i, left(mine.map(p => p.kind))); });
  const floor = (gear, byDoor) => {
    const l = byDoor ? [...tiles].sort((a, b) => inDoor(a) - inDoor(b) || step(a[0], a[1]) - step(b[0], b[1])) : tiles;
    for (const d of byDoor ? [1, 0] : [2, 1.2, 0]) { const t = l.find(([x, y]) => !used(x, y) && far(x, y, d)); if (t) return { tx: t[0], ty: t[1], kind: doors ? 'gear' : 'floor', prop: false, ...(doors ? { gear } : {}) }; } return null;
  };
  game.sites.forEach((s, i) => { got[i] ||= floor(gearKind(s.name), elsewhere(s)) || { tx: rect.x, ty: rect.y, ...(got[i - 1] || {}), kind: 'floor', prop: false, gear: undefined }; });
  const out = game.sites.map((s, i) => ({ ...got[i], name: `${s.name}${got[i].prop && s.prop ? ' · ' + propName(got[i].kind) : ''}`, label: s.name, act: 'job' }));
  if (opts.fetch) {
    const sp = SUPPLY.map(k => mine.find(p => p.kind === k && !used(p.tx, p.ty))).find(Boolean), t = floor('case');
    const f = sp ? { tx: sp.tx, ty: sp.ty, kind: sp.kind, prop: true } : t;
    if (f) out.unshift({ ...f, act: 'fetch', label: 'Supplies', name: `Supply · ${f.prop ? propName(f.kind) : 'Locker'}` });
  }
  return out;
}

export function jobRun(mod, game, sites) {
  const off = sites[0]?.act === 'fetch' ? 1 : 0, item = mod.item || null;
  const run = { mech: mod, game, sites, item, carrying: false, events: [], faults: 0, t: 0, limit: game.limit,
    def: { id: mod.id, name: mod.title, dept: mod.dept, item: item ? [item] : [], how: mod.how, site: mod.siteName || 'Site', verb: mod.verb || 'Work', act: 'job' } };
  let seen = 0; const newEvents = () => { const k = Math.min(game.evn - seen, game.events.length); seen = game.evn; return k > 0 ? game.events.slice(-k) : []; };
  const sync = () => {
    game.sites.forEach((g, i) => { const s = sites[i + off]; s.prog = g.prog; s.done = g.done; });
    run.faults = game.strikes; run.t = game.t; run.state = game.state === 'play' ? 'work' : game.state;
    const fresh = newEvents(); for (const e of fresh) { run.events.push({ ...e, type: e.type === 'strike' ? 'fault' : e.type, ...(e.site != null ? { site: e.site + off } : {}) }); if (run.events.length > 40) run.events.shift(); }
    return fresh;
  };
  const fetchLeft = () => off && !sites[0].done;
  Object.defineProperty(run, 'next', { get: () => fetchLeft() ? 0 : game.next < 0 ? -1 : game.next + off });
  Object.defineProperty(run, 'left', { get: () => sites.filter(s => !s.done).length });
  run.blocked = (i) => fetchLeft() && i !== 0 ? 'fetch' : null;
  run.fetched = () => { if (off) { sites[0].done = true; sites[0].prog = 1; run.events.push({ type: 'site', site: 0, t: run.t }); } };
  run.step = (dt, inp = {}) => {
    if (run.state !== 'work') return null; const at = inp.at ?? -1;
    if (fetchLeft()) { game.live(dt, inp.away); sync(); if (at === 0 && inp.press) return { type: 'fetch', site: 0 }; if (at > 0 && inp.press) return { type: 'blocked', site: at, why: 'fetch' }; return null; }
    if (item && !inp.hasItem && at >= off) { game.live(dt, inp.away); sync(); return inp.press ? { type: 'needItem', site: at } : null; }
    game.step(dt, { ...inp, at: at >= off ? at - off : -1 }); const fresh = sync();
    const b = fresh.find(e => e.type === 'blocked'); return b ? { type: 'blocked', site: b.site + off, why: b.why } : null;
  };
  run.cancel = () => { game.cancel(); sync(); };
  run.result = () => ({ ...game.result(), sites: sites.length });
  run.outcome = () => {
    if (game.state === 'win') { const perfect = game.strikes === 0; return { quality: 'proper', timeMul: perfect ? 0.05 : 0.08, perfect, label: perfect ? 'Clean work' : 'Done properly' }; }
    if (game.state === 'fail') return { quality: 'rushed', timeMul: 0.5, perfect: false, label: game.why === 'time' ? 'Ran long — the job is logged as rushed' : 'Fumbled it — the job is logged as rushed' };
    return null;
  };
  run.prompt = (i) => i < off ? '' : game.prompt(i - off);
  run.panel = (i) => i < off ? null : game.panel(i - off);
  run.hint = (i, frame = 0) => { if (fetchLeft()) return { at: 0, press: frame % 2 === 0 }; const h = game.hint(frame); return { ...h, at: h.at == null || h.at < 0 ? -1 : h.at + off, hasItem: true }; };
  run.bad = (i, frame = 0) => { const h = game.bad(frame); return h ? { ...h, at: h.at == null || h.at < 0 ? -1 : h.at + off, hasItem: true } : { at: -1 }; };
  sync(); return run;
}
