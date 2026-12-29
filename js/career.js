// Career mode: you start at the bottom of the ship's ladder, in one of three save files, and work your way through days on board.
// Pure logic: no three.js, no DOM (tests: tools/test-career.mjs). The screens are in js/files.js, the glue in js/main.js, how it plays in docs/career.md.
//   START_POSTS                      the posts a career can start in: everything at the lowest rank
//   newCareer({ character, hull })   a fresh file;  cleanCareer(o, cleanShip)  the same from whatever was in the save, or null
//   new CareerDuty({ ...as RoamDuty, file, walk })
//     .shift      'report' (find your boss) -> 'duty' (orders, one at a time) -> 'off' (down time, until you turn in)
//     .boss       the nearest living person above you;  .order  what they last asked for: { state: 'asked' | 'active', left, limit, .. }
//     .choices()  what you can say to them now: [{ id, icon, label, desc, you }];  .answer(id) -> { text, gesture, go? }  their reply
//     .turnIn()   end the day -> the review;  .toJSON() / .restore(o)  the day so far, to save at any moment
//   deathChoices(file)  wakeInSickbay(file)  joinAsNew(file, character)  startAgain(file)      what a death can lead to
// Time is fair: an order's clock starts when you take it (or 20 s after it was given), allows twice the walk and more, and stands still while
// your hands are on the job, in every menu and in every conversation. Running over costs a call first, and only then the job.
import { nextEpisode, makeEpisode, cleanStory, tellFile, dayAfter, bossMorning, bunkOf, LostProperty, EP_POINTS } from './episode.js';
import { hash, hash01 } from './clock.js';
import { RoamDuty } from './roam.js';
import { MISSION_ORDER } from './duty.js';
import { BILLETS } from './crew.js';
import { cleanCharacter } from './looks.js';
import { inThe } from './data.js';
import { ShipEvents } from './events.js';

export const SLOTS = 3;
export const START_POSTS = BILLETS.filter(b => b.key !== 'player' && b.rank === 0).map(b => b.key);
export const ORDERS = 4;             // in an ordinary day
export const POINTS = { proper: 5, rushed: 2, faked: 5, late: -1, lost: -3, gaveUp: -1, caught: -8, tardy: -1, day: 3, extra: 1, met: 1, death: -5 };
export const CAP = { extra: 3, met: 3 };   // how many a day are counted
const ANSWER_IN = 20, NEXT_IN = 14;  // seconds: silence is taken as a yes; between one job and the next call
const HULLS = ['saintjohn', 'fredericton'];
const LIVE = (p) => p && !['dead', 'corpse', 'evacuated'].includes(p.status);

/** seconds you get for an order: twice the walk, time for the job itself, a minute to spare. Urgent is tighter, never tight */
export const timeFor = (walk, job = 45, urgent = false) => Math.round(urgent ? walk * 1.5 + job * 1.5 + 20 : walk * 2 + job * 2 + 60);
/** the pods are failing: about twice the real way (you walk three times as fast as the crew plan for) and 45 seconds to find it. Hands at work and a talk still stop the clock */
export const raceFor = (walk) => Math.round(45 + walk * 0.7);
export const sayTime = (s) => s < 50 ? 'under a minute' : s < 75 ? 'about a minute' : s < 100 ? 'about a minute and a half' : `about ${Math.round(s / 60)} minutes`;

// ---------------------------------------------------------------- the file
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
const num = (v, d = 0, lo = 0, hi = 1e9) => { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const str = (v, n = 80) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f<>&"]/g, '').slice(0, n);
const newSeed = (rnd) => 1 + Math.floor(rnd() * 1e6);

export function newCareer({ character, hull = HULLS[0], rnd = Math.random, now = Date.now(), crewSeed = newSeed(rnd) }) {
  const c = cleanCharacter(character); if (!START_POSTS.includes(c.billet)) c.billet = START_POSTS[0];
  return { v: 1, character: c, hull: HULLS.includes(hull) ? hull : HULLS[0], crewSeed, runSeed: newSeed(rnd), day: 1, points: 0, played: 0, savedAt: now, trust: {}, met: [], record: [], lost: [], gone: [], story: { done: [] }, dead: null, ship: null, snap: null };
}
const roomKey = (v) => typeof v === 'string' && /^[a-z]{1,20}$/.test(v) ? v : null;
function cleanSnap(s) {
  if (!isObj(s)) return null; const d = isObj(s.duty) ? s.duty : {}, c = isObj(d.crew) ? d.crew : {}, o = isObj(d.order) ? d.order : null, ph = isObj(s.phases) ? s.phases : {};
  const numbers = (x, hi) => Object.fromEntries(Object.entries(isObj(x) ? x : {}).slice(0, 64).filter(([k]) => /^\w{1,24}$/.test(k)).map(([k, v]) => [k, num(v, 0, -hi, hi)]));
  const whole = (v) => Number.isFinite(v) && v >= 0 ? v : null, wear = Array.isArray(s.wear) ? s.wear : [], belt = Array.isArray(s.belt) ? s.belt.map((id, i) => [id, wear[i]]).filter(([x]) => typeof x === 'string' && /^[\w-]{1,30}$/.test(x)).slice(0, 5) : null;   // wear[i] goes with belt[i]; saves from before it have none, and their tools are new
  return {
    deck: num(s.deck, 0, 0, 20) | 0, at: Array.isArray(s.at) && s.at.length === 3 && s.at.every(Number.isFinite) ? s.at.map(Number) : null, woke: !!s.woke, room: roomKey(s.room), hp: num(s.hp, 100, 1, 100), stamina: num(s.stamina, 100, 0, 100), hour: num(s.hour, 0.5, 0, 24),
    mission: MISSION_ORDER.includes(s.mission) ? s.mission : MISSION_ORDER[0], sys: numbers(s.sys, 1), belt: belt && belt.map(b => b[0]), wear: belt && belt.map(([, w]) => isObj(w) ? { dur: whole(w.dur), charge: whole(w.charge), broken: w.broken === true } : null),
    phases: { t: num(ph.t), index: num(ph.index, 0, 0, 4) | 0, mode: typeof ph.mode === 'string' && /^\w{1,30}$/.test(ph.mode) ? ph.mode : null, severity: num(ph.severity, 0, 0, 1), spells: num(ph.spells), quietUntil: num(ph.quietUntil), breachDeck: ph.breachDeck == null ? null : num(ph.breachDeck, 1, 0, 20), patched: !!ph.patched }, event: ShipEvents.clean(s.event),   // the fire, breach or storm of that moment; older saves have none
    duty: {
      t: num(d.t), shift: ['report', 'duty', 'off'].includes(d.shift) ? d.shift : 'report', wait: num(d.wait, 5, 0, 600), nudges: num(d.nudges, 0, 0, 5) | 0, given: num(d.given, 0, 0, 99) | 0, swaps: num(d.swaps, 0, 0, 99) | 0, extra: num(d.extra, 0, 0, 999) | 0, points: num(d.points, 0, -999, 999), ep: LostProperty.clean(d.ep),
      did: (Array.isArray(d.did) ? d.did : []).filter(isObj).slice(-40).map(x => ({ label: str(x.label), room: roomKey(x.room), how: str(x.how, 12), points: num(x.points, 0, -99, 99), ...(x.late === true && { late: true }) })), met: (Array.isArray(d.met) ? d.met : []).filter(Number.isInteger).slice(0, 80), refused: str(d.refused), stats: numbers(d.stats, 1e6), score: num(d.score), maxScore: num(d.maxScore),
      order: o && roomKey(o.room) ? { kind: ['task', 'place'].includes(o.kind) ? o.kind : 'round', key: str(o.key, 120), label: str(o.label), room: o.room, billet: str(o.billet, 20), state: o.state === 'asked' ? 'asked' : 'active', left: num(o.left, 60, -600, 3600), limit: num(o.limit, 60, 1, 3600), asked: num(o.asked, 0, 0, 600), urgent: !!o.urgent, called: !!o.called, helped: !!o.helped, more: !!o.more, warned: !!o.warned } : null, helper: Number.isInteger(d.helper) ? d.helper : null,
      own: isObj(d.own) ? { kind: d.own.kind === 'task' ? 'task' : 'round', billet: str(d.own.billet, 20), key: str(d.own.key, 120) } : null,
      crew: { t: num(c.t), mission: MISSION_ORDER.includes(c.mission) ? c.mission : null, done: (Array.isArray(c.done) ? c.done : []).filter(x => typeof x === 'string').slice(0, 60).map(x => str(x, 160)), breakLeft: num(c.breakLeft), half: !!c.half, ledger: numbers(c.ledger, 1e3), stats: numbers(c.stats, 1e6) },
    },
  };
}
/** a well-formed file out of whatever was stored, or null. cleanShip: js/save.js (passed in, so this file needs nothing from there) */
export function cleanCareer(o, cleanShip = (x) => x) {
  if (!isObj(o) || !isObj(o.character)) return null; const c = cleanCharacter(o.character); if (!BILLETS.some(b => b.key === c.billet && b.key !== 'player')) return null;
  const ids = (a, n) => (Array.isArray(a) ? a : []).filter(x => Number.isInteger(x) && x >= 0 && x < 500).slice(0, n);
  return {
    v: 1, character: c, hull: HULLS.includes(o.hull) ? o.hull : HULLS[0], crewSeed: num(o.crewSeed, 1, 1, 1e9) | 0, runSeed: num(o.runSeed, 1, 1, 1e9) | 0, day: num(o.day, 1, 1, 99999) | 0, points: num(o.points, 0, 0, 1e7) | 0, played: Math.round(num(o.played)), savedAt: num(o.savedAt, 0, 0, 8.64e15),
    trust: Object.fromEntries(Object.entries(isObj(o.trust) ? o.trust : {}).slice(0, 80).filter(([k, v]) => /^\d{1,3}$/.test(k) && Number.isFinite(+v)).map(([k, v]) => [k, Math.round(num(v, 0.5, 0, 1) * 1000) / 1000])), met: ids(o.met, 80), gone: ids(o.gone, 80),
    record: (Array.isArray(o.record) ? o.record : []).filter(isObj).slice(-60).map(r => ({ day: num(r.day, 1, 1, 99999) | 0, text: str(r.text, 160), points: num(r.points, 0, -999, 999) | 0 })), lost: (Array.isArray(o.lost) ? o.lost : []).filter(isObj).slice(-12).map(l => ({ name: str(l.name, 60), post: str(l.post, 40), day: num(l.day, 1, 1, 99999) | 0, cause: str(l.cause, 60) })),
    story: cleanStory(o.story), ...(o.dayWatch === true && { dayWatch: true }), dead: isObj(o.dead) ? { cause: str(o.dead.cause, 60) || 'an accident', day: num(o.dead.day, 1, 1, 99999) | 0 } : null, ship: o.ship ? cleanShip(o.ship) : null, snap: cleanSnap(o.snap),
  };
}
export const postOf = (file) => BILLETS.find(b => b.key === file?.character?.billet) || null;
export const nameOf = (file) => `${file.character.given} ${file.character.family}`;
const note = (file, text, points = 0) => { file.record.push({ day: file.day, text, points }); if (file.record.length > 60) file.record.shift(); };

// ---------------------------------------------------------------- death: the player decides
/** what waking up costs: never more than you have */
const toll = (file) => Math.max(0, Math.min((file?.points || 0) + (file?.snap?.duty.points || 0), -POINTS.death));
export function deathChoices(file) {
  const n = toll(file); return [
    { id: 'sickbay', label: 'Wake up in sickbay', sub: `The same day goes on.${n ? ` ${n} career point${n === 1 ? '' : 's'} lost.` : ''}` },
    { id: 'new', label: 'Join as someone new', sub: 'The same voyage and crew, a new person at the bottom.' },
    { id: 'again', label: 'Start this voyage again', sub: `${file ? nameOf(file) : 'You'}, day 1, with a new crew.` },
    { id: 'menu', label: 'Back to the menu', sub: 'The file keeps this choice for later.' },
  ];
}
export function markDead(file, cause) { file.dead = { cause: str(cause, 60) || 'an accident', day: file.day }; return file; }
/** the doctor got to you in time: two hours later, in sickbay, the job in hand went to someone else and the ship is out of danger */
export function wakeInSickbay(file) {
  const cause = file.dead?.cause || 'an accident', s = file.snap; file.dead = null; const lose = toll(file), kept = Math.min(file.points, lose); file.points -= kept; if (s && lose > kept) { s.duty.points -= lose - kept; s.duty.did.push({ label: 'Woke up in sickbay', room: null, how: 'story', points: kept - lose }); } note(file, `Nearly died: ${cause}. The doctor brought you back.`, -kept);
  const E = s?.duty.ep, od = s?.duty.order; if (E?.stage === 'fix' && od?.state === 'active' && (['cut', 'other'].includes(E.choice) || E.slow)) {   // the pods did not wait for you: that job counts as lost
    E.saved = Math.max(0, E.saved - 2); s.duty.did.push({ label: od.label, room: od.room, how: 'lost', points: POINTS.lost }, { label: 'Two sleepers did not live', room: null, how: 'story', points: EP_POINTS.sleeper * 2 }); s.duty.points += POINTS.lost + EP_POINTS.sleeper * 2; if (++E.n >= 2) { Object.assign(E, { stage: 'close', n: 0, t: 0, came: true }); tellFile(file, E); } }
  if (s) { s.hour = (s.hour + 2) % 24; s.at = null; s.woke = true; s.room = 'sickbay'; s.hp = 60; s.stamina = 60; s.duty.order = null; s.event = null; if (s.duty.shift === 'duty') s.duty.wait = 40; s.phases = { ...s.phases, index: 0, mode: null, severity: 0, breachDeck: null, quietUntil: s.phases.t + 240 };
    for (const k in s.sys) s.sys[k] = Math.max(0.85, s.sys[k]); for (const k in s.duty.crew.ledger) s.duty.crew.ledger[k] = Math.min(0.5, s.duty.crew.ledger[k] / 2); if (file.ship?.events) delete file.ship.events; }
  return file;
}
/** someone new comes aboard: the ship, her crew and the voyage are the same, the career is not */
export function joinAsNew(file, character, rnd = Math.random) {
  file.lost.push({ name: nameOf(file), post: postOf(file)?.title || '', day: file.dead?.day || file.day, cause: file.dead?.cause || '' }); if (file.lost.length > 12) file.lost.shift();
  const c = cleanCharacter(character); if (!START_POSTS.includes(c.billet)) c.billet = START_POSTS[0]; const was = nameOf(file);
  Object.assign(file, { character: c, dead: null, day: file.day + 1, runSeed: newSeed(rnd), points: 0, trust: {}, met: [], record: [], snap: null }); if (file.ship?.events) delete file.ship.events; note(file, `Came aboard to replace ${was}.`); return file;
}
export function startAgain(file, rnd = Math.random) { const f = newCareer({ character: file.character, hull: file.hull, rnd }); for (const k of Object.keys(file)) delete file[k]; return Object.assign(file, f); }

// ---------------------------------------------------------------- what a boss says. T: terse people, W: warm ones, the rest get the plain line
const LINES = {
  welcome: { p: ['Good, there you are. We work one job at a time here. I tell you what I need, you tell me if there is a problem.', 'Welcome aboard. Do the job properly, and tell me early if you cannot. That is all I ask.'], T: ['You are here. Good. One job at a time.'], W: ['Welcome! Glad to have you. One job at a time, and ask me anything.'] },
  morning: { p: ['Right on time. Let us get started.', 'Good. You are here, so the day can begin.', 'Good morning. There is enough to do, so let us get to it.', 'Morning. Did you sleep? Good. Here we go.'], T: ['Good. Start.', 'Morning. Work is waiting.', 'You are here. Then we begin.'], W: ['Good to see you again. Ready for another one?', 'Good morning! I was hoping it would be you.', 'There you are! Had some breakfast? Then let us begin.', 'Morning! It is always a better day with you on it.'] },
  waited: { p: ['There you are. Let us get started.', 'You made it. Let us not lose any more time.'], T: ['Good. Start.', 'Finally. Start.'] },
  tardy: { p: ['I was waiting for you. We will do this over the badge, then.', 'You did not report in. Next time, find me first.'] },
  nudge: { p: ['Your shift has started. Come and find me, please.', 'I am waiting for you. Are you on your way?'], T: ['You are due. Come here.', 'Your shift has started. Where are you?'] },
  order: { p: ['I have a job for you. {job}, {where}. You have {time}.', 'Next one: {job}, {where}. Take {time}.', '{job}, {where}. That should take you {time}.'], T: ['{job}. {Where}. {Time}.', 'This one: {job}. {Where}. {Time}.'], W: ['Could you take this one? {job}, {where}. You have {time}.', 'I have one for you: {job}, {where}. Take {time}, and shout if you need me.', 'This one has your name on it. {job}, {where}. You have {time}.'] },
  urgent: { p: ['This one cannot wait. {job}, {where}. {Time}, please.', 'This one comes first. {job}, {where}. You have {time}.'] },
  story: { p: ['It is {where}. You have {time}.', '{Where}. Take {time}.'], T: ['{Where}. {Time}.'] },
  storyRush: { p: ['It is {where}. You have {time}.'], T: ['{Where}. {Time}.'] },
  ack: { p: ['Good. Call me if anything changes.', 'Thank you. Off you go.'], T: ['Good.', 'Good. Go.'], W: ['Thank you! I knew I could ask you.', 'Lovely. Call me if you get stuck.', 'You are a great help. Off you go!'] },
  silence: { p: ['I will take that as a yes.', 'You are quiet, so I am counting on you for this one.'] },
  what: { p: ['{job}. It is {where}, and you will see what to do when you get there. {why}You have {time} from when you say yes.'] },
  ownSwap: { p: ['All right, someone else can take it. I have another for you.', 'Fine. I will find you something else.'], W: ['That is all right. Let me find you something else.'] },
  unsafe: { p: ['You are right, nobody should go in there now. Wait for the next one.'] },
  hurt: { p: ['You are hurt. Go to sickbay first. The job can wait, and it will not count against you.'] },
  noSwap: { p: ['No. I need you on this one.'] },
  noMoreSwaps: { p: ['I already let you off once today. This one is yours.', 'No. I need you on this one.'] },
  help: { p: ['Fair enough. {who} will meet you there, and I will give you more time.'], T: ['{who} will help. Go.'] },
  helpRace: { p: ['{who} is running to meet you. There is no more time to give, so run too.'] },
  helpRaceNobody: { p: ['Everybody who can run is running already. Go.'] },
  wokeRush: { p: ['You are alive. Good. Can you walk? They still need you.'] },
  hurtRush: { p: ['Then sit down. Somebody else has to run now. We may not be in time for all of them.'] },
  dayBack: { p: ['You handed most of it back today. Tell me what is in the way, and we will look at it together.'] },
  dayRushed: { p: ['It is all done, and all of it in a hurry. I would rather wait a little and have it right.'] },
  daySaved: { p: ['Eleven people are asleep in sickbay tonight, and tomorrow they will wake up. Remember that when a day is long.'] },
  helpNobody: { p: ['Everyone is busy. Take a bit longer over it, then.'] },
  more: { p: ['Thank you for saying so now and not afterwards. Take a little longer.'] },
  noMore: { p: ['I gave you more time already. Do what you can.'] },
  left: { p: ['You have {time} left.', '{Time} to go. You will be fine.'] },
  overRace: { p: ['There is no time left. Get it done, now.'] },
  over: { p: ['You are over time, but I would rather have it done. Go on.'] },
  gaveUp: { p: ['Better to hear it now. I will give it to someone else.', 'All right. Someone else will finish it. Thank you for telling me.'] },
  call: { p: ['I am still waiting on this one: {job}. Do you need a hand?', 'Time is up on this one: {job}. Finish it if you are close.'] },
  lost: { p: ['I had to give that one to {who}. Talk to me before it gets that far.', 'It could not wait any longer, so it went to {who}. Call me sooner next time.'] },
  proper: { p: ['That was done properly. Thank you.', 'Good work. I can see you took your time over it.', 'That is just how it should be. Thank you.'], T: ['Good work.', 'Done right. Good.', 'No complaints.'], W: ['Lovely work. Thank you!', 'Oh, that is good. Thank you!', 'Look at that. I could not have done it better!'] },
  rushed: { p: ['It is done, but it was rushed. Take the time you need.', 'That will hold for now. Slower next time.', 'It works. It could be neater, and I think you know where.'], T: ['Rushed. Slower next time.', 'It will do. Only just.'], W: ['Thank you! A little slower next time, though. Nobody is chasing you.', 'That will hold. Take your time over the next one, all right?'] },
  late: { p: ['Done, and a little late. Call me sooner next time.', 'You got there in the end. Next time, tell me when it takes longer.'] },
  rescueLost: { p: ['We lost one of them. They could not wait any longer.'] },
  rescueLostToo: { p: ['We have lost another one.'] },
  rescueNext: { p: ['Six are through, five to go. Next one.'] },
  hurry: { p: ['They are getting weaker. Run, please.'] },
  tooLate: { p: ['One of the pods has gone quiet. Do not stop now.'] },
  noTime: { p: ['There is no more time. I cannot give you what they do not have.'] },
  rescueLast: { p: ['That was the last one.'] },
  rescueLate: { p: ['That was close. They are still with us.'] },
  rescueRushed: { p: ['That will do. Thank you.'] },
  rescueGone: { p: ['I sent {who}. It was too late for two of them.'] },
  rescueGoneToo: { p: ['I sent {who}. They were too late as well.'] },
  rescueGiveUp: { p: ['Then somebody else has to run. We will not be in time for all of them.'] },
  rescueSent: { p: ['I sent {who} in your place, and they got there. Call me sooner next time.'] },
  rescueLeft: { p: ['{Time}. Be quick, please.'] },
  dayFaked: { p: ['I signed your sheet before I knew. I will not do that again.'] },
  dayCaught: { p: ['You signed for something you did not do. We will talk about that.'] },
  howLoss: { p: ['It was a hard day for all of us. Ask me again tomorrow.'] },
  dayLoss: { p: ['It was a hard day. You are not the only one who will lie awake.'] },
  dayFound: { p: ['I should be angry about that cable. Ask me again when I have finished being glad.'] },
  next: { p: ['Give me a moment, I am looking at what is left.', 'Nothing just now. I will call you when there is something.'] },
  woke: { p: ['The doctor told me what happened. I am glad you are still with us. Take it slowly.', 'I heard you had a close call. Sit down for a minute. I mean that.'], T: ['You are alive. Good. Stay that way.'], W: ['You gave us all a fright! Sit down for a minute, please. The work will keep.'] },
  off: { p: ['That is everything for today. Go and eat something, and see some people.', 'You are off duty. The evening is yours.', 'We are finished for today. The rest can wait until morning.', 'That was the last one. Put your feet up.'], T: ['Done for today. Go.', 'That was the last one. Get some rest.', 'Enough for one day. Off you go.'], W: ['That is all for today, and well done. Go and enjoy the evening!', 'And that was the last one! Go and find somebody to have supper with.', 'All done! Off with you, before I think of something else.'] },
  good: { p: ['You do what you say you will. Keep that up and people notice.', 'I do not have to check your work. That is the best thing I can say about anybody.', 'Good. I would tell you if it were not.'], W: ['Honestly? I am glad they sent you to me.', 'You make my day easier. I mean that.', 'Very well. I have been telling people about you.'] },
  fair: { p: ['You are doing all right. Fewer rushed jobs and I have no complaints.', 'Not bad. You can do better, and I think you know it.', 'Some of it was good. I would like all of it to be.'] },
  poor: { p: ['I need to be able to rely on you. Right now I cannot. That can change.', 'I have had to check your work, and I do not like doing that. Show me I can stop.'] },
};
const styleOf = (p) => { const t = p?.tags || []; return t.some(x => /terse|gruff|deadpan/.test(x)) ? 'T' : t.some(x => /cheerful|warm|casual|rambling/.test(x)) ? 'W' : 'p'; };


export class CareerDuty extends RoamDuty {
  constructor(o) {
    super(o); this.career = true; this.file = o.file; this.walk = o.walk || (() => 60); this.shift = 'report'; this.order_ = null; this.wait = 0; this.nudges = 0; this.given = 0; this.swaps = 0; this.extra = 0; this.points = 0; this.did = []; this.met = []; this.refused = ''; this.working = false; this.n0 = 0; this.said = {}; const ep = nextEpisode(o.file); this.ep = ep ? makeEpisode(ep, this) : null;
    for (const [k, v] of Object.entries(o.file?.trust || {})) this.trustMap.set(+k, v);
    this.on((ev) => { if (ev.type === 'witness') { if (this.seen_ === ev.loop) return; this.seen_ = ev.loop; }   // once a job, however many saw it
      if (ev.type === 'audit' || ev.type === 'witness') {
        const id = this.loops.find(l => l.label === ev.label)?.id, tale = this.ep && [this.ep.part.work, ...this.ep.part.fix].find(r => r[0] === id)?.[1], name = tale || ev.label, d = this.did.find(d => d.how === 'faked' && d.label === name);   // under the name you knew it by
        if (d) d.how = 'signed'; this._mark(POINTS.caught, name ? `Logged without doing it: ${name}` : ev.text, 'caught'); } });
    this.wait = this._reportTime();
  }
  // ---- who and where
  get boss() { const P = this.roster.people; let p = this.player, g = 0; while (p && p.reportsTo != null && g++ < 12) { p = P[p.reportsTo]; if (LIVE(p) && p !== this.player) return p; } return P.find(x => LIVE(x) && x !== this.player && x.rank > this.player.rank) || null; }
  /** where your boss waits for you when the day begins: the room you do most of your work in */
  get meetRoom() { const n = {}; for (const o of this.own()) n[o.room] = (n[o.room] || 0) + 1; return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'mess'; }
  get order() { return this.order_; }
  /** you have worked a day here: someone who joined a voyage under way has not */
  get known() { return !!this.file?.record?.some(r => /jobs done/.test(r.text)); }
  _reportTime() { return this.walk(this.meetRoom) * 2 + 90; }
  _where(room) { return inThe(this.placeOf?.(room) || room); }
  line(key, x = {}) {
    const L = LINES[key], st = styleOf(this.boss), list = L[st] || L.p, o = this.order_, time = x.time ?? (o ? sayTime(Math.max(0, o.state === 'asked' ? o.limit : o.left)) : ''), where = x.where ?? (o ? this._where(o.room) : ''), up = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    let i = hash('line', key, this.file?.crewSeed || 1) + (this.file?.day || 1); if (key in this.said) i = this.said[key] + 1 + hash('line', key, this.seed, this.n0++) % Math.max(1, list.length - 1); this.said[key] = i %= list.length;   // the first of a day follows on from yesterday's, and nothing is said twice running
    return list[i].replace(/\{(\w+)\}/g, (_, k) => ({ job: x.job ?? o?.label ?? '', where, Where: up(where), time, Time: up(time), who: x.who || '', why: x.why || '' })[k] ?? '');
  }
  _tell(what, text, o = {}) { this.emit({ type: 'career', what, text, person: this.boss, ...o }); return text; }
  _mark(points, label, how, room = null, late = false) { this.points += points; this.did.push({ label, room, how, points, ...(late && { late }) }); if (this.did.length > 40) this.did.shift(); this.emit({ type: 'career', what: 'points', points, label, how }); }

  // ---- the day
  /** you found your boss, or called them: the day begins. late: they gave up waiting */
  report(id, honest) { return id === undefined ? this._begin(false) : super.report(id, honest); }
  _begin(tardy) {
    if (this.shift !== 'report') return null; this.shift = 'duty'; this.wait = 6; if (tardy) this._mark(POINTS.tardy, 'Did not report in', 'late');
    const text = tardy ? `${this.line('tardy')}${!this.ep && this._after() ? ` ${this._after()}` : ''}${this.ep ? ` ${this.ep.s.fresh ? `Crewman ${this.ep.wrong}, is it? ` : ''}${this.ep.intro}` : ''}` : this.ep ? this.ep.welcome : [this._after() && this.nudges ? this.line('waited') : '', this._after()].filter(Boolean).join(' ') || this.line(this.known ? (this.nudges ? 'waited' : 'morning') : 'welcome'); this.emit({ type: 'career', what: 'reported', tardy }); return text;
  }
  /** what your boss says about yesterday's story, or '' */
  _after() { return this.known && !this.ep ? bossMorning(this.file, this.player.family, this.boss, this.roster.people.some(p => p.billet === 'co' && LIVE(p))) : ''; }
  /** what your boss could ask of you now: your own post's jobs that can be done safely, fewest repeats first, then where the ship needs it most */
  candidates() {
    const seen = {}; for (const d of this.did) seen[d.label] = (seen[d.label] || 0) + 1; for (const l of [this.last_, this.refused]) if (l) seen[l] = (seen[l] || 0) + 1; const lastRoom = this.did[this.did.length - 1]?.room;
    const k = (o) => (seen[o.label] || 0) * 10 + (o.room === lastRoom ? 1 : 0) - (o.kind === 'task' ? 1.5 : 0) - Math.min(2, this.ledger[o.sys] || 0) + hash01('order', this.seed, this.given, o.label) * 2;
    return [...this._tasks().filter(o => o.src.billet === this.player.billet), ...this.own()].filter(o => o.room !== 'any' && !this.unsafe?.(o.room)).map(o => [k(o), o]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  _give() {
    const st = this.ep?.next(); if (st && !st.any) return this._giveStory(st);
    const all = this.candidates(), o = (st && all.find(x => x.kind === 'task' || !this.ep.rounds.includes(x.src.id))) || all[0]; if (!o) { this.wait = 20; return null; } const urgent = (this.ledger[o.sys] || 0) > 2 || (this.phaseIndex || 0) >= 3;
    this.order_ = { offer: o, kind: o.kind, key: o.kind === 'task' ? o.src.task : o.src.id, billet: o.src.billet, label: o.label, room: o.room, state: 'asked', asked: 0, urgent, limit: timeFor(this.walk(o.room), 45, urgent), left: 0, called: false, helped: false, more: false };
    this.given++; this.last_ = o.label; return this._tell('order', this.line(urgent ? 'urgent' : 'order'), { order: this.order_ });
  }
  /** an order out of the story (js/episode.js): a round of your own post under another name, or a place to be */
  _giveStory(st) {
    if (st.place && this.unsafe?.(st.place)) { this.wait = 15; return null; }   // nobody is sent where it is deadly
    let o = st.place ? null : this._loops().find(x => x.src.billet === this.player.billet && x.src.id === st.loop && !this.unsafe?.(x.room)); if (!st.place && !o) o = this.candidates()[0]; if (!st.place && !o) { this.wait = 20; return null; }
    const room = st.place || o.room; this.order_ = { offer: o, kind: st.place ? 'place' : o.kind, key: st.place ? 'place' : o.kind === 'task' ? o.src.task : o.src.id, billet: o?.src.billet || '', label: st.label, room, state: 'asked', asked: 0, urgent: !!st.urgent, limit: st.race ? raceFor(this.walk(room)) : timeFor(this.walk(room), st.place ? 20 : 45, !!st.urgent), left: 0, called: false, helped: false, more: false };
    this.given++; return this._tell('order', `${st.say} ${this.line(st.urgent ? 'storyRush' : 'story')}`, { order: this.order_ });
  }
  /** you settled the story order yourself, with a choice instead of a job */
  storyDone() { this.order_ = null; if (this.helper) { this.sim?.release?.(this.helper, 1); this.helper = null; } this.emit({ type: 'career', what: 'settled' }); }
  _take() { const o = this.order_; if (this.busy) this.cancel(); if (this.picked) this.drop(); o.state = 'active'; o.left = o.limit; this._hold(); this.emit({ type: 'career', what: 'taken', order: o }); }
  /** the job is really in your hands (after a load, or when a walk-off let go of it) */
  _hold() { const o = this.order_; if (!o || o.state !== 'active' || this.picked) return this.picked; if (o.kind === 'place') return true; const k = o.offer && super.pick(o.offer); if (k && o.label !== (k.label || k.task)) k.tale = o.label; if (!k) { this.order_ = null; this.wait = NEXT_IN; } return k; }
  _close(how, points, who = null, row = how) { const o = this.order_; this.order_ = null; this._mark(points, o.label, row, o.room, o.called && !['lost', 'gave up'].includes(how)); this.wait = NEXT_IN; if (this.helper) { this.sim?.release?.(this.helper, 1); this.helper = null; } this.emit({ type: 'career', what: 'closed', how, order: o, who }); this.ep?.closed(how, o.called); }
  _done(q, caught = false) {
    const o = this.order_; if (!o || o.state !== 'active') { if (q === 'proper' && ++this.extra <= CAP.extra) this._mark(POINTS.extra, 'Extra work', 'extra'); return; }
    const late = o.called, fix = this.ep?.s.stage === 'fix', key = caught ? 'poor' : fix ? this._rescueWord(q, late) : q === 'proper' || q === 'faked' ? (late ? 'late' : 'proper') : 'rushed', words = (key === 'proper' && q === 'proper' && this.ep?.result) || this.line(key), points = (caught ? 0 : POINTS[q] ?? 0) * (this.ep ? 2 : 1) + (late ? POINTS.late : 0); this._close(q, points, null, caught ? 'not done' : q); const b = this.boss; if (b && !caught) this._bump(b, q === 'rushed' ? 0.005 : late ? 0.01 : 0.03);
    this._tell('done', words, { how: q, points }); this._maybeOff();
  }
  /** what your boss says to a rescue job, asked before it is closed: never ordinary praise beside a death, and nothing long before the closing words */
  _rescueWord(q, late) {
    const E = this.ep.s; if (late && this._racing) return E.saved < 11 ? 'rescueLostToo' : 'rescueLost';
    if (q === 'faked') return E.saved < 11 ? 'rescueLostToo' : 'rescueLost';   // it costs a life (js/episode.js closed): no thanks beside that
    return q === 'rushed' ? 'rescueRushed' : late && E.saved === 11 ? 'rescueLate' : E.n ? 'rescueLast' : 'rescueNext';
  }
  /** the pods are on battery: whoever comes late loses somebody */
  get _racing() { return !!this.ep?.racing; }
  _maybeOff() { if (this.ep) { if (this.ep.off && this.shift === 'duty') { this.shift = 'off'; this.wait = 0; this._tell('off', this.ep.offLine); } return; } if (this.given >= ORDERS && this.shift === 'duty') { this.shift = 'off'; this.wait = 0; this._tell('off', this.line('off')); } }
  /** orders come one at a time: while one is in hand nothing else is taken on */
  pick(o) { if (this.order_?.state === 'active') return null; return super.pick(o); }
  doTask(id, q = 'proper') { const r = super.doTask(id, q); if (r.ok) this._done(q); return r; }
  _finish(l, q, opt = {}, by = null) { const mine = !by && this.picked === l, r = super._finish(l, q, opt, by); if (mine && q !== 'skipped') this._done(q, q === 'faked' && this.seen_ === l.id); return r; }
  /** you talked to someone: the first time counts */
  meet(p) { if (!p || p === this.player || this.met.includes(p.id) || this.file?.met?.includes(p.id)) return false; this.met.push(p.id); if (this.met.length <= CAP.met) this._mark(POINTS.met, `Met ${p.short}`, 'met'); return true; }

  tick(dt) {
    if (this.ep?.s.card) { if (this.busy) this._work(dt); return; }   // a scene is waiting to be shown: the day waits with it, but the job in your hands runs out first
    super.tick(dt); this.ep?.tick(dt); const o = this.order_;
    if (this.shift === 'report') { if ((this.wait -= dt) > 0) return; if (this.nudges++ < 1) { this.wait = this._reportTime() * 0.7; this._tell('nudge', this.line('nudge')); } else this._tell('tardy', this._begin(true)); return; }
    if (o) {
      if (o.state === 'asked') { if (this.working || this.busy) return; if ((o.asked += dt) >= ANSWER_IN) { this._take(); this._tell('silence', this.line('silence')); } return; }
      if (!this._hold()) return; if (this.working || this.busy || this.unsafe?.(o.room)) return;   // the clock stands still while your hands are on it, or while going there would kill you
      if ((o.left -= dt) > 0) { if (this._racing && !o.called && !o.warned && o.left < 20) { o.warned = true; this._tell('call', this.line('hurry')); } return; }
      if (!o.called) { o.called = true; o.left = this._racing ? 25 : Math.max(60, o.limit * 0.5); this._tell('call', this.line(this._racing ? 'tooLate' : 'call')); return; }
      const sent = this._racing ? (this.ep.s.saved < 11 ? 'rescueGoneToo' : 'rescueGone') : this.ep?.s.stage === 'fix' ? 'rescueSent' : 'lost', who = this._someone(o.room); this.drop(); if (o.offer) this.crew.covered?.(o.offer.src); this._close('lost', POINTS.lost, who); const b = this.boss; if (b) this._bump(b, -0.04); this._tell('lost', this.line(sent, { who: who?.short || 'someone else' })); this._maybeOff(); return;
    }
    if (this.shift === 'duty' && !this.working && !this.busy && (this.wait -= dt) <= 0) {   // never in the middle of something
      if (this.ep ? this.ep.off : this.given >= ORDERS) this._maybeOff(); else this._give(); }
  }
  _someone(room) { const pool = this.roster.people.filter(p => LIVE(p) && p !== this.player && p !== this.boss && p.dept === this.player.dept && p.rank <= 2 && !/sleep|bunk/.test(this.sim?.where?.(p)?.activity || '') && !(this.sim?.overrideOf?.(p)?.prio > 0.5)); return pool.sort((a, b) => (this.sim?.estimate?.(a, room) ?? 99) - (this.sim?.estimate?.(b, room) ?? 99))[0] || null; }

  /** the talk screen (js/talk.js): what this person and you have to settle, if anything */
  choicesFor(p) { const l = this.ep?.choicesFor(p) || []; return l.length ? l : p === this.boss ? this.choices() : []; }
  answerTo(p, id) { return this.ep?.choicesFor(p).some(c => c.id === id) ? this.ep.answer(p, id) : this.answer(id); }
  /** small talk about the story on board, today's or yesterday's; '' when there is none */
  newsFrom(p) { return this.ep ? (p !== this.boss && p.id % 3 === 0 && ['work', 'evening'].includes(this.ep.s.stage) && this._before(p)) || this.ep.talk(p) : (p.id % 3 && dayAfter(this.file, p, p === this.boss || p.billet === 'co', p === bunkOf(this)) && !this.known ? '' : this._before(p)) || dayAfter(this.file, p, p === this.boss || p.billet === 'co', p === bunkOf(this)); }
  /** your first day in the place of somebody who died: the crew knew them */
  _before(p) {
    const l = this.file?.lost?.[this.file.lost.length - 1]; if (!l?.name || this.known || this.file.day !== l.day + 1) return '';
    return [`You came aboard for ${l.name}, did you not? We are all a little quiet today. It is not about you.`, `${l.name} had your locker before you. I still expect to see them come round the corner.`, `Look after yourself, will you? We lost ${l.name} only yesterday.`][Math.floor(p.id / 3) % 3];
  }
  /** the first words, once a day, of someone you got to know on an earlier day; '' for anybody else (your boss has lines of their own) */
  hello(p) {
    const n = this.player?.family; if (!n || p === this.boss || this.met.includes(p.id) || !this.file?.met?.includes(p.id) || (this.hi ||= new Set()).has(p.id)) return ''; this.hi.add(p.id); const t = this.trust(p); if (t < 0.45) return '';
    const l = t > 0.6 ? [`${n}! Good to see you again.`, `There you are, ${n}. I was wondering how you were.`, `Hello, ${n}! Come to keep me company?`] : [`Hello again, ${n}.`, `${n}, was it not? Good to see you.`, `Oh, hello, ${n}. Settling in?`]; return l[(p.id + (this.file.day || 1)) % l.length];
  }
  // ---- what you can say to your boss, and what they say back
  choices() {
    const o = this.order_, c = (id, icon, label, desc, you) => ({ id, icon, label, desc, you });
    if (this.shift === 'report') return [c('report', 'check', 'Report in', 'Say you are here and ready', this.known ? 'Reporting for duty.' : 'Reporting for duty. It is my first day.')];
    if (o?.state === 'asked') return [c('ack', 'do', 'On my way', 'Take the job', 'Understood. I am on my way.'), ...(this.ep && this.ep.s.stage === 'work' && this.ep.s.n === 0 && this.ep.s.fresh && !this.ep.s.named ? [c('name', 'person', `It is ${this.player.family}`, 'They got your name wrong', `It is ${this.player.family}, actually.`)] : []), c('what', 'ask', 'What is it?', 'Ask what the job involves', 'What does that involve?'), c('help', 'hand', 'I need help', 'Ask for a second pair of hands', 'Could someone give me a hand with that?'), c('no', 'skip', 'I cannot', 'They may insist', this.unsafe?.(o.room) ? 'It is not safe in there right now.' : this.hurt ? 'I am hurt. I do not think I should.' : 'I would rather not do that one.')];
    if (o) return [c('left', 'clock', 'How long?', 'Ask how much time is left', 'How long have I got?'), ...(o.helped ? [] : [c('help', 'hand', 'I need help', 'Ask for a second pair of hands', 'I could use a hand with this.')]), c('more', 'clock', 'More time', 'Say you will be late', 'I am going to need a bit longer.'), c('giveup', 'skip', 'Hand it back', 'Tell them you cannot finish', 'I cannot get this one done.')];
    if (this.shift === 'duty') return [c('next', 'duty', 'What is next?', 'Ask for the next job', 'That is done. What is next?'), c('how', 'ask', 'How am I doing?', 'Ask what they think', 'How am I doing, honestly?')];
    return [c('how', 'ask', 'How am I doing?', 'Ask what they think', 'How am I doing, honestly?')];
  }
  get hurt() { return (this.health ?? 100) < 50; }
  answer(id) {
    const o = this.order_, b = this.boss, R = (text, gesture = 'nod', x = {}) => ({ text, gesture, ...x }); if (!this.choices().some(c => c.id === id)) return R('Hm?', 'head_tilt');
    if (id === 'report') { const w = this._begin(false); this.order_ = null; const next = this._quietly(() => this._give()); return R(next ? `${w} ${next}` : w, 'small_smile'); }
    if (id === 'name') { this.ep.s.named = true; o.asked = 0; return R(`The roster says ${this.ep.wrong}. I will have it looked at. Now, about that job. ${this.line('story')}`, 'shrug'); }
    if (id === 'ack') { this._take(); return R(this.line('ack'), 'nod', { go: true }); }
    if (id === 'what') { o.asked = 0; const why = o.offer?.src.neglect ? `If nobody does it: ${o.offer.src.neglect.replace(/\.?$/, '.').replace(/^./, c => c.toLowerCase())} ` : ''; return R(this.line('what', { why }), 'talk_emphasis'); }
    if (id === 'help') { const race = this._racing; o.helped = true; if (!race) { o.limit = Math.round(o.limit * 1.4); o.left += o.state === 'active' ? o.limit * 0.3 : 0; } const p = this.helper = this._someone(o.room); if (p) this.sim?.redirect?.(p, o.room, 'door', 300, 'helping', { prio: 1 }); if (o.state === 'asked') this._take(); return R(p ? this.line(race ? 'helpRace' : 'help', { who: p.short }) : this.line(race ? 'helpRaceNobody' : 'helpNobody'), 'nod', { go: true }); }
    if (id === 'no') {
      const unsafe = this.unsafe?.(o.room), hurt = this.hurt; if (hurt && !unsafe && this._racing) { this._close('gave up', 0); this.wait = 4; return R(this.line('hurtRush'), 'nod'); } if (unsafe || hurt) { this.order_ = null; this.given--; this.wait = hurt ? 60 : NEXT_IN; return R(this.line(unsafe ? 'unsafe' : 'hurt'), 'nod'); }
      if (!this.ep && this.trust(b) > 0.3 && this.swaps++ < 1) { this.refused = o.label; this.order_ = null; this.given--; this.wait = 5; this._bump(b, -0.02); return R(this.line('ownSwap'), 'shrug'); }
      o.asked = 0; this._bump(b, -0.02); return R(this.line(this.swaps ? 'noMoreSwaps' : 'noSwap'), 'shake_head');
    }
    if (id === 'left') return R(o.called ? this.line(this._racing ? 'overRace' : 'over') : this.line(this.ep && ['trouble', 'fix'].includes(this.ep.s.stage) ? 'rescueLeft' : 'left'));
    if (id === 'more') { if (this._racing) return R(this.line('noTime'), 'shake_head'); if (o.more) return R(this.line('noMore'), 'shake_head'); o.more = true; o.left = Math.max(0, o.left) + Math.max(60, o.limit * 0.5); return R(this.line('more')); }
    if (id === 'giveup') { const fix = this.ep?.s.stage === 'fix', w = this.line(this._racing ? 'rescueGiveUp' : 'gaveUp'); this.drop(); this._close('gave up', POINTS.gaveUp); this._bump(b, -0.01); if (fix) this.wait = 4; else this._maybeOff(); return R(w, 'nod'); }   // in the rescue the closing words come after this answer (tick)
    if (id === 'next') { if (this.ep?.s.card) return R(this.line('next'), 'talk_emphasis'); if (this.ep?.off) { this._quietly(() => this._maybeOff()); return R(this.ep.offLine, 'talk_emphasis'); } if (!this.ep && this.given >= ORDERS) { this.shift = 'off'; this.wait = 0; return R(this._quietly(() => this._tell('off', this.line('off'))), 'talk_emphasis'); }   /* the last job went to someone else while you lay in sickbay: that was the day */ const w = this._quietly(() => this._give()); return R(w || this.line('next'), 'talk_emphasis'); }
    if (['fix', 'close', 'done'].includes(this.ep?.s.stage) && this.ep.s.saved < 11) return R(this.line('howLoss'), 'talk_emphasis');
    const bad = this.did.filter(d => ['rushed', 'lost', 'caught', 'late'].includes(d.how)).length, t = this.trust(b); return R(this.line(t > 0.55 && bad < 2 ? 'good' : t < 0.35 || bad > 3 ? 'poor' : 'fair'), t > 0.55 ? 'small_smile' : 'talk_emphasis');
  }
  /** they are talking to you already: the order is part of the reply, not a call on top of it */
  _quietly(fn) { this.quiet = true; try { return fn(); } finally { this.quiet = false; } }
  emit(ev) { super.emit(this.quiet && ev.type === 'career' ? { ...ev, inPerson: true } : ev); }

  // ---- the end of the day
  review() {
    if (this.ep?.s.stage === 'done' && this.ep.s.faked) for (const d of this.did) if (['faked', 'signed'].includes(d.how) && this.ep.part.fix.some(x => x[1] === d.label)) { this.points -= d.points; d.points = 0; d.how = 'signed'; }   // a rescue job nobody did: your boss knows by tonight
    const jobs = this.did.filter(d => ['proper', 'rushed', 'faked', 'signed', 'not done', 'lost', 'gave up'].includes(d.how)), good = jobs.filter(d => d.how === 'proper' || d.how === 'faked').length, whole = this.shift === 'off' && (!this.ep || this.ep.s.stage === 'done'), total = this.points + (whole ? POINTS.day : 0);
    const n = (k) => jobs.filter(d => d.how === k).length, E = this.ep?.s.stage === 'done' ? this.ep.s : null, tale = !E ? '' : E.faked ? (this.did.some(d => d.how === 'not done') ? 'dayCaught' : 'dayFaked') : E.saved < 11 ? 'dayLoss' : E.found ? 'dayFound' : '';
    return { day: this.file?.day || 1, boss: this.boss, words: this.line(tale || (this.did.some(d => d.how === 'caught') || n('lost') > 1 ? 'poor' : n('gave up') > 1 || (!good && jobs.length && !n('rushed')) ? 'dayBack' : E ? 'daySaved' : !good && jobs.length ? 'dayRushed' : good >= jobs.length - 1 && !n('rushed') ? 'good' : 'fair')), jobs, met: this.met.map(i => this.roster.people[i]).filter(Boolean), whole, points: total, dayBonus: whole ? POINTS.day : 0, rows: this.did.slice() };
  }
  /** into the file: points, the record, who you know. The next day starts fresh */
  turnIn(rnd = Math.random) {
    const f = this.file, r = this.review(), was = f.points; f.points = Math.max(0, f.points + r.points); this.keep(); const n = (k) => r.jobs.filter(d => d.how === k).length;
    note(f, `${n('proper') + n('faked')} of ${r.jobs.length} jobs done well${n('lost') ? `, ${n('lost')} given away` : ''}${r.met.length ? `, met ${r.met.length}` : ''}.`, f.points - was); if (this.ep?.s.stage === 'done') { note(f, this.ep.note); this.ep._told(); } f.day++; f.runSeed = newSeed(rnd); f.snap = null; return { ...r, total: f.points, change: f.points - was, floor: f.points - was - r.points };
  }
  /** what lasts longer than a day */
  keep() { const f = this.file; f.trust = Object.fromEntries([...this.trustMap].map(([k, v]) => [k, Math.round(v * 1000) / 1000])); f.met = [...new Set([...f.met, ...this.met])]; f.gone = this.roster.people.filter(p => !LIVE(p) && p !== this.player).map(p => p.id); return f; }

  // ---- saving, at any moment
  toJSON() {
    const o = this.order_, c = this.crew, key = (t) => t.billet + '|' + t.task;
    return { t: this.t, shift: this.shift, wait: this.wait, nudges: this.nudges, given: this.given, swaps: this.swaps, extra: this.extra, points: this.points, did: this.did, met: this.met, refused: this.refused, ep: this.ep?.toJSON() || null, stats: { ...this.stats }, score: this.score, maxScore: this.maxScore,
      order: o ? { kind: o.kind, key: o.key, billet: o.billet, label: o.label, room: o.room, state: o.state, left: o.left, limit: o.limit, asked: o.asked, urgent: o.urgent, called: o.called, helped: o.helped, more: o.more, warned: !!o.warned } : null, helper: this.helper?.id ?? null,
      own: this.picked && o?.state !== 'active' ? { kind: this.picked.task ? 'task' : 'round', billet: this.picked.src.billet, key: this.picked.src.task || this.picked.src.id } : null,   // work you picked up yourself
      crew: { t: c.t, mission: c.mission, done: c.tasks.filter(t => t.state === 'done').map(key), breakLeft: c.breakLeft, half: c.half, ledger: { ...c.ledger }, stats: { ...c.stats } } };
  }
  restore(d) {
    if (!d) return this; const c = this.crew, k = d.crew; Object.assign(this, { t: d.t, shift: d.shift, wait: d.wait, nudges: d.nudges, given: d.given, swaps: d.swaps, extra: d.extra, points: d.points, did: d.did.map(x => ({ ...x })), met: d.met.slice(), refused: d.refused || '', ep: d.ep ? makeEpisode(d.ep.id, this, { ...d.ep }) : null, score: d.score, maxScore: d.maxScore }); Object.assign(this.stats, d.stats);
    if (k.mission && k.mission !== c.mission) { c.startMission(k.mission); this.mission = k.mission; } const done = new Set(k.done); for (const t of c.tasks) { if (done.has(t.billet + '|' + t.task)) t.state = 'done'; }
    c.t = k.t; for (const l of c.rounds.values()) for (const r of l) r.next += k.t; c.ledger = { ...k.ledger }; Object.assign(c.stats, k.stats); c.breakLeft = k.breakLeft; c.half = k.half;
    const o = d.order; this.order_ = null; this.picked = null; if (o?.kind === 'place') this.order_ = { ...o, offer: null }; else if (o) { const offer = (o.kind === 'task' ? this._tasks() : this._loops()).find(x => x.src.billet === o.billet && (o.kind === 'task' ? x.src.task : x.src.id) === o.key); if (offer) { this.order_ = { ...o, offer }; this._hold(); } else { this.wait = NEXT_IN; if (o.state) this.given = Math.max(0, this.given - 1); } }
    if (this.order_ && d.helper != null && LIVE(this.roster.people[d.helper])) { this.helper = this.roster.people[d.helper]; this.sim?.redirect?.(this.helper, this.order_.room, 'door', 300, 'helping', { prio: 1 }); }
    if (d.own && this.order_?.state !== 'active') { const w = d.own, mine = (w.kind === 'task' ? this._tasks() : this._loops()).find(x => x.src.billet === w.billet && (w.kind === 'task' ? x.src.task : x.src.id) === w.key); if (mine) super.pick(mine); }
    return this;
  }
}
