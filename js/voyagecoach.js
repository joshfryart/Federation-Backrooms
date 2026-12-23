// Tutorial voyage (release polish, step 11): a short guided first warp jump. Pure logic, no DOM, so node tests drive it.
// It stays silent until you first sit at the Navigation or Helm console in Systems Nominal; then three steps walk you
// through picking a system on the star chart, engaging the jump and arriving. js/coach.js draws the card. Done once
// (localStorage fb_vcoach); Y skips it.
export const VOYAGE_SEATS = new Set(['nav', 'helm', 'command']);
export const AWAY = 20;   // s away from those seats before the card goes: the lesson waits there and comes back with you
export const VOYAGE_STEPS = [
  { id: 'pick', t: 'Pick a star system to visit', s: (q) => q.seat === 'nav' ? 'On this Navigation panel, under Star chart, press a system in "Warp to system". Only systems one lane away are listed.' : 'Destinations are picked at the Navigation console, under Star chart. Step away and sit at Navigation.' },
  { id: 'jump', t: 'Engage the warp jump', s: (q) => q.seat === 'nav' ? 'Press "Engage warp jump". The ship needs to be clear of the planets first; the readout says how far.' : 'At Navigation press "Engage warp jump". Helm\'s Plotted course group shows the jump too.' },
  { id: 'arrive', t: 'Hold warp until you arrive', s: () => 'The jump counts down at warp. Dropping below warp 1 aborts it. The star chart rings the new system when you get there.' },
];

// q: { seat, pick, cur, jumping } read from the game each tick
export class VoyageCoach {
  constructor(done = false) { this.state = done ? 'done' : 'wait'; this.step = 0; this.c0 = null; this.ok = 0; this.fin = 0; this.away = 0; }
  get active() { return this.state === 'on'; }
  get shown() { return this.active && this.away < AWAY; }
  skip() { if (this.state === 'on' || this.state === 'wait') { this.state = 'done'; this.fin = 0; return true; } return false; }
  tick(dt, q) {
    this.away = VOYAGE_SEATS.has(q.seat) || q.jumping ? 0 : this.away + dt;
    if (this.state === 'wait') { if (q.space && VOYAGE_SEATS.has(q.seat)) { this.state = 'on'; this.step = 0; this.c0 = q.cur; } else return null; }
    if (this.state === 'done') { if (this.fin > 0) this.fin -= dt; return null; }
    if (this.ok > 0) { this.ok -= dt; if (this.ok <= 0) { this.step++; if (this.step >= VOYAGE_STEPS.length) { this.state = 'done'; this.fin = 8; return 'finished'; } } return null; }
    const id = VOYAGE_STEPS[this.step].id, moved = q.cur !== this.c0;
    const ok = id === 'pick' ? (!!q.pick && q.pick !== q.cur) || q.jumping || moved : id === 'jump' ? q.jumping || moved : moved && !q.jumping;
    if (ok) this.ok = 1.1;
    else if (id === 'arrive' && !q.jumping && !moved) this.step = 1;   // jump lost (dropped below warp 1): engage it again
    return null;
  }
  // what the card shows, or null
  view(q) {
    if (this.shown) { const st = VOYAGE_STEPS[this.step], ok = this.ok > 0; return { head: 'First voyage training', of: `${this.step + 1} / ${VOYAGE_STEPS.length}`, t: ok ? '✓ Good.' : st.t, s: ok ? '' : st.s(q), frac: (this.step + (ok ? 1 : 0)) / VOYAGE_STEPS.length, ok }; }
    if (this.state === 'done' && this.fin > 0) return { head: 'Voyage training complete', t: 'You can fly between stars.', s: 'Science\'s "Long-range scan" charts systems within 20 light years. Away teams beam down to the planets you find.', frac: 1, ok: true, end: true };
    return null;
  }
}
