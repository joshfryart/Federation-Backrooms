# Hands-on work

Every crew job (all 701) is done with your hands. Press Use at a marked spot, or start a desk job at its station, and the view goes to a close-up of the work with the
tool in your hand. Your finger or the mouse is the hand: drag to sweep, haul, wipe or turn; press to push.

## Rules

- **The motion comes from the real task.** A spill is mopped, a strap is ratcheted, a wheel goes round, a wound gets a bandage wound over and under it.
- **One hand, one idea.** Drag and press is all there is. A yellow ghost finger ("Like this") plays the motion until you have the hang of it, and comes back after 7 idle seconds.
- **No clock.** Real work takes as long as it takes. Three mistakes in a job and it is done, but logged as rushed.
- **The ship keeps running.** Calls and alerts still come in. Back / Esc steps away: at a marked spot what you did stays done; a desk job stays due. Leaving while "Done" shows still counts that step. Pausing (P, Start, the pause button) keeps the job where it was. No other menu opens over a job.

| Input | Move the hand | Grip / press | Step away |
|---|---|---|---|
| Phone | finger | touch | yellow Back |
| Mouse | move | left button | Esc, "Step away" |
| Keys | arrows or WASD (a tap nudges; Shift: slow) | E, Space or Enter | Esc |
| Gamepad | left stick or d-pad | A, X or RT | B |

## Files

| File | What |
|---|---|
| `js/hands/acts.js` | The motions as pure state machines (no DOM, no three.js): `tick(dt, { x, y, down })`, `prog`, `done`, `faults`, `note`, `auto()` (a good worker's hand, used by the ghost finger and the tests) |
| `js/hands/views.js` | What each motion looks like: surface, thing worked on, tool, hands |
| `js/hands/stage.js` | The close-up's own small scene, camera and lights, drawn instead of the deck while you work (so it is cheaper than the deck) |
| `js/hands/plan.js`, `plan-desk.js` | Recipes (a motion plus its parameters) and one line per job id: the steps at each site |
| `js/hands/run.js` | `handsRun`: a job as a list of sites and steps, with the interface `js/worksite-ui.js` already used |
| `js/hands/ui.js` | The full-screen layer: finger, mouse, keys, pad, sounds, vibration, ghost finger. `start()` for a site, `desk()` for a console job |

## Broken ship systems

At broken hardware, Use opens the repair as a close-up (`repair:<system>` in the plan, `repair:<system>:jct` for its junction). A clean job is a full repair, a botched one holds at 85 percent. If the crew mend it first, the close-up closes.

## Settings

`place` and `count` take `set`: shelf, shelves, rack, peg, board, table, deck, pads, person, hands, chart, chess, stack, bags, case (`SETS` in `views.js`). `lever` takes `skin`: hatch, clamp, release, alert, press, crowbar. `press`: talk, tile, bulb, load, grip, lungs. `tug`: strap, handle, cable, cuff. `faders` take `pic` (`PICS`) for the live picture above the sliders. `talk` takes `say` (`SAY` in `acts.js`): the lines, the right answer and the wrong one.

## The motions

sweep, mop, wipe, spray, crank, dial, wrench, lever, press, swipe, pump, strap, tug, place, swap, cable, carry, pick, snip, sheet, push, pour, draw, stir, chop, scan, shine,
probe, knock, inject, trace, wrap, tick, count, wave, shake, talk, curtain, stick, faders, keypad, stamp, spot, dock.

## Adding or changing a job

Plan lines read `jobid a + b ; c`: steps `a` then `b` at the first site, `c` at the second. One group is used at every site. Desk jobs have one group.
Recipes: `r('dial', 'Set the flow', { unit: 'FLOW' })`.

- See it: `node tools/serve.mjs 8000`, then `viewer-hands.html?job=<job id>`, `?job=recipes=dial,pour` or `?k=mop`; `&at=0.4` stops the motion part way.
- Test it: `node tools/test-hands.mjs` plays every motion on 12 seeds and every job twice (well and badly); `node tools/test.mjs --only hands` plays in the real game by finger, keys and Esc.

The older console game of each desk job (`create()` in `js/jobs/*.js`) is still there for tests: `startJob(it, { classic: true })`.

## Details worth knowing

- `tick` with `write: [...]` is a form you fill in by dragging the pencil along each line; with `read: 1` its rows are dials, named after the room you are in (`DIALS` in `plan.js`).
- What a job finds, it goes on with (`kept` in `run.js`: the readings taken and the steps done so far). `swap` with `after: 'metercell'` is the rack just measured at that stop: same slots, same readings, and the tagged one is the one to pull. A `tick` with `read: 1` takes the readings of the job before it falls back on dials; one with `not: [...]` lists the work done on this job plus one line that was not done, which stays blank.
- `count` ends at the list: say if it matches your count. Four times in ten it does not, and that is the right answer.
- `press` with `test: 1` goes in any order, and about half the time one bulb is dead: drag the new one onto it and press again. Without it the order is the lit one (`shuffle: false` = left to right).
- `dock` draws a live window: `scene` is stars (gates), dock, pad, planet or dish (`SPACE` in `views.js`).
- `wave` takes `card: [[wrong texts], [right texts]]` for passes, `tagged` for triage tags, `craft` for the shuttle and light wands.
- `cable` with `skin: 'patient'` and `to` puts the sockets on a person. Keep the pads clear of the straight line from a lead to another pad.
- When something hurts you while the close-up is open, the card says so: the health bar is hidden behind it.
