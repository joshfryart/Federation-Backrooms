// Versioned local save: settings, career meta, best deck, learned tools, run history and a top-10 leaderboard per mode.
//   createSave(storage)   storage = anything with getItem/setItem/removeItem (window.localStorage, or a fake in tests). Never throws:
//                         every storage access is in try/catch and the module keeps working from memory when storage is blocked.
//   save.data             the live blob { v, cfg, meta, best, board:{nominal:[]}, runs:[], extra }
//   save.cfg() / setCfg(o)    settings (fb_cfg shape; includes learned tools)      save.meta() / setMeta(o)    career counters
//   save.best() / setBest(n)  best deck                                            save.recordRun(run)         stats + leaderboard, returns { rank, entry }
//   save.board(mode)          top 10 for 'nominal'                     save.exportJSON() / importJSON(text) / reset()
//   save.career(i) / setCareer(i, file)   the three career files (js/career.js), written at any moment; null erases one
//   save.persistent           false when storage could not be written (private window / blocked)
//   save.ship(hull) / setShip(o, hull)  Systems Nominal: the ship's engineering settings kept between shifts { core: ShipCore.persist() } (js/panels.js); one slot per ship
// Storage layout: one canonical key `fb_save` (schema SAVE_VERSION). The old keys fb_cfg / fb_meta / fb_best are still MIRRORED on every write, because
// other modules (js/lcars-buttons.js) read them directly; fb_pace / fb_voicemode / fb_navtour stay owned by their modules and are only
// snapshotted into the export and restored on import. A save that cannot be read is copied to fb_save_backup before it is replaced. First load with no fb_save migrates the old keys. Local only: no network, no personal data.
import { Research } from './research.js';
import { ShipEvents } from './events.js';
import { AwayTeam } from './away.js';   // the away team slot (trips, finds, what the tractor beam towed in)
import { Traffic } from './traffic.js';
import { Voyage } from './voyage.js';   // the voyage slot (watches, career, captain's log)
import { cleanCareer, SLOTS } from './career.js';   // the three career files
import { textScale } from './a11y.js';   // text size steps
export const SAVE_KEY = 'fb_save', BACKUP_KEY = 'fb_save_backup', SAVE_VERSION = 1, BOARD_SIZE = 10, RUN_HISTORY = 40, MODES = ['nominal'];
const EXTRA_KEYS = ['fb_pace', 'fb_voicemode', 'fb_navtour', 'fb_ship'];
const DEF_CFG = { sens: 1, vol: 0.8, mixSfx: 1, mixAmb: 1, mixMusic: 0.6, mixVoice: 1, quality: 'high', calm: false, caps: false, cb: false, ao: false, look: 'celtv', ts: 1, full: true, buzz: true };
const DEF_META = { runs: 0, bestDeck: 0, kills: 0, wins: 0 };

const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
const num = (v, d = 0, lo = 0, hi = 1e9) => { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const str = (v, n = 60) => (typeof v === 'string' ? v : v == null ? '' : String(v)).replace(/[\u0000-\u001f<>&]/g, '').slice(0, n);

// ---- migrations: MIGRATE[n] turns a version-n blob into version n+1 (add one per schema change, never edit an old one)
export const MIGRATE = {
  0: (d) => d,   // v0 = a blob with no version; the legacy keys are folded in by fromLegacy(), so nothing to convert here
};
export function migrate(d) {
  if (!isObj(d)) return null;
  let v = Number.isInteger(d.v) ? d.v : 0;
  if (v > SAVE_VERSION) return null;   // written by a newer game: refuse rather than guess
  while (v < SAVE_VERSION) { d = MIGRATE[v] ? MIGRATE[v](d) : d; v++; d.v = v; }
  return d;
}

export function cleanRun(r) {
  if (!isObj(r)) return null;
  const mode = MODES.includes(r.mode) ? r.mode : null; if (!mode) return null;
  return { t: num(r.t, 0, 0, 8.64e15), mode, ship: str(r.ship), seed: num(r.seed, 0, -1e12, 1e12) | 0, decks: num(r.decks, 0, 0, 999) | 0, time: Math.round(num(r.time, 0, 0, 1e7)),
    kills: num(r.kills, 0, 0, 1e6) | 0, deaths: num(r.deaths, 0, 0, 1e6) | 0, proper: num(r.proper, 0, 0, 1e6) | 0, rushed: num(r.rushed, 0, 0, 1e6) | 0,
    review: r.review == null ? null : Math.round(num(r.review, 0, 0, 100)), cause: str(r.cause, 80), won: !!r.won };
}
// leaderboard order: Systems Nominal = best review score, then more jobs done properly, then less time
export function better(mode, a, b) {
  return ((b.review ?? -1) - (a.review ?? -1)) || (b.proper - a.proper) || (a.time - b.time);
}
const sortBoard = (mode, list) => list.slice().sort((a, b) => better(mode, a, b)).slice(0, BOARD_SIZE);

// the ship slot: only finite numbers 0..1 and booleans survive (reactor setting, coolant valve, breakers)
// the sector slot (js/space.js toJSON): seed, position, scan levels, finds taken and the pad's finds; Space.load checks ids again
const sstr = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
function cleanSpace(o) {
  const out = { seed: num(o.seed, 1, 0, 2 ** 32 - 1) >>> 0, scans: {}, taken: {}, hold: [], log: [] };
  if (Array.isArray(o.pos) && o.pos.length === 3 && o.pos.every(x => Number.isFinite(+x))) out.pos = o.pos.map(x => +x);
  if (typeof o.focus === 'string' && /^[a-z]{1,12}\d{1,3}$/.test(o.focus)) out.focus = o.focus;
  if (isObj(o.scans)) for (const [k, v] of Object.entries(o.scans).slice(0, 64)) if (/^[a-z]{1,12}\d{1,3}$/.test(k) && [0, 1, 2].includes(v)) out.scans[k] = v;
  if (isObj(o.taken)) for (const k of Object.keys(o.taken).slice(0, 128)) if (k.length < 80) out.taken[k] = true;
  if (Array.isArray(o.hold)) out.hold = o.hold.filter(isObj).slice(0, 24).map(h => ({ name: sstr(h.name, 60), from: sstr(h.from, 60) })).filter(h => h.name);
  if (Array.isArray(o.log)) out.log = o.log.filter(x => typeof x === 'string').slice(-40).map(x => x.slice(0, 120));
  if (isObj(o.galaxy)) {   // the star chart (js/galaxy.js toJSON): system ids only; Galaxy.load checks them against the map
    const sid = (v) => typeof v === 'string' && /^s\d{1,2}$/.test(v), g = o.galaxy, ids = (a) => Array.isArray(a) ? a.filter(sid).slice(0, 64) : [];
    out.galaxy = { visited: ids(g.visited), charted: ids(g.charted) }; if (Number.isFinite(+g.seed)) out.galaxy.seed = num(g.seed, 1, 0, 2 ** 32 - 1) >>> 0; if (sid(g.cur)) out.galaxy.cur = g.cur; if (sid(g.pick)) out.galaxy.pick = g.pick;
  }
  return out;
}
// the research slot (js/research.js toJSON): Research.load whitelists the shape; strings lose markup here too
const scrub = (v) => typeof v === 'string' ? str(v, 200) : Array.isArray(v) ? v.map(scrub) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x)])) : v;
function cleanEvents(o) { try { if (JSON.stringify(o).length > 40000) return null; return scrub(new ShipEvents({ enabled: false }).load(o).toJSON()); } catch (e) { return null; } }
function cleanTraffic(o) { try { if (JSON.stringify(o).length > 40000) return null; return scrub(new Traffic().load(o).toJSON()); } catch (e) { return null; } }
function cleanAway(o) { try { if (JSON.stringify(o).length > 40000) return null; return scrub(new AwayTeam().load(o).toJSON()); } catch (e) { return null; } }
function cleanVoyage(o) { try { if (JSON.stringify(o).length > 40000) return null; return scrub(new Voyage().load(o).toJSON()); } catch (e) { return null; } }
function cleanResearch(o) { try { if (JSON.stringify(o).length > 60000) return null; return scrub(new Research().load(o).toJSON()); } catch (e) { return null; } }
export function cleanShip(sh) {
  if (!isObj(sh) || !isObj(sh.core)) return null;
  const c = sh.core, out = { core: { reactor: {}, breakers: {} } };
  if (isObj(c.reactor)) for (const k of ['setting', 'coolant']) if (Number.isFinite(+c.reactor[k])) out.core.reactor[k] = num(c.reactor[k], 0, 0, 1);
  if (isObj(c.breakers)) for (const k of Object.keys(c.breakers).slice(0, 16)) if (/^[a-z]{1,16}$/.test(k)) out.core.breakers[k] = !!c.breakers[k];
  if (isObj(c.fields)) { const f = out.core.fields = {}; if (Number.isFinite(+c.fields.sif)) f.sif = num(c.fields.sif, 0.7, 0, 1); if (Number.isFinite(+c.fields.gravity)) f.gravity = num(c.fields.gravity, 1, 0.3, 1); if (c.fields.dampers != null) f.dampers = !!c.fields.dampers; }
  if (typeof c.scrubbers === 'string' && /^[a-z]{1,12}$/.test(c.scrubbers)) out.core.scrubbers = c.scrubbers;
  if (Array.isArray(c.priority)) out.core.priority = c.priority.filter(k => typeof k === 'string' && /^[a-z]{1,16}$/.test(k)).slice(0, 16);
  if (isObj(sh.space)) out.space = cleanSpace(sh.space);
  if (isObj(sh.research)) { const r = cleanResearch(sh.research); if (r) out.research = r; }
  if (isObj(sh.events)) { const r = cleanEvents(sh.events); if (r) out.events = r; }
  if (isObj(sh.away)) { const r = cleanAway(sh.away); if (r) out.away = r; }
  if (isObj(sh.traffic)) { const r = cleanTraffic(sh.traffic); if (r) out.traffic = r; }
  if (isObj(sh.voyage)) { const r = cleanVoyage(sh.voyage); if (r) out.voyage = r; }
  return out;
}
function clean(d) {   // coerce whatever was parsed into a well-formed blob
  const o = { v: SAVE_VERSION, ship: cleanShip(d?.ship), cfg: Object.assign({}, DEF_CFG, isObj(d?.cfg) ? d.cfg : {}), meta: Object.assign({}, DEF_META), best: num(d?.best, 0, 0, 999) | 0, board: { nominal: [] }, runs: [], extra: {} };
  if (isObj(d?.meta)) for (const k of Object.keys(DEF_META)) o.meta[k] = num(d.meta[k], 0, 0, 1e9) | 0;
  for (const k of ['mixSfx', 'mixAmb', 'mixMusic', 'mixVoice']) o.cfg[k] = num(o.cfg[k], DEF_CFG[k], 0, 1);   // the sound mixer
  o.cfg.ts = textScale(o.cfg.ts); if (o.cfg.rm !== undefined && typeof o.cfg.rm !== 'boolean') delete o.cfg.rm;   // text size, reduce motion (js/a11y.js)
  if (o.cfg.learned !== undefined && !Array.isArray(o.cfg.learned) && !isObj(o.cfg.learned)) delete o.cfg.learned;
  for (const m of MODES) o.board[m] = sortBoard(m, (Array.isArray(d?.board?.[m]) ? d.board[m] : []).map(cleanRun).filter((r) => r && r.mode === m));
  o.runs = (Array.isArray(d?.runs) ? d.runs : []).map(cleanRun).filter(Boolean).slice(-RUN_HISTORY);
  if (isObj(d?.extra)) for (const k of EXTRA_KEYS) if (typeof d.extra[k] === 'string') o.extra[k] = d.extra[k].slice(0, 400);
  o.ships = {};   // other Systems Nominal ships' slots, by hull id (the Saint John keeps the plain ship slot, so older saves load as they were)
  if (isObj(d?.ships)) for (const [k, v] of Object.entries(d.ships).slice(0, 8)) if (/^[a-z]{1,16}$/.test(k) && k !== 'saintjohn') { const c = cleanShip(v); if (c) o.ships[k] = c; }
  o.careers = Array.from({ length: SLOTS }, (_, i) => cleanFile(d?.careers?.[i]));
  return o;
}
function cleanFile(f) { try { return f && JSON.stringify(f).length < 400000 ? cleanCareer(f, cleanShip) : null; } catch (e) { return null; } }

const slotOf = (hull) => typeof hull === 'string' && hull !== 'saintjohn' && /^[a-z]{1,16}$/.test(hull);
export function createSave(storage) {
  let ok = true;
  const rd = (k) => { try { return storage ? storage.getItem(k) : null; } catch (e) { ok = false; return null; } };
  const wr = (k, v) => { try { if (!storage) { ok = false; return false; } storage.setItem(k, v); return true; } catch (e) { ok = false; return false; } };
  const rm = (k) => { try { storage?.removeItem(k); } catch (e) { ok = false; } };
  const json = (k) => { const s = rd(k); if (!s) return null; try { return JSON.parse(s); } catch (e) { return null; } };

  const fromLegacy = () => clean({ cfg: json('fb_cfg'), meta: json('fb_meta'), best: +rd('fb_best') || 0 });
  let data;
  { const raw = json(SAVE_KEY), m = raw ? migrate(raw) : null; data = m ? clean(m) : fromLegacy();
    if (!m) { const text = rd(SAVE_KEY); if (text && !rd(BACKUP_KEY)) wr(BACKUP_KEY, text); } }   // unreadable, or from a newer game: the flush below writes over it, so keep its text first (the oldest copy stays)

  // two tabs with the game open: each keeps the whole save in memory, so before writing, whatever another tab did to a career file since is taken over. known: the files as this tab last read or wrote them; foreign: files changed elsewhere since this tab loaded them
  let last = rd(SAVE_KEY), known = [], newer = false; const foreign = new Set(), strs = (l) => Array.from({ length: SLOTS }, (_, i) => JSON.stringify(l?.[i] ?? null));
  function sync() {
    const raw = rd(SAVE_KEY); if (!raw || raw === last) return; let m = null; try { m = migrate(JSON.parse(raw)); } catch (e) { /* unreadable: ours is the good one */ } if (!m) return;
    strs(m.careers).forEach((s, i) => { if (s !== known[i]) { known[i] = s; data.careers[i] = cleanFile(m.careers?.[i]); foreign.add(i); } }); last = raw;
    const { careers, ...rest } = clean(m); Object.assign(data, rest);   // settings, records and the free roam ships too: every change of ours is written the moment it is made, so what is there is newer
  }
  known = strs(data.careers);
  function flush(all = false) {
    if (!all) sync(); ok = !storage?.memory;   /* index.html's stand-in for blocked storage: gone with the page */ const text = JSON.stringify(data); if (wr(SAVE_KEY, text)) { last = text; known = strs(data.careers); } if (all) foreign.clear(); wr('fb_cfg', JSON.stringify(data.cfg)); wr('fb_meta', JSON.stringify(data.meta)); wr('fb_best', String(data.best)); return ok; }
  function snapExtras() { for (const k of EXTRA_KEYS) { const v = rd(k); if (v != null) data.extra[k] = String(v).slice(0, 400); else delete data.extra[k]; } }
  flush(true);   // writes the migrated shape so the next load is a plain read

  return {
    get data() { return data; }, get persistent() { return ok; },
    cfg: () => data.cfg, setCfg(o) { sync(); data.cfg = clean({ cfg: o }).cfg; flush(); return data.cfg; },
    meta: () => ({ ...data.meta }), setMeta(o) { sync(); data.meta = clean({ meta: o }).meta; flush(); },
    best: () => data.best, setBest(n) { sync(); data.best = Math.max(data.best, num(n, 0, 0, 999) | 0); flush(); return data.best; },
    board: (mode) => (data.board[mode] || []).map((r) => ({ ...r })),
    runs: () => data.runs.map((r) => ({ ...r })),
    // hull: which ship's slot (js/ships.js hull id); none or 'saintjohn' = the plain slot. Each ship keeps its own engineering, sector and voyage.
    ship: (hull) => { const v = slotOf(hull) ? data.ships[hull] : data.ship; return v ? JSON.parse(JSON.stringify(v)) : null; },
    setShip(o, hull) { sync(); const c = cleanShip(o); if (slotOf(hull)) { if (c) data.ships[hull] = c; else delete data.ships[hull]; } else data.ship = c; flush(); return !!c; },
    // the career files (js/career.js): 0, 1, 2. setCareer(i, null) erases one
    careers: () => { sync(); foreign.clear(); return JSON.parse(JSON.stringify(data.careers)); }, career: (i) => (sync(), foreign.delete(i), data.careers[i]) ? JSON.parse(JSON.stringify(data.careers[i])) : null,
    /** true when the last setCareer was refused: another tab wrote that file after this one loaded it */
    get newer() { return newer; },
    setCareer(i, f) { newer = false; if (!(i >= 0 && i < SLOTS)) return false; sync(); if (f && foreign.has(i)) { newer = true; return false; } foreign.delete(i); data.careers[i] = f ? cleanFile(f) : null; return flush() && (!f || !!data.careers[i]); },
    // record one finished run: update career counters + best deck, append to history, insert into the board. rank = 1-based place on the board or 0 (missed the top 10)
    recordRun(run) {
      const r = cleanRun({ t: Date.now(), ...run }); if (!r) return { rank: 0, entry: null }; sync();
      data.meta.runs++; data.meta.bestDeck = Math.max(data.meta.bestDeck, r.decks); data.meta.kills += r.kills; if (r.won) data.meta.wins++;
      data.best = Math.max(data.best, r.decks);
      data.runs = [...data.runs, r].slice(-RUN_HISTORY);
      const list = sortBoard(r.mode, [...data.board[r.mode], r]); data.board[r.mode] = list;
      flush(); return { rank: list.indexOf(r) + 1, entry: r };
    },
    exportJSON() { snapExtras(); flush(); return JSON.stringify({ game: 'starfarers-backdecks', ...data }, null, 1); },
    // returns { ok, error? }. Nothing is changed unless the whole file validates
    importJSON(text) {
      let d; try { d = JSON.parse(text); } catch (e) { return { ok: false, error: 'Not a JSON file' }; }
      if (!isObj(d) || (d.game && d.game !== 'starfarers-backdecks')) return { ok: false, error: 'Not a Starfarers save' };
      if (!d.game && !['cfg', 'meta', 'careers', 'runs', 'board', 'ship'].some(k => isObj(d[k]) || Array.isArray(d[k]))) return { ok: false, error: 'Not a Starfarers save' };   // some other JSON file: it would have emptied everything
      const m = migrate(d); if (!m) return { ok: false, error: 'Save is from a newer version of the game' };
      data = clean(m); for (const k of EXTRA_KEYS) { if (data.extra[k] != null) wr(k, data.extra[k]); else rm(k); }
      flush(true); return { ok: true };
    },
    reset() { data = clean({}); for (const k of [SAVE_KEY, 'fb_cfg', 'fb_meta', 'fb_best', ...EXTRA_KEYS]) rm(k); flush(true); return data; },
  };
}

export const fmtRunTime = (s) => { s = Math.max(0, s | 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
// one board row as plain text parts (cleanRun already stripped markup characters)
export function rowText(mode, r) {
  return { main: `${r.review ?? 0}% review`, sub: `${r.ship} · ${r.proper} proper / ${r.rushed} rushed · ${fmtRunTime(r.time)}${r.deaths ? ` · ${r.deaths} lost` : ''}${r.cause ? ' · ' + r.cause : ''}` };
}
