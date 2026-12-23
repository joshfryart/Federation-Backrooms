// The console and desk jobs done by hand (docs/hands.md): same format as js/hands/plan.js, one group of steps per job because it is done where the station is.
// A ship's desk work is still hands: faders, keys, sticks, stamps, a finger down two lists, cards moved about a touch screen, a key held down while you talk.
const r = (act, name, p = {}) => ({ act, name, p });
export const DESK = {
  fpower: r('faders', 'Share out the power', { pic: 'rooms', labels: ['SENSORS', 'DECKS', 'LABS'] }), fsick: r('faders', 'Give sickbay the power', { pic: 'rooms', labels: ['SICKBAY', 'DECKS', 'LABS'] }), fsens: r('faders', 'Feed the sensor bus', { pic: 'wave', labels: ['SENSORS', 'EPS', 'DECKS'] }), ftrans: r('faders', 'Bring the pad feed up', { pic: 'flow', labels: ['FEED', 'BUFFER', 'COILS'] }), fair: r('faders', 'Balance the air', { pic: 'flow', labels: ['AIR', 'HEAT', 'DAMP'] }), fo2: r('faders', 'Raise the oxygen', { pic: 'flow', labels: ['LAMPS', 'FEED', 'O2'] }), fcool: r('faders', 'Trim the reactor', { pic: 'flow', labels: ['COOLANT', 'INJECT', 'OUTPUT'] }), fdata: r('faders', 'Share out the computer', { pic: 'wave', labels: ['SCANS', 'STORE', 'LINK'] }), fcomm: r('faders', 'Set the levels', { pic: 'wave', labels: ['GAIN', 'TONE', 'LEVEL'] }), farray: r('faders', 'Line up the array', { pic: 'dish', labels: ['X', 'Y', 'Z'] }), fbeam: r('faders', 'Energise: slide them up', { pic: 'beam', labels: ['PHASE', 'LOCK', 'BEAM'], note: 'Slide each one up into the green to energise' }), fthrust: r('faders', 'Set the throttles', { pic: 'thrust', labels: ['PORT', 'MAIN', 'STBD'] }), fbrake: r('faders', 'Bring her down gently', { pic: 'land', down: 1, labels: ['SPEED', 'LIFT', 'THRUST'], note: 'Ease each one down into the green' }), fshed: r('faders', 'Shed the load', { pic: 'rooms', down: 1, labels: ['HEAT', 'LIGHTS', 'LIFTS'], note: 'Pull each one down into the green' }), fdamp: r('faders', 'Balance the dampers', { pic: 'flow', labels: ['FORE', 'MID', 'AFT'] }), fgrid: r('faders', 'Trim the holo grid', { pic: 'rooms', labels: ['LIGHT', 'FORCE', 'SOUND'] }), freq: r('faders', 'Set the filters', { pic: 'wave', labels: ['LOW', 'MID', 'HIGH'] }),
  kcode: r('keypad', 'Key in the order code', { tag: 'CODE' }), keta: r('keypad', 'Key in the arrival time', { tag: 'ETA', of: 'time' }), kcoord: r('keypad', 'Key in the coordinates', { tag: 'GRID', n: 2 }), ktotal: r('keypad', 'Key in the total', { tag: 'TOTAL' }), kauth: r('keypad', 'Key in your authorisation', { tag: 'AUTH', digits: 5 }), klot: r('keypad', 'Key in the lot number', { tag: 'LOT', digits: 5 }), kfreq: r('keypad', 'Key in the frequency', { tag: 'FREQ' }), kpattern: r('keypad', 'Key in the pattern number', { tag: 'PATTERN', digits: 3 }), kcourse: r('keypad', 'Key in the heading', { tag: 'HEADING', of: 'head', digits: 3, n: 2 }),
  spled: r('spot', 'Check the ledger', { heads: ['LEDGER', 'RACK'] }), spman: r('spot', 'Check the manifest', { heads: ['MANIFEST', 'COUNTED'] }), splog: r('spot', 'Compare with last watch', { screen: 1, heads: ['LAST WATCH', 'NOW'] }), spdata: r('spot', 'Check the copy', { screen: 1, heads: ['ORIGINAL', 'COPY'], words: ['A', 'B', 'C', 'D', 'E', 'F'] }), spchart: r('spot', 'Check scan against chart', { screen: 1, heads: ['CHART', 'SCAN'], words: ['ROCK', 'DUST', 'MOON', 'COMET', 'BUOY', 'STAR'] }), spser: r('spot', 'Check the serial numbers', { swap: 1, heads: ['LEDGER', 'STAMPED'], words: ['ZP-1', 'RF-2', 'SD-3', 'ZP-4', 'RF-5', 'SD-6'] }), spros: r('spot', 'Check the roster', { units: Array(6).fill(' h'), heads: ['ROSTER', 'WORKED'], words: ['DIAZ', 'NG', 'VALE', 'ORR', 'KAUR', 'REYES'] }), spdrug: r('spot', 'Check the drug register', { heads: ['REGISTER', 'SHELF'], words: ['HYPO', 'BURN', 'PAIN', 'SEAL', 'CALM', 'COLD'] }), sptest: r('spot', 'Find the bad readings', { units: [' A', ' V', '°', ' L', ' kPa', ' Hz'], screen: 1, heads: ['SPEC', 'TEST'], words: ['AMP', 'VOLT', 'TEMP', 'FLOW', 'BAR', 'FREQ'] }), spfix: r('spot', 'Correct the fault list', { swap: 1, heads: ['FAULT LOG', 'FORM'], words: ['DECK', 'PIPE', 'LAMP', 'DOOR', 'VENT', 'LIFT'] }), spvital: r('spot', 'Spot who has changed', { screen: 1, heads: ['MORNING, BPM', 'NOW, BPM'], words: ['BED 1', 'BED 2', 'BED 3', 'BED 4', 'BED 5', 'BED 6'] }),
  approve: r('stamp', 'Stamp them approved'), received: r('stamp', 'Stamp them received', { word: 'RECEIVED' }), logged: r('stamp', 'Stamp them logged', { word: 'LOGGED' }),
  assign: r('place', 'Move each name to its team', { note: 'Slide each name under its own team', set: 'board', what: 'tile', n: 4, match: 1, size: 0.15, tags: ['OPS', 'ENG', 'MED', 'SEC'], cols: ['blue', 'amber', 'teal', 'red'], mk: '#8fd8ff' }), shifts: r('place', 'Fill the watches', { set: 'board', what: 'tile', n: 3, match: 1, size: 0.18, tags: ['DAY', 'SWING', 'NIGHT'], cols: ['amber', 'purple', 'blue'], mk: '#8fd8ff', note: 'Move each name to the watch on its tile' }), urgent: r('place', 'Put them in order', { set: 'board', what: 'tile', n: 4, match: 1, size: 0.15, tags: ['LEAK', 'SPARK', 'NOISE', 'SCUFF'], cols: ['red', 'orange', 'amber', 'teal'], mk: '#8fd8ff', note: 'Worst first: move each fault to its place in the queue' }), route: r('place', 'Send each one where it belongs', { tgt: 'tray', what: 'folder', n: 4, match: 1, tags: ['NAV', 'OPS', 'MED', 'SCI'], note: 'Drop each paper in the tray with its name' }), depts: r('place', 'Set the order of the tests', { note: 'Slide each test under its number', set: 'board', what: 'tile', n: 4, match: 1, size: 0.15, tags: ['1', '2', '3', '4'], cols: ['blue'], mk: '#8fd8ff' }), windows: r('place', 'Book the windows', { set: 'board', what: 'tile', n: 3, match: 1, size: 0.18, tags: ['0800', '1200', '1600'], cols: ['teal'], mk: '#8fd8ff', note: 'Slide each booking to its hour' }), cart: r('swap', 'Load the data cartridge', { skin: 'cart', n: 3, binName: 'USED', note: 'Pull the used cartridge and drop it in the tray' }), triagetags: r('place', 'Hang the triage tags', { note: 'Hang each tag under its own colour', set: 'peg', what: 'card', n: 3, match: 1, tags: ['RED', 'AMBER', 'GREEN'], cols: ['red', 'amber', 'green'], size: 0.18 }), targets: r('place', 'Pin the targets', { set: 'chart', what: 'ball', n: 3, size: 0.09, tgt: 'hole', mk: '#8fd8ff', note: 'Set each pin on the chart' }), holo: r('place', 'Load the program', { what: 'chip', n: 2, size: 0.13, tgt: 'tray', base: 'gun', note: 'Drop the program chips in the reader' }),
  fly: r('dock', 'Fly the course', { scene: 'stars', note: 'Lean the stick and fly her through each gate. Ease off early: she slides' }), docking: r('dock', 'Bring her onto the marks', { scene: 'dock', n: 2, note: 'Lean the stick and line up with the port. Ease off early: she slides' }), orbit: r('dock', 'Slide into orbit', { scene: 'planet', note: 'Lean the stick onto the orbit mark and settle there. Ease off early', c: 'blue' }), lockon: r('dock', 'Lock onto the signal', { scene: 'planet', n: 2, c: 'amber', note: 'Steer the cross onto the signal and hold it there' }), aim: r('dock', 'Aim the dish', { scene: 'dish', n: 2, c: 'teal', note: 'Steer the dish onto the target. It is heavy: ease off early' }), fly3: r('dock', 'Fly the test pattern', { scene: 'stars', note: 'Lean the stick and fly her through every gate. Ease off early: she slides', n: 3 }), pilotin: r('dock', 'Land her on the pad', { scene: 'pad', note: 'Lean the stick over the pad and hold her there while she settles', n: 2, c: 'orange' }), heading: r('stick', 'Hold the heading', { name: 'HEADING', c: 'blue' }), hover: r('stick', 'Hold station', { name: 'DRIFT' }), lockhold: r('stick', 'Hold the lock', { name: 'LOCK', c: 'amber' }),
  announce: r('press', 'Make the announcement', { skin: 'talk', n: 1, hold: 1.8, c: 'blue', name: 'ALL DECKS', lines: ['All hands: stand by at your stations.', 'All decks: this is a drill.', 'Attention all decks: report in.'], note: 'Hold the key down while you speak' }), callbridge: r('press', 'Call the bridge', { skin: 'talk', n: 1, hold: 1.4, c: 'blue', name: 'BRIDGE', lines: ['Bridge, all is well down here.', 'Bridge, the work is done.'], note: 'Hold the key down while you speak' }), callsick: r('press', 'Call sickbay', { skin: 'talk', n: 1, hold: 1.4, c: 'teal', name: 'SICKBAY', lines: ['Sickbay, one coming to you.', 'Sickbay, please stand by.'], note: 'Hold the key down while you speak' }), callchiefs: r('press', 'Call each department', { n: 4, hold: 0.6, c: 'blue', labels: ['ENG', 'OPS', 'MED', 'SEC'], replies: ['running smooth.', 'all green here.', 'beds are quiet.', 'nothing to report.'], note: 'Hold the lit key and wait for the answer' }), callship: r('press', 'Hail them', { skin: 'talk', n: 1, hold: 1.8, c: 'purple', name: 'HAIL', lines: ['This is a Starfarer ship. Come in.', 'We read you. Please answer.'], note: 'Hold the key down while you hail' }), alert: r('lever', 'Set the alert', { skin: 'alert', a0: 0.9, a1: -0.9, hc: 'yellow', note: 'Swing the alert switch right over' }), acks: r('press', 'Clear the lamps', { skin: 'tile', n: 6, hold: 0.25, note: 'Push each lamp as it lights' }), stations: r('press', 'Check each station answers', { n: 4, hold: 0.5, labels: ['HELM', 'OPS', 'NAV', 'COMM'], replies: ['answering.', 'here and ready.', 'reading you.', 'loud and clear.'], note: 'Hold each lit key until they answer' }), deadman: r('press', 'Hold the test key', { skin: 'load', n: 1, hold: 3, name: 'LOAD TEST', note: 'Hold it down until the test ends' }),
  brief: r('talk', 'Go through it with them', { say: 'brief', uni: 'gold' }), report: r('tick', 'Write the report', { write: ['Full test, all decks', 'Two small faults', 'Fix both, test again'], name: 'Report', rows: ['What was done', 'What was found', 'What is next'] }), summary: r('tick', 'Write the summary', { write: ['Strong, clean signal', 'One dark patch', 'Nine in ten'], name: 'Summary', rows: ['Results', 'Gaps', 'How sure we are'] }), rounds: r('tick', 'Log the round', { name: 'Rounds', read: 1, rows: ['Deck heat', 'Air', 'Water'] }), listen3: r('talk', 'Listen to them', { say: 'listen', uni: 'teal' }), faultlist: r('tick', 'Write up the faults', { write: ['Junction, deck 3', 'Works, runs warm', 'Engineering, today'], name: 'Fault list', rows: ['Where', 'How bad', 'Who fixes it'] }), standing: r('tick', 'Sign the orders', { name: 'Orders', rows: ['Read through', 'Changes marked', 'Agreed'] }), requis: r('tick', 'Fill in the order', { write: ['Filters and sealant', 'Twelve of each', 'End of the watch'], name: 'Requisition', rows: ['What is short', 'How many', 'Needed by'] }),
  ruler: r('trace', 'Rule the line', { skin: 'chart', rule: 1, path: 'line', tool: 'marker', c: '#d8301c', lw: 0.012, sound: 'pencil', note: 'Rule the course line in one go' }), arc: r('trace', 'Draw the orbit', { skin: 'chart', path: 'ring', tool: 'marker', c: '#d8301c', lw: 0.012, sound: 'pencil', note: 'Take the compass right round' }), grid: r('trace', 'Mark out the survey area', { skin: 'sky', path: 'box', tool: 'finger', c: '#7bf09a', lw: 0.02, sound: 'pencil', note: 'Draw round the survey area' }), findsig: r('scan', 'Search the screen', { skin: 'sky', tool: 'finger', n: 3, note: 'Move slowly over the display. Hold where it sings' }), micro: r('scan', 'Search the slide', { skin: 'tank', tool: 'probe', n: 3, W: 0.5, H: 0.36, note: 'Move slowly over the slide. Hold where it sings' }), shutter: r('shine', 'Watch the shadows', { skin: 'crate' }), file: r('wipe', 'File the edge smooth', { skin: 'steel', tool: 'rasp', scrub: 1, H: 0.2, dirt: '#d8a04a', note: 'File back and forth until the rough edge is gone' }), wipepins: r('wipe', 'Clean the contact pins', { skin: 'pins', W: 0.5, H: 0.28, scrub: 1, dirt: '#7a8a4a', note: 'Brush the pins back and forth until they shine' }), herbs: r('chop', 'Chop the herbs', { c: 'green' }), grind: r('stir', 'Grind it down', { skin: 'mortar', c: '#3f9a52', note: 'Work the pestle round and round until the leaves are paste' }), chopveg: r('chop', 'Chop the vegetables', {}), broth: r('stir', 'Stir the broth', { c: 'brass' }), salt: r('carry', 'Season it', { src0: 'sack', dst: 'bowl', tool: 'scoop', c: 'white', n: 2, note: 'Take a pinch from the sack', note2: 'Now into the bowl' }), spoonfood: r('carry', 'Dish it up', { dst: 'plate', c: 'amber', note: 'Take a scoop from the pot', note2: 'Now onto a plate' }), broths: r('pour', 'Fill the broth cups', { n: 3, c: '#e0b050', jug: 'steel' }), lids: r('crank', 'Seal the lids', { note: 'Screw each lid down until it stops', jars: 'cream', on: 'bench', c: 'teal', n: 4, skin: 'cap', turns: 0.8 }), packfood: r('place', 'Pack the meal kits', { note: 'Pack one thing into each tray', set: 'table', nomat: 1, what: ['ration', 'bottle', 'fork'], n: 3, tgt: 'tray' }), shoot: r('dock', 'Hold the sights on the target', { scene: 'range', n: 3, c: 'red', note: 'Move the phaser until the cross sits on the target. Hold it steady to fire' }), tie: r('strap', 'Lash it down', {}), dressings: r('place', 'Shelve the dressings by size', { note: 'Read the size and shelve each one under it', set: 'shelf', what: 'bandage', n: 3, match: 1, tags: ['S', 'M', 'L'], size: 0.19 }), specimens: r('place', 'Put the cases away', { note: 'Cold, dry or hold: read the tag and shelve it', set: 'shelf', what: 'case', n: 3, size: 0.22, match: 1, tags: ['COLD', 'DRY', 'HOLD'] }), suits: r('place', 'Hang the suits up', { note: 'Hang each piece on its hook', set: 'peg', what: ['helmet', 'boot', 'helmet'], n: 3, size: 0.18 }), gelglass: r('pour', 'Fill the flask to the line', { c: 'purple', jug: 'white' }), stamps: r('stamp', 'Seal the envelopes', { word: 'CAPTAIN' }), presses: r('lever', 'Pull the press down', { skin: 'press', a0: 0.9, a1: -0.9, stiff: 1, note: 'Haul the press handle all the way down' }), blanket: r('sheet', 'Lay a blanket out', { c: 'purple' }), water: r('pour', 'Pour them some water', { n: 2, c: '#a8e0f0' }), chess: r('place', 'Set the board up', { note: 'Set each piece on its square', set: 'chess', gap: 0.16, what: 'ball', n: 4, size: 0.1, cols: ['white', 'red'] }), paddles: r('wave', 'Guide the pilot in', { craft: 1, left: 'Go left', right: 'Go right', note: 'Watch the lights and wave the pilot the way the arrow points' }), passes: r('wave', 'Check the passes', { card: [['EXPIRED', 'WRONG|DECK', 'NOT|VALID'], ['CREW', 'MEDICAL', 'CLEARED|TODAY']], left: 'No pass', right: 'Let in', note: 'Read each pass and wave them the right way' }), reaction: r('press', 'Time their reactions', { n: 6, hold: 0.2 }), breathe: r('press', 'Breathe with them', { skin: 'lungs', n: 3, hold: 2, shuffle: false, c: 'teal', labels: ['IN', 'HOLD', 'OUT'], note: 'Hold each one down: breathe in, hold, breathe out' }), cuff: r('pump', 'Pump up the blood pressure cuff', { unit: 'mmHg', c: 'blue', bulb: 1, note: 'Squeeze the bulb, let go, squeeze again: stop in the green' }), shutdoor: r('lever', 'Shut the door', { skin: 'hatch', a0: 0.9, a1: -0.9 }),
};
export const DESK_TEXT = `
j3dd19ace meteramp + swaptap + terminals
jd733557b sptest + urgent
j3a494f50 fourbreak + fsens
j19ac486a feelwarm + rounds
jef8bc694 deadman + sptest
j908cbaac screwsout + breakers + meteramp
jfed413bd bolts2 + ftrans
ja489336e fair + valveclose
jca28d7ac spfix + approve
j3d64e408 wipescreen + teststuds
j2c622824 trimwheel + locklever + dialv
j0f62e777 valveopen + fcool
j684635b7 passes + swipe1
j3953f1bc spser + weapons
jddfd8728 kcode + weapons
j14ba2392 shoot + dialzoom
jd1032b00 countgun + spser
jf498f9c4 sptest + report
j36e5c711 metercell + shoot
ja47c5f09 countgun + spled
jf8c42c38 spser
j261fe1ae vials + orders
j4f8990b2 meterfield + fo2
jf1755d84 findsig + fo2
j8cd774c3 herbs + grind + gelglass
j8a507ef3 torchplant + spdata
j5435b554 fo2 + valveopen
j6f4775ef tug4 + restrap
j60fdf9b1 spman + ktotal
j2d4672be pushsled + stackcrates
j6eab5f28 metertemp + specimens
ja283bcf4 torchcrate + sealtape
j9453b2df scantag + pry + pushsled
jff2d5ccf scantag + stackcrates
j8ba66eb2 rotate + meds
j8e6958a6 countbox + rations + ktotal
je7cc4dca crateson + tug
j136855fc strap + restrap
j61ec06ef scantag + strap + spman
jf5d874c1 cart + spdata
je12928d6 dialsig + spchart
j167f8bc3 cart + freq + findsig
je09d22c1 ruler + kcourse
j17563696 plot + kcourse
j093666be spchart + ruler
jaecfcd1c splog + plot
j058e8019 grid + targets
j96123893 plot + aim
j27b6a26b splog + callbridge
j52e5e015 valveopen + stickout
j61fa8e36 fsick + callsick
j848284e4 fsens
j92fb66f8 urgent + assign
je457fe1d callchiefs + approve
je5b4a846 feedbreaker + fpower + sptest
j60988aab fshed + breakers
j6c2550cf spfix + faultlist
jdcecf9ed assign + shifts
j0a47245c brief + stations
j48a45a50 brief + kcourse
j48276a59 fdamp + acks
j100e0b1e findsig + plot
j6797f3d1 docking
j64bc241a spros + stations
j0e09e3a7 heading + callbridge
j93f28abf plot + ktotal
jdd0107b2 plot + kcourse
jb771efe0 grid + plot
jd4c2fab1 keta + announce
je58e98be keta + callbridge
jc4c2fcb2 spdata + callbridge
j5ad36338 sptest + report
j14067209 splog + stations
j958b2090 fthrust + fdamp
j924e1264 windows + approve
j151dc448 locklever + micro + sptest
jec8eee67 ktotal + brief
j494e2e93 crateson + brief
j59b3e7ab reaction + eyes
j019eb533 blood + tubes + micro
jb2a1497d spdrug + requis
je66b1cd4 spvital + summary
j9667bafd countvial + spdrug
j2816be78 instruments + meds + heatseal
j0f687660 triagetags + gurney
j45d1d785 spvital + callbridge
jb7544acf assign + callchiefs
jbfedf57a sptest + kauth
je0bed29c alert + announce
j0c56be9b announce + alert + acks
j2dfcd1f5 fsens + docking
jc93075e9 shifts + approve
jfeed9b5d kauth + callship
j1371aebc targets + brief
j4b9bccab announce + standing
jb93cd541 spman + plot
j78fdf62f callchiefs + standing
jbf6d9eb1 splog + approve
j034acb95 acks + announce
j6ccbddc9 callchiefs + splog
j1946b2a4 announce + route
jc1ea3b2b depts + callchiefs
jdbf8d15b sptest + brief
j759e4221 kcourse + fthrust
j58b3d82a spman + received
j4f33cb2e logged + standing
j03964f37 acks + pakey
j41e066c9 kfreq + callship
j212abe72 cables + fcomm
j436caf95 dialsig + callbridge
j18bcfd5a kfreq + dialsig + callship
jae27c97b fcomm + announce
je46e4119 orders + callbridge
j33c0299b cables4 + spdata
j8bf27216 urgent + assign
j7d3045d8 freq + findsig
j05aa495c spman + callship
jb136bfd2 fdata
j2ab973b7 cart + spdata
j72bf1c7a cart + spdata + kauth
j9bdee00e tugcable + stations
j03f23967 cables + fcomm
j7b352424 route + logged
jc48ff13a spdata + cart
jcbb6d781 rejects + fdata
j2bdfdde9 cart + spman + kauth
jc1a6032d fdata + kauth
j3d476c01 splog + sequence6
j2d874430 fourbreak + stations
jd32a3047 spfix + faultlist
j236259fb screwsout + swapcart + screwsin
jbd169216 pour + chopveg + stir
j3a6f5bd1 chopveg + stir + spoonfood
j0a04db53 stir + salt + serve
j196effbc broth + broths + trays
jcab83129 stir + spoonfood + plates
jf19a49ad pump + broth + lids
jea4b8415 packfood + heatseal + dialtemp
jbcec8c85 pry + countfood + rotate
j4c604a6a sptest + faultlist
j300587f0 countfood + requis
jcc3c7a55 metercell + swapcell
jf122db85 passes + shutdoor
j49280610 passes + count
j551a74e2 feelseal + spman
j51cfb62a shifts + swipe1
jcb7727c0 alert + sequence + acks
j586b6464 urgent + callbridge
jb5ea2db8 dialfield + meterfield
j3fc77db8 teststuds + meterfield + acks
j906e8439 scanpanel + meterfield
j214251af breathe + cup1
jc6f13793 water + blanket + listen3
j08772bed notes + report
jf980cb38 cup1 + listen3
jf1bcdb9c coffee + listen3
jcb23e5bf coffee + chess + listen3
ja5659b7d spros + report
jb4a853bd water + listen3
j3d173979 cup1 + breathe
j3915aeca spros + reaction
j54391a8e samples + drops + micro
jaf4cb520 findsig + plot
j996c92e1 targets + brief
jb2bfbf32 dialsig + farray
j6314b14a spchart + arc
j9e7d8376 summary + padd
je7f4dc5c sequence6 + swapcard
j82de82b3 sptest + report
jdaa67386 freq + findsig
j499c0e91 findsig + rounds
j72a81b49 aim + freq
j7d0648bd grid + findsig
jabcedbca spchart + approve
j5206abc1 trolley + push + hazardtape
j0b5f5a2d boltsoff + swaptap + bolts3
j96598712 patchkit + latch
j13cb3a83 countbox + spled
j39f47f4a presses + file
j78abb71c locklever + meterfield + meterp
jee6281dd push + hazardtape
j7b925524 torchhull + announce + locklever
j5031ddb9 paddles + chocks
je679f971 suits + feelseal
j5b4eacdc undog + gurney
j4ea89268 pushsled + restrap
j62c31c78 sequence6 + torchhull + sheet
je12e72e2 countgun + spser
j0d08dae7 countgun + spled
jb6f7b8b9 passes + shutdoor
j8468f222 waveon + gurney
j28e3e2ce waveon + swipe1
j951bc7a4 cups + listen3
j7ef1e2a9 keta + report
j71f9946a passes + swipe
j4a28bba2 shifts + spros
j0903074b torchseal + tuglatch
je4429310 monitor + pulse
j30633385 spvital + ktotal
jfa8d6c74 countvial + spdrug
j8565a3c5 drops + micro
j7eb3f5a2 cuff + listen
j408f8c21 oxim + triagetags
j515b2eda eyes + cuff + chart
j7f1bd2c0 countvial + spdrug
je09aa152 fo2 + nutrient
j45f20165 metertemp + valveopen
jfe9fb131 fourbreak + sptest
jc217b9e4 meterflow + splog
jad278f1a meterp + rounds
j6d86a3cd fo2
j7eafbf36 acks + swapcell
j078b55e6 spfix + faultlist
j4c9d5787 fair + dialflow
j518140dc fair + slides
j4d894724 slidesshut + acks
jccd88a11 metertemp + slides
j1fd87331 fpower
j88dcc361 sptest + ktotal
jbf767683 fourbreak + fsens
j87cdd6b1 deadman + breakers
jb122e77c splog + ktotal
j59cc1885 metertemp + fshed
jd0070ad5 countfood + rotate
j9b008c22 serve + plates
jb7ef5905 stir + spoonfood + dialtemp
j0bb0f8b0 chopveg + stir + serve
j90b1c1b7 packfood + heatseal
j16e89aab spoonfood + broths
j8163e835 dialtemp + metertemp + meterok
j9952c644 trolley + rations
j3f3a96ef sterile + scrubrange + wipesteel
jc3ca4100 serve + trays
j99053835 stackcrates + countbox
j6cf44699 countgun + metercell + weapons
je297984e trolley + received
je64fb942 passes + locklever
je65693a7 wipeglass + rounds
jef201f93 passes + rounds
jccd63c25 feelseal + spman
jb78a0e1d aim + dialfield
j69f30bee fthrust + fly
j20635452 hover + callchiefs
j51f6bb3d fbrake + docking
j1660aec9 fthrust + heading
j7f280705 fly3 + fbrake
jad912e02 heading + rounds
j930c5169 hover
j0860cf6a hover + locklever
j9d2eec5d plot + kcourse + fly
j28e87406 fly3 + sptest
jc65ac26a fbrake
jdd1daa19 sptest + report
j1ae76e70 spdata + rejects
jca1bdc77 spdata + route
j84659b2e stackcrates + tie
j6607738b fshed + holo
j2503e9e8 windows + fgrid
j8e9deaf3 countcan + requis
j74da8a8a holo + fgrid
jc0938bd9 fgrid + lockhold
ja0097d83 release + meterfield
j5b106333 samples + micro
jd03cbad3 dialzoom + meterok
j958fb198 swab + micro
j6e1e6edf logged + route
jbd9010b7 samples + dialzoom + rounds
j645e1e5f tubes + drops + micro
j1ca395c5 scantag + tubes
j76548e43 summary + callbridge
j76202226 deadman + acks
j693b6187 teststuds + meterp + holo
j296722ee tugberth + gurney + chart
j44e5ed75 makebedw + sterile + hazardtape
j996c77b3 makebedw + triagetags
jb25b2ca9 pulse + spvital
je0aeebf3 windows + keta
j911d8652 ruler + docking
je73501f4 plot + hover
j04cad455 aim + ruler
je08ffa03 ruler + kcourse
jda8007f7 arc + orbit
j1eab9209 grid + ruler
j2b14b843 plot + kcourse
jc87c73b0 ruler + ktotal
jddeebda3 aim + spchart
j4da0679d keta + callship
j741d41d1 fly3 + rounds
je5e64bcb spchart + targets
j7f757415 sptest + report
jf570a8d9 holo + sptest
jf98bf84d vials + draw + water
jadae7a7e countvial + spdrug + kauth
j5dc9cb3d pulse + spvital + chart
jef4dbf18 badges + scanbody
j534dd1c4 dressings + countbox
j0a781cb1 feelarm + splint + hypo
j69354628 pulse + triagetags
j824641ff cup1 + notes
jabe4de27 sequence + sheet
j870c5c7a wipepanel + kcoord
j7b3d0994 sequence6 + callbridge
j4c3e84ed fsick
j78a40713 fsens + fdata
j4110ae9e urgent + route
jb5af51b9 fcomm + callship
j83003297 spman + sheet
jde55ec0a windows + fdata
j7fe9d25a sequence6 + sptest
j6e6255a3 windows + callbridge
jd349d1fb callchiefs + fpower
j30cf3e80 pushsled + strap + spman
j0d6c6ffe fthrust + fly + fbrake
j44b78197 spfix + urgent
j3111351b pumpfuel + rounds
ja2e4267c cable2 + sequence6
j397a8ed3 locklever + fthrust + fly
je8bec1db pilotin + cart
j4ec44f8d fthrust + fly3 + pilotin
j9b52d2b6 kcourse + fly
j7db5e656 meterp + locklever
j98ee0c9c fbrake + pilotin
j9fc0e187 acks + sequence
je9ce0fa7 countfood + metertemp
j61e9a3dc towels + meds + trolley
jf50ba07b spman + kauth
j3a3bdef8 teststuds + specimens
j46514044 spled + ktotal
j12348828 countbox + spled
j45c3115c kpattern + metertemp + trays
jfb292342 countcan + rejects + swapcart
j2cf7b93b requis + rations
j557c075b rotate + trolley
j0fd8d189 waveon + tug4
j9cc91cee toolsback + spled
jdbf9520c splog + rounds
j09e3a8ca valveopen + feedbreaker + fcool
j99d6e8f3 trimwheel + fcool
jdc8b5787 stickout + dialtemp
j722fb9a9 fcool + deadman
j32353108 fsick + breakers
jd4c445bd fsens + dialv
j47d5b216 splog + report
j8e1a3011 dialflow + stickout
j3011c41e metertemp + feelwarm
j134559f0 kpattern + spled + trays
j0b594aac kpattern + ktotal + packfood
jcb2bc546 cart + dialtemp
j03de2d46 screwsout + meteramp
j682e3bf2 screwsout + meterok + rejects
jba1ba96f kpattern + presses
j9b950520 scantag + countcan + spman
j7d5940ff splog + wipepanel
j3aa00bd1 kpattern + wipelens + sptest
jd93e4faa cable2 + sequence6 + deadman
jb6fe3df8 kpattern + file
j45e81ccb countcan + swapcan
j8e476ae3 dialfield + acks
j2329e3eb scanpanel + splog
j951fe85c hazardtape + passes
j739b44fe passes + count
j66f73631 passes + waveon
j985012a2 announce + acks
jffc89509 metercell + swapcells
jcb85e440 farray + aim
j7bd49a76 farray
j1d6b0d7d findsig + spros
je33f3028 aim + findsig
j5a60fa12 freq + findsig
j1b4582e5 route + padd
jee84ab9a findsig + callsick
j3ecdcfcd findsig + callbridge
j86411837 sptest + report
j56b4e8f0 findsig + splog
j6285208c freq + dialsig
j26529481 findsig + plot
j108adde6 aim + acks
j864436b0 shifts + spros
j7170acf9 brief + kits
jddaa1d3f assign + callsick
j13d4cc60 sptest + report
jde5e1ae7 acks + splog
jf04d89b4 spros + shifts
j8d8d25b2 spros + shifts
jb091e434 callchiefs + sheet
j55da4bcc spman + kauth
j64b11f91 stations + rounds
jcc8614f0 spdata + sheet
j2ea72b4d rounds + torchseal
j144d11ea kcoord + fbeam
j640b4fc6 screwsout + wipepins + screwsin
ja8d6ad7a brief + fbeam
j58b5ed55 sequence6 + meterfield + fbeam
jf0cb2b2b lockon + lockhold
jf7fd3dd4 kcoord + fbeam
j4d972b14 lockon + fbeam
jebb2a84a sptest + report
j7e9a7ad7 locklever + lockon + fbeam
j537a1891 spman + rejects
jf345395c meds + kcoord + fbeam
j15e9b8ec tugberth + kcoord + fbeam
jaab96566 specimens + fbeam
j4cd8b173 sweep + lockhold
jd7d2c203 valveopen + scanpanel + valveclose
j02ec7e67 screwsout + meterfield + screwsin
jf52fcd21 lockhold
j017a3196 meterfield + cable2
je1b29829 beacon + lockon
j44ec6618 spfix + faultlist
j5ebbe30a crateson + meterok + spman
j685e6670 alert + stations + announce
j8cbdde04 depts + approve
j38b2f548 targets + windows
jac316f07 depts + brief
j18a41971 splog + fsens
j0f64746f urgent + approve
j99309447 route + faultlist
j597a5d02 stations + standing
j83cd7710 spros + callchiefs
je1b8d2fd shifts + approve
j07353e5a spros + shifts
je78ce30e deadman + release
j5ea60612 brief + callchiefs
j7b826fbe assign
j6f75aeee alert + acks + keta
jd161d960 windows + brief
jf4a6b5fe kpattern + coffee + cup1
j80d3abb4 windows + pakey
jd3dfff59 route + stamps
jcbeb0593 count + summary
je54d40dc spfix + summary
j2573aa3a spdata + summary
jf9b41ba5 orders + logged
ja2c6c3e2 kpattern + approve
j11a8317b kfreq + callchiefs
j6579bc2f route + padd
ja9588ba2 acks + rounds
j13994705 assign + spros
jf378e001 shifts + logged
`;
// Broken ship systems, mended by hand: the steps at the system's own hardware, and the one fix behind a wall junction's cover
export const REPAIRS = {
  alert: 'screwsout + cables + testlamp', helm: 'screwsout + swapcard + stickaim', dampers: 'bolts3 + fdamp', computer: 'swapcard + sequence6', comms: 'cables4 + dialsig', transport: 'swapcoil + fbeam', reactor: 'valveclose + swapcoil + valveopen + fcool',
  eps: 'breakers + swaptap + meteramp', gravity: 'bolts + dialfield', lifts: 'swapcell + handcrank + testlamp', life: 'swapfilter + slides + dialo2', coolant: 'valveclose + weldring + pump', lighting: 'breakers + diallamp', security: 'cable2 + swipe1 + teststuds',
  armory: 'swapcell + metercell', sensors: 'wipelens + farray', hydro: 'capoff + nutrient + dialflow', sickbay: 'swapcell + monitor', emh: 'swapcoil + fgrid', replicators: 'swapcart + cleanport + testlamp', holo: 'swapcoil + fgrid + release',
};
export const JUNCTION = { eps: 'breakers', lighting: 'feedbreaker', coolant: 'bolts2', life: 'swapfilter', computer: 'swapcard', reactor: 'swaptap', transport: 'swapcoil', gravity: 'fourbreak', armory: 'swapcell', lifts: 'fourbreak', sensors: 'swapcard', replicators: 'swapcart', '': 'cables' };
