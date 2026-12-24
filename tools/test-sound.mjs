// Sound and music (js/music.js musicBar, js/save.js mixer settings): node unit tests.
//   node tools/test.mjs --only sound
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function soundTests(fail) {
  const { musicBar, MOODS, midiHz } = await imp('js/music.js');
  const bad = [], ck = (c, m) => { if (!c) bad.push(m); return !!c; };
  ck(Math.abs(midiHz(69) - 440) < 1e-9 && Math.abs(midiHz(57) - 220) < 1e-9, 'midi to Hz');
  for (const mood of Object.keys(MOODS)) {
    const M = MOODS[mood], inKey = (m) => M.scale.includes((((m - M.root) % 12) + 12) % 12);
    for (let bar = 0; bar < 16; bar++) {
      const { secs, notes } = musicBar(mood, bar);
      ck(Math.abs(secs - 240 / M.bpm) < 1e-9, `${mood} bar length`);
      ck(notes.length > 4 && notes.every(n => n.beat >= 0 && n.beat < 4 && n.dur > 0 && n.vol > 0 && n.vol <= 0.15), `${mood} bar ${bar}: notes inside the bar, quiet`);
      ck(notes.filter(n => !['thud', 'hat'].includes(n.inst)).every(n => inKey(n.midi)), `${mood} bar ${bar}: every pitched note in key ` + notes.filter(n => !inKey(n.midi) && n.inst !== 'thud' && n.inst !== 'hat').map(n => n.inst + n.midi));
      ck(JSON.stringify(musicBar(mood, bar)) === JSON.stringify(musicBar(mood, bar)), `${mood} bar ${bar} the same each time`);
    }
  }
  ck(MOODS.crisis.bpm > MOODS.travel.bpm * 1.5, 'crisis is faster than travel');
  ck(musicBar('travel', 0).notes.some(n => n.inst === 'pad') && !musicBar('crisis', 0).notes.some(n => n.inst === 'pad'), 'travel has the pad, crisis the drive');
  ck(['travel', 'crisis', 'duty', 'explore', 'dread'].every(k => MOODS[k]) && MOODS.dread.bpm < MOODS.explore.bpm && MOODS.explore.bpm <= MOODS.travel.bpm, 'five moods, dread slowest');
  ck([0, 1, 2, 3].every(b => musicBar('duty', b).notes.every(n => n.vol <= 0.025)), 'duty music stays soft');
  ck([0, 1, 2, 3].every(b => musicBar('travel', b).notes.every(n => Math.abs(n.pan) <= 1)) && musicBar('travel', 0).notes.some(n => n.pan !== 0), 'travel spreads left and right');
  { const { stingNotes } = await imp('js/music.js'), w = stingNotes('win', 62); ck(w.length >= 5 && w.every(n => n.t >= 0 && n.t < 1 && n.dur > 0 && n.vol <= 0.08) && w.some(n => n.inst === 'bell') && stingNotes('nope').length === 0, 'win sting'); }
  ck(musicBar('none', 0).notes.length === 0 && musicBar(null, 0).secs === 0, 'no mood, no music');
  { const S = await imp('js/save.js'), mk = S.createSave || S.makeSave || S.openSave;   // the mixer settings are clamped
    if (mk) { const mem = new Map(), ls = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
      const sv = mk(ls); const c = sv.setCfg({ ...sv.cfg(), mixMusic: 7, mixSfx: 'x', mixAmb: 0.3 });
      ck(c.mixMusic === 1 && c.mixSfx === 1 && c.mixAmb === 0.3 && c.mixVoice === 1, 'mixer settings clamped ' + JSON.stringify(c)); }
    else ck(false, 'save factory not found: ' + Object.keys(S)); }
  { const A = await imp('js/audio.js'), { makeIR, VERBS, ROOM_VERB, verbFor } = A;   // room reverb: the made impulse and the room table
    const [L, R] = makeIR(8000, 1, { damp: 0.4, seed: 2 }), [L2] = makeIR(8000, 1, { damp: 0.4, seed: 2 });
    const rms = (a, i0, i1) => Math.sqrt(a.slice(i0, i1).reduce((s, v) => s + v * v, 0) / (i1 - i0));
    ck(L.length === 8000 && R.length === 8000, 'IR length');
    ck(Math.max(...L.map(Math.abs)) <= 1 + 1e-6 && Math.max(...L.map(Math.abs)) > 0.99, 'IR peak normalised');
    ck(rms(L, 400, 1200) > rms(L, 6400, 7900) * 20, 'IR tail decays');
    ck(L.some((v, i) => Math.abs(v - R[i]) > 0.01), 'IR left and right differ (wide)');
    ck(L.every((v, i) => v === L2[i]), 'IR the same for the same seed');
    const ROOM_AMB = A.Sound.ROOM_AMB; ck(Object.keys(ROOM_AMB).every(k => ROOM_VERB[k] && VERBS[ROOM_VERB[k]]), 'every room with ambience has a reverb ' + Object.keys(ROOM_AMB).filter(k => !ROOM_VERB[k]));
    ck(verbFor(null) === VERBS.corridor && verbFor('nope') === VERBS.room && verbFor('shuttlebay')[0] > verbFor('washroom')[0] * 4, 'reverb sizes follow the room');
    ck(Object.values(VERBS).every(([secs, wet, damp, pre]) => secs > 0.2 && secs < 4 && wet > 0 && wet < 0.4 && damp >= 0 && damp <= 1 && pre >= 0 && pre < 0.05), 'reverb kinds in range'); }
  { const { Sound } = await imp('js/audio.js'), made = { n: 0 }, mk = mockAudio(made), snd = Sound.offline(mk, {});   // every effect runs on a stand-in audio context, and stays cheap
    const FX = { door: [['open'], ['close'], ['open', 'heavy'], ['close', 'light'], ['seal', 'heavy'], ['key'], ['force']], step: [[0.15, 'plate'], [0.15, 'carpet'], [0.15, 'grate'], [0.15, 'ground']],
      beam: [['out'], ['in']], warp: [[true], [false]], shuttle: [[true], [false]], tractor: [[1.6]], phaser: [[]], lift: [[]], klaxon: [[]], chirp: [[]], console: [[true], [false]], panel: [[true], [false]],
      powerDown: [[]], powerUp: [[]], pickup: [[]], heal: [[]], ding: [[]], denied: [[]], flick: [[]], alertTone: [['red'], ['fire'], ['breach'], ['intruder'], ['abandon'], ['clear'], ['chime']] };
    for (const k of ['blip', 'chirp', 'drip', 'clang', 'thud', 'zap', 'console', 'monitor', 'murmur', 'clatter', 'creak', 'groan', 'steam', 'servo', 'field', 'bird', 'rock', 'pa']) FX['ambEvent:' + k] = [[k]];
    const used = new Set([...Object.values(Sound.ROOM_AMB), Sound.CORRIDOR_AMB, ...Object.values(Sound.SITE_AMB)].flatMap(a => (a.ev || []).map(e => e[0])));
    ck([...used].every(k => FX['ambEvent:' + k]), 'every ambient event kind is tested ' + [...used].filter(k => !FX['ambEvent:' + k]));
    ck(['caves', 'derelict', 'station'].every(k => Sound.SITE_AMB[k]) && Object.values(Sound.SITE_AMB).every(a => a.ev?.length >= 3), 'each away site has its own bed and events');
    for (const [k, list] of Object.entries(FX)) for (const a of list) { made.n = 0; let err = null; try { const [m] = k.split(':'); snd[m](...a); } catch (e) { err = e.message; }
      ck(!err && made.n > 0 && made.n < 90, `effect ${k}(${a.join(',')}): ${err || made.n + ' nodes'}`); } }
  { const { Sound } = await imp('js/audio.js'), hadW = 'window' in globalThis, w0 = globalThis.window;   // lite reverb (Performance / phones): shorter tails, cached apart
    globalThis.window = { AudioContext: function () { return mockAudio({ n: 0 }); } };
    try { const s = new Sound(); s.init(); s.setVerb('cargo', true); const full = s.verbs[s.verbSlot].conv.buffer.length; s.lite = true; s.setVerb('cargo', true); const lite = s.verbs[s.verbSlot].conv.buffer.length;
      ck(s.verbKind === 'hall' && lite > 0 && lite < full * 0.6 && lite <= Math.ceil(s.ctx.sampleRate * 1.1) + 1, `lite reverb tail shorter (${lite} vs ${full} samples)`); }
    catch (e) { ck(false, 'lite reverb: ' + e.message); }
    finally { if (hadW) globalThis.window = w0; else delete globalThis.window; } }
  { const { Sound } = await imp('js/audio.js'), { Music } = await imp('js/music.js'), ctx = mockAudio({ n: 0 }), m = new Music(Sound.offline(ctx, {}));   // back from a long pause: the music goes on, the missed bars are not all started at once
    m.set('crisis'); for (let i = 0; i < 20; i++) { ctx.currentTime += 0.1; m.tick(); } const n0 = m.played; ctx.currentTime += 600; m.tick(); const n1 = m.played - n0;
    ck(n0 > 0 && n1 > 0 && n1 < 60, `music after a 10 min pause starts ${n1} notes`); }
  { const SP = await imp('js/speech.js'), g = globalThis, had = ['speechSynthesis', 'SpeechSynthesisUtterance'].map(k => [k, k in g, g[k]]), said = [], mode0 = SP.getMode();   // system voices follow the volume, the voice slider and the distance, like the babble does
    try { g.speechSynthesis = { getVoices: () => [{ name: 'Test', lang: 'en-GB' }], speak: (u) => said.push(u.volume), cancel() {} }; g.SpeechSynthesisUtterance = function (t) { this.text = t; }; SP.setMode('synth');
      const p = { short: 'Test', voice: { ...SP.NEUTRAL_VOICE, volume: 0.8 } }; SP.attach({ vol: 1, mix: { voice: 1 } }); SP.speak(p, 'Aye.'); SP.speak(p, 'Aye.', { gain: 0.5 }); SP.attach({ vol: 0, mix: { voice: 1 } }); SP.speak(p, 'Aye.'); SP.attach({ vol: 1, mix: { voice: 0 } }); SP.speak(p, 'Aye.');
      ck(JSON.stringify(said) === '[0.8,0.4,0,0]', 'system voice volumes ' + JSON.stringify(said)); }
    finally { SP.setMode(mode0); SP.attach(null); for (const [k, h, v] of had) if (h) g[k] = v; else delete g[k]; } }
  if (bad.length) fail('sound: ' + bad.join('; '));
}

// a stand-in WebAudio context: enough for Sound to build and schedule its graphs in node, counting the nodes it makes
function mockAudio(made) {
  const param = (v = 0) => ({ value: v, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (extra = {}) => { made.n++; return { connect() {}, disconnect() {}, start() {}, stop() {}, gain: param(1), frequency: param(440), detune: param(0), Q: param(1), pan: param(0),
    threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0), positionX: param(0), positionY: param(0), positionZ: param(0), ...extra }; };
  const buf = (ch, len, rate) => { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { length: len, sampleRate: rate, numberOfChannels: ch, getChannelData: (c) => d[c], copyToChannel: (a, c) => d[c].set(a) }; };
  return { sampleRate: 8000, currentTime: 0, destination: node(), createGain: () => node(), createOscillator: () => node(), createBiquadFilter: () => node(), createBufferSource: () => node(), createStereoPanner: () => node(),
    createPanner: () => node(), createConvolver: () => node(), createDynamicsCompressor: () => node(), createBuffer: buf };
}
