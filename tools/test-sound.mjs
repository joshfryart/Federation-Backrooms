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
  if (bad.length) fail('sound: ' + bad.join('; '));
}
