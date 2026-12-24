// How the crew answer what you do to the ship (Systems Nominal, Saint John). Pure logic: node-testable.
// The ship core (js/shipcore.js) reports events; this turns each one into orders for the crew sim (js/sim.js redirect)
// and a line someone near you says. Engineers go to engineering when the reactor scrams or overheats, the air turns bad
// or a field or life-support feed browns out; anyone in the shuttle bay clears out when it is open to space; the
// holo-playroom empties when its safeties go off; the crew grumble when the lights brown out, cough when the air goes
// stale and stumble when the dampers are down.
//
//   const R = new CrewResponse({ seed })
//   R.on(ev, { people, where, overridden, t }) -> { orders: [{ person, room, spot, secs, activity, prio }], bark: { kind, line } | null }
//     people: living crew (not the player); where(p) -> { room, deckNo } (js/sim.js); overridden(p): already under orders; t: seconds

const LINES = {
  stale: ['Is it me, or is the air thick in here?', 'Somebody check the scrubbers. I can taste the air.', 'Headache. That will be the CO2.'],
  danger: ['I can\'t catch my breath. Life support, now!', 'Air\'s bad. Everyone take it slow.', 'That alarm is CO2. Engineering, move!'],
  heat: ['Reactor alarm. Engineering team, go!', 'That\'s the core. I\'m on my way.', 'Coolant problem. Clear the corridor.'],
  lights: ['Who turned the lights down?', 'Brownout again. Somebody pull the feed back up.', 'Great. Dinner in the dark.'],
  jolt: ['Whoa! Dampers!', 'Hold on to something!', 'My coffee! Who killed the dampers?'],
  bay: ['The bay is open to space! Out, out!', 'Field\'s down in the bay. Clear it!'],
  holo: ['Safeties off? I\'m not staying in there.', 'Nope. Not without the safeties.'],
  airlock: ['Outer door\'s open. Nobody go in the airlock.'],
  yellow: ['Yellow alert? What is it this time?', 'Hold on. Did they say yellow?', 'That is us on yellow. Stay close to your badge.', 'Yellow alert. I hope it is a drill.', 'Did you hear that? Yellow alert.'],
  clear: ['Green again. Good.', 'And we are back to green.', 'Stand down, then. Good.'],
};
const ENG_ROOMS = new Set(['engineering', 'plant', 'workshop']);
const COOL = 45;   // seconds before the crew say the same kind of thing again

export class CrewResponse {
  constructor({ seed = 1 } = {}) { this.seed = seed; this.last = new Map(); this.n = 0; }
  // up to n engineers, those already in engineering's spaces first, then the rest; never anyone under orders
  engineers(ctx, n) {
    const free = ctx.people.filter(p => p.dept === 'engineering' && !ctx.overridden(p));
    return free.sort((a, b) => (ENG_ROOMS.has(ctx.where(b)?.room) ? 1 : 0) - (ENG_ROOMS.has(ctx.where(a)?.room) ? 1 : 0) || a.id - b.id).slice(0, n);
  }
  bark(kind, t) {
    if (t - (this.last.get(kind) ?? -1e9) < (kind === 'yellow' || kind === 'clear' ? COOL * 6 : COOL)) return null; this.last.set(kind, t);
    const L = LINES[kind]; return { kind, line: L[(this.seed + this.n++) % L.length] };
  }
  on(ev, ctx) {
    const out = { orders: [], bark: null }, t = ctx.t || 0, send = (ps, room, secs, activity, prio) => { for (const person of ps) out.orders.push({ person, room, spot: 'door', secs, activity, prio }); };
    const inRoom = (room) => ctx.people.filter(p => ctx.where(p)?.room === room);
    switch (ev.type) {
      case 'scram': case 'heat': send(this.engineers(ctx, 2), 'engineering', 150, 'responding', 2); out.bark = this.bark('heat', t); break;
      case 'air':
        if (ev.level === 'danger') { send(this.engineers(ctx, 2), 'engineering', 180, 'responding', 2); out.bark = this.bark('danger', t); }
        else if (ev.level === 'stale') out.bark = this.bark('stale', t);
        break;
      case 'brownout':
        if (ev.group === 'hotel') out.bark = this.bark('lights', t);
        if (['life', 'fields'].includes(ev.group)) send(this.engineers(ctx, 1), 'engineering', 120, 'responding', 2);
        break;
      case 'alert': if (ev.kind === 'yellow' || ev.kind === 'clear') out.bark = this.bark(ev.kind, t); break;
      case 'jolt': out.bark = this.bark('jolt', t); break;
      case 'fix':
        if (ev.exposed && (ev.key === 'bayDoors' || ev.key === 'bayField')) { send(inRoom('shuttlebay'), 'cargo', 120, 'evacuating', 3); out.bark = this.bark('bay', t); }
        if (ev.key === 'holoSafe' && !ev.on) { send(inRoom('holodeck'), 'arboretum', 120, 'evacuating', 2); out.bark = this.bark('holo', t); }
        break;
      case 'airlock': if (ev.state === 'outer') { send(inRoom('airlock'), 'cargo', 90, 'evacuating', 3); out.bark = this.bark('airlock', t); } break;
    }
    return out;
  }
}
// A yellow alert, seen in the people near you: for a moment everybody stops and looks up (not all at once), their faces are serious while any
// alert lasts, and lighter for a little while after it. A red alert has its own answer (stations): nobody stops for that one.
//   tick(t, top) -> 'yellow' | 'clear' | null (it starts / it is over: time for a line)     looking(t, id)     strain(t): 1 serious, -1 relieved, 0 as always
const frac = (id, k) => { const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
export class AlertMood {
  constructor() { this.top = undefined; this.at = this.over = -1e9; }
  tick(t, top = null) {
    const was = this.top; this.top = top; if (was === undefined || was === top) return null;   // the first look at a ship that is already on alert (a loaded save) starts nothing
    if (!was && top === 'yellow') { this.at = t; return 'yellow'; } this.at = -1e9;
    if (!top) { this.over = t; return was === 'yellow' ? 'clear' : null; } return null;
  }
  looking(t, id) { const s = t - this.at - 0.3 - frac(id, 1) * 1.2; return s >= 0 && s < 2.2 + frac(id, 2) * 1.2; }
  strain(t) { return this.top ? 1 : t - this.over < 25 ? -1 : 0; }
}
export const RESPONSE_LINES = LINES;
