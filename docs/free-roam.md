# Free roam

Pick **Free roam** on the title screen (or open the game with `?mode=roam`). There are no set tasks, no score and no end of watch. The crew run the ship, and you join in when you like.

## Who you are

- **Random crew member**: someone from the crew of the ship you picked. "Someone else" deals another.
- **Make your own**: name, any position on board, and the looks: shape, build, height, skin, haircut, hair colour and dye, nose, jaw, eyes, usual look, beard, eye paint, marks, glasses, earrings. Your person takes over that post (same chain of command, same quarters) and is kept in the browser for next time.

Drag the picture to turn the person.

## What the crew do

Everyone keeps their schedule. Two things move the ship on (`js/roam.js`):

- **The mission**: 26 jobs, opening over time. Up to four people at a time are sent to do them, and people already in the right room do theirs. All done: the mission is complete, and after a pause the next one starts. That takes the crew about 15 to 20 minutes on their own.
- **Upkeep**: every system wears a little all the time, in lighter and heavier spells. Each round someone really does in the right room takes some wear off. Three points of wear on one system cause a fault, which the repair crew go and fix.

A lot of wear or many faults at once bring trouble (the same failure modes as Systems Nominal). When the crew catch up, it goes down again one step at a time (`js/phases.js`, `roam`). With nobody helping, the ship is quiet or has small troubles most of the time.

## Joining in

`J` (or the duty button) lists work anyone could do: in this room, for your own post, for the mission, and where the ship needs hands most. Pick one and you are shown the way. Done properly it counts for the mission or takes wear off the system, a bit more than a crew round does. "What the crew are doing" and "Mission progress" show how things stand.

If you die you can carry on as someone else on the same ship. "End free roam" is in the pause menu. Nothing is saved to your Systems Nominal voyage.

## Files

`js/roam.js` crew work, missions, picking work up. `js/looks.js` the character builder's choices. `js/whoscreen.js` the "Who are you?" screen. Tests: `node tools/test.mjs --only roam-unit,roam`.
