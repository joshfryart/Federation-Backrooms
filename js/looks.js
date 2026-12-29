// The character builder's choices (free roam, js/whoscreen.js): what a look is made of, a random one, and putting your own person into a crew.
// Pure data and logic, no three.js and no DOM (tests: tools/test-roam.mjs). A look is a plain object of keys from the lists below; it rides on the
// roster member as person.look, and js/humans.js makeHuman() reads it, so the body on deck, the radio face and the talk close-up all agree.
//   randomLook(rnd)          a whole look          cleanLook(look)  the same with anything unknown replaced (saved looks, old versions)
//   hairFor(body)            the haircuts made for that build
//   newCharacter(rnd)        { given, family, billet, look }     cleanCharacter(c)
//   putAboard(roster, c)     your person takes the first post of that billet -> the roster member (js/crew.js)
//   readCharacter(storage) / saveCharacter(c, storage)           kept between visits, localStorage fb_own_crew
import { BILLETS, RANK_SHORT, GIVEN, FAMILY } from './crew.js';
import { RANKS, mulberry32 } from './data.js';
import { makeVoice } from './voice.js';

const O = (...l) => l.map(([key, label, css]) => ({ key, label, css }));
export const LOOKS = {
  body: O(['crew_m', 'Straight'], ['crew_f', 'Slim'], ['crew_f2', 'Curvy'], ['crew_heavy', 'Big']),
  build: O(['lean', 'Lean'], ['average', 'Average'], ['stocky', 'Stocky']),
  tall: O(['short', 'Short'], ['medium', 'Medium'], ['tall', 'Tall']),
  skin: O([5, 'Fair', '#f0cdb4'], [0, 'Light', '#e8b896'], [1, 'Tan', '#d9a47c'], [2, 'Olive brown', '#b97e58'], [3, 'Brown', '#8f5d3d'], [4, 'Dark brown', '#5e3b27']),
  hair: O([6, 'Black', '#1d1817'], [0, 'Dark brown', '#33211a'], [7, 'Brown', '#5a3522'], [8, 'Light brown', '#8a5a34'], [5, 'Auburn', '#8c3d1e'], [10, 'Copper', '#b8591f'], [3, 'Blond', '#cf9f3c'], [4, 'Grey', '#b9b9c0']),
  dye: O(['none', 'No dye', ''], [0, 'Magenta', '#c81f8b'], [1, 'Teal', '#17a29d'], [2, 'Violet', '#8b46cf'], [3, 'Electric blue', '#2773e0'], [4, 'Orange', '#e87a12'], [5, 'Lime', '#98cc2f']),
  dyeAs: O(['all', 'All over'], ['streaks', 'Streaks']),
  nose: O(['straight', 'Straight'], ['button', 'Button'], ['ski', 'Upturned'], ['long', 'Long'], ['hook', 'Hooked'], ['broad', 'Broad']),
  jaw: O(['plain', 'Soft'], ['round', 'Round'], ['point', 'Pointed'], ['square', 'Square'], ['long', 'Long']),
  rest: O(['calm', 'Calm'], ['grin', 'Grin'], ['smirk', 'Smirk'], ['stern', 'Stern'], ['worry', 'Worried'], ['sleepy', 'Sleepy'], ['keen', 'Keen'], ['doubt', 'Doubtful']),
  eyes: O(['darkBrown', 'Dark brown', '#3b2415'], ['brown', 'Brown', '#6b4423'], ['hazel', 'Hazel', '#8a7434'], ['green', 'Green', '#5d8a4a'], ['blue', 'Blue', '#4c86b8'], ['grey', 'Grey', '#8d99a6']),
  beard: O([0, 'None'], [6, 'Stubble'], [1, 'Moustache'], [2, 'Handlebar'], [4, 'Goatee'], [5, 'Mutton chops'], [3, 'Full beard']),
  glasses: O(['none', 'None'], ['round', 'Round'], ['square', 'Square'], ['cat', 'Cat eye'], ['aviator', 'Aviator'], ['visor', 'Visor'], ['slats', 'Party shades']),
  earrings: O(['none', 'None'], ['hoop', 'Hoops'], ['triangle', 'Triangles'], ['button', 'Buttons']),
  paint: O(['none', 'None', ''], [0, 'Blue', '#2f7be8'], [1, 'Violet', '#9a50dc'], [2, 'Pink', '#ee3f98'], [3, 'Teal', '#10b8ae'], [4, 'Orange', '#f29024'], [5, 'Lime', '#a9d030']),
  marks: O(['none', 'None'], ['freckles', 'Freckles'], ['mole', 'Beauty spot'], ['lines', 'Lines']),
};
// the haircuts belong to a build (js/hairdos-men.js, js/hairdos-women.js are shaped on those heads)
const CUTS_A = O(['pomp', 'Pompadour'], ['quiff', 'Quiff'], ['swept', 'Swept back'], ['spiky', 'Spikes'], ['flattop', 'Flat top'], ['curls', 'Curls'], ['afro', 'Afro'], ['mohawk', 'Mohawk'], ['mullet', 'Mullet'], ['permullet', 'Permed mullet'], ['backmane', 'Long mane']);
const CUTS_B = O(['crop', 'Crop'], ['asym', 'Long on one side'], ['feather', 'Feathered'], ['mane', 'Mane'], ['crimped', 'Crimped'], ['perm', 'Perm'], ['fro', 'Afro'], ['puffs', 'Two puffs'], ['mall', 'Tall fringe'], ['sidetail', 'Side ponytail'], ['hightail', 'High ponytail'], ['bun', 'Bun'], ['buns', 'Two buns'], ['beehive', 'Beehive']);
export const hairFor = (body) => /crew_m|crew_heavy/.test(body) ? CUTS_A : CUTS_B;
export const optionsFor = (key, look) => key === 'cut' ? hairFor(look.body) : LOOKS[key];
export const LOOK_KEYS = [...Object.keys(LOOKS), 'cut'];
export const POSTS = BILLETS.filter(b => b.key !== 'player');

const pickOf = (list, rnd) => list[Math.floor(rnd() * list.length)];
export function randomLook(rnd = Math.random) {
  const k = (name) => pickOf(LOOKS[name], rnd).key, rarely = (name, p, off = 'none') => rnd() < p ? k(name) : off, body = k('body');
  return cleanLook({ seed: Math.floor(rnd() * 2 ** 31), body, build: k('build'), tall: k('tall'), skin: k('skin'), hair: k('hair'), dye: rarely('dye', 0.45), dyeAs: k('dyeAs'), cut: pickOf(hairFor(body), rnd).key, nose: k('nose'), jaw: k('jaw'), rest: k('rest'), eyes: k('eyes'),
    beard: /crew_m|heavy/.test(body) ? rarely('beard', 0.6, 0) : 0, glasses: rarely('glasses', 0.3), earrings: rarely('earrings', 0.35), paint: rarely('paint', 0.3), marks: rarely('marks', 0.3) });
}
export function cleanLook(l = {}) {
  const out = { seed: Number.isFinite(l?.seed) ? l.seed >>> 0 : 1, body: LOOKS.body.some(o => o.key === l?.body) ? l.body : 'crew_f' };
  for (const k of LOOK_KEYS) { if (k === 'body') continue; const list = optionsFor(k, out); out[k] = list.some(o => o.key === l?.[k]) ? l[k] : list[k === 'build' || k === 'tall' ? 1 : 0].key; }
  return out;
}
const cleanName = (s, other) => [...String(s ?? '').replace(/[<>&"]|\p{Cf}/gu, '').replace(/[\s\p{Cc}]+/gu, ' ').trim()].slice(0, 18).join('').trim() || other;
export const randomName = (rnd = Math.random) => ({ given: pickOf(GIVEN, rnd), family: pickOf(FAMILY, rnd) });
export const newCharacter = (rnd = Math.random) => ({ ...randomName(rnd), billet: pickOf(POSTS, rnd).key, look: randomLook(rnd) });
export function cleanCharacter(c) { return { given: cleanName(c?.given, 'Alex'), family: cleanName(c?.family, 'Roy'), billet: POSTS.some(b => b.key === c?.billet) ? c.billet : POSTS[0].key, look: cleanLook(c?.look) }; }

/** your person takes over a post: same place in the chain of command, same quarters and shift, your name and looks */
export function putAboard(roster, character) {
  const c = cleanCharacter(character), p = roster.people.find(x => x.billet === c.billet) || roster.people.find(x => x.billet !== 'player'); if (!p) return null;
  const twin = p.family !== c.family && roster.people.find(x => x !== p && x.family === c.family); if (twin) { twin.family = p.family; twin.short = `${RANK_SHORT[twin.rank]} ${twin.family}`; twin.full = `${RANKS[twin.rank][0]} ${twin.given} ${twin.family}`; }   // nobody else aboard has your last name: they take the one your post came with
  p.given = c.given; p.family = c.family; p.short = `${RANK_SHORT[p.rank]} ${p.family}`; p.full = `${RANKS[p.rank][0]} ${p.given} ${p.family}`; p.look = c.look; p.body = c.look.body; p.own = true;
  const v = makeVoice(p, mulberry32((c.look.seed ^ 0x51ed270b) >>> 0)); p.voice = v.voice; p.tags = v.tags; p.persona = v.persona; return p;   // a voice that goes with the body
}
export function readCharacter(storage = null) { try { const s = storage?.getItem('fb_own_crew'); return s ? cleanCharacter(JSON.parse(s)) : null; } catch (e) { return null; } }
export function saveCharacter(c, storage = null) { try { storage?.setItem('fb_own_crew', JSON.stringify(cleanCharacter(c))); } catch (e) { /* private window / full storage */ } }
