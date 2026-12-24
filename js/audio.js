// Procedural WebAudio: no asset files needed.

// Positional audio (enemies): where a sound at (x, z) sits for a listener at (lis.x, lis.z) facing lis.yaw (the player's yaw: forward is
// (-sin yaw, -cos yaw), the same convention as the caption arrows in js/main.js). Pure, node-testable.
//   d: metres; rel: bearing relative to facing (0 ahead, + left, +-PI behind); pan: -1 left .. +1 right; gain: distance falloff (1 within
//   4 m, ~0.67 at 18 m, ~0.34 at 32 m; gentle, since most enemy calls already scale their volume by distance), x0.55 when occluded (no line of sight); cutoff: lowpass Hz (air absorption with distance, darker
//   from behind, muffled through walls); heard: inside the caption range (26 m in the open, 16 m through walls).
// sound variety (pitch jitter, where a noise loop starts, when an ambient event comes) draws from its own stream, never Math.random:
// the game's seeded random (tools/test.mjs --seed, the crowd sim) must not shift when a sound plays or an effect is remade
let rs = 0x2545f491; const rnd = () => ((rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0) / 4294967296);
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
// Room reverb (setRoom): a reverb impulse made in code. Pure and seeded, so node can test it. secs is the tail length;
// opts: pre (s, pre-delay), damp (0..1, how fast the highs die: hard metal 0.2, soft rooms 0.7), er (early reflections, count), seed.
// Returns two Float32Arrays (left, right), decorrelated so the tail is wide. Peak normalised to 1.
export function makeIR(rate, secs, { pre = 0.008, damp = 0.4, er = 6, seed = 1 } = {}) {
  const n = Math.max(16, Math.floor(rate * secs)), p0 = Math.floor(rate * pre), out = [];
  for (let c = 0; c < 2; c++) {
    let a = (seed * 9301 + 49297 + c * 7919) % 233280; const rnd = () => (a = (a * 9301 + 49297) % 233280) / 233280 * 2 - 1;
    const d = new Float32Array(n); let lp = 0;
    for (let i = p0; i < n; i++) {   // tail: noise, exponential decay (-60 dB at the end), a one-pole lowpass that closes over time
      const u = (i - p0) / (n - p0), k = Math.min(0.97, 0.05 + damp * 0.9 * u);
      lp += (rnd() - lp) * (1 - k); d[i] = lp * Math.pow(10, -3 * u) * (1 + k);
    }
    for (let j = 0; j < er; j++) { const t = p0 + Math.floor(rate * (0.004 + 0.011 * j + Math.abs(rnd()) * 0.006)); if (t < n) d[t] += (j % 2 ? -1 : 1) * 0.7 * Math.pow(0.78, j); }   // early reflections off the near walls
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i])); if (pk > 0) for (let i = 0; i < n; i++) d[i] /= pk;
    out.push(d);
  }
  return out;
}
// reverb kinds: [secs, wet, damp, pre]. Room types (js/gen.js) map onto them in ROOM_VERB; corridors (no room) use 'corridor'
export const VERBS = {
  closet: [0.35, 0.10, 0.65, 0.002], quarters: [0.5, 0.12, 0.7, 0.004], room: [0.8, 0.16, 0.55, 0.006], lab: [0.9, 0.17, 0.35, 0.006],
  corridor: [1.3, 0.22, 0.3, 0.012], tube: [0.6, 0.26, 0.15, 0.002], hall: [2.2, 0.28, 0.35, 0.02], bay: [3.2, 0.32, 0.25, 0.03],
};
// One room kind's impulse, kept once made: the long ones (a cargo bay, a hall) take 5 to 30 ms, which was a long frame on first walking in.
const IRS = new Map();
function irOf(rate, kind, lite) {
  const k = `${rate}|${kind}|${!!lite}`; let ir = IRS.get(k); if (ir) return ir; const [secs, , damp, pre] = VERBS[kind];
  ir = makeIR(rate, lite ? Math.min(secs, 1.1) : secs, { damp, pre, seed: secs * 100 | 0 }); IRS.set(k, ir); return ir;
}
/** make every room's impulse now (js/main.js startRun, on the loading screen). A throwaway context tells the sample rate the game's own will have. */
export function primeVerbs(lite = false) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return; const c = new AC(), rate = c.sampleRate; c.close?.()?.catch?.(() => { });
  for (const kind of Object.keys(VERBS)) irOf(rate, kind, lite);
}
export const ROOM_VERB = {
  bridge: 'lab', readyroom: 'quarters', sickbay: 'lab', morgue: 'room', shuttlebay: 'bay', cargo: 'hall', stores: 'room', arboretum: 'hall', plant: 'room',
  washroom: 'closet', laundry: 'room', gym: 'hall', lab: 'lab', datacore: 'lab', holodeck: 'hall', brig: 'room', armory: 'room', mess: 'hall', lounge: 'quarters',
  atrium: 'hall', quarters: 'quarters', workshop: 'room', transporter: 'lab', airlock: 'closet', jefferies: 'tube', engineering: 'hall',
};
export const verbFor = (key) => VERBS[key == null ? 'corridor' : (ROOM_VERB[key] || 'room')];
// sound-caption text per Sound method when it comes from an enemy emitter (js/main.js shows it with a direction arrow if captions are on)
export const EMIT_CAPS = { growl: 'growl', mutter: 'muttering', whir: 'whirring', giggle: 'giggling', skitter: 'skittering', tell: 'wet tick', shriek: 'shriek', roar: 'roar', squelch: 'squelch', zap: 'crackle', step: 'scuff' };

export class Sound {
  constructor() { this.ctx = null; this.muted = false; }

  init() {
    if (this.ctx) { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume()?.catch?.(() => {}); return; }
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
    // a slow pulse on the room tone (the warp core throb in engineering, a monitor's breath in sickbay): ROOM_AMB p: [rate Hz, depth 0..1]
    this.roomLfo = ctx.createOscillator(); this.roomLfo.frequency.value = 1; this.roomLfoG = ctx.createGain(); this.roomLfoG.gain.value = 0; this.roomLfo.connect(this.roomLfoG); this.roomLfoG.connect(this.roomTG.gain); this.roomLfo.start();
    // second bed layer: pink noise, its own band (ROOM_AMB b: [Hz, Q, gain])
    const rn2 = ctx.createBufferSource(); rn2.buffer = this.pinkBuf; rn2.loop = true; this.roomBP2 = ctx.createBiquadFilter(); this.roomBP2.type = 'bandpass'; this.roomBP2.frequency.value = 800;
    this.roomG2 = ctx.createGain(); this.roomG2.gain.value = 0; rn2.connect(this.roomBP2); this.roomBP2.connect(this.roomG2); this.roomG2.connect(this.ambBus); rn2.start();
    // the drive: engines under the deck that rise with impulse, a bright shimmer and a slow pulse at warp (setDrive)
    this.drive = ctx.createGain(); this.drive.gain.value = 0; this.driveLP = ctx.createBiquadFilter(); this.driveLP.type = 'lowpass'; this.driveLP.frequency.value = 160; this.driveLP.connect(this.drive); this.drive.connect(this.ambBus);
    this.driveOsc = [36, 54.2, 72.5].map((f, i) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = [0.5, 0.25, 0.15][i]; o.connect(g); g.connect(this.driveLP); o.start(); return o; });
    const wn = ctx.createBufferSource(); wn.buffer = this.pinkBuf; wn.loop = true; this.warpBP = ctx.createBiquadFilter(); this.warpBP.type = 'bandpass'; this.warpBP.frequency.value = 3200; this.warpBP.Q.value = 0.9;
    this.warpG = ctx.createGain(); this.warpG.gain.value = 0; wn.connect(this.warpBP); this.warpBP.connect(this.warpG); this.warpG.connect(this.ambBus); wn.start();
    const wl = ctx.createOscillator(); wl.frequency.value = 0.35; this.warpLfo = ctx.createGain(); this.warpLfo.gain.value = 0; wl.connect(this.warpLfo); this.warpLfo.connect(this.warpG.gain); wl.start();
    // wind on away sites: brown noise through a lowpass that a very slow wobble opens and closes (gusts)
    const wd = ctx.createBufferSource(); wd.buffer = this.brownBuf; wd.loop = true; this.windLP = ctx.createBiquadFilter(); this.windLP.type = 'lowpass'; this.windLP.frequency.value = 500; this.windLP.Q.value = 2;
    this.windG = ctx.createGain(); this.windG.gain.value = 0; wd.connect(this.windLP); this.windLP.connect(this.windG); this.windG.connect(this.ambBus); wd.start();
    const gl = ctx.createOscillator(); gl.frequency.value = 0.07; const gd = ctx.createGain(); gd.gain.value = 320; gl.connect(gd); gd.connect(this.windLP.frequency); gl.start();
    this.siteKey = null; this.powerOn = true;
  }

  // ambience per room type: noise band (Hz, Q, gain), a tone (Hz, gain, waveform) and sporadic events
  // ambience per room type: f/q/g noise band, t a tone [Hz, gain, waveform], p a pulse on the tone [rate Hz, depth], b a second pink band [Hz, Q, gain],
  // ev sporadic events [[kind, every s], ...] (roomTick). Corridors (no room) use CORRIDOR_AMB; away sites use SITE_AMB instead (setSite)
  static ROOM_AMB = {
    engineering: { f: 140, q: 0.5, g: 0.03, t: [55, 0.035, 'sawtooth'], p: [1.1, 0.7], b: [2600, 1.5, 0.006], ev: [['clang', 9], ['steam', 14], ['console', 6]] },
    bridge: { f: 2200, q: 1.5, g: 0.004, t: [1320, 0.0015, 'sine'], b: [400, 0.6, 0.006], ev: [['console', 2.5], ['chirp', 9], ['murmur', 18]] },
    readyroom: { f: 900, q: 0.8, g: 0.004, ev: [['chirp', 14]] },
    sickbay: { f: 3000, q: 3, g: 0.003, t: [880, 0.002, 'sine'], b: [600, 0.7, 0.003], ev: [['monitor', 1.6], ['console', 8]] },
    morgue: { f: 200, q: 0.6, g: 0.014, t: [60, 0.01, 'sine'], p: [0.2, 0.4] },
    shuttlebay: { f: 220, q: 0.4, g: 0.02, b: [1200, 0.5, 0.006], ev: [['clang', 16], ['steam', 20], ['servo', 12]] },
    cargo: { f: 260, q: 0.5, g: 0.014, ev: [['clang', 20], ['servo', 15]] },
    stores: { f: 300, q: 0.6, g: 0.008, ev: [['creak', 30]] },
    arboretum: { f: 1800, q: 0.7, g: 0.016, b: [4500, 1, 0.004], ev: [['drip', 4], ['bird', 11]] },
    plant: { f: 1600, q: 0.7, g: 0.016, ev: [['drip', 4], ['steam', 18]] },
    washroom: { f: 1400, q: 0.6, g: 0.014, ev: [['drip', 2.5]] },
    laundry: { f: 180, q: 0.6, g: 0.02, t: [30, 0.02, 'triangle'], p: [0.8, 0.5], ev: [['thud', 6]] },
    gym: { f: 320, q: 0.5, g: 0.008, ev: [['thud', 5], ['murmur', 14]] },
    lab: { f: 2600, q: 2.5, g: 0.004, t: [740, 0.0015, 'sine'], ev: [['blip', 3], ['console', 7]] },
    datacore: { f: 1100, q: 0.9, g: 0.016, t: [120, 0.01, 'sawtooth'], b: [5200, 2, 0.004], ev: [['blip', 1.4]] },
    holodeck: { f: 600, q: 0.5, g: 0.002, t: [440, 0.001, 'sine'], p: [0.15, 0.6] },
    brig: { f: 400, q: 0.8, g: 0.006, t: [60, 0.012, 'square'], ev: [['clang', 18], ['field', 9]] },
    armory: { f: 500, q: 0.8, g: 0.004, ev: [['console', 15]] },
    mess: { f: 700, q: 0.6, g: 0.012, b: [900, 0.8, 0.005], ev: [['clatter', 5], ['murmur', 4]] },
    lounge: { f: 500, q: 0.5, g: 0.008, ev: [['murmur', 6], ['clatter', 12]] },
    atrium: { f: 380, q: 0.4, g: 0.01, ev: [['drip', 3.5], ['murmur', 12]] },
    quarters: { f: 350, q: 0.6, g: 0.004, ev: [['creak', 40]] },
    workshop: { f: 900, q: 0.7, g: 0.008, ev: [['zap', 12], ['servo', 9]] },
    transporter: { f: 1000, q: 1.2, g: 0.006, t: [220, 0.008, 'sine'], p: [0.5, 0.3], ev: [['console', 10]] },
    airlock: { f: 250, q: 0.5, g: 0.012, ev: [['creak', 14], ['steam', 25]] },
    jefferies: { f: 180, q: 0.5, g: 0.02, t: [48, 0.015, 'sawtooth'], ev: [['clang', 11], ['steam', 16], ['creak', 20]] },
  };
  static CORRIDOR_AMB = { f: 320, q: 0.5, g: 0.004, ev: [['creak', 28], ['steam', 35], ['murmur', 40]] };
  // away sites (js/away.js SITES): w wind [gain, base Hz]; hum: ship-like power hum (0 = dead); every room on the site shares the bed
  static SITE_AMB = {
    caves: { f: 260, q: 0.5, g: 0.008, w: [0.09, 380], hum: 0, b: [1800, 0.9, 0.004], ev: [['drip', 1.8], ['rock', 9], ['creak', 30]] },
    derelict: { f: 140, q: 0.5, g: 0.01, w: [0.035, 900], hum: 0, t: [41, 0.012, 'sawtooth'], p: [0.12, 0.8], ev: [['creak', 6], ['groan', 13], ['clang', 17], ['drip', 7]] },
    station: { f: 500, q: 0.6, g: 0.006, hum: 0.022, b: [2400, 1.5, 0.003], ev: [['console', 5], ['servo', 11], ['pa', 28], ['steam', 19]] },
  };
  // master -> dry + cavernous reverb -> muffle -> destination, and the shared noise buffer (init, and offline renders)
  _bus(ctx, wetGain = 0.34, irSecs = 2.6, fixed = false) {
    this.master = ctx.createGain(); this.master.gain.value = this.vol ?? 0.8;
    // mixer: four buses into the master (setMix). Effects (tone / noise / at), ambience (hum, buzz, room beds), music (js/music.js), voices (js/speech.js: sound.vbus)
    const mx = this.mix || {}; for (const [k, d] of [['sfx', 1], ['amb', 1], ['music', 0.6], ['voice', 1]]) { const g = this[k + 'Bus'] = ctx.createGain(); g.gain.value = mx[k] ?? d; g.connect(this.master); }
    // output: master -> dry + room reverb (two slots that crossfade, setRoom) -> muffle -> glue compressor -> limiter -> destination.
    // The limiter keeps a red alert over music over a phaser from clipping; the glue evens loud and quiet layers.
    const dry = ctx.createGain(); dry.gain.value = 0.9;
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000;   // inside a Jiffy tube everything outside is muffled (setMuffle)
    const glue = this.glue = ctx.createDynamicsCompressor(); glue.threshold.value = -20; glue.knee.value = 12; glue.ratio.value = 2.5; glue.attack.value = 0.02; glue.release.value = 0.25;
    const lim = this.limiter = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.08;
    this.muffle.connect(glue); glue.connect(lim); lim.connect(ctx.destination);
    this.master.connect(dry); dry.connect(this.muffle);
    this.verbs = []; for (let i = 0; i < 2; i++) { const conv = ctx.createConvolver(), wet = ctx.createGain(); wet.gain.value = 0; this.master.connect(conv); conv.connect(wet); wet.connect(this.muffle); this.verbs.push({ conv, wet, kind: null }); }
    this.verbIR = {}; this.verbSlot = 0;
    if (fixed) { const [L, R] = makeIR(ctx.sampleRate, irSecs, { damp: 0.15, pre: 0.01, seed: 3 }), b = ctx.createBuffer(2, L.length, ctx.sampleRate); b.copyToChannel(L, 0); b.copyToChannel(R, 1); this.verbs[0].conv.buffer = b; this.verbs[0].wet.gain.value = wetGain; this.verbs[0].kind = 'fixed'; }
    else { this.setVerb(null, true); if (IRS.size > 1) for (const k of Object.keys(VERBS)) this._conv(k); }   // all of them as the player presses Enter (js/main.js primeVerbs made the impulses)

    // pink and brown noise for softer beds (js/audio.js ROOM_AMB, away sites); white for hiss
    { const len = ctx.sampleRate * 3, pk = this.pinkBuf = ctx.createBuffer(1, len, ctx.sampleRate), br = this.brownBuf = ctx.createBuffer(1, len, ctx.sampleRate), P = pk.getChannelData(0), B = br.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, bl = 0; for (let i = 0; i < len; i++) { const w = rnd() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; P[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; bl = (bl + 0.02 * w) / 1.02; B[i] = bl * 3.5; } }
    // noise buffer
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = rnd() * 2 - 1;
  }
  // the same engine on an OfflineAudioContext (tools/video renders the shanty with it): bus + noise, no ambience. tone() / noise() /
  // thud() then schedule at their `delay` in seconds from the start of the render.
  static offline(ctx, { wet = 0.34, ir = 2.6 } = {}) { const s = new Sound(); s.ctx = ctx; s._bus(ctx, wet, ir, true); return s; }
  // one convolver per room kind, kept: giving a convolver its impulse is the slow part (20 ms for a shuttle bay), so walking into a room only plugs one in
  _conv(kind) {
    const vk = this.lite ? kind + '~' : kind; let c = this.verbIR[vk]; if (c) return c; const ctx = this.ctx, [L, R] = irOf(ctx.sampleRate, kind, this.lite), b = ctx.createBuffer(2, L.length, ctx.sampleRate); b.copyToChannel(L, 0); b.copyToChannel(R, 1);
    c = this.verbIR[vk] = ctx.createConvolver(); c.buffer = b; return c;
  }
  // the room reverb: build (and cache) the IR for this room's kind in the idle slot, then crossfade to it
  setVerb(key, now = false) {
    const ctx = this.ctx; if (!ctx || !this.verbs) return; const kind = key == null ? 'corridor' : (ROOM_VERB[key] || 'room'), [, wet] = VERBS[kind];
    // lite (Performance quality, phones): tails capped at 1.1 s, so each convolver does under half the work in the big rooms
    const vk = this.lite ? kind + '~' : kind;
    const cur = this.verbs[this.verbSlot]; if (cur.kind === vk) return; const nx = this.verbs[1 - this.verbSlot], t = ctx.currentTime;
    if (nx.kind !== vk) { nx.conv.disconnect(); try { this.master.disconnect(nx.conv); } catch { /* not connected */ } nx.conv = this._conv(kind); this.master.connect(nx.conv); nx.conv.connect(nx.wet); nx.kind = vk; }
    const tc = now ? 0.001 : 0.35; cur.wet.gain.setTargetAtTime(0, t, tc); nx.wet.gain.setTargetAtTime(wet, t, tc); this.verbSlot = 1 - this.verbSlot; this.verbKind = kind;
  }

  // ---- positional audio ----
  // the listener (the player): set once a frame from js/main.js step()
  setListener(x, z, yaw) { this.lis = { x, z, yaw }; }
  // play fn()'s tone() / noise() calls from (x, z): panned, distance-attenuated and lowpassed through one chain into the master bus.
  // Returns the spatial() result (null with no listener). Captions do not need a context, so this also works muted / headless.
  at(x, z, fn, occluded = false) {
    const sp = this.lis ? spatial(this.lis, x, z, occluded) : null;
    if (!this.ctx) return sp; if (!sp) { fn(); return sp; }
    const ctx = this.ctx, lp = ctx.createBiquadFilter(), g = ctx.createGain(); let pan;
    if (this.hrtf && ctx.createPanner) {   // High quality: head-related panning (front / behind / sides you can hear on headphones); distance stays ours (gain, cutoff)
      pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'linear'; pan.rolloffFactor = 0; const near = sp.d < 0.3, r = 1;
      const px = near ? 0 : -Math.sin(sp.rel) * r, pz = near ? -r : -Math.cos(sp.rel) * r;
      if (pan.positionX) { pan.positionX.value = px; pan.positionY.value = 0; pan.positionZ.value = pz; } else pan.setPosition(px, 0, pz);
    } else { pan = ctx.createStereoPanner(); pan.pan.value = sp.pan; } lp.type = 'lowpass'; lp.frequency.value = sp.cutoff; lp.Q.value = 0.5; g.gain.value = sp.gain;
    pan.connect(lp); lp.connect(g); g.connect(this.sfxBus || this.master);
    const prev = this._dest; this._dest = pan; try { fn(); } finally { this._dest = prev; }
    setTimeout(() => { try { pan.disconnect(); } catch (e) { /* gone */ } }, 4000);   // longest enemy sound is ~1.2 s; free the chain after
    return sp;
  }
  // a stand-in for `sound` something in the world holds: every Sound method called through it plays from the source's current (x, z),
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
    if (!this.ctx || this.roomKey === key) return; this.roomKey = key; this.setVerb(key); const a = Sound.SITE_AMB[this.siteKey] || (key == null ? Sound.CORRIDOR_AMB : Sound.ROOM_AMB[key]), t = this.ctx.currentTime;
    this.roomAmb = a || null; this.roomT = 2 + rnd() * 3; this.roomEvT = {};
    const bb = a?.b; this.roomG2.gain.setTargetAtTime(bb ? bb[2] : 0, t, 0.6); if (bb) { this.roomBP2.frequency.setTargetAtTime(bb[0], t, 0.5); this.roomBP2.Q.value = bb[1]; }
    const pp = a?.p, tg = a?.t?.[1] || 0; this.roomLfoG.gain.setTargetAtTime(pp ? tg * pp[1] : 0, t, 0.6); if (pp) this.roomLfo.frequency.setTargetAtTime(pp[0], t, 0.3);
    this.roomG.gain.setTargetAtTime(a ? a.g : 0.003, t, 0.6); if (a) { this.roomBP.frequency.setTargetAtTime(a.f, t, 0.5); this.roomBP.Q.value = a.q; }
    const tn = a?.t; this.roomTG.gain.setTargetAtTime(tn ? tn[1] : 0, t, 0.6); if (tn) { this.roomOsc.type = tn[2]; this.roomOsc.frequency.setTargetAtTime(tn[0], t, 0.3); }
  }
  roomTick(dt) {
    const a = this.roomAmb; if (!this.ctx || !a?.ev || this.muted) return; const T = this.roomEvT || (this.roomEvT = {});
    for (const [k, every] of a.ev) { if (T[k] == null) T[k] = every * (0.3 + rnd() * 0.9); T[k] -= dt; if (T[k] > 0) continue; T[k] = every * (0.6 + rnd() * 0.9); this.ambEvent(k); }
  }
  // one ambient event into the ambience bus, panned somewhere in the room
  ambEvent(k) {
    if (!this.ctx) return; const ctx = this.ctx, pan = ctx.createStereoPanner(); pan.pan.value = rnd() * 1.6 - 0.8; pan.connect(this.ambBus); const prev = this._dest; this._dest = pan; const R = rnd;
    try {
      if (k === 'blip') { this.tone(1900, 0.05, 'sine', 0.012); this.tone(1900, 0.05, 'sine', 0.012, 0, 0.55); }
      else if (k === 'chirp') this.tone(1760, 0.07, 'sine', 0.025);
      else if (k === 'drip') { const f = 1200 + R() * 900; this.tone(f, 0.08, 'sine', 0.03, -500); this.tone(f * 1.5, 0.04, 'sine', 0.008, -300, 0.01); }
      else if (k === 'clang') this.clang(0.04); else if (k === 'thud') this.thud(0.08); else if (k === 'zap') this.noise(0.12, 0.05, 2500, 1.5, 'bandpass');
      else if (k === 'console') { const n = 1 + (R() * 3 | 0), base = [1319, 1568, 1760, 2093][R() * 4 | 0]; for (let i = 0; i < n; i++) this.tone(base * [1, 1.122, 1.335, 0.891][R() * 4 | 0], 0.05, 'sine', 0.012, 0, i * 0.08); }
      else if (k === 'monitor') { this.tone(988, 0.09, 'sine', 0.014); this.tone(1976, 0.05, 'sine', 0.003); }
      else if (k === 'murmur') { const n = 3 + (R() * 5 | 0), f0 = 400 + R() * 500; for (let i = 0; i < n; i++) this.noise(0.12 + R() * 0.15, 0.012, f0 * (0.8 + R() * 0.6), 4, 'bandpass', i * (0.12 + R() * 0.12)); }   // voices across the room, too far to make out
      else if (k === 'clatter') { const n = 2 + (R() * 3 | 0); for (let i = 0; i < n; i++) this.tone(2400 + R() * 1800, 0.06, 'triangle', 0.01, 0, i * (0.06 + R() * 0.1)); this.noise(0.05, 0.012, 3500, 3, 'bandpass'); }   // dishes and cutlery
      else if (k === 'creak') this.synth({ f: 70 + R() * 60, dur: 0.9 + R() * 0.8, type: 'sawtooth', vol: 0.014, slide: (R() - 0.5) * 50, det: [-15], lp: [400, 900], q: 6, a: 0.25 });   // the hull settling
      else if (k === 'groan') { this.synth({ f: 45 + R() * 20, dur: 2.2, type: 'sawtooth', vol: 0.02, slide: -15, det: [-20, 13], lp: [300, 150], q: 4, a: 0.6, sub: 0.5 }); this.sweep(2, 0.008, 900, 400, 3, 'bandpass', 0.2, 'brown', 0.5); }
      else if (k === 'steam') this.sweep(0.6 + R() * 0.6, 0.012, 5000, 3000, 1, 'bandpass', 0, 'white', 0.05);   // a vent letting off pressure
      else if (k === 'servo') this.synth({ f: 260 + R() * 120, dur: 0.5 + R() * 0.4, type: 'square', vol: 0.008, slide: 120, det: [7], lp: [900, 1600], a: 0.05 });
      else if (k === 'field') { this.synth({ f: 180, dur: 0.6, type: 'sawtooth', vol: 0.01, det: [-9, 9], lp: [1500, 900], a: 0.1 }); this.noise(0.2, 0.008, 3000, 2, 'bandpass'); }   // the brig's forcefield flickers
      else if (k === 'bird') { const f = 2600 + R() * 1400; for (let i = 0; i < 2 + (R() * 3 | 0); i++) this.tone(f * (1 + R() * 0.2), 0.08, 'sine', 0.01, 600, i * 0.12); }   // a little arboretum bird
      else if (k === 'rock') { this.noise(0.2, 0.03, 600, 1, 'lowpass'); for (let i = 0; i < 3 + (R() * 4 | 0); i++) this.noise(0.03, 0.02, 1500 + R() * 2000, 3, 'bandpass', 0.1 + i * (0.06 + R() * 0.09)); }   // pebbles skittering down
      else if (k === 'pa') { this.tone(784, 0.25, 'sine', 0.014); this.tone(1046, 0.4, 'sine', 0.014, 0, 0.22); }   // the station's own chime, nobody on it
    } finally { this._dest = prev; }
    setTimeout(() => { try { pan.disconnect(); } catch (e) { /* gone */ } }, 4000);
  }
  // an away site (js/away.js SITES kind) or null back aboard: its own bed, wind, and the ship hum on or off
  setSite(kind) {
    if (!this.ctx || this.siteKey === (kind || null)) return; this.siteKey = kind || null; const S = Sound.SITE_AMB[this.siteKey], t = this.ctx.currentTime;
    this.windG.gain.setTargetAtTime(S?.w ? S.w[0] : 0, t, 1.2); if (S?.w) this.windLP.frequency.setTargetAtTime(S.w[1], t, 0.5);
    this.hum.gain.setTargetAtTime(S ? S.hum : this.powerOn ? 0.035 : 0, t, 0.8); if (S) this.setDrive(0, 0);
    const k = this.roomKey; this.roomKey = Symbol('site'); this.setRoom(k);   // re-read the bed
  }
  // the ship's drive under the deck: impulse 0..1, warp factor (0 = none). Rises with speed; warp adds a shimmer that breathes
  setDrive(impulse = 0, warp = 0) {
    if (!this.ctx || this.siteKey) { impulse = 0; warp = 0; } if (!this.ctx) return;
    const q = Math.round(impulse * 20) / 20 + (warp > 0 ? 10 + Math.round(warp * 4) : 0); if (q === this.driveQ) return; this.driveQ = q; const t = this.ctx.currentTime;
    const v = warp > 0 ? 0.045 : impulse * 0.04; this.drive.gain.setTargetAtTime(this.powerOn ? v : 0, t, 0.8); this.driveLP.frequency.setTargetAtTime(warp > 0 ? 420 : 140 + impulse * 220, t, 0.8);
    this.driveOsc.forEach((o, i) => o.frequency.setTargetAtTime([36, 54.2, 72.5][i] * (1 + (warp > 0 ? 0.3 : impulse * 0.2)), t, 1.2));
    const w = warp > 0 ? Math.min(0.014, 0.004 + warp * 0.0012) : 0; this.warpG.gain.setTargetAtTime(w, t, 1); this.warpLfo.gain.setTargetAtTime(w * 0.6, t, 1); this.warpBP.frequency.setTargetAtTime(2400 + warp * 300, t, 1);
  }


  setBuzz(v) { if (this.ctx) this.buzz.gain.setTargetAtTime(v * 0.012, this.ctx.currentTime, 0.15); }
  setPower(on) { if (!this.ctx) return; this.powerOn = !!on; const t = this.ctx.currentTime; this.hum.gain.setTargetAtTime(on ? (this.siteKey ? Sound.SITE_AMB[this.siteKey]?.hum ?? 0 : 0.035) : 0.0, t, on ? 0.05 : 0.4); this.driveQ = null; this.nzGain.gain.setTargetAtTime(on ? 0.008 : 0.002, t, 0.3); if (!on) this.buzz.gain.setTargetAtTime(0, t, 0.1); }
  powerDown() { this.noise(0.08, 0.12, 900, 1, 'bandpass'); this.synth({ f: 220, dur: 1.5, type: 'sawtooth', vol: 0.12, slide: -170, det: [-8, 8], lp: [2500, 120], sub: 0.5 }); this.sweep(0.8, 0.08, 800, 90, 0.7, 'lowpass', 0.05, 'brown'); }   // breaker clack, everything spins down
  powerUp() { this.thud(0.4); this.synth({ f: 55, dur: 1.0, type: 'sawtooth', vol: 0.1, slide: 165, det: [-8, 8], lp: [150, 2200], a: 0.1, sub: 0.5 }); this.sweep(0.6, 0.06, 1500, 6000, 1.5, 'bandpass', 0.15); this.flick(); }   // clunk, spin up, lights
  splash(vol = 0.12) { this.noise(0.18, vol, 1800, 1.2, 'bandpass'); this.noise(0.3, vol * 0.7, 500, 0.8, 'lowpass', 0.03); }
  drip() { this.tone(1400 + rnd() * 600, 0.08, 'sine', 0.05, -500); }
  // faraway wrongness: footsteps, scraping, a whisper that isn't there
  distant(kind) {
    if (!this.ctx) return; const ctx = this.ctx, t0 = ctx.currentTime;
    const pan = ctx.createStereoPanner(); pan.pan.value = rnd() * 2 - 1;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
    const out = ctx.createGain(); out.gain.value = 0.5; pan.connect(lp); lp.connect(out); out.connect(this.master);
    const burst = (dt, dur, vol, f) => { const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.8;
      const g = ctx.createGain(); this._env(g, t0 + dt, 0.01, dur, vol); s.connect(bp); bp.connect(g); g.connect(pan); s.start(t0 + dt, rnd()); s.stop(t0 + dt + dur + 0.1); };
    if (kind === 'steps') { const n = 4 + Math.floor(rnd() * 6), gap = 0.55 + rnd() * 0.2; for (let i = 0; i < n; i++) burst(i * gap, 0.12, 0.35 * (1 - i / (n + 2)), 200); }
    else if (kind === 'scrape') { burst(0, 1.8, 0.18, 700); burst(0.2, 1.4, 0.12, 1200); }
    else if (kind === 'door') { burst(0, 0.7, 0.25, 900); burst(0.75, 0.15, 0.3, 160); }
    else { for (let i = 0; i < 9; i++) burst(i * 0.18, 0.2, 0.1 + rnd() * 0.08, 1800 + rnd() * 1800); lp.frequency.value = 3200; } // whisper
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
    s.connect(f); f.connect(g); g.connect(this._dest || this.sfxBus || this.master); s.start(t, rnd()); s.stop(t + dur + 0.05);
  }

  // a richer voice for the remade effects: layered detuned oscillators through a filter that moves, with attack and release.
  // o: { f, dur, type, vol, a (attack s), r (release s), slide (Hz), det (cents per extra layer, e.g. [-7, 7]), lp: [from Hz, to Hz], q, delay, sub (an octave-down sine, 0..1) }
  synth(o) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime + (o.delay || 0), dur = o.dur || 0.2, a = o.a ?? 0.005, r = o.r ?? dur * 0.6, vol = o.vol ?? 0.1;
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = o.ft || 'lowpass'; f.Q.value = o.q ?? 0.7; const lp = o.lp || [12000, 12000];
    f.frequency.setValueAtTime(lp[0], t); f.frequency.exponentialRampToValueAtTime(Math.max(40, lp[1]), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + Math.max(a, dur - r)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this._dest || this.sfxBus || this.master);
    const dets = [0, ...(o.det || [])], each = 1 / Math.sqrt(dets.length);
    const osc = (type, mul, gain, cents) => { const ob = ctx.createOscillator(), og = ctx.createGain(); ob.type = type; ob.detune.value = cents; ob.frequency.setValueAtTime(o.f * mul, t);
      if (o.slide) ob.frequency.exponentialRampToValueAtTime(Math.max(20, (o.f + o.slide) * mul), t + dur); og.gain.value = gain; ob.connect(og); og.connect(f); ob.start(t); ob.stop(t + dur + 0.05); };
    for (const c of dets) osc(o.type || 'sawtooth', 1, each, c);
    if (o.sub) osc('sine', 0.5, o.sub, 0);
  }
  // noise through a filter that sweeps from f0 to f1 (whooshes, hiss that opens or closes); buf: 'white' | 'pink' | 'brown'
  sweep(dur, vol, f0, f1, q = 1, type = 'bandpass', delay = 0, buf = 'white', a = 0.02) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime + delay, s = ctx.createBufferSource(); s.buffer = buf === 'pink' ? this.pinkBuf : buf === 'brown' ? this.brownBuf : this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = ctx.createGain(); this._env(g, t, Math.min(a, dur * 0.5), dur, vol); s.connect(f); f.connect(g); g.connect(this._dest || this.sfxBus || this.master); s.start(t, rnd()); s.stop(t + dur + 0.05);
  }
  setMuffle(on) { if (!this.muffle || this.muffleOn === !!on) return; this.muffleOn = !!on; this.muffle.frequency.setTargetAtTime(on ? 700 : 20000, this.ctx.currentTime, 0.12); this.setVerb(on ? 'jefferies' : this.roomKey ?? null); }
  crawl(vol = 0.1) { this.noise(0.07, vol, 180 + rnd() * 60, 1.2, 'lowpass'); this.noise(0.05, vol * 0.5, 2200 + rnd() * 400, 4, 'bandpass', 0.03); }   // knees and palms on a grated duct floor
  // footsteps by floor (stepFloor): deck plate (a dull knock with a faint ring), carpet (soft), grating (metal rattle), ground (away sites: grit)
  step(vol = 0.15, floor = 'plate') {
    const j = 0.85 + rnd() * 0.3, N = (d, g, f, q, t, dl) => this.noise(d, g, f * j, q, t, dl);
    if (floor === 'carpet') { N(0.07, vol * 0.7, 240, 0.7, 'lowpass'); N(0.05, vol * 0.18, 1400, 0.8, 'bandpass', 0.01); }
    else if (floor === 'grate') { N(0.06, vol * 0.8, 320, 0.8, 'lowpass'); this.tone(620 * j, 0.09, 'triangle', vol * 0.12, -80); N(0.05, vol * 0.3, 3200, 3, 'bandpass', 0.02); N(0.04, vol * 0.2, 2600, 3, 'bandpass', 0.05); }
    else if (floor === 'ground') { N(0.08, vol * 0.8, 260, 0.6, 'lowpass'); this.sweep(0.1, vol * 0.25, 2600 * j, 1500, 1.2, 'bandpass', 0.01); }
    else { N(0.08, vol, 300 + rnd() * 120, 0.8, 'lowpass'); this.tone(95 * j, 0.07, 'sine', vol * 0.35, -25); N(0.03, vol * 0.12, 2400, 2, 'bandpass', 0.005); }
  }
  phaser() {   // charge whine, then the beam: a detuned buzz with a falling sizzle and a hit of air
    this.synth({ f: 900, dur: 0.12, type: 'sine', vol: 0.05, slide: 1400, a: 0.08, r: 0.02 });
    this.synth({ f: 1500, dur: 0.45, type: 'sawtooth', vol: 0.09, slide: -900, det: [-14, 11], lp: [7000, 1800], q: 2, delay: 0.1, sub: 0.25 });
    this.sweep(0.4, 0.07, 5000, 1200, 1.5, 'bandpass', 0.1); this.noise(0.06, 0.08, 600, 0.7, 'lowpass', 0.1);
  }
  empty() { this.tone(180, 0.12, 'square', 0.1); }
  pickup() { this.noise(0.05, 0.05, 500, 0.8, 'lowpass'); this.synth({ f: 880, dur: 0.1, type: 'triangle', vol: 0.1, det: [6] }); this.synth({ f: 1320, dur: 0.2, type: 'triangle', vol: 0.1, det: [6], delay: 0.08, lp: [8000, 2500] }); }
  chip() { this.tone(660, 0.08, 'triangle', 0.2); this.tone(990, 0.08, 'triangle', 0.2, 0, 0.08); this.tone(1480, 0.2, 'triangle', 0.2, 0, 0.16); }
  heal() { this.synth({ f: 520, dur: 0.45, type: 'triangle', vol: 0.08, slide: 300, det: [-5, 5], a: 0.06 }); this.sweep(0.4, 0.03, 2000, 6000, 2, 'bandpass', 0.05); }   // hypospray hiss and a rising tone
  ding() { const bell = (f, d, v, dl) => { this.tone(f, d, 'sine', v, 0, dl); this.tone(f * 2.76, d * 0.4, 'sine', v * 0.25, 0, dl); this.tone(f * 5.4, d * 0.15, 'sine', v * 0.08, 0, dl); }; bell(1046, 0.9, 0.16, 0); bell(784, 1.1, 0.13, 0.25); }
  denied() { this.synth({ f: 200, dur: 0.22, type: 'square', vol: 0.06, det: [-12], lp: [2400, 900] }); this.synth({ f: 155, dur: 0.3, type: 'square', vol: 0.06, det: [-12], lp: [2000, 600], delay: 0.2 }); }
  purr() { this.tone(70, 0.5, 'sawtooth', 0.05); this.noise(0.5, 0.04, 200, 1, 'lowpass'); }
  hit() { this.noise(0.4, 0.5, 200, 0.5, 'lowpass'); this.tone(90, 0.5, 'sawtooth', 0.3, -50); }
  stunned() { this.tone(400, 0.5, 'sawtooth', 0.1, -300); }
  roar(vol = 0.25) {
    this.tone(120, 1.1, 'sawtooth', vol, -70);
    this.tone(180, 0.9, 'square', vol * 0.5, -100);
    this.noise(1.0, vol * 0.8, 500, 0.7, 'bandpass');
  }
  growl(vol = 0.1) { this.tone(70 + rnd() * 20, 0.6, 'sawtooth', vol, -20); this.noise(0.5, vol * 0.5, 300, 1, 'lowpass'); }
  heartbeat(vol = 0.3) { this.tone(60, 0.12, 'sine', vol, -20); this.tone(52, 0.14, 'sine', vol * 0.8, -15, 0.16); }
  lift() {   // turbolift: doors, the car hums up to speed and back down, a chime on arrival
    this.sweep(0.18, 0.06, 1800, 1200, 1, 'bandpass');
    this.synth({ f: 90, dur: 1.6, type: 'sawtooth', vol: 0.07, slide: 70, det: [-9, 9], lp: [260, 900], a: 0.35, r: 0.5, sub: 0.6, delay: 0.15 });
    this.sweep(1.5, 0.05, 300, 1400, 0.7, 'bandpass', 0.2, 'pink', 0.5);
    this.tone(1175, 0.3, 'sine', 0.05, 0, 1.65); this.tone(1568, 0.45, 'sine', 0.05, 0, 1.78);
  }
  death() { this.noise(1.6, 0.5, 120, 0.5, 'lowpass'); this.tone(300, 1.6, 'sawtooth', 0.3, -270); }
  shriek(vol = 0.25) { this.tone(900, 0.7, 'sawtooth', vol, 700); this.tone(1300, 0.6, 'square', vol * 0.5, -500, 0.05); this.noise(0.6, vol * 0.5, 2200, 1, 'bandpass'); }
  mutter(vol = 0.1) { for (let i = 0; i < 4; i++) this.tone(110 + rnd() * 90, 0.15, 'sawtooth', vol, 40, i * 0.17); this.noise(0.7, vol * 0.4, 700, 1.5, 'bandpass'); }
  whir(vol = 0.12) { this.tone(240, 0.8, 'sawtooth', vol, 160); this.tone(120, 0.9, 'square', vol * 0.5, 80); }
  giggle(vol = 0.15) { for (let i = 0; i < 5; i++) this.tone(900 + (i % 2) * 220, 0.08, 'sine', vol, 150, i * 0.1); this.tone(1800, 0.5, 'triangle', vol * 0.3, -600, 0.1); }
  skitter(vol = 0.15) { for (let i = 0; i < 8; i++) this.noise(0.03, vol, 3500 + rnd() * 1500, 4, 'highpass', i * 0.04); }
  thud(vol = 0.3, delay = 0) { this.tone(55, 0.25, 'sine', vol, -20, delay); this.noise(0.12, vol * 0.5, 150, 0.7, 'lowpass', delay); }
  klaxon() { for (let i = 0; i < 3; i++) this.synth({ f: 460, dur: 0.42, type: 'sawtooth', vol: 0.07, slide: 220, det: [-18, 16], lp: [1800, 3600], q: 3, a: 0.04, r: 0.08, sub: 0.3, delay: i * 0.55 }); }   // the red alert whoop
  // per-alert klaxon / chime patterns (js/alerts.js ALERTS[id].klaxon)
  alertTone(id) {
    const T = (f, d, ty, v, sl, dl) => this.synth({ f, dur: d, type: ty, vol: v * 0.85, slide: sl, delay: dl, det: ty === 'sine' ? [] : [-9, 8], lp: ty === 'sine' ? [12000, 12000] : [5000, 2200], a: 0.01, r: d * 0.5 });   // layered and filtered (the patterns are the same)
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
  clang(vol = 0.25) { this.tone(160 + rnd() * 80, 0.9, 'triangle', vol, -60); this.noise(0.3, vol * 0.6, 900, 4, 'bandpass'); }
  zap() { this.noise(0.25, 0.22, 2500, 1.5, 'bandpass'); this.tone(1200, 0.12, 'sawtooth', 0.06, -900); }
  chirp() { this.tone(1760, 0.06, 'sine', 0.08); this.tone(3520, 0.04, 'sine', 0.02); this.tone(2349, 0.1, 'sine', 0.08, 0, 0.07); this.tone(4698, 0.06, 'sine', 0.02, 0, 0.07); this.sweep(0.12, 0.012, 6000, 9000, 3, 'bandpass', 0.03); }   // combadge / comms chirp
  tell() { this.noise(0.12, 0.05, 700, 6, 'bandpass', 0.02); }   // Slimeling impostor tell: quiet wet tick
  squelch() { this.noise(0.35, 0.4, 400, 2, 'lowpass'); this.noise(0.2, 0.25, 1500, 3, 'bandpass', 0.05); }
  breath(vol = 0.12) { this.noise(0.45, vol, 900, 0.5, 'bandpass'); }
  setVolume(v) { if (this.master) this.master.gain.value = v; this.vol = v; }
  // the mixer: { sfx, amb, music, voice } each 0..1 (settings sliders, CFG.mix*)
  setMix(m = {}) { this.mix = { ...(this.mix || {}), ...m }; if (!this.ctx) return; for (const k of ['sfx', 'amb', 'music', 'voice']) if (this[k + 'Bus'] && Number.isFinite(+this.mix[k])) this[k + 'Bus'].gain.setTargetAtTime(k === 'amb' && this.ashore ? 0 : Math.max(0, Math.min(1, +this.mix[k])), this.ctx.currentTime, 0.05); }
  /** back at the title: the ship's hum, room beds and engines fade out until the next game (setMix keeps them off) */
  setAshore(on) { this.ashore = !!on; this.setMix(); }
  get vbus() { return this.voiceBus || this.master; }   // where crew voices go (js/speech.js)
  // consoles (station panels): a soft two-note acknowledge, a lower buzz when the control refuses; panel open / close
  console(ok = true) { const j = [1, 1.122, 0.891][rnd() * 3 | 0]; this.noise(0.012, 0.03, 3500, 2, 'bandpass'); if (ok) { this.synth({ f: 1568 * j, dur: 0.06, type: 'triangle', vol: 0.05, det: [4], delay: 0.01 }); this.synth({ f: 2093 * j, dur: 0.09, type: 'triangle', vol: 0.045, det: [4], delay: 0.065, lp: [9000, 3000] }); } else { this.synth({ f: 311, dur: 0.12, type: 'square', vol: 0.045, det: [-10], lp: [1800, 700] }); this.synth({ f: 233, dur: 0.18, type: 'square', vol: 0.04, det: [-10], lp: [1500, 500], delay: 0.11 }); } }   // a soft tap, then the two-note acknowledge (pitch varies a little) or a low refusal
  panel(open = true) { const a = open ? [1175, 1568, 2349] : [2349, 1568, 1175]; a.forEach((f, i) => { this.tone(f, 0.07, 'sine', 0.04, 0, i * 0.045); this.tone(f * 2, 0.04, 'sine', 0.01, 0, i * 0.045); }); this.sweep(0.15, 0.015, open ? 2000 : 6000, open ? 6000 : 2000, 2, 'bandpass'); }
  flick() { this.noise(0.04, 0.08, 3000, 2, 'highpass'); this.tone(120, 0.15, 'sine', 0.02, 0, 0.02); }
  // the transporter: a rising shimmer of bells over a hiss that swells and fades (dir 'out' rises, 'in' settles)
  beam(dir = 'out') {
    const up = dir !== 'in', base = up ? [660, 880, 1109, 1319] : [1319, 1109, 880, 660];
    this.sweep(1.2, 0.05, up ? 1500 : 6000, up ? 7000 : 1500, 1.5, 'bandpass', 0, 'pink', 0.3);
    base.forEach((f, i) => { for (let k = 0; k < 3; k++) this.tone(f * (k ? 2 + k * 0.01 : 1), 0.7, 'sine', 0.025 / (k + 1), up ? f * 0.5 : -f * 0.2, i * 0.12 + k * 0.03); });
    this.synth({ f: 220, dur: 1.1, type: 'triangle', vol: 0.03, slide: up ? 440 : -110, det: [-6, 6], a: 0.3, lp: [800, 4000] });
  }
  // warp: engage is a deep pull, a swell and a bright snap; drop is a falling sweep and a thump
  warp(on = true) {
    if (on) { this.synth({ f: 45, dur: 1.4, type: 'sawtooth', vol: 0.1, slide: 70, det: [-10, 10], lp: [120, 1600], a: 0.5, sub: 0.7 }); this.sweep(1.3, 0.08, 200, 5000, 0.8, 'bandpass', 0.1, 'pink', 0.9); this.noise(0.25, 0.1, 3500, 1, 'highpass', 1.25); this.thud(0.3, 1.25); }
    else { this.sweep(0.9, 0.08, 5000, 150, 0.8, 'bandpass', 0, 'pink', 0.02); this.synth({ f: 140, dur: 0.9, type: 'sawtooth', vol: 0.08, slide: -95, det: [-10, 10], lp: [2400, 200], sub: 0.6 }); this.thud(0.25, 0.6); }
  }
  // shuttle: thrusters spool up and the craft roars away (up), or comes in and settles on its skids (down)
  shuttle(up = true) {
    if (up) { this.synth({ f: 70, dur: 2.4, type: 'sawtooth', vol: 0.09, slide: 90, det: [-12, 12], lp: [200, 1800], a: 0.8, sub: 0.6 }); this.sweep(2.4, 0.1, 400, 3000, 0.6, 'bandpass', 0, 'brown', 0.9); this.sweep(1.2, 0.06, 3000, 800, 0.8, 'bandpass', 1.3, 'white', 0.1); }
    else { this.sweep(1.8, 0.09, 2500, 300, 0.6, 'bandpass', 0, 'brown', 0.3); this.synth({ f: 160, dur: 1.8, type: 'sawtooth', vol: 0.07, slide: -100, det: [-12, 12], lp: [1500, 200], sub: 0.5 }); this.thud(0.4, 1.7); this.noise(0.3, 0.06, 2000, 1, 'highpass', 1.8); }
  }
  // tractor beam: a throbbing hum that locks on and hauls (secs long), then releases with a clunk
  tractor(secs = 1.6) {
    for (let i = 0; i < Math.ceil(secs / 0.4); i++) this.synth({ f: 110, dur: 0.38, type: 'triangle', vol: 0.05, det: [-7, 7], lp: [600, 1400], a: 0.1, r: 0.15, sub: 0.6, delay: i * 0.4 });
    this.sweep(secs, 0.03, 500, 2000, 4, 'bandpass', 0, 'pink', 0.3); this.clang(0.08); this.thud(0.25, secs);
  }
  // sliding doors by material (js/world.js doorMaterial): 'std' pneumatic hiss, 'heavy' low rumbling blast door, 'light' quick high swish.
  // kind: 'open' / 'close' (leaves move), 'seal' (a lock slams an open door shut and latches), 'key' (crew code chirp at a lockdown door),
  // 'force' (crew wrench a dead door open). `dist` in metres fades it out by ~14 m
  door(kind, mat = 'std', dist = 0) {
    if (!this.ctx) return; const v = Math.max(0.015, 1 - dist / 14), N = (d, g, f, q, t, dl) => this.noise(d, g * v, f, q, t, dl), T = (f, d, ty, g, sl, dl) => this.tone(f, d, ty, g * v, sl, dl);
    const heavy = mat === 'heavy', light = mat === 'light';
    if (kind === 'open' || kind === 'close') {
      const sh = kind === 'close';
      const W = (d, g, f0, f1, q, ty, dl, b) => this.sweep(d, g * v, f0, f1, q, ty, dl, b);
      if (heavy) { W(0.6, 0.1, sh ? 700 : 300, sh ? 250 : 650, 0.7, 'lowpass', 0, 'brown'); this.synth({ f: 58, dur: 0.6, type: 'sawtooth', vol: 0.045 * v, slide: sh ? -10 : 14, det: [-9, 9], lp: [180, 420], sub: 0.5 }); if (sh) this.thud(0.18 * v, 0.5); else N(0.08, 0.05, 1200, 2, 'bandpass', 0.55); }
      else if (light) { W(0.12, 0.07, sh ? 3200 : 1800, sh ? 1800 : 3400, 1.4, 'bandpass', 0, 'pink'); if (sh) N(0.02, 0.04, 3600, 3, 'bandpass', 0.1); }
      else { W(0.22, 0.1, sh ? 2600 : 1100, sh ? 1100 : 2600, 1, 'bandpass', 0, 'pink'); N(0.035, 0.04 * (sh ? 0.5 : 1), 4500, 2, 'bandpass'); T(sh ? 140 : 120, 0.18, 'triangle', 0.02, sh ? -20 : 25); if (sh) { this.thud(0.07 * v, 0.2); N(0.02, 0.05, 3000, 3, 'bandpass', 0.22); } }   // a pneumatic hiss that opens or closes, the drive under it, a latch on close
    } else if (kind === 'seal') {   // fast close, hard stop, the lock bolts going home
      N(0.12, heavy ? 0.14 : 0.1, heavy ? 600 : 1500, 1, 'bandpass'); this.thud((heavy ? 0.4 : light ? 0.16 : 0.26) * v, 0.1);
      for (let i = 0; i < (heavy ? 3 : 2); i++) N(0.04, 0.07, 3000, 3, 'bandpass', 0.22 + i * 0.09); T(heavy ? 110 : 180, 0.12, 'square', 0.03, 0, 0.2);
    } else if (kind === 'key') { T(1320, 0.06, 'square', 0.03); T(1760, 0.08, 'square', 0.03, 0, 0.08); N(0.05, 0.05, 2600, 3, 'bandpass', 0.2); }   // code accepted, bolts drawn
    else if (kind === 'force') { N(0.5, 0.12, heavy ? 300 : light ? 900 : 550, 1.2, 'bandpass'); T(heavy ? 140 : 260, 0.45, 'sawtooth', 0.04, -60); }
  }
  // one grind of a door being pried by hand (repeated while E is held); bigger, lower and slower for heavy doors
  pry(mat = 'std') { const heavy = mat === 'heavy', light = mat === 'light'; this.noise(0.2, 0.08, heavy ? 260 : light ? 700 : 400, 1, 'bandpass'); if (rnd() < (heavy ? 0.5 : 0.3)) this.tone(heavy ? 90 : light ? 300 : 180, 0.18, 'triangle', 0.035, -30); }
}
