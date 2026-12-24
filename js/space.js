// Space outside the hull (Systems Nominal): the sector the Saint John flies through, where she is in it, the course
// plotted to a contact, sensor scans of contacts and the finds a scan turns up, and what the transporter has beamed
// aboard. Plain data and logic, no three.js and no DOM, so it runs in node (tools/test.mjs, section 'space') as well
// as in the game (js/main.js keeps one per run on G.shipCore.space; the pilot's outside view in js/pilotview.js draws it).
//
// Units: km and seconds. Directions use the helm's numbers: heading 0..360 turns from +Z toward -X (starboard is to
// the right seen from behind, with +Y up), pitch -90..90 tips toward +Y. Speed comes from the ship core (core.flight.kms): full impulse is a quarter of light speed, so a hop
// between a planet and its moons takes impulse, and a hop between planets takes warp (warp 6 crosses an AU in ~2 s).
//
// A scan needs the sensors powered and the contact's edge in range of the sensor mode (a nebula is wider than any sensor reaches: inside it counts as there):
//   passive  identifies the contact, out to 1 AU          active  finds what is there, out to 30 million km
//   survey   finds everything, out to 5 million km
// Beaming a find aboard needs the ship out of warp within 50 000 km of the contact, the shields down and the
// transporter working. Beamed finds wait on the transporter pad (hold) until someone takes them off.

import { Galaxy, STAR_CLASSES, JUMP_CLEAR_AU, jumpSecs } from './galaxy.js';

export const AU = 1.496e8;
export const BEAM_KM = 50000;
export const DROP_KM = 5e5;   // where the autopilot brings her out of warp, short of the arrival point
export const EDGE = 80 * AU;   // past this from the star the ship has left the system
const SIDE_RAD = 0.025;   // radians a second: half the turn rate of a damaged helm (3 degrees a second, js/shipcore.js)
export const SCAN_MODES = {
  passive: { tier: 0, range: AU, secs: 3, label: 'identified' },
  active: { tier: 1, range: 3e7, secs: 5, label: 'scanned' },
  survey: { tier: 2, range: 5e6, secs: 10, label: 'surveyed' },
};
// what a scan can find at each kind of contact: [name, tier (1 active, 2 survey), can be beamed aboard]
export const FINDS = {
  star: [['Stellar spectrum record', 1, false], ['Solar wind sample', 2, true], ['Flare activity log', 1, false]],
  planet: [['Mineral core sample', 1, true], ['Atmosphere sample', 1, true], ['Fossil microbe imprint', 2, true], ['Surface survey map', 1, false]],
  giant: [['Deuterium sample', 1, true], ['Storm band readings', 1, false], ['Metallic hydrogen flask', 2, true]],
  moon: [['Regolith sample', 1, true], ['Ice core sample', 2, true], ['Crater age readings', 1, false]],
  derelict: [['Hull plating fragment', 1, true], ['Ship\'s log chip', 1, true], ['Alien artifact', 2, true], ['Emergency beacon', 2, true]],
  station: [['Traffic beacon data', 1, false], ['Spare parts crate', 2, true], ['Abandoned cargo pod', 2, true]],
  nebula: [['Nebula gas sample', 1, true], ['Exotic particle readings', 2, false], ['Ionized dust sample', 2, true]],
  anomaly: [['Subspace distortion readings', 1, false], ['Chroniton-charged crystal', 2, true]],
  comet: [['Comet ice sample', 1, true], ['Organic compound sample', 2, true]],
  asteroids: [['Ore sample', 1, true], ['Dilithium-bearing rock', 2, true], ['Belt density map', 1, false]],
};
export const KIND_NAME = { star: 'star', planet: 'planet', giant: 'gas giant', moon: 'moon', derelict: 'derelict ship', station: 'relay station', nebula: 'nebula', anomaly: 'anomaly', comet: 'comet', asteroids: 'asteroid belt', ship: 'starship' };
// colour per kind for the outside view and the panels
export const KIND_COLOR = { star: 0xffe2a8, planet: 0x9fb4c8, giant: 0xd9a46b, moon: 0xb9b2a8, derelict: 0x8f8c86, station: 0xc9d4e6, nebula: 0xb06ad6, anomaly: 0x55e0ff, comet: 0xcfefff, asteroids: 0x8a7a6a, ship: 0xe8eef6 };

const STARS = ['Kessak', 'Tarvos', 'Morrow', 'Ilen', 'Varda', 'Sakhet', 'Orrin', 'Teleth', 'Brava', 'Cassen'];
const WRECKS = ['SS Kalinda', 'Valiant Hope', 'NX-Vereen', 'Tellarite freighter Gusk', 'Rovan Trader', 'USS Hadley'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const C_KMS = 299792;

function rng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
export const dirOf = (heading, pitch) => { const h = heading * Math.PI / 180, p = pitch * Math.PI / 180; return [-Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p)]; };
// a contact's name inside a sentence: "the Teleth belt", "the subspace anomaly", but "Teleth II" and "SS Kalinda"
export const inSentence = (name) => /^(Subspace anomaly|Graviton eddy|Temporal rift|Ion pocket)$/.test(name) ? 'the ' + name[0].toLowerCase() + name.slice(1) : /(belt|Nebula|station|hub|depot|outpost|cloud|veil)$/.test(name) ? 'the ' + name : name;
export function fmtKm(km) {
  if (km >= 0.1 * AU) return `${(km / AU).toFixed(km >= 10 * AU ? 0 : 1)} AU`;
  if (km >= 1e6) return `${(km / 1e6).toFixed(km >= 1e7 ? 0 : 1)} million km`;
  return `${Math.round(km).toLocaleString('en-US')} km`;
}

// a sector: one star system and what drifts around it. Deterministic for a seed.
// prof (optional, from js/galaxy.js): { name, cls, theme } for a system away from home: its star, planet count, worlds and extras.
// With no prof the sector is exactly the one this seed has always made (the home system, older saves).
export const WORLDS = ['rocky', 'ice', 'desert', 'ocean', 'volcanic', 'jungle'];
export const WORLD_COLOR = { rocky: 0x9a8f84, ice: 0xd8eaf6, desert: 0xd8b27a, ocean: 0x4a86c0, volcanic: 0x8a3c2a, jungle: 0x5a9a52 };
export function makeSector(seed = 1, prof = null) {
  const r = rng(seed * 2654435761), pick = (a) => a[Math.floor(r() * a.length)], pois = [], C = prof ? STAR_CLASSES[prof.cls] || STAR_CLASSES.G : null;
  const picked = pick(STARS), star = prof?.name || picked, add = (kind, name, pos, rad, extra = {}) => { const p = { id: `${kind}${pois.length}`, kind, name, pos, r: rad, ...extra }; pois.push(p); return p; };
  // nothing lies past 0.8 of the edge: the way to an outer nebula used to run out of the system, and the autopilot lost it
  const ring = (rad, incl = 0.04) => { rad = Math.min(rad, EDGE * 0.8); const a = r() * Math.PI * 2, i = (r() - 0.5) * incl; return [Math.sin(a) * rad * Math.cos(i), Math.sin(i) * rad, Math.cos(a) * rad * Math.cos(i)]; };
  const near = (p, rad) => { const d = ring(rad, 0.5); return [p.pos[0] + d[0], p.pos[1] + d[1], p.pos[2] + d[2]]; };
  const sun = add('star', prof?.cls === 'binary' ? `${star} A` : star, [0, 0, 0], C ? C.r : 7e5); if (C) { sun.cls = prof.cls; sun.color = C.color; }
  const n = C ? C.planets[0] + Math.floor(r() * (C.planets[1] - C.planets[0] + 1)) : 4 + Math.floor(r() * 3); let orbit = (C && prof.cls === 'D' ? 0.15 : 0.35) + r() * 0.2;
  if (prof?.cls === 'binary') { const b = add('star', `${star} B`, ring(0.12 * AU, 0.1), 4e5); b.cls = 'K'; b.color = STAR_CLASSES.K.color; orbit += 0.3; }
  const planets = [];
  for (let i = 0; i < n; i++) {
    const giant = orbit > 3 && r() < 0.7, p = add(giant ? 'giant' : 'planet', `${star} ${ROMAN[i]}`, ring(orbit * AU), giant ? 5e4 + r() * 3e4 : 3e3 + r() * 5e3);
    planets.push(p); if (C && !giant) p.world = orbit < 0.6 ? pick(['volcanic', 'desert', 'rocky']) : orbit > 2.5 ? pick(['ice', 'rocky']) : pick(WORLDS);
    const moons = giant ? 1 + Math.floor(r() * 2) : r() < 0.5 ? 1 : 0;
    for (let m = 0; m < moons; m++) add('moon', `${p.name}-${String.fromCharCode(97 + m)}`, near(p, (giant ? 8e5 : 3e5) * (1 + m + r())), 800 + r() * 1800);
    orbit *= 1.6 + r() * 0.9;
  }
  const home = planets[Math.min(2, planets.length - 1)];
  add('derelict', pick(WRECKS), near(home, 6e5 + r() * 6e5), 0.4);
  add('derelict', pick(WRECKS.filter(w => !pois.some(p => p.name === w))), ring((orbit * 0.7) * AU, 0.3), 0.3);
  add('station', `${star} relay station`, near(planets[Math.min(1, planets.length - 1)], 4e5), 1.2);
  add('asteroids', `${star} belt`, ring(2.4 * AU), 4e5);
  add('comet', `Comet ${star}-${1 + Math.floor(r() * 90)}`, ring((1.5 + r() * 4) * AU, 0.6), 6);
  add('nebula', `${pick(['Ash', 'Violet', 'Wren', 'Corvus', 'Hollow'])} Nebula`, ring((orbit * 1.4) * AU, 0.4), 2.5 * AU);
  add('anomaly', 'Subspace anomaly', near(planets[planets.length - 1], 3e6 + r() * 4e6), 50);
  if (prof) themeExtras(prof.theme, { r, pick, add, ring, near, planets, star, orbit, home });
  if (C) for (const p of pois) { if (p.kind === 'moon') p.world = r() < 0.6 ? 'ice' : 'rocky'; if (p.world) p.color = WORLD_COLOR[p.world]; }
  // each contact gets two or three of its kind's finds, picked by the seed
  for (const p of pois) { const all = FINDS[p.kind] || [], k = Math.min(all.length, 2 + Math.floor(r() * 2)), idx = all.map((_, i) => i).sort(() => r() - 0.5).slice(0, k).sort((a, b) => a - b); p.finds = idx.map(i => ({ name: all[i][0], tier: all[i][1], beam: all[i][2] })); }
  const start = near(home, 2.5e6);
  return { seed, name: `${star} system`, pois, start, home: home.id };
}

// what a system's theme adds (js/galaxy.js THEMES)
function themeExtras(theme, { r, pick, add, ring, near, planets, star, orbit, home }) {
  const P = () => planets[Math.floor(r() * planets.length)], wreck = () => `${pick(['SS', 'Freighter', 'Transport', 'USS', 'Courier'])} ${pick(['Kalinda', 'Meridian', 'Osk', 'Tavros', 'Hadley', 'Vireo', 'Lantern', 'Gusk', 'Ardent', 'Peregrine'])}`;
  if (theme === 'graveyard') for (let i = 0; i < 3; i++) add('derelict', `${wreck()} (wreck ${i + 1})`, near(P(), 4e5 + r() * 9e5), 0.3 + r() * 0.3);
  if (theme === 'trade') { add('station', `${star} trade hub`, near(home, 6e5), 2); add('station', `${star} cargo depot`, near(P(), 5e5), 1.5); }
  if (theme === 'frontier') { add('station', `${star} frontier outpost`, near(P(), 4e5), 1); add('derelict', wreck(), near(P(), 8e5), 0.3); }
  if (theme === 'nebula') { add('nebula', `${star} inner cloud`, near(home, 4e7), 0.8 * AU); add('nebula', `${star} veil`, ring(orbit * 0.5 * AU, 0.3), 1.5 * AU); add('anomaly', 'Ion pocket', near(home, 2e7), 40); }
  if (theme === 'belt') { add('asteroids', `${star} inner belt`, ring(1.1 * AU), 3e5); add('asteroids', `${star} outer belt`, ring(orbit * 0.6 * AU), 5e5); add('comet', `Comet ${star}-${100 + Math.floor(r() * 800)}`, ring((2 + r() * 3) * AU, 0.5), 5); }
  if (theme === 'anomaly') { add('anomaly', 'Graviton eddy', near(P(), 2e6 + r() * 3e6), 60); add('anomaly', 'Temporal rift', near(home, 5e6 + r() * 5e6), 30); }
}

// how close the ship stops when it arrives at a contact (distance from its centre)
export function arriveAt(p) { return p.kind === 'ship' ? p.r + 3000 : p.kind === 'star' ? p.r + 4e6 : p.kind === 'nebula' ? p.r * 0.9 : p.kind === 'asteroids' ? p.r * 0.5 : p.r + Math.max(2e4, p.r * 0.3); }

export class Space {
  constructor({ seed = 1 } = {}) {
    this.sector = makeSector(seed); this.pos = [...this.sector.start]; this.target = null; this.auto = false; this._set = null;
    this.focus = this.sector.home; this.scans = {}; this.scanning = null; this.taken = {}; this.hold = []; this.log = []; this.jump = null;
    this.galaxy = new Galaxy({ seed, homeName: this.sector.pois[0].name });
  }
  newSector(seed, prof = null) { this.sector = makeSector(seed, prof); this.pos = [...this.sector.start]; this.focus = this.sector.home; this.target = null; this.auto = false; this.arrived = false; this._set = null; this.scans = {}; this.taken = {}; this.scanning = null; }
  poi(id) { return this.sector.pois.find(p => p.id === id) || null; }
  dist(p) { p = typeof p === 'string' ? this.poi(p) : p; return p ? len(sub(p.pos, this.pos)) : Infinity; }
  surface(p) { p = typeof p === 'string' ? this.poi(p) : p; return p ? Math.max(0, this.dist(p) - p.r) : Infinity; }
  bearing(p) { p = typeof p === 'string' ? this.poi(p) : p; const d = sub(p.pos, this.pos), L = len(d) || 1; return { heading: ((Math.atan2(-d[0], d[2]) * 180 / Math.PI) + 360) % 360, pitch: Math.asin(clamp(d[1] / L, -1, 1)) * 180 / Math.PI, dist: L }; }
  // the contacts nearest the ship, nearest first (the panels list these); keep always includes ids that must stay listed
  nearest(n = 8, keep = []) { const s = this.sector.pois.slice().sort((a, b) => this.dist(a) - this.dist(b)), out = s.slice(0, n); for (const id of keep) { const p = this.poi(id); if (p && !out.includes(p)) out.push(p); } return out; }
  known(p) { p = typeof p === 'string' ? this.poi(p) : p; return p && this.scans[p.id] != null; }
  label(p) { p = typeof p === 'string' ? this.poi(p) : p; if (!p) return 'none'; return this.known(p) || (p.kind === 'ship' && !p.dark) || p.kind === 'star' || p.kind === 'planet' || p.kind === 'giant' || p.kind === 'moon' ? p.name : `Unknown contact ${this.sector.pois.indexOf(p) + 1}`; }

  // ---- course
  setFocus(id) { if (!this.poi(id)) return false; this.focus = id; return true; }
  courseTo(id, core) {
    const p = this.poi(id); if (!p) return { ok: false, why: 'no such contact' };
    this.target = id; this.focus = id; this.auto = true; this.arrived = false; const b = this.bearing(p); core?.setCourse(b.heading, b.pitch); this._set = core ? { h: core.helm.heading, p: core.helm.pitch } : null;
    return { ok: true, ...b };
  }
  cancel() { this.auto = false; this.target = null; this._set = null; this.arrived = false; }
  // engage on the plotted course: warp 6 for far contacts, full impulse for near ones
  engage(core) {
    const p = this.poi(this.target); if (!p || !core) return { ok: false, why: 'no course plotted' };
    if (this.jump) return { ok: false, why: 'already in warp to another system' };
    const d = this.dist(p) - arriveAt(p); if (d <= 0) return { ok: false, why: 'already there' };
    if (!this.auto) this.courseTo(p.id, core);   // been there and flown off by hand since: lay the course in again, or she runs off on the heading she has
    if (d > 5e6 && core.warpCap() >= 1) core.setWarp(Math.min(6, core.warpCap())); else core.setImpulse(1);
    return { ok: true, warp: core.helm.warp, impulse: core.helm.impulse };
  }

  // ---- warp jumps between systems (js/galaxy.js): along a lane, clear of the star, warp to spare
  enterSystem(id) { const G = this.galaxy, s = G.sys(id); if (!s) return false; G.enter(id); this.newSector(s.seed, G.profile(s)); return true; }
  canJump(id, core) {
    const G = this.galaxy, s = G.sys(id); if (!s) return { ok: false, why: 'No system picked on the chart.' };
    if (id === G.cur) return { ok: false, why: 'We are already there.' };
    if (!G.linked(G.cur, id)) return { ok: false, why: 'No warp lane goes there from here.' };
    if (this.jump) return { ok: false, why: 'Already in warp to another system.' };
    if (!core || core.warpCap() < 1) return { ok: false, why: 'No warp drive.' };
    if (len(this.pos) < JUMP_CLEAR_AU * AU) return { ok: false, why: 'Too close to the star. Clear half an AU first.' };
    const ly = G.ly(s); return { ok: true, ly, secs: jumpSecs(ly), name: G.label(s) };
  }
  jumpTo(id, core) {
    const c = this.canJump(id, core); if (!c.ok) return c;
    this.cancel(); this.scanning = null; this.jump = { to: id, t: 0, secs: c.secs }; this.galaxy.pick = id; core.setWarp(Math.min(core.warpCap(), 8));
    core.emit?.({ type: 'space', what: 'jump', name: c.name, ly: c.ly, secs: c.secs });
    return c;
  }
  jumpLeft() { return this.jump ? Math.max(0, this.jump.secs - this.jump.t) : null; }

  // ---- time: dt seconds; core gives speed and attitude
  tick(dt, core) {
    if (!core || !(dt > 0)) return;
    if (this.jump) {   // in the warp corridor between systems: the ship holds no place in either until she comes out
      const J = this.jump, name = this.galaxy.label(J.to);
      if (core.helm.warp < 1 || core.warpCap() < 1) { this.jump = null; core.allStop(); core.emit?.({ type: 'space', what: 'jumplost', name }); return; }
      if ((J.t += dt) < J.secs) return;
      this.jump = null; this.enterSystem(J.to); core.setWarp(0); core.allStop(); core.flight.warp = 0; core.flight.kms = 0;
      core.emit?.({ type: 'space', what: 'system', name: this.sector.name, desc: this.galaxy.describe(J.to) });
      return;
    }
    if (this.auto && !this.poi(this.target)) { this.cancel(); core.allStop(); core.emit?.({ type: 'space', what: 'targetgone' }); }   // the ship she was heading for went to warp: she used to fly on past the edge of the system
    const f = core.flight, h = core.helm, p = this.auto ? this.poi(this.target) : null;
    // somebody turned the helm by hand: the autopilot lets go
    if (this.auto && this._set && (Math.abs(h.heading - this._set.h) > 0.01 || Math.abs(h.pitch - this._set.p) > 0.01)) { this.cancel(); core.emit?.({ type: 'space', what: 'manual' }); }
    if (p && this.auto) { const b = this.bearing(p); core.setCourse(b.heading, b.pitch); this._set = { h: h.heading, p: h.pitch }; }
    const v = f.kms || 0, dir = dirOf(f.heading, f.pitch);
    let step = v * dt;
    if (p && this.auto) {   // under autopilot the ship lines up before it goes: no warp jump until the bow points at the contact
      const b = this.bearing(p), d = dirOf(b.heading, b.pitch), cos = dir[0] * d[0] + dir[1] * d[1] + dir[2] * d[2];
      // at impulse never sideways faster than half the slowest turn can follow: she used to circle a moon for good, drifting past it as fast as the bow came round
      const side = Math.sqrt(Math.max(0, 1 - cos * cos)), follow = this.dist(p) * SIDE_RAD * dt;
      step *= f.warp > 0 ? (cos > 0.9986 ? 1 : 0) : Math.max(0, cos); if (!(f.warp > 0) && step * side > follow) step = follow / side;
    }
    if (p && this.auto) {
      const left = this.dist(p) - arriveAt(p);
      // at warp: come out of warp short of it (DROP_KM, a few seconds at impulse) instead of shooting past; the last stretch at impulse
      if (f.warp > 0 && step >= left - DROP_KM) {
        const b = this.bearing(p), d = dirOf(b.heading, b.pitch), go = Math.max(0, left - DROP_KM);
        for (let i = 0; i < 3; i++) this.pos[i] += d[i] * go;
        core.setWarp(0); core.setImpulse(1); f.warp = 0; f.kms = 0; step = 0; this._set = { h: h.heading, p: h.pitch };
        core.emit?.({ type: 'space', what: 'dropout', id: p.id, name: this.label(p) });
      }
      // point the step at the contact so turning cannot overshoot it, and stop at the arrival distance
      if (step >= left || left <= 0) {
        const b = this.bearing(p), d = dirOf(b.heading, b.pitch), go = Math.max(0, left);
        for (let i = 0; i < 3; i++) this.pos[i] += d[i] * go;
        core.allStop(); f.impulse = 0; f.warp = 0; f.kms = 0; this.auto = false; this._set = null; this.arrived = true;
        core.emit?.({ type: 'space', what: 'arrive', id: p.id, name: this.label(p) });
        step = 0;
      }
    }
    for (let i = 0; i < 3; i++) this.pos[i] += dir[i] * step;
    // flown out past the edge of the system: the next one comes up ahead (a new sector, entered from its far side)
    const out = len(this.pos);
    if (out > EDGE) { const back = this.pos.map(x => -x / out * EDGE * 0.9), nx = this.galaxy.exitToward(this.pos[0], this.pos[2]); if (nx) this.enterSystem(nx.id); else this.newSector(this.sector.seed + 1); this.pos = back; core.emit?.({ type: 'space', what: 'sector', name: this.sector.name }); }
    // a scan under way
    const s = this.scanning;
    if (s) {
      const q = this.poi(s.id), m = SCAN_MODES[s.mode];
      if (core.sensors.mode !== s.mode || core.sat('sensors') < 0.6 || this.surface(q) > m.range) { this.scanning = null; core.emit?.({ type: 'space', what: 'scanlost', id: s.id, name: this.label(q) }); }
      else if ((s.t += dt) >= m.secs) this.finishScan(core);
    }
  }

  // ---- scans
  canScan(id, core) {
    const p = this.poi(id); if (!p) return { ok: false, why: 'No contact selected.' };
    const mode = core.sensors.mode, m = SCAN_MODES[mode];
    if (core.sat('sensors') < 0.6) return { ok: false, why: 'Not enough power to the sensors.' };
    if (this.surface(p) > m.range) return { ok: false, why: `Out of ${mode} sensor range (${fmtKm(m.range)}). ${mode === 'survey' ? 'Close in or use active.' : 'Close in.'}` };
    return { ok: true, mode, secs: m.secs };
  }
  startScan(id, core) { const c = this.canScan(id, core); if (!c.ok) return c; this.scanning = { id, mode: c.mode, t: 0 }; return c; }
  finishScan(core) {
    const s = this.scanning; this.scanning = null; const p = this.poi(s.id), tier = SCAN_MODES[s.mode].tier, was = this.scans[p.id] ?? -1;
    this.scans[p.id] = Math.max(was, tier);
    const fresh = p.finds.filter(x => x.tier <= tier && x.tier > was);
    for (const x of fresh) if (!x.beam) this.log.push(`${x.name}: ${p.name}`);
    core?.emit?.({ type: 'space', what: 'scan', id: p.id, name: p.name, kind: KIND_NAME[p.kind], mode: s.mode, finds: fresh.map(x => x.name) });
    return fresh;
  }
  // what a scan has shown so far at a contact: [{ name, beam, taken }]
  findsAt(id) { const p = this.poi(id), t = this.scans[id] ?? -1; return p ? p.finds.filter(x => x.tier <= t).map(x => ({ ...x, taken: !!this.taken[`${id}|${x.name}`] })) : []; }

  // ---- the transporter
  canBeam(id, core) {
    const p = this.poi(id); if (!p) return { ok: false, why: 'No contact selected.' };
    const left = this.findsAt(id).filter(x => x.beam && !x.taken);
    if (!left.length) return { ok: false, why: (this.scans[id] ?? -1) < 1 ? 'Nothing to lock on to. Scan it first (active or survey).' : 'Nothing left there to beam aboard.' };
    if (core.flight.warp > 0) return { ok: false, why: 'Cannot beam at warp.' };
    if (this.surface(p) > BEAM_KM) return { ok: false, why: `Out of transporter range: ${fmtKm(this.surface(p))} (50,000 km at most).` };
    if (core.shields.up) return { ok: false, why: 'Shields are up. Lower them to beam.' };
    if (core.lvl('transport') >= 2) return { ok: false, why: 'Transporter offline.' };
    return { ok: true, find: left[0] };
  }
  beam(id, core) {
    const c = this.canBeam(id, core); if (!c.ok) return c;
    const p = this.poi(id); this.taken[`${id}|${c.find.name}`] = true; const item = { name: c.find.name, from: p.name }; this.hold.push(item);
    core.emit?.({ type: 'space', what: 'beam', id, name: p.name, item: item.name });
    return { ok: true, item };
  }
  takeFromPad() { return this.hold.shift() || null; }

  summary() {
    const t = this.poi(this.target), f = this.poi(this.focus);
    return { target: t ? this.label(t) : null, targetDist: t ? this.dist(t) : null, focus: f ? this.label(f) : null, focusDist: f ? this.dist(f) : null, hold: this.hold.length, scanning: this.scanning ? { ...this.scanning, of: SCAN_MODES[this.scanning.mode].secs } : null };
  }
  eta(core) { const t = this.poi(this.target), v = core?.flight?.kms || 0; if (!t || !v) return null; return Math.max(0, this.dist(t) - arriveAt(t)) / v; }

  toJSON() { return { seed: this.sector.seed, galaxy: this.galaxy.toJSON(), pos: [...this.pos], focus: this.focus, scans: { ...this.scans }, taken: { ...this.taken }, hold: this.hold.map(h => ({ ...h })), log: this.log.slice(-40) }; }
  load(o) {
    if (!o || typeof o !== 'object') return this;
    // the chart belongs to the voyage the save came from: its seed (or, in a save from before the chart, the sector's seed)
    const gs = Number.isFinite(+o.galaxy?.seed) ? +o.galaxy.seed >>> 0 : !o.galaxy && Number.isFinite(+o.seed) ? +o.seed >>> 0 : null;
    if (gs != null && gs !== this.galaxy.map.seed) this.galaxy = new Galaxy({ seed: gs, homeName: makeSector(gs).pois[0].name });
    if (o.galaxy && typeof o.galaxy === 'object') this.galaxy.load(o.galaxy);
    if (Number.isFinite(+o.seed) && +o.seed !== this.sector.seed) { const s = this.galaxy.bySeed(+o.seed); if (s) { this.galaxy.enter(s.id); this.newSector(s.seed, this.galaxy.profile(s)); } else this.newSector(+o.seed >>> 0); }
    if (Array.isArray(o.pos) && o.pos.length === 3 && o.pos.every(Number.isFinite) && len(o.pos) <= EDGE) this.pos = o.pos.slice();
    if (this.poi(o.focus)) this.focus = o.focus;
    for (const [k, v] of Object.entries(o.scans || {})) if (this.poi(k) && [0, 1, 2].includes(v)) this.scans[k] = v;
    for (const k of Object.keys(o.taken || {})) { const [id, ...nm] = k.split('|'), p = this.poi(id); if (p && p.finds.some(x => x.name === nm.join('|'))) this.taken[k] = true; }
    if (Array.isArray(o.hold)) this.hold = o.hold.filter(h => h && typeof h.name === 'string' && h.name.length < 60).slice(0, 24).map(h => ({ name: h.name, from: String(h.from || '').slice(0, 60) }));
    if (Array.isArray(o.log)) this.log = o.log.filter(s => typeof s === 'string' && s.length < 120).slice(-40);
    return this;
  }
}
export const lightSecs = (km) => km / C_KMS;
