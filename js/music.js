// Procedural music (Systems Nominal). No files: every note is Web Audio oscillators and filtered noise.
//   musicBar(mood, bar) -> { secs, notes: [{ beat, midi, dur (beats), inst, vol, pan }] }   pure, node-testable (tools/test-sound.mjs)
//   new Music(sound).set(mood) once a frame with a MOODS key or null, .tick() schedules ahead on sound.ctx into sound.musicBus.
//   A change of mood fades the old one out (~1.5 s) and starts the new one on a fresh bar. .sting('win') plays a short phrase over it.
// Moods:
//   travel   D dorian, 66 bpm: a wide pad, a held bass with a sub, a plucked arpeggio that moves left and right
//   crisis   A minor, 128 bpm: driving eighth-note bass, filtered stabs, a thud and hats
//   duty     F lydian, 72 bpm, very soft: a few bell notes over a quiet pad (social rooms when nothing is happening)
//   explore  E phrygian, 60 bpm: a low drone, a slow pad, a bell motif with long gaps (away sites with air and light)
//   dread    B locrian, 50 bpm: a cluster drone, a heartbeat thud, a far bell (the derelict)
export const MOODS = {
  travel: { bpm: 66, root: 62, scale: [0, 2, 3, 5, 7, 9, 10], chords: [[0, 3, 7], [-2, 2, 5], [5, 9, 12], [3, 7, 10]] },
  crisis: { bpm: 128, root: 57, scale: [0, 2, 3, 5, 7, 8, 10, 11], chords: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-5, -1, 2]] },
  duty: { bpm: 72, root: 65, scale: [0, 2, 4, 6, 7, 9, 11], chords: [[0, 4, 7, 11], [2, 6, 9], [-1, 4, 7], [-3, 0, 4, 7]] },
  explore: { bpm: 60, root: 64, scale: [0, 1, 3, 5, 7, 8, 10], chords: [[0, 7, 15], [1, 8, 13], [0, 7, 15], [-2, 5, 10]] },
  dread: { bpm: 50, root: 59, scale: [0, 1, 3, 5, 6, 8, 10], chords: [[0, 1, 6], [0, 1, 6], [-2, 1, 5], [0, 1, 6]] },
};
// one-shot phrases over whatever plays: [beat, semitones above the mood's root (or D), dur, inst]
export const STINGS = { win: [[0, 0, 0.5, 'bell'], [0.5, 4, 0.5, 'bell'], [1, 7, 0.5, 'bell'], [1.5, 12, 2, 'bell'], [1.5, 0, 2.5, 'pad'], [1.5, 7, 2.5, 'pad'], [1.5, -12, 2.5, 'bass']] };
const ARP = [0, 1, 2, 1, 2, 0, 1, 2];                      // chord-tone order for the travel arpeggio (eighths)
const rest = (bar, i) => ((bar * 7 + i * 13) % 11) < 3;    // the arpeggio leaves gaps (fixed pattern, not random: tests can pin it)
const hum = (bar, i) => (((bar * 31 + i * 17) % 7) - 3) * 0.004;   // a little human timing, fixed per note (beats)
export const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const near = (M, m) => { for (let d = 0; d < 12; d++) for (const s of [m - d, m + d]) if (M.scale.includes((((s - M.root) % 12) + 12) % 12)) return s; return m; };   // snap to the mood's scale

export function musicBar(mood, bar = 0) {
  const M = MOODS[mood]; if (!M) return { secs: 0, notes: [] };
  const secs = 4 * 60 / M.bpm, ch = M.chords[bar % M.chords.length], r = M.root, notes = [], N = (n) => notes.push({ pan: 0, ...n });
  if (mood === 'travel') {
    ch.forEach((c, k) => N({ beat: 0, midi: r + c - 12, dur: 4, inst: 'pad', vol: 0.045, pan: [-0.4, 0, 0.4][k] ?? 0 }));
    N({ beat: 0, midi: r + ch[0] - 24, dur: 3, inst: 'bass', vol: 0.055 });
    for (let i = 0; i < 8; i++) if (!rest(bar, i)) N({ beat: Math.max(0, i * 0.5 + hum(bar, i)), midi: r + ch[ARP[i]] + (i >= 4 && bar % 2 ? 12 : 0), dur: 0.45, inst: 'pluck', vol: 0.03 + (i % 2 ? 0 : 0.008), pan: Math.sin(i * 0.8 + bar) * 0.5 });
  } else if (mood === 'crisis') {
    for (let i = 0; i < 8; i++) N({ beat: i * 0.5, midi: r + ch[0] - 24 + (i % 4 === 3 ? 12 : 0), dur: 0.4, inst: 'bass', vol: i % 2 ? 0.055 : 0.07 });
    for (const b of [0, 1.5]) ch.forEach((c, k) => N({ beat: b, midi: r + c, dur: 0.3, inst: 'stab', vol: 0.026, pan: [-0.3, 0, 0.3][k] ?? 0 }));
    if (bar % 4 === 3) ch.forEach((c, k) => N({ beat: 3, midi: r + c + 12, dur: 0.25, inst: 'stab', vol: 0.02, pan: [0.3, 0, -0.3][k] ?? 0 }));   // a turnaround every fourth bar
    for (const b of [0, 2]) N({ beat: b, midi: 33, dur: 0.5, inst: 'thud', vol: 0.12 });
    for (let i = 0; i < 4; i++) N({ beat: i + 0.5, midi: 0, dur: 0.1, inst: 'hat', vol: 0.022, pan: i % 2 ? 0.25 : -0.25 });
  } else if (mood === 'duty') {
    ch.forEach((c, k) => N({ beat: 0, midi: r + c - 12, dur: 4, inst: 'pad', vol: 0.022, pan: [-0.3, -0.1, 0.1, 0.3][k] ?? 0 }));
    const pat = [[0, 2], [1.5, 1], [2.5, 3], [3, 0]].filter((_, i) => ((bar + i) % 3) !== 1);   // a few bell notes, a different gap each bar
    for (const [b, k] of pat) N({ beat: b + Math.abs(hum(bar, k)), midi: near(M, r + ch[k % ch.length] + 12), dur: 1.5, inst: 'bell', vol: 0.02, pan: (k - 1.5) * 0.3 });
  } else if (mood === 'explore') {
    N({ beat: 0, midi: r - 24, dur: 4, inst: 'drone', vol: 0.04 });
    ch.forEach((c, k) => N({ beat: 0, midi: r + c - 12, dur: 4, inst: 'pad', vol: 0.03, pan: [-0.5, 0, 0.5][k] ?? 0 }));
    if (bar % 2) N({ beat: 2, midi: near(M, r + 12), dur: 2, inst: 'bell', vol: 0.016, pan: -0.3 });
    else for (const [b, s] of [[0.5, 7], [1.5, 8], [2.5, 3]]) N({ beat: b, midi: near(M, r + s + (bar % 4 ? 0 : 12)), dur: 2, inst: 'bell', vol: 0.022, pan: s / 10 - 0.4 });
  } else {   // dread
    for (const c of ch) N({ beat: 0, midi: r + c - 24, dur: 4, inst: 'drone', vol: 0.03 });
    for (const b of [0, 0.4]) N({ beat: b, midi: 28, dur: 0.3, inst: 'thud', vol: b ? 0.06 : 0.09 });
    if (bar % 3 === 2) N({ beat: 2.5, midi: near(M, r + 13), dur: 3, inst: 'bell', vol: 0.014, pan: 0.6 });
  }
  return { secs, notes };
}
// the notes of a sting, timed in seconds from its start (pure)
export function stingNotes(name, root = 62) { return (STINGS[name] || []).map(([beat, s, dur, inst]) => ({ t: beat * 0.32, midi: root + s, dur: dur * 0.32, inst, vol: inst === 'bell' ? 0.05 : inst === 'bass' ? 0.06 : 0.035, pan: inst === 'bell' ? (s % 12) / 12 - 0.4 : 0 })); }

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
    if (this.next < now) this.next = now + 0.1;   // nobody ticked for a while (pause, a menu): go on from here, do not play the missed bars all at once
    while (this.next < now + 0.5) { const { secs, notes } = musicBar(this.cur, this.bar); const beat = secs / 4; for (const n of notes) this.play(n, this.next + n.beat * beat, n.dur * beat); this.next += secs; this.bar++; }
  }
  // a short phrase over the music (a mission done, a promotion): straight into the music bus, so it plays even when no mood does
  sting(name = 'win') { const ctx = this.s?.ctx; if (!ctx || !this.s.musicBus) return 0; const t0 = ctx.currentTime + 0.05, root = MOODS[this.cur]?.root ?? 62, notes = stingNotes(name, root);
    for (const n of notes) this.play(n, t0 + n.t, n.dur, this.s.musicBus); return notes.length; }
  fresh() { const ctx = this.s.ctx, old = this.g; this.g = ctx.createGain(); this.g.gain.value = 0; this.g.connect(this.s.musicBus); setTimeout(() => { try { old.disconnect(); } catch (e) { /* gone */ } }, 6000); }
  // one note. Instruments: pad (three detuned saws, the filter opens slowly), bass (saw + sub sine), pluck (triangle, the filter snaps shut), stab (detuned squares,
  // filter envelope), bell (sine + two inharmonic partials), drone (two saws a hair apart, dark), thud (falling sine), hat (filtered noise)
  play(n, t, d, out = this.g) {
    const ctx = this.s.ctx, g = ctx.createGain(); this.played++;
    const dst = g; if (n.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = n.pan; g.connect(p); p.connect(out); } else g.connect(out);
    const env = (a, r, peak = n.vol) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + Math.max(a, d - r)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + r); };
    if (n.inst === 'hat') { const b = ctx.createBufferSource(), f = ctx.createBiquadFilter(); b.buffer = this.s.noiseBuf; f.type = 'highpass'; f.frequency.value = 7000; b.connect(f); f.connect(dst); env(0.002, 0.04); b.start(t, (this.played * 0.618) % 1); b.stop(t + d + 0.1); return; }
    const hz = midiHz(n.midi), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.connect(dst); let tail = 0.4;
    const osc = (type, mul = 1, cents = 0, gain = 1) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(hz * mul, t); o.detune.value = cents; og.gain.value = gain; o.connect(og); og.connect(f); o.start(t); return o; };
    const stopAll = (os, end) => os.forEach(o => o.stop(end));
    if (n.inst === 'pad') { const os = [osc('sawtooth', 1, -9, 0.5), osc('sawtooth', 1, 9, 0.5), osc('sawtooth', 2, 3, 0.15)]; f.frequency.setValueAtTime(400, t); f.frequency.linearRampToValueAtTime(1400, t + d * 0.6); f.Q.value = 0.8; env(0.9, 1.4); tail = 1.6; stopAll(os, t + d + tail); }
    else if (n.inst === 'bass') { const os = [osc('sawtooth', 1, 0, 0.6), osc('sine', 0.5, 0, 0.7)]; f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(260, t + Math.min(d, 0.3)); env(0.006, 0.08); stopAll(os, t + d + tail); }
    else if (n.inst === 'pluck') { const os = [osc('triangle', 1, 0, 0.8), osc('sawtooth', 1, 5, 0.2)]; f.frequency.setValueAtTime(4500, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.25); env(0.004, 0.3); stopAll(os, t + d + tail); }
    else if (n.inst === 'stab') { const os = [osc('square', 1, -6, 0.5), osc('square', 1, 6, 0.5)]; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(900, t + d); f.Q.value = 2; env(0.004, 0.08); stopAll(os, t + d + tail); }
    else if (n.inst === 'bell') { const os = [osc('sine', 1, 0, 0.7), osc('sine', 2.76, 0, 0.2), osc('sine', 5.4, 0, 0.06)]; f.frequency.value = 9000; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(n.vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 1.2); tail = 1.3; stopAll(os, t + d + tail); }
    else if (n.inst === 'drone') { const os = [osc('sawtooth', 1, -4, 0.5), osc('sawtooth', 1, 4, 0.5)]; f.frequency.value = 260; f.Q.value = 1.5; env(1.5, 1.5); tail = 1.6; stopAll(os, t + d + tail); }
    else if (n.inst === 'thud') { const o = osc('sine'); o.frequency.exponentialRampToValueAtTime(hz * 0.5, t + d); f.frequency.value = 200; env(0.005, 0.08); o.stop(t + d + tail); }
    else { const o = osc('sine'); f.frequency.value = 2000; env(0.01, 0.1); o.stop(t + d + tail); }
  }
}
