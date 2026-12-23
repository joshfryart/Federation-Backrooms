// Frame pacing: which display refreshes the game draws on (js/main.js frame). No three.js import: tools/test.mjs drives it in node.
// The old rule was "skip this callback when fewer than 12 ms have passed on performance.now()". That clock is read when the callback gets to run, not when the
// screen refreshes, so one callback a few ms late made the next one look early and it was skipped: a dropped frame on a 60 or 75 Hz screen for no reason. On a
// 165 Hz screen two refreshes are 12.1 ms, right on the limit, so frames came out at random after 12 or 18 ms, and on 90 and 100 Hz every other refresh was lost
// (45 and 50 a second). Now the refresh length is measured from the browser's own frame timestamps and every n-th refresh is drawn, always the same n.
//   60 -> 60   75 -> 75   90 -> 90   100 -> 100   120 -> 60   144 -> 72   165 -> 82.5   240 -> 80   (frames a second)
// keepSlow (phones): 90 Hz stays at 45, as it was, so a phone draws no more frames than before (heat, battery).
export const PACE = { MIN_MS: 11.5, MAX_MS: 17.5, KEEP: 60, FIRST: 12 };

/** how many refreshes of `period` ms each drawn frame lasts */
export function everyNth(period, keepSlow = false) {
  const n = Math.max(1, Math.ceil(PACE.MIN_MS / period)); return !keepSlow && n > 1 && n * period > PACE.MAX_MS ? n - 1 : n;
}

export class Pacer {
  constructor({ keepSlow = false } = {}) { this.keepSlow = keepSlow; this.period = 1000 / 60; this.n = 1; this.gaps = []; this.prev = null; this.drawn = null; }
  // ts: the timestamp requestAnimationFrame passed. Returns the ms since the last drawn frame when this refresh is to be drawn, else 0.
  tick(ts) {
    if (this.prev !== null) this._measure(ts - this.prev); this.prev = ts;
    if (this.drawn === null) { this.drawn = ts; return 0; }
    const ms = ts - this.drawn; if (ms < (this.n - 0.5) * this.period) return 0;
    this.drawn = ts; return ms;
  }
  // The refresh length is near the shortest gap between callbacks: a busy page misses refreshes, it never gets extra ones. The 10th percentile leaves out odd short gaps.
  _measure(gap) {
    if (!(gap > 1.5 && gap < 100)) return; const g = this.gaps; g.push(gap); if (g.length > PACE.KEEP) g.shift();
    if (g.length < PACE.FIRST || (this.k = (this.k || 0) + 1) % 10) return;
    const p = g.slice().sort((a, b) => a - b)[Math.floor(g.length / 10)]; if (Math.abs(p - this.period) < this.period * 0.04) return;
    this.period = Math.min(p, 1000 / 30); this.n = everyNth(this.period, this.keepSlow);
  }
}
