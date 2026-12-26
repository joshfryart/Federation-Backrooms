// Other ships in the sector (Systems Nominal, year plan phase 8): traders, science ships, ships in distress and raiders.
// Plain data and logic, no three.js and no DOM, so it runs in node (tools/test-traffic.mjs) as well as in the game
// (js/main.js keeps one per run on G.shipCore.traffic; the core ticks it after space, js/shipcore.js).
//
// The ships are contacts in the sector like any other (kind 'ship' in space.sector.pois), so the panels list them, the
// helm plots a course to them, science scans them and the pilot's outside view draws them. A raider runs dark: it shows
// as an unknown contact until a scan names it.
//
//   trader    sits by the relay station. Hail it for news; dock with it (stop within 5,000 km, Dock at the helm) and trade a
//             find from the transporter pad for repairs or for goods of theirs.
//   science   sits off a planet. Hail it to swap sensor logs: they send surveys of two contacts.
//   distress  a transport with dead engines calls for help. Answer, come within 50,000 km, drop the shields and beam
//             engineers over; 30 seconds later she is under way again.
//   raider    turns up some minutes into a sector, closes in at full impulse and demands your cargo. Comply, refuse or
//             warn them off. If it comes to a fight: shields up, evasive pattern, phasers. A beaten raider yields; jump
//             to warp and it cannot follow.
// Every event goes out as core.emit({ type: 'traffic', what, text, tone }) so the game only has to show text.
import { an } from './data.js';
import { AU, BEAM_KM, fmtKm } from './space.js';
import { SYSTEMS } from './crew.js';

export const COMM_KM = 3 * AU;       // hails reach this far
export const PHASER_KM = 3e5;        // phaser range
export const DOCK_KM = 5000;         // docking clamps reach this far (from the other ship)
export const DOCK_SECS = 10;
export const HELP_SECS = 30;          // engineers aboard a stranded ship
export const RAIDER_KMS = 7e4;       // a raider's top speed (a bit under full impulse)
const STANDOFF = 1.5e5, DEMAND_KM = 2.6e5, DEMAND_SECS = 25, SHOT_SECS = 4;

export const SHIP_TYPES = {
  trader: { prefix: 'Free trader', label: 'freighter', names: ['Marrow\'s Luck', 'Kessen Rose', 'Tallow Queen', 'Brightwater', 'Old Nadir'], shields: 0.5 },
  science: { prefix: 'Science vessel', label: 'science ship', names: ['Halvard', 'Lise Meitner', 'Coriander', 'T\'Sena', 'Wending Light'], shields: 0.8 },
  distress: { prefix: 'Transport', label: 'transport', names: ['Ekko', 'Sundown Pilgrim', 'Merrin', 'Fallow Star'], shields: 0 },
  raider: { prefix: 'Raider', label: 'raider', names: ['Vex', 'Red Mire', 'Kestrel Knife', 'Sorrow'], shields: 1 },
};
export const GOODS = ['Crate of Andorian ale', 'Medical supplies crate', 'Tin of rare spice', 'Antique brass sextant', 'Bolt of shimmer silk', 'Crate of dried fruit'];
const HIT_SYSTEMS = ['eps', 'sensors', 'helm', 'lighting', 'coolant', 'comms', 'life', 'computer'];

function rng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const norm = (v) => { const L = len(v) || 1; return [v[0] / L, v[1] / L, v[2] / L]; };
const pct = (x) => `${Math.round(x * 100)} %`;

export class Traffic {
  constructor({ seed = 1, raids = true, shipName = 'Saint John', pace = 1 } = {}) { this.pace = Math.max(1, pace);   // pace: a long, calm watch (js/pace.js T) meets its raider later
      // shipName: what other ships call you (the ship you boarded, without USF)
    this.seed = seed >>> 0; this.raids = raids; this.shipName = shipName; this.sectorRef = null; this.charge = 1; this.evade = 0; this.evadeCd = 0; this.shot = null;
    this.dock = null; this.talk = null; this.incoming = null; this.raidT = 0; this.n = 0; this.reply = null;
    this.heard = [];   // whose distress call has been heard: the last two, so the same ship does not call again two systems later (there are only four names: remembering all of them would end the calls for good)
    this.crew = 0; this.idle = 0; this.wasShields = undefined;   // crew: seconds the watch waits for you in a fight before they do it themselves (0 = never; js/main.js)
    this.helped = []; this.log = []; this.stats = { traded: 0, helped: 0, beaten: 0, escaped: 0, robbed: 0, hits: 0 };
  }
  // ---- the ships of the current sector
  ships(space) { return space ? space.sector.pois.filter(p => p.kind === 'ship') : []; }
  ship(space, id) { const p = space?.poi(id); return p && p.kind === 'ship' ? p : null; }
  sync(space) { if (space && space.sector !== this.sectorRef) this.spawn(space); }
  spawn(space) {
    const sec = space.sector, r = rng(hash(`${this.seed}|${sec.seed}`)), pick = (a) => a[Math.floor(r() * a.length)];
    for (let i = sec.pois.length - 1; i >= 0; i--) if (sec.pois[i].kind === 'ship') sec.pois.splice(i, 1);
    this.sectorRef = sec; this.dock = null; this.talk = null; this.incoming = null; this.n = 0; this.shot = null;
    const near = (p, d) => { const a = r() * Math.PI * 2, e = (r() - 0.5) * 0.6; return [p.pos[0] + Math.sin(a) * Math.cos(e) * d, p.pos[1] + Math.sin(e) * d, p.pos[2] + Math.cos(a) * Math.cos(e) * d]; };
    const station = sec.pois.find(p => p.kind === 'station') || sec.pois.find(p => p.id === sec.home);
    this.add(space, 'trader', pick(SHIP_TYPES.trader.names), near(station, station.r + 6e4));
    const worlds = sec.pois.filter(p => ['planet', 'giant', 'moon'].includes(p.kind)), w = pick(worlds) || station;
    this.add(space, 'science', pick(SHIP_TYPES.science.names), near(w, w.r + 1.5e5));
    if (r() < 0.6) { const by = pick(sec.pois.filter(p => p.kind === 'derelict' || p.kind === 'moon')) || w, nm = pick(SHIP_TYPES.distress.names);
      if (!this.helped.includes(`${sec.seed}|${nm}`) && !this.heard.includes(nm)) this.add(space, 'distress', nm, near(by, by.r + 2e5), { souls: 6 + Math.floor(r() * 30) }); }
    this.raidT = this.raids && r() < 0.65 ? (90 + r() * 210) * this.pace + (this.pace > 1 ? 300 : 0) : 0; this.raidName = pick(SHIP_TYPES.raider.names);
  }
  add(space, type, name, pos, extra = {}) {
    const T = SHIP_TYPES[type], id = `ship${this.n++}`;
    const p = { id, kind: 'ship', name: `${T.prefix} ${name}`, pos, r: 0.35, dark: type === 'raider',
      finds: [{ name: `${T.label[0].toUpperCase() + T.label.slice(1)} registry`, tier: 1, beam: false }, { name: type === 'raider' ? 'Stolen cargo readings' : 'Crew and cargo manifest', tier: 2, beam: false }],
      ship: { type, short: name, hull: 1, sh: T.shields, state: type === 'distress' ? 'stranded' : type === 'raider' ? 'closing' : 'idle', t: 0, trades: 0, shared: false, news: false, accepted: false, help: 0, called: false, fireT: SHOT_SECS, ...extra } };
    space.sector.pois.push(p); return p;
  }
  remove(space, id) { const a = space.sector.pois, i = a.findIndex(p => p.id === id); if (i >= 0) a.splice(i, 1); if (space.target === id && !space.auto) space.cancel(); if (space.focus === id) space.focus = space.sector.home; if (this.dock?.id === id) this.dock = null; if (this.talk?.id === id) this.talk = null; if (this.incoming === id) this.incoming = null; }
  raider(space) { return this.ships(space).find(p => p.ship.type === 'raider') || null; }
  hostile(space) { const r = this.raider(space); return r && ['demand', 'attack'].includes(r.ship.state) ? r : null; }
  say(core, what, text, tone = 'comp', extra = {}) { this.log.push(text); if (this.log.length > 40) this.log.shift(); core?.emit?.({ type: 'traffic', what, text, tone, ...extra }); }

  // ---- time
  tick(dt, core) {
    const S = core?.space; if (!S || !(dt > 0)) return;
    if (this.sectorRef && S.sector !== this.sectorRef) {   // we left the system with somebody still calling for help: the call is passed on, not dropped in silence
      const q = this.sectorRef.pois.find(x => x.ship?.type === 'distress' && x.ship.called && ['stranded', 'helping'].includes(x.ship.state));
      if (q) this.say(core, 'passed', q.ship.state === 'helping' ? `Comms: we have left the ${q.name} behind. A rescue tug is picking up her crew and our engineers.` : `Comms: we cannot reach the ${q.name} from here. A rescue tug has taken the call.`, 'comp');
    }
    this.sync(S);
    const f = core.flight, warp = f.warp > 0;
    if (!warp) this.charge = Math.min(1, this.charge + dt * 0.22 * clamp((core.power?.spare ?? 150) / 150, 0.3, 1));
    this.evade = Math.max(0, this.evade - dt); this.evadeCd = Math.max(0, this.evadeCd - dt); if (this.shot && (this.shot.t -= dt) <= 0) this.shot = null;
    // docking clamps
    if (this.dock) { const p = this.ship(S, this.dock.id);
      if (!p || warp || core.helm.impulse > 0.02 || core.helm.warp > 0) { const nm = p?.name; this.dock = null; if (nm) this.say(core, 'undocked', `Helm: clear of the ${nm}. Docking clamps released.`); }
      else if (!this.dock.done && (this.dock.t += dt) >= DOCK_SECS) { this.dock.done = true; this.say(core, 'docked', `Helm: docked with the ${p.name}. ${p.ship.type === 'trader' ? 'They are ready to trade.' : 'Airlocks sealed.'}`, 'good'); } }
    for (const p of this.ships(S).slice()) {
      const s = p.ship; s.t += dt;
      if (s.type === 'distress') this.tickDistress(dt, core, S, p);
      else if (s.type === 'raider') this.tickRaider(dt, core, S, p);
      else if (s.state === 'leaving' && s.t > 20) { this.say(core, 'gone', `Science: the ${p.name} has gone to warp.`); this.remove(S, p.id); }
    }
    this.tickWatch(dt, core, S);
    // a raider turns up some minutes into the sector, never at warp or while docked
    if (this.raidT > 0 && !this.quiet && !this.raider(S) && !warp && !this.dock && (this.raidT -= dt) <= 0) {
      const r = rng(hash(`${this.seed}|raid|${S.sector.seed}`)), d = norm([r() - 0.5, (r() - 0.5) * 0.3, r() - 0.5]);
      const p = this.add(S, 'raider', this.raidName, S.pos.map((x, i) => x + d[i] * 2.4e6));
      this.say(core, 'contact', `Science: unknown vessel at ${fmtKm(2.4e6)}, closing at high impulse. No transponder.`, 'warn', { id: p.id });
    }
  }
  tickDistress(dt, core, S, p) {
    const s = p.ship;
    if (s.state === 'stranded' && !s.called && !this.quiet && S.dist(p) < COMM_KM) { s.called = true; this.heard.push(s.short); if (this.heard.length > 2) this.heard.shift(); this.incoming = p.id; this.say(core, 'distress', `Comms: distress call from the ${p.name}. Engines dead, life support failing, ${s.souls} aboard.`, 'warn', { id: p.id }); }
    if (this.crew > 0 && !this.quiet && s.state === 'stranded' && s.called && !s.accepted && (s.wait = (s.wait || 0) + dt) > 240) { if (this.incoming === p.id) this.incoming = null; this.say(core, 'towed', `Comms: a rescue tug has the ${p.name} in tow. Everyone aboard is safe.`, 'comp'); this.remove(S, p.id); return; }   // nobody here answered: somebody else does
    if (s.state === 'helping') { if (S.dist(p) > BEAM_KM * 3) { s.state = 'stranded'; s.help = 0; this.say(core, 'help_lost', `Transporter: lost the lock on our engineers aboard the ${p.name}. Come back in range.`, 'warn'); }
      else if ((s.help += dt) >= HELP_SECS) { s.state = 'saved'; s.t = 0; this.stats.helped++; this.helped.push(`${S.sector.seed}|${s.short}`); if (this.helped.length > 60) this.helped.shift(); this.say(core, 'saved', `Comms: the ${p.name} has engines again. Our engineers are back aboard. Her captain sends thanks to the ${this.shipName}.`, 'good'); } }
    if (s.state === 'saved' && s.t > 25) { s.state = 'leaving'; s.t = 0; }
    if (s.state === 'leaving' && s.t > 5) { this.say(core, 'gone', `Science: the ${p.name} has gone to warp.`); this.remove(S, p.id); }
  }
  tickRaider(dt, core, S, p) {
    const s = p.ship, rel = sub(S.pos, p.pos), d = len(rel), toUs = norm(rel), warp = core.flight.warp > 0;
    // a jump to another system ends it: in the corridor nobody follows or shoots, and the sector she leaves is dropped with the raider in it
    if (S.jump && warp && ['closing', 'demand', 'attack'].includes(s.state)) {
      this.stats.escaped++; this.say(core, 'escaped', s.state === 'closing' ? 'Science: the unknown vessel has fallen behind. We outran it.' : `Helm: we are clear. The ${p.name} cannot follow us through the jump.`, 'good'); this.remove(S, p.id); return;
    }
    const moveTo = (want, kms) => { const gap = d - want, step = Math.min(Math.abs(gap), kms * dt) * Math.sign(gap); for (let i = 0; i < 3; i++) p.pos[i] += toUs[i] * step; };
    if (s.state === 'closing') {
      if (warp && d > 2e7) { this.stats.escaped++; this.say(core, 'escaped', 'Science: the unknown vessel has fallen behind. We outran it.', 'good'); this.remove(S, p.id); return; }
      moveTo(DEMAND_KM * 0.95, RAIDER_KMS);
      if (d <= DEMAND_KM) { s.state = 'demand'; s.t = 0; p.dark = false; this.incoming = p.id; this.say(core, 'demand', `Comms: the ${p.name} hails us. "Lower your shields and hand over your cargo, Federation. Or we take it."`, 'warn', { id: p.id }); this.talk = { id: p.id, ...this.talkFor(core, p) }; this.reply = null; }   // they opened the channel: the answers are on the comms panel at once
      return;
    }
    if (s.state === 'demand') { moveTo(DEMAND_KM * 0.95, RAIDER_KMS); if (s.t > DEMAND_SECS) this.attack(core, S, p, 'They tire of waiting.'); return; }
    if (s.state === 'attack') {
      if (warp && d > 5e6) { this.stats.escaped++; this.say(core, 'escaped', `Helm: we are clear. The ${p.name} cannot match our warp.`, 'good'); this.remove(S, p.id); return; }
      if (!warp) moveTo(STANDOFF, RAIDER_KMS);
      if ((s.fireT -= dt) <= 0 && d <= PHASER_KM) { s.fireT = SHOT_SECS; this.enemyShot(core, S, p); }
      return;
    }
    if (s.state === 'disabled' && s.t > 20) { s.state = 'fleeing'; s.t = 0; this.say(core, 'flee', `Science: the ${p.name} is limping away on thrusters.`); }
    if (s.state === 'fleeing' || s.state === 'leaving') { for (let i = 0; i < 3; i++) p.pos[i] -= toUs[i] * RAIDER_KMS * 0.4 * dt; if (s.t > 30 || d > 3e6) { this.say(core, 'gone', `Science: the ${p.name} has gone to warp.`); this.remove(S, p.id); } }
  }
  // nobody at tactical: the watch raises the shields and shoots back
  tickWatch(dt, core, S) {
    const p = this.raider(S), on = p?.ship.state === 'attack';
    if (!on) { this.idle = 0; if (this.wasShields !== undefined && !['closing', 'demand'].includes(p?.ship.state)) { if (core.shields.manual === true) core.setShields(this.wasShields); this.wasShields = undefined; } return; }
    if (!(this.crew > 0) || (this.idle += dt) < this.crew) return;
    if (!core.shields.up && core.shields.manual !== true) { this.wasShields = core.shields.manual; core.setShields(true); }
    if (this.charge >= 1) { const f = S.focus; S.setFocus(p.id); if (this.canFire(core).ok) this.fire(core, true); S.focus = f; }
  }
  attack(core, S, p, why = '') { const s = p.ship; if (s.state === 'attack') return; s.state = 'attack'; s.t = 0; s.fireT = 2; p.dark = false; if (this.incoming === p.id) this.incoming = null; this.talk = null; this.say(core, 'attack', `Tactical: the ${p.name} is powering weapons. ${why} Shields, now.`.replace('  ', ' '), 'warn', { id: p.id }); }
  enemyShot(core, S, p) {
    const r = rng(hash(`${this.seed}|shot|${p.id}|${Math.round(p.ship.t * 10)}`)), chance = 0.72 - (this.evade > 0 ? 0.4 : 0) - (core.flight.impulse > 0.5 ? 0.1 : 0);
    this.shot = { from: p.id, to: 'us', hit: false, t: 0.35 };
    if (r() > chance) return this.say(core, 'miss', `Tactical: the ${p.name} fires. A miss.`, 'comp');
    this.shot.hit = true; this.stats.hits++;
    const sh = core.shields;
    if (sh.up && sh.strength > 0.05) { sh.strength = Math.max(0, sh.strength - 0.14); return this.say(core, 'hit', `Tactical: hit on the shields. Shields at ${pct(sh.strength)}.`, 'warn', { k: 0.4 }); }
    const id = HIT_SYSTEMS[Math.floor(r() * HIT_SYSTEMS.length)], name = SYSTEMS.find(x => x.id === id)?.name || id;
    core.state?.damage?.(id, 0.16 + r() * 0.1, { part: 'phaser hit' });
    this.say(core, 'hull', `Tactical: direct hit on the hull${sh.up ? '' : ', shields are down'}. ${name} damaged.`, 'warn', { k: 1, sys: id });
  }

  // ---- tactical: phasers and evasive pattern (operations station)
  target(S) { return this.ship(S, S?.focus); }
  canFire(core) {
    const S = core.space, p = this.target(S);
    if (!p) return { ok: false, why: 'No ship targeted. Pick one as the contact.' };
    if (core.flight.warp > 0) return { ok: false, why: 'Cannot fire at warp.' };
    if (core.sat('computer') < 0.6) return { ok: false, why: 'Targeting scanners offline: not enough power to the computer.' };
    if (S.dist(p) > PHASER_KM) return { ok: false, why: `Out of phaser range: ${fmtKm(S.dist(p))} (${fmtKm(PHASER_KM)} at most).` };
    if (this.charge < 1) return { ok: false, why: `Phasers charging, ${pct(this.charge)}.` };
    return { ok: true, p };
  }
  fire(core, watch = false) {
    const c = this.canFire(core); if (!c.ok) return c; if (!watch) this.idle = 0;
    const S = core.space, p = c.p, s = p.ship, r = rng(hash(`${this.seed}|fire|${p.id}|${this.stats.hits}|${Math.round(s.t * 10)}|${Math.round(s.hull * 100)}`));
    this.charge = 0; const hit = r() < (s.state === 'attack' ? 0.8 : 0.95); this.shot = { from: 'us', to: p.id, hit, t: 0.35 };
    if (s.type !== 'raider') { s.state = 'leaving'; s.t = 0; this.say(core, 'friendly_fire', `Tactical: we fired on the ${p.name}! They are running.`, 'warn'); return { ok: true, hit, text: 'They are running.' }; }
    if (s.state === 'closing' || s.state === 'demand') this.attack(core, S, p, 'We fired first.');
    if (!hit) { this.say(core, 'fire_miss', `Tactical: phasers fired. A miss.`); return { ok: true, hit }; }
    if (s.sh > 0.05) s.sh = Math.max(0, s.sh - 0.34); else s.hull = Math.max(0, s.hull - 0.25);
    const what = s.sh > 0.05 ? `their shields at ${pct(s.sh)}` : s.hull > 0.3 ? `their shields are down, hull at ${pct(s.hull)}` : 'their engines are out';
    if (s.hull <= 0.3 && ['attack', 'demand', 'closing'].includes(s.state)) { s.state = 'disabled'; s.t = 0; this.stats.beaten++; this.incoming = p.id; this.say(core, 'disabled', `Tactical: a hit. ${what[0].toUpperCase() + what.slice(1)}. The ${p.name} hails us: "We yield! Let us go."`, 'good', { id: p.id }); }
    else this.say(core, 'fire_hit', `Tactical: a hit, ${what}.`, 'good');
    return { ok: true, hit };
  }
  evasive(core) {
    if (core.flight.warp > 0) return { ok: false, why: 'Already at warp.' };
    if (core.flight.impulse < 0.1) return { ok: false, why: 'We need impulse for an evasive pattern (10 % or more).' };
    if (this.evadeCd > 0) return { ok: false, why: `Helm is still pulling out of the last one (${Math.ceil(this.evadeCd)} s).` };
    this.evade = 12; this.evadeCd = 20; return { ok: true, secs: 12 };
  }

  // ---- docking (helm)
  canDock(core) {
    const S = core.space, p = this.target(S);
    if (!p) return { ok: false, why: 'Pick a ship as the contact first.' };
    if (!['trader', 'science'].includes(p.ship.type) || p.ship.state !== 'idle') return { ok: false, why: `The ${p.name} will not take us alongside.` };
    if (this.dock?.id === p.id) return { ok: false, why: this.dock.done ? 'Already docked.' : 'Docking under way.' };
    if (S.dist(p) > DOCK_KM) return { ok: false, why: `Too far: ${fmtKm(S.dist(p))} (${fmtKm(DOCK_KM)} at most). Plot a course to her first.` };
    if (core.flight.warp > 0 || core.flight.impulse > 0.02 || core.helm.warp > 0 || core.helm.impulse > 0.02) return { ok: false, why: 'Come to a stop first.' };
    return { ok: true, p };
  }
  startDock(core) { const c = this.canDock(core); if (!c.ok) return c; core.allStop(); this.dock = { id: c.p.id, t: 0, done: false }; return { ok: true, secs: DOCK_SECS, name: c.p.name }; }
  undock(core) { const p = this.dock && this.ship(core.space, this.dock.id); if (!p) return { ok: false, why: 'Not docked.' }; this.dock = null; this.say(core, 'undocked', `Helm: clear of the ${p.name}. Docking clamps released.`); return { ok: true }; }
  docked(S) { return this.dock?.done ? this.ship(S, this.dock.id) : null; }
  // docked with a trader: a find from the pad for repairs (the worst damaged system) or for goods of theirs (onto the pad)
  trade(core) {
    const S = core.space, p = this.docked(S);
    if (!p || p.ship.type !== 'trader') return { ok: false, why: 'Dock with a trader first.' };
    if (p.ship.trades >= 3) return { ok: false, why: `The ${p.name} has nothing left to trade.` };
    if (!S.hold.length) return { ok: false, why: 'They want a find in trade. Beam one aboard first: the pad is empty.' };
    const give = S.hold.shift(); p.ship.trades++; this.stats.traded++;
    const worst = core.state ? SYSTEMS.filter(x => core.state.hp(x.id) < 0.75).sort((a, b) => core.state.hp(a.id) - core.state.hp(b.id))[0] : null;
    if (worst) { core.state.repair(worst.id, { hp: 1, by: 'trader' }); const text = `Trade: the ${give.name} for parts. Their engineers fix the ${worst.name}.`; this.say(core, 'trade', text, 'good'); return { ok: true, text, fixed: worst.id }; }
    const r = rng(hash(`${this.seed}|${p.id}|${p.ship.trades}|${S.sector.seed}`)), got = GOODS[Math.floor(r() * GOODS.length)];
    S.hold.push({ name: got, from: p.name }); const text = `Trade: the ${give.name} for ${an(got[0].toLowerCase() + got.slice(1))}. It is on the transporter pad.`; this.say(core, 'trade', text, 'good'); return { ok: true, text, got };
  }
  // a stranded ship: beam engineers over
  canHelp(core) {
    const S = core.space, p = this.target(S) || this.ships(S).find(q => q.ship.type === 'distress');
    if (!p || p.ship.type !== 'distress') return { ok: false, why: 'No ship needs our engineers.' };
    if (p.ship.state !== 'stranded') return { ok: false, why: p.ship.state === 'helping' ? 'Our engineers are already aboard.' : `The ${p.name} needs no help now.` };
    if (core.flight.warp > 0) return { ok: false, why: 'Cannot beam at warp.' };
    if (S.surface(p) > BEAM_KM) return { ok: false, why: `Out of transporter range: ${fmtKm(S.surface(p))} (${fmtKm(BEAM_KM)} at most).` };
    if (core.shields.up) return { ok: false, why: 'Shields are up. Lower them to beam.' };
    if (core.lvl('transport') >= 2) return { ok: false, why: 'Transporter offline.' };
    return { ok: true, p };
  }
  help(core) { const c = this.canHelp(core); if (!c.ok) return c; const s = c.p.ship; s.state = 'helping'; s.help = 0; s.accepted = true; this.say(core, 'engineers', `Transporter: an engineering team is aboard the ${c.p.name}. About ${HELP_SECS} seconds. Hold position.`, 'comp'); return { ok: true, secs: HELP_SECS }; }

  // ---- hails (communications station)
  hail(core) {
    const S = core.space; if (!S) return { ok: false, why: 'No sensor data.' };
    if (core.sat('computer') < 0.6) return { ok: false, why: 'Comm array has no power.' };
    const calling = this.ship(S, this.incoming); let p = (calling?.ship.type === 'raider' && calling) || this.target(S) || calling || this.ships(S).filter(q => S.dist(q) < COMM_KM).sort((a, b) => S.dist(a) - S.dist(b))[0];
    if (!p) return { ok: false, why: 'Hailing frequencies open. No reply: no ships in range.' };
    if (S.dist(p) > COMM_KM) return { ok: false, why: `The ${S.label(p)} is out of comm range.` };
    if (this.incoming === p.id) this.incoming = null;
    const t = this.talkFor(core, p); if (!t) return { ok: false, why: `No reply from the ${S.label(p)}.` };
    this.talk = { id: p.id, ...t }; this.reply = null; return { ok: true, text: t.text, opts: t.opts };
  }
  talkFor(core, p) {
    const s = p.ship, n = p.name, B = ['bye', 'Close channel'];
    if (s.state === 'leaving' || s.state === 'fleeing') return null;
    if (s.type === 'trader') return { text: `${n}: "Free trader ${s.short} here. Parts, goods, gossip. Dock with us and we'll trade, a find from your pad for anything we have."`, opts: [['news', 'Ask for news'], ['trade', this.docked(core.space)?.id === p.id ? 'Trade a find' : 'Ask to trade'], B] };
    if (s.type === 'science') return { text: `${n}: "Greetings, ${this.shipName}. We have been mapping this system. Happy to swap sensor logs."`, opts: [['share', 'Swap sensor logs'], ['news', 'Ask for news'], B] };
    if (s.type === 'distress') return s.state === 'stranded' ? { text: `${n}: "Our engines are dead and life support is failing. ${s.souls} of us aboard. Please help."`, opts: [['help', 'We are on our way'], B] }
      : { text: `${n}: "${s.state === 'helping' ? 'Your engineers are working. Thank you.' : `We owe you our lives, ${this.shipName}.`}"`, opts: [B] };
    if (s.state === 'closing') return null;
    if (s.state === 'demand') return { text: `${n}: "Lower your shields and hand over your cargo. Last warning."`, opts: [['comply', 'Hand over the cargo'], ['refuse', 'Refuse'], ['bluff', 'Warn them off'], B] };
    if (s.state === 'attack') return { text: `${n}: "Surrender your ship!"`, opts: [['yield', 'Demand they stand down'], B] };
    if (s.state === 'disabled') return { text: `${n}: "We yield! Let us go and you won't see us again."`, opts: [['letgo', 'Let them go'], B] };
    return null;
  }
  answer(core, key) {
    const S = core.space, t = this.talk, p = t && this.ship(S, t.id); if (!p) return { ok: false, why: 'No channel open. Hail a ship first.' };
    if (!t.opts.some(o => o[0] === key)) return { ok: false, why: 'Not an answer here.' };
    this.reply = key; const s = p.ship, done = (text, tone = 'comp', what = 'reply') => { this.say(core, what, text, tone); const nt = this.talkFor(core, p); this.talk = key === 'bye' || !nt ? null : { id: p.id, ...nt }; return { ok: true, text }; };
    const r = rng(hash(`${this.seed}|${p.id}|${key}|${Math.round(s.t)}`));
    switch (key) {
      case 'bye': return done(`Comms: channel to the ${p.name} closed.`);
      case 'news': {
        if (s.news) return done(`${p.name}: "That is all we know."`);
        s.news = true; const q = S.sector.pois.filter(x => !['ship', 'star'].includes(x.kind) && (S.scans[x.id] ?? -1) < 1).sort((a, b) => S.dist(a) - S.dist(b))[0];
        if (!q) return done(`${p.name}: "Quiet out here. You have seen it all."`);
        S.scans[q.id] = Math.max(S.scans[q.id] ?? -1, 1); return done(`${p.name}: "Have a look at ${q.name}, ${fmtKm(S.dist(q))} from you." Their readings are in our sensor log.`, 'good');
      }
      case 'trade': return this.docked(S)?.id === p.id ? (() => { const x = this.trade(core); if (!x.ok) return done(`${p.name}: "${x.why}"`, 'warn'); const nt = this.talkFor(core, p); this.talk = nt ? { id: p.id, ...nt } : null; return x; })()
        : done(`${p.name}: "Come alongside, within ${fmtKm(DOCK_KM)}, all stop, and dock from your helm."`);
      case 'share': {
        if (s.shared) return done(`${p.name}: "You have our logs already."`);
        s.shared = true; const qs = S.sector.pois.filter(x => !['ship', 'star'].includes(x.kind) && (S.scans[x.id] ?? -1) < 2).sort(() => r() - 0.5).slice(0, 2);
        for (const q of qs) S.scans[q.id] = 2;
        return done(qs.length ? `${p.name}: "Sending our surveys of ${qs.map(q => q.name).join(' and ')}." They are in our sensor log.` : `${p.name}: "Your logs are better than ours!"`, 'good');
      }
      case 'help': s.accepted = true; return done(`${p.name}: "Thank you! Come within ${fmtKm(BEAM_KM)}, lower your shields and send engineers."`, 'good');
      case 'comply': { const took = S.hold.splice(0, 2); this.stats.robbed++; s.state = 'leaving'; s.t = 0; this.talk = null; this.incoming = null;
        const text = took.length ? `Comms: we beamed over ${took.map(x => x.name).join(' and ')}. The ${p.name} breaks off.` : `Comms: they scan our empty pad and laugh. The ${p.name} breaks off.`; this.say(core, 'comply', text, 'warn'); return { ok: true, text }; }
      case 'refuse': this.attack(core, S, p, 'They do not like the answer.'); return { ok: true, text: 'They power weapons.' };
      case 'bluff': case 'yield': {
        const odds = (key === 'bluff' ? 0.2 : 0.05) + (core.shields.up ? 0.2 : 0) + (core.alert.level === 'red' ? 0.15 : 0) + (1 - s.hull) * 0.8;
        if (r() < odds) { s.state = 'leaving'; s.t = 0; this.talk = null; this.incoming = null; this.stats.beaten++; const text = `Comms: the ${p.name} backs down and breaks off.`; this.say(core, 'bluff_ok', text, 'good'); return { ok: true, text }; }
        if (key === 'bluff') { this.attack(core, S, p, 'They call our bluff.'); return { ok: true, text: 'They call our bluff.' }; }
        return done(`${p.name}: "Never!"`, 'warn');
      }
      case 'letgo': s.state = 'fleeing'; s.t = 0; this.talk = null; this.incoming = null; return done(`Comms: we let the ${p.name} go. She limps off.`, 'comp');
    }
    return { ok: false, why: 'Not an answer here.' };
  }

  // ---- for the panels
  status(core) {
    const S = core.space, p = this.target(S); if (!p) return 'no ship targeted';
    const s = p.ship, known = !p.dark;
    return `${S.label(p)}, ${fmtKm(S.dist(p))}${known ? `, shields ${pct(s.sh)}, hull ${pct(s.hull)}` : ''}${s.type === 'raider' && s.state === 'attack' ? ', hostile' : ''}`;
  }
  summary() { return { charge: this.charge, evade: this.evade, dock: this.dock ? { ...this.dock } : null, talk: this.talk ? { ...this.talk } : null, incoming: this.incoming, stats: { ...this.stats } }; }

  toJSON() { return { helped: this.helped.slice(-60), log: this.log.slice(-40), stats: { ...this.stats } }; }
  load(o) {
    if (!o || typeof o !== 'object') return this;
    if (Array.isArray(o.helped)) this.helped = o.helped.filter(s => typeof s === 'string' && s.length < 60).slice(-60);
    if (Array.isArray(o.log)) this.log = o.log.filter(s => typeof s === 'string' && s.length < 200).slice(-40);
    if (o.stats && typeof o.stats === 'object') for (const k of Object.keys(this.stats)) { const v = +o.stats[k]; if (Number.isFinite(v)) this.stats[k] = Math.max(0, Math.min(1e6, Math.floor(v))); }
    return this;
  }
}
