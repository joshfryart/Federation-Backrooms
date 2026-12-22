# Conduit: the console look

The ship's own interface style for Systems Nominal. A painted pipe runs round the edge of the view and every box is bolted to it. It is an original design. `?mode=madness` does not use it.

## Rules

- **The pipe takes the room's paint colour** (`roomPaint(type).stripe`), blue in corridors. A red alert turns the whole pipe red.
- **Boxes have eight sides**, a pipe-coloured rim and a dark panel. Cream boxes are for the thing that matters now: the duty that is due, or what somebody just said.
- **Yellow is the one thing to press.** Each screen has one yellow button.
- **Two typefaces.** Big Shoulders Stencil for the names of rooms, people and screens. Saira Condensed for everything else.
- **State never rests on colour alone.** It also has a shape, an icon, a word or a number.

## Files

| File | What |
|---|---|
| `js/conduit.js` | Sets `body.cdt`, draws the pipe and the box artwork (SVG used as `border-image`), hangs the HUD boxes on the left and right pipe, the "what can I do here" sign, and swaps key names for button names on touch screens. |
| `css/conduit.css` | Everything visual, scoped to `html body.cdt`. |
| `assets/fonts/` | The two typefaces, latin subset, bundled so nothing loads from another site. |
| `tools/test-conduit.mjs` | Unit checks for colours, artwork and the key-to-button words. |

`setRoom(id, stripe)` is called from `js/main.js` when the player changes room.

## Phones

- The left thumb has the stick. The right thumb has Use, Run, Grab, Crouch, Tool, Jump and Strike.
- Map, Pause and More sit at the top. More opens a drawer with everything else (wheel, duty board, radio, ship status and so on).
- Only one message shows at a time.
- Phones 780 px wide or less, held sideways, get a smaller stick and a shorter alert card.
- `node tools/test.mjs --only touch` fails if any control or box overlaps another, or leaves the view, at 360x640, 390x844, 640x360 and 844x390.

## Talking

Choices hang off a pipe as a list instead of a wheel. Number keys, arrows, mouse, gamepad and touch all work. The behaviour behind it is unchanged and is described in `docs/talk.md`.
