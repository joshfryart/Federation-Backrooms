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
    if (t - (this.last.get(kind) ?? -1e9) < COOL) return null; this.last.set(kind, t);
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
export const RESPONSE_LINES = LINES;
