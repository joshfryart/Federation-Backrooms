// Which job is made of which hands-on motions (docs/hands.md). R = recipes: a motion (js/hands/acts.js) dressed as one real task (js/hands/views.js skins), with the
// words the player reads. PLAN = one line per job module id (js/jobs/, tools/job-human.json has the real steps they come from):
//   id  steps at site 1 ; steps at site 2 ; ...      a + b = one after the other at that site. One group only = the same at every site.
//   stepsFor(jobId) -> [[{ act, p, name }]] per site | null (no plan: the job keeps its own mechanic)
import { DESK, DESK_TEXT, REPAIRS, JUNCTION } from './plan-desk.js';   // the console and desk jobs
const r = (act, name, p = {}) => ({ act, name, p });
export const R = {
  // floor
  sweep: r('sweep', 'Sweep the deck', { note: 'Push the broom and herd it all into the dustpan' }), crumbs: r('sweep', 'Sweep up under the table', { mess: 1, n: 22, chip: 'yellow', note: 'Sweep the crumbs into the dustpan' }), sweepdust: r('sweep', 'Sweep up the dust', { n: 20, chip: 'purple' }), mop: r('mop', 'Mop the deck', {}), mopoil: r('mop', 'Mop up the oil', { spill: '#3a3444', note: 'Mop back and forth over the oil' }), mopdecon: r('mop', 'Mop with decon wash', { spill: '#6a9a3a' }),
  // wiping and scrubbing
  wipetable: r('wipe', 'Wipe the table', { skin: 'table', dirt: '#8a5a3c' }), wipesteel: r('wipe', 'Wipe down the counter', { skin: 'steel', dirt: '#9a7a4a' }), scrubrange: r('wipe', 'Scrub the range top', { skin: 'steel', scrub: 1, dirt: '#5a3a24', note: 'Scrub hard: the burnt bits need several strokes' }), wipepanel: r('wipe', 'Wipe the panel clean', { skin: 'panel', dirt: '#7a7468' }), wipelamp: r('wipe', 'Wipe the dust off the lamps', { note: 'Wipe the dust off, right to the edges', skin: 'panel', dirt: '#9a948a', W: 0.5, H: 0.3 }), wipeglass: r('wipe', 'Clean the glass', { skin: 'glass', film: 1, dirt: '#e8f2f6', note: 'Clean the glass: right into the corners' }), wipescreen: r('wipe', 'Wipe the screen', { skin: 'screen', film: 1, dirt: '#b8b4a8' }), wipebed: r('wipe', 'Disinfect the rails', { note: 'Wipe along the rail until it shines', skin: 'steel', dirt: '#a8b86a', tc: 'white', H: 0.3 }), wipelens: r('wipe', 'Clean the emitter lens', { skin: 'glass', W: 0.36, H: 0.36, film: 1, dirt: '#c8c0b0', gentle: 1, note: 'Small slow circles: do not scratch it' }), scrubhull: r('wipe', 'Scrub the hull', { skin: 'hull', scrub: 1, dirt: '#8a7a68' }), polish: r('wipe', 'Buff it smooth', { skin: 'hull', tool: 'pad', scrub: 1, dirt: '#9aa0aa', note: 'Buff the scrape out: firm circles' }), wipegun: r('wipe', 'Wipe the weapon down', { note: 'Wipe the casing down until no dirt is left', skin: 'weapon', dirt: '#5a5040', W: 0.6, H: 0.34 }), washdishes: r('wipe', 'Wash the plate', { skin: 'dishes', scrub: 1, W: 0.4, H: 0.4, dirt: '#a8602a', note: 'Scrub the plate in circles until it is white' }), cleanport: r('wipe', 'Brush the port clean', { skin: 'machine', scrub: 1, W: 0.6, H: 0.36, dirt: '#4a4438' }), cleancut: r('wipe', 'Clean the skin', { skin: 'arm', W: 0.34, H: 0.15, r: 0.06, dirt: '#a83a2a', tc: 'white', gentle: 1, note: 'Clean it gently, from the middle outwards' }), wipecase: r('wipe', 'Wipe the case down', { note: 'Wipe the whole lid down, corners too', skin: 'crate', dirt: '#7a8a4a', tc: 'white' }), scrape: r('wipe', 'Scrape the old seal off', { skin: 'steel', tool: 'scraper', H: 0.26, dirt: '#4a4a3a', note: 'Scrape the old sealant off' }), rake: r('wipe', 'Rake the bed over', { skin: 'soil', tool: 'rake', dirt: '#8a6244', scrub: 0, note: 'Rake it back and forth until the crust is broken up' }), rinse: r('spray', 'Rinse it off', { skin: 'hull', tool: 'hose', dirt: '#7a6a58', jet: '#8fd8f8', note: 'Hold to spray and rinse it all off' }),
  // spraying
  decon: r('spray', 'Spray decon foam', { leave: '#d8f4dc', skin: 'panel', dirt: '#8aa83a', jet: '#e8fff0', note: 'Hold to spray and cover every patch' }), foamfire: r('spray', 'Put the fire out', { fire: 1, pin: 1 }), foamtest: r('spray', 'Test the foam nozzle', { leave: '#f4f8ff', tool: 'hose', skin: 'panel', dirt: '#c86a3a', jet: '#ffffff', note: 'Hold the nozzle open and cover the target' }), sealcoat: r('spray', 'Spray a coat of sealant', { leave: '#f0b04a', coat: 1, skin: 'hull', can: 'amber', jet: '#ffd890', dirt: '#8a94a4', note: 'Hold to spray and keep it moving: an even coat' }), sterile: r('spray', 'Spray the bed with steriliser', { skin: 'steel', can: 'blue', jet: '#c8f0ff', dirt: '#b8b06a' }), mist: r('spray', 'Water the bed', { skin: 'plants', can: 'green', jet: '#8fd8f8', dirt: '#8a6a4a', note: 'Hold to water it: every dry patch' }),
  // turning
  valveopen: r('crank', 'Open the valve', { gauge: 'FLOW', turns: 2, dir: -1, note: 'Go round and round anticlockwise to open it' }), valveclose: r('crank', 'Close the valve', { gauge: 'FLOW', turns: 2, dir: 1, note: 'Go round and round clockwise to shut it' }), wheelseal: r('crank', 'Spin the hatch wheel shut', { turns: 2.5, c: 'amber', pipe: 'steel' }), gasvalve: r('crank', 'Open the gas valve', { gauge: 'GAS', turns: 1.5, dir: -1, c: 'amber', pipe: 'orange' }), trimwheel: r('crank', 'Turn the trim wheel', { gauge: 'TRIM', turns: 1.5, c: 'blue', pipe: 'steel' }), handcrank: r('crank', 'Wind the crank', { skin: 'crankh', turns: 4, pipe: 'gun' }), capoff: r('crank', 'Unscrew the cap', { skin: 'cap', dir: -1, turns: 1.5, note: 'Unscrew it: go round anticlockwise' }), capon: r('crank', 'Screw the cap down', { skin: 'cap', dir: 1, turns: 1.5, note: 'Screw it down until it stops' }), screwsout: r('crank', 'Take the screws out', { n: 4, dir: -1, turns: 1.3, note: 'Undo each screw: go round it anticlockwise' }), screwsin: r('crank', 'Put the screws back', { n: 4, dir: 1, turns: 1.3, note: 'Tighten each screw: go round it clockwise' }), screw1: r('crank', 'Tighten the holding screws', { note: 'Turn each screw clockwise until it is snug', n: 2, dir: 1, turns: 1.5 }), collars: r('crank', 'Tighten the plug collars', { note: 'Turn each collar round until it locks', n: 3, skin: 'cap', turns: 1.2, c: 'blue' }), terminals: r('crank', 'Tighten the terminals', { note: 'Turn each nut round until it bites', n: 3, skin: 'nut', turns: 1.4 }), caps: r('crank', 'Check every cap is tight', { note: 'Turn each cap round with your finger until it is tight', n: 4, skin: 'cap', turns: 0.8 }), foot: r('crank', 'Turn the levelling foot', { skin: 'cap', turns: 2, c: 'steel', pipe: 'gun', note: 'Turn the foot until the pad sits level' }),
  dialv: r('dial', 'Set the voltage', { unit: 'VOLTS' }), dialflow: r('dial', 'Set the flow', { unit: 'FLOW' }), dialp: r('dial', 'Trim the pressure', { unit: 'BAR' }), diallamp: r('dial', 'Bring the lamp up', { unit: 'LIGHT' }), dialsig: r('dial', 'Tune for the strongest signal', { unit: 'SIGNAL', jitter: 1 }), dialfield: r('dial', 'Set the field strength', { unit: 'FIELD' }), dialtemp: r('dial', 'Set the heat', { unit: 'HEAT' }), dialo2: r('dial', 'Set the oxygen', { unit: 'O2' }), dialdose: r('dial', 'Dial the dose', { unit: 'DOSE' }), dialaim: r('dial', 'Set the elevation', { unit: 'DEG' }), dialzoom: r('dial', 'Focus the lens', { unit: 'FOCUS' }),
  bolts: r('wrench', 'Torque the bolts', {}), bolts3: r('wrench', 'Torque the mount bolts', { n: 3 }), bolts2: r('wrench', 'Tighten the clamp bolts', { n: 2 }), boltsoff: r('wrench', 'Undo the bolts', { n: 3, loose: 1 }), bolt1: r('wrench', 'Nip the bolt up', { n: 1 }),
  // levers and latches
  latch: r('lever', 'Close the latch', { skin: 'clamp', a0: 0.9, a1: -0.9, note: 'Swing the latch down until it clunks' }), unlatch: r('lever', 'Open the latch', { skin: 'clamp', note: 'Swing the latch up and over' }), dogdoor: r('lever', 'Dog the door down', { skin: 'hatch', a0: 0.9, a1: -0.9, stiff: 1, note: 'Haul the handle down until it locks' }), undog: r('lever', 'Undog the door', { skin: 'hatch', stiff: 1, note: 'Heave the handle up to free the door' }), locklever: r('lever', 'Throw the locking lever', { a0: 0.9, a1: -0.9, hc: 'yellow' }), release: r('lever', 'Pull the emergency release', { skin: 'release', a0: 0.9, a1: -0.9, stiff: 1, hc: 'red', note: 'Pull it all the way down' }), pry: r('lever', 'Prise the lid up', { skin: 'crowbar', a0: 0.6, a1: -0.6, stiff: 1, end: 'pop', note: 'Lean down on the bar and prise the lid up' }), breakers: r('lever', 'Reset the tripped breakers', { n: 6, only: 2, note: 'Two have tripped (red): push those back up' }), feedbreaker: r('lever', 'Throw the breakers', { note: 'Throw each breaker right over', n: 3 }), fourbreak: r('lever', 'Switch the feeds over', { note: 'Throw each switch right over', n: 4 }), slides: r('lever', 'Push the dampers open', { vane: 1, n: 3, c: 'teal', note: 'Push each damper right up' }), slidesshut: r('lever', 'Push the dampers shut', { vane: 1, n: 3, c: 'teal', a0: 0.9, a1: -0.9, note: 'Pull each damper right down' }), curtain: r('curtain', 'Draw the curtain round the bed', { }), chocks: r('push', 'Push the chock home', { skin: 'chock', m: 0.7, note: 'Slide the chock up to the wheel and stop on the mark' }),
  teststuds: r('press', 'Press each test stud', { test: 1, labels: ['BELL', 'LAMP', 'LOCK'] }), testlamp: r('press', 'Push to test', { skin: 'bulb', n: 1, hold: 1.1, note: 'Push and hold until the test finishes' }), pakey: r('press', 'Hold the call key and speak', { skin: 'talk', n: 1, hold: 1.6, c: 'blue', name: 'PA ZONE', lines: ['Testing: one, two, three.', 'PA check. Can you hear me?'], note: 'Hold the key down while you speak' }), sequence: r('press', 'Start-up sequence', { shuffle: false, labels: ['POWER', 'PUMP', 'FAN', 'HEAT'], n: 4 }), sequence6: r('press', 'Run the check panel', { test: 1, labels: ['POWER', 'PUMP', 'FAN', 'HEAT', 'LIGHT', 'COMM'], n: 6, hold: 0.3 }), squeeze: r('press', 'Squeeze the grip meter', { skin: 'grip', n: 1, hold: 2, name: 'GRIP', c: 'teal', note: 'Squeeze and keep squeezing until it reads' }), rejects: r('press', 'Purge the cache', { shuffle: false, n: 3, hold: 0.8, labels: ['PURGE A', 'PURGE B', 'PURGE C'] }), swipe: r('swipe', 'Badge the reader', {}), swipe1: r('swipe', 'Swipe your badge', { n: 1 }), pump: r('pump', 'Pump it up to pressure', {}), pumptest: r('pump', 'Pressure test it', { unit: 'BAR', c: 'teal' }), pumpfuel: r('pump', 'Pump the fuel across', { unit: 'FUEL', c: 'orange', gain: 0.11 }), stick: r('stick', 'Hold it steady', { name: 'THRUST' }), stickout: r('stick', 'Hold the output level', { name: 'OUTPUT', c: 'orange' }), stickaim: r('stick', 'Hold the array on target', { name: 'BEARING', c: 'blue' }),
  // straps, tests by hand
  strap: r('strap', 'Strap it down', {}), restrap: r('strap', 'Tighten the strap', { checked: 1 }), tug: r('tug', 'Yank the straps', { note: 'Yank each strap down hard and see if it holds' }), tug4: r('tug', 'Yank every strap', { note: 'Yank each strap down hard and see if it holds', n: 4 }), tugcable: r('tug', 'Tug-test the cables', { note: 'Yank each cable down hard: a loose one gives', skin: 'cable', n: 4 }), tuglatch: r('tug', 'Try the handles', { skin: 'handle', n: 2, loose: 1, note: 'Pull each handle: is it really shut?' }), tugberth: r('tug', 'Tug the litter straps', { note: 'Yank each litter strap down hard and see if it holds', n: 3, c: 'blue' }), cuffs: r('tug', 'Check the cuffs lock', { skin: 'cuff', n: 2, loose: 1, note: 'Pull each cuff against its ratchet' }),
  // moving things
  lay3: r('place', 'Set them out', { what: 'smallbox' }), stackcrates: r('place', 'Stack the crates', { set: 'stack', stack: 1, what: 'crate', n: 3, size: 0.24, w: 1.1, h: 0.95, snap: 0.09, to: [[0.115, -0.24], [0.365, -0.24], [0.24, 0]], from: [[-0.42, -0.24], [-0.17, -0.24], [-0.295, 0]], note: 'Lift them across one at a time: two on the bottom, one on top' }), crateson: r('place', 'Set the crates on the marks', { set: 'deck', what: 'crate', n: 3, note: 'Lift each crate and set it on its mark' }), meds: r('place', 'Shelve the supplies', { note: 'Take each item off the lower shelf and stand it in its space', set: 'shelf', what: ['medkit', 'bandage', 'iv_bag', 'bottle'], n: 4 }), hypos: r('place', 'Rack the hyposprays', { note: 'Clip each hypospray into the rack', set: 'rack', title: 'HYPOSPRAYS', what: 'hypospray', n: 4 }), instruments: r('place', 'Lay out the instrument tray', { what: ['forceps', 'scalpel', 'dermal', 'kidney_dish'], n: 4, tgt: 'tray', match: 1, tags: ['A', 'B', 'C', 'D'], note: 'Lay each one on the tray where its letter is' }), trays: r('place', 'Set the trays down', { set: 'table', what: 'tray', n: 2, size: 0.27, note: 'Lift each tray and set it down level' }), cups: r('place', 'Hand out the coffee', { note: 'Set a cup down on each mat', set: 'table', what: 'mug', n: 3, size: 0.15 }), plates: r('place', 'Set the plates down', { note: 'Set a plate down on each mat', set: 'table', what: 'plateD', n: 3, size: 0.2 }), cup1: r('place', 'Bring them a hot drink', { set: 'person', w: 1.05, h: 1.35, oy: -0.2, ty: -0.12, fy: -0.42, gap: 0.24, what: ['mug', 'ration'], n: 2, size: 0.16, note: 'Set the cup and a bite to eat in front of them' }), cutlery: r('place', 'Lay the places', { note: 'Fork, plate, cup: one on each mat', set: 'table', what: ['fork', 'plateD', 'mug'], n: 3, size: 0.2 }), tubes: r('place', 'Rack the sample tubes', { note: 'Read the number and stand each tube in its ring', base: 'gun', what: 'tube', n: 4, tgt: 'hole', match: 1, cols: ['red', 'blue', 'amber', 'green'] }), samples: r('place', 'Load the samples', { note: 'Lower each dish into a ring', base: 'tray', what: 'sample', n: 3, tgt: 'hole', cols: ['purple', 'green', 'amber'] }), seedlings: r('place', 'Set the seedlings in', { what: 'seedling', n: 4, tgt: 'tray', size: 0.16, note: 'Set each seedling in its cell, roots down' }), vials: r('place', 'Put the bottles away by label', { set: 'shelf', what: 'bottle', n: 4, match: 1, cols: ['blue'], tags: ['ACID', 'BASE', 'SALT', 'DYE'], note: 'Read each label and shelve it in its place' }), folders: r('place', 'File the papers by number', { note: 'Read the number and drop each paper in its slot', tgt: 'tray', what: 'folder', n: 4, match: 1 }), badges: r('place', 'Hand out the dose badges', { note: 'Read the name and hang each badge under it', set: 'peg', what: 'card', n: 4, match: 1, tags: ['OPS', 'ENG', 'MED', 'SEC'] }), weapons: r('place', 'Rack the phasers', { note: 'Seat each phaser in the rack', set: 'rack', title: 'PHASERS', what: 'phaser2', n: 3, size: 0.2 }), rations: r('place', 'Pack the rations', { note: 'Lift each pack up to the top shelf', set: 'shelf', what: ['ration', 'bottle', 'ration'], n: 3 }), toolsback: r('place', 'Put the tools back', { note: 'Read the number and hang each tool on its hook', set: 'peg', what: ['wrench', 'tool', 'tape', 'snips'], n: 4, match: 1, tags: ['1', '2', '3', '4'] }), rotate: r('place', 'Old stock to the front', { set: 'shelf', what: 'canister', n: 4, match: 1, tags: ['JAN', 'MAR', 'JUN', 'SEP'], note: 'Oldest date first, on the left' }), books: r('place', 'Put the props away', { note: 'Put each prop back on the shelf', set: 'shelf', what: ['ball', 'book', 'cup', 'helmet'].map(v => v === 'cup' ? 'mug' : v), n: 4, size: 0.16 }), dummy: r('place', 'Set the test weights on', { note: 'Lower each weight onto its plate', set: 'pads', what: 'weight', n: 3, size: 0.19 }), beacon: r('place', 'Set the beacon on the mark', { note: 'Carry the beacon over and stand it on the mark', set: 'deck', what: 'lamp', n: 1, size: 0.24 }), signcards: r('place', 'Hang the label cards', { note: 'Hang each card on its hook', set: 'peg', what: 'card', n: 2 }), kits: r('place', 'Pack the kit', { set: 'case', sc: 'blue', what: ['ration', 'gloves_nitrile', 'tape'], n: 3, note: 'Pack each thing into its cut-out' }), breathers: r('place', 'Lay out the breathers', { note: 'Clip each breather onto the rail', set: 'rack', title: 'BREATHERS', what: 'breather', n: 3 }), patchkit: r('place', 'Lay out the patch gear', { set: 'case', sc: 'amber', what: ['patch_plate', 'pipe_clamp', 'tape'], n: 3, note: 'Set each thing in the case, ready to grab' }), capsules: r('place', 'Fill the pack', { set: 'case', cross: 1, what: ['bandage', 'gloves_nitrile', 'vial'], n: 3, note: 'Pack each thing into its cut-out' }), plate1: r('place', 'Set the patch plate over the hole', { set: 'hole', what: 'patch_plate', n: 1, size: 0.3, note: 'Lift the plate and hold it square over the hole' }), padd: r('place', 'Hand the report over', { set: 'hands', w: 1, h: 1.3, oy: -0.2, ty: 0.02, fy: -0.34, what: 'padd', n: 1, size: 0.24, note: 'Hand them the PADD' }), stretcherset: r('place', 'Fit out the berth', { note: 'Stow each piece on the berth shelf', set: 'shelf', what: ['iv_bag', 'medkit', 'linen'], n: 3 }), bagitems: r('place', 'Bag each item', { set: 'bags', what: ['boot', 'helmet', 'tool'], n: 3, c: 'white', note: 'Drop each item into its own bag' }), quarantine: r('place', 'Put them in the quarantine corner', { note: 'Carry each case inside the striped line', set: 'deck', haz: 1, what: 'crate_hazard', n: 3, mk: '#ff7a5a' }), carton: r('place', 'Fill the containers', { note: 'Lower each dish into the carton', base: 'tray', what: 'sample', n: 3 }), towels: r('place', 'Stack the clean linen', { note: 'Stack each towel on the clean shelf', set: 'shelf', what: 'towel', n: 3 }),
  swapcell: r('swap', 'Swap the flat cell', { after: 'metercell', binName: 'FLAT' }), swapcells: r('swap', 'Swap the flat cells', { after: 'metercell', bad: 2, n: 4, binName: 'FLAT' }), swapcard: r('swap', 'Swap the bad relay card', { skin: 'board', n: 4, binName: 'BAD' }), swapfilter: r('swap', 'Change the clogged filter', { skin: 'filter', n: 3, binName: 'DIRTY', note: 'Pull the dirty filter out and drop it in the tray' }), swapcart: r('swap', 'Change the cartridge', { skin: 'cart', n: 3, binName: 'USED' }), swapbottle: r('swap', 'Change the empty bottle', { skin: 'bottle', n: 3, binName: 'EMPTY' }), swaptap: r('swap', 'Pull the worn tap and seat a new one', { after: 'meteramp', skin: 'board', n: 3, binName: 'WORN' }), swapcoil: r('swap', 'Swap the worn coil', { skin: 'cart', n: 3, binName: 'WORN' }), swapcan: r('swap', 'Change the empty canister', { skin: 'bottle', n: 4, binName: 'EMPTY' }), cables: r('cable', 'Patch the leads', {}), cable2: r('cable', 'Plug it in', { n: 2 }), cables4: r('cable', 'Connect the leads', { n: 4 }), push: r('push', 'Push it to the mark', {}), pushsled: r('push', 'Ease the sled onto the mark', { m: 1.3, note: 'Lean on it to get it moving, let it coast onto the mark' }), trolley: r('push', 'Push the trolley clear', { skin: 'cart' }), gurney: r('push', 'Wheel the stretcher in', { skin: 'gurney', note: 'Wheel it gently and stop it on the mark' }), podseat: r('push', 'Seat the pod in its mount', { skin: 'pod', note: 'Ease the pod forward until it seats' }), pallet: r('push', 'Shove the pallet square', { m: 1.5, c: 'wood' }), count: r('count', 'Count them', { note: 'Touch each crate as you count it', on: 'deck', what: 'crate' }), countbox: r('count', 'Count the cartons', { note: 'Touch each carton as you count it', set: 'shelves', what: 'smallbox' }), countcan: r('count', 'Count the canisters', { note: 'Touch each canister as you count it', set: 'shelves', what: 'canister' }), countgun: r('count', 'Count the weapons', { note: 'Touch each phaser as you count it', set: 'shelves', what: 'phaser2' }), countvial: r('count', 'Count the vials', { note: 'Touch each vial as you count it', set: 'shelves', what: 'vial', size: 0.12 }), counttubes: r('count', 'Count the tubes', { note: 'Touch each tube as you count it', set: 'shelves', what: 'tube', size: 0.15, cols: ['red', 'blue', 'amber'] }), countfood: r('count', 'Count the stock', { note: 'Touch each item as you count it', set: 'shelves', what: ['loaf', 'bottle', 'ration'] }), pick: r('pick', 'Pick the ripe ones', {}), pickbean: r('pick', 'Pick the ripe pods', { c: 'yellow', long: 1 }), pickherb: r('pick', 'Pick the ripe buds', { c: 'purple' }), snip: r('snip', 'Cut the stems at the mark', {}), makebed: r('sheet', 'Make the bed', {}), makebedw: r('sheet', 'Fresh sheet on the bed', { c: 'white' }),
  // liquids and food
  pour: r('pour', 'Pour to the line', {}), pour3: r('pour', 'Fill each one to the line', { n: 3 }), coffee: r('pour', 'Pour the coffee', { cup: 1, n: 2, c: '#6a3a1c', jug: 'steel' }), topup: r('pour', 'Top it up to the line', { c: 'teal', jug: 'gun', from: 0.3 }), watersample: r('pour', 'Fill the sample glass', { c: '#a8e0f0' }), nutrient: r('pour', 'Top up the feed', { c: 'green', jug: 'purple', from: 0.25 }), draw: r('draw', 'Draw up the dose', {}), draw2: r('draw', 'Draw up the doses', { n: 2 }), blood: r('draw', 'Draw the blood sample', { c: 'red', note: 'Draw back slowly to the line' }), stir: r('stir', 'Stir the pot', {}), stirmix: r('stir', 'Mix it', { skin: 'beaker', c: 'purple' }), chop: r('chop', 'Chop the vegetables', {}), serve: r('carry', 'Ladle it out', { note: 'Dip the ladle in the pot', note2: 'Now tip it into a bowl', spill: 1 }), feed: r('carry', 'Feed each tray', { src0: 'sack', dst: 'pots', tool: 'scoop', c: 'brown', note: 'Take a scoop of feed', note2: 'Tip it onto a plant' }), drops: r('carry', 'Drop the reagent in', { src0: 'bottle', dst: 'tube', tool: 'dropper', c: 'purple', dip: 'dip', note: 'Dip the dropper in the bottle', note2: 'Now a drop into each tube' }), swab: r('carry', 'Swab it and cap the tube', { n: 1, src0: 'panel', dst: 'tube', tool: 'swab', c: '#c8b86a', rub: 1, note: 'Rub the swab on the marked patch', note2: 'Now into the tube' }), swabcrate: r('carry', 'Swab the crate', { n: 2, src0: 'crate', dst: 'tube', tool: 'swab', c: '#b8a85a', rub: 1, note: 'Rub the swab on the marked patch', note2: 'Now into a clean tube' }), swabcheek: r('carry', 'Swab them', { n: 1, src0: 'face', src: [0, -0.02], sr: 0.08, to: [[0.34, -0.24]], dst: 'tube', tool: 'swab', c: '#e8d8b8', rub: 1, note: 'Rub the swab inside the cheek', note2: 'Now into the tube' }), gel: r('wipe', 'Rub the gel in', { skin: 'arm', W: 0.34, H: 0.15, r: 0.06, dirt: '#6ab8d8', tool: 'palm', gentle: 1, note: 'Rub it in gently with your palm' }),
  // instruments
  scancrate: r('scan', 'Scan the crate', { skin: 'crate' }), scanrock: r('scan', 'Scan the specimen', { skin: 'rock', W: 0.4, H: 0.3 }), scanbody: r('scan', 'Scan them head to belt', { skin: 'patient', W: 0.34, H: 0.66, tid: 'tricorder_med', w: 1, h: 1.05, note: 'Pass it slowly down over them. Hold where it sings' }), scanpanel: r('scan', 'Scan the panel', { on: 'wall', skin: 'panel', tid: 'tricorder_eng' }), scanplants: r('scan', 'Scan the bed', { skin: 'plants', tid: 'tricorder_sci' }), scantag: r('scan', 'Scan the tag', { skin: 'crate', n: 1, W: 0.3, H: 0.2, tid: 'tag_scanner', hold: 0.5 }), scandoor: r('scan', 'Run the tester down the seal', { on: 'wall', seal: 1, skin: 'door', n: 3, tid: 'tricorder_eng' }), feelwarm: r('scan', 'Feel for heat', { on: 'wall', skin: 'machine', tool: 'palm', tone: 'blip', n: 2, note: 'Pass your palm over it. Hold where it is hot' }), feelair: r('scan', 'Feel for the draught', { on: 'wall', skin: 'duct', tool: 'palm', n: 2, note: 'Hold the back of your hand to the grille' }), feelarm: r('scan', 'Feel along the arm', { skin: 'arm', tool: 'palm', n: 2, W: 0.34, H: 0.06, note: 'Feel gently along the arm. Hold where it hurts' }), listen: r('scan', 'Listen to the chest', { skin: 'patient', tool: 'steth', n: 4, W: 0.26, H: 0.3, tone: 'heart', h: 1.05, hold: 1, note: 'Set the bell on the chest and hold still to listen' }), earlook: r('scan', 'Listen to the bearings', { on: 'wall', skin: 'machine', tool: 'steth', n: 2, note: 'Hold the bell on the casing and listen' }), dermal: r('scan', 'Close the wound', { skin: 'arm', tool: 'dermal', n: 3, W: 0.32, H: 0.06, hold: 1.2, note: 'Hold the regenerator over the wound until it closes' }), feelseal: r('trace', 'Run a finger round the seal', { path: 'box', tool: 'finger', skin: 'door', c: 'green', lw: 0.03, sound: 'wipe', note: 'Run your finger right round the seal, no gaps' }),
  torchlook: r('shine', 'Look it over with a torch', { skin: 'machine' }), torchhull: r('shine', 'Look for cracks and drips', { skin: 'hull' }), torchduct: r('shine', 'Shine a light down the duct', { skin: 'duct' }), torchplant: r('shine', 'Look for spots and mould', { skin: 'plants', fault: '#d8c84a' }), torchcrate: r('shine', 'Check the crate for damage', { skin: 'crate' }), torchseal: r('shine', 'Check the seal by torchlight', { skin: 'door', seal: 1 }), eyes: r('shine', 'Check their pupils', { skin: 'face', n: 2, at: [[-0.125, 0.09], [0.125, 0.09]], eyes: 1, note: 'Shine the light across the face. Hold it on each eye' }), knock: r('knock', 'Knock along the plates', {}), knock4: r('knock', 'Rap on the panels', { n: 4 }),
  metercell: r('probe', 'Gauge the cells', { each: 'Cell', on3: 'cells', tool: 'meter', stud: 'amber', range: [80, 100, '%'], what: 'Full' }), metervolt: r('probe', 'Test the terminals', { each: 'Terminal', tool: 'meter', range: [115, 125, 'V'], what: 'Good' }), metertemp: r('probe', 'Take the temperatures', { each: 'Pipe', on3: 'pipes', pc: 'orange', range: [40, 60, '°'], what: 'Normal' }), meterfield: r('probe', 'Test the emitters', { each: 'Emitter', on3: 'coils', stud: 'blue', range: [70, 100, '%'], what: 'Pass' }), meterflow: r('probe', 'Check the flow', { each: 'Pipe', on3: 'pipes', pc: 'blue', range: [4, 6, '', 1], what: 'Normal' }), meterp: r('probe', 'Read the pressures', { each: 'Pipe', on3: 'pipes', pc: 'teal', range: [2, 3, ' bar', 1], what: 'Normal' }), metersoil: r('probe', 'Test the soil', { each: 'Bed', skin: 'plants', range: [30, 50, '%'], what: 'Moist' }), meterok: r('probe', 'Check each point', { each: 'Point', bad: 0, range: [80, 100, '%'], what: 'Good' }), meteramp: r('probe', 'Check the current', { each: 'Fuse', on3: 'fuses', tool: 'meter', range: [8, 12, 'A'], what: 'Rated' }), meterph: r('probe', 'Test the water', { each: 'Water', skin: 'tank', range: [6.5, 7.5, ' pH', 1], what: 'Clean' }), pulse: r('probe', 'Take the pulse', { each: 'Pulse', skin: 'arm', tool: 'finger', tone: 'heart', n: 1, bad: 0, hold: 2.4, range: [60, 90, ' bpm'], what: 'Normal', at: [[0.24, 0.12]], note: 'Two fingers on the wrist. Hold still and count' }), oxim: r('probe', 'Check blood oxygen', { low: 1, each: 'Oxygen', skin: 'arm', n: 1, bad: 0, hold: 1.6, range: [95, 99, '%'], what: 'Normal', at: [[0.28, 0.12]], tc: 'teal' }), monitor: r('cable', 'Connect the monitor leads', { n: 3, skin: 'patient', on: 'bench', to: [[-0.17, -0.02], [0, 0.06], [0.17, -0.02]], hy: -0.33, note: 'Press each lead onto the pad with the same mark' }), hypo: r('inject', 'Give the hypospray', {}), bandage: r('wrap', 'Bandage it', {}), splint: r('wrap', 'Splint the wrist', { splint: 1, n: 7 }),
  // lines
  weld: r('trace', 'Weld the seam', { heat: 1 }), weldring: r('trace', 'Weld round the patch', { patch: 1, heat: 1, path: 'ring', skin: 'hull' }), sealtape: r('trace', 'Tape the seam', { skin: 'crate', path: 'line', c: '#ffd43a', note: 'Run the tape along the seam in one go' }), hazardtape: r('trace', 'Mark the floor with tape', { skin: 'floor', on: 'deck', path: 'box', c: '#ff7a3a', note: 'Lay the tape round the area' }), sealant: r('trace', 'Run a bead of sealant', { skin: 'panel', path: 'box', tool: 'marker', c: '#e8e0c8', lw: 0.03, sound: 'pour', note: 'Run the bead right round the frame' }), heatseal: r('trace', 'Heat-seal the bag', { skin: 'pouch', on: 'bench', path: 'line', tool: 'dermal', c: '#ff9a5a', lw: 0.03, sound: 'hiss', note: 'Draw the sealer along the edge' }), plot: r('trace', 'Mark the course', { skin: 'sky', tool: 'marker', c: '#ffe14a', lw: 0.02, sound: 'pencil', note: 'Draw along the plotted course' }), zip: r('trace', 'Zip the bag shut', { path: 'line', tool: 'pinch', skin: 'duffel', on: 'bench', c: 'red', lw: 0.03, note: 'Pull the zip from end to end' }), wire: r('trace', 'Lay the cable in the tray', { tray: 1, skin: 'panel', tool: 'grab', c: '#ff7a3a', lw: 0.035, sound: 'web', note: 'Lay the cable along the tray' }),
  // people and paper
  waveon: r('wave', 'Direct the traffic', {}), wavecrowd: r('wave', 'Settle the crowd', { left: 'Sit here', right: 'This way' }), triage: r('wave', 'Sort by triage tag', { tagged: 1, card: [['NOW'], ['WAIT']], left: 'Treat now', right: 'Can wait', note: 'Red tag: treat now. Green tag: can wait' }), log: r('tick', 'Fill in the log', { name: 'Watch log', read: 1, rows: ['Heat', 'Pressure', 'Volts'] }), sheet: r('tick', 'Sign the sheet', { not: ['Mop the deck', 'Change the clogged filter', 'Torque the bolts', 'Paint the door'], name: 'Check sheet', rows: ['Counted', 'Checked', 'Secured'] }), chart: r('tick', 'Update the chart', { not: ['Set a broken bone', 'Stitch the cut', 'Fit a new cast'], name: 'Patient chart', rows: ['Pulse', 'Breathing', 'Comfortable'] }), roster: r('tick', 'Check the department', { name: 'Departments', rows: ['Watch officer here', 'Fully staffed', 'No open faults'] }), notes: r('tick', 'Note how they are doing', { write: ['Better this week', 'Two good meals', 'Yes, has my number'], name: 'Private note', rows: ['Sleeping', 'Eating', 'Knows who to call'] }), manifest: r('tick', 'Tick off the manifest', { not: ['Weigh every crate', 'Repack the crates', 'Move it to the cold store'], name: 'Manifest', rows: ['Numbers match', 'Seals whole', 'Weights right', 'Stowed'] }), orders: r('talk', 'Take the requests down', { say: 'orders', uni: 'blue' }), course: r('tick', 'Go through it with them', { not: ['Change the route', 'Test the engines', 'Order new stores'], name: 'Handover', rows: ['Hazards pointed out', 'Questions answered', 'They have it'] }), idcheck: r('wave', 'Check the badges', { card: [['VISITOR', 'EXPIRED'], ['CLEARED', 'SECURITY|OK']], left: 'Not cleared', right: 'Cleared', note: 'Look at each badge and send them the right way' }), handshake: r('shake', 'Shake hands', { }),
};
Object.assign(R, DESK);
export const PLAN_TEXT = `
j2061592e breakers + dialv ; dialo2
j0dcf7e99 torchduct + slides ; feelair + bolts2 ; meterp + log
j5400d637 meterfield ; knock4 ; torchlook + screwsin ; crateson
jafc45cc2 screwsout + swaptap ; cables ; terminals + screwsin
j3562bc07 metercell + swapcell
j78bb2928 meterfield ; scandoor ; meterfield ; scandoor
ja2bf8d65 meterfield ; wipelens ; meterfield + log
jc9c530de metercell + swapcell ; wipepanel ; metercell + swapcell + log
j2590e480 torchcrate + meterp ; latch + sealtape ; sealtape
j79bb19fa cuffs ; kits + latch ; cuffs ; kits + sheet
jbd5f9e37 wipegun ; wipegun + swapcell ; weapons
j9a2d9c23 scandoor ; meterfield ; scandoor ; meterfield + log
jb38ca795 valveopen ; diallamp ; wipelamp + diallamp ; log
j417342ba swab ; samples ; tubes + log
j2bf90764 metersoil ; rake + mist ; feed
j3b398414 pick ; pickbean ; pick ; pickherb
j821e3669 snip ; pickherb ; snip + log
j2a611114 pry + torchplant ; metersoil ; torchplant + quarantine
j8fd85401 torchplant ; seedlings ; seedlings + mist
jc844859e mist ; torchplant ; nutrient ; metersoil + log
jb22a41c2 meteramp ; cable2 + sequence ; meteramp + log
j44674154 hazardtape ; bagitems + zip ; wipecase ; quarantine
j88c65ec2 samples ; wipesteel + log
j6d77769c scantag + count ; tuglatch ; countbox + manifest
j547dbcba pallet + strap ; pry + strap
j585d39c5 crateson ; pushsled + restrap
jea8a93da pushsled ; tug + sheet
jd074f435 torchlook + dummy ; strap + testlamp
j59abdeae swapcart ; plot + course
jaa3bd728 plot ; dialzoom + course
jaf17fe7a plot ; course
jf2d7e9c7 dialzoom ; plot + course
je73ee62c sequence ; padd + course
jc34f0e5f torchlook + testlamp ; dummy + earlook ; dummy + log
jb0081e53 toolsback ; screwsout ; swapcard + terminals ; screwsin
j79ec4a0f slidesshut ; feelair ; feelair + meterp
j1dfb689e tuglatch + breakers ; feelwarm + breakers ; metervolt + log
jd744ea06 metercell + swapcell ; cable2 ; terminals ; signcards
j544b0e24 metertemp ; feelwarm ; trimwheel ; metertemp + log
jd3ca4380 torchlook ; dialfield ; metertemp ; breakers
jb343aba1 torchhull ; knock4 ; bolts2 ; torchhull + sweep
j1ba7a12c sweep ; feelseal ; tug + log
j06d8f67d podseat + locklever ; bolts3 + locklever ; pumpfuel
j201da9fb swapbottle ; capon ; tugberth + capon
j28139f6a sequence + stick ; sequence6
j8014c8a9 wipelens ; diallamp + dialsig ; dialfield
j7e0d89d8 pry + scancrate ; scancrate + heatseal ; swabcrate
j8ad3b7d1 scanbody ; bagitems + zip ; mopdecon
j2e828542 eyes + listen ; reaction + cuff ; pulse + chart
ja6cc503d oxim ; pulse ; eyes + chart
j61f4f7c1 trolley ; curtain + dialfield ; makebedw ; hazardtape
jc049e3a9 gurney + hypo ; pulse + bandage ; splint
j88d1895c dialdose ; cleancut + hypo ; splint ; dialdose ; cleancut + hypo ; splint
j29b2dd2d pulse ; scanbody ; listen ; pulse + makebed ; chart
jadfdfda4 triage ; chart ; cup1 ; triage
j59492fa7 roster
jdce41a67 handshake ; feelwarm ; orders ; cups
jb5dbbdfc screw1 + dialsig ; cable2 ; dialsig + log
jc87b24ba pakey ; swapcard + pakey ; tugcable ; pakey + log
j9cfe8a0a cables ; cable2 ; cables ; signcards
jbe2ecd2c cable2 ; cables ; pakey
jdf49d216 teststuds ; wipelamp ; swapcard ; teststuds + log
je039fac8 beacon ; dialsig ; beacon ; dialsig ; beacon ; dialsig ; beacon ; dialsig
jd8b5e6db screwsout + teststuds ; swapcard ; meterok + screwsin ; pakey
j3c18dc95 swapcart ; rejects ; swapcart + log
j0ecbe746 wipescreen + sequence6 ; swapcard ; metertemp
jd6f4f7cd sequence6 ; swapcard + sequence ; metertemp + log
jd0b77bae trays ; trolley ; plates
jc82f4ba0 pour ; countbox ; countfood + log
jfb3bc685 coffee + cups ; cups ; plates
j5efb1bf4 scrubrange ; wipesteel + mop ; washdishes
j79a1aaa0 dialtemp ; metertemp ; swapcart + stir
j65c70c99 countgun + metercell ; weapons + sheet
j7031f531 swabcheek ; tubes ; swabcheek ; tubes
j7f34db78 metercell + swapcell ; countgun + weapons
j45f7592f wavecrowd ; cup1 ; wavecrowd
j079ad885 torchseal ; feelseal ; tuglatch
j78169f0f countgun ; countbox + sheet
jd9f8eba5 scandoor ; scanpanel + torchlook
j18039500 handshake + listen3 ; cup1 ; handshake + notes
j1286b260 breakers ; cup1 + listen3 ; log
j8330d2ef eyes ; squeeze ; listen3 + notes
j658ae4bb handshake ; strap + handshake ; pushsled ; cup1 + listen3
j6ba91b69 cups ; wipetable + handshake ; cutlery ; cup1 + listen3
ja048e2ce scancrate ; torchcrate + swabcrate ; scancrate + sealtape
j46f83ed6 snip ; pickherb
j21371edb scanplants ; metersoil ; torchplant + mist
ja4fe7392 dialflow ; dialp ; diallamp ; meteramp
j82e1373d vials ; wipeglass + vials ; samples
j9ea38aa3 knock + bolts3 ; bolts
j380c187e valveclose + valveopen ; pumptest + foamtest
j65e06a1e tug4 ; restrap ; tug4 ; restrap
j97b65005 polish + sealcoat ; weld + polish ; polish + sealcoat
j5a8db657 feelseal + dogdoor ; undog + dogdoor ; wheelseal
j5e71b2c2 patchkit ; countbox ; breathers + pumptest
j981d650a feelseal ; undog + dogdoor ; torchseal + wheelseal
jccd5504f undog + dogdoor ; locklever ; wheelseal
j7a030e43 torchseal + dogdoor ; feelseal + meterp
j55720e61 patchkit + foamtest
jef188446 plate1 + weldring ; sealant + foamtest
jad76fd47 capoff + pumpfuel ; pumpfuel + capon ; topup
j336a7754 pushsled + strap ; tug ; strap
jf451665f podseat + bolts3 ; podseat + cable2
j8601dcb1 makebedw + tugberth ; tugberth ; stretcherset
jf08b0787 tug ; restrap ; tug ; chocks
j8df96a0f sweep ; torchhull ; sweep + chocks
j2303a673 pushsled ; tug ; pushsled
jaeeafabb rinse + scrubhull ; scrubhull ; rinse + torchhull
j7082bc38 locklever ; meterfield ; foamtest
j4be778a8 pry + scancrate ; pushsled ; stackcrates
jdd36dce6 wipeglass ; torchseal ; meterfield ; log
j506d4937 tuglatch ; feelseal ; swipe1 + tuglatch ; dogdoor
jd21c5e3e swipe1 + locklever ; tuglatch ; swipe ; dogdoor
j905c480e scantag + count ; torchcrate ; tug ; manifest
jc834f94c dogdoor ; latch ; wheelseal ; swipe
ja7e77ebd roster ; idcheck
j9dbff36a tuglatch ; latch ; swipe1 ; log
j96feb804 swipe ; swipe1 + metercell ; swipe ; release
j33bd0c96 pry + countvial ; countbox ; meds + manifest
j520f575e scanpanel + swapcell ; wipelens ; sequence + dialfield
j52eeecae feelarm + gel ; pulse + hypo ; feelarm + bandage
j4bf55261 makebedw ; monitor ; instruments
jae2247e1 draw ; draw2 ; feelseal + dogdoor ; swapfilter
j01e30c1a scanbody ; swabcheek ; scanbody + chart
j4240f114 metervolt + testlamp ; pumptest ; dialo2 + capon
jcb36c4d4 pulse + listen ; draw + hypo ; bandage + chart
j65771ede torchlook + bolts2 ; feelwarm + bolts2 ; mopoil + meterp
j793c664f screwsout ; swapcart + screwsin ; slides + dialflow
j047c9d49 screwsout + swapfilter ; cleanport ; swapfilter + screwsin
j62c1c3ad feelair ; torchduct ; swapfilter ; feelair + log
jc8a52502 swapfilter ; slidesshut + dialp ; meterp
jddfc33ac feelair ; torchduct ; feelair ; slides
j9655c2ec watersample ; torchlook ; meterph
jbd35342c feedbreaker + screwsout ; wire + terminals ; feedbreaker
jd7cb6ae3 breakers ; tugcable ; feelwarm + metervolt
jad765e67 feelwarm ; tugcable ; metervolt ; terminals + log
j85b73fab feedbreaker ; teststuds ; feedbreaker + meteramp
j56489bb0 fourbreak ; metervolt ; cables ; fourbreak
j0b2bd21f metervolt ; toolsback ; swaptap + terminals
jfe506ab8 valveclose ; screwsout + swaptap ; valveopen
jb85621f6 tuglatch + breakers ; tugcable ; metervolt + log
ja0e253f9 countbox ; countfood ; countcan ; countbox + log
j737cdb70 plates + coffee ; plates ; cups
j95b93ae2 trays ; cup1 ; trays ; plates
j63802fe2 pry + countfood ; torchplant ; stackcrates
j6253346c rotate
jae33e1d0 crumbs ; sweepdust + crumbs ; mop
j40a3214e chop + serve ; trays ; plates
jced5f649 gasvalve ; testlamp + dialtemp ; stir + serve
j0722e41f metercell + swapcell ; weapons ; countgun ; sheet
j625fd362 idcheck ; swipe1 + idcheck
j7dc37889 wipelens + scanpanel ; dialzoom + scanpanel
j19567d33 trolley + waveon ; tuglatch + waveon
j45a9b560 torchseal ; waveon ; crateson + sheet
j19206aa2 tuglatch ; knock4 ; tuglatch ; torchseal + latch
j8869fc5f torchseal ; tuglatch ; trolley ; log
j063b5f06 dogdoor ; swipe1 + locklever
j5d22f88b meterfield ; dialfield ; meterfield ; screw1
j867ab7ec teststuds ; torchhull ; cleanport ; teststuds + log
j984e1d03 stick
jaa308c81 scrubhull + dialaim ; trimwheel + dialfield
j71503925 testlamp ; cleanport ; meterp ; testlamp + log
j4941ed9b wipeglass ; feedbreaker ; swipe1 + locklever
j48292312 wipelens ; dialfield ; swapcoil + screw1
jd9097417 books ; rejects ; feedbreaker + swipe1
j3486377b meterfield ; wipelens ; testlamp + meterfield
j0540f320 dialfield ; diallamp ; wipelens + diallamp
jf68bb366 padd + course ; tubes ; chart
j5d4674d4 samples + signcards ; scanrock + samples ; tubes
jbe328f23 pour ; vials ; pour3 ; drops
jfd2d09e3 samples ; latch ; tubes ; strap
jc0283aae swab ; wipepanel ; swab + log
j28fab06f swabcrate + drops ; scancrate ; swabcrate + drops
j563e0f80 tubes ; drops + sheet
j3b564b39 countvial ; meds ; countvial ; rotate + log
jc8c4ba2f makebed ; tugberth ; stretcherset ; towels
jf369841a hypos ; meds ; instruments
jee4ce1d0 scanbody ; pulse + oxim ; scanbody + chart
jd6b394cb blood ; blood + bandage ; tubes + stirmix
j898423f6 scanbody ; eyes + oxim ; swabcheek + chart
j958389e6 wipebed ; sterile ; instruments
jffec4117 monitor ; testlamp + metervolt ; sequence
j37f1bbc8 cleancut + dermal ; gel + bandage
je3392a89 meterok + log ; dialfield ; meterok + log
j9d087544 dialfield ; meterfield ; slides + log
jc8c18a5f plot ; ruler ; plot + log
j4f2c19a6 pulse ; cup1 ; hypo ; chart + makebed
j890c5350 metertemp ; badges ; swapcell ; badges + sheet
j8b8ba686 makebedw + monitor ; sterile + makebedw ; feelseal + dogdoor
j6d56e583 meds + latch ; hazardtape
j063f6d5d cleanport ; wipesteel + instruments ; sterile + instruments
jcac48421 feelarm + gel ; feelarm + hypo ; cleancut + bandage
jb53c9a7e teststuds ; metervolt ; swapcard ; tugcable + log
jb35e3cc7 swapcard ; screw1 ; dialsig + meterok
jea139705 countbox ; countcan ; toolsback + log
jc1b74bf0 log ; terminals + metervolt ; sheet
j66980eb2 teststuds ; wipepanel ; tugcable ; pakey
jc3b2f9a9 podseat ; bolts ; collars
j7e5722d9 makebedw + tugberth ; monitor ; gurney + tugberth
jb9ab3c45 locklever ; latch ; tuglatch + locklever
j051c5133 torchhull ; wipeglass ; torchhull + knock4 ; wipeglass + sequence
jbf0d8dd8 feelseal ; cleanport ; torchseal ; capoff + capon
jaff35c05 tug + restrap ; strap ; tug + manifest
jdf72576b scantag + push ; count ; stackcrates ; manifest
jd2ec1ae2 countfood ; countcan ; countbox + log
j96ba0a6a push ; hazardtape ; pushsled + decon
j937a78d2 rations ; patchkit ; crateson + sheet
jf588134c wheelseal + sealtape ; sealant + strap
jaef137dd rations ; cups ; rations
j4c613980 dialflow ; feelwarm ; log
j84886af0 metertemp ; trimwheel ; feelwarm + bolts2 ; log
j1744d28c stickout
jc3d07763 screwsout + torchlook ; cleanport ; torchlook + screwsin
j5bfd8881 pumptest ; dialp + feelwarm ; pumptest + log
jde412e3c boltsoff + cleanport ; cleanport + swapfilter + bolt1
j84c3eea9 countcan ; swapcan ; topup ; swapcan + log
j4d0e3fcf capsules ; carton + signcards ; caps
jf500c9c7 capsules + heatseal ; wipepanel ; heatseal
j94d0c18b countgun ; metercell + swapcell ; weapons ; sheet
j740dc904 wipeglass ; torchseal ; meterfield + log
j88bc0eff scantag + countbox ; tuglatch ; countbox + manifest
jec1b62ef waveon ; idcheck
jab77a1dc waveon ; gurney ; gurney + sheet
j90849d95 torchcrate ; sealtape ; tug ; wheelseal
j247be8d2 torchseal ; tuglatch ; swipe1 ; scanpanel + log
j46063e98 latch ; strap ; screwsin ; swipe1 + tuglatch
jf0fb2643 scancrate ; pry + scanrock ; swabcrate ; scanrock + sealtape
j4d7e3cd8 meterfield ; scandoor ; dialfield + meterfield
je7a57f61 tuglatch ; knock4 ; tuglatch ; latch ; breathers
jdc11e85d handcrank + stickaim ; dialaim
je35d792b counttubes ; tubes ; counttubes + sheet
j98b2718e scancrate ; scantag + torchcrate ; scancrate + log
j0145a71a undog ; feelseal ; torchseal + dogdoor ; latch
j82431c1e triage + wavecrowd
j2b3154d8 patchkit + breathers ; foamfire + dogdoor
j36c14d5e pakey ; breathers ; toolsback ; countbox + sheet
j30b1e4fd count ; scantag + count ; manifest
ja688eedb log
j464380af gurney ; scanbody ; dialfield + gurney
jac29ea43 foot ; dummy ; foot ; bolts2 + log
jdd4c0cb0 capoff + decon ; swapfilter + capon
jac15df61 wipelens + meterfield ; swapcoil + sequence
j2b41bbf5 swapcart ; swapfilter + dialfield
j2ac92e13 wipepanel ; meterfield ; dialsig
j5abcc0c8 boltsoff + wipelens ; meterfield + bolts3
j8a820edd dummy ; dummy + meterok ; log
j70c032be crateson ; pushsled ; crateson + sheet
ja2ad09bc metervolt ; tugcable ; breakers
j8a2e5ecb screwsout + cleanport ; swapcoil ; bolts2
jb9df6453 torchlook + metervolt ; swapcoil ; swapcoil + screw1
jda8b7a7a scantag + count ; torchcrate ; scantag ; manifest
jcd94b8f6 feelseal ; wipelens ; meterfield ; sequence + log
j26d7106a dummy ; locklever ; release
j65d65bfd feelseal ; sealant ; torchseal + dogdoor
j73a1a129 wipepanel ; dialp ; meterp + sheet
j2f490c75 trolley ; push ; trolley
j46343af4 knock4 ; feelwarm + bolts2 ; tug + log
j2e80f5b4 sealtape ; tug ; restrap ; tug + sheet
jea7b0814 roster
j152e523d folders ; manifest ; folders ; manifest
j6bd80bf2 orders ; padd ; course
j28598a0f handshake ; roster ; notes ; roster
`;
export const PLAN = Object.fromEntries((PLAN_TEXT.trim() + '\n' + DESK_TEXT.trim()).split('\n').map(l => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1).split(';').map(s => s.trim().split(/\s*\+\s*/))]; }));
/** the tool a job sends you to fetch, where the plan needs a different one from the job module's own */
export const TOOLFOR = { j1ba7a12c: 'broom', jae33e1d0: 'broom', j8ad3b7d1: 'mop' };
/** the steps at each site of a job, or null when it has no plan */
for (const k in REPAIRS) { PLAN['repair:' + k] = [REPAIRS[k].split(' + ')]; PLAN['repair:' + k + ':jct'] = [['screwsout', JUNCTION[k] || JUNCTION[''], 'screwsin']]; }   // broken ship systems (main.js mendByHand)
// what the dials on a log or a round read, by the room you are standing in
const DIALS = { sickbay: ['Oxygen', 'Suction', 'Bed heat'], lab: ['Freezer', 'Vacuum', 'Air'], engineering: ['Core heat', 'Coolant', 'Volts'], cargo: ['Air', 'Floor load', 'Heat'], stores: ['Heat', 'Damp', 'Air'], mess: ['Fridge', 'Oven', 'Water'], transporter: ['Pad heat', 'Volts', 'Buffer'], shuttlebay: ['Fuel', 'Cabin air', 'Door seal'], datacore: ['Core heat', 'Fans', 'Volts'], armory: ['Charge', 'Locker heat', 'Air'], brig: ['Field', 'Air', 'Heat'], arboretum: ['Damp', 'Light', 'Plant food'], workshop: ['Air line', 'Volts', 'Dust'], plant: ['Pressure', 'Air flow', 'Water'], holodeck: ['Grid volts', 'Emitters', 'Heat'], bridge: ['Air', 'Volts', 'Hull'], airlock: ['Inner side', 'Outer side', 'Seal'] };
const ODD = { pulse: 1, oxim: 1 };   // a pulse or an oxygen reading can be out of range where a chart follows to write it on
export function stepsFor(id, room) { const P = PLAN[id], dials = DIALS[room]; if (!P) return null; return P.map((g, i) => g.map(k => { const q = R[k]; if (!q) throw new Error(`plan ${id}: no recipe ${k}`); return { act: q.act, name: q.name, key: k, p: { who: i % 4, ...q.p, ...(dials && q.p.read ? { rows: dials } : null), ...(ODD[k] && P.flat().some(j => R[j]?.p.read || j === 'chart') ? { odd: 0.4 } : null) } }; })); }
/** every step of the jobs whose id contains q ('' = one of every recipe): the gallery (viewer-hands.html ?job=) */
export function stepsOf(q) { const [q0, from = 0, n = 999] = q.split(':'); if (q0.startsWith('recipes')) return Object.entries(R).filter(([k]) => !q.includes('=') || q.split('=')[1].split(',').some(m => k.startsWith(m))).slice(+from || 0, (+from || 0) + (+n || 999)).map(([k, v]) => ({ act: v.act, p: { who: 0, ...v.p }, name: k })); return Object.keys(PLAN).filter(k => k.includes(q)).flatMap(k => stepsFor(k).flat().map(s => ({ ...s, title: s.name, name: k + ' ' + s.key }))); }
