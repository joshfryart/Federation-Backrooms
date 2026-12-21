// Procedural WebAudio: no asset files needed.

// Positional audio (enemies): where a sound at (x, z) sits for a listener at (lis.x, lis.z) facing lis.yaw (the player's yaw: forward is
// (-sin yaw, -cos yaw), the same convention as the caption arrows in js/main.js). Pure, node-testable.
//   d: metres; rel: bearing relative to facing (0 ahead, + left, +-PI behind); pan: -1 left .. +1 right; gain: distance falloff (1 within
//   4 m, ~0.67 at 18 m, ~0.34 at 32 m; gentle, since most enemy calls already scale their volume by distance), x0.55 when occluded (no line of sight); cutoff: lowpass Hz (air absorption with distance, darker
//   from behind, muffled through walls); heard: inside the caption range (26 m in the open, 16 m through walls).
export const HEAR_R = 26, HEAR_R_OCC = 16;
export function spatial(lis, x, z, occluded = false) {
  const dx = x - lis.x, dz = z - lis.z, d = Math.hypot(dx, dz);
  const a = Math.atan2(-dx, -dz) - (lis.yaw || 0), rel = Math.atan2(Math.sin(a), Math.cos(a));
  const pan = d < 0.3 ? 0 : -Math.sin(rel) * 0.85 * Math.min(1, d / 1.5);   // right on top of you: centred
  let gain = d <= 4 ? 1 : 1 / (1 + ((d - 4) / 20) ** 2), cutoff = Math.max(600, 16000 / (1 + d / 8));
  if (Math.abs(rel) > Math.PI / 2) cutoff *= 0.65;   // head shadow: a little duller from behind
  if (occluded) { gain *= 0.55; cutoff = Math.min(cutoff, 900); }
  return { d, rel, pan, gain, cutoff, heard: d <= (occluded ? HEAR_R_OCC : HEAR_R) };
}
// sound-caption text per Sound method when it comes from an enemy emitter (js/main.js shows it with a direction arrow if captions are on)
export const EMIT_CAPS = { growl: 'growl', mutter: 'muttering', whir: 'whirring', giggle: 'giggling', skitter: 'skittering', tell: 'wet tick', shriek: 'shriek', roar: 'roar', squelch: 'squelch', zap: 'crackle', step: 'scuff' };

export class Sound {
  constructor() { this.ctx = null; this.muted = false; }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this._bus(ctx);

    // ship hum
    this.hum = ctx.createGain(); this.hum.gain.value = 0.035; this.hum.connect(this.ambBus);
    for (const f of [48, 72.3, 96.5]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
      const g = ctx.createGain(); g.gain.value = f < 60 ? 0.5 : 0.2;
      o.connect(lp); lp.connect(g); g.connect(this.hum); o.start();
    }
    const nz = ctx.createBufferSource(); nz.buffer = this.noiseBuf; nz.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6;
    this.nzGain = ctx.createGain(); this.nzGain.gain.value = 0.008;
    nz.connect(bp); bp.connect(this.nzGain); this.nzGain.connect(this.ambBus); nz.start();

    // fluorescent buzz (louder under lit panels)
    this.buzz = ctx.createGain(); this.buzz.gain.value = 0; this.buzz.connect(this.ambBus);
    for (const f of [120, 240.7, 360.4]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 1.5; bp.Q.value = 4;
      const g = ctx.createGain(); g.gain.value = f === 120 ? 0.6 : 0.25; o.connect(bp); bp.connect(g); g.connect(this.buzz); o.start();
    }
    // tension drone (gain driven by gorn proximity)
    this.tension = ctx.createGain(); this.tension.gain.value = 0; this.tension.connect(this.ambBus);
    for (const f of [55, 58.3, 110.7]) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
      o.connect(lp); lp.connect(this.tension); o.start();
    }
    // room bed: one filtered-noise layer + one tone, re-tuned per room type (setRoom); events from roomTick
    const rn = ctx.createBufferSource(); rn.buffer = this.noiseBuf; rn.loop = true;
    this.roomBP = ctx.createBiquadFilter(); this.roomBP.type = 'bandpass'; this.roomBP.frequency.value = 400; this.roomBP.Q.value = 0.7;
    this.roomG = ctx.createGain(); this.roomG.gain.value = 0; rn.connect(this.roomBP); this.roomBP.connect(this.roomG); this.roomG.connect(this.ambBus); rn.start();
    this.roomOsc = ctx.createOscillator(); this.roomOsc.type = 'sine'; this.roomOsc.frequency.value = 100; this.roomTG = ctx.createGain(); this.roomTG.gain.value = 0; this.roomOsc.connect(this.roomTG); this.roomTG.connect(this.ambBus); this.roomOsc.start();
    this.roomT = 0;
  }

  // ambience per room type: noise band (Hz, Q, gain), a tone (Hz, gain, waveform) and sporadic events
  static ROOM_AMB = {
    engineering: { f: 140, q: 0.5, g: 0.03, t: [55, 0.03, 'sawtooth'], ev: ['clang', 9] },
    bridge: { f: 2200, q: 1.5, g: 0.004, t: [1320, 0.0015, 'sine'], ev: ['chirp', 4] },
    readyroom: { f: 900, q: 0.8, g: 0.004, ev: ['chirp', 14] },
    sickbay: { f: 3000, q: 3, g: 0.003, t: [880, 0.002, 'sine'], ev: ['blip', 2.2] },
    morgue: { f: 200, q: 0.6, g: 0.014, t: [60, 0.01, 'sine'] },
    shuttlebay: { f: 220, q: 0.4, g: 0.02, ev: ['clang', 16] },
    cargo: { f: 260, q: 0.5, g: 0.014, ev: ['clang', 20] },
    stores: { f: 300, q: 0.6, g: 0.008 },
    arboretum: { f: 1800, q: 0.7, g: 0.016, ev: ['drip', 4] },
    plant: { f: 1600, q: 0.7, g: 0.016, ev: ['drip', 4] },
    washroom: { f: 1400, q: 0.6, g: 0.014, ev: ['drip', 2.5] },
    laundry: { f: 180, q: 0.6, g: 0.02, t: [30, 0.02, 'triangle'] },
    gym: { f: 320, q: 0.5, g: 0.008, ev: ['thud', 5] },
    lab: { f: 2600, q: 2.5, g: 0.004, t: [740, 0.0015, 'sine'], ev: ['blip', 3] },
    datacore: { f: 1100, q: 0.9, g: 0.016, t: [120, 0.01, 'sawtooth'], ev: ['blip', 1.4] },
    holodeck: { f: 600, q: 0.5, g: 0.002, t: [440, 0.001, 'sine'] },
    brig: { f: 400, q: 0.8, g: 0.006, t: [60, 0.012, 'square'], ev: ['clang', 18] },
    armory: { f: 500, q: 0.8, g: 0.004 },
    mess: { f: 700, q: 0.6, g: 0.012, ev: ['clang', 12] },
    lounge: { f: 500, q: 0.5, g: 0.008 },
    atrium: { f: 380, q: 0.4, g: 0.01, ev: ['drip', 3.5] },
    quarters: { f: 350, q: 0.6, g: 0.004 },
    workshop: { f: 900, q: 0.7, g: 0.008, ev: ['zap', 12] },
    transporter: { f: 1000, q: 1.2, g: 0.006, t: [220, 0.008, 'sine'] },
    airlock: { f: 250, q: 0.5, g: 0.012 },
    jefferies: { f: 180, q: 0.5, g: 0.02, t: [48, 0.015, 'sawtooth'], ev: ['clang', 11] },
  };
  // master -> dry + cavernous reverb -> muffle -> destination, and the shared noise buffer (init, and offline renders)
  _bus(ctx, wetGain = 0.34, irSecs = 2.6) {
    this.master = ctx.createGain(); this.master.gain.value = this.vol ?? 0.8;
    // mixer: four buses into the master (setMix). Effects (tone / noise / at), ambience (hum, buzz, room beds), music (js/music.js), voices (js/speech.js: sound.vbus)
    const mx = this.mix || {}; for (const [k, d] of [['sfx', 1], ['amb', 1], ['music', 0.6], ['voice', 1]]) { const g = this[k + 'Bus'] = ctx.createGain(); g.gain.value = mx[k] ?? d; g.connect(this.master); }
    // cavernous reverb: everything sounds like an empty hallway
    const irLen = Math.floor(ctx.sampleRate * irSecs), ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 2.6); }
    const conv = ctx.createConvolver(); conv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = wetGain;
    const dry = ctx.createGain(); dry.gain.value = 0.9;
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.muffle.connect(ctx.destination);   // inside a Jiffy tube everything outside is muffled (setMuffle)
    this.master.connect(dry); dry.connect(this.muffle); this.master.connect(conv); conv.connect(wet); wet.connect(this.muffle);

    // noise buffer
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  // the same engine on an OfflineAudioContext (tools/video renders the shanty with it): bus + noise, no ambience. tone() / noise() /
  // thud() then schedule at their `delay` in seconds from the start of the render.
  static offline(ctx, { wet = 0.34, ir = 2.6 } = {}) { const s = new Sound(); s.ctx = ctx; s._bus(ctx, wet, ir); return s; }

  // ---- positional audio ----
  // the listener (the player): set once a frame from js/main.js step()
  setListener(x, z, yaw) { this.lis = { x, z, yaw }; }
  // play fn()'s tone() / noise() calls from (x, z): panned, distance-attenuated and lowpassed through one chain into the master bus.
  // Returns the spatial() result (null with no listener). Captions do not need a context, so this also works muted / headless.
  at(x, z, fn, occluded = false) {
    const sp = this.lis ? spatial(this.lis, x, z, occluded) : null;
    if (!this.ctx) return sp; if (!sp) { fn(); return sp; }
    const ctx = this.ctx, pan = ctx.createStereoPanner(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    pan.pan.value = sp.pan; lp.type = 'lowpass'; lp.frequency.value = sp.cutoff; lp.Q.value = 0.5; g.gain.value = sp.gain;
    pan.connect(lp); lp.connect(g); g.connect(this.sfxBus || this.master);
    const prev = this._dest; this._dest = pan; try { fn(); } finally { this._dest = prev; }
    setTimeout(() => { try { pan.disconnect(); } catch (e) { /* gone */ } }, 4000);   // longest enemy sound is ~1.2 s; free the chain after
    return sp;
  }
  // a stand-in for `sound` an enemy holds (js/enemies.js): every Sound method called through it plays from the source's current (x, z),
  // occluded when src.w.los says there is no line of sight to the listener, and raises its EMIT_CAPS caption via onCaption(text, x, z)
  // when it is in hearing range (main.js routes that to the Sound captions setting). Non-function properties read through.
  emitter(src) {
    const self = this;
    return new Proxy(this, { get(t, k) {
      const v = t[k]; if (typeof v !== 'function' || k === 'at' || k === 'emitter' || k === 'setListener') return v;
      return (...a) => {
        const L = self.lis, occ = !!(L && src.w?.los && !src.w.los(src.x, src.z, L.x, L.z));
        const sp = self.at(src.x, src.z, () => v.apply(self, a), occ);
        const cap = EMIT_CAPS[k]; if (cap && sp?.heard) self.onCaption?.(cap, src.x, src.z);
        return sp;
      };
    } });
  }

  setRoom(key) {
    if (!this.ctx || this.roomKey === key) return; this.roomKey = key; const a = Sound.ROOM_AMB[key], t = this.ctx.currentTime;
    this.roomAmb = a || null; this.roomT = 2 + Math.random() * 3;
    this.roomG.gain.setTargetAtTime(a ? a.g : 0.003, t, 0.6); if (a) { this.roomBP.frequency.setTargetAtTime(a.f, t, 0.5); this.roomBP.Q.value = a.q; }
    const tn = a?.t; this.roomTG.gain.setTargetAtTime(tn ? tn[1] : 0, t, 0.6); if (tn) { this.roomOsc.type = tn[2]; this.roomOsc.frequency.setTargetAtTime(tn[0], t, 0.3); }
  }
  roomTick(dt) {
    const a = this.roomAmb; if (!this.ctx || !a?.ev || this.muted) return; this.roomT -= dt; if (this.roomT > 0) return;
    this.roomT = a.ev[1] * (0.6 + Math.random() * 0.9); const k = a.ev[0], prev = this._dest; this._dest = this.ambBus; try {
    if (k === 'blip') { this.tone(1900, 0.05, 'sine', 0.012); this.tone(1900, 0.05, 'sine', 0.012, 0, 0.55); } else if (k === 'chirp') this.tone(1760, 0.07, 'sine', 0.025); else if (k === 'drip') this.tone(1400 + Math.random() * 600, 0.08, 'sine', 0.03, -500);
    else if (k === 'clang') this.clang(0.04); else if (k === 'thud') this.thud(0.08); else if (k === 'zap') this.noise(0.12, 0.05, 2500, 1.5, 'bandpass');
    } finally { this._dest = prev; }
  }

  setBuzz(v) { if (this.ctx) this.buzz.gain.setTargetAtTime(v * 0.012, this.ctx.currentTime, 0.15); }
  setPower(on) { if (!this.ctx) return; const t = this.ctx.currentTime; this.hum.gain.setTargetAtTime(on ? 0.035 : 0.0, t, on ? 0.05 : 0.4); this.nzGain.gain.setTargetAtTime(on ? 0.008 : 0.002, t, 0.3); if (!on) this.buzz.gain.setTargetAtTime(0, t, 0.1); }
  powerDown() { this.tone(90, 1.4, 'sawtooth', 0.2, -70); this.noise(0.6, 0.2, 200, 0.5, 'lowpass'); }
  powerUp() { this.thud(0.5); this.tone(60, 0.8, 'square', 0.1, 180); this.noise(0.4, 0.2, 2500, 2, 'highpass', 0.1); this.flick(); }
  splash(vol = 0.12) { this.noise(0.18, vol, 1800, 1.2, 'bandpass'); this.noise(0.3, vol * 0.7, 500, 0.8, 'lowpass', 0.03); }
  drip() { this.tone(1400 + Math.random() * 600, 0.08, 'sine', 0.05, -500); }
  // faraway wrongness: footsteps, scraping, a whisper that isn't there
  distant(kind) {
    if (!this.ctx) return; const ctx = this.ctx, t0 = ctx.currentTime;
    const pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 2 - 1;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const out = ctx.createGain(); out.gain.value = 0.5; pan.connect(lp); lp.connect(out); out.connect(this.master);
    const burst = (dt, dur, vol, f) => { const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.8;
      const g = ctx.createGain(); this._env(g, t0 + dt, 0.01, dur, vol); s.connect(bp); bp.connect(g); g.connect(pan); s.start(t0 + dt, Math.random()); s.stop(t0 + dt + dur + 0.1); };
    if (kind === 'steps') { const n = 4 + Math.floor(Math.random() * 6), gap = 0.55 + Math.random() * 0.2; for (let i = 0; i < n; i++) burst(i * gap, 0.12, 0.35 * (1 - i / (n + 2)), 200); }
    else if (kind === 'scrape') { burst(0, 1.8, 0.18, 700); burst(0.2, 1.4, 0.12, 1200); }
    else if (kind === 'door') { burst(0, 0.7, 0.25, 900); burst(0.75, 0.15, 0.3, 160); }
    else { for (let i = 0; i < 9; i++) burst(i * 0.18, 0.2, 0.1 + Math.random() * 0.08, 1800 + Math.random() * 1800); lp.frequency.value = 3200; } // whisper
  }
  setTension(t) { // 0..1
    if (!this.ctx) return;
    this.tension.gain.setTargetAtTime(t * 0.12, this.ctx.currentTime, 0.2);
  }

  _env(node, t0, a, d, peak) {
    node.gain.cancelScheduledValues(t0);
    node.gain.setValueAtTime(0.0001, t0);
    node.gain.exponentialRampToValueAtTime(peak, t0 + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slide = 0, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = this.ctx.createGain(); this._env(g, t, 0.01, dur, vol);
    o.connect(g); g.connect(this._dest || this.sfxBus || this.master); o.start(t); o.stop(t + dur + 0.05);
  }

  noise(dur, vol = 0.2, freq = 800, q = 1, type = 'bandpass', delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); this._env(g, t, 0.005, dur, vol);
    s.connect(f); f.connect(g); g.connect(this._dest || this.sfxBus || this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  setMuffle(on) { if (!this.muffle || this.muffleOn === !!on) return; this.muffleOn = !!on; this.muffle.frequency.setTargetAtTime(on ? 700 : 20000, this.ctx.currentTime, 0.12); }
  crawl(vol = 0.1) { this.noise(0.07, vol, 180 + Math.random() * 60, 1.2, 'lowpass'); this.noise(0.05, vol * 0.5, 2200 + Math.random() * 400, 4, 'bandpass', 0.03); }   // knees and palms on a grated duct floor
  step(vol = 0.15) { this.noise(0.09, vol, 300 + Math.random() * 120, 0.8, 'lowpass'); }
  phaser() { this.tone(1800, 0.35, 'sawtooth', 0.15, -1500); this.tone(900, 0.4, 'square', 0.06, -700); }
  empty() { this.tone(180, 0.12, 'square', 0.1); }
  pickup() { this.tone(880, 0.1, 'sine', 0.18); this.tone(1320, 0.18, 'sine', 0.18, 0, 0.09); }
  chip() { this.tone(660, 0.08, 'triangle', 0.2); this.tone(990, 0.08, 'triangle', 0.2, 0, 0.08); this.tone(1480, 0.2, 'triangle', 0.2, 0, 0.16); }
  heal() { this.tone(520, 0.3, 'sine', 0.15, 300); }
  ding() { this.tone(1046, 0.8, 'sine', 0.2); this.tone(784, 1.0, 'sine', 0.15, 0, 0.25); }
  denied() { this.tone(200, 0.25, 'sawtooth', 0.12); this.tone(160, 0.3, 'sawtooth', 0.12, 0, 0.2); }
  purr() { this.tone(70, 0.5, 'sawtooth', 0.05); this.noise(0.5, 0.04, 200, 1, 'lowpass'); }
  hit() { this.noise(0.4, 0.5, 200, 0.5, 'lowpass'); this.tone(90, 0.5, 'sawtooth', 0.3, -50); }
  stunned() { this.tone(400, 0.5, 'sawtooth', 0.1, -300); }
  roar(vol = 0.25) {
    this.tone(120, 1.1, 'sawtooth', vol, -70);
    this.tone(180, 0.9, 'square', vol * 0.5, -100);
    this.noise(1.0, vol * 0.8, 500, 0.7, 'bandpass');
  }
  growl(vol = 0.1) { this.tone(70 + Math.random() * 20, 0.6, 'sawtooth', vol, -20); this.noise(0.5, vol * 0.5, 300, 1, 'lowpass'); }
  heartbeat(vol = 0.3) { this.tone(60, 0.12, 'sine', vol, -20); this.tone(52, 0.14, 'sine', vol * 0.8, -15, 0.16); }
  lift() { this.tone(110, 1.6, 'sawtooth', 0.12, 50); this.noise(1.6, 0.1, 150, 0.6, 'lowpass'); }
  death() { this.noise(1.6, 0.5, 120, 0.5, 'lowpass'); this.tone(300, 1.6, 'sawtooth', 0.3, -270); }
  shriek(vol = 0.25) { this.tone(900, 0.7, 'sawtooth', vol, 700); this.tone(1300, 0.6, 'square', vol * 0.5, -500, 0.05); this.noise(0.6, vol * 0.5, 2200, 1, 'bandpass'); }
  mutter(vol = 0.1) { for (let i = 0; i < 4; i++) this.tone(110 + Math.random() * 90, 0.15, 'sawtooth', vol, 40, i * 0.17); this.noise(0.7, vol * 0.4, 700, 1.5, 'bandpass'); }
  whir(vol = 0.12) { this.tone(240, 0.8, 'sawtooth', vol, 160); this.tone(120, 0.9, 'square', vol * 0.5, 80); }
  giggle(vol = 0.15) { for (let i = 0; i < 5; i++) this.tone(900 + (i % 2) * 220, 0.08, 'sine', vol, 150, i * 0.1); this.tone(1800, 0.5, 'triangle', vol * 0.3, -600, 0.1); }
  skitter(vol = 0.15) { for (let i = 0; i < 8; i++) this.noise(0.03, vol, 3500 + Math.random() * 1500, 4, 'highpass', i * 0.04); }
  thud(vol = 0.3, delay = 0) { this.tone(55, 0.25, 'sine', vol, -20, delay); this.noise(0.12, vol * 0.5, 150, 0.7, 'lowpass', delay); }
  klaxon() { for (let i = 0; i < 3; i++) { this.tone(520, 0.35, 'sawtooth', 0.08, 120, i * 0.5); this.tone(380, 0.35, 'square', 0.04, 80, i * 0.5); } }
  // per-alert klaxon / chime patterns (js/alerts.js ALERTS[id].klaxon)
  alertTone(id) {
    const T = (f, d, ty, v, sl, dl) => this.tone(f, d, ty, v, sl, dl);
    if (id === 'chime') { T(880, 0.4, 'sine', 0.16); T(1175, 0.6, 'sine', 0.16, 0, 0.35); }
    else if (id === 'red') this.klaxon();
    else if (id === 'fire') for (let i = 0; i < 8; i++) T(1000, 0.1, 'square', 0.06, 0, i * 0.16);
    else if (id === 'breach') { for (let i = 0; i < 5; i++) T(300, 0.14, 'sawtooth', 0.09, -80, i * 0.2); this.noise(0.9, 0.12, 1800, 1, 'highpass'); }
    else if (id === 'contam') for (let i = 0; i < 2; i++) T(400, 0.9, 'sawtooth', 0.07, 300, i * 1.0);
    else if (id === 'power') { T(600, 0.3, 'square', 0.08, -100); T(450, 0.3, 'square', 0.08, -100, 0.35); T(300, 0.7, 'square', 0.08, -150, 0.7); }
    else if (id === 'gravity') for (let i = 0; i < 6; i++) T(i % 2 ? 560 : 500, 0.12, 'triangle', 0.1, 0, i * 0.14);
    else if (id === 'intruder') for (let i = 0; i < 4; i++) T(i % 2 ? 500 : 700, 0.22, 'sawtooth', 0.07, 0, i * 0.26);
    else if (id === 'medical') for (let i = 0; i < 3; i++) T(1046, 0.25, 'sine', 0.13, 0, i * 0.3);
    else if (id === 'abandon') for (let i = 0; i < 3; i++) { T(300, 1.0, 'sawtooth', 0.08, 600, i * 1.1); T(450, 1.0, 'square', 0.04, 450, i * 1.1); }
    else if (id === 'clear') { T(784, 0.25, 'sine', 0.13); T(1046, 0.5, 'sine', 0.13, 0, 0.22); }
  }
  clang(vol = 0.25) { this.tone(160 + Math.random() * 80, 0.9, 'triangle', vol, -60); this.noise(0.3, vol * 0.6, 900, 4, 'bandpass'); }
  zap() { this.noise(0.25, 0.22, 2500, 1.5, 'bandpass'); this.tone(1200, 0.12, 'sawtooth', 0.06, -900); }
  chirp() { this.tone(1760, 0.07, 'sine', 0.1); this.tone(2349, 0.09, 'sine', 0.1, 0, 0.08); }
  tell() { this.noise(0.12, 0.05, 700, 6, 'bandpass', 0.02); }   // Slimeling impostor tell: quiet wet tick
  squelch() { this.noise(0.35, 0.4, 400, 2, 'lowpass'); this.noise(0.2, 0.25, 1500, 3, 'bandpass', 0.05); }
  breath(vol = 0.12) { this.noise(0.45, vol, 900, 0.5, 'bandpass'); }
  setVolume(v) { if (this.master) this.master.gain.value = v; this.vol = v; }
  // the mixer: { sfx, amb, music, voice } each 0..1 (settings sliders, CFG.mix*)
  setMix(m = {}) { this.mix = { ...(this.mix || {}), ...m }; if (!this.ctx) return; for (const k of ['sfx', 'amb', 'music', 'voice']) if (this[k + 'Bus'] && Number.isFinite(+this.mix[k])) this[k + 'Bus'].gain.setTargetAtTime(Math.max(0, Math.min(1, +this.mix[k])), this.ctx.currentTime, 0.05); }
  get vbus() { return this.voiceBus || this.master; }   // where crew voices go (js/speech.js)
  // consoles (station panels): a soft two-note acknowledge, a lower buzz when the control refuses; panel open / close
  console(ok = true) { if (ok) { this.tone(1568, 0.05, 'sine', 0.07); this.tone(2093, 0.07, 'sine', 0.06, 0, 0.055); } else { this.tone(311, 0.12, 'square', 0.06); this.tone(233, 0.16, 'square', 0.05, 0, 0.11); } }
  panel(open = true) { const a = open ? [1175, 1568, 2349] : [2349, 1568]; a.forEach((f, i) => this.tone(f, 0.06, 'sine', 0.05, 0, i * 0.05)); }
  flick() { this.noise(0.05, 0.1, 3000, 2, 'highpass'); }
  // sliding doors by material (js/world.js doorMaterial): 'std' pneumatic hiss, 'heavy' low rumbling blast door, 'light' quick high swish.
  // kind: 'open' / 'close' (leaves move), 'seal' (a lock slams an open door shut and latches), 'key' (crew code chirp at a lockdown door),
  // 'force' (crew wrench a dead door open). `dist` in metres fades it out by ~14 m
  door(kind, mat = 'std', dist = 0) {
    if (!this.ctx) return; const v = Math.max(0.015, 1 - dist / 14), N = (d, g, f, q, t, dl) => this.noise(d, g * v, f, q, t, dl), T = (f, d, ty, g, sl, dl) => this.tone(f, d, ty, g * v, sl, dl);
    const heavy = mat === 'heavy', light = mat === 'light';
    if (kind === 'open' || kind === 'close') {
      const sh = kind === 'close';
      if (heavy) { N(0.55, 0.11, sh ? 380 : 520, 0.7, 'lowpass'); T(62, 0.5, 'sawtooth', 0.05, sh ? -12 : 14); if (sh) this.thud(0.16 * v, 0.42); else N(0.08, 0.05, 1200, 2, 'bandpass'); }
      else if (light) { N(0.1, 0.07, sh ? 2200 : 2700, 1.6, 'bandpass'); if (sh) N(0.03, 0.04, 3200, 3, 'bandpass', 0.09); }
      else { N(0.16, 0.1, sh ? 1500 : 1800, 1, 'bandpass'); if (sh) this.thud(0.07 * v, 0.14); }
    } else if (kind === 'seal') {   // fast close, hard stop, the lock bolts going home
      N(0.12, heavy ? 0.14 : 0.1, heavy ? 600 : 1500, 1, 'bandpass'); this.thud((heavy ? 0.4 : light ? 0.16 : 0.26) * v, 0.1);
      for (let i = 0; i < (heavy ? 3 : 2); i++) N(0.04, 0.07, 3000, 3, 'bandpass', 0.22 + i * 0.09); T(heavy ? 110 : 180, 0.12, 'square', 0.03, 0, 0.2);
    } else if (kind === 'key') { T(1320, 0.06, 'square', 0.03); T(1760, 0.08, 'square', 0.03, 0, 0.08); N(0.05, 0.05, 2600, 3, 'bandpass', 0.2); }   // code accepted, bolts drawn
    else if (kind === 'force') { N(0.5, 0.12, heavy ? 300 : light ? 900 : 550, 1.2, 'bandpass'); T(heavy ? 140 : 260, 0.45, 'sawtooth', 0.04, -60); }
  }
  // one grind of a door being pried by hand (repeated while E is held); bigger, lower and slower for heavy doors
  pry(mat = 'std') { const heavy = mat === 'heavy', light = mat === 'light'; this.noise(0.2, 0.08, heavy ? 260 : light ? 700 : 400, 1, 'bandpass'); if (Math.random() < (heavy ? 0.5 : 0.3)) this.tone(heavy ? 90 : light ? 300 : 180, 0.18, 'triangle', 0.035, -30); }
}
