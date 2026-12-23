// Everyday fittings on decks 2 to 4 (Systems Nominal): the things on the ship that are not a station panel or a
// container but still do something when you press E at them. A bunk lets you rest, a treadmill works you out, a washer
// runs a cycle, the galley range cooks you a meal, a sink washes your hands, a lab bench analyses what you carry.
// Station-like fittings (transporter, security desk, bay control, holo-emitter, replicator, airlock, computer core,
// biobeds) open panels instead (js/panels.js); lockers, drawers and crates are containers (js/stowage.js).
//
// Plain data: FIXTURES[kind] = { verb (the [E] prompt), run(ctx, room) -> { text, cls } }. ctx is what the game lends
// (main.js fixtureCtx): carry / setCarry, heal, rest, say, cycles (per-fitting timers), t (game seconds). Node tests run
// every entry with a stub ctx (tools/test.mjs section 'fixtures').

const meal = (ctx, name, item) => { if (ctx.carry()) return { text: `Your hands are full (${ctx.carry().name}).`, cls: 'warn' }; ctx.setCarry({ name, real: name, item, own: /glass|cup/.test(item) ? 'Drink' : 'Eat' }); return { text: `You take a ${name}. [G] put it down, or hand it to someone.`, cls: 'good' }; };
// a machine that runs for a while: start it, and it tells you when it is done (cycles are kept by fitting)
const cycle = (what, secs, doneText) => (ctx, room, key) => {
  const c = ctx.cycles, now = ctx.t(), end = c.get(key);
  if (end && end > now) return { text: `The ${what} is running: ${Math.ceil(end - now)} s left.`, cls: 'comp' };
  c.set(key, now + secs); ctx.later?.(secs, () => ctx.say(doneText, 'comp')); return { text: `You start the ${what}. ${secs} s.`, cls: 'good' };
};
const ANALYSE = (ctx) => { const c = ctx.carry(); return c ? { text: `Analysis of the ${c.name}: ${/coffee|meal|tray|synthehol|drink/i.test(c.name) ? 'organic, safe to eat or drink' : /sample|culture|specimen|vial/i.test(c.name) ? 'biological: logged for the science officer' : 'standard ship issue, no anomalies'}.`, cls: 'comp' } : { text: 'The analyser waits for a sample. Carry something to it.', cls: 'comp' }; };

export const FIXTURES = {
  // rest and exercise
  bunk: { verb: 'Lie down', run: (ctx) => { ctx.rest(1); return { text: 'You lie down for a few minutes. Stamina restored.', cls: 'good' }; } },
  platform_bed: { verb: 'Lie down', run: (ctx) => { ctx.rest(1); return { text: 'You stretch out on the bed. Stamina restored.', cls: 'good' }; } },
  sofa: { verb: 'Sit down', run: (ctx) => { ctx.rest(0.5); return { text: 'You sink into the sofa for a moment. Stamina restored.', cls: 'good' }; } },
  bench: { verb: 'Sit down', run: (ctx) => { ctx.rest(0.3); return { text: 'You sit and catch your breath.', cls: 'good' }; } },
  treadmill: { verb: 'Run a mile', run: (ctx) => { ctx.rest(-0.3); return { text: 'You run a mile on the treadmill. Good for you, hard on the legs.', cls: 'good' }; } },
  dumbbell_rack: { verb: 'Lift weights', run: (ctx) => { ctx.rest(-0.3); return { text: 'You do three sets. Your arms burn.', cls: 'good' }; } },
  sparring_set: { verb: 'Spar with the bag', run: (ctx) => { ctx.rest(-0.2); return { text: 'You work the heavy bag. Thud, thud.', cls: 'good' }; } },
  arcade: { verb: 'Play a round', run: (ctx) => ({ text: `Game over. Score ${ctx.score()}. Not a high score.`, cls: 'comp' }) },
  // galley and mess
  range: { verb: 'Cook a meal', run: (ctx) => meal(ctx, 'meal tray, hot', 'tray') },
  servery: { verb: 'Take a meal', run: (ctx) => meal(ctx, 'meal tray', 'tray') },
  table: { verb: 'Sit down', run: (ctx) => { ctx.rest(0.3); return { text: 'You sit at the table for a while.', cls: 'good' }; } },
  bar: { verb: 'Pour a drink', run: (ctx) => meal(ctx, 'glass of synthehol', 'glass') },
  sinkunit: { verb: 'Wash your hands', run: () => ({ text: 'You wash your hands. Warm water, the good soap.', cls: 'good' }) },
  wastebin: { verb: 'Bin what you carry', run: (ctx) => { const c = ctx.carry(); if (!c) return { text: 'The bin is half full. You have nothing to throw away.', cls: 'comp' }; ctx.setCarry(null); return { text: `You bin the ${c.name}.`, cls: 'good' }; } },
  // laundry
  washer: { verb: 'Run the washer', run: cycle('washer', 45, 'The washer finishes its cycle.') },
  dryer: { verb: 'Run the dryer', run: cycle('dryer', 35, 'The dryer buzzes: done.') },
  dishwasher: { verb: 'Run the dishwasher', run: cycle('dishwasher', 30, 'The dishwasher finishes. Clean plates.') },
  // science deck
  labbench: { verb: 'Analyse what you carry', run: ANALYSE },
  spectrometer: { verb: 'Run a spectrum', run: ANALYSE },
  fumehood: { verb: 'Work under the hood', run: (ctx) => ({ text: ctx.carry() ? `You work on the ${ctx.carry().name} under the fume hood. Extraction running.` : 'The extraction fan hums. Nothing in the hood.', cls: 'comp' }) },
  growbed: { verb: 'Tend the grow bed', run: () => ({ text: 'You check the nutrient flow and thin the seedlings. The plants look healthy.', cls: 'good' }) },
  specimen_tank: { verb: 'Check the specimen', run: () => ({ text: 'The specimen drifts in its tank. Temperature and salinity in range.', cls: 'comp' }) },
  nutrient_tanks: { verb: 'Check the levels', run: () => ({ text: 'Nutrient tanks at 72 %. Next top-up in two days.', cls: 'comp' }) },
  feedstock_silo: { verb: 'Check the level', run: () => ({ text: 'Replicator feedstock at 64 %.', cls: 'comp' }) },
  plant: { verb: 'Water the plant', run: () => ({ text: 'You water the plant. It looks grateful.', cls: 'good' }) },
  tree: { verb: 'Touch the bark', run: () => ({ text: 'Real bark, real leaves. The arboretum smells of earth.', cls: 'good' }) },
  lamp: { verb: 'Switch the lamp', run: (ctx, room, key) => { const on = !ctx.cycles.get(key); ctx.cycles.set(key, on ? 1 : 0); return { text: on ? 'Lamp on.' : 'Lamp off.', cls: 'comp' }; } },
  // cargo and shuttle deck
  shuttle: { verb: 'Board the shuttle', run: () => ({ text: 'You sit in the pilot seat. Systems cold, no flight plan filed. You climb back out.', cls: 'comp' }) },
  workpod: { verb: 'Climb into the work pod', run: () => ({ text: 'The work pod is docked and locked for maintenance.', cls: 'comp' }) },
  pallet_loaded: { verb: 'Read the manifest', run: () => ({ text: 'Manifest: research supplies, sample cases and spares, strapped down and signed for.', cls: 'comp' }) },
  fuelbowser: { verb: 'Check the fuel', run: () => ({ text: 'Shuttle fuel bowser: deuterium 81 %, hose stowed, valves shut.', cls: 'comp' }) },
  hoversled: { verb: 'Check the sled', run: () => ({ text: 'The hover sled is parked and powered down. Batteries 90 %.', cls: 'comp' }) },
  stool: { verb: 'Sit down', run: (ctx) => { ctx.rest(0.2); return { text: 'You perch on the stool for a moment.', cls: 'good' }; } },
  lonechair: { verb: 'Sit down', run: (ctx) => { ctx.rest(0.3); return { text: 'You sit down and catch your breath.', cls: 'good' }; } },
  briefing_table: { verb: 'Look over the table', run: () => ({ text: 'The table display shows this watch\'s survey plan and the crew rota.', cls: 'comp' }) },
  folding_table: { verb: 'Look over the table', run: () => ({ text: 'A folding table, set up for the watch. Nothing on it needs you.', cls: 'comp' }) },
  weaponrack: { verb: 'Check the rack', run: () => ({ text: 'Phaser rifles, racked and locked. Security officers only.', cls: 'comp' }) },
  // added with the second ship (USF Fredericton): fittings its rooms put down that had nothing to do yet
  buffertank: { verb: 'Check the buffer', run: () => ({ text: 'Pattern buffer: empty, cycled and ready. Degradation 0.002 %.', cls: 'comp' }) },
  issuecounter: { verb: 'Sign for kit', run: () => ({ text: 'You sign the issue log. The armourer nods: kit is drawn from the rack, not the counter.', cls: 'comp' }) },
  chargerack: { verb: 'Check the chargers', run: () => ({ text: 'Charging rack: six cells, five green, one still charging.', cls: 'comp' }) },
  scan_arch: { verb: 'Walk through', run: () => ({ text: 'The arch chirps green. No weapons, no contraband.', cls: 'good' }) },
  exam_couch: { verb: 'Sit on the couch', run: (ctx) => { ctx.rest(0.3); return { text: 'You sit on the exam couch. The paper crinkles. You feel a little better.', cls: 'good' }; } },
  med_dispenser: { verb: 'Read the stock', run: () => ({ text: 'Medication dispenser: stock in range, nothing expired. Doses need a medic\'s code.', cls: 'comp' }) },
  pool_table: { verb: 'Play a frame', run: () => ({ text: 'You sink three balls and scratch on the fourth.', cls: 'comp' }) },
  card_table: { verb: 'Deal a hand', run: () => ({ text: 'You deal a hand of solitaire. It does not come out.', cls: 'comp' }) },
  exercise_bike: { verb: 'Ride the bike', run: (ctx) => { ctx.rest(-0.25); return { text: 'Ten minutes on the bike. Legs burning, heart up.', cls: 'good' }; } },
  holodesk: { verb: 'Browse programs', run: () => ({ text: 'Holo program list: harbour at dawn, river canoe, rooftop garden, sparring partner. The safeties are on.', cls: 'comp' }) },
  pipes: { verb: 'Check the pipes', run: () => ({ text: 'You put a hand on the pipe. Warm, steady flow, no drips.', cls: 'comp' }) },
  lathe: { verb: 'Check the lathe', run: () => ({ text: 'The lathe is chucked up with a coupling half-turned. Guard down, power off.', cls: 'comp' }) },
  drill_press: { verb: 'Check the drill', run: () => ({ text: 'Drill press: bit sharp, table clean, power off.', cls: 'comp' }) },
  knee_mill: { verb: 'Check the mill', run: () => ({ text: 'The mill is zeroed and locked. A bracket waits in the vice.', cls: 'comp' }) },
  maint_stand: { verb: 'Check the stand', run: () => ({ text: 'Maintenance stand: shuttle thruster panel off, tagged out for inspection.', cls: 'comp' }) },
  pallet: { verb: 'Check the pallet', run: () => ({ text: 'An empty pallet, ready for the next load.', cls: 'comp' }) },
  cargo_pad: { verb: 'Check the pad', run: () => ({ text: 'Cargo transporter pad: clear, locked off from the main transporter.', cls: 'comp' }) },
};
export const fixtureFor = (kind) => FIXTURES[kind] || null;
