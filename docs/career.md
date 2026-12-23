# Career

The default mode. You join a ship at the bottom, take orders from one boss, and earn career points day by day. This is step 1 of the career story mode: the files, the orders and the ordinary day. Episodes, promotions, transfers and the job officer come later.

## Files

Three save files (`js/files.js`, stored by `js/save.js` as `careers`). Each can be continued, copied or erased (erase asks for a second press). A new file asks for a name, one of 13 starting posts, looks and a ship.

The game saves at any moment: **Save** in the pause menu or the `J` menu, and by itself every 30 seconds, when the tab is hidden and when you leave. It keeps the place, the order and its time left, the points, health, the clock, the crew's trust and the state of the ship. It does not keep a carried item, things thrown on the floor, or a job half done: that job starts from its beginning.

## An ordinary day

`report`, then `duty`, then `off` (`CareerDuty` in `js/career.js`).

- **Report**: your boss waits in the room where you work. You and your boss share a watch.
- **Duty**: four orders, one at a time, face to face or over the badge. You can accept, ask what it is, ask for help, or say you cannot. Twenty seconds of silence counts as yes.
- **Time**: twice the walk plus twice the job plus 60 seconds. The clock stands still while you work, talk or are in a menu. When it runs out your boss calls; if you still do not come, the job goes to somebody else.
- **Off**: talk to people, extra work, or turn in. The day's card lists what you did and who you met.

| Career points | |
|---|---|
| Job done properly | +5 |
| Job rushed | +2 |
| A full day's work | +3 |
| Extra work, or meeting someone new | +1 each, up to 3 of each a day |
| Logged without doing it, and nobody noticed | +5 |
| Late with a job, giving one up, or slow to report | -1 each |
| So late that somebody else had to do it | -3 |
| Caught logging work you did not do | -8 |
| Waking up in sickbay after a death | -5 |

## Death

The card (and the file, if you leave) offers: wake up in sickbay the same day, join the same voyage as a new person at the bottom, start this voyage again, or back to the menu.

## The old Systems Nominal watch

It is off the title screen and players cannot start it. Its code stays, because career and free roam are built on it and the browser tests run the ship in it (`?test=1`, `G.mode = 'nominal'`). Voyages saved in it are left alone in the save.

## Tests

`node tools/test.mjs --only career-unit,career` (`tools/test-career.mjs`): whole days for all 13 posts on both ships, saving and loading in every state, damaged saves, and every way on from a death.
