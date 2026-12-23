// Voyage and career (Systems Nominal). Plain data and logic, no DOM, no three.js: node-testable (tools/test-voyage.mjs).
// A voyage is many watches on the same ship with the same crew. It keeps:
//   seed       the crew seed: the roster, the deck plan and the crew's own ties to each other are rebuilt from it every watch
//   watches    watches stood so far (you stand your own watch once a ship day, so the stardate moves ~2.7 a watch)
//   player     who you are: { id, billet, base } (base = the billet's own rank). Promotions add to base, up to Commander
//   trust      each crew member's trust in you (js/duty.js trustMap), carried from watch to watch
//   merit      points toward the next promotion; promos [{ watch, from, to, sd }]
//   log        the captain's log: one entry per watch end, promotion or death { sd, watch, title, text }
//   seen       last seen totals from research / events / away (they keep their own records), so each watch counts only its own
//   V.begin(person) / V.rankFor(person) / V.endWatch(report) -> { promoted, entry } / V.died(person, cause, next) / V.toJSON() / V.load(o)
import { RANKS } from './data.js';
import { RANK_SHORT } from './crew.js';
import { shipIs } from './phases.js';

export const MAX_RANK = 5;                    // Commander; the captain's chair is the CO's billet, not a promotion
export const PROMO_GAP = 2;                   // at least this many watches between promotions
export const needFor = (n) => 4 + 3 * n;      // merit for the (n+1)th promotion: 4, 7, 10, ...
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const n0 = (x) => Math.max(0, +x || 0) | 0;
const s = (x, n) => String(x ?? '').replace(/[<>]/g, '').slice(0, n);

export class Voyage {
  constructor({ seed = 1 } = {}) {
    this.seed = n0(seed) || 1; this.sd0 = 52000 + (this.seed % 900) + ((this.seed >>> 10) % 10) / 10;
    this.watches = 0; this.player = null; this.trust = {}; this.merit = 0; this.promos = []; this.log = [];
    this.seen = { missions: 0, commended: 0, events: 0, evCommended: 0, trips: 0, finds: 0 };
    this.stats = { missions: 0, commended: 0, events: 0, trips: 0, finds: 0, deaths: 0 };
  }
  // stardate for the watch about to start (or the one in progress): one ship day (~2.7) per watch you stand
  get stardate() { return Math.round((this.sd0 + this.watches * 2.7) * 10) / 10; }
  get rankUps() { return this.promos.length; }
  // first watch: remember who you are. Later watches: the same person (by id), if they are still aboard
  begin(person) {
    if (!person) return null;
    if (!this.player || this.player.id !== person.id) this.player = { id: person.id, billet: person.billet, base: person.rank, name: s(person.family, 40) };
    return this.player;
  }
  // your rank this watch: the billet's own rank plus promotions since you took it, capped
  rankFor(person) {
    if (!person || !this.player || person.id !== this.player.id) return person?.rank ?? 0;
    const up = this.promos.filter(p => p.id === this.player.id).length;
    return clamp(this.player.base + up, this.player.base, Math.max(this.player.base, MAX_RANK));
  }
  // apply rank + titles to the person object (js/crew.js names it from RANKS / RANK_SHORT)
  dress(person) {
    if (!person) return person; const r = this.rankFor(person); if (r === person.rank) return person;
    person.rank = r; person.rankTitle = RANKS[r][0]; person.short = `${RANK_SHORT[r]} ${person.family}`; person.full = `${person.rankTitle} ${person.given} ${person.family}`;
    return person;
  }
  trustOf(id) { const v = this.trust[id]; return v == null ? null : v; }
  keepTrust(map) {   // Map or object id -> 0..1
    const ent = map instanceof Map ? [...map.entries()] : Object.entries(map || {});
    for (const [k, v] of ent) if (Number.isFinite(+v)) this.trust[k] = Math.round(clamp(+v, 0, 1) * 1000) / 1000;
  }
  // one watch ended. report: { research: R.stats(), events: E.stats(), away: A.stats(), score 0..100, avgTrust 0..1, phase, person, trust Map, mission }
  endWatch(rep = {}) {
    const sd = this.stardate, R = rep.research || {}, E = rep.events || {}, A = rep.away || {}, S = this.seen;
    const d = (k, now) => { const v = Math.max(0, n0(now) - n0(S[k])); S[k] = n0(now); return v; };
    const missions = d('missions', R.done), commended = d('commended', R.commended), events = d('events', E.handled), evc = d('evCommended', E.commended), trips = d('trips', A.trips), finds = d('finds', A.finds);
    const did = +rep.score > 0 || missions + events + trips > 0;   // a watch slept through earns nothing, however well the ship ran without you
    const good = did && (!rep.phase || rep.phase === 'nominal'), score = clamp(+rep.score || 0, 0, 100), trustAvg = clamp(+rep.avgTrust || 0, 0, 1);
    const merit = missions * 2 + commended * 2 + events + evc + Math.min(2, trips) + (good ? 1 : 0) + (score >= 70 ? 1 : 0) + (did && trustAvg >= 0.6 ? 1 : 0);
    this.watches++; this.merit += merit;
    Object.assign(this.stats, { missions: this.stats.missions + missions, commended: this.stats.commended + commended, events: this.stats.events + events, trips: this.stats.trips + trips, finds: this.stats.finds + finds });
    if (rep.trust) this.keepTrust(rep.trust);
    const who = rep.person ? `${rep.person.short}, ${rep.person.title}` : 'Officer of the watch';
    const bits = [];
    bits.push(missions ? `${missions} research mission${missions > 1 ? 's' : ''} completed${commended ? `, ${commended} commended` : ''}` : 'No research mission completed');
    if (events) bits.push(`${events} ship event${events > 1 ? 's' : ''} handled`);
    if (trips) bits.push(`${trips} away trip${trips > 1 ? 's' : ''}, ${finds} find${finds === 1 ? '' : 's'} brought home`);
    bits.push(good ? 'The ship is in good order' : `The ship is ${shipIs(rep.phase)}`);
    const entry = this.note(sd, `Watch ${this.watches}`, `${who}. ${bits.join('. ')}. Merit ${merit}.`);
    // promotion: enough merit, not too soon after the last, not past Commander
    let promoted = null; const p = this.player, need = needFor(this.rankUps), last = this.promos.length ? this.promos[this.promos.length - 1].watch : 0;
    if (p && rep.person && rep.person.id === p.id) {
      const now = this.rankFor(rep.person);
      if (this.merit >= need && this.watches - last >= PROMO_GAP && now < MAX_RANK) {
        this.merit -= need; promoted = { id: p.id, watch: this.watches, from: now, to: now + 1, sd };
        this.promos.push(promoted); this.dress(rep.person);
        this.note(sd, 'Promotion', `${rep.person.given ? rep.person.given + ' ' : ''}${rep.person.family} promoted to ${RANKS[now + 1][0]}.`);
      }
    }
    return { promoted, entry, merit, need: needFor(this.rankUps), stardate: sd };
  }
  // you died on watch; next is who you carry on as. Their own rank (promotions were the dead officer's)
  died(person, cause, next) {
    this.stats.deaths++; this.note(this.stardate, 'Loss', `${person?.short || 'An officer'} died on watch: ${s(cause, 80)}.`);
    if (next) this.player = { id: next.id, billet: next.billet, base: next.rank, name: s(next.family, 40) };
  }
  note(sd, title, text) { const e = { sd, watch: this.watches, title: s(title, 40), text: s(text, 240) }; this.log.push(e); if (this.log.length > 60) this.log.splice(0, this.log.length - 60); return e; }
  toJSON() {
    return { seed: this.seed, watches: this.watches, player: this.player ? { ...this.player } : null, trust: { ...this.trust }, merit: this.merit, promos: this.promos.map(p => ({ ...p })), log: this.log.slice(-60), seen: { ...this.seen }, stats: { ...this.stats } };
  }
  load(o) {
    if (!o || typeof o !== 'object') return this;
    const v = new Voyage({ seed: o.seed }); Object.assign(this, { seed: v.seed, sd0: v.sd0 });
    this.watches = Math.min(n0(o.watches), 100000); this.merit = Math.min(n0(o.merit), 1000);
    const pl = o.player; this.player = pl && typeof pl === 'object' && Number.isFinite(+pl.id) ? { id: n0(pl.id), billet: s(pl.billet, 16).replace(/[^a-z_]/g, ''), base: clamp(n0(pl.base), 0, 6), name: s(pl.name, 40) } : null;
    this.trust = {}; if (o.trust && typeof o.trust === 'object') for (const [k, x] of Object.entries(o.trust).slice(0, 200)) if (/^\d{1,4}$/.test(k) && Number.isFinite(+x)) this.trust[k] = clamp(+x, 0, 1);
    this.promos = Array.isArray(o.promos) ? o.promos.filter(p => p && typeof p === 'object').slice(-6).map(p => ({ id: n0(p.id), watch: n0(p.watch), from: clamp(n0(p.from), 0, 6), to: clamp(n0(p.to), 0, 6), sd: +p.sd || 0 })) : [];
    this.log = Array.isArray(o.log) ? o.log.filter(e => e && typeof e.text === 'string').slice(-60).map(e => ({ sd: +e.sd || 0, watch: n0(e.watch), title: s(e.title, 40), text: s(e.text, 240) })) : [];
    for (const k of Object.keys(this.seen)) this.seen[k] = n0(o.seen?.[k]);
    for (const k of Object.keys(this.stats)) this.stats[k] = n0(o.stats?.[k]);
    return this;
  }
}
