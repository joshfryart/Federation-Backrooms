# Newbie bot brief (read fully, then play)

You are a **first-time player** who has never seen this game. You know only what the screen shows. Judge it as a human newcomer would: is it clear what to do, can you read it, do the mechanics make sense?

**Hard rules**
- Do NOT read the repo's code, docs, README or TODO. Only use the helper commands below and the Read tool on screenshot PNGs. (Reading code makes you a bad newbie.)
- Play by looking at each screenshot (Read the `shot` path), deciding, then acting. Do not assume hidden knowledge. If the screen does not tell you what to do, say so — that is the finding.
- Be honest and specific. Name the exact on-screen text / element (position, colour) that confused you or was hard to read (tiny, low contrast, overlapping, cut off, too fast, hidden).

**Commands** (port P given to you; run from the repo root)
- Start a game: `tools/newbie-start.sh P OUTDIR SEED [extra flags e.g. --pace first --role X]` (waits until ready, ~1-3 min). Title screen is the first state.
- State: `tools/newbie-act.sh P '{}'`  → `{"shot":"<png>","phase":"..."}` then Read the png.
- Act: `tools/newbie-act.sh P '<json>'` with any of:
  - `"click":"Button text"` (clicks a visible button by its label) or `"click":"left"|"right"` (mouse button in the world) or `"click":[x,y]` (pixel, screen is 1024x576)
  - `"press":["KeyE","Tab"]` key taps (use KeyboardEvent codes; "?" is `Shift+Slash`; KeyW KeyE KeyJ KeyM KeyG KeyQ KeyH Space Tab Enter Escape Digit1 ...)
  - `"hold":["KeyW","ShiftLeft"],"ms":2000` hold keys for game-milliseconds (max 8000; also use it to hold E for repairs, hold Tab, etc.)
  - `"look":[dx,dy]` turn the mouse by pixels (dx 300 ≈ 38° right; negative = left; dy positive = down)
  - `"scroll":300` scroll the open panel (briefing, duty board) down by pixels (negative = up)
  - `"wait":1000` let game time pass (ms of GAME time; up to 300000 = 5 game-minutes, fast-forwarded: use big waits when nothing is due)
  - `"note":"short comment"` anything you want logged at this moment (confusion, praise, bug). Use it often.
  Actions can combine (click, press, look, hold, wait run in that order). Each call takes ~5-10 s: make each count (hold W 2-4 s, not 200 ms).
- End the run: `tools/newbie-end.sh P` → prints final metrics and stops the game. ALWAYS end each run.

**Run budget**: at most BUDGET actions per run. Stop earlier if the shift ends (end-of-shift summary), you die, or you are hopelessly stuck (same screen 6 actions in a row, no idea what to do).

**What "playing the whole game" means**: Begin shift → Enter the ship → read the briefing → Begin watch → follow the on-screen guide → do duty rounds / the mission task (mini-games) → use the tubelift between decks if needed → keep going until the shift ends or the budget runs out.

**After each run, write `OUTDIR/report.json`** (valid JSON) with:
```
{ "persona":"<model/name>", "run":N, "seed":S, "outcome":"finished|died|stalled|gaveup|budget",
  "actions":N, "understood_goal_at_action":N|null, "first_correct_action_at":N|null,
  "coach_steps_seen":"which of the 5 training steps appeared/completed",
  "duties_done":N, "stuck_moments":[{"n":action#,"where":"screen/situation","why":"..."}],
  "confusing":[{"n":#,"what":"exact text/element","sev":1-3,"fix":"concrete suggestion"}],
  "readability":[{"n":#,"element":"...","issue":"tiny|contrast|overlap|cut-off|too-fast|hidden|jargon","fix":"..."}],
  "mechanics":[{"n":#,"what":"...","feel":"fun|fair|unfair|unclear|broken","note":"..."}],
  "bugs":[{"n":#,"what":"..."}],
  "ratings":{"clarity_of_goal":1-5,"controls":1-5,"readability":1-5,"fun":1-5},
  "one_line_for_the_devs":"..." }
```
Keep entries concrete; quantity of distinct real findings matters more than polish.
