<p align="center">
  <img src="docs/readme/hero.svg" width="100%" alt="Starfarers: The Backdecks. A free first-person ship-life sim. Do your job, cut corners or ignore it. The ship answers back.">
</p>

<p align="center">
  <a href="https://joshfryart.github.io/Federation-Backrooms/"><img src="docs/readme/play-now.svg" width="340" alt="Play now in your browser"></a>
</p>

<p align="center">
  <b><a href="https://joshfryart.github.io/Federation-Backrooms/">Play in your browser: joshfryart.github.io/Federation-Backrooms</a></b><br>
  <sub><a href="docs/press-kit.md">Share kit</a> · Free, no install. A computer with a mouse and keyboard is recommended; phones have touch controls.</sub>
</p>

<p align="center">
  <a href="https://github.com/joshfryart/Federation-Backrooms/actions/workflows/ci.yml"><img src="https://github.com/joshfryart/Federation-Backrooms/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
</p>

You are one crew member aboard a working starship of the United Starfarers' Fleet, anyone from Captain down to Cargo
Handler, and 45 or so named crew go about their day around you. Do that person's job properly, rush it, fake it or
skip it: the ship and the people on it notice. The whole thing is drawn like a cel-shaded cartoon, with 1980s hair to match.
A parody / homage built with three.js, no build step.

<h2 align="center"><img src="docs/readme/h-gallery.svg" width="100%" alt="Gallery"></h2>

<table>
  <tr>
    <td width="50%"><img src="docs/readme/shots/play.webp" alt="First-person view of the galley, with an orange pipe round the screen holding the duty list, compass, deck plan, health and stamina"><br><sub><b>On deck.</b> The pipe round the view takes the room's own paint colour.</sub></td>
    <td width="50%"><img src="docs/readme/shots/talk-1.webp" alt="Close-up conversation with the first officer: a list of things to say and a bar from Cold to Trusted"><br><sub><b>Talk.</b> The camera moves in, the world pauses, trust shifts.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/shots/crew-close.webp" alt="Four crew members in gold, blue and red uniforms with huge 1980s hair"><br><sub><b>The crew.</b> Everyone aboard has a name, a post and a schedule.</sub></td>
    <td><img src="docs/readme/shots/who-face.webp" alt="The character builder: nose, jaw, eyes, usual look, beard, eye paint and marks"><br><sub><b>Make your own</b> crew member in Free roam.</sub></td>
  </tr>
</table>

<details>
<summary><b>More screenshots</b>: phones, hair, uniforms</summary>
<br>
<table>
  <tr>
    <td width="50%"><img src="docs/readme/shots/phone-play.webp" alt="Phone held sideways: stick on the left, Use, Run, Grab, Crouch, Tool, Jump and Strike on the right"><br><sub>On a phone, held sideways.</sub></td>
    <td width="50%"><img src="docs/readme/shots/phone-talk.webp" alt="A conversation on a phone held sideways"><br><sub>Talking, on a phone.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/shots/phone-free-roam.webp" alt="Four phone screens: the title screen, a random crew member, and two pages of the character builder"><br><sub>Title screen and "Who are you?", on a phone.</sub></td>
    <td><img src="docs/readme/shots/who-hair.webp" alt="The character builder's hair page: cut, colour, dye"><br><sub>Hair: cut, colour and dye.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/shots/crew.webp" alt="Four crew members shown full length"><br><sub>Uniforms, full length.</sub></td>
    <td align="center"><img src="docs/readme/shots/phone-upright.webp" width="50%" alt="Phone held upright"><br><sub>On a phone, held upright.</sub></td>
  </tr>
</table>
</details>

<sub>All pictures are drawn by the game itself. The phone pictures come from phone-sized browser windows, not a real phone, and the crew line-ups from the crew viewer page (`viewer-crew.html`).</sub>

<h2 align="center"><img src="docs/readme/h-about.svg" width="100%" alt="The game"></h2>

You pick a ship and a role on the title screen (or leave the role to chance). The game gives you a mission and makes you
that person: name, rank, uniform, superior, subordinates and duty card.

| Ship | What she is |
|---|---|
| **USF Saint John** | Research vessel, 155 m, 5 decks (Command, Habitat, Science, Services, Engineering), crew of 48 |
| **USF Fredericton** | Scout, 92 m, 3 decks (Command, Habitat, Engineering), crew of 45. Less floor to walk. |

The rooms are in the same place every run, and each ship keeps its own save. The stations work: press E at the helm, navigation, operations, communications, science, the command
chair, reactor control, an engineering console or the coolant loop and a control panel opens while the ship keeps
running (course, impulse, warp, condition, shields, sensors, viewscreen, ship-wide calls, six power breakers, reactor
setting, coolant valve, scram). Engineering adds the field generators (structural integrity field, inertial dampers,
deck gravity), life support (CO2 scrubbers: the air goes stale when they fall behind), the EPS feed order and damage
control (send a repair team, report to the bridge). Every locker, cabinet, first-aid box, shelf, rack, tool board, drawer unit,
crate, shelving bay, fridge, suit rack and desk opens with E and lists what is really in it: take a tool onto your belt,
use first-aid stock or a power cell, carry anything else, and stow things back. What you take stays gone for the run. Decks 2 to 4 are fitted too: the
transporter beams you to any deck, the replicator makes coffee, meals and tools, sickbay's biobeds scan and treat you,
the security desk runs the brig fields and internal sensors, the shuttle bay control opens the doors under its force
field, the airlock is interlocked, the holo-playroom runs programs with or without its safeties, and the computer core
runs diagnostics. Bunks and sofas rest you, the gym works you out, the galley range cooks, the bar pours, washers and
dryers run timed cycles, lab benches analyse what you carry, and plants can be tended. The stars in every window and on the viewscreen turn with the heading and streak at warp. The reactor setting, coolant valve and breakers stay as you left them
for the next shift. The bridge, engineering, sickbay, galley,
cargo bay, arboretum and hundreds of fixtures are all there to use. The crew follow schedules: they walk between stations,
ride the tubelifts, eat, work and gather in groups.

<h2 align="center"><img src="docs/readme/h-modes.svg" width="100%" alt="Two modes"></h2>

| Mode | What it is |
|---|---|
| **Systems Nominal** (default) | A watch with your own duty rounds and mission tasks. The ship depends on them. Pick a length: **First watch** (about 50 min, calm, with a guided start), **Standard** (about 20 min) or **Crunch** (about 14 min). |
| **Free roam** | No set tasks, no score and no end of watch. Take a random crew member or make your own (name, position, body, hair, face), then go where you like. The crew run the ship and its missions, and you join in when you want. Guide: [docs/free-roam.md](docs/free-roam.md). |

<h2 align="center"><img src="docs/readme/h-rules.svg" width="100%" alt="The rules"></h2>

**A watch in Systems Nominal**

1. **Duty rounds** come due at stations around the ship and come round again. **Mission tasks** open during the watch and
   can be done any time before it ends. You have to be in the right room.
2. **You choose how to do each one.**

   | | What it does |
   |---|---|
   | **Properly** | Takes longest. Full score, pays off a little neglect, and anyone watching trusts you more. |
   | **Rushed** | Faster, for about half the score. Adds some neglect. |
   | **Faked** | You sign the log and do nothing. Little score and as much neglect as skipping. People may see you, and an audit can find it later. |
   | **Skipped** | No score and a lot of neglect. If somebody notices, they tell others, and your superior may hear. |

3. **Neglect breaks things.** It builds up per system, and enough of it damages that system. Broken systems drag others down.
   A round you never got to counts as half a skip.
4. **The ship gets harder to run as the watch goes on**: anomalies, then degraded, crisis and collapse. The clock moves it along,
   and neglect and unrepaired faults move it faster. The crew patch faults, but only you and they together keep up.
5. **Orders and favours.** You can order people who report to you and ask others for help. Whether they agree depends on their
   trust in you, their nature and your rank.
6. **If you die**, you carry on as another crew member. The ship stays as you left it, but you start at the new person's own rank.
7. **The watch ends when its time is up.** Unfinished mission tasks count against you. The end card shows your score, what went wrong
   and why, and what the crew think of you.

**Between watches** the voyage goes on: same ship, same crew, and their trust in you carries over. Good watches earn merit, and
merit earns promotions, up to Commander. The captain's log keeps the story. You can start a new voyage at the end of any watch.

**Free roam** has none of the scoring. The crew work through missions and upkeep themselves, trouble starts when they fall behind and
settles when they catch up, and **J** lists work anyone could do. It never touches your Systems Nominal voyage.

<h2 align="center"><img src="docs/readme/h-features.svg" width="100%" alt="What you can do"></h2>

- **Do your job.** **J** opens the duty board: pick **Properly** and the route is pinned (deck plan, floor chevrons, compass,
  lift panel); the job opens by itself when you arrive.
- **701 jobs, one module each.** Every job has a small file in `js/jobs/` with its own rules, input, win
  condition and failure mode: a reactor watch where you call real temperature crossings and ignore spikes, a fuel
  hose that keeps flowing after you let go, a counsellor coaching a panicking crewman's breathing.
- **Work with your hands.** Physical jobs happen in the room with the real tool: scan patients with the medical
  tricorder, charge a hypospray inside the dose band, mop the galley, ratchet cargo straps, weld hull seams, crank
  valves, reset breakers.
- **Talk to people.** **E** on a crew member: greet, ask about duty, small talk, ask for help, give orders (rank
  permitting), hand over items. Trust shifts with what you say and what you have done.
- **Fly the ship.** Set course, impulse and warp from the helm, or press **V** there to fly her from outside. The star chart at
  Navigation holds 40 star systems joined by warp lanes.
- **Take on missions.** The mission board on the bridge offers surveys, samples, rescues, escorts and anomalies.
- **Lead away teams.** Beam down or take the shuttle with up to three crew, to caves, derelict ships and relay stations.
- **Meet other ships.** Hail and trade with traders, swap sensor logs with science ships, help ships in distress, and give in to
  raiders or fight them off.
- **Handle emergencies.** Ion storms, hull breaches, outbreaks, power cascades, first contacts and the captain's drills.
- **Find your way.** Deck plan in the corner, a compass along the top, **M** for the full map, **G** to pin a
  destination with floor chevrons.
- **Fix, carry, push and fight (a little).** Press **E** at broken hardware and mend it by hand. Pick up tools, trays and boxes, push carts, climb
  catwalks and service ladders. Fights aboard are mostly grappling and fists, not gunplay.
- **Listen.** Every sound, the music and the crew's babble are made live in the browser, with separate sliders for effects,
  ambience, music and voices.
- **Make it comfortable.** Options has text size (four steps), reduce motion, calm visuals, sound captions and a colour-blind palette.

<details>
<summary><b>More on the jobs</b>: console games, work sites, the audit</summary>

**Hands on.** Every job is done with your hands in a close-up: sweep with the broom, haul the ratchet, ladle the soup, slide the faders. Your finger or mouse is the hand. How it works and how to add one: [docs/hands.md](docs/hands.md). The notes below describe the older console games behind it, kept for tests.

**Consoles.** Desk and console work plays a short mini-game about *that* job, in the ship's console style. The first time
you meet each tool an instruction card tells you how it works. Sickbay reads patient monitors, counts controlled meds
and runs counselling sessions; engineering routes power and bench-tests parts; science sweeps for a signal and
classifies contacts; security checks badges; the helm plots courses, keeps station against a current and takes star
fixes; the transporter dials drifting beam coordinates. Paperwork is themed by the job (an engineering status report
reads core temperature and EPS load; a medical one, beds and hypo stock). Reports to a person are spoken briefs:
turn to them, most urgent first, catch the wrong figure in their read-back.

**Work sites.** Every site gets a glowing ring, a beam and a numbered tag with a progress ring; the next one is
pinned, and a checklist shows the sites, the item and a meter for the current action. Each job
needs the right item in your hand: if it is on your belt the first **E** takes it out, and if you do not carry one
the room's supply point is marked first.

**Fair play.** Each round is seeded, and two jobs of the same kind get different content. A clean job is faster; a
fumbled one still gets done and is logged as rushed. Rushing is always one key and never a game. **Esc** (or
**J → Stop working**) cancels, and the job stays due.

**Audit.** Every job in the ship was audited twice ([docs/job-audit.md](docs/job-audit.md)):

| | before | after the audit |
|---|---|---|
| distinct activities (console games + work sites) | 38 | 101 |
| jobs done hands-on in the room | 147 | 317 of 701 |
| largest single activity | console code, 11.7 % | verbal brief, 5.6 % |
| largest share inside one department | console code, 50 % of command | verbal brief, 15 % of command |

Since then every one of the 701 jobs got its own module. [docs/procedures.md](docs/procedures.md) is the authoring
guide and `node tools/check-jobs.mjs` validates modules. None of them has been play-tested by hand yet.
</details>

<h2 align="center"><img src="docs/readme/h-graphics.svg" width="100%" alt="The look"></h2>

The game is drawn like an animation cel: flat paint, a few crisp steps of shade, and an ink line round every shape.

- **Rooms.** Each kind of room has its own paint colour, on the stripes, bands and floor.
- **Crew.** Painted faces, big eyes, division uniforms and a long list of oversized 1980s hairdos, in natural colours and dyes.
- **Away sites.** Caves are rock and crystal, derelicts are dark until you get the power on. From outside, the ship and planets
  are painted the same way.
- **Conduit, the console look.** A painted pipe runs round the edge of the view and every box is bolted to it. It takes the colour
  of the room you are in, and a red alert turns the whole pipe red. Cream boxes are what matters now, and yellow is the one thing to
  press. Nothing is told by colour alone. More: [docs/conduit.md](docs/conduit.md).
- **Classic.** The older, more realistic look is still there: pause menu, **Look**, **Classic**.

<h2 align="center"><img src="docs/readme/h-performance.svg" width="100%" alt="Performance"></h2>

To be honest about it: **everything has been measured in Chromium with software graphics, not on a real graphics card or a real
phone.** On that slow setup the title shows in about 3 seconds and the ship is playable in about 13. Real frame rates are
unmeasured.

- **Graphics** in Options and the pause menu: *High* (bloom, shadows) or *Performance*, plus an opt-in *Ambient occlusion* box.
  On High the governor steps down by itself when frames get slow: render scale 100 % → 85 % (ambient occlusion off)
  → 70 % (smaller shadow map) → 55 % (no light cones) → Performance. Phones start at the 70 % step.
- Frames are paced to the screen: 60, 75, 90 and 100 Hz screens draw every refresh, faster ones every second or later one (120 Hz: 60 a
  second, 144 Hz: 72). Phones at 90 Hz stay at 45.
- Furniture, props and crew that a wall or a shut door hides are not drawn (about 20 to 40 % fewer draw calls in a room).
- The first load shows a loading screen and prerenders every crew portrait; press **Enter the ship** when it is ready.
- Touch controls and gamepad support exist, tested only with an emulated phone and a mocked pad.

If something runs badly on your machine, an issue with your browser, GPU and the Graphics setting is very welcome.

<h2 align="center"><img src="docs/readme/h-play.svg" width="100%" alt="Play"></h2>

**Online:** [joshfryart.github.io/Federation-Backrooms](https://joshfryart.github.io/Federation-Backrooms/)

**Locally:** the game is static files, but ES modules need http, so serve the folder:

```sh
node tools/serve.mjs 8000      # then open http://127.0.0.1:8000
python3 -m http.server 8000    # also works, but can be very slow on some machines
```

`tools/serve.mjs` is a small async static server; `http.server` answers one request at a time, and the game loads
a lot of small module files.

No build step: three.js and its addons are vendored in `vendor/`; models, textures and the HDRI are in `assets/`.

<h2 align="center"><img src="docs/readme/h-controls.svg" width="100%" alt="Controls"></h2>

| Key | Action | | Key | Action |
|---|---|---|---|---|
| **W A S D** | move | | **J** | duty board (hold: duty wheel) |
| **Mouse** | look | | **Tab** (hold) | ship status |
| **Shift** | sprint (loud) | | **M** | map |
| **Space** | jump / climb props / wall-jump | | **G** | pin the next duty / cycle pins · put down what you carry |
| **C** | creep, or slide while sprinting | | **Q** (hold) | quick wheel |
| **E** | interact · talk · repair | | **H** | radio (hold: radio wheel) |
| **Left / right mouse** | strike / grab | | **V** · **1–9** | tools · belt (**V** at the helm: outside view) |
| **F** | flashlight | | **X** · **T** | use · throw the tool in hand |
| **P** · **Esc** | pause · close the top menu layer | | **K** · **L** | alerts · comm log |
| **?** | show the controls | | **U** | beam home from an away site |

**Outside view:** **W S** impulse, **A D** turn, **R F** pitch, **1–7** warp, **0** all stop, **Q** follow the plotted course, **T** flight
assist, drag to look, **V** back to the bridge.

**Phone:** stick on the left, buttons on the right, drag anywhere else to look. Map, Pause and More are at the top, and More holds the rest.

<h2 align="center"><img src="docs/readme/h-tests.svg" width="100%" alt="Tests"></h2>

`node tools/test.mjs` runs the headless suite (needs Playwright + Chromium; it starts its own static server) and
prints `OK` or `FAIL <check>` lines, each with a `replay:` command. `--gate` runs the fast node-only sections plus a
browser smoke test (under 2 minutes); `--only a,b --seed N` replays specific sections. CI runs the node sections, the
job validators and the full browser suite on every push. Details are in [TODO.md](TODO.md).

<h2 align="center"><img src="docs/readme/h-reference.svg" width="100%" alt="Reference pages"></h2>

Open these from the same server (or on the Pages site):

| Page | What it shows |
|---|---|
| `crew.html` | chain of command, department loadouts; break and repair any system and see its effects |
| `ships.html` | fleet schematics: profile and deck plans for the Saint John, the Fredericton and the other fleet ships |
| `social.html` | the social tracker: groups, friendships, rivalries |
| `models.html` | model viewer (`?set=crew\|enemies\|misc\|props\|moves\|styles`, `?clip=<name>`) |
| `voices.html` | crew voice sampler |
| `soundboard.html` | the sound board: play any of the game's sounds |

Design notes live in `docs/`: start with [docs/DESIGN-systems-nominal.md](docs/DESIGN-systems-nominal.md) and [docs/conduit.md](docs/conduit.md). Open work
and handoff notes are in [TODO.md](TODO.md).

<h2 align="center"><img src="docs/readme/h-credits.svg" width="100%" alt="Credits and licenses"></h2>

Third-party CC0 characters, animation, props, textures and HDRI, with thanks: **MakeHuman**, **dramatis3d** (Tonio
Loewald), **Quaternius**, **Poly Haven**, **ambientCG**. Code libraries: **three.js**, **meshoptimizer**, **fflate**
(MIT). Full list and licenses in [CREDITS.md](CREDITS.md).

*Starfarers: The Backdecks* is a parody / homage. It is not affiliated with, endorsed by, or connected to any
television or film franchise; all ship, species and technology names are original jokes. The README art in
`docs/readme/` uses the game's own typefaces and room colours.

<p align="center"><img src="docs/readme/footer.svg" width="100%" alt="United Starfarers' Fleet. All decks reporting. Systems nominal."></p>
