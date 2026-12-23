// Away teams (Systems Nominal): leave the ship with up to three crew, walk a site, bring finds back. Plus the tractor beam.
// Plain data and logic, no three.js and no DOM, so it runs in node (tools/test-away.mjs, section 'away') as well as in the game
// (js/main.js keeps one per run on G.shipCore.away and builds the site's 3D world from siteData()).
//
// Three kinds of site, one per kind of contact:
//   caves     a planet or moon: a cave system under the surface (warm rock, dust haze)
//   derelict  a wrecked ship: dark, unpowered until the team's engineer gets emergency power on
//   station   a relay station: lit, cold blue, mostly intact
// A gas giant, a star, a nebula and the rest have no site.
//
// Two ways down:
//   transporter  out of warp, within 50 000 km of the contact's surface, shields down, transporters working. Beam up from anywhere on the site.
//   shuttle      out of warp, within 2 million km, stopped or at a quarter impulse or less, the shuttle bay working (bay doors and helm).
//                Takes 8 s each way and you leave from where the shuttle set down.
// On the site: the finds the ship's scans showed (beamable ones not yet taken) plus two the site holds that no scan can see.
// The team follows you. Sciences calls out the nearest find, Engineering gets the derelict's lights back, Medical checks the air
// and patches you up, Security watches your back. What you pick up goes to the transporter pad when you come back (space.hold).
//
// Tractor beam: some contacts hold one thing too big to beam (an escape pod, a boulder, a cargo container). An active scan shows it.
// Lock on within 20 000 km of the surface, out of warp, at a quarter impulse or less, shields down, enough power to the field grid; hold
// that for 25 s and it is reeled into the shuttle bay.
import { generate } from './gen.js';
import { BEAM_KM, KIND_NAME, fmtKm } from './space.js';

export const SHUTTLE_KM = 2e6;
export const TRACTOR_KM = 20000;
export const TOW_SECS = 25;
export const SHUTTLE_SECS = 8;
const SLOW_KMS = 0.25 * 0.25 * 299792;   // a quarter of full impulse (full impulse is a quarter of light speed, js/shipcore.js)

export const SITES = {
  caves: { name: 'Survey caves', kinds: ['planet', 'moon'], weights: { arboretum: 3, cargo: 1, stores: 1 }, open: 0.45, power: true,
    pal: { wall: 0x7a6450, floor: 0x5a4636, light: 0xffc890, accent: 0xd0884a, fog: 0x2a1e16, fogD: 0.06 },
    extra: ['Crystal cluster', 'Cave painting scan', 'Old survey marker'], hush: false },
  derelict: { name: 'Derelict', kinds: ['derelict'], weights: { quarters: 3, cargo: 2, engineering: 1, bridge: 1, sickbay: 1 }, open: 0.1, power: false,
    pal: { wall: 0x44474c, floor: 0x2a2c30, light: 0x6a7a8a, accent: 0x8a3a2a, fog: 0x05070a, fogD: 0.08 },
    extra: ['Captain\'s log PADD', 'Damaged tricorder', 'Sealed medical kit'], hush: true },
  station: { name: 'Relay station', kinds: ['station'], weights: { mess: 2, cargo: 2, lab: 2, datacore: 1, quarters: 1, stores: 1 }, open: 0.15, power: true,
    pal: { wall: 0x9aa6b8, floor: 0x4a5260, light: 0xd8e8ff, accent: 0x3aa0d8, fog: 0x0d1620, fogD: 0.035 },
    extra: ['Relay logs', 'Isolinear chip', 'Station duty roster'], hush: false },
};
// the bigger galaxy (js/galaxy.js) gives planets and moons a kind of world: their caves look and hold different things.
// Wrecks in a wreck field are burned-out hulks. Everything else keeps its site's own look.
export const WORLD_SITES = {
  ice: { label: 'ice caves', pal: { wall: 0xa8c4d8, floor: 0x7896ac, light: 0xd8f0ff, accent: 0x6ac0e8, fog: 0x1a2a36, fogD: 0.05 }, extra: ['Frozen microbe colony', 'Ice-locked meteorite', 'Glacier core sample'] },
  desert: { label: 'sand caves', pal: { wall: 0xc09a68, floor: 0x9a7a50, light: 0xffe0a8, accent: 0xe0a050, fog: 0x3a2a18, fogD: 0.045 }, extra: ['Wind-cut glass nodule', 'Dry riverbed fossil', 'Buried survey probe'] },
  volcanic: { label: 'lava tubes', pal: { wall: 0x3a2a26, floor: 0x2a1c18, light: 0xff8a50, accent: 0xff5a20, fog: 0x1a0a06, fogD: 0.07 }, extra: ['Obsidian shard', 'Sulphur crystal', 'Thermal vent sample'] },
  ocean: { label: 'sea caves', pal: { wall: 0x3a6a78, floor: 0x2a4a56, light: 0x9ae8f0, accent: 0x40c0c0, fog: 0x0a2028, fogD: 0.06 }, extra: ['Bioluminescent algae', 'Tide pool shell', 'Pressure-sealed spore pod'] },
  jungle: { label: 'overgrown caves', pal: { wall: 0x4a5a3a, floor: 0x34402a, light: 0xd8f0a0, accent: 0x7ac040, fog: 0x101a0a, fogD: 0.065 }, extra: ['Carnivorous vine cutting', 'Giant seed pod', 'Root-wrapped ruin tile'] },
};
const HULK = { label: 'burned-out hulk', pal: { wall: 0x3a3430, floor: 0x241e1a, light: 0x8a5a3a, accent: 0xd86a2a, fog: 0x0a0604, fogD: 0.09 }, extra: ['Melted command console', 'Scorched flight recorder', 'Sealed cargo manifest'] };
export function siteLook(p, kind = siteKind(p)) {
  const S = SITES[kind]; if (!S) return null;
  const v = kind === 'caves' ? WORLD_SITES[p?.world] : kind === 'derelict' && /\(wreck \d\)/.test(p?.name || '') ? HULK : null;
  return v ? { label: v.label, pal: { ...S.pal, ...v.pal }, extra: v.extra } : { label: null, pal: S.pal, extra: S.extra };
}
// the one thing a contact holds that is too big to beam: tractor it into the shuttle bay
export const TOW = { derelict: 'Escape pod', station: 'Drifting cargo container', asteroids: 'Dilithium-bearing boulder', comet: 'Comet ice block' };
// who goes: one from each, in this order, up to three
export const ROLES = [
  { dept: 'sciences', role: 'science', label: 'Sciences' },
  { dept: 'engineering', role: 'engineer', label: 'Engineering' },
  { dept: 'medical', role: 'medic', label: 'Medical' },
  { dept: 'security', role: 'security', label: 'Security' },
];
const OUT = new Set(['dead', 'corpse', 'evacuated']);

export function siteKind(p) { if (!p) return null; for (const [k, s] of Object.entries(SITES)) if (s.kinds.includes(p.kind)) return k; return null; }
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
function rng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// the walkable map for a contact's site: the deck generator with the site's rooms, opened up for the caves. Same map for the same contact.
export function siteData(p, kind = siteKind(p)) {
  const S = SITES[kind]; if (!S) return null;
  const seed = hash(`${p.id}|${p.name}`), d = generate(7, seed, { weights: S.weights });
  const r = rng(seed ^ 0x5eed), DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // knock through walls between open tiles (caves most): wider, loopier passages
  for (let y = 1; y < d.H - 1; y++) for (let x = 1; x < d.W - 1; x++) {
    if (d.grid[y][x] !== 1 || r() > S.open) continue;
    const h = d.grid[y][x - 1] === 0 && d.grid[y][x + 1] === 0, v = d.grid[y - 1][x] === 0 && d.grid[y + 1][x] === 0;
    if (h || v) { d.grid[y][x] = 0; d.openTiles.push([x, y]); }
  }
  // the caves keep only plants, trees and crates from the rooms (no beds or consoles underground), and no room names
  if (kind === 'caves') {
    const keep = new Set(['tree', 'plant', 'crate', 'growbed', 'barrel']);
    d.props = d.props.filter(q => { if (keep.has(q.kind)) return true; if (d.grid[q.ty]?.[q.tx] === 2) d.grid[q.ty][q.tx] = 0; return false; });
    for (const row of d.room) for (let i = 0; i < row.length; i++) row[i] = null;
    d.rooms = [];
  }
  // distances from the landing spot again (walls came down)
  const W = d.W, dist = new Int32Array(W * d.H).fill(-1), q = [d.start]; dist[d.start[0] + d.start[1] * W] = 0; let maxD = 0;
  while (q.length) { const [x, y] = q.shift(), k = dist[x + y * W]; maxD = Math.max(maxD, k); for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (d.grid[ny]?.[nx] === 0 && dist[nx + ny * W] < 0) { dist[nx + ny * W] = k + 1; q.push([nx, ny]); } } }
  d.dist = dist; d.maxD = maxD; d.openTiles = d.openTiles.filter(([x, y]) => d.grid[y][x] === 0 && dist[x + y * W] >= 0);
  const look = siteLook(p, kind); d.pal = look.pal; d.look = look.label;
  d.site = kind; d.siteName = `${look.label ? look.label[0].toUpperCase() + look.label.slice(1) : S.name}: ${p.name}`; d.chips = []; d.tubes = [];
  return d;
}
// tiles for n finds: reachable, spread out, away from the landing spot
export function findTiles(d, n) {
  const W = d.W, r = rng(hash(`${d.siteName}|finds`)), out = [];
  const cand = d.openTiles.filter(([x, y]) => d.grid[y][x] === 0 && d.dist[x + y * W] >= Math.max(3, d.maxD * 0.25));
  for (let gap = 8; gap >= 0 && out.length < n; gap -= 2) {
    for (const t of cand.slice().sort(() => r() - 0.5)) { if (out.length >= n) break; if (out.some(o => Math.abs(o[0] - t[0]) + Math.abs(o[1] - t[1]) < gap || (o[0] === t[0] && o[1] === t[1]))) continue; out.push(t); }
  }
  return out;
}

export class AwayTeam {
  constructor({ seed = 1 } = {}) { this.seed = seed; this.trip = null; this.tow = null; this.towed = []; this.trips = 0; this.older = 0; this.got = 0; this.log = []; this.queue = []; }

  // ---- the team
  pickTeam(roster, player) {
    const people = (roster?.people || []).filter(p => p && p !== player && !p.isPlayer && !OUT.has(p.status)), heads = new Set((roster?.heads || []).filter(Boolean).map(p => p.id)), team = [];
    for (const R of ROLES) { if (team.length >= 3) break; if (player?.dept === R.dept) continue;   // you cover your own department
      const c = people.filter(p => p.dept === R.dept && !team.some(t => t.person === p)).sort((a, b) => (heads.has(a.id) ? 1 : 0) - (heads.has(b.id) ? 1 : 0) || a.rank - b.rank)[0];   // not the department head: they stay aboard
      if (c) team.push({ person: c, role: R.role, label: R.label }); }
    return team;
  }

  // ---- going down
  canGo(id, space, core, by = 'transporter') {
    const p = space?.poi(id); if (!p) return { ok: false, why: 'No contact selected.' };
    const kind = siteKind(p); if (!kind) return { ok: false, why: `Nowhere to set down on the ${KIND_NAME[p.kind] || p.kind}.` };
    if (!(space.scans[id] >= 1)) return { ok: false, why: 'Scan it first: nobody goes down blind.' };
    if (this.trip) return { ok: false, why: 'The away team is already out.' };
    if (core.flight.warp > 0) return { ok: false, why: 'Not at warp.' };
    const far = space.surface(p);
    if (by === 'shuttle') {
      if (far > SHUTTLE_KM) return { ok: false, why: `Out of shuttle range: ${fmtKm(far)} (2 million km at most).` };
      if ((core.flight.kms || 0) > SLOW_KMS + 1) return { ok: false, why: 'Slow to a quarter impulse or stop to launch.' };
      if (core.lvl('helm') >= 2) return { ok: false, why: 'Helm offline: no flight control for the shuttle.' };
      if (core.fix && !core.fix.bayDoors) return { ok: false, why: 'Open the shuttle bay doors first.' };
      return { ok: true, kind, by, secs: SHUTTLE_SECS };
    }
    if (far > BEAM_KM) return { ok: false, why: `Out of transporter range: ${fmtKm(far)} (50,000 km at most). Close in, or take a shuttle.` };
    if (core.shields.up) return { ok: false, why: 'Shields are up. Lower them to beam.' };
    if (core.lvl('transport') >= 2) return { ok: false, why: 'Transporter offline. Take a shuttle.' };
    return { ok: true, kind, by, secs: 0 };
  }
  // the trip starts: the site's finds are the scanned beamable ones not yet taken, plus the site's own
  go(id, space, core, team, by = 'transporter', t = 0) {
    const c = this.canGo(id, space, core, by); if (!c.ok) return c;
    const p = space.poi(id), S = SITES[c.kind], r = rng(hash(`${id}|${this.trips}|${this.seed}`));
    const known = space.findsAt(id).filter(x => x.beam && !x.taken).map(x => ({ name: x.name, poi: true }));
    const extra = siteLook(p, c.kind).extra.slice().sort(() => r() - 0.5).slice(0, 2).filter(n => !this.log.some(l => l.poi === id && l.name === p.name && l.items.includes(n))).map(name => ({ name, poi: false }));
    this.trip = { poi: id, name: p.name, kind: c.kind, by, t0: t, team: (team || []).map(m => ({ ...m })), finds: [...known, ...extra].map(f => ({ ...f, got: false, tile: null })), power: S.power, calls: {}, aboard: false };
    this.trips++;
    return { ok: true, trip: this.trip, secs: c.secs };
  }
  placeFinds(tiles) { const T = this.trip; if (!T) return; T.finds.forEach((f, i) => { f.tile = tiles[i] || null; }); T.finds = T.finds.filter(f => f.tile); }
  // pick up find i (the game calls this when you reach it)
  collect(i, space) {
    const T = this.trip, f = T?.finds[i]; if (!f || f.got) return null;
    f.got = true; if (f.poi && space) space.taken[`${T.poi}|${f.name}`] = true;   // research missions count it like a beamed sample
    return f;
  }
  abandon() { const T = this.trip; this.trip = null; return T; }   // you died down there or the run ended: nothing comes back
  left() { return this.trip ? this.trip.finds.filter(f => !f.got).length : 0; }

  // the team helps: lines to say and things to do, from where you are. info: { dt, near: { dist, dx, dz } | null (nearest find, metres), hp, maxHp }
  help(dt, info = {}) {
    const T = this.trip, out = []; if (!T || !T.team.length) return out;
    T.time = (T.time || 0) + dt; const has = (r) => T.team.find(m => m.role === r), C = T.calls, say = (m, text, extra = {}) => out.push({ who: m.person, role: m.role, text, ...extra });
    const sci = has('science'), eng = has('engineer'), med = has('medic'), sec = has('security');
    if (!C.hello && T.time > 1.5) { C.hello = 1; const lead = sci || eng || med || sec; say(lead, T.kind === 'derelict' ? 'No life signs. No power either. Stay close.' : T.kind === 'caves' ? 'Footing is loose. Tricorders out.' : 'Station is quiet. Let\'s see what they left.'); }
    if (sci && info.near && (!C.sci ? T.time > 6 : T.time - C.sci > (Math.abs(info.near.dist - C.sciD) > 4 ? 25 : 90))) { C.sci = T.time; C.sciD = info.near.dist; const d = info.near.dist, dir = Math.abs(info.near.dx) > Math.abs(info.near.dz) ? (info.near.dx > 0 ? 'east' : 'west') : (info.near.dz > 0 ? 'south' : 'north'); say(sci, `Tricorder reading ${Math.round(d)} metres ${dir}.`, { mark: true }); }
    if (eng && !T.power && T.time > 18) { T.power = true; say(eng, 'Got emergency power on. Lights coming up.', { power: true }); }
    if (med && T.time > 40 && !C.air) { C.air = 1; say(med, T.kind === 'caves' ? 'Air\'s thin but breathable. Pace yourselves.' : T.kind === 'derelict' ? 'Air is stale. Nothing toxic. We have time.' : 'Air is fine. Scrubbers still running.'); }
    if (med && info.hp != null && info.maxHp && info.hp < info.maxHp * 0.6 && T.time - (C.heal || -99) > 30) { C.heal = T.time; say(med, 'Hold still. Dermal regenerator.', { heal: 25 }); }
    if (sec && T.time - (C.sec || 0) > 70 && T.time > 30) { C.sec = T.time; say(sec, ['Perimeter is clear.', 'Nothing moving out there.', 'I\'ve got your back.'][Math.floor(T.time / 70) % 3]); }
    return out;
  }

  // coming back: what was picked up goes to the transporter pad. by transporter: shields down and transporters working; by shuttle: from the landing spot
  canReturn(core) {
    const T = this.trip; if (!T) return { ok: false, why: 'No away team out.' };
    if (T.by === 'shuttle') return { ok: true, secs: SHUTTLE_SECS };
    if (core?.shields?.up) return { ok: false, why: 'The ship has her shields up. Cannot beam you up yet.' };
    if (core && core.lvl('transport') >= 2) return { ok: false, why: 'Transporter offline. Cannot beam you up.' };
    return { ok: true, secs: 0 };
  }
  back(space, core, t = 0) {
    const c = this.canReturn(core); if (!c.ok) return c;
    const T = this.trip, items = T.finds.filter(f => f.got).map(f => f.name);
    for (const n of items) space?.hold.push({ name: n, from: T.name });
    this.got += items.length; this.log.push({ poi: T.poi, name: T.name, kind: T.kind, by: T.by, items, secs: Math.round(t - T.t0) }); if (this.log.length > 30) { this.log.shift(); this.older++; }   // older: trips that fell off the list still count
    this.trip = null; return { ok: true, items, by: T.by, secs: c.secs, name: T.name };
  }

  // ---- tractor beam
  towAt(id, space) { const p = space?.poi(id); if (!p || !TOW[p.kind] || !(space.scans[id] >= 1)) return null; return this.towed.includes(`${space.sector.seed}|${id}`) ? null : TOW[p.kind]; }
  canTow(id, space, core) {
    const p = space?.poi(id); if (!p) return { ok: false, why: 'No contact selected.' };
    if (!TOW[p.kind]) return { ok: false, why: `Nothing there to tow (${KIND_NAME[p.kind] || p.kind}).` };
    if (!(space.scans[id] >= 1)) return { ok: false, why: 'Scan it first (active or survey).' };
    if (this.towed.includes(`${space.sector.seed}|${id}`)) return { ok: false, why: `Already towed in the ${TOW[p.kind].toLowerCase()}.` };
    if (core.flight.warp > 0) return { ok: false, why: 'Not at warp.' };
    if ((core.flight.kms || 0) > SLOW_KMS + 1) return { ok: false, why: 'Slow to a quarter impulse or less.' };
    if (space.surface(p) > TRACTOR_KM + 1) return { ok: false, why: `Out of tractor range: ${fmtKm(space.surface(p))} (20,000 km at most).` };   // + 1: the autopilot stops at exactly 20,000 km, and rounding refused every other tow
    if (core.shields.up) return { ok: false, why: 'Shields are up. Lower them to use the tractor beam.' };
    if (core.sat('fields') < 0.6) return { ok: false, why: 'Not enough power to the field grid.' };
    return { ok: true, item: TOW[p.kind] };
  }
  lock(id, space, core) { const c = this.canTow(id, space, core); if (!c.ok) return c; this.tow = { id, item: c.item, t: 0 }; return { ok: true, item: c.item, secs: TOW_SECS }; }
  release() { const w = this.tow; this.tow = null; return w; }
  // keep the beam on it; out: [{ what: 'lost' | 'towed', ... }]
  tick(dt, space, core) {
    const out = [], w = this.tow; if (!w || !space || !core) { this.flush(out); return out; }
    const c = this.canTow(w.id, space, core);
    if (!c.ok) { this.tow = null; out.push({ what: 'lost', item: w.item, why: c.why }); return out; }
    if ((w.t += dt) >= TOW_SECS) { this.tow = null; this.towed.push(`${space.sector.seed}|${w.id}`); const p = space.poi(w.id); space.log.push(`${w.item}: towed in from ${p.name}`); out.push({ what: 'towed', item: w.item, name: p.name }); }
    this.flush(out); return out;
  }
  flush(out) { while (this.queue.length) out.push(this.queue.shift()); }

  stats() { return { trips: this.older + this.log.length, finds: this.got, towed: this.towed.length }; }
  toJSON() { return { trips: this.trips, older: this.older, got: this.got, towed: this.towed.slice(), log: this.log.map(l => ({ ...l, items: l.items.slice() })) }; }
  load(o) {
    if (!o || typeof o !== 'object') return this;
    if (Number.isFinite(+o.trips)) this.trips = Math.max(0, Math.min(9999, +o.trips | 0));
    if (Number.isFinite(+o.older)) this.older = Math.max(0, Math.min(9999, +o.older | 0));
    if (Number.isFinite(+o.got)) this.got = Math.max(0, Math.min(99999, +o.got | 0));
    if (Array.isArray(o.towed)) this.towed = o.towed.filter(s => typeof s === 'string' && s.length < 40).slice(0, 60);
    if (Array.isArray(o.log)) this.log = o.log.filter(l => l && typeof l.name === 'string' && SITES[l.kind]).slice(-30).map(l => ({ poi: String(l.poi || '').slice(0, 40), name: l.name.slice(0, 60), kind: l.kind, by: l.by === 'shuttle' ? 'shuttle' : 'transporter', items: (Array.isArray(l.items) ? l.items : []).filter(s => typeof s === 'string').slice(0, 10).map(s => s.slice(0, 60)), secs: Math.max(0, +l.secs || 0) }));
    return this;
  }
}
