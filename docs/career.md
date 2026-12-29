# Career

The default mode. You join a ship at the bottom, take orders from one boss, and earn career points day by day. Built so far: the files, the orders, the ordinary day (step 1) and the first episode (step 2). Promotions, transfers, the job officer and more episodes come later.

## Files

Three save files (`js/files.js`, stored by `js/save.js` as `careers`). Each can be continued, copied or erased (erase asks for a second press). A new file asks for a name, one of 13 starting posts, looks and a ship.

The game saves at any moment: **Save** in the pause menu or the `J` menu, and by itself every 30 seconds, when the tab is hidden and when you leave. It keeps the place, the order and its time left, the points, health, the clock, the crew's trust and the state of the ship. It does not keep a carried item, things thrown on the floor, or a job half done: that job starts from its beginning.

Two tabs can be open at once. Before it writes, a tab takes over what another one saved; a file that changed elsewhere since this tab opened it is not written over, and the player is told (`newer` in `js/save.js`). Erase, import and reset always win.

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
| Caught logging work you did not do | -8 (seen at once: the +5 is not paid either) |
| Waking up in sickbay after a death | -5 |

## Episodes

`js/episode.js` holds the stories (pure logic), `js/lostprop.js` their things in 3D, the glue is the episode block of `js/main.js`. A file plays the first episode it has not finished; after that its days are ordinary. A day that was already under way when episodes arrived stays ordinary, and the episode starts the next morning. What happened is kept in the file as `story.done`.

**Lost Property**, in one day:

| Stage | What happens | How it ends |
|---|---|---|
| `work` | Two jobs: your own post's part in bringing the container in, then an ordinary one | A tool is missing, and there is a tag |
| `evening` | Three people know something; there is time for two. Being kind to one makes a friend | 40 s after the second story, 10 minutes, or when you turn in |
| `trouble` | Yellow alert. Go to the cargo bay and cut the container's power | You open it and choose, or never come and somebody else pulls the handle |
| `fix` | Two jobs of your own post to get eleven sleepers to sickbay | Both are done or given away |
| `close` | The galley, where one of them is awake (if you were in the galley already, the lights dip after some seconds and she is there) | You turn in |

The choice: obey (15 points, and the rescue is then a race: about twice the walk plus 45 seconds, a warning, no extra time, not from a helper either, and lateness costs lives. Dying in it counts as a lost job; the same if your boss was slow to believe you). A rescue job logged without doing it costs a life whatever you chose, and its points are taken back that night. Or, tell your boss (30; how fast they act depends on their trust, what you heard and the tag), call the captain (30, and your boss minds; not for the yeoman, whose boss is the captain), or a quiet favour (30, needs a friend, and may be found out for -20). Jobs count double on an episode day. A strong run is worth about 100.

From the evening on nothing else happens to the ship: a raider breaks off, and a fire, storm or drill that was running ends without a word or a mark (`storyClear`). A race that ends while you lie in sickbay is written into the file at once (`tellFile`), so nobody plays the story twice.

What you can see of it: the ship is dim from the alarm until the choice, and the container hums. Pulling the handle is a click, a breath of darkness and a look at Button before the card. Pods leave the container six and then five (`gone`, shown only when you come back to the bay), two of them stand in sickbay, and Elin, the woman who woke up, sits in the galley. The container opens from the side with its doors, and the guide ends there. Button and Elin answer when you press E (`button()`, `elin()`). Each way has one sight of its own: a yellow cable from the ceiling (favour), one cold, dark deck (`coldDeck()`, told your boss; none on a ship where every deck is needed), the captain at the container (called the captain), a paper tag on Button (obeyed). From the evening until three minutes after the end no raider, distress call or fire starts (`calmShip`), and one that is under way ends with the alarm. The next morning your boss has a line about it (`bossMorning()`).

A career with a story to tell runs on the day watch (`file.dayWatch`): the day starts at 08:30 and the evening is an evening. A boss of another watch changes places with somebody of the same section.

While it runs, and the morning after, the crew's first answer to small talk is about it (`talk()` and `dayAfter()`): by stage, then by what you did. Nobody mentions what only you could know.

To write another: add its id to `EPISODES` and a class with the same methods. Every starting post needs its own part (`PARTS`: a real round of that post, today's name for it, and the boss's words). Scenes are cards (`card()` / `choose()`); all state goes in `.s` as plain data, and `clean()` must accept it back.

## Death

The card (and the file, if you leave) offers: wake up in sickbay the same day, join the same voyage as a new person at the bottom, start this voyage again, or back to the menu.

## The old Systems Nominal watch

It is off the title screen and players cannot start it. Its code stays, because career and free roam are built on it and the browser tests run the ship in it (`?test=1`, `G.mode = 'nominal'`). Voyages saved in it are left alone in the save.

## Tests

`node tools/test.mjs --only career-unit,career` (`tools/test-career.mjs`): whole days for all 13 posts on both ships, saving and loading in every state, damaged saves, every way on from a death, and Lost Property from all 13 posts on both ships with every choice, saved and loaded along the way.
