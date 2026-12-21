// Procedural music for travel and crises (Systems Nominal). No files: every note is a Web Audio oscillator.
//   musicBar(mood, bar) -> { secs, notes: [{ beat, midi, dur (beats), inst, vol }] }   pure, node-testable (tools/test-sound.mjs)
//   new Music(sound).set(mood) once a frame with 'travel' | 'crisis' | null, .tick() schedules ahead on sound.ctx into sound.musicBus.
//   A change of mood fades the old one out (~1.5 s) and starts the new one on a fresh bar.
// travel: D dorian, 66 bpm, a slow pad with a sparse arpeggio and a held bass. crisis: A minor, 128 bpm, driving eighth-note bass, stabs, a thud and hats.
export const MOODS = {
  travel: { bpm: 66, root: 62, scale: [0, 2, 3, 5, 7, 9, 10], chords: [[0, 3, 7], [-2, 2, 5], [5, 9, 12], [3, 7, 10]] },
  crisis: { bpm: 128, root: 57, scale: [0, 2, 3, 5, 7, 8, 10, 11], chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-5, -1, 2]] },
};
const ARP = [0, 1, 2, 1, 2, 0, 1, 2];                      // chord-tone order for the travel arpeggio (eighths)
const rest = (bar, i) => ((bar * 7 + i * 13) % 11) < 3;    // the arpeggio leaves gaps (fixed pattern, not random: tests can pin it)
export const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function musicBar(mood, bar = 0) {
  const M = MOODS[mood]; if (!M) return { secs: 0, notes: [] };
  const secs = 4 * 60 / M.bpm, ch = M.chords[bar % M.chords.length], r = M.root, notes = [];
  if (mood === 'travel') {
    for (const c of ch) notes.push({ beat: 0, midi: r + c - 12, dur: 4, inst: 'pad', vol: 0.05 });
    notes.push({ beat: 0, midi: r + ch[0] - 24, dur: 3, inst: 'bass', vol: 0.06 });
    for (let i = 0; i < 8; i++) if (!rest(bar, i)) notes.push({ beat: i * 0.5, midi: r + ch[ARP[i]] + (i >= 4 && bar % 2 ? 12 : 0), dur: 0.45, inst: 'arp', vol: 0.035 });
  } else {
    for (let i = 0; i < 8; i++) notes.push({ beat: i * 0.5, midi: r + ch[0] - 24 + (i % 4 === 3 ? 12 : 0), dur: 0.4, inst: 'bass', vol: 0.07 });
    for (const b of [0, 1.5]) for (const c of ch) notes.push({ beat: b, midi: r + c, dur: 0.3, inst: 'stab', vol: 0.03 });
    for (const b of [0, 2]) notes.push({ beat: b, midi: 33, dur: 0.5, inst: 'thud', vol: 0.12 });
    for (let i = 0; i < 4; i++) notes.push({ beat: i + 0.5, midi: 0, dur: 0.1, inst: 'hat', vol: 0.025 });
  }
  return { secs, notes };
}

export class Music {
  constructor(sound) { this.s = sound; this.want = null; this.cur = null; this.bar = 0; this.next = 0; this.g = null; this.swapAt = 0; this.played = 0; }
  set(mood) { this.want = MOODS[mood] ? mood : null; }
  get mood() { return this.cur; }
  tick() {
    const s = this.s, ctx = s?.ctx; if (!ctx || !s.musicBus || ctx.state === 'closed') return;
    if (!this.g) { this.g = ctx.createGain(); this.g.gain.value = 0; this.g.connect(s.musicBus); }
    const now = ctx.currentTime;
    if (this.want !== this.cur) {
      if (!this.swapAt) { this.g.gain.setTargetAtTime(0, now, 0.5); this.swapAt = now + (this.cur ? 1.6 : 0.05); }
      else if (now >= this.swapAt) { this.swapAt = 0; this.cur = this.want; this.bar = 0; this.next = now + 0.1; this.fresh(); if (this.cur) this.g.gain.setTargetAtTime(1, now, 0.8); }
    }
    if (!this.cur) return;
    while (this.next < now + 0.5) { const { secs, notes } = musicBar(this.cur, this.bar); const beat = secs / 4; for (const n of notes) this.play(n, this.next + n.beat * beat, n.dur * beat); this.next += secs; this.bar++; }
  }
  fresh() { const ctx = this.s.ctx, old = this.g; this.g = ctx.createGain(); this.g.gain.value = 0; this.g.connect(this.s.musicBus); setTimeout(() => { try { old.disconnect(); } catch (e) { /* gone */ } }, 6000); }
  play(n, t, d) {
    const ctx = this.s.ctx, g = ctx.createGain(), out = this.g; this.played++;
    const env = (a, r) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(n.vol, t + a); g.gain.setValueAtTime(n.vol, t + Math.max(a, d - r)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + r); };
    if (n.inst === 'hat') { const b = ctx.createBufferSource(), f = ctx.createBiquadFilter(); b.buffer = this.s.noiseBuf; f.type = 'highpass'; f.frequency.value = 7000; b.connect(f); f.connect(g); env(0.002, 0.04); b.start(t, Math.random()); b.stop(t + d + 0.1); g.connect(out); return; }
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), hz = midiHz(n.midi);
    o.type = { pad: 'sawtooth', bass: 'sawtooth', arp: 'triangle', stab: 'square', thud: 'sine' }[n.inst] || 'sine'; o.frequency.setValueAtTime(hz, t);
    if (n.inst === 'thud') o.frequency.exponentialRampToValueAtTime(hz * 0.5, t + d);
    f.type = 'lowpass'; f.frequency.value = { pad: 900, bass: 320, arp: 3000, stab: 1800, thud: 200 }[n.inst] || 2000;
    o.connect(f); f.connect(g); g.connect(out);
    if (n.inst === 'pad') { o.detune.value = 7; const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = hz; o2.detune.value = -7; o2.connect(f); o2.start(t); o2.stop(t + d + 1.6); env(0.9, 1.4); }
    else env(n.inst === 'arp' ? 0.01 : 0.005, n.inst === 'arp' ? 0.25 : 0.08);
    o.start(t); o.stop(t + d + (n.inst === 'pad' ? 1.6 : 0.4));
  }
}
