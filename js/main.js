import * as THREE from 'three';
import { iconSvg } from './icons.js';
import { setMapPalette } from './minimap.js';
import { setRoom, conduitOn } from './conduit.js';   // the console look: pipes in the room's paint colour
import { roomPaint } from './roompaint.js';
import { Loading, loadTip, paint } from './loading.js';
import { SHIPS, ROOMS, pick, theRoom, inThe, postName, inRoom, roomLabel } from './data.js';
import { World, TS, genShip, shipPlan, setSpaceFlight, viewscreenCanvas } from './world.js';
import { tubeStep } from './tube.js';
import { Sound, primeVerbs } from './audio.js';
import { Music } from './music.js';   // procedural music: travel and crisis moods (musicMood), into the mixer's music bus
import { loadModels, loadEnv, loadTextures, MODEL_FILES, PBR_SETS } from './assets.js';
import { makeCrew, makeHologram, animateCrew, makeTribble, makeItem, makeHands, dressCrew, prewarmOutfits, outfitStats } from './actors.js';
import { wearStep, wearWalk } from './wearglue.js';   // headsets, breathers, suit donning, sleepers lying on bunks (js/wearart.js)
import { makeSurvivor, makeMedHolo, liveFace, makeHuman, releaseHuman, bakeKinds, bakeKindsSliced, ownSkin } from './humans.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { Post, Particles, Decals, Dust, LowInk } from './fx.js';
import { GI, installGI, bindScene as giBindScene, giUse, giStep, giFrame, giDispose } from './gi.js';   // per-deck baked bounce light + contact occlusion, one shared shader hook (js/gi.js)
import { shipDeckFor, drawSchematic, deckZone as zoneOfDeck, deckName } from './ships.js';
import { readShipChoice, saveShipChoice, nominalShip, mountShipControl, SHIP_KEYS } from './shippick.js';   // which ship Systems Nominal boards: ?ship= / title-screen buttons
import { ShipCore } from './shipcore.js';
import { setInkHeight } from './ink.js';   // cel look ink outlines: line width in px follows the canvas height
import { CEL_WASH } from './gi.js';   // the TV set wash in the materials when the post chain is off (Low)
import { Space, inSentence } from './space.js';
import { Research } from './research.js';
import { ShipEvents, EVENT_TYPES } from './events.js';   // ship events: ion storms, hull breaches, outbreaks, power cascades, hails, drills (G.shipCore.events)   // research missions: the mission board at the command chair, log and service record (G.shipCore.research)
import { Voyage } from './voyage.js';   // voyage and career: same crew watch after watch, promotions, captain's log (G.voyage, kept in the ship save)
import { Traffic } from './traffic.js';   // other ships in the sector: traders, science ships, distress calls, raiders (G.shipCore.traffic)
import { AwayTeam, siteData, findTiles, SITES } from './away.js';   // away teams: walk a contact's site with up to three crew, bring finds back; the tractor beam (G.shipCore.away)
import { addZap, tickZap } from './zap.js'; import { caveSkin } from './caveskin.js'; import { LOOK } from './look.js'; import { addFlames, burn, tickFlames } from './flames.js';
import { PilotView } from './pilotview.js';   // the helm's outside view: fly the ship from outside (V at the helm)   // the sector outside: course to a contact, scans, finds beamed aboard (G.shipCore.space)   // flight, power, alert and shields on top of ShipState (Systems Nominal)
import { PanelUI, stationFor, PANELS } from './panels.js';
import { Stowage, StowUI, isStowProp, stowName } from './stowage.js';
import { fixtureFor } from './fixtures.js';
import { Doing, actFor } from './doing.js';   // sit, lie, run, wash: what using a fitting looks like
import { CrewResponse, AlertMood } from './crewresp.js';
import { makeComplement, be, RANK_SPOKEN, ShipState, SYSTEMS, SYS, DEPT, DEPARTMENTS, DIVISION, HOST_LABEL, DEPT_LINES, hardwareSites, renderOrgChart, renderLoadout, statusPill, STATUS_CSS } from './crew.js';
import { makeJunction, setLamp, makeBeacon, setJunctionDoor } from './sysview.js';
import { loadItems, examineProp } from './items.js';
import { mulberry32 } from './data.js';
import { hash01, hash } from './clock.js';
import { gameFor, rushNote, learnedStore } from './jobgames.js';   // job mini-games (chosen by what the job is) + first-use instruction cards (js/jobgame-ui.js)
import { JobGameUI } from './jobgame-ui.js';
import { jobFor, siteRushNote } from './worksites.js';   // physical jobs: work sites in the room (beds, shelves, grime patches, straps…) with the item in hand
import { WorkSites } from './worksite-ui.js';
import { Hands } from './hands/ui.js';
import { stepsFor } from './hands/plan.js';
import { liftLine, loadPersonas, bark as voiceBark, habitCue, TAG_EFFECTS } from './voice.js';
import { speak, cue as voiceCue, attach as attachSpeech, getMode as voiceMode, setMode as setVoiceMode } from './speech.js';
import { movePlayer, resetMover, startGrapple, MOVE } from './move.js';
import { createShipComms, loadCommsData, commsData } from './shipcomms.js';
import { CrewSim } from './sim.js';
import { generateSocial } from './social.js';
import { RoamDuty } from './roam.js';
import { putAboard } from './looks.js';
import { mountWho } from './whoscreen.js';
import { mountFiles } from './files.js';   // the three career files
import { CareerDuty, START_POSTS, newCareer, markDead, deathChoices, wakeInSickbay, joinAsNew, startAgain, nameOf, sayTime } from './career.js';
import { nextEpisode } from './episode.js';
import { Duty, pickBillet, pickMission, briefing as makeBriefing, Q_LABEL, QUALITIES, JOB_WAIT } from './duty.js';
import { DutyHUD, loopIcon, MISSION_NAME } from './hud-duty.js';
import { applyA11y, textScale } from './a11y.js';   // text size, reduce motion (Options)
import { Coach, askTraining, teachToday } from './coach.js';   // first-shift guided steps + controls card (Systems Nominal)
import { Phases, shipIs } from './phases.js';
import { createSave } from './save.js';   // versioned local save: settings, meta, best deck, run stats, top-10 boards (js/save.js; UI in js/save-ui.js)
import { renderBoard, mountSaveControls } from './save-ui.js';
import { readRole, saveRole, resolveRole, readMission, mountRoleControl } from './role.js';   // role choice: ?role= / ?mission= / title-screen select
import { readPace, savePace, mountPaceControl, paceFor } from './pace.js';   // shift length / pace presets (title screen, ?pace=)
import { RepairCrew } from './repair.js';   // NPC repair response (Systems Nominal)
import { barkGate, gestureFor, greetAt, GUNPOINT } from './etiquette.js';   // NPC speech etiquette (when crew may speak / nod)
import { holdItem, dropItem, makeCart } from './carry.js'; import { ITEM_KINDS, buildItem } from './itemart.js'; import { CARTS } from './equipment.js';
import { HANDHELDS, newInstance, wornInstance, isBroken } from './handhelds.js';
import { makeGait, gaitNow, describeGait } from './gait.js';
import { Fidgeter } from './movement.js';
import { Haul, initHaul, opStart, opHook, opEnd, pushHook, toolBonus } from './haul.js';   // equipment motions, carrying, carts (js/equipment.js, js/carry.js)
import { propsFor, classifyItem } from './equipment.js';
import { Kit } from './kit.js';   // handheld job equipment / improvised weapons (js/handhelds.js)
import { Melee } from './grapple.js';   // Systems Nominal hand-to-hand: grab / hold / shove / strike, security response, armory (js/combat.js rules, docs/combat.md)
import { MISSIONS, party as commParty } from './bridge.js';
import { PadInput } from './gamepad.js';   // gamepad: synthetic keys + right-stick look + glyph hints (js/gamepad.js)
import { Menus } from './menus.js';   // Systems Nominal menus: UI layer stack (Esc pops one), quick wheel, belt slots, name tags, portraits, icon toasts (docs/ui.md)
import { briefNotes, rumourFor } from './socialui.js';   // run-start crew notes + rumours (docs/social.md)
import { showFlight, hideFlight } from './flight.js';   // stars and the shuttle, during the flight to an away site and back
import { Talk, doingLine, doingShort } from './talk.js';   // Systems Nominal conversation close-up: E on crew -> phase 'talk' (docs/talk.md)
import { Governor, LEVELS, applyLevel } from './perfgov.js'; import { Pacer } from './pacer.js';
import { jobsReady } from './jobs-lazy.js';
import { mountPhone } from './phone.js';   // full screen, stay awake, vibration, quiet when hidden
import { touchWanted } from './touch.js';   // auto-quality ladder (dynamic resolution, shadow size, cones, Performance) + crowd draw culling (js/perfcull.js)
import { cullCrowd, uncullCrowd, cullStats as cullStatsRef, lodCfg } from './perfcull.js';
import { clearFields } from './nav.js';
import { lostContainer, buttonBot, buttonLook, podTrolley, powerCable, elin } from './lostprop.js';
import { cullRooms, showRooms, roomCull } from './roomcull.js';
import { lodStats, lodsSettled } from './meshlod.js';   // crowd LODs built in a worker (js/humans.js queues them)
import { NavHUD } from './nav-hud.js';   // Systems Nominal navigation + visual HUD: pins, routes, minimap, compass, big map (M), schematic (js/nav.js, minimap.js)
import { SMOKE_DEFS, DENSE, roomDist, smokeAlerts, smokeDeckOf, pickSourceRoom, densityAt, smokeEffects } from './smoke.js';   // per-deck / per-room alert smoke that hurts (js/smoke.js)
import { BRIDGE_PARTY, ALL_PARTY } from './comms.js';   // NPC schedules (abstract everywhere, bodies only on the player's deck)   // bridge comms + ship-wide alerts (js/alerts.js, comms.js, bridge.js, hud-comms.js)

const $ = (id) => document.getElementById(id);
const setText = (id, s) => { const e = $(id); if (e.textContent !== s) e.textContent = s; };   // for labels written every frame: the same text again would still make the page lay itself out
{ const st = document.createElement('style'); st.textContent = STATUS_CSS; document.head.appendChild(st); }
const winDeck = () => G.ship ? G.ship.decks : 8;   // a run is one ship, top deck to keel
// what the computer says over the speakers now and then: a shuffled bag, so nothing comes round twice before the rest has been heard, and only what is true on this ship
const HAS = (r) => !!G.plan?.[r]?.length, SHIFT_MIN = () => G.duty && !G.duty.roam ? Math.round((G.duty.shiftLeft || 0) / 60) : 0;
const ANNOUNCEMENTS = [
  [() => !G.shipState?.faulted?.().length, () => 'All decks report nominal.'], [() => (G.shipState?.sys?.reactor?.hp ?? 1) > 0.8, () => 'Engineering: reactor output is steady.'],
  [() => SHIFT_MIN() >= 5 && SHIFT_MIN() <= 40, () => `Shift change in ${SHIFT_MIN()} minutes.`], [() => HAS('mess'), () => 'Galley: the second seating is being served.'], [() => HAS('mess'), () => 'Galley: please bring your cups back.'],
  [() => HAS('holodeck'), () => 'Holo-Playroom reservations are open for tomorrow.'], [() => HAS('cargo'), () => 'Cargo: please keep the loading corridor clear.'], [() => HAS('gym'), () => 'Fitness Centre: wipe down the machines after use.'],
  [() => HAS('sickbay'), () => 'Sickbay: routine check-ups are open to all departments.'], [() => HAS('arboretum'), () => 'Arboretum: watering is finished. Mind the wet floor.'], [() => HAS('laundry'), () => 'Laundry: clean uniforms are ready to collect.'],
  [() => true, () => 'Reminder: report faults to Engineering, however small.'], [() => true, () => 'Reminder: keep the corridor hatches clear.'], [() => true, () => 'Lost property: one left boot, deck 1.'],
];
let annBag = [];
function announcement() { if (G.comms?.alerts?.top?.()) return ''; for (let n = 0; n < 2 * ANNOUNCEMENTS.length; n++) { if (!annBag.length) annBag = ANNOUNCEMENTS.slice().sort(() => Math.random() - 0.5); const [ok, say] = annBag.pop(); if (ok()) return say(); } return ''; }

// ---------------- renderer ----------------
installGI();   // before anything compiles: every built-in lit material gets the GI hook (same program count, js/gi.js)
const canvas = $('view');
// ?test=1 (tools/test.mjs pages): cheap renderer (no antialias, pixel ratio 1, no shadow maps). The gate's one high-quality smoke render loads without it.
const TEST_MODE = new URLSearchParams(location.search).get('test') === '1';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !TEST_MODE, powerPreference: 'high-performance' });
renderer.setPixelRatio(TEST_MODE ? 1 : Math.min(window.devicePixelRatio, 1.5));
const scene = new THREE.Scene(); giBindScene(scene);   // GI only in the world scene
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 80);
scene.add(camera);
const hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1.9); scene.add(hemi);
const lamp = new THREE.PointLight(0xfff0d0, 9, 14, 1.8); scene.add(lamp);
const torch = new THREE.SpotLight(0xfff6e0, 22, 30, 0.5, 0.65, 1.7); torch.position.set(0.15, -0.1, 0); camera.add(torch);
const torchT = new THREE.Object3D(); torchT.position.set(0, 0, -5); camera.add(torchT); torch.target = torchT;
renderer.shadowMap.enabled = !TEST_MODE; renderer.shadowMap.type = THREE.PCFShadowMap;
torch.castShadow = true; torch.shadow.mapSize.set(1024, 1024); torch.shadow.camera.near = 0.2; torch.shadow.camera.far = 30; torch.shadow.bias = -0.0004; torch.shadow.normalBias = 0.04;
torch.shadow.radius = 2.5;   // r187 PCF is a 5-tap Vogel disk scaled by radius (a uniform: no recompile): soft torch shadow edges instead of 1-texel ones
let post = null;
// the first-person viewmodel lives in its own scene (own lights, drawn over the world) so it never clips walls or gets blown out by the torch
const vmScene = new THREE.Scene(), vmCam = new THREE.PerspectiveCamera(55, 1, 0.01, 5);
const vmHemi = new THREE.HemisphereLight(0xffffff, 0x30343c, 1); vmScene.add(vmHemi);
const vmKey = new THREE.DirectionalLight(0xfff2dc, 1); vmKey.position.set(-0.6, 0.9, 0.5); vmScene.add(vmKey);
const vmRim = new THREE.DirectionalLight(0xfff6e0, 0); vmRim.position.set(0.3, 0.1, -1); vmScene.add(vmRim);
function resize() { renderer.setSize(innerWidth, innerHeight, false); setInkHeight(innerHeight * renderer.getPixelRatio()); CEL_WASH.value.y = innerWidth * renderer.getPixelRatio(); CEL_WASH.value.z = innerHeight * renderer.getPixelRatio(); camera.aspect = vmCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); post?.setSize(innerWidth, innerHeight); }
addEventListener('resize', resize); resize();
post = new Post(renderer, scene, camera, { scene: vmScene, camera: vmCam });
let lowInk = null;   // Low quality ink pass, made on the first Low frame with the cel look (js/fx.js LowInk)
const lowTarget = () => CFG.quality !== 'high' && CFG.look !== 'classic' ? (lowInk || (lowInk = new LowInk(renderer))).rt : null;   // where Low draws the world (null: the canvas)
// Reflections / IBL: the real HDRI (assets/env/lobby.exr, loadEnv in ready()) is set before anything is drawn. RoomEnvironment used to be baked here first, at
// startup, as a placeholder the EXR then replaced (a PMREM bake on the main thread for nothing); now it is only the fallback when the EXR fails to load.
scene.environmentIntensity = 0.3;
const roomEnvFallback = () => { const pm = new THREE.PMREMGenerator(renderer); const t = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); return t; };

const sparks = new Particles(scene, 200, { size: 0.06, additive: true, gravity: 7 });
const steam = new Particles(scene, 160, { size: 0.5, opacity: 0.16, gravity: -0.3, drag: 0.4 });
const smoke = new Particles(scene, 220, { size: 1.3, opacity: 0.2, gravity: 0.05, drag: 0.6 });   // alert smoke (fire / contamination / abandon): dark haze pooling under the ceiling near the player
const SMOKE_COL = new THREE.Color(0x2a2724), BADAIR_COL = new THREE.Color(0x4a5236);
const decals = new Decals(scene);
const water = new Particles(scene, 240, { size: 0.045, gravity: 8 });
const WATER = new THREE.Color(0x9ec8d8);
const panelLights = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xfff0d0, 0, 10, 1.5); scene.add(l); return l; });
let panelSel = [], emergSel = [], panelT = 0; const ALERT_RED = new THREE.Color(0xff2010);
const EMERG_COL = new THREE.Color(0xff2a14), EMERG_I = 3.2, EMERG_R = 7, GI_COL = new THREE.Color();   // emergency lamp light in a blackout (world.emerg: lamp positions, js/world.js)
function updatePanelLights(dt) {
  panelT -= dt;
  if (panelT <= 0 && world) {
    panelT = 0.2; const arr = [];
    for (const p of world.panels) { const dx = p.x - P.x, dz = p.z - P.z; arr.push([dx * dx + dz * dz, p]); }
    arr.sort((a, b) => a[0] - b[0]); panelSel = arr.slice(0, 3);
    const em = []; for (const p of world.emerg || []) { const dx = p.x - P.x, dz = p.z - P.z; em.push([dx * dx + dz * dz, p]); }
    em.sort((a, b) => a[0] - b[0]); emergSel = em.slice(0, 3);
  }
  const pa = world ? world.powerAmt : 1, al = world ? world.alertAmt : 0;
  scene.environmentIntensity = 0.3 * (0.04 + 0.96 * pa);
  if (ship) { GI_COL.set(ship.light).lerp(ALERT_RED, al * (CFG.look === 'classic' ? 0.7 : 0.92)).multiplyScalar(CFG.look === 'classic' ? 1 : 1 - al * 0.35); giFrame(GI_COL, pa * (0.85 + 0.15 * (world ? world.flickerF : 1))); }   // baked bounce follows the ship's light colour, power and alert
  // the same three pooled lights stand in for the nearest emergency lamps once the power drops (never add / remove lights: a change in
  // the light count recompiles every lit material, see the talk-stall note in TODO.md). Each slot takes whichever source is brighter.
  const off = 1 - pa;
  panelLights.forEach((l, i) => {
    const e = panelSel[i], m = emergSel[i];
    const pi = e ? 7.5 * pa * (e[1].flick ? world.flickerF : 1) * (1 - al * 0.3) : 0, ei = m ? EMERG_I * off : 0;
    if (ei > pi) { l.position.set(m[1].x, m[1].y, m[1].z); l.color.copy(EMERG_COL); l.intensity = ei; l.distance = EMERG_R; return; }
    if (!e) { l.intensity = 0; return; }
    l.position.set(e[1].x, e[1].y, e[1].z); l.distance = e[1].dist || 10;   // tall-room panels carry their own range and intensity factor (js/rooms/_tall.js TALL_LIGHT)
    l.color.set(ship.light); if (e[1].col) l.color.multiply(e[1].col); l.color.lerp(ALERT_RED, al * 0.7);
    l.intensity = pi * (e[1].mul || 1);
  });
  // fluorescent buzz, loudest right under a working panel
  if (panelSel[0]) { const d = Math.sqrt(panelSel[0][0]); sound.setBuzz(Math.max(0, 1 - d / 7) * pa * (panelSel[0][1].flick ? world.flickerF : 1)); }
}
const dust = new Dust(scene);
const SPARK = new THREE.Color(0xffb050), STEAM = new THREE.Color(0xcfd8e0);

const SAVE = createSave((() => { try { return localStorage; } catch (e) { return null; } })());
const CFG = SAVE.cfg();
const MIX_DEF = { mixSfx: 1, mixAmb: 1, mixMusic: 0.6, mixVoice: 1 }, MIX_UI = [['mxsfx', 'mixSfx'], ['mxamb', 'mixAmb'], ['mxmus', 'mixMusic'], ['mxvoc', 'mixVoice']];
const sound = new Sound(); sound.vol = CFG.vol; sound.hrtf = CFG.quality === 'high'; sound.lite = CFG.quality !== 'high'; sound.mix = mixOf(CFG); attachSpeech(sound); const music = new Music(sound);
function saveCfg() { SAVE.setCfg(CFG); }
// GTAO stays opt-in (pause menu): on by default it doubled draw calls in software GL (tools/perf.mjs 337 -> 626) and went over the programs budget.
// Its sample counts (8 / 8) live in js/fx.js.
const gov = new Governor(); let perfWorld = null;
const applyPerf = () => { perfWorld = world; applyLevel(gov.cfg, { post, torch, world }); };
function setQuality(q, auto = false) {   // auto: the governor (js/perfgov.js) moved it: not saved, so the next session starts on High again
  if (!auto) gov.setManual(q);
  CFG.quality = q; sound.hrtf = q === 'high'; sound.lite = q !== 'high'; CEL_WASH.value.x = q === 'high' ? 0 : 1; torch.castShadow = q === 'high'; world?.setFancy(q === 'high'); if (beamCone) beamCone.visible = q === 'high' && P.torch; renderer.setPixelRatio(q === 'high' && !TEST_MODE ? Math.min(devicePixelRatio, 1.5) : 1); resize(); if (!auto) saveCfg(); applyPerf();
  const el = $('qsel'); if (el) el.value = q;
  if (q === 'high' && !TEST_MODE) try { G.talk?.warmDof?.(); } catch { /* not built yet */ }   // resize re-created the post buffers: draw the talk depth-of-field pass into them now, not on the next talk
}

addZap(scene);   // the energy weapon's bolt (js/zap.js)
addFlames(scene);   // the flames of a fire alert (js/flames.js)

// ---------------- game state ----------------
const G = {
  mode: 'nominal',   // 'career' = career (js/career.js); 'roam' = free roam (js/roam.js); 'nominal' = one judged watch (js/duty.js): no longer offered to players, the automated tests run the ship in it
  phase: 'title', deck: 0, runSeed: 1, shipOrder: [], hp: 100, maxHp: 100, stamina: 100,
  tribbles: 0, time: 0, deckTime: 0,
  shield: false, endless: false, best: SAVE.best(),
};
const P = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, crouch: false, sprint: false, bob: 0, stepD: 0, torch: true, shake: 0, kbx: 0, kbz: 0 };
resetMover(P);
const keys = {}, pressed = { jump: false, crouch: false, grappleCancel: false };
// Leaving the window (Alt-Tab) with a key down: its keyup goes to the other window, and she would walk on by herself on the way back. Let go of every real key here, for
// everyone who listens (walking, piloting, a job, the wheel). Listens before the others, so a key that a menu swallows is counted too.
const downKeys = new Set(); addEventListener('keydown', (e) => { if (e.isTrusted) downKeys.add(e.code); }, true); addEventListener('keyup', (e) => downKeys.delete(e.code), true);
addEventListener('blur', () => {
  const M = G.menus; if (M?.hold) { const open = M.hold.opened; M.cancelHold(); if (open && M.view.W?.held) M.pin(); }   // a held wheel stays, pinned: letting go here must not choose for her
  for (const code of [...downKeys]) dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); downKeys.clear();
  dispatchEvent(new MouseEvent('mouseup', { button: 2 }));   // a grab or a guard on the right button too
});
let beamCone = null, world = null, ents = [], ship = null, mapOn = true, locked = false, invuln = 0;


// ---------------- UI helpers ----------------
let toastTimer = 0;
G.say = function (msg, cls = '') {
  const t = $('toast'); t.textContent = msg; t.className = 'hud ' + cls; t.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.style.opacity = 0, 3800);
};
function showScreen(id) { if (id === 'pause') $('savemsg').textContent = '';   /* 'Saved' was about the last time */ for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id); }
function hideScreens() { for (const s of document.querySelectorAll('.screen')) s.classList.remove('show'); }
function flash(color = '#c00', op = 0.6) { if (CFG.calm) op *= 0.3; if (CFG.cb && /^#([4-9a-f])[0-3]?[0-3]?/i.test(color) && color !== '#fff') color = '#a60'; /* colour-blind palette: red damage flashes become amber */ const f = $('flash'); f.style.background = color; f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => { f.style.transition = 'opacity .5s'; f.style.opacity = 0; }); }
function fade(to, ms = 700) { const f = $('fade'); f.style.transition = `opacity ${ms}ms`; f.style.opacity = to; }

function updateHUD() {
  $('hpbar').style.width = Math.max(0, G.hp / G.maxHp * 100) + '%';
  $('stbar').style.width = Math.max(0, G.stamina) + '%';
}

// ---------------- level loading ----------------
function clearLevel() {
  clearStoryProps();
  if (G.doing) { if (G.doing.lids) fade(0, 200); G.doing = null; }
  if (world) { scene.remove(world.group); giDispose(world); world.dispose(preDeck ? geoSet(preDeck.world.group) : null); }   // geometries the next deck's prebuilt world shares (model instances) stay uploaded
  for (const e of ents) { scene.remove(e.mesh); releaseHuman(e.mesh); }   // bone textures (js/humans.js releaseHuman)
  for (const r of repairPts) if (r.obj) scene.remove(r.obj);
  // junction cabinets, beacons and tribbles are built anew for every deck: free their buffers and label pictures (materials stay, so no program is compiled again)
  for (const root of [...repairPts.map(r => r.obj), ...ents.filter(e => e.kind === 'tribble').map(e => e.mesh)]) root?.traverse(o => { o.geometry?.dispose(); if (o.material?.map?.isCanvasTexture && root.userData.junction) o.material.map.dispose(); });
  ents = []; repairPts = [];
}

// per-deck state of the persistent ship (Systems Nominal): what was searched and explored survives leaving the deck
const siteKey = (s) => `${Math.round(s.x * 10)},${Math.round(s.z * 10)},${s.kind}`;
function saveDeckState() {
  const S = world && G.shipDecks && G.shipDecks[G.shipDeck]; if (!S || S.data !== world.d) return;   // after newRun the old world belongs to the previous ship
  for (const s of world.searchSites || []) if (s.used) S.st.sites.add(siteKey(s));
  S.st.explored = world.explored.slice();
}

function loadDeck(n) {
  hideFlight(); if (G.away) { G.shipCore?.away?.abandon(); G.away = null; P.torch = false; torch.visible = false; if (beamCone) beamCone.visible = false; }   // died or left the run on a site: the trip and its finds are lost
  saveDeckState();
  clearLevel(); decals.clear(); sparks.clear(); steam.clear(); smoke.clear();
  resetMover(P); rope.visible = hook.visible = false;
  G.deck = n; G.deckTime = 0;
  ship = G.ship;
  G.shipDeck = shipDeckFor(ship, n, winDeck());
  const SD = G.shipDecks[G.shipDeck], data = SD.data;
  data.used.clear(); for (const k of SD.used0) data.used.add(k); data.flooded = false;   // the ship's data is kept for the whole run; only this deck gets a 3D build
  G.visits = G.visits || {}; G.visits[n] = (G.visits[n] || 0) + 1; data.visit = 1; G.fieldCache = null; world = takePreDeck(data) || new World(data, ship); { const g0 = performance.now(); giUse(world, TS, renderer); try { performance.measure('deck:gi', { start: g0 }); } catch { } } scene.add(world.group); world.setFancy(CFG.quality === 'high'); world.nearFn = (x, z, r) => Math.hypot(P.x - x, P.z - z) < r || ents.some(e => e.mesh && Math.abs(e.x - x) < r && Math.abs(e.z - z) < r && Math.hypot(e.x - x, e.z - z) < r);   // anyone near a tube hatch opens it
  world.mountCar(); clearRider(); for (const s of world.searchSites || []) if (SD.st.sites.has(siteKey(s))) s.used = true; if (SD.st.explored && SD.st.explored.length === world.explored.length) world.explored.set(SD.st.explored);   /* a new run can inherit the previous run's save of a differently sized deck */ G.lift = { state: 'idle', armed: false, far: true, rider: null };
  scene.fog = new THREE.FogExp2(ship.fog, ship.fogD); G.fogBase = ship.fogD; scene.background = new THREE.Color(ship.fog);
  post?.setGradeFor(ship, null, { instant: true, mode: G.mode });   // js/fx.js grade: snap to the hull's grade, no blend across the lift doors
  hemi.color.set(ship.light); hemi.groundColor.set(ship.floor);
  lamp.color.set(ship.light);
  if (earlyCompile) { earlyCompile = false; if (!TEST_MODE) try { prewarmPrograms(); } catch (e) { console.warn('compile', e.message); } }   // boarding (startRun): queue the deck's programs now, see earlyCompile

  { const c = world.car; P.x = c.x; P.z = c.z; P.yaw = Math.atan2(-c.dx, -c.dy); P.pitch = 0; P.vx = P.vz = 0; }
  world.reveal(P.x, P.z, 3);

  const rnd = data.rnd;
  const add = (kind, tile, mesh, extra = {}) => {
    const [cx, cz] = world.center(tile[0], tile[1]);
    mesh.position.x = cx + (extra.ox || 0); mesh.position.z = cz + (extra.oz || 0);
    scene.add(mesh); const e = { kind, mesh, x: mesh.position.x, z: mesh.position.z, t: rnd() * 6, ...extra }; ents.push(e); return e;
  };
  const nt = 3 + Math.floor(rnd() * 4);
  for (let i = 0; i < nt; i++) { const t = data.pickTile(() => true); if (t) add('tribble', t, makeTribble(), { ox: (rnd() - 0.5) * 1.2, oz: (rnd() - 0.5) * 1.2 }); }
  if (G.sim) simBodies(0, true);
  G.haul?.dispose(); G.haul = new Haul();   // parked carts, NPC hauling, player carry/push (js/haul.js)
  if (!G.stow || G.stow.seed !== G.runSeed) G.stow = new Stowage({ seed: G.runSeed });   // what is in every container this run (js/stowage.js)
  if (!G.kit || G.kit.who !== G.player || G.kit.run !== G.runSeed) { G.kit?.dispose(); G.kit = new Kit(G.player, G.runSeed); G.kit.who = G.player; G.kit.run = G.runSeed; } else G.kit.dispose();   // belt kit (V/X/T, click)
  { const t = data.rooms.find(r => r.type === 'sickbay'); if (t) {
      const tile = data.pickTile(([x, y]) => data.room[y][x] === 'sickbay');
      if (tile && (!G.fx || G.fx.emh)) add('emh', tile, makeMedHolo() || makeHologram(), { used: false });
  } }

  placeRepairPoints(data);
  world.setLiftOpen(true); world.setAlert(false); G.comms?.hud?.syncLighting(); world.setPower(true); sound.setPower(true);
  G.blackout = 0; G.blackT = 1e9; G.lurchT = 20 + Math.random() * 20; G.repairT = 0; G.hints = {};
  showCard(n, ship, data.flooded);
  $('decklbl').textContent = 'DECK ' + n;
  $('shipcls').textContent = ship.cls + '-class';
  $('shipname').textContent = ship.name + ' · ' + ship.reg;
  updateHUD();
  if (!G.navTour && !G.coach && !localStorage.getItem('fb_navtour')) { G.navTour = 1; const tips = document.body.classList.contains('touch') ? ['The map button at the top shows the deck, the lift and where you are going.', 'The strip at the top and the arrows on the floor lead to the place you picked.', 'In the lift, the yellow deck is the one you want.'] : ['M opens the deck map. Hold Q for the quick menu.', 'The strip at the top and the arrows on the floor lead to the place you picked.', 'In the lift, Enter takes you to the yellow deck.'];
    tips.forEach((t, i) => later(() => { if (G.phase === 'play' && !G.away) { G.say(t, 'good'); { const kh = !document.body.classList.contains('touch') && $('keyhint'), keys = [['M', 'G', 'Tab'], [], ['Enter']][i] || []; if (kh) { kh.innerHTML = keys.map(k => `<kbd>${k}</kbd>`).join(''); kh.style.opacity = 1; setTimeout(() => { kh.style.opacity = 0; }, 9000); } } if (i === tips.length - 1) try { localStorage.setItem('fb_navtour', '1'); } catch (e) { /* private window */ } } }, 25000 + i * 14000)); }
  if (!document.body.classList.contains('touch')) G.say(`${ship.name}, deck ${n}: ${deckName(ship, G.shipDeck)}`, 'good', { icon: 'lift' }); if (!G.hinted) { G.hinted = 1; later(() => { if (G.phase === 'play' && !G.away) G.say(document.body.classList.contains('touch') ? 'Step into any tubelift and pick a deck.' : 'Step into any tubelift and pick a deck ([E] opens the panel). [Tab] shows the ship status.', 'comp'); }, 5000); }
  
}

function showCard(n, ship, flooded) {
  const c = $('card'); if (document.body.classList.contains('touch') || document.body.classList.contains('cdt')) { c.innerHTML = `<b>Deck ${n}</b><span>${deckName(ship, G.shipDeck)}</span>${flooded ? '<em>Coolant leak: deck flooded</em>' : ''}`; c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); return; }   // a phone: the deck and what is on it. The drawing of the ship is a thumbnail there, in the way of everything
  c.innerHTML = `<small>${ship.cls.toUpperCase()}-CLASS</small><b>DECK ${n}</b><span>${ship.name} · ${ship.reg} · ship deck ${String(G.shipDeck + 1).padStart(2, '0')} of ${ship.decks}</span>${flooded ? '<em>Coolant leak — deck flooded</em>' : ''}`;
  { const cv = document.createElement('canvas'); cv.width = 640; cv.height = 250; drawSchematic(cv, ship, G.shipDeck); c.appendChild(cv); }
  c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
}



// ---- NPC walking on the player's deck: descend the path field toward a tile at walking pace, then take the pose of the spot
const WALK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], POSE_OF = { console: 'interact', desk: 'interact', workbench: 'interact', labbench: 'interact', junction: 'interact', warpcore: 'interact', replicator: 'interact', bar: 'sitting_idle', table: 'sitting_idle', sofa: 'sitting_idle', bunk: 'sitting_idle', biobed: 'idle_talking', treadmill: 'jog_fwd', weightbench: 'idle_torch' };
function poseFor(e) { const H = e.mesh.userData.human; if (!H) return; const rep = atRepairStand(e); if (!rep && opStart(e)) return;   // simmed crew run the equipment's use script (js/haul.js, js/equipment.js); POSE_OF is the fallback
  const pose = rep ? 'idle' : POSE_OF[e.spot] || 'idle'; try { H.play(pose, { fade: 0.25 }); } catch (er) { H.play('idle', { fade: 0.25 }); } H.standing = pose.startsWith('idle'); e.walking = false; }
function pathField(tx, ty, tubes = false) { const c = G.fieldCache || (G.fieldCache = new Map()), k = tx + ',' + ty + (tubes ? 't' : ''); let f = c.get(k); if (!f) { f = tubes ? world.field(tx, ty, false, true) : world.field(tx, ty, true); const car = world.car; if (car && f[car.tx + car.ty * world.W] < 0) { const m = f[car.tx + car.dx + (car.ty + car.dy) * world.W]; if (m >= 0) f[car.tx + car.ty * world.W] = m + 1; }   /* the lift car counts as floor even while its doors are shut (crew step out of it) */ c.set(k, f); if (c.size > 60) c.delete(c.keys().next().value); } return f; }


// ---- fidgets and gestures (js/movement.js): an additive bone layer + face morphs on top of whatever clip is playing
const SIT_SPOTS = new Set(['bar', 'table', 'sofa', 'bunk']), WORK_SPOTS = new Set(['console', 'desk', 'workbench', 'labbench', 'junction', 'warpcore', 'replicator', 'tank', 'servers', 'weaponrack', 'tree']), CUE_OF = { yawn: 'sigh', groan: 'sigh', cough: 'clear', knuckles: 'crack', sigh: 'sigh', hum: 'hum', whistle: 'whistle' };
// a yellow alert in people's faces (js/crewresp.js AlertMood): look up when it starts, serious while it lasts, lighter when it is over
const STRAIN = { LeftBrowDown: 0.42, RightBrowDown: 0.42, LeftInnerBrowUp: 0.16, RightInnerBrowUp: 0.16, MouthLeftPullDown: 0.2, MouthRightPullDown: 0.2 }, EASED = { MouthLeftPullUp: 0.3, MouthRightPullUp: 0.26, LeftInnerBrowUp: 0.1, RightInnerBrowUp: 0.1 };
function alertMood() {
  const M = G.alertMood ||= new AlertMood(), k = M.tick(G.time, G.comms?.alerts?.top()?.id || null); if (!k || G.phase !== 'play') return;
  later(() => { if (G.phase === 'play' && G.alertMood === M && M.top === (k === 'yellow' ? k : null) && !(k === 'clear' && G.duty?.ep?.s.saved < 11)) crewRespond({ type: 'alert', kind: k }); }, k === 'yellow' ? 1500 : 2500);
}
function heedStep(e) {
  const M = G.alertMood, on = !!M?.looking(G.time, e.person.id) && !asleep(e) && !e.cower && !e.repairing; if (on && !e.heed) e.fid.force('heed'); e.heed = on;
}
function alertFace(e, dt) {   // on top of whatever the face is doing; a smile fades under it
  const M = G.alertMood, H = e.mesh.userData.human; let want = asleep(e) ? 0 : M?.strain(G.time) || 0; if (want < 0 && G.duty?.ep?.s.saved < 11) want = 0; if (!want && !e.strain) return;   // nobody is relieved when sleepers were lost
  const s = e.strain = Math.abs(want - (e.strain || 0)) < 0.02 ? want : (e.strain || 0) + (want - (e.strain || 0)) * Math.min(1, dt * 1.5), f = {}, F = H.faceW;
  if (s > 0) { for (const k of ['MouthLeftPullUp', 'MouthRightPullUp']) if (e.fidFace.includes(k)) f[k] = F[k] * (1 - 0.7 * s); }
  const T = s > 0 ? STRAIN : EASED; for (const k in T) f[k] = Math.max(e.fidFace.includes(k) ? F[k] || 0 : 0, T[k] * Math.abs(s)); H.face(f); e.fidFace = [...new Set([...e.fidFace, ...Object.keys(f)])];
}
function fidgetStep(e, dt, d) {
  const H = e.mesh.userData.human; if (!H || !e.person) return; e.fid ||= new Fidgeter(e.person, G.runSeed); heedStep(e); fidgetBody(e, dt, d, H); alertFace(e, dt);
}
function fidgetBody(e, dt, d, H) {
  if (opHook(e, dt, d)) {   // an equipment Operator / cart / carried load drives the additive layer instead of the fidgeter
    if (e.walk) { const f = {}; for (const k of e.fidFace || []) f[k] = 0; H.face(f); e.fidFace = []; }   // behind a cart or with a load nobody else puts the last look away
    if (e.fid?.cur) { const o = e.fid.update(dt, { state: 'working', playerNear: true }); for (const k in o.bones) H.add[k] = o.bones[k].map((v, i) => v + (H.add[k]?.[i] || 0)); H.face(o.face); e.fidFace = [...(e.fidFace || []), ...Object.keys(o.face)]; }   // a nod or a smile for you (ambientBarks) goes on top of the work
    return;
  }
  const fid = e.fid || (e.fid = new Fidgeter(e.person, G.runSeed)), gtx = e.gaitCtx, h = G.comms ? G.comms.clock.localHour(e.person) : 2;
  const state = e.walk ? 'walking' : SIT_SPOTS.has(e.spot) ? 'sitting' : WORK_SPOTS.has(e.spot) ? 'working' : (d < 3.2 && G.phase === 'play' ? 'talking' : 'standing');
  const o = fid.update(dt, { state, stress: Math.max(0, Math.min(1, (G.comms?.alerts?.top()?.def.severity ?? 0) / 4)), tired: Math.max(0, Math.min(1, (h - 5) / 3)), late: !!gtx && h > 7 && h < 8, bored: state === 'sitting', playerNear: d < 4 });
  H.add = o.bones; const f = {}; for (const k of e.fidFace || []) f[k] = 0; Object.assign(f, o.face); H.face(f); e.fidFace = Object.keys(o.face);
  if (o.cue && d < 9) voiceCue(e.person, CUE_OF[o.cue] || o.cue);
}


// ---- dodging: step aside when the player sprints at someone standing still, then drift back to the spot
const DODGE_LINES = ['Whoa!', 'Watch it!', 'Hey, careful!', 'Coming through, huh?'];
const DODGE_POLITE = ['Whoa! Sorry.', 'Excuse me!', 'Oh! After you.', 'Sorry. All yours.'];   // to somebody two ranks up or more: nobody snaps at the captain
function dodgeCheck(e, dt, d) {
  if (e.retT > 0) { e.retT -= dt; if (e.retT <= 0 && !e.walk && e.returnTo) { const r = e.returnTo; e.returnTo = null; startWalk(e, 0, 0, false, { point: r, run: false }); } }
  e.dodgeCool = (e.dodgeCool || 0) - dt; if (e.walk || e.dodgeCool > 0 || d > 2.6 || G.phase !== 'play') return;
  const sp = Math.hypot(P.vx || 0, P.vz || 0); if (!P.sprint || sp < 4.6 || G.menuPause) return;   // only a real sprint at someone makes them hop aside; walking up to people never scatters them
  const vx = P.vx / sp, vz = P.vz / sp, rx = e.x - P.x, rz = e.z - P.z, ahead = rx * vx + rz * vz, lat = rx * -vz + rz * vx; if (ahead < 0.1 || ahead > 2.3 || Math.abs(lat) > 0.7) return;
  const s = lat >= 0 ? 1 : -1, home = e.returnTo || [e.x, e.z];
  for (const k of [s, -s]) { const px = e.x + -vz * k * 0.95, pz = e.z + vx * k * 0.95; if (world.los(e.x, e.z, px, pz) && world.los(e.x + -vz * k * 0.3, e.z + vx * k * 0.3, px + -vz * k * 0.3, pz + vx * k * 0.3)) { e.dodgeCool = 5; startWalk(e, 0, 0, false, { point: [px, pz], run: true, returnTo: home }); if (e.person && Math.random() < 0.5) { const L = (G.player?.rank ?? 0) - e.person.rank >= 2 ? DODGE_POLITE : DODGE_LINES, t = L[Math.floor(Math.random() * L.length)]; G.say(`${e.person.short}: ${t}`, 'npc'); try { speak(e.person, t); } catch (er) { } } return; } }
}
// collapse: the crew make for the shuttlebay (running, crawling through tubes when it is quicker) and the sim keeps them there
/** where the open life support fault is, as " at junction 04-08", or '' */
const lifeFaultAt = () => { const r = repairPts.find(r => r.sys === 'life'); return r ? ` at ${/^junction/i.test(r.where) ? '' : 'the '}${r.where.replace(/^the /i, '')}` : ''; };
/** the collapse is hurting you: say what to do about it. Bad air is on every deck, so there is no getting out of it, only mending it */
/** the cause when standing in this kind of room (its nearest one) would kill you now: a deck open to space, Engineering during a reactor leak. Bad air is everywhere, so it closes no room */
function deadlyRoom(room) {
  const H = G.phases, l = G.plan?.[room]; if (!H || H.index < 4 || !l?.length) return null; const here = G.shipDeck ?? 0, deck = l.map(r => r.deck ?? r.deckNo - 1).sort((a, b) => Math.abs(a - here) - Math.abs(b - here))[0];
  const hz = H.hazard(deck + 1, { zone: room === 'engineering' ? 'engineering' : '' }); return hz && hz.rate > 0 && hz.cause !== 'toxic atmosphere' ? hz.cause : null;
}
/** the deck that is open to space, or null (a whole deck: the lift panel says so before you ride there) */
function airlessDeck() { const H = G.phases; if (!H || H.index < 3 || !H.breachDeck || H.patched || H.mode !== 'hull_fatigue') return null; return H.breachDeck - 1; }
/** how much of a hull breach reaches you: most of it near the hole, less down the corridor, little with a breather in hand. Time enough to run in and patch it. (Toxic air is on every deck, so nobody can walk out of it: about a minute, time to reach the junction from anywhere) */
function breachShare() { const B = G.breach, near = B && Math.hypot(B.x - P.x, B.z - P.z) < 9; return (near ? 0.5 : 0.35) * (G.carry?.item === 'breather' ? 0.4 : 1); }
function hazardTell(cause) {
  const air = cause === 'toxic atmosphere'; if (G.time - (G.hazT ?? -1e9) < (air ? 45 : 15)) return; G.hazT = G.time;
  if (air) { G.co2Said = G.time; G.say(`Toxic air on every deck: you can last about a minute. Mend life support${lifeFaultAt()}.`, 'warn'); } else G.say(cause === 'decompression' ? 'Warning: this deck is losing air. Patch the breach or get out!' : `Warning: ${cause}. Get out!`, 'warn');
}
function evacuationStep(dt) {
  if (!G.phases || !G.sim) return;
  if (G.phases.index < 4) { if (G.evacOn) { G.evacOn = false; for (const p of G.roster.people) { const o = G.sim.overrideAt(p, 3); if (o?.activity === 'evacuating' && o.until === undefined) G.sim.release(p, 3); } } return; }   // the ship pulled through: back to their day
  G.evacOn = true; G.evacT = (G.evacT || 0) - dt; if (G.evacT > 0) return; G.evacT = 1.2;
  const room = G.plan?.shuttlebay ? 'shuttlebay' : 'transporter';
  for (const p of G.roster.people) if (!p.isPlayer && !['dead', 'evacuated'].includes(p.status) && !G.sim.overridden(p) && ['mess', 'quarters', 'lounge', 'gym', 'holodeck', 'cargo', 'stores', 'laundry', 'arboretum'].includes(G.sim.where(p)?.room)) { if (hash01('evac', G.runSeed, p.id) < 0.6) G.sim.redirect(p, room, 'door', undefined, 'evacuating'); }
}

// red alert ("All hands to stations", js/alerts.js): crew who are off their post go to their station, the first block of their billet's day
// (where their watch begins), at sim priority 3 ('stations', staggered over 8 s); released when the alert is cleared. Not in the collapse:
// evacuation (above) takes over. docs/pathing.md iteration 4: before this a red alert moved nobody (only their gait changed).
// Iteration 5: crew carrying an accepted player order (prio 2 'ordered') finish it first (19 of 23 orders stalled under the stations
// call); an order given during the alert takes them off their station (orderWalk); they go to their station once the job is done.
const onOrder = (p) => G.sim?.overrideAt(p, 2)?.activity === 'ordered' && !!G.duty?.jobs.some(j => j.person === p);
function alertStations(dt) {
  const S = G.sim, A = G.comms?.alerts; if (!S || !A || !G.roster) return; G.stationT = (G.stationT || 0) - dt; if (G.stationT > 0) return; G.stationT = 1;
  const on = A.has('red') && !(G.phases?.index >= 4), St = G.stations;
  if (!on) { if (St) { for (const p of St.sent) if (S.overrideAt(p, 3)?.activity === 'stations') S.release(p, 3); G.stations = null; } return; }
  const st = St || (G.stations = { t0: G.time, sent: new Set() });
  for (const p of G.roster.people) {
    if (p.isPlayer || st.sent.has(p) || ['dead', 'evacuated', 'corpse'].includes(p.status) || !S.st.has(p.id) || (S.overrideOf(p)?.prio ?? 0) >= 3 || onOrder(p)) continue;
    const day = S.data?.billets?.[p.billet]?.day, b = day?.[0]; if (!b || !G.plan?.[b[2]]?.length) continue;
    if (G.time - st.t0 < hash01('station', G.runSeed, p.id) * 8) continue; st.sent.add(p); S.redirect(p, b[2], b[3], undefined, 'stations', { prio: 3 });
  }
}

function gaitFor(e) {   // this walker's gait right now: their own mix of parts, modulated by alert level, fatigue and time of day
  if (!e.gaitBase) e.gaitBase = makeGait(e.person, G.runSeed);
  if (!e.gaitCtx || G.time - e.gaitT > 1 || e.gaitRun !== !!e.run) { e.gaitRun = !!e.run; const h = G.comms ? G.comms.clock.localHour(e.person) : 2; e.gaitT = G.time; e.gaitCtx = gaitNow(e.gaitBase, { run: !!e.run, alert: G.comms?.alerts?.top()?.def.severity ?? 0, tired: Math.max(0, Math.min(1, (h - 5) / 3)), relaxed: h > 8 && h < 20 }); }
  return e.gaitCtx;
}
function startWalk(e, tx, ty, vanish, opts = {}) { e.walk = { tx, ty, vanish, stuck: 0, np: 0, opts, t0: G.time }; e.liftWait = null; e.liftGo = false; e.run = !!opts.run; e.bestF = e.bestT = undefined; if (opts.sim) e.simKey = null; }
const BODY_EDGES = [[0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]];   // walkStep: the four sides of a body that must see the way too
const WALK_SEP = 0.55;   // m between two bodies' centres that a walker keeps (walkStep)
const CAR_SLOTS = [[0, 0.55], [0.6, 0.55], [-0.6, 0.55], [0.3, -0.1], [-0.3, -0.1], [0, -0.6], [0.6, -0.6], [-0.6, -0.6]];   // >= 0.58 m apart; [lateral, back] m from the car centre: where boarders stand while the doors close (8: iteration 5, one car per deck, so a surge needs bigger carfuls; the front pair stands 0.5 m inside the doors)
// where lift walkers wait while the car is shut / cycling or people are stepping out of it: beside the doors ([lateral, out] m from the car
// centre, both sides, two rows), not in front of them, so arrivals get out first and corridor walkers get past (docs/pathing.md iteration 2)
const LIFT_WAIT = [[-0.85, 2.0], [0.85, 2.0], [-0.9, 2.85], [0.9, 2.85], [-0.95, 3.6], [0.95, 3.6]];
function liftWaitSpots(c) {
  if (c.waitSpots) return c.waitSpots; const out = [];
  for (const [l, b] of LIFT_WAIT) { const x = c.x + c.dx * b - c.dy * l, z = c.z + c.dy * b + c.dx * l, q = { x, z, y: 0 }; world.resolve(q, 0.3); if (Math.hypot(q.x - x, q.z - z) < 0.25 && !world.solidAt(q.x, q.z) && world.los(c.x + c.dx * 1.5, c.z + c.dy * 1.5, q.x, q.z)) out.push([q.x, q.z]); }
  return (c.waitSpots = out);
}
// overflow (docs/pathing.md iteration 4: a surge of 7-11 people leaving a deck at once crowded 4-6 m out once the 6 door spots were
// taken): a line further back, two spots per side of the walkway on the tiles 2-4 steps from the car (path field), leaving the middle free
function liftQueueSpots(c) {
  if (c.queueSpots) return c.queueSpots; const f = pathField(c.tx, c.ty), W = world.W, door = liftWaitSpots(c), out = [];
  for (let v = 2; v <= 4; v++) for (let y = 0; y < world.H; y++) for (let x = 0; x < W; x++) {
    if (f[x + y * W] !== v || world.grid[y]?.[x] !== 0 || world.isTube(x, y)) continue; const dn = WALK_DIRS.map(([a, b]) => [x + a, y + b]).find(([a, b]) => f[a + b * W] === v - 1); if (!dn) continue;
    const [cx, cz] = world.center(x, y), ax = Math.sign(dn[0] - x), az = Math.sign(dn[1] - y);   // (ax, az) toward the car; lateral = (-az, ax)
    for (const along of [0.6, -0.6]) for (const lat of [0.68, -0.68]) { const px = cx + ax * along - az * lat, pz = cz + az * along + ax * lat, q = { x: px, z: pz, y: 0 }; world.resolve(q, 0.3);
      if (Math.hypot(q.x - px, q.z - pz) < 0.05 && !world.solidAt(px, pz) && ![...door, ...out].some(([sx, sz]) => Math.hypot(sx - px, sz - pz) < 0.6) && world.los(cx, cz, px, pz)) out.push([px, pz, v]); }
  }
  out.sort((a, b) => a[2] - b[2] || Math.hypot(a[0] - c.x, a[1] - c.z) - Math.hypot(b[0] - c.x, b[1] - c.z)); return (c.queueSpots = out.slice(0, 14));
}
const liftComing = () => { const c = world.car; return !!c && ents.some(q => q.walk?.vanish && !q.board && Math.hypot(q.x - c.x, q.z - c.z) < 4.5); };   // someone is walking up to / waiting at the lift car
const unseenAt = (x, z) => Math.hypot(x - P.x, z - P.z) > 14 || !world.los(P.x, P.z, x, z);
const hiddenFar = (x, z) => Math.hypot(x - P.x, z - P.z) > 30 || !world.los(P.x, P.z, x, z);   // out of sight even down a long corridor (iteration 5: lift arrivals / walks cut short 14-30 m away in a clear line of sight were 7-21 'far pops' per Manitoba run)
function walkStep(e, dt, d) {   // true while still walking. Natural gait: eased speed, capped turn rate, look-ahead steering, right-hand passing, braking, wall clearance.
  const w = e.walk, H = e.mesh.userData.human, f = pathField(w.tx, w.ty, !!w.opts.tubes), W = world.W, gt = gaitFor(e);
  const clampY = () => { const here = world.hostileGround(e.x, e.z), ahead = world.hostileGround(e.x + Math.sin(e.heading || 0) * 0.6, e.z + Math.cos(e.heading || 0) * 0.6), gy = (e.v || 0) > 0.2 && ahead > here ? ahead : here, y0 = e.y || 0, dy = gy - y0; e.y = y0 + Math.max(-2.4 * dt, Math.min(3.2 * dt, dy * Math.min(1, dt * 9))); e.mesh.position.y = e.y; };
  const finish = () => { e.walk = null; e.v = 0; e.heading = undefined; e.run = false; e.crawl = false; e.climbing = false; if (w.opts.returnTo) { e.retT = 2.4; e.returnTo = w.opts.returnTo; } if (w.opts.sim) e.simKey = w.opts.sim; if (w.opts.board) { if (H) { H.play('idle', { fade: 0.3 }); H.standing = true; H.add = null; } e.walking = false; return false; }   /* settled on a spot in the car */ if (w.vanish) { const c = world.car; if (c && G.lift && world.tile(e.x, e.z).join() === c.tx + ',' + c.ty) { const used = new Set(ents.filter(o => o.board).map(o => o.boardSlot)), pt = ([l, b]) => [c.x - c.dy * l - c.dx * b, c.z + c.dx * l - c.dy * b]; let k = 0, bd = 1e9; CAR_SLOTS.forEach((q, i) => { const [qx, qz] = pt(q), dd = Math.hypot(qx - e.x, qz - e.z) + (used.has(i) ? 100 : 0); if (dd < bd) { bd = dd; k = i; } }); const [sl, sb] = CAR_SLOTS[k]; e.boardSlot = k; e.board = true; G.lift.boardN = (G.lift.boardN || 0) + 1;   /* the doors close when nobody else is walking up, or after 4 s (carStep) */ startWalk(e, 0, 0, false, { point: [c.x - c.dy * sl - c.dx * sb, c.z + c.dx * sl - c.dy * sb], board: true }); return true; }   /* in the car: step to a free spot in it (not all on the centre), the doors close on them (carStep), then they are gone */   /* in the car: the doors close on them (carStep), then they are gone */ else dropBody(e); } else { if (w.opts.off && !w.opts.point) { const [cx, cz] = world.center(w.tx, w.ty); if (w.opts.sim) e.simKey = w.opts.sim; startWalk(e, w.tx, w.ty, false, { point: [cx + w.opts.off[0], cz + w.opts.off[1]] }); return true; }   /* sharing a tile in a full room: step off its centre */ if (!w.opts.point) { const [cx, cz] = world.center(w.tx, w.ty); e.x = cx; e.z = cz; e.mesh.position.x = cx; e.mesh.position.z = cz; } poseFor(e); } return false; };
  if (e.heading === undefined) e.heading = e.mesh.rotation.y;
  const turnTo = (gx, gz, k = 1) => { const want = Math.atan2(gx - e.x, gz - e.z); const err = Math.atan2(Math.sin(want - e.heading), Math.cos(want - e.heading)); const mt = (e.v > 0.3 ? Math.min(5.2, gt.turn) : Math.min(3.4, gt.turn * 1.3)) * dt * k; e.heading += Math.max(-mt, Math.min(mt, err)); e.mesh.rotation.y = e.heading; return err; };
  const animate = (clip, scale) => { if (!H) return; if (!e.walking || e.clip !== clip) { try { H.play(clip, { fade: 0.2 }); } catch (er) { H.play('idle'); } H.standing = false; e.walking = true; e.clip = clip; } };
  const [mx0, my0] = world.tile(e.x, e.z);
  // short sidestep / settle to a point (dodging): straight toward it, no path field
  if (w.opts.point) {
    e.v = e.v || 0; const [px, pz] = w.opts.point, dist = Math.hypot(px - e.x, pz - e.z); if (dist < 0.07) return finish();
    const err = turnTo(px, pz, 1.4), sp0 = (w.opts.run ? 3.0 : 1.5) * Math.max(0.2, Math.cos(Math.min(1.3, Math.abs(err)))) * Math.min(1, 0.25 + dist / 0.6);
    e.v = (e.v || 0) + Math.max(-12 * dt, Math.min(9 * dt, sp0 - e.v)); const sp = Math.min(e.v * dt, dist); e.x += Math.sin(e.heading) * sp; e.z += Math.cos(e.heading) * sp; if (!w.opts.board) { const q = { x: e.x, z: e.z, y: e.y || 0 }; world.resolve(q, 0.27); e.x = q.x; e.z = q.z; }   /* a boarder stays inside the car even once its doors make the tile solid */ e.mesh.position.x = e.x; e.mesh.position.z = e.z; clampY();
    animate(w.opts.run ? gt.clip : 'walk'); if (H && d <= 22) { H.add = null; H.lookYaw += (0 - H.lookYaw) * Math.min(1, dt * 4); H.update(dt * Math.max(0.5, Math.min(2.2, e.v / (w.opts.run ? 3.0 : 0.95)))); } return true;
  }
  let cur = f[mx0 + my0 * W];
  if (cur < 0) {   // grazed a blocked corner: step back onto the nearest walkable tile instead of giving up
    let best = null, bd = 1e9; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = mx0 + dx, y = my0 + dy; if (x < 0 || y < 0 || x >= W || y >= world.H || f[x + y * W] < 0) continue; const [cx, cz] = world.center(x, y), dd = Math.hypot(cx - e.x, cz - e.z); if (dd < bd) { bd = dd; best = [cx, cz]; } }
    if (!best) return finish(); e.x += (best[0] - e.x) * Math.min(1, dt * 6); e.z += (best[1] - e.z) * Math.min(1, dt * 6); e.mesh.position.x = e.x; e.mesh.position.z = e.z; cur = 1;
  }
  const [tx, ty] = world.tile(e.x, e.z); cur = f[tx + ty * W] >= 0 ? f[tx + ty * W] : cur;
  e.crawl = world.isTube(tx, ty); e.climbing = world.tubeKind(tx, ty) === 'lad'; const vault = world.grid[ty]?.[tx] === 2;
  const [fx, fz] = world.center(w.tx, w.ty), toEnd = Math.hypot(fx - e.x, fz - e.z);
  // look-ahead: follow the field downhill and aim at the furthest tile in clear sight (with body-width clearance)
  let gx, gz, ax = tx, ay = ty, av = cur; const chain = [], tubeish = e.crawl || e.climbing || w.opts.tubes;
  for (let k = 0; k < (tubeish ? 1 : gt.cut ? 6 : 4) && av > 0; k++) { let best = av, bx = ax, by = ay; for (const [dx, dy] of WALK_DIRS) { const nx = ax + dx, ny = ay + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= world.H) continue; if (!tubeStep(world.d, ax + ay * W, nx + ny * W, dx, dy)) continue;   /* same edge rule as World.field: tubes are entered / left only through their open ends (bends turn) */ const v = f[nx + ny * W]; if (v >= 0 && v < best) { best = v; bx = nx; by = ny; } } if (best === av) break; ax = bx; ay = by; av = best; chain.push([bx, by]); }
  if (!chain.length) { gx = fx; gz = fz; } else { let pick = chain[0]; for (const c of chain) { const [cx, cz] = world.center(c[0], c[1]); if (c === chain[0] || (world.los(e.x, e.z, cx, cz) && BODY_EDGES.every(([ox, oz]) => world.los(e.x + ox, e.z + oz, cx + ox, cz + oz)))) pick = c; else break; } [gx, gz] = world.center(pick[0], pick[1]); }
  if (av === 0 && chain.length && chain[chain.length - 1][0] === w.tx && chain[chain.length - 1][1] === w.ty && world.los(e.x, e.z, fx, fz)) { gx = fx; gz = fz; }
  if (cur === 0) { gx = fx; gz = fz; }
  // pass others on the right-hand side (so two people meeting both step the same way), slow for anyone you cannot get round
  let slow = 1; const dxg = gx - e.x, dzg = gz - e.z, dg = Math.hypot(dxg, dzg) || 1, ux = dxg / dg, uz = dzg / dg, rx = uz, rz = -ux;   // (rx, rz) = right of travel
  if (cur < (e.bestF ?? 1e9) - 0.5 || e.liftWait != null) { e.bestF = cur; e.bestT = G.time; w.np = 0; } if (G.time - (e.bestT ?? G.time) > 5 && toEnd > 0.5) { e.forceT = 2; e.bestT = G.time; e.bestF = cur; if (++w.np >= 4 && w.opts.sim && (w.vanish ? hiddenFar : unseenAt)(e.x, e.z)) return finish(); }   /* a lift walk cut short vanishes: only where nobody can see it */   // no progress for 5 s: ignore everyone and head straight down the field for a moment; a schedule walk held up for 20 s is cut short, but only out of sight. Waiting in the lift line is not being held up: the others there were pushed through every 5 s
  if (e.forceT > 0) e.forceT -= dt;
  for (let i = 0; !(tubeish || e.forceT > 0) && i <= ents.length; i++) {   // everyone in the crew, then you
    const c = ents[i], isP = i === ents.length; if (!isP && (c === e || c.kind !== 'crew' || !c.mesh || c.board)) continue; const o = isP ? P : c.mesh.position;   // where their body really is (a seated / operating body sits on the seat or use point, not on its logical tile centre)
    const ox = o.x - e.x, oz = o.z - e.z; if (Math.abs(ox) > 3.0 || Math.abs(oz) > 3.0) continue; const od = Math.hypot(ox, oz); if (od > 3.0 || od < 1e-3) continue; const ahead = (ox * ux + oz * uz) / od; if (ahead < 0.3) continue; const lat = ox * rx + oz * rz; if (Math.abs(lat) > 1.3) continue;
    const need = gt.space * 1.05 - (isP ? 0.1 : 0), k = Math.max(0.25, 1 - od / 3.0) * 1.2, off = Math.min(need * k, dg * 0.6, 1.0); gx += rx * off; gz += rz * off;   // always bear right of them
    if (od < 0.8 + gt.space * 0.3 && (!(e.ghost > 0) || isP)) slow = Math.min(slow, Math.max(0.05, (od - 0.35) / 0.8));
  }
  const carFull = (G.lift?.boardN || 0) >= CAR_SLOTS.length;   // a full car takes nobody else (they wait for the next one)
  if (w.vanish && toEnd < 2.4 && (world.grid[w.ty]?.[w.tx] !== 0 || ((G.lift?.shutT > 0 || carFull) && toEnd > 1.3))) slow = 0.05;   // the lift doors are shut (or closing on a full car): wait in front of them
  // waiting for the lift: stand beside the doors (LIFT_WAIT) while the car is shut / cycling or someone is stepping out (arrivals first)
  let liftWait = false, lineD = 0; const car = world.car;
  const held = !!G.lift?.held;   // the player has stood in the open car for a while without using its panel: wait outside until they get out (carStep)
  const shutNow = !!G.lift && (G.lift.shutT > 0 || carFull || held || !!G.fx?.liftLocked), Wq = (w.vanish && car && G.lift) ? ents.filter(o => o !== e && o.liftWait != null && !o.board && o.walk?.vanish) : [], lineOn = shutNow || Wq.length > 0;
  let atSpot = false;
  if (w.vanish && car && G.lift && toEnd < (lineOn ? 9 : 4.2) && cur <= (lineOn ? 4 : 2) && (toEnd > 1.3 || held)) {   // up to 4 steps out while there is a line (the car shut / full / held, people waiting), else beside the doors only
    const shut = shutNow, out = !shut && ents.some(o => o !== e && o.fromCar > G.time - 8 && o.walk && !o.board && Math.hypot(o.x - car.x, o.z - car.z) < 1.8);   // someone who just came out of the car is still in it / its doorway
    // the car is open: as many as it has room for leave the line, front first (iteration 4: all 13 of a surge rushed the doors at once, then 7 had to back off again); newcomers join the line behind
    let stay = shut || out; if (!stay && Wq.length && !e.liftGo) { const room = CAR_SLOTS.length - (G.lift.boardN || 0) - ents.filter(o => o !== e && o.walk?.vanish && !o.board && o.liftWait == null && (o.liftGo || Math.hypot(o.x - car.x, o.z - car.z) < 4.2)).length;   /* already on their way in (called forward from anywhere in the line, or close) */ stay = e.liftWait != null ? Wq.filter(o => o.liftWait < e.liftWait).length >= room : Wq.length >= room; }
    if (!stay && Wq.length) e.liftGo = true; else if (shut || (out && Math.hypot(e.x - car.x, e.z - car.z) < 2.6)) e.liftGo = false;   // called forward: keeps going (no flip back into the line as a newcomer) until the doors shut / someone steps out again
    if (e.liftGo && out && !shut) { stay = false; slow = 0; atSpot = true; gx = car.x; gz = car.z; }   /* standing still facing the car, not squeezing through anyone */   // arrivals stepping out while a called group walks up: those further out stop where they are and go on once the doorway is clear, not back to the line (iteration 5 trace: 8 called people sent back for 5 s per arrival)
    const door = stay ? liftWaitSpots(car) : null, spots = door && (door.length ? door.concat(liftQueueSpots(car)) : door), nd = door?.length || 0;   // the 6 door spots first, then the line further back (iteration 4)
    if (spots?.length) {
      // nobody has claimed it or stands on it. Someone in the line on their way to their own place, or anyone walking past, does not take it: that
      // took places from the people standing on them, who picked another one across the doorway, which took the next one's place as they passed...
      // (test walk 'held by the player': places changed hands every few frames and two crossing walkers stood 0.16-0.3 m apart, seeds 4 / 13)
      const free = (q, i) => !ents.some(o => o !== e && o.kind === 'crew' && o.mesh && !o.board && (o.liftWait === i || (o.liftWait == null && !(o.walk && (o.v || 0) > 0.1) && Math.hypot(o.x - q[0], o.z - q[1]) < 0.5)));
      const cost = (q, i) => i < nd ? Math.hypot(q[0] - e.x, q[1] - e.z) + i * 0.15 : 50 + i;   // the nearest door spot, else the front-most free place in the line
      let k = e.liftWait ?? -1; if (k < 0 || k >= spots.length || !free(spots[k], k) || (k >= nd && spots.some((q, i) => i < k && free(q, i)))) { k = -1; let bd = 1e9; spots.forEach((q, i) => { const dd = cost(q, i); if (dd < bd && free(q, i)) { bd = dd; k = i; } }); }   // in the line: move up when a place ahead frees
      if (k >= 0) { e.liftWait = k; liftWait = true; const [qx, qz] = spots[k], dq = Math.hypot(qx - e.x, qz - e.z); lineD = dq; if (dq < 0.12) { gx = car.x; gz = car.z; slow = 0; atSpot = true; } else if (dq < 1.5 || world.los(e.x, e.z, qx, qz)) { gx = qx; gz = qz; slow = Math.max(0.05, Math.min(1, dq / 1.2)); }
        else { const [sx, sy] = world.tile(qx, qz), f2 = pathField(sx, sy); let ax = tx, ay = ty, pick = null;   /* a place in the line round a corner: follow the path to it (its own field) until it is in sight. Was the car's field, whose goal is the car: someone */
          for (let s = 0; s < 4; s++) { let bv = f2[ax + ay * W], nx = -1, ny = -1; for (const [dx, dy] of WALK_DIRS) { const v = f2[ax + dx + (ay + dy) * W]; if (v >= 0 && (bv < 0 || v < bv)) { bv = v; nx = ax + dx; ny = ay + dy; } } if (nx < 0) break; ax = nx; ay = ny; const [cx, cz] = world.center(ax, ay); if (!pick || world.los(e.x, e.z, cx, cz)) pick = [cx, cz]; else break; }   /* stepping out of a held car crept back to its centre (pathing iteration 6) */
          [gx, gz] = pick || [qx, qz]; } }
    }
  }
  // the player holds the car: nobody waits in it. Whoever is in it (a boarder told to take the next one) or in its doorway steps straight out first,
  // keeping their own side, until 1.7 m in front of it, and only then goes to their place (stepOut). Before, someone in a front corner of the car
  // headed straight for a place in the line on the far side of the doors: they slid along the threshold inside the car, or, bearing right of the
  // others crossing the doorway, back into it, and stood there for 10+ s (test walk 'held by the player', seeds 8 / 18)
  if (held && w.vanish && car) { const ox = e.x - car.x, oz = e.z - car.z, dc = Math.hypot(ox, oz), fw = ox * car.dx + oz * car.dy, lat = -ox * car.dy + oz * car.dx;
    if (dc < 1.3 || (tx === car.tx && ty === car.ty)) e.stepOut = true; else if (fw >= 1.7 || Math.abs(lat) >= 1.3) e.stepOut = false;
    if (e.stepOut) { const l = Math.max(-0.7, Math.min(0.7, lat)); gx = car.x + car.dx * 2.6 - car.dy * l; gz = car.z + car.dy * 2.6 + car.dx * l; slow = 1; atSpot = false; }
    else if (!liftWait && !atSpot) { if (dc < 1.6) { gx = car.x + car.dx * 2.6; gz = car.z + car.dy * 2.6; slow = 1; } else if (dc < 4.5) slow = Math.min(slow, 0.05); } }   // no door spot / line place: step out to the doorway side and wait there
  else e.stepOut = false;
  if (!liftWait) { e.liftWait = null; e.waitT0 = null; } else e.waitT0 ??= G.time;   // waitT0: since when (simBodies holds back new arrivals once someone has waited 3 s)
  const doorWait = liftWait || (slow === 0.05 && w.vanish && toEnd < 2.4);
  if (!w.chk || G.time - w.chk.t > 4) { if (w.chk && !doorWait && toEnd > 0.6 && !tubeish && Math.hypot(e.x - w.chk.x, e.z - w.chk.z) < 0.3) e.ghost = 1.5; w.chk = { t: G.time, x: e.x, z: e.z }; }   // creeping (< 0.3 m in 4 s) behind someone who will not clear the way: squeeze past too, not only when stopped dead
  // heading steers toward the goal at a capped rate; speed eases with turn error, nearness to the end, braking distance and obstacles
  const err = turnTo(gx, gz);
  e.pauseCool = (e.pauseCool || 0) - dt; if ((e.pauseT || 0) > 0) { e.pauseT -= dt; slow = Math.min(slow, 0.05); } else if (Math.abs(err) > 0.8 && e.v > 0.7 && e.pauseCool <= 0 && gt.pause > 0 && Math.random() < gt.pause * dt * 8) { e.pauseT = 0.5 + Math.random() * 0.8; e.pauseCool = 5; }
  const turnK = (Math.abs(err) > 1.2 && toEnd > 0.5) ? 0 : Math.max(0.25, Math.cos(Math.min(1.3, Math.abs(err)))), brake = Math.sqrt(2 * 1.5 * gt.accel * Math.max(0, toEnd - 0.04)) + 0.12;
  let target = gt.v * slow * turnK * (e.climbing ? 0.4 : e.crawl ? 0.5 : vault ? 0.55 : 1); if (!w.vanish) target = Math.min(target, brake, Math.abs(err) > 0.5 ? 0.15 + 2.6 * toEnd : 1e9);   // turning in at the end: slow enough that the capped turn rate can still point at the spot (a jogger arriving 0.1 m off the tile centre at ~1.1 m/s, a quarter of their 4.1 m/s, circled it for good: test walk 'walk to another room', seed 31)
  if (liftWait && !atSpot) target = Math.min(target, Math.sqrt(3 * gt.accel * lineD) + 0.12);   // brake in time for a place in the lift line: someone jogging up at 4.6 m/s ran 0.5 m past theirs, right up against the person waiting next to it
  e.v = (e.v || 0); e.v += Math.max(-1.5 * gt.accel * dt, Math.min(gt.accel * dt, target - e.v));
  if (w.vanish && toEnd < 3.4 && G.lift) G.lift.npcT = 1;   // someone is walking up to the lift: the doors open for them too (carStep)
  if (toEnd < 0.05 && !w.vanish) return finish();
  if (w.vanish && cur === 0 && toEnd < 0.75 && !liftWait) return finish();   // inside the car: step to a free spot in it (finish), not everyone onto its centre
  // blocked by someone for a while: squeeze past (ghost through NPCs) rather than teleport; a player in a one-tile corridor is simply waited for
  if (e.v < 0.05 && slow < 0.3) { w.stuck += dt; if (w.stuck > 2.5) e.ghost = 1.5; if (w.stuck > 30 && (w.vanish ? hiddenFar : unseenAt)(e.x, e.z)) return finish(); } else w.stuck = Math.max(0, w.stuck - dt);
  if (atSpot) e.ghost = 0;   // standing in the lift line on purpose: not squeezing through anyone
  if (e.fromCar > G.time - 6 && world.car && Math.hypot(e.x - world.car.x, e.z - world.car.z) < 1.6) e.ghost = Math.max(e.ghost || 0, 0.2);   // just out of the lift: step out of the car through the others who came with you (not the player)
  if (e.ghost > 0) e.ghost -= dt;
  const sp = Math.min(e.v * dt, toEnd); e.x += Math.sin(e.heading) * sp; e.z += Math.cos(e.heading) * sp;
  const nearCar = world.car && Math.hypot(e.x - world.car.x, e.z - world.car.z) < 2.6;   // the car and its doors have their own choreography (spots in the car, holding back while it cycles); everyone keeps their space once outside the doors (iteration 2)
  const sep = G.walkSep ?? WALK_SEP; if (!tubeish && (!nearCar || Math.hypot(e.x - world.car.x, e.z - world.car.z) > 1.3) && !atSpot && toEnd > 0.3 && !(e.ghost > 0)) for (const c of ents) { if (c === e || c.kind !== 'crew' || !c.mesh || c.board) continue; const o = c.mesh.position, ox = e.x - o.x, oz = e.z - o.z; if (Math.abs(ox) >= sep || Math.abs(oz) >= sep) continue; const od = Math.hypot(ox, oz); if (od < sep) { const side = od > 1e-3 ? Math.sign(ox * rx + oz * rz) || 1 : (e.person.id & 1 ? 1 : -1), k = Math.min(sep - od, 0.8 * dt) * side; e.x += rx * k; e.z += rz * k; } }   // personal space: a walker slides sideways (never back) off anyone closer than `sep` (side by side in a doorway, overtaking) instead of walking through them; not while squeezing past (ghost)
  if (!e.climbing) { const q = { x: e.x, z: e.z, y: e.y || 0 }; world.resolve(q, 0.26); e.x = q.x; e.z = q.z; }   // never clip walls
  if (toEnd < 0.35 && !w.vanish) { const k = Math.min(1, dt * 7); e.x += (fx - e.x) * k; e.z += (fz - e.z) * k; }   // ease onto the exact spot
  e.mesh.position.x = e.x; e.mesh.position.z = e.z; clampY();
  if (w.opts.push) pushHook(e, w, dt);   // pushing a cart (js/haul.js): ~0.7x speed, the cart rolls ahead; sets e.climbing so the 'push' clip / 0.23 m/s stride / no-fidget path below is used
  if (H) {
    // clip by what the body is really doing: idle while (nearly) standing, the gait clip otherwise, jog above ~2 m/s (hysteresis so it does not flicker)
    let clip = e.climbing ? 'push' : e.crawl || vault ? 'crouch_fwd' : gt.clip;
    if (!e.climbing && !e.crawl && !vault) { if (e.v < (e.clip === 'idle' ? 0.32 : 0.16)) clip = 'idle'; else if (gt.clip === 'jog_fwd') clip = e.v > (e.clip === 'jog_fwd' ? 1.9 : 2.2) ? 'jog_fwd' : 'walk'; else if (e.v > 2.4) clip = 'jog_fwd'; }
    if (H && !H.has(clip)) clip = H.has('walk') ? 'walk' : 'idle'; animate(clip);
    if (d > 22) return true;
    if (!e.run && !e.crawl && !e.climbing && !vault) fidgetStep(e, dt, d); else { H.add = null; }
    const ph = e.gaitBase.phase; e.gt = (e.gt || 0) + dt; let look = Math.sin(e.gt * 0.7 + ph) * gt.sway * (gt.look ? 3 : 1); const pd = Math.hypot(P.x - e.x, P.z - e.z);
    if (pd < 3.8 && Math.abs(Math.atan2(P.x - e.x, P.z - e.z) - e.heading) < 1.2 && hash01('glance', e.person.id, Math.floor(e.gt / 3)) < gt.glance) look = Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(Math.atan2(P.x - e.x, P.z - e.z) - e.heading), Math.cos(Math.atan2(P.x - e.x, P.z - e.z) - e.heading))));
    const stride = e.climbing ? 0.23 : e.crawl || vault ? 0.62 : clip === 'jog_fwd' ? 4.7 : clip === 'sprint' ? 8 : 0.95 * (e.strideK || (e.strideK = Math.max(0.85, Math.min(1.3, Math.pow((H.height || 1.7) / 1.7, 1.2))))), ts = clip === 'idle' ? 1 : Math.max(e.climbing ? 0.8 : 0.4, Math.min(clip === 'sprint' ? 1.6 : 2.2, e.v / stride));
    H.lookYaw += (look - H.lookYaw) * Math.min(1, dt * 3.5); H.play(clip, { fade: 0.22, speed: ts }); H.update(dt);   // speed is the action's own time scale, so crossfades keep their length
  }
  return true;
}

// ---- NPC sim bodies: people the sim puts on this deck get a body; others are abstract. A body always walks: to its next spot on this deck
// (real path, js/sim.js lists a person at their destination as soon as they set off), to the lift car when the sim sends them to another
// deck (the doors close on them, carStep), and out of the car when they arrive. Bodies only appear in place on a deck load (force).
const liftKeepClear = (x, y) => { const c = world.car; return !!c && ((x === c.tx && y === c.ty) || (x === c.tx + c.dx && y === c.ty + c.dy)); };   // the car (its tile can belong to the room it opens into) and the tile at its doors: nobody sits / stands there
const SPOT_ELSE = { sofa: ['table', 'bench', 'bar'], table: ['sofa', 'bench', 'bar'], bar: ['sofa', 'table', 'bench'], weightbench: ['exercise_bike', 'dumbbell_rack', 'treadmill'] };   // where to be instead when the room has none of that furniture
function simTileFor(person, e) {   // a tile in the person's room: beside the furniture of their spot (facing it) when there is some, else spread by id
  if (e.activity === 'repairing') { const t = repairStand(person); if (t) return t; }   // crew repair (js/repair.js): the tile beside the hardware / junction
  const d = world.d, S = G.social, sx = e.tx ?? e.stx, sy = e.ty ?? e.sty, kinds = propsFor(e.spot);   // spot -> prop kinds (js/equipment.js: bar -> table, locker -> shelving …)
  let R = sx == null ? null : d.rooms?.find(r => r.type === e.room && sx >= r.x && sx < r.x + r.w && sy >= r.y && sy < r.y + r.h) || null;   // the room instance the sim chose (friends converge on one), not any room of that type
  const inR = (x, y) => !R || (x >= R.x && x < R.x + R.w && y >= R.y && y < R.y + R.h), ok = (x, y) => d.grid[y]?.[x] === 0 && !world.isTube(x, y) && d.room[y][x] === e.room && inR(x, y) && !liftKeepClear(x, y) && !storyStands(x, y);
  const bt = /^story_(look|visit)/.test(e.activity || '') && e.room === 'cargo' && G.duty?.ep?.s.here ? storyTile('cargo') : null, box = bt && { x: world.center(bt.x, bt.y)[0], z: world.center(bt.x, bt.y)[1], yaw: bt.dir * Math.PI / 2 };   // before the container, looking in
  const takenN = (x, y) => ents.reduce((n, o) => { if (o.kind === 'emh') { const [ox, oy] = world.tile(o.x, o.z); return n + (ox === x && oy === y ? 1 : 0); } if (!o.simmed || o.person === person || o.board || o.walk?.vanish) return n; const [ox, oy] = o.walk && !o.walk.opts.point ? [o.walk.tx, o.walk.ty] : world.tile(o.x, o.z); return n + (ox === x && oy === y ? 1 : 0); }, 0), taken = (x, y) => takenN(x, y) > 0;   // someone stands there or is on the way to it
  if (box) { let t = null, bd = 9; for (let y = 0; y < d.room.length; y++) for (let x = 0; x < d.room[y].length; x++) { if (!ok(x, y) || taken(x, y)) continue; const [cx, cz] = world.center(x, y), q = Math.hypot(cx - box.x - Math.sin(box.yaw) * 2.6, cz - box.z - Math.cos(box.yaw) * 2.6); if (q < bd) { bd = q; t = [x, y]; } } if (t) { t.face = [box.x, box.z]; return t; } }
  // free time (js/social.js): sit down with whoever of your people is already there, else at your circle's table (anchorOf)
  let h = (person.id * 2654435761 + 7) >>> 0, pal = null;
  if (S && e.free) { for (const t of S.seekTargets(person).slice(0, 5)) { pal = ents.find(o => o.simmed && o.person?.id === t.id && o.room === e.room && !o.board && !o.walk?.vanish && inR(...(o.walk && !o.walk.opts.point ? [o.walk.tx, o.walk.ty] : world.tile(o.x, o.z)))); if (pal) break; } h = (S.anchorOf(person) * 2654435761 + 7) >>> 0; }
  // that furniture is missing or full: a free place at the next best (card night at the table or the bar when there is no sofa), rather than standing about
  if (!e.alt && SPOT_ELSE[e.spot]) for (const s of [e.spot, ...SPOT_ELSE[e.spot]]) { const t = simTileFor(person, { ...e, spot: s, alt: true }); if (t?.prop) { t.spot = s; return t; } }
  for (let pass = 0; pass < 2; pass++) {
    const props = d.props.filter(p => kinds.includes(p.kind) && d.room[p.ty]?.[p.tx] === e.room && inR(p.tx, p.ty)), k0 = pal?.simProp ? Math.max(0, props.indexOf(pal.simProp)) : h % (props.length || 1);
    for (let k = 0; k < props.length; k++) { const p = props[(k0 + k) % props.length]; for (const [dx, dy] of WALK_DIRS) { const x = p.tx + dx, y = p.ty + dy; if (ok(x, y) && !taken(x, y)) { const t = [x, y]; t.face = world.center(p.tx, p.ty); t.prop = p; return t; } } }
    const tiles = []; for (let y = R ? R.y : 0; y < (R ? R.y + R.h : d.room.length); y++) for (let x = R ? R.x : 0; x < (R ? R.x + R.w : d.room[y].length); x++) if (ok(x, y)) tiles.push([x, y]);
    if (tiles.length) {
      if (pal) { const [px, py] = pal.walk && !pal.walk.opts.point ? [pal.walk.tx, pal.walk.ty] : world.tile(pal.x, pal.z); let best = null, bd = 1e9; for (const t of tiles) { const q = Math.abs(t[0] - px) + Math.abs(t[1] - py); if (q > 0 && q < bd && !taken(t[0], t[1])) { bd = q; best = t; } } if (best) { const t = [best[0], best[1]]; t.face = world.center(px, py); return t; } }   // nothing to sit at: stand with them
      let best = null, bn = 1e9; for (let k = 0; k < tiles.length; k++) { const t = tiles[(h + k) % tiles.length], n = takenN(t[0], t[1]); if (!n) return t; if (n < bn) { bn = n; best = t; } }
      { const t = [best[0], best[1]], [cx, cz] = world.center(t[0], t[1]), a = bn * 2.4 + (best[0] * 7 + best[1] * 3) % 6.28, q = { x: cx + Math.cos(a) * 0.62, z: cz + Math.sin(a) * 0.62, y: 0 }; world.resolve(q, 0.28); t.off = [q.x - cx, q.z - cz]; return t; }   // a full room (17 at a 12-tile mess): share the least crowded tile, standing off its centre (docs/pathing.md iteration 3: they all stood on one spot)
    }
    if (!R) break; R = null;   // an instance without floor of its own type: any room of that type on the deck (as before)
  }
  return null;
}
// the abstract sim waits for the body (js/sim.js holdBody): a trip on the player's deck is not over while the person's body is still walking it
function simHold(p, t) {
  if (!world || !G.shipDecks || G.phase === 'ride' || G.phase === 'select') return false; const here = G.shipDeck + 1;
  if (t.lift ? t.from.deckNo !== here : t.to.deckNo !== here) return false; const e = ents.find(x => x.simmed && x.person === p); if (!e) return false;
  return t.lift ? true : !!e.walk?.opts.sim && !e.walk.vanish;   // leaving: still walking to / standing in the car; on this deck: still on a schedule walk
}
// someone with a body on this deck leaves it by lift: bodies() stops listing them at once, so simBodies sends the body to the car in this
// same step instead of at its next 1.5 s pass (the body walked on to its old spot meanwhile, one more body than the sim lists: test-walk
// 'npc bodies vs sim', seed 15 ship 0: a lift arrival whose plan changed during the ride is turned round 0.3 s after stepping out)
function simDepart(a) { if (a.lift && world && a.from === G.shipDeck + 1 && ents.some(e => e.simmed && e.person === a.person && !e.board && !e.walk?.vanish)) G.simT = 0; }
const dropBody = (e) => { scene.remove(e.mesh); releaseHuman(e.mesh); const i = ents.indexOf(e); if (i >= 0) ents.splice(i, 1); };
function simBodies(dt, force = false) {
  G.simT = (G.simT || 0) - dt; if (!force && G.simT > 0) return; G.simT = 1.5; if (!world || !G.sim || G.phase === 'ride' || G.phase === 'select') { if (!force) return; }
  const here = G.sim.bodies(G.shipDeck + 1), L = G.lift, car = world.car, have = new Set(ents.filter(e => e.person).map(e => e.person)), busy = (e) => e.cower || e.haul || e.repairing || e.cb?.ai || e.stunT > 0;
  const place = (e, o, t) => { e.room = o.room; e.spot = t.spot || o.spot; e.stx = o.tx; e.sty = o.ty; e.free = o.free; e.faceAt = t.face || null; e.simProp = t.prop || null; };
  for (const e of ents.slice()) {   // leave / move
    if (e.kind !== 'crew' || !e.simmed) continue; const o = here.get(e.person.id), k = o ? `${o.room}|${o.spot}|${o.tx},${o.ty}` : 'lift';
    if (force) { if (!o || o.room !== e.room || e.board || e.walk?.vanish) { dropBody(e); have.delete(e.person); } continue; }
    if (e.board) continue;
    if (e.walk ? (!e.walk.opts.sim && !(!o && e.haul && car)) || e.walk.opts.sim === k : e.simKey === k || (o && o.room === e.room && busy(e))) continue;   // on its way there / already there / someone else's walk (haul, repair, dodge) / held (combat, repair pose). A cart job does not outlast the person's time on the deck: when the sim sends them off it, they leave the cart and walk to the lift (js/haul.js drops a job whose walk is replaced; iteration 6: the sim had them riding while the body kept pushing, one body too many on the deck)
    if (!o) { if (car) startWalk(e, car.tx, car.ty, true, { sim: k, ...(runFor(e.person) ? { run: true, tubes: true } : {}) }); else if (unseenAt(e.x, e.z)) dropBody(e); continue; }   // left the deck: walk to the lift and go
    const t = simTileFor(e.person, o); if (t) { place(e, o, t); startWalk(e, t[0], t[1], false, { sim: k, off: t.off, ...(runFor(e.person) ? { run: true } : {}) }); }   // a new room or spot on this deck: walk there
  }
  let n = 0; for (const o of here.values()) {   // arrive: out of the lift car (its doors are shut, or it is out of sight), a few at a time
    if (have.has(o.person) || o.person.status === 'dead') continue;
    const k = `${o.room}|${o.spot}|${o.tx},${o.ty}`, t = simTileFor(o.person, o); if (!t) continue; let [cx, cz] = world.center(t[0], t[1]); if (t.off) { cx += t.off[0]; cz += t.off[1]; } let rot = (o.person.id * 0.9) % 6.28, out = false;
    if (!force && car) {
      const hid = hiddenFar(car.x, car.z) && CAR_SLOTS.every(([l, b]) => hiddenFar(car.x - car.dy * l - car.dx * b, car.z + car.dx * l - car.dy * b)) && ents.every(q => !q.board || hiddenFar(q.x, q.z));   /* every spot in the car, not only its centre (iteration 5: an arrival appeared on a side spot in sight round a corner) */   // nobody waiting in the car is in sight either (they are removed when the car comes back)
      if (n >= 3 || G.fx?.liftLocked) continue;   // at most 3 per cycle (this line sat inside the comment above until iteration 2)
      if (!hid && !(L && !world.liftOpen && L.closedT > 1)) { if (L && !inCarTile() && !(L.shutT > 0) && !L.boardN && !liftComing()) L.shutT = 1.6; if (L) L.arrive = true; continue; }   // the player is looking into the open car: it leaves and comes back with them, but not while people are boarding or walking up to it: they arrive when the doors shut on those (one cycle, docs/pathing.md iteration 3)
      if (ents.some(q => q.liftWait != null && q.waitT0 != null && G.time - q.waitT0 > 3)) continue;   // people have been waiting beside the doors: let them board first (turns, not a steady stream out of the car)
      if (world.liftOpen && (L?.boardN || ents.some(q => q.liftGo && q.walk?.vanish && !q.board))) continue;   // a carful is boarding / called forward: arrivals come behind the doors that shut on them (iteration 5 trace: arrivals in an open, unseen car dropped the boarders and sent the called group back for 5-15 s)
      const spot = CAR_SLOTS.map(([l, b]) => [car.x - car.dy * l - car.dx * b, car.z + car.dx * l - car.dy * b]).find(([x, z]) => !ents.some(q => q.kind === 'crew' && q.mesh && !q.board && Math.hypot(q.x - x, q.z - z) < 0.6)); if (!spot) continue; n++; [cx, cz] = spot;   /* a free spot in the car (others may still be stepping out) */ rot = Math.atan2(car.dx, car.dy); out = true; if (L) { L.npcT = 4; if (L.boardN) { for (const e of ents.slice()) if (e.board) dropBody(e); L.boardN = 0; } } if (!world.liftOpen) world.setLiftOpen(true);
    } else if (!force && !unseenAt(cx, cz)) continue;
    o.person.status = 'seen';
    const m = makeSurvivor(data0(), o.person) || makeCrew(0x2a5fb0); dressCrew(m, o.person); m.position.set(cx, 0, cz); m.rotation.y = rot; m.userData.rank = o.person.short; scene.add(m);
    const ne = { kind: 'crew', mesh: m, x: cx, z: cz, t: Math.random() * 6, used: false, fake: false, person: o.person, simmed: true, simKey: k }; place(ne, o, t); ents.push(ne);
    if (out) { startWalk(ne, t[0], t[1], false, { sim: k, off: t.off, ...(runFor(o.person) ? { run: true } : {}) }); ne.pauseT = 0.4 + n * 0.6; ne.fromCar = G.time;   /* one after another, not all at once */ ne.mesh.userData.human?.play('idle', { fade: 0 }); } else poseFor(ne);
  }
}
const data0 = () => mulberry32((G.runSeed ^ 0x5eed) >>> 0);
initHaul({ camera, nearestRepair, get world() { return world; }, get ents() { return ents; }, scene, P, G, vmScene, sound, startWalk, simTileFor, gaitFor, pathField, cue: (p, c) => voiceCue(p, c), speak });   // js/haul.js glue context
G.nav = new NavHUD({ G, P, TS, get world() { return world; }, get repairPts() { return repairPts; } });   // js/nav-hud.js
G.menus = new Menus({ G, P, camera, renderer, canvas, get world() { return world; }, get ents() { return ents; }, isLocked: () => locked, requestLock, resumeGame, pause: () => { G.phase = 'paused'; showScreen('pause'); }, interact, talkMenu, terminalMenu, dutyMenu, showStatus });   // js/menus.js (key router: registered before main's keydown)
G.panels = new PanelUI({ getCore: () => G.shipCore, getCtx: () => panelCtx, ui: G.ui, say: (m, c) => G.say(m, c), onChange: panelChanged, onClose: standUp });   // js/panels.js: station panels (live: the world keeps running)
G.stowUI = new StowUI({ stow: () => G.stow, place: (r) => ROOMS[r]?.label, take: stowTake, put: stowPut, stowables, ui: G.ui, say: (m, c) => G.say(m, c) });   // js/stowage.js: lockers, cabinets, drawers, crates (live layer, like a panel)
G.pad = new PadInput({ G, P, CFG, fire, secondary: () => { if (!(G.combat?.secondary(true))) fireGrapple(); }, resume: () => resumeGame() });
G.jobgame = new JobGameUI({ G, CFG, sound, caption: (t) => caption(t), store: learnedStore(() => CFG.learned, (v) => { CFG.learned = v; saveCfg(); }) });   // the job mini-game layer (js/jobgame-ui.js); CFG.learned = tools already explained
// Do a duty round / mission task "properly": at a station, the mini-game for what the job is (js/jobgames.js gameFor: label / room / sys, then the
// station itself; duty loops and mission tasks alike), after a one-time
// instruction card for that tool; the result sets the job's quality and time (win: proper and faster; fail: rushed, still done). Esc cancels:
// nothing happens and the job stays due. No tool at the spot, no UI (headless node), or the job cannot start here: the old direct path.
G.jobSeq = 0;
G.sites = new WorkSites({ THREE, G, P, keys, scene, getWorld: () => world, CFG, sound, paint: roomPaint });   // js/worksite-ui.js: in-room work sites (markers, checklist, item in hand)
G.hands = new Hands({ G, CFG, sound, caption: (t) => caption(t), skin: () => ownSkin(G.player?.look), sleeve: () => DIVISION[DEPT[G.player?.dept]?.division]?.color });   // the hands-on close-up at a work site (js/hands/ui.js, docs/hands.md)
// opts.console: play the station's console game even when the job is physical (tests / debugging)
const resultCard = (res, label) => { if (res.quality === 'proper') { G.sites?.card?.(`${String(res.label || 'Done').toUpperCase()}: ${label}`, ''); return; } const ok = res.why === 'time' ? 'OUT OF TIME' : res.label.startsWith('Ran') ? 'OUT OF TIME' : 'FUMBLED'; G.sites?.card?.(`${ok} — ${label}. Logged as RUSHED, duty score down.`, 'bad'); };   // one full-width card for every job end (games, console jobs, work sites)
const stillThere = (label) => G.duty?.roam ? `Stopped: ${label}. [E] at the station starts it again.` : `Stopped. ${label} is still due.`;
/** start the job; G.jobNow is the round or task under your hands until it is logged */
function startJob(it, opts = {}) { const r = beginJob(it, opts); if (r.ok) G.jobNow = it.id; return r; }
/** a clean job that is logged within a few seconds has been announced: 'done properly' a moment later would only repeat it */
function cleanSaid(it, res, r) { G.saidClean = res.quality === 'proper' && !it.task && (r.secs || 0) <= 5 ? it.id : null; }
function workingOn(id) { return G.jobNow === id && !!(G.sites?.active || G.hands?.open || G.jobgame?.active); }
function beginJob(it, opts = {}) {
  const D = G.duty; if (!D) return { ok: false, why: 'no duty' };
  const run = (q, o) => it.task ? D.doTask(it.id, q) : D.perform(it.id, q, o), label = it.label || it.task;
  const job = jobFor({ ...it, label }), c = D.check(it.id); if (!c.ok) return c;
  if (G.sites?.active) return { ok: false, why: `Finish ${G.sites.run.def.name.toLowerCase()} first ([J] stop working)` };
  if (G.hands?.open) return { ok: false, why: 'Finish what you are doing first' };
  if (job?.type === 'job' && !opts.console && G.ui) {   // the job's own mechanic (js/jobs/<billet>__<slug>.js): in the room (work-site host) or on the console overlay
    const mod = job.mod, seed = hash('job', G.runSeed || 1, it.id, G.jobSeq++);
    const apply = (res) => { resultCard(res, it.tale || label); const rr = run(res.quality, { timeMul: res.timeMul, game: res }); if (!rr.ok) { G.say(rr.why, 'warn'); return; } cleanSaid(it, res, rr); G.say(`${res.label}: ${it.tale || label}${rr.secs > 4 ? ` — logging it, ~${Math.round(rr.secs)} s` : ''}`, res.quality === 'proper' ? 'good' : 'warn'); };
    const cancelled = () => G.say(stillThere(it.tale || label));
    if (mod.host === 'room' && world) { const r = G.sites.start(it, null, { seed, mod, apply, cancelled }); return r.ok ? { ok: true, sites: true, job: mod.id } : r; }
    const steps = !opts.classic && stepsFor(mod.id, it.room || mod.job?.room);   // done by hand in the close-up (docs/hands.md); opts.classic: the job's older console game (tests)
    if (mod.host === 'console' && steps && G.hands) { G.hands.desk(mod, steps, { seed, label: it.tale || label, apply, cancelled, paint: roomPaint(it.room), fault: (why) => G.sites?.note?.('fault ' + why) }); return { ok: true, hands: true, job: mod.id }; }
    if (mod.host === 'console' && G.jobgame && !G.jobgame.active) { G.jobgame.start({ tool: { id: 'job:' + mod.id, name: mod.tool || mod.title, kind: 'job', how: mod.how, keys: mod.keys, mech: mod }, seed, label, station: stationName(it), apply, cancelled }); return { ok: true, game: true, job: mod.id }; }
  }
  if (job?.type === 'sites' && !opts.console && world && G.ui) {
    const seed = hash('worksite', G.runSeed || 1, it.id, G.jobSeq++);
    const r = G.sites.start(it, job.def, { seed, variant: job.variant, apply: (res) => {
      resultCard(res, it.tale || label); const rr = run(res.quality, { timeMul: res.timeMul, game: res }); if (!rr.ok) { G.say(rr.why, 'warn'); return; }
      cleanSaid(it, res, rr); G.say(`${res.label}: ${it.tale || label}`, res.quality === 'proper' ? 'good' : 'warn'); },
      cancelled: () => G.say(stillThere(it.tale || label)) });
    return r.ok ? { ok: true, sites: true } : r;
  }
  const tool = job?.type === 'game' ? job.tool : gameFor({ ...it, label });
  if (!tool || !G.jobgame || !G.ui || G.jobgame.active) return run('proper');
  const seed = hash('jobgame', G.runSeed || 1, it.id, G.jobSeq++);
  G.jobgame.start({ tool, seed, label, station: stationName(it), apply: (res) => {
    resultCard(res, it.tale || label); const r = run(res.quality, { timeMul: res.timeMul, game: res }); if (!r.ok) { G.say(r.why, 'warn'); return; }
    cleanSaid(it, res, r); G.say(`${res.label}: ${it.tale || label}${res.quality === 'proper' ? ` (${res.perfect ? 'half' : '40 % less'} time)` : ''}`, res.quality === 'proper' ? 'good' : 'warn'); },
    cancelled: () => G.say(stillThere(it.tale || label)) });
  return { ok: true, game: true };
}
const SPOT_NAME = { console: 'console', desk: 'desk terminal', captain_chair: 'command chair', 'command chair': 'command chair', holocube: 'holo-emitter', pad: 'transporter pad', lift: 'lift panel', junction: 'junction box', door: 'door panel', corridor: 'relay box', warpcore: 'core', replicator: 'replicator', stove: 'range', sink: 'sink', workbench: 'workbench', biobed: 'biobeds', locker: 'stores locker', tree: 'grow beds', table: 'tables', counter: 'counter' };
function stationName(it) { return `${ROOMS[it.room]?.label || it.room} · ${SPOT_NAME[it.spot] || it.spot || 'station'}`; }
// ---- "Do it properly" from anywhere (J board, J menu, hold-J wheel): start now when you are at the job, otherwise pin the route there and
// start it when you arrive (G.jobGo; checked in nomTick). One pending job at a time; a new choice replaces it.
const NO_STATION = ['door', 'corridor', 'lift', 'any', 'post'];
function nearSpot(spot, room, r = 3.6) { if (!world || !spot || NO_STATION.includes(spot)) return true; const ps = world.d.props.filter(p => p.kind === spot && world.d.room[p.ty]?.[p.tx] === room); if (!ps.length) return true; return ps.some(p => { const [x, z] = world.center(p.tx, p.ty); return Math.hypot(x - P.x, z - P.z) < r; }); }
function atJob(it) { const D = G.duty; if (!D || D.place.room !== it.room) return false; const j = jobFor({ ...it, label: it.label || it.task }); return j?.type === 'sites' || (j?.type === 'job' && j.host === 'room') || nearSpot(it.spot, it.room); }
/** the kind of prop a job is done at, when you have to stand at it (a job worked around the room starts anywhere in it) */
function jobSpot(it) { if (!it?.spot || NO_STATION.includes(it.spot)) return null; const j = jobFor({ ...it, label: it.label || it.task }); return j?.type === 'sites' || (j?.type === 'job' && j.host === 'room') ? null : it.spot; }
G.jobSpot = (pin) => { const id = pin.kind === 'job' ? String(pin.id).slice(4) : pin.kind === 'duty' || pin.kind === 'task' ? pin.id : null; return id ? jobSpot(G.duty?.loop(id) || G.duty?.findTask(id)) : null; };   // the guide (js/nav-hud.js) asks where in the room the way should end
function findJob(g) { const D = G.duty; return g.task ? D?.findTask(g.id) : D?.loop(g.id); }
function goJob(it, quiet = false) {
  const D = G.duty; if (!D || !it) return { ok: false, why: 'no duty' }; const label = it.label || it.task; if (it.state === 'pending' && D.soon(it) && D.place.room === it.room) { G.opening = true; try { D.open(it); } finally { G.opening = false; } } const c = D.check(it.id);
  if (!c.ok && !/^(Do this in|Go to) /.test(c.why || '')) return c;   // busy / not due: say why
  if (G.sites?.active) return { ok: false, why: `Finish ${G.sites.run.def.name.toLowerCase()} first ([J] stop working)` };
  if (c.ok && atJob(it)) { clearJobGo(); return startJob(it); }
  const j = jobFor({ ...it, label }), where = j?.type === 'sites' || j?.host === 'room' ? (ROOMS[it.room]?.label || it.room) : stationName(it);
  G.jobGo = { id: it.id, task: !!it.task, label: it.tale || label, room: it.room, spot: it.spot, where, at: G.time };
  G.nav?.setPin?.({ kind: 'job', id: 'job:' + it.id, label: it.tale || label, icon: 'do', type: it.room }, false);
  if (!quiet) G.say(`Follow the guide to ${theRoom(where.split(' · ')[0])}. The job starts when you get there.`, 'comp'); sound.tone?.(520, 0.07, 'sine', 0.05);
  return { ok: true, routed: true };
}
function clearJobGo() { if (!G.jobGo) return; G.jobGo = null; const N = G.nav; if (N?.pin?.kind === 'job') { N.setPin(null, false); N.pins.cleared = false; } }
function jobGoTick() {
  const g = G.jobGo; if (!g || G.phase !== 'play' || G.hands?.open || G.jobgame?.active || G.sites?.active) return; const it = findJob(g);
  if (!it || (g.task ? it.state !== 'active' : !['due', 'idle'].includes(it.state))) { clearJobGo(); return; }
  if (atJob(it)) { clearJobGo(); const r = startJob(it); if (!r.ok) G.say(r.why, 'warn'); }
}
G.goJob = goJob; G.clearJobGo = clearJobGo;
G.startJob = startJob;
G.combat = new Melee();   // js/grapple.js (uses the initHaul context above)
G.talk = new Talk({ boss: careerAnswer, G, P, THREE, camera, scene, renderer, CFG, vmScene, get post() { return post; }, get world() { return world; }, get ents() { return ents; }, speak, commsData, duties: () => DUTIES, voiceBark, canTalk: () => (G.phases?.hazard?.(G.shipDeck + 1, { zone: G.duty?.place.room === 'engineering' ? 'engineering' : '' }) ? 'Not now!' : null) });   // js/talk.js (after Menus: its key listener runs after the router)


// ---- NPC repair response glue (js/repair.js decides who goes where, in the abstract): here bodies walk (run when urgent) to the hardware
// on the player's deck, kneel / work the console with their handheld in hand, sparks fly, a small floating marker shows en route / working
// (progress ring) / needs a part, and the comm bus carries their lines. The player can hold E alongside (assist), take over, or order.
const runFor = (p) => { const ov = G.sim?.overrideOf?.(p); return !!ov && ((ov.prio >= 2 && ov.activity !== 'ordered') || (ov.activity === 'repairing' ? !!G.repair?.jobOf(p)?.urgent : ov.activity !== 'mission')); };
function setupRepair() {
  G.repair = null; if (!G.sim || !G.shipDecks) return;
  const say = (p, text, o = {}) => {
    const e = ents.find(x => x.simmed && x.person === p), d = e ? Math.hypot(e.x - P.x, e.z - P.z) : 1e9;
    if (!o.local) G.comms?.sim?.say?.({ from: commParty(p), to: o.to || BRIDGE_PARTY, text, priority: o.priority || 'routine', channel: 'comm', kind: 'repair' });
    else if (d < 8) G.say(`${p.short}: ${text}`, 'npc');
    if (d < 6) { try { speak(p, text, { gain: Math.max(0.25, Math.min(1, 1.2 - 0.15 * d)) }); } catch (er) { } }
  };
  G.repair = new RepairCrew({ roster: G.roster, sim: G.sim, shipState: G.shipState, clock: G.comms.clock, duties: DUTIES, decks: G.shipDecks.map(s => s.data), ship: G.ship, seed: G.runSeed, pace: runPace(), phases: G.phases, duty: G.duty, social: G.social, say, bodyState: repairBodyState, player: G.player });
  G.duty.broken = () => broken();
  G.duty.repairRows = () => G.repair ? G.repair.rows() : [];
}
// the tile a repairer works from on this deck (helpers one tile over), facing the hardware / junction; null when the job is elsewhere
function repairStand(p) {
  const j = G.repair?.jobOf(p); if (!j || !world || j.site.deckNo !== G.shipDeck + 1) return null; const s = j.site, d = world.d;
  let t = [s.stand[0], s.stand[1]];
  if (j.role === 'helper') { const nb = WALK_DIRS.map(([a, b]) => [t[0] + a, t[1] + b]).find(([x, y]) => d.grid[y]?.[x] === 0 && !world.isTube(x, y)); if (nb) t = nb; }
  const r = repairPts.find(q => q.sys === j.sys); t.face = !s.main && r && r.px !== undefined ? [r.px, r.pz] : world.center(s.face[0], s.face[1]); return t;
}
// a crew repairer standing at their repair tile (job on this deck, not held by a higher override): they wait there for the repair pose
// (beginRepairPose) and must not start the use script of their old schedule spot. opStart pulls the logical position up to 0.95 m per axis
// toward that prop's use point (1.1 m off the tile centre at the helm on USF Ontario), past the 1.0 m arrive radius below: the walk
// restarted every second and the job only began on the 150 s forced arrival (test.mjs pace-repair --seed 1)
function atRepairStand(e) {
  if (!e.person || !e.simmed || !G.repair) return false; const j = G.repair.jobOf(e.person); if (!j || j.suspended) return false;
  const t = repairStand(e.person); if (!t) return false; const [cx, cz] = world.center(t[0], t[1]); return Math.hypot(e.x - cx, e.z - cz) < 1.0;
}
function repairBodyState(p) {
  if (!world || G.sim.where(p)?.deckNo !== G.shipDeck + 1) return null;
  const e = ents.find(x => x.simmed && x.person === p); if (!e) return null; if (e.walk) return 'walking';
  const t = repairStand(p); if (!t) return 'arrived'; const [cx, cz] = world.center(t[0], t[1]); return Math.hypot(e.x - cx, e.z - cz) < 1.0 ? 'arrived' : 'walking';
}
function repairBodies(dt) {
  if (!G.repair || !world) return; G.repBodyT = (G.repBodyT || 0) - dt; const tick = G.repBodyT <= 0; if (tick) G.repBodyT = 0.25;
  for (const e of ents) {
    if (!e.simmed || e.kind !== 'crew' || !e.person) continue;
    const j = G.repair.jobOf(e.person), here = j && j.site.deckNo === G.shipDeck + 1 && !j.suspended;
    if (here && !e.walk && ['setup', 'working', 'part'].includes(j.state)) { if (!e.repairing?.npc) beginRepairPose(e, j); else e.repairing.job = j; }
    else if (e.repairing?.npc) endRepairPose(e);
    if (tick && here && j.state === 'travel' && !e.walk && !e.board && G.sim.where(e.person)?.room === j.site.room) {   // already in the right room: walk the last metres
      const t = repairStand(e.person); if (t) { const [cx, cz] = world.center(t[0], t[1]); if (Math.hypot(e.x - cx, e.z - cz) > 1.0) { if (e.op) opEnd(e); e.room = j.site.room; e.faceAt = t.face; startWalk(e, t[0], t[1], false, { run: j.urgent }); } }
    }
    if (tick) repairMarker(e, j);
  }
}
function beginRepairPose(e, j) {
  if (e.op) opEnd(e); const H = e.mesh.userData.human; e.repairing = { npc: true, sys: j.sys, job: j }; const t = repairStand(e.person); if (t?.face) e.faceAt = t.face;
  if (!H) return; H.standing = false; const clip = j.main ? 'interact' : 'fixing_kneeling'; try { H.play(H.has?.(clip) ? clip : 'interact', { fade: 0.3 }); } catch (er) { H.play('idle', { fade: 0.3 }); }
  const model = HANDHELDS[j.tool]?.model; if (model && !H.held?.hand_r) { holdItem(H, model, 'hand_r'); e.repTool = true; }
}
function endRepairPose(e) {
  const H = e.mesh.userData.human; e.repairing = null; if (H && e.repTool) dropItem(H, 'hand_r'); e.repTool = false; if (H) H.standing = true; e.faceAt = null; poseFor(e);
}
function repairBodyStep(e, dt, d) {   // sparks and clanks at the hardware while the job is in WORKING (RepairCrew owns the progress)
  const j = e.repairing.job; if (!j || j.state !== 'working' || d > 24) return;
  if (Math.random() < dt * 2.2) { const a = e.mesh.rotation.y; for (let i = 0; i < 5; i++) sparks.add(e.x + Math.sin(a) * 0.55, 0.5 + Math.random() * 0.7, e.z + Math.cos(a) * 0.55, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, SPARK, 0.4); if (d < 9 && Math.random() < 0.35) voiceCue(e.person, 'crack'); }
}
// the floating marker above a repairer: amber hex = en route, cyan + progress ring = working, red ! = needs a part (nav/menus agents restyle it)
function repairMarker(e, j) {
  if (!j) { if (e.repMark) { e.mesh.remove(e.repMark); e.repMark.material.map.dispose(); e.repMark.material.dispose(); e.repMark = null; } return; }
  let m = e.repMark; if (!m) { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const tex = new THREE.CanvasTexture(cv); m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); m.renderOrder = 20; m.userData.cv = cv; m.scale.set(0.34, 0.34, 1); m.position.y = 2.2 / (e.mesh.scale.y || 1); e.mesh.add(m); e.repMark = m; }
  const st = j.state === 'part' ? 'part' : j.state === 'working' || j.state === 'setup' ? 'work' : 'go', k = Math.round(j.progress * 20) / 20, key = st + k; if (m.userData.key === key) return; m.userData.key = key;
  const x = m.userData.cv.getContext('2d'), col = st === 'work' ? '#58c9b9' : st === 'part' ? '#ff5a4a' : '#f2a03d'; x.clearRect(0, 0, 64, 64);
  x.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; x.lineTo(32 + Math.cos(a) * 24, 32 + Math.sin(a) * 24); } x.closePath(); x.fillStyle = 'rgba(5,9,17,.78)'; x.fill(); x.lineWidth = 3; x.strokeStyle = col; x.stroke();
  if (st === 'work') { x.beginPath(); x.arc(32, 32, 29, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); x.lineWidth = 4; x.stroke(); }
  x.strokeStyle = x.fillStyle = col; x.lineCap = 'round';
  if (st === 'part') { x.font = 'bold 30px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', 32, 34); }
  else { x.lineWidth = 6; x.beginPath(); x.moveTo(23, 41); x.lineTo(36, 28); x.stroke(); x.lineWidth = 4; x.beginPath(); x.arc(39, 25, 6, 0.9, 5.4); x.stroke(); }
  m.material.map.needsUpdate = true;
}
// first mission task of a new run: route pinned (G.pin, read by the nav agent's guide-me pin in js/nav.js) + a one-time glowing hint line
function startIntro(ev) {
  if (G.intro || G.introDone) return; const here = G.shipDeck + 1, list = (G.plan?.[ev.room] || []).slice().sort((a, b) => Math.abs(a.deckNo - here) - Math.abs(b.deckNo - here)), s = list[0];
  G.pin = { kind: 'task', id: ev.id, room: ev.room, deck: s?.deck ?? G.shipDeck, label: ev.task };
  G.intro = { task: ev.task, id: ev.id, room: ev.room, t: 0 }; G.hud2?.hintEl?.classList.add('glow');
}
function endIntro() { G.intro = null; G.introDone = true; G.pin = null; G.hud2?.hintEl?.classList.remove('glow'); }
function introHint(dt) {
  const I = G.intro; if (!I) return ''; I.t += dt; if (I.t > 12) G.hud2?.hintEl?.classList.remove('glow');
  return G.duty.place.room === I.room ? `[J] Mission task: ${I.task} — due by end of shift` : `✦ Mission task: ${I.task} → ${ROOMS[I.room]?.label || I.room}, deck ${G.pin ? G.pin.deck + 1 : '?'} · route pinned`;
}

// ---- the player's billet: duty loops, orders, delegation, reports, mission task board (js/duty.js, js/hud-duty.js)
const runPace = () => G.mode === 'nominal' ? G.pace : paceFor('standard');   // free roam and career have no shift length
function setupDuty() {
  G.jobNow = G.saidClean = null; G.storyHold = G.storyAgain = G.storyTries = G.nearUntil = G.humCap = G.humAt = G.humT = 0; G.bodyOf = bodyOf;
  G.hud2?.destroy(); G.hud2 = null; G.duty = null; G.coach?.destroy(); G.coach = null; 
  const say = (m) => { if (m.kind === 'report') G.comms?.sim?.say?.({ from: commParty(m.from), to: BRIDGE_PARTY, text: m.text, priority: 'routine', channel: 'comm', kind: 'report' }); };
  // pace (js/pace.js): one scalar T, applied once each: clock rate, ShipState cascades, Duty constructor, Phases constructor (docs/pacing.md)
  G.pace = G.pace || readPace(location.search, localStorage, navigator.webdriver); G.comms.clock.setPace(runPace().T); G.shipState.paceT = runPace().T;
  const career = G.mode === 'career', roam = G.mode === 'roam' || career; G.duty = new (career ? CareerDuty : roam ? RoamDuty : Duty)({ file: G.file, walk: walkSecs, player: G.player, roster: G.roster, clock: G.comms.clock, sim: G.sim, duties: DUTIES, shipState: G.shipState, say, seed: G.runSeed, mission: G.mission, pace: runPace() });   // free roam: nothing is due, everyone else works (js/roam.js)
  G.duty.atJob = orderAt; G.duty.placeOf = (room) => { const l = (G.plan?.[room] || []).map(r => r.deck ?? r.deckNo - 1), here = G.shipDeck ?? 0; if (!l.length || !ROOMS[room]) return ''; const d = l.sort((a, b) => Math.abs(a - here) - Math.abs(b - here))[0]; return d === here ? ROOMS[room].label : `${ROOMS[room].label}, deck\u00a0${d + 1}`; };   G.hud2 = new DutyHUD({ getPhase: () => G.phase, onMenu: dutyMenu }); G.hud2.attach(G.duty);
  if ((!roam || career && teachToday(G.file)) && !navigator.webdriver && new URLSearchParams(location.search).get('coach') !== '0') G.coach = new Coach({ G, P, getPhase: () => G.phase }); if (G.duty) { G.duty.unsafe = (room) => !!deadlyRoom(room); G.duty.hold = (l) => (G.coach && G.coach.step >= 0 && G.coach.step < 5) || !!deadlyRoom(l.room) || workingOn(l.id); G.duty.handsOn = () => G.sites?.active ? `Finish ${G.sites.run.def.name.toLowerCase()} first ([J] stop working)` : ''; }   // a newcomer still in training never loses a round to the walk, and nobody loses one to a place that would kill them, or while they are at it. handsOn: a job half done is neither rushed nor handed over behind your back
  G.phases = new Phases({ shipState: G.shipState, alerts: G.comms.alerts, roster: G.roster, duty: G.duty, seed: G.runSeed, say: (t, k) => G.say(t, k), enabled: !navigator.webdriver || new URLSearchParams(location.search).get('phases') === '1', pace: runPace(), roam }); $('leavebtn').hidden = !roam; $('leavebtn').textContent = career ? 'Save and leave' : 'End free roam'; $('savebtn').hidden = !career; $('savemsg').textContent = '';
  setupRepair(); G.pin = null; G.nav?.forget(); G.jobGo = null; G.sites?.cancel('new run'); G.intro = null; G.introDone = false; G.attn = {}; G.alertMood = null; G.barkAt = G.nodAt = G.gunAt = undefined;
  G.phases.on((ev) => { if (ev.type === 'end') nomEnd(); else if (ev.type === 'phase' && ev.to === 'collapse' && airlessDeck() != null) G.say(`Deck ${airlessDeck() + 1} is losing air. Rounds there can wait until the breach is patched.`, 'warn'); else if (ev.type === 'sabotage') { const nm = SYSTEMS.find(s => s.id === ev.sys)?.name; G.say(`Security: ${ev.who}'s badge was used ${ev.again ? 'again, ' : ''}at the ${nm || 'junction'} panel.`, 'warn'); } });
  G.duty.on((ev) => {
    const g = G.say;
    if (ev.type === 'career') { careerNews(ev); return; }
    if (ev.type === 'due') { if (workingOn(ev.loop) || G.jobGo?.id === ev.loop) return;   /* you are on it, or on your way */ g(`Duty: ${ev.label} (${roomLabel(ev.room)}). [J]`, 'comp'); }
    else if (ev.type === 'task') { if (G.opening) { if (ev.first) G.introDone = true; return; }   /* you opened it by starting on it */ g(`Task open: ${ev.task} (${roomLabel(ev.room)}). It is due by the end of the watch.`, 'comp'); if (ev.first) startIntro(ev); }
    else if (ev.type === 'taskdone' && G.intro && G.intro.task === ev.task) endIntro();
    else if (ev.type === 'done') { if (G.duty.picked?.tale && G.duty.picked.id === ev.loop) ev = { ...ev, label: G.duty.picked.tale };   /* called what your boss called it */ if (ev.quality === 'proper' && !ev.auto && !G.neglect && G.saidClean === ev.loop) { G.saidClean = null; return; }   /* its result card has just said so */ const c = G.neglect, why = c ? ` That is why ${c.name} ${be(c.name)} ${c.status === 'offline' ? 'offline' : 'failing'}.` : ''; G.neglect = null; g((ev.auto ? `Round skipped: ${ev.label}.${why || ' It comes round again.'}` : ev.quality === 'proper' ? `${ev.label}: done properly.` : `${ev.label}: ${ev.quality}.`) + (ev.auto ? '' : why), ev.quality === 'proper' ? 'good' : ev.auto && !why ? 'comp' : 'warn'); }
    else if (ev.type === 'refused') { g(ev.text.startsWith(ev.who) ? ev.text : `${ev.who}: ${ev.text}`, 'warn'); if (ev.person) refuseReact(ev.person, ev.text); }
    else if (ev.type === 'witness' || ev.type === 'audit') g(`${ev.who}: ${ev.text}`, 'warn');
    else if (ev.type === 'consequence') { if (!roam) G.neglect = ev; }   // said with the round that caused it, or by neglectTell(). Free roam: the fault itself was just announced
    else if (ev.type === 'mission') { G.mission = ev.mission; g(`New mission: ${MISSIONS[ev.mission] || ev.mission.replace(/_/g, ' ')}.`, 'comp', { icon: 'mission', short: `New mission: ${ev.mission.replace(/_/g, ' ')}` }); }
    else if (ev.type === 'half') G.duty.ep?.tense || g(`The crew are halfway through the mission: ${ev.done} of ${ev.total} jobs done.`, 'comp', { icon: 'mission', short: 'Mission half done' });
    else if (ev.type === 'missiondone') { if (G.duty.ep?.tense) return; g(`Mission complete. All ${ev.total} jobs are done.`, 'good', { icon: 'mission', short: 'Mission complete' }); music.sting('win'); }
    else if (ev.type === 'missed' && !ev.shiftEnd) g(`Missed: ${ev.task}. ${ev.neglect}`, 'warn');
    else if (ev.type === 'jobdone') { g(`${ev.who} finished ${ev.label} (${ev.quality}).`, 'good'); if (ev.job) orderEnd(ev.job); }
    else if (ev.type === 'ordered') { if (ev.job) orderWalk(ev.job); g(`${ev.who} takes the job: ${ev.label}.${ev.job ? orderEta(ev.job) : ''}`, 'comp'); }
    else if (ev.type === 'atjob') g(`${ev.who} is at the job: ${ev.label}.`, 'comp');
  });
}
// a refused order / favour shows on the body when it is in sight on this deck: a head shake, and the line spoken aloud when close
function refuseReact(p, text) {
  const e = ents.find(x => x.simmed && x.person === p); if (!e?.mesh) return; const d = Math.hypot(e.x - P.x, e.z - P.z); if (d > 16 || !world.los(P.x, P.z, e.x, e.z)) return;
  e.fid = e.fid || new Fidgeter(e.person, G.runSeed); e.fid.force('shake_head');
  if (d < 10) { try { speak(p, String(text).replace(/^[^:]*: "?|"$/g, ''), { gain: Math.max(0.3, 1.1 - 0.08 * d) }); } catch (er) { } }
}
// ordered / delegated jobs (js/duty.js): the person goes to the job room (sim priority 2, activity 'ordered': walks there on this deck, rides
// the lift from another) and the job's clock only runs once they are there (Duty.atJob); done = released back to their schedule
function orderWalk(j) { const p = j.person, l = j.loop; if (!G.sim || !l?.room || !G.plan?.[l.room]) return; if (G.sim.overrideAt(p, 3)?.activity === 'stations') { G.sim.release(p, 3); G.stations?.sent.delete(p); }   /* red alert: the player's order wins over the stations call (iteration 5); alertStations sends them back once the job is done */ G.sim.redirect(p, l.room, l.spot || 'door', j.left + JOB_WAIT + 60, 'ordered', { prio: 2 }); }
// how long an ordered person needs to get to the job (the sim's walk / lift estimate): told to the player with the order, since a
// cross-deck order takes 30-90 s of real walking and riding (docs/pathing.md iteration 3)
function orderEta(j) {
  const S = G.sim, l = j.loop; if (!S?.estimate || !l?.room || !G.plan?.[l.room]) return ''; const s = S.estimate(j.person, l.room); if (s == null) return '';
  const wh = S.where(j.person), deck = wh?.deckNo && wh.deckNo !== G.shipDeck + 1 ? ` from deck ${wh.deckNo}` : wh?.transit && wh.deckNo == null ? ' from the lift' : '';
  return s < 4 ? ' "On it."' : ` "On my way${deck}, ${s < 25 ? 'a few seconds' : s < 50 ? 'half a minute' : s < 100 ? 'about a minute' : 'a couple of minutes'}."`;
}
const etaNote = (s) => s == null ? '' : s < 4 ? 'there · ' : s < 50 ? `~${Math.max(5, Math.round(s / 5) * 5)} s · ` : `~${Math.round(s / 60) || 1} min · `;   // the delegate menu: how far each person is from the job (nearest first, Duty.byDistance)
function orderAt(j) { const p = j.person, l = j.loop, S = G.sim; if (!S || !l?.room || !G.plan?.[l.room]) return true; const wh = S.where(p); if (!wh || wh.transit || wh.room !== l.room) return false; const e = ents.find(x => x.simmed && x.person === p); if (!e) return wh.deckNo !== G.shipDeck + 1;   /* on the player's deck: wait for the body (it steps out of the lift / appears) */ return (!e.walk && !!e.simKey?.startsWith(l.room + '|')); }   // a body on this deck has walked all the way in (simBodies re-plans every 1.5 s)
function orderEnd(j) { const p = j.person, S = G.sim; if (!S || S.overrideAt(p, 2)?.activity !== 'ordered') return; S.release(p, 2); const next = G.duty?.jobs.find(x => x.person === p); if (next) orderWalk(next); }
// research missions (js/research.js): check the current step against the ship each tick, say what changed, save
function researchTick(dt) {
  const R = G.shipCore?.research; if (!R || G.phase !== 'play') return;
  const evs = R.tick(dt, G.shipCore, G.time || 0);
  for (const e of evs) { G.say(e.what === 'done' ? e.text : e.what === 'off' ? e.text : `Mission: ${e.text}`, e.what === 'done' ? 'good' : e.what === 'off' ? 'warn' : 'comp'); if (e.what === 'done') music.sting('win'); }
  if (evs.length) saveShip();
}
// "Request assistance" on the radio: the nearest of ppl who is free walks to where you stand. Null: all are held (an order, evacuation).
// The override outlasts the trip: walk, lift and walk can take more than two minutes, and once it ran out on the way they turned round in the lift
function sendHelp(ppl) {
  const S = G.sim; if (G.away) return { no: 'We cannot send anyone down to you. Come back to the ship if you need help.' }; if (!S || !world || G.phase !== 'play') return null;
  const [tx, ty] = world.tile(P.x, P.z), room = world.d.room[ty]?.[tx] || 'corridor', site = { deckNo: G.shipDeck + 1, tx, ty };
  const c = ppl.filter(p => { const o = S.overrideOf(p); return S.where(p) && !((o?.prio ?? 0) >= 2 && !['stations', 'responding'].includes(o.activity)); }).map(p => ({ p, s: S.estimate(p, room, site) ?? 99 })).sort((a, b) => a.s - b.s)[0]; if (!c) return null;
  if (S.overrideAt(c.p, 3)?.activity === 'stations') S.release(c.p, 3);
  S.redirect(c.p, room, 'door', c.s * 1.5 + 180, 'responding', { prio: 2, site }); G.helper = c.p; const wh = S.where(c.p);
  return { p: c.p, eta: `${wh.deckNo && wh.deckNo !== site.deckNo ? ` from deck ${wh.deckNo}` : ''}, ${c.s < 25 ? 'a few seconds' : c.s < 50 ? 'half a minute' : c.s < 100 ? 'about a minute' : 'a couple of minutes'}` };
}
function helpTick() {   // they reached you (the body, not only the sim: it may still be in the lift): a word, and they stay a minute
  const p = G.helper; if (!p) return; const o = G.sim.overrideAt(p, 2); if (o?.activity !== 'responding' || G.away) { G.helper = null; return; }
  const e = ents.find(x => x.simmed && x.person === p); if (!e || e.board || Math.hypot(e.x - P.x, e.z - P.z) > 3.5) return;
  G.helper = null; G.sim.redirect(p, o.room, o.spot, 60, 'responding', { prio: 2, site: o.site }); const t = 'I am here. What do you need?'; G.say(`${p.short}: ${t}`, 'npc'); try { speak(p, t, { gain: 0.8 }); } catch (er) { }
}
// the board's crew orders: the department's free people (head first) walk to the room the step needs
const DEPT_SAY = { sciences: 'Sciences', medical: 'Medical', security: 'Security', engineering: 'Engineering' };
function missionCrew(dept, room, secs, activity) {
  const S = G.sim, people = (G.roster?.people || []).filter(p => !p.isPlayer && p !== G.player && p.dept === dept && !['dead', 'corpse', 'evacuated'].includes(p.status));
  const heads = new Set((G.roster?.heads || []).filter(Boolean).map(p => p.id)), pick = people.sort((a, b) => (heads.has(b.id) ? 1 : 0) - (heads.has(a.id) ? 1 : 0) || b.rank - a.rank).slice(0, 2);
  if (S) for (const p of pick) S.redirect(p, room, 'door', secs, activity, { prio: 2 });
  return pick;
}
// a room on fire or open to space: whoever is in it leaves, and comes back when it is over
function clearRoom(x) {
  const S = G.sim, to = ['mess', 'lounge', 'quarters'].find(r => r !== x?.room && G.plan?.[r]?.length); if (!S || !x?.room || !to) return; G.cleared = [];
  for (const p of G.roster?.people || []) { const w = !p.isPlayer && S.where(p); if (!w || w.room !== x.room || w.deckNo !== x.deck + 1 || (S.overrideOf(p)?.prio ?? 0) >= 3) continue; S.redirect(p, to, undefined, 200, 'getting clear', { prio: 2 }); G.cleared.push(p); }
}
function roomSafe() { for (const p of G.cleared || []) if (G.sim?.overrideAt(p, 2)?.activity === 'getting clear') G.sim.release(p, 2); G.cleared = null; }
// ship events (js/events.js): something happens to the ship every few minutes; the bridge works through the steps
function eventsTick(dt) {
  const E = G.shipCore?.events; if (!E || G.phase !== 'play') return;
  const lead = !G.duty?.roam && (G.player?.dept === 'command' || ['bridge', 'readyroom'].includes(G.duty?.place?.room));   // yours to handle: the watch gives you time and you hear every step. Anyone else hears what is wrong and what is being done
  G.lead = lead; if (G.shipCore.traffic) G.shipCore.traffic.crew = lead ? 25 : 6;
  const ctx = { core: G.shipCore, alerts: G.comms?.alerts, ship: G.shipState, plan: G.ship?.plan, crew: lead ? 75 : 20, quiet: (G.phases?.index || 0) >= 3 || !!G.duty?.ep?.calmShip }; if (G.shipCore.traffic) G.shipCore.traffic.quiet = !!G.duty?.ep?.calmShip; if (G.comms?.sim) G.comms.sim.quiet = !!G.duty?.ep?.tense;   // in a crisis there is trouble enough: nothing new is sent, least of all a drill
  if (G.eventUrl && EVENT_TYPES[G.eventUrl] && !E.active) { const r = E.start(G.eventUrl, ctx, G.time || 0); G.eventUrl = null; if (r.ok) G.say(`${r.text}`, 'warn'); }   // ?event=ion_storm etc.: start one at once (testing)
  const evs = E.tick(dt, ctx, G.time || 0);
  for (const e of evs) {
    if (e.what === 'start') { if (E.active?.type === 'fire' || E.active?.type === 'hull_breach') clearRoom(E.active.x); G.say(lead ? e.text : E.active?.brief || e.text, 'warn'); if (e.type === 'first_contact') { sound.chirp?.(); if (lead) G.say('Comms: incoming hail. Answer at the comms station (Hails).', 'comp'); } }
    else if (e.what === 'worse') { sayEvery(e.text, 60, e.text, 'warn'); P.shake = Math.max(P.shake, 0.2); sound.thud?.(0.3); }
    else if (e.what === 'done') { G.say(e.text, 'good'); music.sting('win'); }
    else if (e.what === 'fail') G.say(e.text, 'warn');
    else if (e.what === 'order') { missionCrew(e.dept, e.room, 60, 'answering a call'); G.say(`Bridge: ${e.text[0].toUpperCase() + e.text.slice(1)}.`, 'comp'); }
    else if (lead) G.say(e.text, 'comp');
  }
  if (G.cleared && !E.active) roomSafe();
  if (evs.some(e => e.what === 'done' || e.what === 'fail')) saveShip();
}
function nomTick(dt) {
  if (!G.sim || worldPaused()) return;   // a menu / wheel / map / terminal / conversation is open: the ship holds still
  G.sim.tick(dt); if (!G.away) { alertStations(dt); evacuationStep(dt); simBodies(dt); G.haul?.tick(dt); } G.repair?.tick(dt); if (!G.away) repairBodies(dt); helpTick();   // on an away site the ship runs on without you: no crew bodies, no alerts here
  const D = G.duty; if (!D) return;
  const d = !G.away && world?.d; if (d) { const tx = Math.floor(P.x / TS), ty = Math.floor(P.z / TS); D.setPlace(G.shipDeck + 1, d.room?.[ty]?.[tx] || 'corridor'); }
  if (D.roam) D.phaseIndex = G.phases?.index || 0; if (D.career) careerTick(dt); if (!G.away || (D.roam && !D.career)) D.tick(dt);   /* the watch clock waits for the away team, so its rounds wait too, and so do your boss and the story */ G.hud2?.update(dt); G.coach?.tick(dt); if (!G.away) { ambientBarks(dt); G.sites?.tick(dt); if (G.hands?.bench) G.hands.tick(dt); jobGoTick(); } researchTick(dt); towTick(dt); if (!G.away) eventsTick(dt);   // no ship events start while the away team is out
  if (G.phases && !G.away) { G.phases.tick(dt); const hz = G.phase === 'play' ? G.phases.hazard(G.shipDeck + 1, { zone: D.place.room === 'engineering' ? 'engineering' : '' }) : null; if (hz) { G.hp -= hz.rate * (hz.cause === 'decompression' ? breachShare() : hz.cause === 'toxic atmosphere' && G.carry?.item === 'breather' ? 0.4 : 1) * dt; $('danger').style.opacity = 0.5; hazardTell(hz.cause); if (G.hp <= 0) nomDie(hz.cause); } else if (G.phase === 'play' && G.hp < G.maxHp && !G.smoke?.fx?.dense) G.hp = Math.min(G.maxHp, G.hp + dt * 2); }   // no regen in dense smoke
  if (G.hud2 && G.phase === 'play' && !G.away) { const room = D.place.room, due = D.loops.find(l => l.state === 'due' && l.room === room) || D.tasks.find(t => t.state === 'active' && t.room === room); G.hud2.setHint(G.sites?.active ? (G.sites.wants() ? '' : G.sites.hint()) : D.busy ? `Working: ${D.busy.loop.tale || D.busy.loop.label}…` : G.jobGo && conduitOn() && G.nav?.pin?.kind === 'job' ? ''   /* the route card says it */ : G.jobGo ? `✦ ${G.jobGo.label}: go to ${theRoom(G.jobGo.where)}. It starts when you get there · [G] guide` : D.career ? careerHint() : D.roam ? roamHint() : (G.intro && (!due || due.task === G.intro.task)) ? introHint(dt) : dutyHint()); }
}
// the whole world pauses while any menu / wheel / panel / map / terminal / conversation is open (G.menuPause is set by the menus agent)
function worldPaused() { return !!(G.menuPause || G.paused); }
G.worldPaused = worldPaused;
// free roam (js/roam.js): what the hint line says, and the J menu: work anyone could do, what the crew are doing, how the mission stands
function roamHint() {
  const D = G.duty, k = dutyHere(); if (k) return `[E] ${k.label || k.task}`; if (D.picked) return `${D.picked.label || D.picked.task}: go to the ${stationName(D.picked)}`;
  const n = D.offers(D.place.room).filter(o => nearSpot(o.src.spot, o.room, 2.6) && !NO_STATION.includes(o.src.spot)); return n.length ? '[J] Pick up work here' : '';
}
function roamMenu() { const W = workMenus(); G.hud2.openMenu('Free roam', [...W.stop, ...W.drop, ...W.offers, ...W.crew, ...W.order], 'Nothing here is yours to do. Pick something up, or just look around.'); }
/** the parts of the work menu that free roam and career share */
function workMenus() {
  const D = G.duty, H = G.hud2, say = G.say, room = D.place.room, C = D.crew, where = (r) => ROOMS[r]?.label || r, wear = (o) => { const v = o.sys ? D.ledger[o.sys] || 0 : 0; return v > 2 ? 'badly needed' : v > 1.2 ? 'needed' : ''; };
  const take = (o) => { if (D.busy || G.sites?.active) { say('Finish what you are doing first.', 'warn'); return; } clearJobGo(); const k = D.pick(o); if (!k) { say('Someone has just taken that on.', 'warn'); return; } const r = goJob(k); if (!r.ok) { D.drop(); say(r.why, 'warn'); } };
  const row = (o, i, l) => ({ label: o.label, icon: loopIcon({ ...o, task: o.kind === 'task' ? o.label : undefined }), note: [o.room === room ? 'here' : where(o.room), o.kind !== 'task' ? wear(o) : l.every(x => x.kind === 'task') ? '' : 'mission'].filter(Boolean).join(', '), run: () => take(o) });
  const list = (title, l, none) => H.openMenu(title, l.length ? l.slice(0, 9).map(row) : [{ label: none, off: true }], 'You are shown the way. The work starts when you get there.');
  const drop = () => { dropWork('left'); D.drop(); say('You leave it for someone else.'); };
  const crewNow = () => { const seen = new Set(), l = []; for (const e of C.log || []) if (e.person !== G.player && !seen.has(e.person)) { seen.add(e.person); l.push({ label: `${e.person.short}: ${e.label}`, note: `done, ${where(e.room)}`, info: true }); }
    const now = [...C.doing].map(([id, j]) => ({ label: `${G.roster.people[id]?.short}: ${j.task ? j.task.task : j.round.label}`, note: `now, ${where(j.room)}`, info: true })); H.openMenu('What the crew are doing', [...now.slice(0, 6), ...l].slice(0, 9).concat(now.length || l.length ? [] : [{ label: 'A quiet moment.', info: true }]), 'What they are on now, then what they finished last.'); };
  const mission = () => { const pr = D.missionProgress(), left = C.tasks.filter(t => t.state !== 'done'); H.openMenu(`Mission: ${MISSION_NAME(D.mission)}`, [{ label: MISSIONS[D.mission] ? MISSION_NAME(MISSIONS[D.mission]) : '', info: true }, { label: `${pr.done} of ${pr.total} jobs done`, note: C.stats.missions ? `${C.stats.missions} mission${C.stats.missions === 1 ? '' : 's'} finished before this` : '', info: true }, ...left.slice(0, 8).map(t => ({ label: t.task, note: `${where(t.room)}${t.worker ? `, ${t.worker.short} is on it` : ''}`, info: true }))], 'The crew do these in time, with or without you.'); };
  return {
    list, where,
    stop: G.sites?.active ? [{ label: `Stop working: ${G.sites.run.def.name}`, run: () => G.sites.cancel('stopped') }] : [],
    drop: D.picked && !D.busy ? [{ label: `Leave "${D.picked.label || D.picked.task}"`, note: 'someone else will do it', run: drop }] : [],
    offers: [
      { label: 'Work in this room', note: String(D.offers(room).length || 'none'), keepOpen: true, run: () => list(`Work here: ${where(room)}`, D.offers(room), 'Nothing to do in this room.') },
      { label: `Your own work (${G.player.title})`, keepOpen: true, run: () => list('Your own post', D.own(), 'This post has no rounds.') },
      { label: 'Help with the mission', keepOpen: true, run: () => list('Help with the mission', D.missionWork(), 'The crew have every job in hand.') },
      { label: 'Where the ship needs hands', keepOpen: true, run: () => list('Where the ship needs hands', D.needed(), 'The crew are on top of it.') }],
    crew: [{ label: 'What the crew are doing', keepOpen: true, run: crewNow }, { label: 'Mission progress', keepOpen: true, run: mission }],
    order: D.subs().length ? [{ label: 'Order a subordinate', keepOpen: true, run: () => H.openMenu('Order whom?', D.subs().slice(0, 9).map(p => ({ label: `${p.short}, ${p.title}`, person: p, note: `trust ${Math.round(D.trust(p) * 100)}%`, run: () => { const r = D.order(p, null); if (!r.ok && !r.refused) say(r.why, 'warn'); } }))) }] : [],
  };
}
function dutyMenu() {
  if (G.duty?.career) { careerMenu(); return; } if (G.duty?.roam) { roamMenu(); return; }
  const D = G.duty, H = G.hud2; if (!D || !H) return; const room = D.place.room, say = G.say;
  const doIt = (it) => H.openMenu(it.label || it.task, QUALITIES.map(q => ({ label: Q_LABEL[q], note: q === 'proper' ? `${Math.round((it.dur || 2) * 3.3 * 1.2)}s` : '', run: () => { if (q === 'proper') { H.closeMenu?.(); const r = goJob(it); if (!r.ok) say(r.why, 'warn'); return; } const r = it.task ? D.doTask(it.id, q === 'skipped' ? 'skipped' : q) : D.perform(it.id, q); if (!r.ok) say(r.why, 'warn'); else if (q === 'rushed') { const j = jobFor({ ...it, label: it.label || it.task }); say(`Rushed: ${j?.type === 'job' ? j.mod.rush : j?.type === 'sites' ? siteRushNote(j.def, G.jobSeq++) : rushNote(j?.tool, G.jobSeq++)}`, 'warn'); } else if (it.task) say(`Task ${q}: ${it.task}`, 'good'); } })), 'How will you do it?');   /* rushing never plays a game: one key, one line about the corner cut */
  const here = [...D.loops.filter(l => l.state === 'due' || l.state === 'idle').map(l => ({ ...l, off: l.room !== room || l.state === 'delegated', note: l.room !== room ? `go to ${theRoom(roomLabel(l.room))}` : l.state === 'due' ? 'due' : 'not yet' })), ...D.tasks.filter(t => t.state === 'active').map(t => ({ ...t, label: t.task, off: t.room !== room, note: t.room !== room ? `go to ${theRoom(roomLabel(t.room))}` : 'now' }))];
  const top = [
    ...(G.sites?.active ? [{ label: `Stop working: ${G.sites.run.def.name}`, note: 'job stays due', run: () => G.sites.cancel('stopped') }] : []),
    ...(G.jobGo ? [{ label: `Cancel the route to ${G.jobGo.label}`, run: () => { clearJobGo(); say('Route cleared.'); } }] : []),
    { label: 'Do a duty or task', run: () => H.openMenu('Duty / tasks', here.map(it => ({ label: it.label, note: it.note, off: it.off && false, run: () => doIt(it) })).concat(here.length ? [] : [{ label: 'Nothing to do right now', off: true }]), 'digit to choose'), keepOpen: true },
    { label: 'Order a subordinate', run: () => { const subs = D.subs(); H.openMenu('Order whom?', subs.slice(0, 9).map(p => ({ label: `${p.short} — ${p.title}`, note: `trust ${Math.round(D.trust(p) * 100)}%`, run: () => { const r = D.order(p, null); if (!r.ok && !r.refused) say(r.why, 'warn'); } })).concat(subs.length ? [] : [{ label: 'No one reports to you', off: true }])); }, keepOpen: true },
    { label: 'Delegate a due duty', run: () => { const due = D.loops.filter(l => l.state === 'due'), subs = D.subs(); if (!due.length || !subs.length) { say(!subs.length ? 'No one to delegate to.' : 'Nothing due to delegate.', 'warn'); return; } H.openMenu('Delegate which?', due.map(l => ({ label: l.label, run: () => H.openMenu(`Delegate "${l.label}" to`, D.byDistance(subs, G.plan?.[l.room] ? l.room : null).slice(0, 9).map(({ person: p, eta }) => ({ label: `${p.short} — ${p.title}`, note: `${etaNote(eta)}trust ${Math.round(D.trust(p) * 100)}%`, run: () => { const r = D.delegate(p, l.id); if (!r.ok && !r.refused) say(r.why, 'warn'); } }))), keepOpen: true }))); }, keepOpen: true },
    { label: 'Report to the bridge', run: () => { const done = D.loops.filter(l => l.last); H.openMenu('Report which?', done.flatMap(l => [{ label: `${l.label} — honest`, run: () => D.report(l.id, true) }, ...(l.last !== 'proper' ? [{ label: `${l.label} — "all fine"`, run: () => D.report(l.id, false) }] : [])]).concat(done.length ? [] : [{ label: 'Nothing to report yet', off: true }])); }, keepOpen: true },
    { label: 'Show the whole board (B)', run: () => { H.big = !H.big; H.renderBoard(); } },
    { label: 'Mission log', run: () => { const R = G.shipCore?.research, a = R?.current(), L = (R?.log || []).slice(-8).reverse();
      const ev = G.shipCore?.events?.current(); H.openMenu('Mission log', [{ label: a ? `Now: ${a.title}` : 'No mission under way', note: a ? `step ${a.n}/${a.of}: ${a.step}` : 'mission board: command chair', off: true }, ...(ev ? [{ label: `Ship event: ${ev.title}`, note: `step ${ev.n}/${ev.of}: ${ev.step}`, off: true }] : []), ...L.map(e => ({ label: e.text, off: true }))], 'research missions'); }, keepOpen: true },
    ...(G.voyage ? [{ label: "Captain's log", run: () => H.openMenu("Captain's log", voyageRows(), 'voyage'), keepOpen: true }] : []),
  ];
  H.openMenu('Duty menu', top);
}


// ---- career (js/career.js): the file you play, your boss's orders on the way to you, the menu, saving at any moment, the end of a day, death
const bossOf = (p) => { let q = p, g = 0; while (q && q.reportsTo != null && g++ < 12) { q = G.roster.people[q.reportsTo]; if (q && q !== p && !['dead', 'corpse', 'evacuated'].includes(q.status)) return q; } return null; };
/** seconds an unhurried walk to a room takes from where you stand (the crew's own estimate, js/sim.js) */
function walkSecs(room) { const S = G.sim, list = G.plan?.[room]; if (!S || !list?.length) return 60; const here = { deckNo: (G.shipDeck ?? 0) + 1, tx: Math.floor(P.x / TS), ty: Math.floor(P.z / TS) }; return Math.min(...list.map(r => S.trip(here, r))); }
const handsBusy = () => !!(G.sites?.active || G.hands?.open || G.jobgame?.active);
function openFiles(i = null) { G.phase = 'title'; showScreen('files'); G.files.open(i); }
function playFile(i) { const f = SAVE.career(i); if (!f) { openFiles(); return; } if (f.dead) { openFiles(i); return; } G.slot = i; G.file = f; G.fileStale = false; startRun(); }
function newFile(i) {
  const seed = 1 + Math.floor(Math.random() * 1e6); showScreen('who'); G.who.open({ career: { title: 'Who are you?', go: 'Start your career', posts: START_POSTS, hull: G.shipChoice || SHIP_KEYS[0], ships: SHIP_KEYS.map(nominalShip), seed }, back: () => openFiles(),
    done: ({ character, hull }) => { const f = newCareer({ character, hull, crewSeed: seed }); if (!SAVE.setCareer(i, f) && SAVE.persistent) return openFiles(); playFile(i); } });
}
/** what the player chose after a death (js/career.js deathChoices) */
function afterDeath(i, way) {
  const f = SAVE.career(i); if (!f) return openFiles(); if (!f.dead) return openFiles();   /* another tab went on with this file */ const go = () => { if (!SAVE.career(i)?.dead) return openFiles(); SAVE.setCareer(i, f); playFile(i); };
  if (way === 'sickbay') { wakeInSickbay(f); go(); } else if (way === 'again') { startAgain(f); go(); }
  else if (way === 'new') { showScreen('who'); G.who.open({ career: { title: 'Who comes aboard next?', go: 'Go aboard', posts: START_POSTS, hull: f.hull, ships: null, seed: f.crewSeed }, back: () => openFiles(i), done: ({ character }) => { joinAsNew(f, character); go(); } }); }
  else openFiles();
}
function careerSnap() {
  const D = G.duty, ph = G.phases || {}, room = D.place?.room; return { deck: G.shipDeck ?? 0, at: G.away ? null : [P.x, P.z, P.yaw], room: G.away ? 'transporter' : room, hp: G.hp, stamina: G.stamina, hour: G.comms.clock.hour, mission: D.crew.mission, sys: Object.fromEntries(SYSTEMS.map(s => [s.id, G.shipState.hp(s.id)])), belt: (G.kit?.belt || []).map(x => x.id), wear: (G.kit?.belt || []).map(x => ({ dur: x.dur, charge: x.charge, broken: x.broken })),
    phases: { t: ph.t, index: ph.index, mode: ph.mode, severity: ph.severity, spells: ph.spells, quietUntil: Math.min(1e8, ph.quietUntil || 0), breachDeck: ph.breachDeck, patched: !!ph.patched }, event: G.shipCore.events?.pause() || null, duty: D.toJSON() };
}
const STALE = 'A save was imported or reset, so this game is not kept. Leave and choose a file to play on.';
const STALE2 = 'This file was changed in another tab or window. This one is not saved any more.';
const staleWhy = () => G.fileStale === STALE2 ? STALE2 : STALE;
/** the whole moment into the file. False when the browser would not take it */
function saveCareer() {
  const D = G.duty, f = G.file; if (G.mode !== 'career' || !D?.career || !f || D.file !== f || G.fileStale || !G.shipCore || D.over) return false;
  D.keep(); f.snap = careerSnap(); f.ship = shipJSON(); f.savedAt = Date.now(); G.saveT = 30; const ok = SAVE.setCareer(G.slot, f); if (!ok && SAVE.newer) { G.fileStale = STALE2; G.say(STALE2, 'warn', { short: STALE2 }); } else if (!ok && !SAVE.newer && !G.saveSaid && G.phase === 'play') { G.saveSaid = true; G.say('This browser does not let the game save. Use Export save in the pause menu.', 'warn', { short: 'Not saved. Use Export save in the pause menu.' }); } return ok;
}
function careerRestore(s) {   // before the deck is built: the ship as she was, the day as it stood
  for (const sy of SYSTEMS) { const hp = s.sys[sy.id]; if (hp != null && hp < 0.999) G.shipState.damage(sy.id, 1 - hp, { quiet: true }); }
  const ph = G.phases, k = s.phases; Object.assign(ph, { t: k.t, index: k.index, mode: k.mode, severity: k.severity, spells: k.spells, quietUntil: k.quietUntil, breachDeck: k.breachDeck, patched: !!k.patched });
  if (ph.mode && !ph.modeDef) { ph.mode = null; ph.index = 0; } const A = G.comms?.alerts; if (A && ph.index >= 2) A.raise('yellow', { source: 'auto', reason: 'The ship is degrading.' }); if (A && ph.index >= 3 && ph.modeDef && !ph.patched) A.raise(ph.modeDef.alert, { source: 'auto', reason: ph.modeDef.label, ...(ph.breachDeck ? { scope: 'deck', deck: ph.breachDeck - 1 } : {}) });
  if (ph.mode === 'sabotage') ph.pickSaboteur?.(); if (ph.index >= 4) { ph.collapseAt = ph.t; A?.raise('red', { source: 'auto', reason: 'Collapse' }); }
  G.shipCore?.events?.resume(s.event, { core: G.shipCore, alerts: A }); G.duty.restore(s.duty); if (['trouble', 'fix'].includes(G.duty.ep?.s.stage)) storyAlert(true); G.fx = shipFx();
}
function careerPlace(s) {   // after it: back where you stood, or (woken up, beamed back) in the middle of a room
  G.hp = Math.max(1, Math.min(G.maxHp, s.hp)); G.stamina = s.stamina; const free = (x, z) => { const [a, b] = world.tile(x, z); return world.d.grid[b]?.[a] === 0 && !world.solidAt(x, z); };
  const beside = (x, z) => { const [a, b] = world.tile(x, z), q = { x, z, y: 0 }; if (world.d.grid[b]?.[a] !== 2 || world.under[a + b * world.W]) return false; world.resolve(q, 0.35); return Math.hypot(q.x - x, q.z - z) < 0.1; };   // furniture rarely fills its tile: you can stand next to it
  if (s.at && (free(s.at[0], s.at[1]) || beside(s.at[0], s.at[1]))) { [P.x, P.z, P.yaw] = s.at; }
  else if (s.room) { const r = G.plan?.[s.room]?.[0]; if (r) { if (r.deckNo - 1 !== G.shipDeck) loadDeck(r.deckNo); const rm = world.d.rooms.find(x => x.type === s.room), spots = []; if (rm) for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) { const [cx, cz] = world.center(x, y); if (free(cx, cz) && !world.d.props.some(p => p.tx === x && p.ty === y)) spots.push([cx, cz]); } const c = spots[spots.length >> 1]; if (c) { [P.x, P.z] = c; } } }
  if (s.belt) { G.kit?.dispose(); G.kit = new Kit(G.player, G.runSeed, []); G.kit.belt = s.belt.map((id, i) => wornInstance(id, G.runSeed + i, s.wear?.[i])).filter(Boolean); G.kit.who = G.player; G.kit.run = G.runSeed; } world.reveal(P.x, P.z, 6);
  if (G.sim) { for (const x of G.duty.ep?.posts() || []) if (G.sim.redirect(x.p, x.room, x.spot, 240, x.act, { prio: 1.5 })) G.sim.settle(x.p); simBodies(0, true); }   // the story's people are where they were, not on their way from their timetable
}
function careerEnter(resumed) {
  const D = G.duty, b = D.boss, f = G.file; G.saveT = 30; G.careerGo = false; const play = () => { G.phase = 'play'; requestLock(); if (D.shift === 'report') pinBoss(); if (D.order?.state === 'active' || D.picked) G.careerGo = true; };
  const day1 = resumed && !resumed.woke && D.shift === 'report' && D.ep?.s.card === 'open' && !D.did.length; if (resumed && !day1) { play(); if (D.ep?.s.stage === 'close') pinRoom('mess', 'The galley: see who woke up', 'heart'); else if (D.order?.kind === 'place' && D.order.state === 'asked') pinRoom(D.order.room, D.order.label, 'mission'); inRun(D, () => G.say(resumed.woke ? 'You wake up in sickbay. The doctor got to you in time.' : `Day ${f.day}. You are where you left off.`, 'comp'), 1200); if (resumed.woke) inRun(D, () => { if (G.phase === 'play') bossSays(D.boss, D.line(D.ep?.s.stage === 'trouble' || D.ep?.racing ? 'wokeRush' : 'woke')); }, 7000); return; }
  if (!day1) saveCareer(); G.phase = 'briefing'; document.exitPointerLock?.(); const e = (x) => String(x).replace(/[&<>]/g, ''), first = f.day === 1 || !f.record.some(r => /jobs done/.test(r.text));
  G.hud2.showEnd(`<h2>Day ${f.day}</h2><div class="lead">${first ? `You are ${e(G.player.full)}, ${e(postName(G.player.title))} on ${e(G.ship.name)}. Everyone on board outranks you or started where you did.` : `Good morning, ${e(G.player.short)}.`}</div><h4>First thing</h4><div class="c">Find ${e(b?.full || 'your boss')}, ${e(postName(b?.title))}, ${e(inThe(D.placeOf?.(D.meetRoom) || D.meetRoom))}. They tell you what the day needs. The guide shows the way.</div>${first ? '<h4>Good to know</h4><div class="c">There is always time to walk. The clock on a job stops while you work, talk or look at a menu. If a job is too much, say so: ask for help, ask for more time, or hand it back.</div>' : ''}`, [{ label: 'Start the day', run: play }]);
}
const pinBoss = () => { const D = G.duty, r = D.meetRoom; G.pinnedBoss = D.boss; G.nav?.setPin?.({ kind: 'room', id: 'room:' + r, type: r, room: r, label: `${D.boss?.short || 'Your boss'}, ${ROOMS[r]?.label || r}`, icon: 'person' }, false); };
const unpin = () => { const N = G.nav; if (N?.pin && N.pin.kind !== 'job') { N.setPin(null, false); N.pins.cleared = false; } };
/** something your boss said or did, in the world: a call on the badge, unless you are standing in front of them */
function careerNews(ev) {
  const D = G.duty, p = ev.person;
  if (ev.what === 'points') { if (ev.how === 'story') G.say(`${ev.label}. ${ev.points > 0 ? '+' : ''}${ev.points} career points`, ev.points > 0 ? 'good' : 'warn'); else if (ev.how === 'met') G.say(`${ev.label}. +${ev.points} career point`, 'good'); else if (ev.how === 'caught') G.say(`That goes on your record. ${ev.points} career points.`, 'warn'); else if (ev.how === 'extra') G.say(`Extra work: +${ev.points} career point.`, 'good'); G.lastPoints = ev.points; return; }
  if (ev.what === 'reported') { if (D.boss) G.sim?.release(D.boss, 1.5); unpin(); return; }
  if (ev.what === 'taken') { if (G.sites?.active) dropWork('order'); G.careerGo = true; return; }   // extra work you were in the middle of makes way for the order
  if (ev.what === 'order' && ev.order?.kind === 'place') pinRoom(ev.order.room, ev.order.label, 'mission');   // the way is shown before you have answered
  if (ev.what === 'settled') { clearJobGo(); unpin(); return; }
  if (ev.what === 'evening') { storyClear(); const C = G.comms.clock, h = C.localHour(G.player); if (h < 8) C.skip(8.5 - h); return; }   // your watch is over: the ship's clock says so too, and the crew change over
  if (ev.what === 'dip') { storyDip(); return; }
  if (ev.what === 'alarm') { storyClear(); storyAlert(true); storyDip(); tale('The lights go down and stay down for a breath. Somewhere an alarm starts.'); sound.chirp?.(); return; }
  if (ev.what === 'stage') { if (ev.stage !== 'done') storyRelease(D.ep); if (ev.stage === 'fix') storyAlert(true); if (ev.stage === 'close') { storyAlert(false); later(() => { if (G.duty === D && D.ep?.s.stage === 'close') pinRoom('mess', 'The galley: see who woke up', 'heart'); }, 1500); } return; }
  if (ev.what === 'closed') { dropWork(ev.how); if (ev.order?.kind === 'place') unpin(); if (ev.how !== 'proper' && ev.how !== 'rushed' && ev.how !== 'faked') G.say(`${G.lastPoints} career point${G.lastPoints === -1 ? '' : 's'}.`, 'warn'); G.saveT = Math.min(G.saveT ?? 30, 1); return; }
  if (!ev.text || ev.inPerson) return; const pts = ev.what === 'done' ? ` (${ev.points > 0 ? '+' : ''}${ev.points} career points)` : '';
  if (['order', 'nudge', 'call', 'lost', 'tardy'].includes(ev.what)) sound.chirp?.(); bossSays(p, ev.text, pts, ['call', 'lost', 'tardy'].includes(ev.what) ? 'warn' : 'npc'); G.saveT = Math.min(G.saveT ?? 30, 2);
}
function bossSays(p, text, tail = '', cls = 'npc') { if (!p) return; G.say(`${p.short}: ${text}${tail}`, cls, tail ? { icon: 'check', short: tail.replace(/^ \(|\)$/g, '') } : undefined); try { G.bossUntil = performance.now() + Math.min(12, speak(p, text, { gain: 0.6 }).dur + 1.4) * 1000; } catch (e) { /* no voice */ } }   // bossUntil: on a phone these words go before a standing prompt (js/conduit.js)
/** your words to your boss, from the talk screen (js/talk.js says the reply) or over the badge */
function careerAnswer(id, p = G.duty.boss) { const r = G.duty.answerTo(p, id); G.saveT = Math.min(G.saveT ?? 30, 2); return r; }
/** later, but only if the same day still runs */
const inRun = (D, fn, ms) => later(() => { if (G.duty === D && G.phase !== 'title') fn(); }, ms);
function overBadge(id) { const D = G.duty, b = D.boss, c = D.choices().find(x => x.id === id); if (c) G.say(`You: ${c.you}`, ''); const r = careerAnswer(id); inRun(D, () => bossSays(b, r.text), 700); }
// ---- an episode (js/episode.js) on the ship: its scenes on cards, its people where they said they would be, its things in the rooms (js/lostprop.js)
const pinRoom = (r, label, icon = 'person') => G.nav?.setPin?.({ kind: 'room', id: 'room:' + r, type: r, room: r, label, icon }, false);
function storyDip() { if (!world || G.away || G.blackout > 0) return; G.blackout = 1.4; world.setPower(false); sound.setPower(false); }
/** one trouble at a time: a raider breaks off and a fire or a breach is dealt with when the story's own alarm starts */
function storyClear() {
  const C = G.shipCore, T = C?.traffic, S = C?.space, r = S && T?.raider(S); if (r) { T.remove(S, r.id); if (T.incoming === r.id) T.incoming = null; G.say(`Tactical: the ${r.name} breaks off. Nobody knows why.`, 'comp'); if (G.raidRed) raidOver(); }
  const a = C?.events?.drop({ core: C, alerts: G.comms?.alerts }); if (!a) return; if (a.type === 'power_cascade') { G.shipState.repair('eps'); G.fx = shipFx(); } if (a.type === 'drill') raidOver(); G.say(a.type === 'drill' ? 'The drill is called off.' : `${a.title}: the watch has dealt with it.`, 'comp');
}
const STORY_ALERT = 'Something is draining life support.', RESCUE_ALERT = 'Eleven people have to reach sickbay.';
function storyAlert(on) {
  const A = G.comms?.alerts; if (!A) return; if (!on) { A.drop('yellow', 'story'); return; }
  if (G.duty.ep?.s.stage === 'fix') { A.hold('yellow', 'story', { source: 'auto', reason: RESCUE_ALERT }); if (G.shipState.hp('life') < 1) { G.shipState.repair('life'); G.fx = shipFx(); } return; }   // the drain is over, whichever way you chose
  A.hold('yellow', 'story', { source: 'auto', reason: STORY_ALERT }); if (G.shipState.hp('life') > 0.7) G.shipState.damage('life', G.shipState.hp('life') - 0.65, { quiet: true });
}
function storyCard() {
  const D = G.duty, E = D.ep, v = E.card(); if (!v) { E.s.card = null; return; } const e = (x) => String(x).replace(/[&<>]/g, ''); G.phase = 'briefing'; document.exitPointerLock?.();
  G.hud2.showEnd(`<h2>${e(v.title)}</h2>${v.text.map(t => `<p class="tale">${e(t)}</p>`).join('')}`, v.actions.map(a => ({ label: a.label, sub: a.sub, run: () => {
    if (G.duty !== D) return; if (E.s.card === 'inside') sound.pickup(); E.choose(a.id); storyProps(); G.saveT = 1; if (a.id === 'cut') { storyHandle(); return; } if (E.s.card) { storyCard(); return; } G.phase = 'play'; requestLock(); if (a.id === 'bed') careerEnd();
  } })), v.head || ' '); G.hud2.endEl.querySelector('.acts').classList.toggle('even', !!v.head); saveCareer();   // a real question: no answer is the bright one
}
/** you pull the handle: a heavy click, the hum is gone, the ship is dark for a breath and then bright, and Button stands there with its eyes shut. Then the card */
function storyHandle() {
  G.storyHold = 3.4; G.phase = 'play'; requestLock(); const o = G.storyObjs?.find(q => q.box); if (o) sound.at(o.x, o.z, () => { sound.thud(0.5); sound.clang(0.3); }); caption('a heavy click, and the hum stops');
  inRun(G.duty, () => { if (!world || G.away) return; if (!(G.blackout > 0)) G.blackout = 1.2; world.setPower(false); sound.setPower(false); sound.powerDown(); }, 350);
}
/** how bright the ship is while the story goes on: dimmer from the alarm on, and after you told your boss one deck gives its power to the pods for the night */
function storyLight() {
  const s = G.duty?.ep?.s; if (!s || G.away) return 1; if (s.stage === 'trouble' && !s.choice) return 0.22; return G.shipDeck === coldDeck() ? 0.1 : 1;
}
/** the deck that went cold and dark so that the pods could stay warm: never one the rest of the story needs */
function coldDeck() {
  const E = G.duty?.ep, s = E?.s; if (!['tell', 'bridge'].includes(s?.choice) || !['fix', 'close', 'done'].includes(s.stage) || !G.plan) return null; if (G.cold?.ep === E) return G.cold.deck;
  const on = (l) => new Set(l.flatMap(r => (G.plan[r] || []).map(q => q.deckNo - 1))), hard = on(['cargo', 'mess', 'sickbay', 'bridge']), soft = on(['engineering', ...E.rounds.map(id => (DUTIES?.billets?.[E.me.billet]?.loops || []).find(l => l.id === id)?.room).filter(Boolean)]), all = [...Array(G.ship.decks).keys()].filter(d => !hard.has(d)), deck = all.find(d => !soft.has(d)) ?? null;   // on a small hull every deck is needed: then nobody sees which one went cold
  G.cold = { ep: E, deck }; return deck;
}
/** something of the story stands on that tile now: whoever stood there finds another place */
function sendOn(t) { const [x, z] = world.center(t.x, t.y); for (const e of ents) if (e.simmed && !e.walk && Math.hypot(e.x - x, e.z - z) < 1.1) { e.simKey = null; G.simT = 0; } }
/** nobody of the crew picks the tile where Button or the woman in the galley is */
const storyStands = (x, y) => (G.storyObjs || []).some(o => { if (!o.bot && !o.elin) return false; const [a, b] = world.tile(o.x, o.z); return a === x && b === y; });
function clearStoryProps() { for (const o of G.storyObjs || []) { scene.remove(o.mesh); if (o.human) releaseHuman(o.mesh); } G.storyObjs = []; G.storyKey = null; }
/** a floor tile of that room with space all round it, the same one every time. name: a second thing in the same room has a place of its own; wall: with its back to one; short: it blocks the tile, so the way round it stays short. Nobody (you included) stands there, if there is such a tile */
function storyTile(room, name = room, wall = false, short = false) {
  const S = G.shipDecks?.[G.shipDeck]?.st, kept = S?.story?.[name]; if (kept) return kept;
  const d = world.d, open = (x, y) => d.grid[y]?.[x] === 0 && d.room[y]?.[x] === room, shut = (x, y) => d.grid[y]?.[x] !== 0, used = Object.values(S?.story || {}), DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const near = (x, y) => { const [cx, cz] = world.center(x, y); return [P, ...ents.filter(e => e.mesh)].some(e => Math.hypot(e.x - cx, e.z - cz) < 1.3); };
  const list = (people, back) => { const l = []; for (let y = 1; y < d.grid.length - 1; y++) for (let x = 1; x < d.grid[0].length - 1; x++) {
    if (!open(x, y) || (name !== room && (used.some(t => Math.abs(t.x - x) + Math.abs(t.y - y) < 2) || world.isTube(x, y) || (people && near(x, y))))) continue;
    let n = 0, dir = 0, best = -1; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) n += open(x + a, y + b);
    DIRS.forEach(([dx, dy], i) => { let k = 0; while (k < 5 && open(x + dx * (k + 1), y + dy * (k + 1))) k++; if (back && !shut(x - dx, y - dy)) return; if (k > best) { best = k; dir = i; } });
    if (best >= 1 || !back) l.push({ x, y, dir, k: (back ? -Math.abs(n - 5) : n) * 10 + best }); }
    return l.sort((a, b) => b.k - a.k || a.y - b.y || a.x - b.x); };
  const dist = (from, skip) => { const seen = new Map([[from.join(), 0]]), q = [from]; for (let i = 0; i < q.length; i++) { const [x, y] = q[i]; for (const [dx, dy] of DIRS) { const k = `${x + dx},${y + dy}`; if (seen.has(k) || d.grid[y + dy]?.[x + dx] !== 0 || (x + dx === skip.x && y + dy === skip.y)) continue; seen.set(k, seen.get(`${x},${y}`) + 1); q.push([x + dx, y + dy]); } } return seen; };
  const round = (c) => { const nb = DIRS.map(([a, b]) => [c.x + a, c.y + b]).filter(([x, y]) => d.grid[y]?.[x] === 0); let m = 0; nb.slice(0, -1).forEach((a, i) => { const D = dist(a, c); for (const b of nb.slice(i + 1)) m = Math.max(m, D.get(b.join()) ?? 1e3); }); return m; };   // the longest way round it, 1000 where it would shut off part of the deck
  let t = null, way = 1e3; for (const [people, back] of wall ? [[true, true], [false, true], [false, false]] : [[true, false], [false, false]]) { const l = list(people, back).slice(0, 12); if (short) { const q = l.map(c => ({ c, r: round(c) })).sort((a, b) => a.r - b.r)[0]; if (q && q.r < way) { t = q.c; way = q.r; } if (way <= 16) break; } else { t = l.find(c => round(c) < 1e3); if (t) break; } }   // short: better to ask somebody to step aside than to stand in a doorway
  if (t && S) (S.story = S.story || {})[name] = t; return t;
}
function storyProps() {
  const E = G.duty?.ep, s = E?.s; if (!s || !world || G.away || G.phase === 'ride') { if (G.storyObjs?.length) clearStoryProps(); return; }
  if (!s.here && (s.stage !== 'work' || E.part.here || (s.n > 0 && G.duty.place?.room !== 'cargo'))) s.here = true;   // brought in while you were elsewhere, never in front of your eyes
  if (s.out !== E.gone && (G.duty.place?.room !== 'cargo' || E.gone < s.out)) s.out = E.gone;   // the pods leave while you are elsewhere, never in front of your eyes
  const late = ['close', 'done'].includes(s.stage), dark = s.choice === 'cut' || s.choice === 'other', inGalley = E.inGalley, home = late && !dark && inGalley, ward = (s.stage === 'fix' && s.n > 0) || late, cable = s.choice === 'quiet', key = [G.shipDeck, s.here, s.open, dark, s.out, late, inGalley, ward, cable].join(), again = G.storyAgain && G.time > G.storyAgain; if (G.storyKey === key && G.storyWorld === world && !again) return; const had = G.storyWorld === world && G.storyObjs?.some(o => o.box); G.storyAgain = 0; clearStoryProps(); G.storyKey = key; G.storyWorld = world;
  const put = (mesh, x, z, yaw, x0 = {}) => { mesh.position.set(x, 0, z); mesh.rotation.y = yaw; scene.add(mesh); const o = { mesh, x, z, yaw, ...x0 }; G.storyObjs.push(o); return o; }, has = (r) => world.d.rooms.some(q => q.type === r);
  const block = (t, w, d = w) => { if (world.grid[t.y][t.x] !== 2) { world.grid[t.y][t.x] = 2; clearFields(world); G.fieldCache = null; } sendOn(t); world.propExt[t.x + t.y * world.W] = [0, 0, w, d]; };
  if (s.here && has('cargo')) {
    const t = storyTile('cargo'), [cx, cz] = t ? world.center(t.x, t.y) : [0, 0]; if (t && !had && Math.hypot(cx - P.x, cz - P.z) < 1.6) G.storyAgain = G.time + 0.5;   /* not on top of you */ else if (t) { const [x, z] = world.center(t.x, t.y), yaw = t.dir * Math.PI / 2, f = (a, b) => [x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw)]; put(lostContainer(s.open, !dark, s.out), x, z, yaw, { box: true }); block(t, 1.15); if (cable) put(powerCable(), x, z, yaw); if (s.open && (dark || !late)) { const [bx, bz] = f(0.75, 1.75); put(buttonBot(!dark, dark && late), bx, bz, yaw, { bot: true }); } }
  }
  if (late && inGalley && has('mess')) {
    const t = storyTile('mess'); if (t && home) { const [x, z] = world.center(t.x, t.y); put(buttonBot(true), x, z, t.dir * Math.PI / 2, { bot: true }); sendOn(t); }
    const w = storyTile('mess', 'elin', true), m = w && elin(); if (m) { const [x, z] = world.center(w.x, w.y), a = w.dir * Math.PI / 2; put(m, x - Math.sin(a) * 0.55, z - Math.cos(a) * 0.55, a, { elin: true, human: m.userData.human }); sendOn(w); } else if ((G.storyTries = (G.storyTries || 0) + 1) < 20) G.storyAgain = G.time + 1;
  }
  if (ward && has('sickbay')) { const w = storyTile('sickbay', 'pods', true, true); if (w) { const [x, z] = world.center(w.x, w.y); put(podTrolley(), x, z, w.dir * Math.PI / 2, { pods: true }); block(w, 0.45, 0.9); if (w.dir % 2) world.propExt[w.x + w.y * world.W] = [0, 0, 0.9, 0.45]; } }
}
const storyHere = () => { if (G.phase !== 'play' || G.away || !G.duty?.ep || world.d.room[world.tile(P.x, P.z)[1]]?.[world.tile(P.x, P.z)[0]] !== 'cargo') return null; const o = G.storyObjs?.find(q => q.box); if (!o) return null; const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); return d < 2.9 && (-Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz) / (d || 1) > 0.7 ? o : null; };
/** Button, the woman in the galley or the pods in sickbay, when you stand before one and look at it. Somebody of the crew you look at more squarely comes first */
function storyNear() {
  if (G.phase !== 'play' || G.away || !G.duty?.ep || !G.storyObjs?.length) return null; const look = (x, z) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); return [d, (-Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz) / (d || 1)]; }; let best = null, bd = 0.8;
  for (const o of G.storyObjs) if (o.bot || o.elin || o.pods) { const [d, a] = look(o.x, o.z); if (d < (o.pods ? 2.6 : 2.1) && a > bd) { bd = a; best = o; } } if (!best) return null; const c = facedCrew(); return c && look(c.x, c.z)[1] > bd ? null : best;
}
const nearPrompt = (o) => o.pods ? '[E] Look at the pods' : o.elin ? (G.duty.ep.s.met ? '[E] Talk to Elin' : '[E] Talk to the woman') : ['cut', 'other'].includes(G.duty.ep.s.choice) ? '[E] Look at Button' : '[E] Talk to Button';
function nearTouch(o) {
  const E = G.duty.ep; if (!o.pods && G.time < G.nearUntil) return;   /* let them finish */ if (o.pods) { tale(E.s.stage === 'fix' ? 'Two of them, still asleep. The numbers on the glass go up, one at a time.' : 'They are asleep. It is the ordinary kind of sleep now.'); return; }
  if (o.elin) { const t = E.elin(); G.nearUntil = G.time + 1.5 + t.length * 0.035; bossSays({ short: E.s.met ? 'Elin' : 'The woman', id: 90417, dept: 'medical' }, t); return; }
  const b = E.button(); G.nearUntil = G.time + 1.5 + b.text.length * 0.035; if (b.dark) tale(b.text); else { sound.chirp?.(); bossSays({ short: 'Button', id: 90416, dept: 'medical' }, b.text); }
}
/** you stand on the side with the doors */
const atDoors = () => { const o = G.storyObjs?.find(q => q.box); return !!o && (P.x - o.x) * Math.sin(o.yaw) + (P.z - o.z) * Math.cos(o.yaw) > 0.4; };
const storyPrompt = () => G.duty.order?.kind === 'place' && atDoors() ? '[E] Open the container' : '[E] Look at the container';
function storyTouch() { if (G.duty.order?.kind === 'place' && !atDoors()) { G.say('The doors are on the other side.', ''); return; } const t = G.duty.ep.touch(); if (t) tale(t); else if (G.duty.ep.s.card) { clearJobGo(); unpin(); storyProps(); sound.at(P.x, P.z, () => sound.thud(0.3)); } }
/** a line of the story, shown whole */
const tale = (t) => G.say(t, '', { short: t, icon: 'dots' });
/** the guide to the container ends at its doors, once the cargo bay is there to look at */
function pinDoors() { const o = G.storyObjs?.find(q => q.box), p = G.nav?.pin; if (!o || !p || p.at || p.room !== 'cargo' || p.kind !== 'room') return; const [x, y] = world.tile(o.x + Math.sin(o.yaw) * TS, o.z + Math.cos(o.yaw) * TS); G.nav.setPin({ ...p, tx: x, ty: y, deck: G.shipDeck, at: true }, false); }
function storyRelease(E) {   // a new stage: whoever has nothing more to do for the story goes back to their own evening (not at the very end: the last scene has them where they are)
  const l = E?.posts() || [], S = G.sim; if (S) for (const p of G.roster.people) { const a = S.overrideAt(p, 1.5)?.activity; if (/^(story_|looking for a mug)/.test(a || '') && !l.some(x => x.p === p && x.act === a)) S.release(p, 1.5); }
}
function storyTick(dt = 0) {
  const D = G.duty, E = D.ep, S = G.sim; if (!E) return; storyProps(); if (D.order?.kind === 'place') pinDoors(); if (G.storyHold > 0) G.storyHold -= dt; if (D.place?.room) { const w = G.storyObjs?.find(o => o.elin); E.enter(D.place.room, !!w && Math.hypot(w.x - P.x, w.z - P.z) < 3, !!w); if (G.phase === 'play' && !E.s.cold && G.shipDeck === coldDeck()) { E.s.cold = true; tale('It is cold here, and most of the lights are off. This deck gave its power to eleven people.'); } }
  if (E.s.stage === 'trouble' && !E.s.open && G.shipState.hp('life') > 0.7) storyAlert(true);   // no patch of the crew's holds while the container still drinks
  { const o = G.storyObjs.find(q => q.box), s = E.s, d = o ? Math.hypot(o.x - P.x, o.z - P.z) : 99; if (o && d < 12 && !['cut', 'other'].includes(s.choice) && !['close', 'done'].includes(s.stage) && (s.open || d > 2.6) && (G.humT = (G.humT || 0) - dt) <= 0) { const now = sound.ctx?.currentTime ?? 0; if (!(G.humAt > now - 0.05 && G.humAt < now + 1.6)) G.humAt = now + 0.05; const delay = Math.max(0, G.humAt - now); G.humAt += 1.5; G.humT = 1.3 + delay; sound.at(o.x, o.z, () => { for (const [f, vol] of [[58, 0.09], [116, 0.05], [232, 0.035], [464, 0.014]]) sound.synth({ f, dur: 2.1, type: 'sine', vol: vol * Math.min(1, 4 / Math.max(1, d)), a: 0.6, r: 0.6, even: true, delay }); });   /* one stretch fades out exactly while the next fades in, on the sound card's own clock: a steady hum, no pulse */ if (!(G.time < G.humCap)) { G.humCap = G.time + 20; caption('a low hum', o.x, o.z); } } }   // it hums, and stops when you come close to listen
  for (const o of G.storyObjs) { if (o.bot) buttonLook(o.mesh, Math.atan2(P.x - o.x, P.z - o.z), o.yaw, G.phase === 'play' && Math.hypot(o.x - P.x, o.z - P.z) < 4, dt, G.time); else if (o.human) { o.human.lookYaw = Math.hypot(o.x - P.x, o.z - P.z) < 4 ? Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(Math.atan2(P.x - o.x, P.z - o.z) - o.yaw), Math.cos(Math.atan2(P.x - o.x, P.z - o.z) - o.yaw)))) : 0; if (Math.hypot(o.x - P.x, o.z - P.z) < 14) { liveFace(o.human, G.time, 7); o.human.update(dt); } } }
  for (const o of G.storyObjs) if (o.bot || o.elin) { const dx = P.x - o.x, dz = P.z - o.z, d = Math.hypot(dx, dz); if (d < 0.6 && d > 0.001 && P.y < 0.9) { const nx = o.x + dx / d * 0.6, nz = o.z + dz / d * 0.6; if (!world.solidAt(nx, nz)) { P.x = nx; P.z = nz; } } }   // you do not walk through Button
  for (const x of E.posts()) if (S && S.overrideAt(x.p, 1.5)?.activity !== x.act && S.overrideAt(x.p, 1)?.activity !== 'repairing' || (S.overrideAt(x.p, 1.5)?.activity === x.act && S.overrideAt(x.p, 1.5).until - S.t < 60)) S.redirect(x.p, x.room, x.spot, 240, x.act, { prio: 1.5 });
  if (E.s.card && G.phase === 'play' && !(G.storyHold > 0) && !handsBusy() && !D.busy) storyCard();
}
/** where somebody's body is on this deck, or null */
function bodyOf(p) { const e = world && !G.away && ents.find(e => e.person === p && e.simmed && !e.board); if (!e) return null; const [tx, ty] = world.tile(e.x, e.z); return { tx, ty, x: e.x, z: e.z }; }
function careerTick(dt) {
  const D = G.duty, S = G.sim, b = D.boss; D.working = handsBusy() || G.phase === 'select';   /* the list of decks is a menu too */ D.health = G.hp / G.maxHp * 100; G.file.played += dt; if (G.coach?.step >= 0 && G.coach.step < 4 && D.shift === 'report') D.wait += dt;   // your boss waits while you learn to walk
  if (D.shift === 'report' && b && S && !S.overrideAt(b, 1.5)) S.redirect(b, D.meetRoom, 'door', 240, 'waiting for you', { prio: 1.5 });
  if (D.shift === 'report' && b && G.pinnedBoss && b !== G.pinnedBoss && G.nav?.pin?.label?.startsWith(`${G.pinnedBoss.short}, `)) pinBoss();   // whoever waited for you cannot any more: the guide names the one who does now
  if (G.careerGo && G.phase === 'play') { G.careerGo = false; if (D.order?.kind === 'place') pinRoom(D.order.room, D.order.label, 'mission'); else if (D.picked) { const r = goJob(D.picked); if (!r.ok) G.say(r.why, 'warn'); } }
  if (D.shift === 'report' && b && G.nav?.pin?.kind === 'room' && G.nav.pin.id === 'room:' + D.meetRoom && bodyOf(b)) G.nav.setPin({ kind: 'person', id: 'p' + b.id, label: G.nav.pin.label, icon: 'person', person: b, deck: G.shipDeck, room: D.meetRoom, tx: bodyOf(b).tx, ty: bodyOf(b).ty }, false);   // on their deck: to them, not to the middle of the room
  if ((G.saveT = (G.saveT ?? 30) - dt) <= 0) { G.saveT = 30; saveCareer(); }
  storyTick(dt);
}
function careerHint() {
  const D = G.duty, n = D.boss?.short || 'your boss', k = dutyHere(); if (D.order?.state === 'asked') return `[J] Answer ${n}`; if (D.order?.kind === 'place') return storyHere() ? '' : `Go to ${theRoom(D.placeOf?.(D.order.room) || D.order.room)} and open the container`; if (k) return `[E] ${k.tale || k.label || k.task}`; if (D.picked) return `${D.picked.tale || D.picked.label || D.picked.task}: go to the ${stationName(D.picked)}`;
  const ep = D.ep?.s.stage; if (ep === 'evening') return '[J] Your evening: who might know something'; if (ep === 'close') return `Go to ${theRoom(D.placeOf?.('mess') || 'mess')}: someone woke up`;
  return D.shift === 'report' ? `Find ${n} ${inThe(D.placeOf?.(D.meetRoom) || D.meetRoom)}` : D.shift === 'off' ? '[J] Your evening: people, extra work, turn in' : '';
}
function careerMenu() {
  const D = G.duty, H = G.hud2, W = workMenus(), b = D.boss, o = D.order, say = G.say, name = b?.short || 'your boss', at = (c) => ({ label: c.label, note: c.desc, icon: c.icon, run: () => overBadge(c.id) }), call = { label: `Call ${name}`, person: b, note: 'over your badge', keepOpen: true, run: () => H.openMenu(name, D.choices().map(at), 'You say it over your badge.', { person: b }) };
  const off = () => { const sim = G.sim, l = G.roster.people.filter(p => p !== G.player && !['dead', 'corpse', 'evacuated'].includes(p.status)).map(p => ({ p, w: sim.where(p), new: !D.met.includes(p.id) && !G.file.met.includes(p.id) })).filter(x => x.w?.deckNo && !/sleep|bunk|rest(?!ock)/.test(x.w.activity || '') && !['quarters', 'washroom'].includes(x.w.room)).sort((x, y) => (doingShort(y.w.activity) === 'off duty') - (doingShort(x.w.activity) === 'off duty') || D.trust(y.p) - D.trust(x.p) || x.p.id - y.p.id);
    H.openMenu('Who is about', l.slice(0, 9).map(x => ({ label: `${x.p.short}, ${x.p.title}`, person: x.p, note: `${W.where(x.w.room)}, deck ${x.w.deckNo}, ${doingShort(x.w.activity)}${x.new ? ', new to you' : ''}`, run: () => { G.menus.locate(x.p); say(`The guide leads to ${x.p.short}.`, 'comp'); } })).concat(l.length ? [] : [{ label: 'Everyone is asleep.', info: true }]), 'You are shown the way. [E] talks to them.'); };
  const extra = { label: 'Extra work', note: `counts ${Math.max(0, 3 - D.extra)} more time${3 - D.extra === 1 ? '' : 's'} today`, keepOpen: true, run: () => H.openMenu('Extra work', W.offers, 'Nobody asked for it. That is why they notice.') };
  const record = { label: 'Your record', keepOpen: true, run: () => H.openMenu('Your record', [{ label: `Day ${G.file.day}: ${Math.max(0, G.file.points + D.points)} career points`, info: true }, ...D.did.slice(-5).reverse().map(d => ({ label: d.label, note: `${HOW[d.how] || d.how}${d.late ? ', late' : ''}, ${d.points > 0 ? '+' : ''}${d.points}`, info: true })), ...G.file.record.slice(-3).reverse().map(r => ({ label: `Day ${r.day}: ${r.text}`, note: `${r.points > 0 ? '+' : ''}${r.points}`, info: true }))]) };
  const save = { label: 'Save', run: () => say(saveCareer() ? 'Saved.' : G.fileStale ? staleWhy() : 'This browser does not let the game save.', 'comp') }, room = D.place.room;
  const fake = o?.state === 'active' && D.picked && !D.busy && !handsBusy() && D.picked.room === room ? [{ label: 'Log it without doing it', note: 'someone may notice', run: () => { const k = D.picked; clearJobGo(); const r = k.task ? D.doTask(k.id, 'faked') : D.perform(k.id, 'faked'); if (!r.ok) say(r.why, 'warn'); } }] : [];
  const title = o?.state === 'asked' ? `${name}: ${o.label}` : D.shift === 'off' ? 'Off duty' : `Day ${G.file.day}`;
  H.openMenu(title, [...W.stop,
    ...(o?.state === 'asked' ? D.choices().map(at) : []),
    ...(D.shift === 'report' ? [{ label: `Show me the way to ${name}`, person: b, run: () => { pinBoss(); say(`The guide leads to ${name}.`, 'comp'); } }, { label: 'Report in over the badge', run: () => overBadge('report') }] : []),
    ...(o?.state === 'active' ? [{ label: 'Show me the way', note: o.label, run: () => { if (o.kind === 'place') { pinRoom(o.room, o.label, 'mission'); return; } const r = goJob(D.picked); if (!r.ok) say(r.why, 'warn'); } }, call, ...fake] : []),
    ...(D.ep?.people() || []).map(x => ({ label: `${x.p.short}, ${x.p.title}`, person: x.p, note: x.done ? 'you talked' : x.late ? 'too late tonight' : `${W.where(x.room)}: ${x.label.replace('Ask about', 'about').toLowerCase()}`, run: () => { G.menus.locate(x.p); say(`The guide leads to ${x.p.short}.`, 'comp'); } })),
    ...(!o && D.shift !== 'report' ? [call, ...W.drop, { label: 'Find someone to talk to', keepOpen: true, run: off }, extra] : []),
    ...(D.shift === 'off' ? [{ label: 'Turn in for the night', note: 'ends the day', run: careerEnd }] : []), record, { label: 'The crew and the mission', keepOpen: true, run: () => H.openMenu('The crew and the mission', W.crew) }, save], o?.state === 'asked' ? `You have ${sayTime(o.limit)} for it. It starts when you say yes.` : '');
}
const HOW = { proper: 'done well', rushed: 'rushed', faked: 'done well', signed: 'signed, not done', lost: 'given to someone else', 'gave up': 'handed back', extra: 'extra', met: 'met', caught: 'found out', late: 'late', story: 'part of the story' };
const howSays = (d) => ['story', 'extra'].includes(d.how) ? '' : `: ${HOW[d.how] || d.how}${d.late ? ', late' : ''}`;
function careerEnd() {   // the day is over: what your boss says, what it was worth, and the next one
  const D = G.duty; if (!D?.career || G.phase === 'nomend') return; if (D.ep?.s.stage === 'done') D.shift = 'off'; if (D.shift !== 'off') return; if (D.ep?.turnIn()) return;   /* the night is not over yet */ dropWork('day over'); const r = D.turnIn(), b = r.boss, e = (x) => String(x).replace(/[&<>]/g, ''), sg = (n) => `${n > 0 ? '+' : ''}${n}`; G.file.ship = shipJSON(); D.over = true; const wrote = !G.fileStale && SAVE.setCareer(G.slot, G.file); if (!G.fileStale && !wrote && SAVE.newer) G.fileStale = STALE2; const stale = !!G.fileStale;   /* a save was imported or wiped since: the file on disk is another one now */ G.phase = 'nomend'; document.exitPointerLock?.(); if (!D.did.some(d => d.how === 'story' && /not live/.test(d.label))) music.sting?.('win');
  const tile = (v, l) => `<div><b>${v}</b>${l}</div>`, good = r.jobs.filter(d => d.how === 'proper' || d.how === 'faked').length;
  G.hud2.showEnd(`<h2>Day ${r.day} is done</h2><div class="lead">${b ? `${e(b.short)}: "${e(r.words)}"` : ''}</div><div class="tiles">${tile(`${good} of ${r.jobs.length}`, 'Jobs done well')}${tile(sg(r.change), 'Career points')}${tile(r.total, 'In all')}${tile(r.met.length, r.met.length === 1 ? 'Person met' : 'People met')}</div>
    <h4>Your day</h4>${r.rows.filter(d => d.how !== 'met').map(d => `<div class="c">${e(d.label)}${howSays(d)} (${sg(d.points)})</div>`).join('')}${r.dayBonus ? `<div class="c">A full day's work (${sg(r.dayBonus)})</div>` : ''}${r.floor ? `<div class="c">Your points cannot go below zero (${sg(r.floor)})</div>` : ''}${r.met.length ? `<h4>New faces${((n) => n ? ` (${sg(n)})` : '')(r.rows.filter(d => d.how === 'met').reduce((a, d) => a + d.points, 0))}</h4><div class="c">${r.met.map(p => `${e(p.full || p.short)}, ${e(postName(p.title))}`).join('<br>')}</div>` : ''}${wrote ? '' : `<div class="c">${stale ? `This day is not kept. ${G.fileStale === STALE2 ? 'The file was changed in another tab or window.' : 'A save was imported or reset.'}` : 'This browser did not save the day. Use Export save in the pause menu.'}</div>`}`,
    [...(stale ? [] : [{ label: `Start day ${G.file.day}`, run: () => { G.phase = 'title'; startRun(); } }]), { label: 'Leave', run: () => { toMenu(); openFiles(); } }]);
}
function careerDie(cause) {
  const D = G.duty, f = G.file, who = nameOf(f); saveCareer(); dropWork('died'); D.over = true; G.phase = 'nomdead'; document.exitPointerLock?.(); sound.death?.(); G.hp = 0; $('danger').style.opacity = 0; markDead(f, cause); if (!G.fileStale && !SAVE.setCareer(G.slot, f) && SAVE.newer) G.fileStale = STALE2; const stale = !!G.fileStale, i = G.slot, e = (x) => String(x).replace(/[&<>]/g, '');
  G.hud2.showEnd(`<h2>${e(who)} died</h2><div class="lead">Day ${f.day}. Cause: ${e(cause)}. ${((n) => `${n} career point${n === 1 ? '' : 's'}`)(Math.max(0, f.points + D.points))}.</div>${stale ? `<div class="c">${staleWhy()}</div>` : ''}`, deathChoices(f).filter(c => !stale || c.id === 'menu').map(c => stale ? { ...c, sub: 'The file on the menu is the newer one.' } : c).map(c => ({ label: c.label, sub: c.sub, run: () => { toMenu(); if (c.id !== 'menu') afterDeath(i, c.id); } })), 'What happens now?');
}
// ---- death in free roam and in a judged watch: you are not out of the run, you pick someone else to be. End of watch: summary.
// ---- voyage and career (js/voyage.js): the voyage rides in the ship save slot
// ---- sound: the mixer (settings sliders) and the music mood (js/music.js)
function mixOf(c) { const v = (k) => Number.isFinite(+c?.[k]) ? Math.max(0, Math.min(1, +c[k])) : MIX_DEF[k]; return { sfx: v('mixSfx'), amb: v('mixAmb'), music: v('mixMusic'), voice: v('mixVoice') }; }
const CRISIS_ALERTS = ['red', 'fire', 'hull_breach', 'intruder', 'abandon_ship', 'contamination'];
// what the player walks on (footsteps, js/audio.js step): carpet in quarters and lounges, grating in engineering, the tubes and cargo, ground on away sites, deck plate elsewhere
const FLOOR_CARPET = new Set(['quarters', 'readyroom', 'lounge', 'holodeck']), FLOOR_GRATE = new Set(['engineering', 'jefferies', 'cargo', 'shuttlebay', 'workshop', 'stores', 'datacore']);
function stepFloor() { if (G.away) return 'ground'; const [tx, ty] = world.tile(P.x, P.z), rt = world.d.room[ty]?.[tx]; return FLOOR_CARPET.has(rt) ? 'carpet' : FLOOR_GRATE.has(rt) ? 'grate' : 'plate'; }
function musicMood() {   // crisis: red alert or a ship emergency; explore / dread: an away site; travel: the ship under way; duty: a social room at rest; otherwise quiet
  if (!G.shipCore || !['play', 'briefing'].includes(G.phase)) return null;
  const A = G.comms?.sim?.alerts || G.comms?.alerts, ev = G.shipCore.events?.active;
  if (CRISIS_ALERTS.some(id => A?.has?.(id)) || (ev && ev.type !== 'drill')) return 'crisis';
  if (G.away) return G.away.trip?.kind === 'derelict' ? 'dread' : 'explore';
  if (['trouble', 'fix'].includes(G.duty?.ep?.s.stage)) return null;   // no light tune over the alarm of a story
  const F = G.shipCore.flight; if (F && (F.warp > 0 || F.impulse > 0.15)) return 'travel';
  if (world && DUTY_ROOMS.has(world.d.room[world.tile(P.x, P.z)[1]]?.[world.tile(P.x, P.z)[0]])) return 'duty';
  return null;
}
const DUTY_ROOMS = new Set(['lounge', 'mess', 'arboretum', 'quarters', 'readyroom']);   // quiet music where crew unwind, when the ship is at rest
function loadVoyage() { if (G.testMode) return new Voyage({ seed: G.runSeed + 1 }); const sv = SAVE.ship(G.ship?.hull); return sv?.voyage ? new Voyage().load(sv.voyage) : new Voyage({ seed: 1 + Math.floor(Math.random() * 1e6) }); }
function voyageJSON() { const V = G.voyage; if (!V) return undefined; if (G.duty?.trustMap && G.player?.id === V.player?.id) V.keepTrust(G.duty.trustMap); return V.toJSON(); }
function voyageStart() {   // carry your crew's trust over; one line from the captain's log
  const V = G.voyage; if (!V || !G.duty) return;
  if (V.player?.id === G.player.id) for (const [k, v] of Object.entries(V.trust)) { const p = G.roster.people[+k]; if (p && p !== G.player) G.duty.trustMap.set(p.id, v); }
  if (V.watches) later(() => G.say(`Captain's log, stardate ${V.stardate.toFixed(1)}. Watch ${V.watches + 1} of the voyage. ${G.player.full || G.player.short}, ${G.player.title}, on duty.`, 'comp'), 3000);
}
function voyageEnd(ph) {   // the watch ended: merit, maybe a promotion, a log entry, saved
  const V = G.voyage, C = G.shipCore; if (!V || !G.duty) return { html: '' };
  const sm = G.duty.summary(), r = V.endWatch({ research: C?.research?.stats(), events: C?.events?.stats(), away: C?.away?.stats(), score: sm.score, avgTrust: G.duty.avgTrust, phase: ph.phase, person: G.player, trust: G.duty.trustMap });
  saveShip(); const esc = (x) => String(x).replace(/[&<>]/g, '');
  if (r.promoted) { music.sting('win'); G.say(`Promoted to ${G.player.rankTitle}.`, 'good'); }
  const top = G.player.rank >= 5, k = Math.max(0, Math.min(1, V.merit / (r.need || 1)));
  return { r, html: `<h4>${r.promoted ? `Promoted: ${esc(G.player.full)}` : top ? 'Commander, the top rank' : 'Next promotion'}</h4>${top ? '' : `<div class="merit"><i style="width:${(k * 100).toFixed(0)}%"></i></div>`}<div>${r.merit != null ? `This watch earned ${r.merit} merit. ` : ''}${top ? '' : `${V.merit} of ${r.need} so far. `}Captain's log, stardate ${r.stardate.toFixed(1)}: watch ${V.watches} of your voyage is done.</div>` };
}
function voyageRows() {
  const V = G.voyage; if (!V) return []; const st = V.stats;
  return [{ label: `Stardate ${V.stardate.toFixed(1)} · watch ${V.watches + 1}`, note: `${st.missions} missions, ${st.events} events, ${st.trips} away trips, ${V.promos.length} promotion${V.promos.length === 1 ? '' : 's'}`, off: true },
    ...V.log.slice(-10).reverse().map(e => ({ label: `${e.sd.toFixed(1)} ${e.title}`, note: e.text, off: true })),
    { label: 'New voyage: offered at the end of a watch', off: true }];
}
function H2menu() {   // end card: start over with a new crew, sector and record (asks once)
  G.hud2.showEnd('<h2>Start a new voyage?</h2><div>A new crew, a new sector and a clean service record. This voyage and its captain\'s log are gone.</div>', [{ label: 'Yes, new voyage', run: () => newVoyage() }, { label: 'No, next watch', run: () => newRun() }]);
}
function newVoyage() { G.voyage = new Voyage({ seed: 1 + Math.floor(Math.random() * 1e6) }); if (!G.testMode) SAVE.setShip(null, G.ship?.hull); newRun(); }
function researchHTML() {   // the service record (js/research.js) on the end-of-watch card
  const R = G.shipCore?.research; if (!R) return ''; const st = R.stats(), last = R.record.slice(-5).reverse(), a = R.current(), esc = (x) => String(x).replace(/[&<>]/g, '');
  return `<h4>Service record</h4><div>${st.done} research mission${st.done === 1 ? '' : 's'} completed, ${st.commended} commended${a ? ` · under way: ${esc(a.title)}, step ${a.n} of ${a.of}` : ''}</div>${last.map(r => `<div class="c">${esc(r.title)}: ${esc(r.grade)}${r.mins ? `, ${r.mins} min` : ''}</div>`).join('')}` + eventsHTML();
}
function eventsHTML() {   // ship events handled this watch and before (js/events.js)
  const E = G.shipCore?.events; if (!E?.record.length) return ''; const st = E.stats(), esc = (x) => String(x).replace(/[&<>]/g, '');
  return `<div>${st.handled} ship event${st.handled === 1 ? '' : 's'} handled, ${st.commended} commended</div>${E.record.slice(-4).reverse().map(r => `<div class="c">${esc(r.title)}: ${esc(r.grade)}</div>`).join('')}`;
}
// the end of a watch or of a person: how it went in four numbers, what went wrong in plain words, everything else folded away
const VERDICT = (score, bad) => score >= 85 ? 'An excellent watch.' : score >= 65 ? 'A good watch.' : score >= 40 ? 'A rough watch.' : bad ? 'A bad watch.' : 'A poor watch.';
function wentWrong(c) {   // a line of the causal chain as a heading and what came of it
  const t = String(c).replace(/&/g, '&amp;').replace(/[<>]/g, ''), m = /^Unfinished at end of shift: (.+?)(?: \(never reached\))? — (.+)$/.exec(t) || /^(.+?) — (.+)$/.exec(t), up = (x) => x[0].toUpperCase() + x.slice(1);
  if (m && NEGLECT.test(t)) return `<div class="c"><b>${up(m[1].replace(': neglected duty', ''))}</b>${up(countRounds(m[2]))}.</div>`;
  return m ? `<div class="c"><b>${up(m[1])}</b>${/^Unfinished/.test(t) ? 'Not finished. ' : ''}${up(m[2]).replace(/([^.!?])$/, '$1.')}</div>` : `<div class="c"><b>${up(t)}</b></div>`;
}
const NEGLECT = /^(.+) \S+: neglected duty — /;
/** "A (missed), A (missed), B (rushed)" reads "missed A twice, rushed B" */
function countRounds(list) {
  const n = new Map(); for (const [, label, q] of list.matchAll(/(?:^|, )(.+?) \((\w+)\)(?=, |$)/g)) { const k = `${q} ${label}`; n.set(k, (n.get(k) || 0) + 1); }
  return [...n].map(([k, v]) => v === 1 ? k : `${k} ${v === 2 ? 'twice' : `${v} times`}`).join(', ') || list;
}
/** newest first; a system that kept getting worse is one entry, its latest */
function chainRows(chain) {
  const seen = new Set(); return chain.slice(-12).reverse().filter(c => { const m = NEGLECT.exec(c); if (!m) return true; if (seen.has(m[1])) return false; seen.add(m[1]); return true; });
}
function summaryHTML(title, lead, log = '') {
  const D = G.duty, sm = D.summary(), st = sm.stats, ph = G.phases?.status(), mp = D.missionProgress(ph?.index || 0), md = MISSIONS[G.mission] || G.mission, n = (k, a, b) => `${k} ${k === 1 ? a : b}`;
  const tile = (v, l, bad) => `<div class="${bad ? 'bad' : ''}"><b>${v}</b>${l}</div>`, chain = chainRows(D.chain), done = st.proper + st.rushed;
  const mission = md[0].toUpperCase() + md.slice(1);
  return `<h2>${title}</h2><div class="lead">${lead}</div>
    <div class="tiles">${tile(sm.judged ? sm.score + '%' : '–', 'Your duty', sm.judged && sm.score < 65)}${tile(done, done === 1 ? 'Round done' : 'Rounds done')}${tile(st.missed + st.skipped, 'Missed', st.missed + st.skipped > 0)}${sm.tasks.total ? tile(`${sm.tasks.done} of ${sm.tasks.total}`, 'Mission tasks', sm.tasks.done < sm.tasks.total) : ''}${tile(Math.round(sm.trust * 100) + '%', 'Crew trust', sm.trust < 0.4)}</div>
    ${log}
    <h4>What went wrong</h4>${chain.length ? chain.slice(0, 4).map(wentWrong).join('') + (chain.length > 4 ? `<details><summary>${chain.length - 4} more</summary>${chain.slice(4).map(wentWrong).join('')}</details>` : '') : '<div class="c">Nothing you could be blamed for.</div>'}
    <details class="rec"><summary>Full record</summary><h4>Mission</h4><div>${mission}. The crew kept ${mp.pct}% of its work on track.${ph && ph.phase !== 'nominal' && ph.label ? ` Cause of the trouble: ${ph.label.toLowerCase()}.` : ''}</div>
    <h4>Your rounds</h4><div>${st.proper} done properly, ${st.rushed} rushed, ${st.faked} faked, ${st.skipped} skipped, ${st.missed} missed.</div>
    ${researchHTML()}
    <h4>You and the crew</h4><div>Caught cheating ${n(st.caught, 'time', 'times')}. ${n(st.orders, 'order', 'orders')} given, ${st.refused} refused. ${n(st.delegated, 'round', 'rounds')} handed to others.</div></details>`;
}
function roamHTML(title, lead) {   // free roam: no score, just what happened while you were aboard
  const D = G.duty, st = D.crew.stats, pr = D.missionProgress(), ph = G.phases?.status(), n = (k, a, b) => `${k} ${k === 1 ? a : b}`;
  return `<h2>${title}</h2><div>${lead}</div><h4>Mission</h4><div>${MISSION_NAME(D.mission)}: ${pr.done} of ${pr.total} jobs done${st.missions ? `, after ${n(st.missions, 'finished mission', 'finished missions')}` : ''}.</div><h4>The crew</h4><div>${n(st.rounds, 'round', 'rounds')} and ${n(st.tasks, 'mission job', 'mission jobs')} done, ${n(G.repair?.stats.done || 0, 'fault', 'faults')} repaired. You did ${n(st.mine, 'job', 'jobs')}. The ship is ${shipIs(ph?.phase)}.</div>`;
}
/** you are gone or the watch is over: whatever was in hand stops, and its checklist, markers and guide pin go with it */
function dropWork(why) { clearJobGo(); if (G.sites?.active) { G.sites.job.opts.cancelled = null; G.sites.cancel(why); } if (/died|over/.test(why) && G.hands?.bench) { G.hands.okT = 0; G.hands.close(); } G.jobNow = null; }   // a desk job or a repair in the close-up has no site: left open, it hides the death card for good
function nomDie(cause) {
  if (G.phase === 'nomdead' || !G.duty) return; if (G.duty.career) { careerDie(cause); return; } dropWork('died'); G.phase = 'nomdead'; document.exitPointerLock?.(); sound.death?.(); G.hp = 0; $('danger').style.opacity = 0;
  G.nomDeaths = (G.nomDeaths || 0) + 1; G.lastCause = cause; const old = G.player; old.status = 'dead';
  const near = G.roster.people.filter(p => !p.isPlayer && !['dead', 'corpse', 'evacuated'].includes(p.status));
  const mine = near.filter(p => p.dept === old.dept), pool = [...mine.slice(0, 3), ...near.filter(p => !mine.includes(p)).sort((a, b) => b.rank - a.rank).slice(0, 3)].slice(0, 5);
  G.hud2.showEnd((G.duty.roam ? roamHTML : summaryHTML)(`${old.short} is dead`, `${old.full || old.short}, ${old.title}. Cause: ${cause}.`), [...pool.map(p => ({ label: p.short, sub: p.title, run: () => switchPlayer(p) })), { label: 'Back to the menu', run: () => toMenu() }], 'Carry on as');
  G.duty.chain.push(`${old.short} (${old.title}) died: ${cause}`);
}
function nomEnd() {
  if (G.phase === 'nomend' || G.phase === 'nomdead' || !G.duty) return; dropWork('watch over'); G.phase = 'nomend'; document.exitPointerLock?.();
  G.duty.shiftEnd(); const pc = paceFor(G.pace?.id), ph = G.phases.status();   // shift end: unfinished mission tasks count against the score (js/duty.js)
  const rec = G.recorded ? { rank: G.lastRank } : (G.recorded = true, recordRun({ cause: `Watch ended, ship ${shipIs(ph.phase)}`, won: true }));
  const vy = voyageEnd(ph);
  G.hud2.showEnd(summaryHTML('Watch ended', `<b>${VERDICT(G.duty.summary().score, ph.phase !== 'nominal')}</b> ${pc.minutes} minutes on ${G.ship.name}, and the ship is ${shipIs(ph.phase)}.${G.repair?.stats.done ? ` The crew repaired ${G.repair.stats.done} fault${G.repair.stats.done === 1 ? '' : 's'}.` : ''}`, vy.html), [{ label: G.voyage ? 'Next watch' : 'New watch', run: () => newRun() }, ...(G.voyage ? [{ label: 'Start a new voyage', run: () => H2menu() }] : []), { label: 'Back to the menu', run: () => toMenu() }]);
  { const card = G.hud2.endEl?.querySelector('.rec'); if (card) { const el = document.createElement('div'); card.append(el); renderBoard(el, SAVE, G.mode, rec.rank); } }
}
function toMenu() { if (G.phase === 'nomdead' && G.duty && !G.recorded) { G.recorded = true; recordRun({ cause: G.lastCause || 'Died on watch' }); } G.hud2?.hideEnd(); G.hud2?.destroy(); G.hud2 = null; G.phase = 'title'; sound.setAshore(true); titleBoard(); showScreen('title'); }
function switchPlayer(p) {
  const at = G.sim.where(p), old = G.player; if (G.voyage && old.status === 'dead') { G.voyage.died(old, G.lastCause, p); saveShip(); } old.isPlayer = false; p.isPlayer = true; G.carry = null; G.jobNow = null;   /* their hands were empty */ G.player = p; G.sim.setPlayer(p); G.comms?.sim.setPlayer(p);
  const nd = new (G.duty.roam ? RoamDuty : Duty)({ player: p, roster: G.roster, clock: G.comms.clock, sim: G.sim, duties: DUTIES, shipState: G.shipState, say: G.duty.say, seed: G.runSeed, mission: G.mission, pace: runPace(), crew: G.duty.crew }).inherit(G.duty); if (G.repair) { G.repair.duty = nd; G.repair.player = p; }
  G.duty = nd; G.phases.duty = nd; G.hud2.attach(nd); G.hp = G.maxHp; G.stamina = 100; G.hud2.hideEnd(); hideScreens(); fade(0);
  loadDeck(Math.min(G.ship.decks, Math.max(1, at?.deckNo ?? 1))); deckPrograms(); G.phase = 'play'; requestLock(); later(() => { if (G.player === p) G.say(`You are now ${p.full || p.short}, ${p.title}.`, 'good'); }, 1800);   // after the guide has named the next round, or it would wipe this out
}


// ---- conversation menu, terminals, carry/give (Systems Nominal)
function talkMenu(e) {
  const pr = e.person, D = G.duty, H = G.hud2, me = G.player, bk = commsData().billets?.[pr.billet]?.bark || {}, rank = me.rank - pr.rank;
  const say = (text) => { G.say(`${pr.short}: ${text}`, 'npc'); try { speak(pr, text); } catch (er) { } };
  const pool = (rank > 0 ? bk.greetHi : rank < 0 ? bk.greetLo : bk.greet) || bk.greet || [], pickOf = (a, f) => a?.length ? a[Math.floor(Math.random() * a.length)] : f;
  const w = G.sim?.where(pr), t = D.trust(pr), mood = t > 0.7 ? 'warm' : t < 0.3 ? 'cold' : 'neutral';
  const opts = [
    { label: 'Greet them', run: () => say(greetAt(pickOf(pool, voiceBark(pr, 'idle')), G.comms.clock.localHour(pr))) },
    { label: 'Ask what they are doing', run: () => say(`${doingLine(w?.activity, w?.room)} ${mood === 'cold' ? `Anything else${rank > 0 ? ', sir' : ''}?` : mood === 'warm' ? 'Good to see you.' : ''}`.trim()) },
    { label: 'Ask about their duty', run: () => { const l = DUTIES.billets?.[pr.billet]?.loops?.[0]; say(l ? `My regular round: ${l.label.charAt(0).toLowerCase() + l.label.slice(1)}.` : 'Keeping the ship running.'); } },
    { label: 'Ask how they feel about you', run: () => say(mood === 'warm' ? 'You pull your weight. That counts for a lot here.' : mood === 'cold' ? 'I hear things. Make sure they are not true.' : 'Fine, I suppose. Ask me again later.') },
    { label: 'Ask who they hang out with', run: () => say(G.social ? G.social.talkLine(pr, me) : 'Whoever is on my watch, I suppose.') },   // js/social.js
    { label: 'Any news?', run: () => { const r = rumourFor(G.social, pr, me, t); say(r.text || r.none); } },   // js/socialui.js: a rumour from social.hooks, gated by trust, never repeated
  ];
  if (D.subs().includes(pr)) opts.push({ label: 'Order them to do their duty', run: () => { const r = D.order(pr, null); if (!r.ok && !r.refused) G.say(r.why, 'warn'); } });
  else opts.push({ label: 'Ask for a hand with your duty', run: () => { const r = D.askHelp(pr); if (!r.ok && !r.refused) G.say(r.why, 'warn'); } });
  if (G.carry && G.haul) opts.push(...G.haul.talkOpts(e, say, D));   // give / offer food / treat with a medkit (js/haul.js)
  else if (G.carry) opts.push({ label: `Give them: ${G.carry.name}`, run: () => { D._bump(pr, 0.06); say(pickOf(['Oh — thanks. I was looking for that.', 'Appreciated.', 'Where did you find this? Thank you.'], 'Thanks.')); G.say(`You give ${G.carry.name} to ${pr.short}.`, 'good'); G.carry = null; } });
  H.openMenu(`${pr.short} — ${pr.title}`, opts, `trust ${Math.round(t * 100)}% · digit to choose · Esc to leave`);
}
function terminalMenu() {
  const H = G.hud2, D = G.duty, S = G.shipState; if (S.status('computer') === 'offline') { G.say('The terminal is dead. Computer Core offline.', 'warn'); return; }
  const rows = (title, list, hint) => H.openMenu(title, list.length ? list.map(l => ({ label: l, off: true })) : [{ label: 'Nothing to show.', off: true }], hint);
  H.openMenu('Ship terminal', [
    { label: 'Ship status', keepOpen: true, run: () => rows('Ship status', SYSTEMS.filter(s => S.status(s.id) !== 'nominal').map(s => `${s.name}: ${S.status(s.id)}`).concat(S.faulted().length ? [] : ['All systems nominal.']), `phase: ${G.phases?.phase || 'nominal'} · Backspace back`) },
    { label: 'Mission progress', keepOpen: true, run: () => { const mp = D.missionProgress(G.phases?.index || 0); rows(`Mission: ${G.mission.replace(/_/g, ' ')}`, [mp.due ? `The crew: ${mp.done} of ${mp.due} jobs due so far are done` : 'The crew: nothing due yet', ...(D.roam ? D.crew.tasks : D.tasks).map(t => `${D.roam ? '' : 'You: '}${t.task}, ${roomLabel(t.room)}${t.state === 'done' ? ', done' : t.state === 'missed' ? ', missed' : t.state === 'active' ? ', due now' : ''}`)]); } },
    { label: 'Locate crew', keepOpen: true, run: () => { const who = [...D.subs().slice(0, 4), ...G.roster.people.filter(p => ['co', 'xo', 'ce', 'cmo', 'cso', 'cos'].includes(p.billet) && !p.isPlayer)].slice(0, 9); H.openMenu('Locate whom?', who.map(p => ({ label: `${p.short} — ${p.title}`, keepOpen: true, run: () => { const w = G.sim?.where(p); rows(p.short, [w ? (w.transit ? `In transit${w.deckNo ? ' on deck ' + w.deckNo : ' (tubelift)'}` : `Deck ${w.deckNo}, ${roomLabel(w.room)}`) + `: ${doingShort(w.activity)}` : 'Not on the roster board.']); } }))); } },
    { label: 'Alert log', keepOpen: true, run: () => rows('Active alerts', (G.comms?.alerts?.active() || []).map(a => `${a.def.label}: ${a.def.meaning.slice(0, 70)}`).concat(G.comms?.alerts?.active().length ? [] : ['Condition green.'])) },
  ], 'digit to choose · Esc to leave');
}
// nearby crew greet you now and then, with their own profile barks
function ambientBarks(dt) {   // speech etiquette (js/etiquette.js): a tight ship is not a chatty one. T0 nods / smiles, rare spoken T1/T2, never in corridors
  if (G.phase !== 'play' || !world) return; G.attnT = (G.attnT || 0) - dt; if (G.attnT > 0) return; const step = 0.2 - G.attnT; G.attnT = 0.2;
  const cfg = G.pace?.bark, sp = Math.hypot(P.vx || 0, P.vz || 0), fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), A = G.attn || (G.attn = {}), D = G.duty;
  const sev = G.comms?.alerts?.top?.()?.def?.severity || 0, armed = !G.carry && /^(phaser|rifle)/.test(G.kit?.inst?.id || '') && sev < 3;
  const busy = !!(G.hud2?.menuOpen || worldPaused() || P.cart || P.pushing || D?.busy || P.sprint || G.combat?.fighting()), pRoom = D?.place.room || 'corridor';
  for (const e of ents) {
    if (!e.simmed || !e.person || e.kind !== 'crew' || asleep(e)) continue; const a = A[e.person.id] || (A[e.person.id] = { dwell: 0 });
    const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d > 4) { a.dwell = 0; continue; }
    const los = world.los(P.x, P.z, e.x, e.z), facing = (dx * fx + dz * fz) / (d || 1) > 0.82, [tx, ty] = world.tile(e.x, e.z), eRoom = world.d.room[ty]?.[tx];
    const st = { t: G.time, d, speed: sp, facing, los, npcWalking: !!e.walk || !!e.climbing, npcBusy: !!(e.pushing || e.carrying || e.haul || e.cower), corridor: pRoom === 'corridor' || !eRoom || world.isTube(tx, ty), playerBusy: busy, spokeAt: a.spokeAt, globalAt: G.barkAt, nodAt: a.nodAt, nodGlobalAt: G.nodAt, nodded: !!a.nodded };
    a.dwell = d < (cfg?.range ?? 2.4) && sp < 0.6 && facing && los ? a.dwell + step : 0; st.dwell = a.dwell;
    if (armed && los && d < 3.5 && (dx * fx + dz * fz) / (d || 1) > 0.95 && !e.cower && !e.cb?.hostile) {   // looking down your phaser at them
      if ((a.gunT = (a.gunT || 0) + step) >= 0.8 && G.time - (a.gunAt ?? -1e9) > 90 && G.time - (G.gunAt ?? -1e9) > 10) {
        a.gunAt = G.gunAt = a.spokeAt = G.barkAt = G.time; e.fid?.force('frown'); const r = G.player.rank, text = GUNPOINT[G.gunN = ((G.gunN ?? e.person.id) + 1) % GUNPOINT.length].replace('{sir}', r > e.person.rank ? `, ${r >= 4 ? 'sir' : RANK_SPOKEN[r]}` : '');
        G.say(`${e.person.short}: ${text}`, 'npc'); try { speak(e.person, text); } catch (er) { } return;
      } continue;
    } a.gunT = 0;
    const tier = barkGate(st, cfg);
    if (tier === 'nod') { const t = D ? D.trust(e.person) : 0.5, rival = G.social?.relation?.(e.person, G.player)?.valence < -0.3; if ((e.fid ||= new Fidgeter(e.person, G.runSeed)).force(gestureFor({ rank: G.player.rank - e.person.rank, trust: t, rival }))) { a.nodAt = G.time; G.nodAt = G.time; a.nodded = true; } continue; }
    if (tier !== 'speak' || e.cb?.sevDone > 0) continue;   // no friendly word from somebody you hit or grabbed
    a.spokeAt = G.time; G.barkAt = G.time; a.dwell = 0; const pr = e.person, bk = commsData().billets?.[pr.billet]?.bark || {}, rank = G.player.rank - pr.rank, pool = sev >= 4 && bk.alert?.length ? bk.alert : (rank > 0 ? bk.greetHi : rank < 0 ? bk.greetLo : bk.greet) || bk.greet;
    const due = D?.loops.find(l => (l.state === 'due' || l.state === 'overdue') && l.room === pRoom), sir = rank > 0 ? (G.player.rank >= 4 ? 'sir' : RANK_SPOKEN[G.player.rank]) : '';
    const alarm = (['trouble', 'fix'].includes(D?.ep?.s.stage) || /^story_/.test(G.sim?.where(pr)?.activity || '')) && D?.ep?.talk(pr);   // a story's alarm, or their post in it: nobody says 'come in, take a seat' or 'atmosphere is nominal' in the middle of it
    const text = e.repairing ? `Mind the panel${sir ? ', ' + sir : ''}. I am on it.` : alarm ? alarm : due && T2ok(pr) ? `${due.label}: that one is due${sir ? ', ' + sir : ''}.` : pool?.length ? greetAt(pool[Math.floor(Math.random() * pool.length)], G.comms.clock.localHour(pr)) : voiceBark(pr, 'idle');   // T2: something about your situation, else a T1 greeting
    if (d <= 2.5) G.say(`${pr.short}: ${text}`, 'npc'); try { speak(pr, text, { gain: Math.max(0.25, Math.min(1, 1.2 - 0.35 * d)) }); } catch (er) { } return;
  }
}
const T2ok = (p) => !(p.tags || []).includes('habit:avoids-eye-contact');

// ---------------- run control ----------------
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

let DUTIES = { billets: {} };
async function loadDuties() { try { DUTIES = await (await fetch('./assets/data/duties.json')).json(); } catch (e) { console.warn('duties not loaded', e); } return DUTIES; }

// one finished run -> career counters + best deck + stats + the mode's top 10 (js/save.js); returns { rank }
function recordRun(extra) {
  if (G.mode !== 'nominal') return {};   // free roam keeps no score, a career has its own record
  const D = G.duty, sm = D ? D.summary() : null;
  const r = SAVE.recordRun({ mode: G.mode, ship: G.ship?.name, seed: G.runSeed, decks: Object.keys(G.visits || {}).length, time: D ? D.t : G.time, deaths: G.nomDeaths || 0,
    proper: sm?.stats.proper || 0, rushed: sm?.stats.rushed || 0, review: sm ? sm.score : null, ...extra });
  G.best = SAVE.best(); G.lastRank = r.rank; return r;
}
// The title's controls card.
const TITLE_KEYS = [['W A S D', 'move'], ['Shift', 'run'], ['E', 'use · talk · sit · open'], ['Q', 'quick wheel (hold)'], ['G', 'put down what you carry'], ['J', 'duty board'], ['Tab', 'ship status · M map'], ['P / Esc', 'pause · ? all keys']];
function titleKeys() { const el = document.querySelector('#title .keys'); if (!el) return; el.dataset.mode = G.mode; el.innerHTML = TITLE_KEYS.map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join(''); }
function titleBoard() { titleKeys(); let el = $('svtitle'); if (!el) { el = document.createElement('div'); el.id = 'svtitle'; $('best').after(el); } el.hidden = $('best').hidden = G.mode !== 'nominal'; if (G.mode === 'nominal') renderBoard(el, SAVE, G.mode); }
function newRun(opts = {}) {   // opts.hold: build everything but stay in phase 'loading' and return enter() (the loading screen's button calls it from a click, so pointer lock is allowed)
  sound.setAshore(false);
  if (G.mode === 'career' && !G.file) G.mode = 'nominal';   // a career always starts from a file (playFile); only the tools call this without one, and they get the plain watch
  try { if (G.ui?.frozen) G.ui.closeAll(); } catch { /* nothing open */ }   // a new shift starts with no radio, panel or wheel left open from the last one
  G.visits = {}; G.nomDeaths = 0; G.recorded = false; G.carry = null;   // empty hands: whatever was carried stayed on the last ship
  Object.assign(G, { hp: 100, maxHp: 100, stamina: 100, tribbles: 0, time: 0, runSeed: (G.mode === 'career' ? G.file.runSeed : null) ?? G.forceSeed ?? (G.mode === 'roam' ? G.roam?.seed : null) ?? Math.floor(Math.random() * 1e6) });   // G.forceSeed: tools/test.mjs seed-set smoke runs
  
  G.shipOrder = shuffle(SHIPS.map((_, i) => i));
  const F = G.mode === 'career' ? G.file : null, SN = F?.snap || null;   // a career: the file says which ship, crew and day, and where you were
  G.ship = F ? nominalShip(F.hull) : G.forceShip == null ? nominalShip(G.shipChoice) : SHIPS[G.forceShip ?? G.shipOrder[0]];   // Systems Nominal boards the ship picked on the title screen (USF Saint John or USF Fredericton, js/shippick.js); G.forceShip (tests, tools) still picks a province ship
  if (G.voyage && G.voyageHull !== G.ship.hull) G.voyage = null; G.voyageHull = G.ship.hull;   // each ship keeps its own voyage
  G.voyage = G.mode !== 'nominal' ? null : (G.testMode ? G.voyageTest : G.forceSeed == null) ? ((!G.voyageStale && G.voyage) || loadVoyage()) : null; G.voyageStale = false; const VS = F?.crewSeed ?? G.voyage?.seed ?? G.runSeed;   // a voyage keeps its crew and deck plan (seed VS); missions, events and the rest still vary by G.runSeed
  G.roster = makeComplement(G.ship, VS); const own = F ? putAboard(G.roster, F.character) : G.mode === 'roam' && G.roam?.kind === 'own' ? putAboard(G.roster, G.roam.character) : null; if (F) for (const id of F.gone) { const p = G.roster.people[id]; if (p && p !== own) { p.status = 'dead'; p.past = true; } } for (const p of G.roster.people) p.uniform = G.roster.uniformOf(p); G.portraits?.clear();   // portraits are cached by person id: a new crew needs new faces
  if (earlyCompile) queuePortraitPrograms();   // boarding: the faces' programs link on the GPU while the rest of newRun runs (see queuePortraitPrograms)
  { G.roleChoice = G.roleChoice || readRole(location.search, localStorage); const want = resolveRole(G.roleChoice, G.runSeed), inRoster = G.roster.people.some(p => p.billet === want && p.billet !== 'player');   // role choice (js/role.js): preferred billet, falls back to a random one when this hull has none
    const was = G.voyage?.player ? G.roster.people[G.voyage.player.id] : null;   // on a voyage you stay the same person, watch after watch
    G.player = own || (G.mode === 'roam' && G.roam?.id != null ? G.roster.people[G.roam.id] : null) || (was && was.billet === G.voyage.player.billet && was.billet !== 'player' ? was : pickBillet(G.roster, G.runSeed, inRoster ? want : null));
    if (G.voyage) { G.voyage.begin(G.player); G.voyage.dress(G.player); }
    G.player.isPlayer = true; { const last = G.mission; let m = pickMission(G.runSeed); for (let k = 1; k < 9 && m === last && G.forceSeed == null; k++) m = pickMission(G.runSeed + k); G.mission = SN?.mission ?? readMission(location.search) ?? (F && nextEpisode(F) ? 'quiet_watch' : m); }   /* not the same mission twice running; a day with a story to play is a quiet one */ G.role = { choice: G.roleChoice, billet: G.player.billet, mission: G.mission, miss: G.roleChoice !== 'random' && !inRoster }; }   // Systems Nominal: you are dealt (or pick) a billet; the old mode keeps a stable crew member whose voice speaks for you
  G.liftRnd = mulberry32((G.runSeed ^ 0x11f7a3) >>> 0);
  G.raidRed = false; G.dousing = G.cleared = null; G.shieldsCut = false; G.faultSaid = G.powerSaid = G.co2Said = G.lurchSaid = G.hazT = G.neglect = G.saidAt = null; if (G.smoke) G.smoke.sayT = -99; if (G.sayLog) G.sayLog.length = 0; /* the clock starts again at 0: a time kept from the last watch would mute its warning */ G.shipState = new ShipState(G.ship, G.runSeed); G.shipState.auto = false; for (const sy of SYSTEMS) G.shipState.repair(sy.id); /* Systems Nominal: nothing is broken when you start */ G.fx = G.shipState.effects(); G.shipState.on(onShipEvent); G.shipCore = new ShipCore({ shipState: G.shipState, mission: G.mission }); if (G.shipCore) { G.shipCore.space = new Space({ seed: G.runSeed }); G.shipCore.research = new Research(); G.shipCore.away = new AwayTeam({ seed: G.runSeed }); G.shipCore.traffic = new Traffic({ seed: G.runSeed, raids: !navigator.webdriver || new URLSearchParams(location.search).get('raids') === '1', shipName: G.ship.name.replace(/^USF /, ''), pace: runPace().T }); G.shipCore.traffic.sync(G.shipCore.space); G.shipCore.events = new ShipEvents({ seed: G.runSeed, enabled: !navigator.webdriver || new URLSearchParams(location.search).get('events') === '1', pace: runPace().T }); G.eventUrl = new URLSearchParams(location.search).get('event'); } G.shipCore?.on(onCoreEvent); shipCarryOver(); G.fx = shipFx();
  G.director = null;   // no pacing pressure in Systems Nominal
  G.comms?.destroy(); G.comms = createShipComms({ roster: G.roster, shipState: G.shipState, seed: VS, mission: G.mission, player: G.player, sound: { alertTone: (p) => { caption('alarm klaxon'); if (G.fx?.alert !== false) sound.alertTone(p); } }, G, onLighting: (on) => { if (world && (!on || G.fx?.alert !== false)) world.setAlert(on); }, urlAlert: new URLSearchParams(location.search).get('alert') });   // bridge comms + alerts: Systems Nominal only
  if (G.voyage && G.comms) G.comms.clock.start = { alpha: 0, beta: 8, gamma: 16 }[G.comms.clock.watchOf(G.player)] + 0.5;   // a voyage: you stand your own watch each ship day
  G.fixCycles.clear();   // the clock starts at 0 again: yesterday's wash is not still running
  if (F && G.comms) {   // you and your boss share a watch, or they would sleep while you work; an ordinary day begins with it
    const boss = bossOf(G.player), C = G.comms.clock; if (!SN && nextEpisode(F)) F.dayWatch = true;
    if (F.dayWatch && boss && C.watchOf(boss) !== 'beta') {   // a career with a story to tell is lived by day, so that a morning is a morning (beta is the day watch): your boss changes places with somebody of the same section
      const was = C.watchOf(boss), other = G.roster.people.filter(p => p !== boss && p !== G.player && p.dept === boss.dept && C.watchOf(p) === 'beta' && !['dead', 'corpse', 'evacuated'].includes(p.status)).sort((x, y) => Math.abs(x.rank - boss.rank) - Math.abs(y.rank - boss.rank) || x.id - y.id)[0]; if (other) other.watch = was; boss.watch = 'beta'; }
    if (boss) G.player.watch = C.watchOf(boss); C.start = SN ? SN.hour : { alpha: 0, beta: 8, gamma: 16 }[C.watchOf(G.player)] + 0.5; if (SN && G.comms.sim) G.comms.sim.started = true;   /* no second announcement of a mission under way */ }
  document.body.classList.toggle('nominal', true); P.torch = false; torch.visible = P.torch; if (beamCone) beamCone.visible = P.torch && CFG.quality === 'high';
  { const decks = genShip(G.ship, VS); G.plan = shipPlan(G.ship, VS, decks); G.shipDecks = decks.map((data, i) => ({ idx: i, data, used0: new Set(data.used), st: { sites: new Set(), explored: null } })); }
  G.sim = new CrewSim({ roster: G.roster, clock: G.comms.clock, plan: G.plan, data: commsData(), seed: G.runSeed, decks: G.ship.decks, lifts: G.shipDecks?.map(x => x.data.exit) }); if (G.sim) { G.sim.setPlayer(G.player); G.sim.holdBody = simHold; G.sim.on('depart', simDepart); G.helper = null; if (G.comms.sim) G.comms.sim.onAssist = sendHelp; for (const id of F?.gone || []) if (G.roster.people[id] !== G.player) G.sim.drop(G.roster.people[id]); }
  G.social = G.sim ? generateSocial(G.roster, { seed: VS, plan: G.plan, data: commsData(), clock: G.comms.clock, ship: G.ship }) : null; if (G.social) { const rs = G.roster.people; G.social.gone = (id) => ['dead', 'corpse'].includes(rs[id]?.status); G.sim.setSocial(G.social); } G.sim?.setBeds((G.plan.quarters || []).flatMap(s => { const d = G.shipDecks[s.deckNo - 1].data, r = d.rooms.find(r => r.type === 'quarters' && s.tx >= r.x && s.tx < r.x + r.w && s.ty >= r.y && s.ty < r.y + r.h); return r ? d.props.filter(p => /^(bunk|platform_bed)$/.test(p.kind) && p.tx >= r.x && p.tx < r.x + r.w && p.ty >= r.y && p.ty < r.y + r.h).map(() => s) : []; }));   // js/social.js: groups, friendships, rivalries (before setupDuty: seeds trust)
  setupDuty(); voyageStart(); if (SN) careerRestore(SN);
  hideScreens(); fade(0);
  loadDeck(SN ? Math.min(G.ship.decks, SN.deck + 1) : 1); if (SN) careerPlace(SN);
  const enter = () => {
    if (G.duty && !G.duty.roam && !navigator.webdriver && new URLSearchParams(location.search).get('brief') !== '0') { G.phase = 'briefing'; document.exitPointerLock?.(); G.hud2.showBriefing(makeBriefing(G.player, G.roster, G.mission, DUTIES, MISSIONS), () => { G.phase = 'play'; requestLock(); }); briefNotes(G.hud2, G.social, G.player); return; }
    if (F) { careerEnter(SN); return; }
    requestLock();
    G.phase = 'play'; if (G.duty?.roam) later(() => G.say(`You are ${G.player.full || G.player.short}, ${G.player.title}. Nothing is asked of you. [J] shows work you can pick up.`, 'comp', { icon: 'person', short: `You are ${G.player.short}` }), 1500);
  };
  if (opts.hold) { G.phase = 'loading'; return enter; }
  enter();
}
// Compile the deck's shader programs for the target the world is really drawn into. On High that is the post chain's linear HalfFloat buffer, not the canvas, and
// three.js keys programs on the output colour space and tone mapping, so compiling against the canvas (as this used to) built a second, never-used set of ~30
// programs while the real ones were still compiled on the first frame, and anything off screen then compiled mid-play when it first came into view.
function prewarmPrograms() {
  const prev = renderer.getRenderTarget(), tgt = CFG.quality === 'high' && post?.composer ? post.composer.readBuffer : lowTarget();
  if (world && !world.guide) world.setGuide(null);   // built now, so the first pinned route compiles nothing mid-walk
  renderer.setRenderTarget(tgt);
  try { renderer.compile(scene, camera); renderer.compile(vmScene, vmCam); } finally { renderer.setRenderTarget(prev); }
}
// Draw everything once, now, into every buffer the world is really drawn into, at one pixel. renderer.compile() only builds programs: textures, geometry buffers
// and (on ANGLE D3D11 / Metal / Vulkan and many GL drivers) the per-program, per-target pipeline are only set up at an object's first real draw, so the first
// frame on a new deck did ~50 of them (and the next frame ~50 more: the post chain alternates its two buffers every frame, compile warmed one) plus everything
// off screen as it came into view (tools/decktime.mjs "first draws"). Frustum culling off, scissored to one pixel (raster is nothing; the frame's own
// RenderPass clears the buffers), no shadow-map pass (its handful of depth programs are drawn on every deck). Crowd culling (perfcull.js) is not applied here.
// skip: objects already drawn this way (the next deck's world, warmed during the lift ride: preDeckWarm) are hidden, only what is new is drawn.
// GTAO (opt-in, rung 0 only): its normal/depth pass draws every object again with a MeshNormalMaterial override (own programs per skinned / instanced /
// morphed variant) and its AO / denoise / blend quads are programs of their own; draw the whole pass once, scissored to one pixel, with the rest of warmDraws.
function warmAO(C) {
  const ao = post.ao, tg = [ao.normalRenderTarget, ao.gtaoRenderTarget, ao.pdRenderTarget, C.renderTarget1, C.renderTarget2].filter(Boolean), keep = tg.map(t => [t.scissor.clone(), t.scissorTest]);
  for (const t of tg) { t.scissor.set(0, 0, 1, 1); t.scissorTest = true; }
  try { ao.render(renderer, C.renderTarget2, C.renderTarget1); } finally { tg.forEach((t, i) => { t.scissor.copy(keep[i][0]); t.scissorTest = keep[i][1]; }); }
}
function warmDraws(skip = null) {
  const R = renderer, C = CFG.quality === 'high' ? post?.composer : null, tgts = C?.renderTarget1 ? [C.renderTarget1, C.renderTarget2] : [lowTarget()];
  const culled = [], hid = [], off = (o) => { if (skip && o.visible && !o.children.length && skip.has(o)) { o.visible = false; hid.push(o); } if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } };
  const shown = [], one = [];   // the live guide (World.setGuide) is empty and hidden until a route is pinned: show it for these draws only
  scene.traverse(o => { if (!o.userData.warm) return; if (!o.visible) { o.visible = true; shown.push(o); } if (o.isInstancedMesh && !o.count) { o.count = 1; one.push(o); } });
  scene.traverse(off); vmScene.traverse(off);
  const prev = R.getRenderTarget(), sm = R.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate, ac = R.autoClear, sc = R.getScissor(new THREE.Vector4()), st = R.getScissorTest();
  sm.autoUpdate = false; sm.needsUpdate = false;
  try {
    for (const t of tgts) {
      const ts = t && t.scissor.clone(), tt = t && t.scissorTest;
      if (t) { t.scissor.set(0, 0, 1, 1); t.scissorTest = true; } R.setRenderTarget(t); if (!t) { R.setScissor(0, 0, 1, 1); R.setScissorTest(true); }
      try { R.autoClear = true; R.render(scene, camera); R.autoClear = false; R.clearDepth(); R.render(vmScene, vmCam); }
      finally { if (t) { t.scissor.copy(ts); t.scissorTest = tt; } }
    }
    if (C && post.ao?.enabled) warmAO(C);
  } finally {
    for (const o of culled) o.frustumCulled = true; for (const o of hid) o.visible = true; for (const o of shown) o.visible = false; for (const o of one) o.count = 0;
    R.autoClear = ac; sm.autoUpdate = au; sm.needsUpdate = nu; R.setRenderTarget(prev); R.setScissor(sc); R.setScissorTest(st);
  }
}
// ---- the next deck built during the lift ride (Systems Nominal). The arrival frame used to do it all: loadDeck's World build (~0.2-0.5 s CPU here) and
// deckPrograms' warm-up of every object into both post buffers (uploads + first draws). Now each ride frame does one piece: the World is built ~8 ms at a
// time (World.buildStep: the stages read the deck's data and their own seeded generators, so it is the same world as one built at arrival), then it is
// swapped into the scene for a synchronous moment on two frames, to compile its programs, then to warm-draw it (never presented: the frame's render comes after the
// swap back). At arrival loadDeck takes it (takePreDeck: any stage left is finished there) and deckPrograms only warm-draws what is new (bodies, items, car).
// Everything else loadDeck does (bodies from the sim, haul, cards, sounds, the rider) still happens at arrival, in the same order.
const PRE_DECK_MS = 8;   // World build per ride frame (it pauses at the next yield after this: one prop, or one block of walls / floors)
let preDeck = null, preWarmed = null;   // { data, world, warm: WeakSet of objects drawn by preDeckWarm | null }; preWarmed: the set, for the next deckPrograms
const geoSet = (g) => { const s = new Set(); g.traverse(o => { if (o.geometry) s.add(o.geometry); }); return s; };
function dropPreDeck() { if (preDeck) { try { dropExtras(preDeck.extras); giDispose(preDeck.world); preDeck.world.dispose(); } catch (e) { } } preDeck = null; }
function takePreDeck(data) {
  const p = preDeck; preDeck = null; if (!p) return null;
  if (!data || p.data !== data) { dropExtras(p.extras); giDispose(p.world); p.world.dispose(); return null; }
  while (p.world.buildStep()); preWarmed = p.warm; preExtras = p.extras; G.preDecks = (G.preDecks || 0) + 1; G.onPreDeck?.(p.world, data); return p.world;   // onPreDeck: test hook (lift-riders compares it with a world built at arrival)
}
function preDeckStep(L) {
  if (L.preFail || !G.shipDecks || !world) return; const SD = G.shipDecks[L.to]; if (!SD) return;
  try {
    if (preDeck && preDeck.data !== SD.data) dropPreDeck();
    if (!preDeck) { const d = SD.data; d.flooded = false; d.visit = 1; d.loopRun = null; d.emptyRuns = null;   // what loadDeck sets on a Systems Nominal deck before its World
      preDeck = { data: d, world: new World(d, G.ship, { staged: true }), warm: null, warmed: 0 }; return; }
    if (preDeck.world.buildStep(PRE_DECK_MS)) return;
    if (giStep(preDeck.world, TS, PRE_DECK_MS)) return;   // then its GI bake (js/gi.js), same budget per frame
    if (!TEST_MODE && preDeckExtras(preDeck)) return;   // then stand-ins for what loadDeck adds at arrival (medical hologram, parked carts), same budget
    if (!TEST_MODE && preDeck.warmed < 2) preDeckWarm(preDeck.warmed++);   // one frame compiles its programs, the next draws it
  } catch (e) { console.warn('pre-deck', e.message); dropPreDeck(); L.preFail = true; }
}
function preDeckWarm(k) {   // k 0: compile the programs, 1: draw it into both post buffers (warmDraws) and remember what was drawn
  const p = preDeck, w = p.world, old = world.group, i = scene.children.indexOf(old); if (i < 0) return;
  w.setFancy(CFG.quality === 'high'); if (!w.guide) w.setGuide(null);
  scene.children[i] = w.group; w.group.parent = scene; old.parent = null;   // in place (same child order, no add/remove events), the same light count as at arrival
  const ex = p.extras?.group; if (ex) w.group.add(ex);   // the arrival stand-ins ride along in the world's group for both frames (no lights in them)
  try { if (k === 0) prewarmPrograms(); else { warmDraws(); const warm = new WeakSet(); w.group.traverseVisible((o) => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) warm.add(o); }); p.warm = warm; } }
  finally { if (ex) w.group.remove(ex); scene.children[i] = old; old.parent = scene; w.group.parent = null; }
}
// What loadDeck adds at arrival besides the World has programs of its own too. tools/decktime.mjs (seed 11, ship 0) found two: the sickbay's medical
// hologram (makeMedHolo: one holo ShaderMaterial on a body whose meshes have 15 / 12 / 4 / 1 / 0 morph targets = 5 programs, 5 on the first arrival at deck 3)
// and the parked carts (js/haul.js park: a MeshStandardMaterial variant of their crates, 1 program on the arrival at deck 5). Crew bodies were checked
// too (a stand-in per body kind + outfit + uniform): every one of them was already compiled, so they are not built (they cost ~300 ms in the draw frame).
// During the ride, after the GI bake, those stand-ins are built (only when the deck has a sickbay / cargo-type room) and ride along in preDeckWarm's compile
// and draw frames, so arrival finds the programs compiled and drawn into both post buffers. They are never shown and are dropped after the arrival's
// deckPrograms (as dropBody: skeletons released, materials not disposed, so the programs stay cached for the real ones). Built on a private random
// stream: three.js draws Math.random for every uuid, and the page's stream (seeded by the test tools) must not shift. Not in TEST_MODE (no warm-up there).
let preExtras = null;   // the stand-ins of the deck just arrived at, released after its deckPrograms
const ownRand = (fn) => { const R = Math.random; let s = 0x2f6b1d; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = R; } };
function preDeckExtras(p) {   // true while stand-ins are left to build (PRE_DECK_MS per ride frame, at least one)
  if (!p.extras) {
    const todo = [], rooms = new Set((p.data.rooms || []).map(r => r.type));
    if (rooms.has('sickbay') && (!G.fx || G.fx.emh)) todo.push(() => { const m = makeMedHolo(); if (m) m.userData.preExtra = true; return m; });   // loadDeck's EMH
    if (['cargo', 'stores', 'shuttlebay'].some(t => rooms.has(t))) for (const kind of ['cargo', 'tool']) for (const loaded of [true, false]) todo.push(() => makeCart(kind, loaded));   // Haul.park
    p.extras = { group: new THREE.Group(), todo }; p.extras.group.name = 'arrival-standins'; return true;
  }
  const x = p.extras, end = performance.now() + PRE_DECK_MS;
  while (x.todo.length) { const m = ownRand(x.todo.shift()); if (m) x.group.add(m); if (performance.now() >= end) break; }
  return x.todo.length > 0;
}
function dropExtras(x) { if (!x) return; for (const m of x.group.children.slice()) { x.group.remove(m); if (m.userData.preExtra) releaseHuman(m); } }
// resolves once the GPU has finished everything queued so far (a WebGL2 fence polled between tasks: never blocks the main thread); at most `capMs`
function gpuIdle(capMs = 30000) {
  const gl = renderer.getContext(); if (!gl.fenceSync) return Promise.resolve(); const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const t0 = performance.now();
  return new Promise((res) => { const poll = () => { const r = sync ? gl.clientWaitSync(sync, 0, 0) : gl.WAIT_FAILED; if (r !== gl.TIMEOUT_EXPIRED || performance.now() - t0 > capMs) { if (sync) gl.deleteSync(sync); res(); } else setTimeout(poll, 16); }; poll(); });
}
// a deck changed mid-run (lift, ladder well, next deck): queue the new deck's programs in one go, so the driver compiles them together (in parallel where it has
// KHR_parallel_shader_compile) instead of one stall per material as each first comes into view while walking the deck
function deckPrograms() { const skip = preWarmed; preWarmed = null; if (!TEST_MODE) try { prewarmPrograms(); warmDraws(skip); G.talk?.warmDof?.(); } catch (e) { console.warn('compile', e.message); } dropExtras(preExtras); preExtras = null; }   // + the conversation's depth-of-field pass in both post buffers (js/talk.js warmDof)
// Begin / retry: loading screen -> build the run (ship, crew, systems, deck 1: the heavy synchronous part) -> compile shaders -> render every crew portrait (so the radio, duty board and
// wheel never render heads mid-play) -> an "Enter the ship" button (a click, so pointer lock is allowed). Nothing plays until all of it is done.
// earlyCompile: set by startRun around newRun. loadDeck then queues the first deck's programs (prewarmPrograms) as soon as its World is in the scene and the
// fog / lights are set, instead of after newRun returns. compileShader / linkProgram only queue work for the GPU process (nothing waits on them until a
// program is first used), so the GPU links the world's ~60 programs while the main thread is still busy with the rest of loadDeck and newRun (bodies from
// the sim, haul, kit, ...); it used to sit idle through all of newRun and then link everything while the portraits waited on it (tools/loadtime.mjs).
// The later prewarmPrograms in startRun only adds what loadDeck put in after (crew bodies, items, the car): the same programs as before, in the same keys.
let earlyCompile = false;
// The crew portraits (js/portraits.js) draw in a scene of their own (four lights), so their body programs are not the world's: the first face of each kind
// used to wait (getProgramInfoLog at first use) for its programs to link, behind everything else queued on the GPU. As soon as the roster exists (newRun),
// one stand-in per body kind is built (makeHuman with the portrait's own options, on a private random stream) and compiled into the
// portrait scene for the atlas target (renderer.compile only: no draw, nothing waits), so the GPU process links them while the main thread generates the
// ship. The stand-ins hold the programs until the faces are drawn (portraits keeps one material per program alive itself), then their materials are
// disposed: a program no face used is released again (the programs count does not rise).
// (Seed 11 ship 0, all 91 crew: every face compiles to the same 11 programs whatever its body kind, rank, uniform or department, so a stand-in per body
// kind is already more than needed; it costs ~1-2 ms of CPU each.)
let ptPre = null;
function queuePortraitPrograms() {
  const PT = G.portraits; ptPre = null; if (TEST_MODE || !PT || !G.menus || !G.roster) return;
  try {
    PT._setup(); if (!PT.scene || !PT.atlas || !PT.cam) return;
    const grp = new THREE.Group(), seen = new Set();
    ownRand(() => { for (const p of G.roster.people) { const k = p.body; if (seen.has(k)) continue; seen.add(k); const g = makeHuman({ person: p, kind: p.body, rank: p.rank, uniform: p.uniform, shadow: false }); if (g) grp.add(g); } });
    const R = renderer, prev = R.getRenderTarget(); PT.scene.add(grp); R.setRenderTarget(PT.atlas);
    try { R.compile(PT.scene, PT.cam); } finally { R.setRenderTarget(prev); PT.scene.remove(grp); }
    ptPre = grp;
  } catch (e) { console.warn('portrait programs', e.message); }
}
function dropPortraitPrograms() {
  const g = ptPre; ptPre = null; if (!g) return; const kept = new Set(G.portraits?.kept?.values() || []), done = new Set();   // never a material a face kept (or a shared one)
  for (const h of g.children) { releaseHuman(h); h.traverse(o => { for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) if (m.dispose && !m.userData?.shared && !kept.has(m) && !done.has(m)) { done.add(m); m.dispose(); } }); }
}
let runLoading = false, runRetries = 0; const PORTRAIT_CAP_MS = 4000;   // and no longer than this in all: on a slow phone every face took most of the wait (the rest are drawn during play, js/menus.js warmPortraits)
const PORTRAIT_BATCH_MS = 120;   // crew portraits rendered per paint during boarding: keeps the bar and the face card moving several times a second
async function startRun() {
  if (runLoading || G.phase === 'loading') return; runLoading = true;
  try {
    document.exitPointerLock?.(); Loading.show('Boarding', loadTip()); Loading.set(0.03, 'Preparing…'); await paint(); if (baked) await baked;
    // Begin pressed before the title-screen uniform prewarm (js/actors.js prewarmOutfits) finished: it is no longer waited for here (that wait was ~0.7-0.9 s
    // of boarding when Begin is pressed at once, tools/loadtime.mjs). Its jobs keep running one per task (own random stream) between the awaits below, mostly while
    // the main thread waits on the GPU for the portraits; an outfit newRun needs before its job ran is built there (wearart.js caches it per body kind).
    Loading.set(0.08, 'Generating the ship, crew and first deck…'); await paint();
    mark('run:start'); earlyCompile = true; let enter; try { enter = newRun({ hold: true }); } finally { earlyCompile = false; } mark('run:newRun');   // the heavy part: blocks for a moment, the overlay keeps its CSS motion
    Loading.set(0.5, 'Compiling shaders…'); await paint();
    // what the crew bring into view later: loaded carts and things in hand. Three of their programs were first built mid-play. Drawn once with the rest below, then taken out
    let props = null; if (!TEST_MODE && world) try { props = new THREE.Group(); props.name = 'carried-standins'; ownRand(() => { for (const k of Object.keys(CARTS)) props.add(makeCart(k, true)); for (const k of ITEM_KINDS) { const m = buildItem(k); if (m) props.add(m); } }); mark('run:props'); scene.add(props); let lit = 0; props.traverse(o => { if (o.isLight) lit++; }); if (lit) scene.remove(props); } catch (e) { console.warn('stand-ins', e.message); }
    try { world && prewarmPrograms(); } catch (e) { console.warn('compile', e.message); } mark('run:compile');
    // the post passes (and the conversation's depth of field) first, in both buffer orders: they draw onto the canvas, and presenting the canvas waits for all the GPU
    // work queued before it, so this goes before the big warm-up below (when it went after, the main thread sat ~7 s in that wait, headless). The world is skipped here
    // (warmDraws draws it) unless the torch is on: its shadow-map pass, left out of warmDraws, is then drawn in this frame.
    if (!TEST_MODE) { try { G.talk?.warm?.({ world: !world || torch.visible }); } catch (e) { console.warn('talk warm', e.message); } } mark('run:talkWarm');
    if (G.menus && !TEST_MODE) {
      const list = G.menus.portraitOrder(), n = list.length;
      // in time-boxed batches, one paint per batch: a paint per face waits for a whole display frame each (91 faces >= 1.5 s at 60 Hz) while a face itself is a few ms
      // once the first world frame is done. Each batch is one atlas and one GPU readback (Portraits.renderManyAsync). The last face of each batch fades in over the previous one.
      // Two batches in flight: batch k+1 is drawn (CPU: build the body, submit the draw) while batch k's pixels are still on their way back, so the main thread
      // is not idle while the GPU works through the compile above and the previous faces.
      const pt0 = performance.now(), spent = () => performance.now() - pt0; let got = 0, prev = null; const show = (done) => { got += done.length; const shown = done.filter(d => d.url).pop(); Loading.set(0.58 + 0.4 * Math.min(1, Math.max(got / n, spent() / PORTRAIT_CAP_MS)), `Crew portraits ${Math.min(got, n)} / ${n}`); if (shown) Loading.crew(shown.url, shown.p.short || shown.p.full, shown.p.title); };
      for (let i = 0; i < n && spent() < PORTRAIT_CAP_MS;) {
        const b = G.portraits.renderManyAsync(list.slice(i), PORTRAIT_BATCH_MS); i += Math.max(1, b.n);
        if (prev) show(await prev); prev = b.done; await paint();
      }
      if (prev) show(await prev);
    }
    dropPortraitPrograms(); mark('run:portraits');
    if (!TEST_MODE) try { primeVerbs(sound.lite); } catch (e) { console.warn('reverbs', e.message); }
    if (!TEST_MODE) await G.hands.warm(renderer); mark('run:hands');   // the close-ups the title screen did not get to (none, unless Begin was pressed at once)
    // every object's first draw into both post buffers (warmDraws: no canvas, so nothing waits on it here): the first play frames after Enter did ~70 of them
    // (tools/loadtime.mjs enterFrames). Queued last, so the faces above are not stuck behind it; the GPU works through it while the player reads the button,
    // and a click before it is done keeps the overlay up ("Almost ready…") until a fence says the GPU is idle, instead of a frozen first frame.
    let idle = null; if (!TEST_MODE && world) { try { warmDraws(); idle = gpuIdle().then(() => mark('run:gpuIdle')); } catch (e) { console.warn('warm draws', e.message); } } if (props) scene.remove(props); mark('run:warmDraws');
    Loading.set(0.99, 'Almost ready…'); await paint();
    mark('run:ready'); runRetries = 0; Loading.ready('Enter the ship', enter, idle ? { until: idle, onPress: requestLock } : undefined);
  } catch (e) {
    console.error('startRun failed', e); G.phase = 'title';
    if (runRetries++ < 2) { Loading.set(0.03, 'Retrying…'); setTimeout(startRun, 400); }   // a first press that fails (a context hiccup / shader link on some GPUs) retries by itself instead of dropping back to the title
    else { runRetries = 0; Loading.hide(true); showScreen('title'); }
  }
  finally { runLoading = false; }
}

let lockAt = 0;
function requestLock() {
  sound.init();
  try { const r = canvas.requestPointerLock?.(); if (r && r.catch) r.catch(() => { }); } catch (e) { }
}
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas; if (locked) lockAt = performance.now();   // the click that captured the mouse must not also throw a punch
  const why = G.menus ? G.menus.UI.onLockChange(locked, G.phase) : (!locked && G.phase === 'play' ? 'pause' : 'ignore');   // js/ui-mode.js: our own unlocks (menus) never pause
  if (why === 'pause' && !(G.menuPause)) { G.phase = 'paused'; G.scriptPaused = false; showScreen('pause'); } else if (why === 'pause') G.menus?.UI.onLockError();
});




// sound captions (accessibility): a short bracketed line with a direction arrow relative to where you face; throttled per text
let capLast = {};
function caption(text, x, z) {
  if (!CFG.caps) return; const now = performance.now(); if (now - (capLast[text] || 0) < 1800) return; capLast[text] = now;
  let dir = ''; if (x !== undefined) { const a = Math.atan2(-(x - P.x), -(z - P.z)) - P.yaw, d = Math.atan2(Math.sin(a), Math.cos(a)); dir = Math.abs(d) < 0.6 ? ' ↑' : Math.abs(d) > 2.5 ? ' ↓' : d > 0 ? ' ←' : ' →'; if (Math.hypot(x - P.x, z - P.z) > 18) dir += ' (far)'; }
  const el = $('caps'); if (!el) return; const li = document.createElement('div'); li.textContent = `[${text}]${dir}`; el.appendChild(li); while (el.children.length > 3) el.firstChild.remove(); setTimeout(() => li.remove(), 2800);
}
G.caption = caption; sound.onCaption = caption;   // sounds with a caption go through the same setting

// ---------------- input ----------------
addEventListener('keydown', (e) => {
  if (e.code === 'Tab' && !['briefing', 'nomend', 'nomdead', 'title', 'paused'].includes(G.phase)) { e.preventDefault(); if (!e.repeat && G.phase === 'play') showStatus(true); }   // on a card Tab goes through its buttons
  if (!e.repeat) { if (e.code === 'Space') pressed.jump = true; if (e.code === 'KeyC' || e.code === 'ControlLeft') pressed.crouch = true; }
  keys[e.code] = true;
  if (G.phase === 'select') { const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code); if (m && +m[1] >= 1 && +m[1] <= G.ship.decks) chooseDeck(+m[1] - 1); else if (e.code === 'Enter' && G.nav?.rideTarget?.() != null && G.nav.rideTarget() !== G.shipDeck) chooseDeck(G.nav.rideTarget()); else if (e.code === 'Escape' || e.code === 'KeyE') closeLiftPanel(); }
  if (G.phase === 'play') {
    if (e.code === 'KeyF') { P.torch = !P.torch; torch.visible = P.torch; if (beamCone) beamCone.visible = P.torch && CFG.quality === 'high'; sound.flick(); }
    if (e.code === 'KeyG' && G.carry && !G.haul?.putDown()) { G.say(`You put the ${lowFirst(plainName(G.carry.name))} down.`); G.carry = null; }   // onto a cart / surface in js/haul.js
    if (e.code === 'KeyR') G.haul?.takeFromCart();
    if (e.code === 'KeyV' && G.kit) { if (e.shiftKey && G.kit.inst) { const st = G.kit.cycleSetting(); if (st) G.say(`Setting: ${st}`); } else G.kit.cycle(); }   // handhelds: V switch (Shift+V phaser setting), X use, T throw
    if (e.code === 'KeyX' && G.kit) G.kit.useJob();
    if (e.code === 'KeyT' && G.kit) G.kit.throwIt();
    if (e.code === 'KeyU' && G.away && !e.repeat) { if (G.away.trip.by === 'shuttle') G.say('Walk back to the shuttle to leave.', 'warn'); else endAway(); }   // away site: beam up from anywhere
    if (e.code === 'KeyM') { mapOn = !mapOn; $('minimap').style.display = mapOn ? '' : 'none'; }
    if (e.code === 'KeyE') { interact(); }
  }
  if ((e.code === 'Enter') && G.phase === 'title') { if (G.who?.isOpen) G.who.begin(); else if (G.files?.isOpen) { /* the button in focus takes it */ } else if ($('title').classList.contains('show') && !e.target.closest?.('button, a, select, input')) { e.preventDefault(); begin(); } }   // a button in focus takes its own Enter; and this Enter must not also press the button the next screen puts in focus
  if ((e.code === 'Space' || e.code.startsWith('Arrow')) && !(G.phase !== 'play' && e.target.closest?.('#bd-end.show'))) e.preventDefault();   // on a card they press the button in focus and scroll the text
});
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'Tab') showStatus(false); });
addEventListener('mousemove', (e) => {
  if (G.phase === 'play' && G.menus?.mouse(e)) return;   // a held wheel takes the deltas; any open menu freezes the look
  if (!locked || (G.phase !== 'play' && G.phase !== 'ride')) return;
  P.yaw -= e.movementX * 0.0022 * CFG.sens; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - e.movementY * 0.0022 * CFG.sens));
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousedown', (e) => { if (e.target.closest?.('.ui-layer') || (G.phase === 'play' && (G.menuPause || G.panels?.open || G.stowUI?.open))) return; if (G.phase === 'play' && locked && e.button === 2) { if (!(G.combat?.secondary(true))) fireGrapple(); } else if (G.phase === 'play' && locked && e.button === 0) { if (performance.now() - lockAt > 400) fire(); } else if (G.phase === 'paused' && !e.target.closest('.settings, .noresume')) resumeGame(); else if (G.phase === 'play' && !locked && !e.target.closest('#liftui')) requestLock(); });
G.phone = mountPhone({ G, CFG, sound, touch: touchWanted(new URLSearchParams(location.search).get('touch'), window.matchMedia?.('(pointer: coarse)').matches), save: saveCfg });
function resumeGame() { hideScreens(); G.phase = 'play'; if (!G.hands?.open) requestLock(); }   // back to a job in progress: the cursor stays free
$('sens').oninput = (e) => { CFG.sens = +e.target.value; saveCfg(); };
$('vol').oninput = (e) => { CFG.vol = +e.target.value; sound.setVolume(CFG.vol); saveCfg(); };
for (const [id, k] of MIX_UI) { const el = $(id); if (!el) continue; el.value = CFG[k] ?? MIX_DEF[k]; el.oninput = (e) => { CFG[k] = +e.target.value; sound.setMix(mixOf(CFG)); saveCfg(); }; }   // the mixer: effects, ambience, music, voices
$('qsel').onchange = (e) => setQuality(e.target.value);
{ const cp = $('capson'), cb = $('cbmode'); document.body.classList.toggle('cb', !!CFG.cb); setMapPalette(!!CFG.cb);
  if (cp) { cp.checked = !!CFG.caps; cp.onchange = (e) => { CFG.caps = e.target.checked; saveCfg(); }; }
  if (cb) { cb.checked = !!CFG.cb; cb.onchange = (e) => { CFG.cb = e.target.checked; document.body.classList.toggle('cb', CFG.cb); setMapPalette(CFG.cb); saveCfg(); }; } }
post.setCalm(CFG.calm); post.setAO(CFG.ao); post.setLook(CFG.look); document.body.classList.toggle('lc-refined', CFG.look !== 'classic');
{ const lk = $('looksel'); if (lk) { lk.value = CFG.look === 'classic' ? 'classic' : 'celtv'; lk.onchange = (e) => { CFG.look = e.target.value; post.setLook(CFG.look); document.body.classList.toggle('lc-refined', CFG.look !== 'classic'); saveCfg(); }; } }   // art style (js/fx.js FinalPass look)
{ const jr = $('jgreset'); if (jr) jr.onclick = () => { G.jobgame?.store.reset(); jr.textContent = 'Tool instructions will show again'; }; }   // js/jobgame-ui.js: forget which tools were explained (CFG.learned)
{ const ao = $('aoon'); if (ao) { ao.checked = !!CFG.ao; ao.onchange = (e) => { CFG.ao = e.target.checked; post.setAO(CFG.ao); saveCfg(); }; } }   // optional GTAO (High only, ladder rung 0: js/fx.js, js/perfgov.js)
const SHARE_URL = 'https://joshfryart.github.io/Federation-Backrooms/';
const sysRM = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function a11y() { const r = applyA11y(document, CFG, sysRM()); G.reduceMotion = r.rm; if ($('tssel')) $('tssel').value = String(r.ts); if ($('rmon')) $('rmon').checked = r.rm; return r; }
{ a11y(); const ts = $('tssel'), rm = $('rmon'), cr = $('coachreset');
  if (ts) ts.onchange = (e) => { CFG.ts = textScale(e.target.value); a11y(); saveCfg(); };
  if (rm) rm.onchange = (e) => { CFG.rm = e.target.checked; a11y(); saveCfg(); };
  if (cr) cr.onclick = () => { askTraining(); cr.textContent = 'Training plays next shift'; }; }
{ const set = document.querySelector('#pause .settings'), home = set?.parentNode;   // one settings block: the title's Options screen borrows it from the pause menu
  $('optbtn').onclick = () => { if (set) $('optslot').appendChild(set); showScreen('options'); $('optback').focus({ preventScroll: true }); $('options').scrollTop = 0; };
  $('optback').onclick = () => { if (set && home) home.appendChild(set); showScreen('title'); $('optbtn').focus(); }; }
$('sharebtn').onclick = async () => { const m = $('sharemsg'), data = { title: 'Starfarers: The Backdecks', text: 'A free starship ship-life sim in your browser.', url: SHARE_URL };
  try { if (navigator.share) { await navigator.share(data); m.textContent = ''; } else { await navigator.clipboard.writeText(SHARE_URL); m.textContent = 'Link copied: ' + SHARE_URL; } }
  catch { m.textContent = 'Link: ' + SHARE_URL; } };
{ const cl = $('calm'); if (cl) { cl.checked = !!CFG.calm; cl.onchange = (e) => { CFG.calm = e.target.checked; post.setCalm?.(CFG.calm); saveCfg(); }; } }
$('vsel').onchange = (e) => { setVoiceMode(e.target.value); if (G.player) speak(G.player, 'Crew voice check.'); };
$('vsel').value = voiceMode(); if (touchWanted()) $('senslab').textContent = 'Look speed'; $('sens').value = CFG.sens; $('vol').value = CFG.vol; $('qsel').value = CFG.quality;
if (CFG.quality === 'low') setQuality('low');
else if (!TEST_MODE && touchWanted(new URLSearchParams(location.search).get('touch'), window.matchMedia?.('(pointer: coarse)').matches)) gov.startAt(2);   // phone / tablet: start at 70 % scale, climb if fast
$('resume').onmousedown = (e) => e.stopPropagation();
$('credbtn').onclick = () => showScreen('credits'); $('companybtn').onclick = (e) => { e.stopPropagation(); showCompany(); }; $('companyback').onclick = (e) => { e.stopPropagation(); showScreen('pause'); }; $('credback').onclick = () => showScreen('title');
$('begin').onclick = () => begin(); $('resume').onclick = resumeGame;
// the mode on the title screen: a career (js/career.js), which asks for a file first (js/files.js), or free roam (js/roam.js), which asks who you are (js/whoscreen.js)
const MODE_TEXT = { career: 'Start at the bottom, do your job, get to know the crew. Three files, saved at any moment.', nominal: 'One judged watch (tests).', roam: 'No set tasks and no end of watch. The crew run the ship, and you join in when you like.' };
const BEGIN_TEXT = { career: 'Choose a file', nominal: 'Begin shift', roam: 'Choose who you are' };
const TITLE_P = document.querySelector('#title p')?.textContent || '';
function setGameMode(m, keep = true) {
  G.mode = m === 'roam' ? 'roam' : m === 'nominal' && TEST_MODE ? 'nominal' : 'career'; const roam = G.mode === 'roam';   // an old 'nominal' choice opens the career now
  if (keep) try { localStorage.setItem('fb_mode', G.mode); } catch { /* private window */ }
  for (const b of document.querySelectorAll('#modesel button')) { const on = b.dataset.mode === G.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } $('modesum').textContent = MODE_TEXT[G.mode];
  for (const id of ['pacesel', 'pacesum', 'rolesel', 'rolesum']) $(id).hidden = G.mode !== 'nominal'; for (const id of ['shipsel', 'shipsum']) $(id).hidden = G.mode === 'career';   // a career picks its ship with its person
  if (!$('begin').disabled) $('begin').textContent = BEGIN_TEXT[G.mode]; { const p = document.querySelector('#title p'); if (p) p.textContent = roam ? 'Go aboard as anyone you like: someone from the crew, or a person you make yourself. Look around, talk, lend a hand, or do nothing at all. The ship carries on around you.' : TITLE_P; }
  titleBoard();
}
document.getElementById('modesel').addEventListener('click', (e) => { const m = e.target.closest('button')?.dataset.mode; if (m) setGameMode(m); });
G.who = mountWho({ renderer, storage: (() => { try { return localStorage; } catch { return null; } })(), brief: (p, r) => makeBriefing(p, r, pickMission(1), DUTIES, MISSIONS), onBack: () => showScreen('title'), onBegin: (r) => { G.roam = r; startRun(); },
  roster: ({ hull = null, seed: s0 = null } = {}) => { const seed = s0 ?? G.forceSeed ?? Math.floor(Math.random() * 1e6); return { seed, roster: makeComplement(hull ? nominalShip(hull) : G.forceShip == null ? nominalShip(G.shipChoice) : SHIPS[G.forceShip], seed) }; } });
G.files = mountFiles({ save: SAVE, onBack: () => showScreen('title'), onPlay: playFile, onNew: newFile, onDeath: afterDeath });
function begin() { if ($('begin').disabled || runLoading || G.phase === 'loading') return; const b = $('begin');
  if (baking && (G.mode === 'roam' || G.mode === 'career')) { b.disabled = true; bakeSay = () => { b.textContent = `One moment… ${Math.round(bakeDone * 100)}%`; }; bakeSay(); baked.then(() => { bakeSay = null; b.disabled = false; b.textContent = BEGIN_TEXT[G.mode]; if ($('title').classList.contains('show')) begin(); }); return; }   // both screens show bodies at once
  if (G.mode === 'roam') { showScreen('who'); G.who.open(); } else if (G.mode === 'career') openFiles(); else startRun(); }
$('savebtn').onclick = (e) => { e.stopPropagation(); $('savemsg').textContent = saveCareer() ? 'Saved. You can close the game now.' : G.fileStale ? staleWhy() : 'This browser does not let the game save. Use Export save below.'; };
$('leavebtn').onclick = (e) => { e.stopPropagation(); document.exitPointerLock?.(); G.sites?.cancel('left'); if (G.mode === 'career') { saveCareer(); toMenu(); openFiles(); } else toMenu(); };
G.setMode = setGameMode; { const q = new URLSearchParams(location.search).get('mode'); let sv = null; try { sv = localStorage.getItem('fb_mode'); } catch { /* private window */ } setGameMode(q || sv || (TEST_MODE ? 'nominal' : 'career'), false); }
G.pace = readPace(location.search, localStorage, navigator.webdriver); mountPaceControl(document, G.pace, (p) => { G.pace = p; savePace(p.id, localStorage); });
G.shipChoice = readShipChoice(location.search, localStorage); mountShipControl(document, G.shipChoice, (c) => { G.shipChoice = c; saveShipChoice(c, localStorage); }, { show: true });
G.roleChoice = readRole(location.search, localStorage); G.roleCtl = mountRoleControl(document, G.roleChoice, (c) => { G.roleChoice = c; saveRole(c, localStorage); }, DUTIES); loadDuties().then(d => G.roleCtl?.setDuties(d));   // title screen: shift length (js/pace.js)

// ---------------- actions ----------------
const _f = new THREE.Vector3();
function fire() {
  if (G.combat?.primary()) return;   // Systems Nominal: strike / swing the handheld / throw down a held person (js/grapple.js); a charged phaser falls through to the kit
  if (G.phase === 'play' && G.kit?.inst && G.kit.attack()) return;   // a handheld in hand: phaser shot or improvised swing (js/kit.js)
}

// the duty round or mission task you can do right here (right room and, when it names a station, standing at it): E does it properly, J/the wheel offer rushed/fake/skip
function dutyHint() { const k = dutyHere() || (G.askE ? null : earlyHere()); if (!k) return ''; const f = facedCrew(); if (f) return `${k.label || k.task}: ${jobSpot(k) ? 'turn to your station' : `look away from ${f.person?.short || 'the crew'}`} to start it`; return k.state === 'idle' || k.state === 'pending' ? `[E] ${k.label || k.task} (early)` : document.body.classList.contains('touch') ? `[E] ${k.label || k.task}` : `[E] ${k.label || k.task}   ·   [J] rush / skip…`; }
function dutyHere() {
  const D = G.duty; if (!D || !world) return null; const room = D.place.room;
  if (D.roam) return D.picked && !D.busy && D.picked.room === room && nearSpot(D.picked.spot, room) ? D.picked : null;
  const near = (spot) => nearSpot(spot, room);
  return D.loops.find(l => l.state === 'due' && l.room === room && near(l.spot)) || D.tasks.find(t => t.state === 'active' && t.room === room && near(t.spot)) || ledHere();
}
// where the guide has led you to a job ahead of its time you can start on it at once, as if it were due: no standing about until the clock says so
function ledHere() {
  const D = G.duty, pin = G.nav?.pin; if (!pin || (pin.kind !== 'duty' && pin.kind !== 'task')) return null; const it = D.loop(pin.id) || D.findTask(pin.id), room = D.place.room;
  if (!it || it.room !== room || !(it.task ? D.soon(it) : D.early(it))) return null; const s = jobSpot(it); return !s || nearSpot(s, room) ? it : null;
}
// a round that is nearly due, at your own station: E starts it only when E has nothing else to do there (sit down, talk, take, open)
function earlyHere() { const D = G.duty; if (!D || D.roam || !world) return null; const room = D.place.room; return D.loops.find(l => D.early(l) && l.room === room && !NO_STATION.includes(l.spot) && nearSpot(l.spot, room)) || null; }
// service ladder well (Systems Nominal): E at the ship's ladder in a dead-end corridor climbs down to the next deck, or up when you look up the ladder (or hold Shift); you arrive at that deck's own ladder well. Fades out and in over ~1.7 s.
const LADDER_UP = 0.22;   // look this far above level and the ladder means up
function ladderDir() {
  const well = (i) => !!G.shipDecks?.[i]?.data?.ladderWell, down = well(G.shipDeck + 1), up = well(G.shipDeck - 1), way = G.nav?.plan?.legs[0]?.to?.ladder ? G.nav.rideTarget() : null;
  if (up && down && way != null && way < G.shipDeck && P.pitch > -0.5) return -1;   // the guide sends you up this ladder (the lift is out): up, unless you look at your feet
  return up && (!down || P.pitch > LADDER_UP || keys.ShiftLeft || keys.ShiftRight) ? -1 : 1;
}
function ladderPrompt() {
  const d = ladderDir(), both = G.shipDeck > 0 && G.shipDecks?.[G.shipDeck + 1]?.data?.ladderWell && G.shipDecks?.[G.shipDeck - 1]?.data?.ladderWell;
  return d < 0 ? `[E] Climb up to Deck ${G.shipDeck}` : `[E] Climb down to Deck ${G.shipDeck + 2}${both ? ' (look up to go up)' : ''}`;
}
function wellLadder() {   // the service ladder in front of you, whether you look at its rungs, its foot or the hatch above it
  const w = world?.d.ladderWell, lp = lookedPropObj(); if (!w || (lp && lp.kind !== 'ship_ladder')) return null;
  const dx = (w[0] + 0.5) * 2.5 - P.x, dz = (w[1] + 0.5) * 2.5 - P.z, d = Math.hypot(dx, dz);
  return d < (lp ? 4.2 : 3) && (-Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz) / (d || 1) > 0.85 ? w : null;
}
function climbWell(dir) {
  if (G.phase !== 'play' || !G.ship) return false; const D = G.ship.decks; let to = G.shipDeck + dir; if (to < 0 || to >= D) { to = G.shipDeck - dir; if (to < 0 || to >= D) return false; }
  if (!G.shipDecks?.[to]?.data?.ladderWell) { G.say('The ladder ends at a sealed hatch.', 'warn'); sound.denied?.(); return true; }   // the far deck has no ladder well
  const down = to > G.shipDeck; G.phase = 'lift'; sound.clang(0.3); fade(1, 500);
  later(() => { loadDeck(to + 1); deckPrograms(); const w = world.d.ladderWell; if (w) { const [wx, wy, dx, dy] = w, [cx, cz] = world.center(wx + dx, wy + dy); P.x = cx; P.z = cz; P.vx = P.vz = 0; P.yaw = Math.atan2(dx, dy); P.pitch = 0; }
    G.phase = 'play'; fade(0, 500); G.say(`You climb ${down ? 'down' : 'up'} the service ladder to Deck ${to + 1}.`, 'good'); }, 700);
  return true;
}
G.climbWell = climbWell;
// a ship ladder up to a catwalk deck (tall rooms, js/rooms/_tall.js: lp.cw = the module's tile): a scripted 2.2 s mantle from the ladder to the deck's end
// nearest it (the same script as E at the module itself). Coming down: walk off the deck edge.
function climbCatwalkLadder(lp) {
  const [cx, cz] = world.center(lp.tx, lp.ty), [mx, mz] = world.center(lp.cw[0], lp.cw[1]), top = world.topAt(lp.cw[0], lp.cw[1]);
  if (!(top > 1) || Math.hypot(cx - P.x, cz - P.z) > 3.4) return false;
  const ux = Math.sign(cx - mx), uz = Math.sign(cz - mz);   // from the module toward the ladder
  P.mode = 'mantle'; P.grap = null; P.mant = { x0: P.x, z0: P.z, y0: P.y, x: mx + ux * 0.8, z: mz + uz * 0.8, top, dx: 0, dz: 0, t: 0, dur: 2.2, exit: 0, fast: false };
  G.say('You climb the ladder onto the catwalk.', 'good'); return true;
}
G.climbCatwalkLadder = climbCatwalkLadder;
/** the open breach within arm's reach: holding E there patches it, before anything else E could do */
function breachHere() { const B = G.breach; return B && !B.sealed && !G.away && B.deck === G.deck && Math.hypot(B.x - P.x, B.z - P.z) < 3.2 ? B : null; }
function interact() {
  { const x = wallExtinguisher(); if (x && !breachHere()) { takeExtinguisher(); return; } }   // before the fire itself: it is what puts it out
  if (breachHere() || (fireHere() && !inCarTile())) return;
  if (G.doing) { G.doing.stop(); return; }   // [E] Get up
  if (G.eatE && G.carry?.own) { eatCarried(); return; }
  if (G.away) { awayInteract(); return; }   // on an away site E only boards the shuttle / beams up at the landing spot
  if (G.sites?.press()) return;   // E at a work site wins (js/worksite-ui.js); holding E there does the work
  if (storyHere() && (G.duty.order?.kind === 'place' || !facedCrew())) { storyTouch(); return; }
  { const o = storyNear(); if (o) { nearTouch(o); return; } }
  const faced = facedCrew();
  if (G.phase === 'play' && !faced && G.sites?.near()) { G.say('Face the marked item, then hold [E].', 'warn'); return; }   // somebody beside the job is not who E means: only somebody you look straight at
  if (G.phase === 'play') { if (wellLadder() && climbWell(ladderDir())) return; }
  if (G.phase === 'play' && P.y < 0.5 && !P.mant && P.mode !== 'mantle') { const lp = lookedPropObj(); if (lp && lp.kind === 'ship_ladder' && lp.cw && climbCatwalkLadder(lp)) return; }   // E at a catwalk's ship ladder (tall rooms): up its rungs to the deck's end
  if (G.phase === 'play' && P.y < 0.5 && !P.mant && P.mode !== 'mantle') { const lp = lookedPropObj(), top = lp && lp.kind === 'catwalk' ? world.topAt(lp.tx, lp.ty) : 0;   // E at a catwalk module: climb the ladder rungs up onto its deck (a scripted 1.8 s mantle; step off an edge to come down)
    if (top > 1 && Math.hypot((lp.tx + 0.5) * 2.5 - P.x, (lp.ty + 0.5) * 2.5 - P.z) < 3.4) { P.mode = 'mantle'; P.grap = null; P.mant = { x0: P.x, z0: P.z, y0: P.y, x: (lp.tx + 0.5) * 2.5, z: (lp.ty + 0.5) * 2.5, top, dx: 0, dz: 0, t: 0, dur: 1.8, exit: 0, fast: false }; G.say('You climb onto the catwalk.', 'good'); return; } }
  { const rp = nearestRepair(); if (rp) { mendByHand(rp); return; } }
  if (G.phase === 'play' && !faced && !P.cart && !G.carry) { const du1 = dutyHere(); if (du1) { const r1 = goJob(du1); if (!r1.ok) G.say(r1.why, 'warn'); return; } }   // a due duty here beats grabbing a cart
  if (G.haul?.interact()) return;   // grab / let go of a cart, pick a put-down item back up
  if (G.combat?.interact()) return;   // the armory arms locker (draw a phaser) / someone knocked down or in a fight (js/grapple.js)
  if (G.phase === 'play' && !faced) { const du0 = dutyHere(); if (du0) { const r0 = goJob(du0); if (!r0.ok) G.say(r0.why, 'warn'); return; } }   // a duty due at this station wins over talking / taking / searching
  const near = personHere();
  if (near && near.kind === 'crew' && near.person && G.hud2) { if (G.talk && world) hemi.intensity = 1.9 * (0.03 + 0.97 * world.powerAmt);   /* the world freezes during the talk: never start it inside a flicker dip (intensity only, no program change) */ if (!G.talk?.begin(near)) talkMenu(near); return; }   // close-up conversation (js/talk.js); the list menu is the fallback
  if (!near && G.hud2) {
    const zz = sleeperHere(); if (zz) { G.say(`${zz.person.short} is asleep. Let them rest.`, 'comp'); return; }
    const lp = lookedPropObj(), st = lp && G.shipCore && stationFor(lp.kind, world.d.room[lp.ty]?.[lp.tx]);
    if (st && sitAt(lp, st)) return;   // a station: its control panel (js/panels.js)
    if (lp && (lp.kind === 'console' || lp.kind === 'servers')) { terminalMenu(); return; }
    const c = takeable(lp); if (c && world.takeClutter(c)) { G.carry = { name: c.name, real: c.real, item: classifyItem(c.name, c.real) }; sound.pickup(); G.say(`You take: ${plainName(c.name)}. [G] put it down`, 'good'); return; }
    const so = stowTarget(lp); if (so && G.stowUI.show(so)) { sound.pickup(); return; }   // a container: open it, see everything in it (js/stowage.js)
    if (useFixture(lp)) return;   // an everyday fitting: rest on a bunk, run the washer, cook a meal (js/fixtures.js)
  }
  if (near) {
    near.used = true; sound.pickup();
    if (near.kind === 'crew') { near.used = false; G.say(`${near.person?.short || 'Crewman'}: ${pick(DEPT_LINES[near.person?.dept] || DEPT_LINES.operations)}`, 'npc'); }
    else if (near.kind === 'emh' && !G.fx.emh) { G.say('The emitter crackles. No hologram. (Medical Hologram offline)', 'warn'); near.used = false; }
    else if (near.kind === 'emh') { G.say('Hologram: "Please describe your medical emergency. Or don\'t. I\'m a projection, not a mind-reader." (healed)', 'good'); G.hp = Math.min(G.maxHp, G.hp + 50); sound.heal(); }
    updateHUD(); return;
  }
  { const du = dutyHere(); if (du) { const r = goJob(du); if (!r.ok) G.say(r.why, 'warn'); return; } }   // a duty due at this station wins over searching a locker
  { const du = earlyHere(); if (du && !(world && Math.hypot(P.x - world.liftPos.x, P.z - world.liftPos.z) < 2.8)) { const r = goJob(du); if (!r.ok) G.say(r.why, 'warn'); return; } }
  // lift
  if (world && Math.hypot(P.x - world.liftPos.x, P.z - world.liftPos.z) < 2.8) {
    if (G.fx.liftLocked) { sound.denied(); G.say('The tubelift is out of order. Mend its controls, just outside the doors.', 'warn'); }
    else if (inCarTile()) openLiftPanel();
  }
}
// a container in reach: the floor prop under the crosshair (drawers, crate, shelving...) or the wall fixture you face
function stowTarget(lp = lookedPropObj()) {
  if (!G.stow || !world) return null; const room = (tx, ty) => world.d.room[ty]?.[tx] || 'corridor';
  if (lp && isStowProp(lp.kind) && Math.hypot((lp.tx + 0.5) * 2.5 - P.x, (lp.ty + 0.5) * 2.5 - P.z) < 3.4) return { key: Stowage.key(G.shipDeck, lp.tx, lp.ty, lp.kind), room: room(lp.tx, lp.ty), kind: lp.kind };
  const s = nearestFixture(); if (!s) return null; const [tx, ty] = world.tile(s.x, s.z);
  return { key: Stowage.key(G.shipDeck, Math.round(s.x * 4), Math.round(s.z * 4), s.kind), room: s.room || room(tx, ty), kind: s.kind };
}
// an everyday fitting under the crosshair that does something (js/fixtures.js)
function fixtureAt(lp = lookedPropObj()) { const f = lp && G.shipCore && fixtureFor(lp.kind); return f && Math.hypot((lp.tx + 0.5) * 2.5 - P.x, (lp.ty + 0.5) * 2.5 - P.z) < 3.4 ? f : null; }
G.fixCycles = new Map();
const fixtureCtx = {
  carry: () => G.carry, setCarry: (c) => { G.carry = c ? { ...c, item: classifyItem(c.name, c.real || c.name) } : null; },
  rest: (k) => { G.stamina = Math.max(0, Math.min(100, G.stamina + 100 * k)); }, say: (m, c) => G.say(m, c),
  cycles: G.fixCycles, t: () => G.time || 0, later: (s, fn) => later(fn, s * 1000), score: () => 1200 + Math.floor(Math.random() * 40) * 50,
};
function useFixture(lp = lookedPropObj()) {
  const f = fixtureAt(lp); if (!f) return false; const act = actFor(lp.kind), target = { x: (lp.tx + 0.5) * 2.5, z: (lp.ty + 0.5) * 2.5 };
  const run = () => { const r = f.run(fixtureCtx, world.d.room[lp.ty]?.[lp.tx] || 'corridor', `${G.shipDeck}:${lp.tx}:${lp.ty}`); if (r?.text) G.say(r.text, r.cls || 'comp'); updateHUD(); };
  if (act.hands && G.carry) { run(); return true; }   // it only says your hands are full
  if (act.eye && ents.some(e => e.kind === 'crew' && e.mesh && Math.hypot(e.x - target.x, e.z - target.z) < 0.6)) { G.say('Someone is using that one.', 'comp'); return true; }
  G.doing = new Doing({ act, target, start: { x: P.x, z: P.z, eye: P.eye, yaw: P.yaw }, sound, calm: CFG.calm || G.reduceMotion, dark: (k) => fade(k, 700), done: run }); return true;
}
// a meal or a drink you got for yourself: a few bites or sips, then it is gone and you feel better for it
function eatCarried() {
  const c = G.carry, drink = c.own === 'Drink'; G.eatE = false;
  G.doing = new Doing({ act: actFor(drink ? 'drink' : 'eat'), target: { x: P.x - Math.sin(P.yaw), z: P.z - Math.cos(P.yaw) }, start: { x: P.x, z: P.z, eye: P.eye, yaw: P.yaw }, sound, calm: CFG.calm || G.reduceMotion,
    done: () => { if (G.carry !== c) return; G.carry = null; G.stamina = Math.min(100, G.stamina + (drink ? 40 : 60)); if (!drink) G.hp = Math.min(G.maxHp, G.hp + 10); G.say(drink ? 'You finish the drink. That helped.' : 'You eat it while it is hot. You feel better.', 'good'); updateHUD(); } });
}
function nearestFixture() {   // the wall fixture in reach that you face
  if (!world?.searchSites) return null; const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); let best = null, bd = 1.9;
  for (const s of world.searchSites) { const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.35) { bd = d; best = s; } }
  return best;
}
// what taking a thing from a container does (js/stowage.js): a tool to the belt, first-aid stock used, a cell charged, anything else carried
function stowTake(it, cont) {
  if (it.use === 'tool') { const K = G.kit; if (!K || K.belt.length >= 5) return { ok: false, why: 'Your belt is full: five things. Stow one first.' };
    K.add(it.inst || newInstance(it.tool, G.runSeed + K.belt.length * 7 + (G.stowN = (G.stowN || 0) + 1))); G.say(`You take the ${it.name}. On your belt, in hand.`, 'good'); return { ok: true }; }
  if (it.use === 'heal') { if (G.hp >= G.maxHp) return { ok: false, why: 'You are not hurt. Leave it for someone who is.' }; G.hp = Math.min(G.maxHp, G.hp + 15); sound.heal(); G.say(`You use the ${it.name}: +15 health.`, 'good'); updateHUD(); return { ok: true }; }
  if (G.carry) return { ok: false, why: `Your hands are full (${G.carry.name}). Stow it or put it down [G] first.` };
  G.carry = { name: it.name, real: it.name, item: classifyItem(it.name, it.name), from: cont.name, ...(it.own && { own: it.own }) }; G.say(`You take: ${plainName(it.name)}. [G] put it down`, 'good'); return { ok: true };
}
const stowTool = (it) => (isBroken(it) ? 'broken ' : '') + (HANDHELDS[it.id]?.name || it.id);
function stowables() {
  const out = []; if (G.carry) out.push({ id: 'carry', name: G.carry.name });
  const it = G.kit?.inst; if (it && it.id !== 'commbadge') out.push({ id: 'hand', name: stowTool(it) });
  return out;
}
function stowPut(id) {
  if (id === 'carry' && G.carry) { const c = G.carry; G.carry = null; return { name: c.name, use: 'thing', own: c.own }; }
  if (id === 'hand') { const it = G.kit?.takeOff(); if (it) return { name: stowTool(it), use: 'tool', tool: it.id, inst: it }; }
  return null;
}
// true when the real-world equivalent adds nothing to the name
/** what a person would call it: "Wet floor sign, folding" reads as "Wet floor sign"; the inspect card keeps the full entry */
const plainName = (n) => { const s = String(n || ''), h = s.split(/\s*(?:[,;(]|\s[—–-]\s)/)[0]; return h.length > 3 ? h : s; };
const lowFirst = (s) => /^[A-Z][a-z]+\b/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;   // "CO2 extinguisher" keeps its capitals
// loose clutter in reach and in front of the player
function nearestClutter() {
  if (!world?.clutter) return null;
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); let best = null, bd = 2.0;
  for (const c of world.clutter) { const dx = c.x - P.x, dz = c.z - P.z; if (Math.abs(dx) >= bd || Math.abs(dz) >= bd) continue; const d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.8) { bd = d; best = c; } }
  return best;
}
// the loose thing E would pick up now. When you look at a cabinet or a fitting it has to be right in front of you, or it would come before the door you want to open
function takeable(lp = lookedPropObj()) {
  const c = !G.carry && G.hud2 ? nearestClutter() : null; if (!c || !(stowTarget(lp) || fixtureAt(lp))) return c;
  const dx = c.x - P.x, dz = c.z - P.z; return (-Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz) / (Math.hypot(dx, dz) || 1) > 0.97 ? c : null;
}
// the prop under the crosshair (within reach): its inventory name and real-world equivalent
function lookedProp() {
  if (!world) return null;
  const o = camera.position, dir = camera.getWorldDirection(new THREE.Vector3()), h = world.raycast(o.x, o.y, o.z, dir.x, dir.y, dir.z, 3.6);
  if (!h || h.kind !== 'prop') return null;
  const p = world.d.props.find(p => p.tx === h.tx && p.ty === h.ty); if (!p) return null;
  const e = examineProp(world.d.room[p.ty][p.tx] || 'corridor', p.kind, p.tx, p.ty); return e ? { name: e[0], real: e[1] } : null;
}
// the prop under the crosshair. The prompt and E ask for it several times a frame, so one raycast is kept while the camera
// and the deck stay put.
const lpMemo = { on: false, at: [0, 0, 0, 0, 0, 0, 0], d: null, v: null }, lpDir = new THREE.Vector3();
function lookedPropObj() {
  if (!world) return null; const o = camera.position, q = camera.quaternion, m = lpMemo.at;
  if (lpMemo.on && lpMemo.d === world.d && m[0] === o.x && m[1] === o.y && m[2] === o.z && m[3] === q.x && m[4] === q.y && m[5] === q.z && m[6] === q.w) return lpMemo.v;
  const dir = camera.getWorldDirection(lpDir), h = world.raycast(o.x, o.y, o.z, dir.x, dir.y, dir.z, 3.0);
  lpMemo.on = true; m[0] = o.x; m[1] = o.y; m[2] = o.z; m[3] = q.x; m[4] = q.y; m[5] = q.z; m[6] = q.w; lpMemo.d = world.d; lpMemo.v = h && h.kind === 'prop' ? world.d.props.find(p => p.tx === h.tx && p.ty === h.ty) || null : null;
  if (!lpMemo.v && !(h && h.kind === 'prop')) lpMemo.v = lowProp(dir); return lpMemo.v;
}
// a bench, a bunk or a bin is lower than a level gaze: standing at it and facing it counts as looking at it, no need to aim at the floor
function lowProp(dir) {
  const l = Math.hypot(dir.x, dir.z); if (l < 0.4 || dir.y > 0.35 || !G.hud2 || G.away) return null; const fx = dir.x / l, fz = dir.z / l;
  const h = world.raycast(P.x, P.y + 0.3, P.z, fx, 0, fz, 2.4), far = h ? h.dist + 0.1 : 2.4;
  const useful = (tx, ty) => { const p = world.d.props.find(q => q.tx === tx && q.ty === ty); return p && (fixtureFor(p.kind) || isStowProp(p.kind) || stationFor(p.kind, world.d.room[ty]?.[tx])) ? p : null; };
  if (h && h.kind === 'prop') return useful(h.tx, h.ty);
  for (let d = 0.6; d <= Math.min(far, 2.1); d += 0.3) { const p = useful(...world.tile(P.x + fx * d, P.z + fz * d)); if (p) return p; }   // a treadmill or a punch bag: its box is narrower than its tile
  return null;
}
function nearest(r, pred) {
  let best = null, bd = r;
  for (const e of ents) { if (Math.abs(e.x - P.x) >= bd || Math.abs(e.z - P.z) >= bd || (pred && !pred(e))) continue; const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < bd) { bd = d; best = e; } }
  return best;
}
/** whoever E would talk to: the person you face. Somebody beside or behind you only counts when you are not looking at something you can use, so a crew member at your elbow does not stand between you and a console */
function personHere() {
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), ok = (e) => ['crew', 'emh'].includes(e.kind) && !e.used && !asleep(e) && !['dead', 'corpse'].includes(e.person?.status) && !['fight', 'hostile', 'arrest'].includes(e.cb?.ai);   // nobody chats with somebody swinging at them
  const facing = (e) => { const dx = e.x - P.x, dz = e.z - P.z; return (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1); };
  const busy = G.hud2 && usableHere();
  return nearest(2.2, e => ok(e) && facing(e) > (busy ? 0.85 : 0.5)) || (busy ? null : nearest(2.2, ok));
}
/** the crew member you look straight at: talking to them comes before a round that is due here or the job in hand. Turn to the station and E is the work again */
function facedCrew() {
  if (G.phase !== 'play' || G.away || G.carry || P.cart || G.sites?.wants()) return null; const e = personHere(); if (!e || e.kind !== 'crew' || !e.person) return null;
  const dx = e.x - P.x, dz = e.z - P.z; return (-Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz) / (Math.hypot(dx, dz) || 1) > 0.92 ? e : null;
}
const asleep = (e) => !!e.wear?.lie && /^(bunk|platform_bed)$/.test(e.wear.lie.p?.kind || '');   // lying on a bunk (js/wearglue.js)
/** somebody asleep right in front of you: no chat with a blanket, and their bunk is taken */
function sleeperHere() { const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); return nearest(2.4, e => e.kind === 'crew' && e.person && asleep(e) && ((e.x - P.x) * fx + (e.z - P.z) * fz) / (Math.hypot(e.x - P.x, e.z - P.z) || 1) > 0.7); }
function usableHere(lp = lookedPropObj()) {
  if (lp && (lp.kind === 'console' || lp.kind === 'servers' || (G.shipCore && stationFor(lp.kind, world.d.room[lp.ty]?.[lp.tx]))) && Math.hypot((lp.tx + 0.5) * 2.5 - P.x, (lp.ty + 0.5) * 2.5 - P.z) < 3.4) return true;
  return !!(stowTarget(lp) || fixtureAt(lp));
}

// ---------------- minimap ----------------
const mm = $('minimap'), mctx = mm.getContext('2d');
function drawMap() {
  if (!mapOn || !world || (G.nav)) return;   // Systems Nominal: js/nav-hud.js draws the minimap
  const W = world.W, H = world.H, s = mm.width / Math.max(W, H);
  mctx.clearRect(0, 0, mm.width, mm.height);
  const ex = world.explored;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!ex[x + y * W]) continue;
    mctx.fillStyle = world.grid[y][x] === 1 ? '#2a3050' : (world.d.room[y][x] ? '#4a5a8a' : '#6a7aa8');
    mctx.fillRect(x * s, y * s, Math.ceil(s), Math.ceil(s));
  }
  if (G.fx.mapOff) { for (let i = 0; i < 260; i++) { const v = Math.random() * 90 | 0; mctx.fillStyle = `rgb(${v},${v},${v + 30})`; mctx.fillRect(Math.random() * mm.width, Math.random() * mm.height, 2, 2); } mctx.fillStyle = '#f66'; mctx.font = '8px monospace'; mctx.fillText('CORE OFFLINE', 4, 10); }
  const R = (7 + 0) * G.fx.scanMul;
  const blip = (x, z, c, r = 1.4) => { mctx.fillStyle = c; mctx.beginPath(); mctx.arc(x / TS * s, z / TS * s, r, 0, 7); mctx.fill(); };
  if (G.fx.mapItems) for (const e of ents) if (e.kind === 'chip' && Math.hypot(e.x - P.x, e.z - P.z) < R * TS) blip(e.x, e.z, '#40ffa0');
  const lp = world.liftPos; const ld = Math.hypot(lp.x - P.x, lp.z - P.z);
  if ((G.fx.liftOnMap && ld < (R + 3) * TS) || world.explored[world.d.exit[0] + world.d.exit[1] * W]) blip(lp.x, lp.z, '#6f6', 2);
  for (const r of repairPts) { const st = SHIP().status(r.sys); if (st === 'nominal') continue; const pulse = 1.6 + Math.sin(performance.now() / 160) * 0.8; mctx.fillStyle = st === 'offline' ? '#ff4a3a' : '#ffb347'; const x = r.x / TS * s, y = r.z / TS * s; mctx.beginPath(); mctx.moveTo(x, y - pulse - 1); mctx.lineTo(x + pulse + 1, y + pulse); mctx.lineTo(x - pulse - 1, y + pulse); mctx.fill(); }
  
  blip(P.x, P.z, '#fff', 1.8);
  mctx.strokeStyle = '#fff'; mctx.beginPath(); mctx.moveTo(P.x / TS * s, P.z / TS * s); mctx.lineTo(P.x / TS * s - Math.sin(P.yaw) * 5, P.z / TS * s - Math.cos(P.yaw) * 5); mctx.stroke();
}

// ---------------- main loop ----------------
// flashlight volumetric cone (cheap fake: additive cone fading with distance)
beamCone = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  const geo = new THREE.ConeGeometry(7, 15, 24, 1, true); geo.translate(0, -7.5, 0); geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff1d0, transparent: true, opacity: 0.02, alphaMap: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  m.position.set(0.12, -0.1, 0); m.frustumCulled = false; m.userData.noAO = true; camera.add(m); return m;
})();
let hands = null;
function buildViewmodel() {
  hands = makeHands(); vmScene.add(hands.group);   // first-person hands (mantle / ladder / slide / grapple / wall-run)
  vmScene.environment = scene.environment; vmScene.environmentIntensity = 0.25; updateHUD();
}
G.testMode = TEST_MODE;
const pacer = new Pacer({ keepSlow: touchWanted(new URLSearchParams(location.search).get('touch'), window.matchMedia?.('(pointer: coarse)').matches) }); let elapsed = 0; let mapT = 0, flickT = 0;
// game timers: setTimeout normally; under the test clock (G.manual, tools/test.mjs) they wait for __game.advance() game time instead of the wall clock
let manT = 0; const timers = [];
// alert smoke (js/smoke.js): each smoking alert fills one source room on one deck (the alert's deck, else the deck you were on
// when it was first seen) and creeps outward; abandon ship adds a thin harmless haze everywhere. Dense smoke (>= DENSE) makes
// you cough, drains health (no regen), slows you and closes the fog in; crouching (smoke pools under the ceiling) and an
// emergency breather help. Calm mode halves the fog and drops the cough shake; captions say "you cough" / "smoke".
function fireHere() { const f = G.phase === 'play' && !G.away && world && G.smoke?.srcs.find(s => s.id === 'fire' && s.room); if (!f) return null; const [tx, ty] = world.tile(P.x, P.z); return roomDist(f.room, tx, ty) * TS < 2.6 ? f : null; }
const hasExtinguisher = () => G.carry?.item === 'extinguisher' || G.kit?.inst?.id === 'extinguisher';
/** the extinguisher on the wall in front of you, while something burns on this deck and you have none */
function wallExtinguisher() {
  if (G.phase !== 'play' || G.away || hasExtinguisher() || !G.smoke?.srcs.some(s => s.id === 'fire' && s.room)) return null; const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  return (world?.extinguishers || []).find(e => { const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); return d < 2.1 && (dx * fx + dz * fz) / (d || 1) > 0.35; }) || null;
}
function takeExtinguisher() {
  if (G.carry) { G.say(`Your hands are full. Put the ${lowFirst(plainName(G.carry.name))} down first.`, 'warn'); return; }
  G.carry = { name: 'Fire extinguisher', real: 'fire extinguisher', item: 'extinguisher' }; sound.pickup(); G.say('You take the extinguisher. Hold E at the fire.', 'good');
}
/** where the nearest one hangs, for the hint at the fire: ' in the cargo bay, 12 m away', or null when this deck has none */
function extinguisherNear() {
  const all = (world?.extinguishers || []).map(e => ({ e, d: Math.hypot(e.x - P.x, e.z - P.z) })).sort((a, b) => a.d - b.d)[0]; if (!all) return null;
  return ` ${all.e.room === 'corridor' ? 'on the corridor wall' : inRoom(all.e.room)}, ${Math.max(1, Math.round(all.d))} m away`;
}
/** holding E at the fire: 5 s with an extinguisher, 14 s beating at it without one */
function dousingStep(dt, lit) {
  if (!lit) { G.dousing = null; return; } const D = G.dousing ||= { k: 0, said: 0 }, near = fireHere();
  if (near && keys.KeyE) { D.k = Math.min(1, D.k + dt / (hasExtinguisher() ? 5 : 14)); if (Math.random() < dt * 9) sound.noise?.(0.13, 0.12, hasExtinguisher() ? 5200 : 900, 0.6, hasExtinguisher() ? 'highpass' : 'bandpass');
    if (D.k >= 1) { G.dousing = null; const ctx = { core: G.shipCore, alerts: G.comms?.alerts }; if (!G.shipCore?.events?.seal(ctx, G.time || 0, 'fire')) G.comms?.alerts?.clear('fire'); G.say('The fire is out. That was you.', 'good'); caption('the fire hisses out'); } }
  else D.k = Math.max(0, D.k - dt / 12);
  if (near && !D.said) { D.said = 1; if (!hasExtinguisher()) { const at = extinguisherNear(); G.say(at ? `Beat it out, or fetch the extinguisher${at}. It is quicker.` : 'Beat it out: there is no extinguisher on this deck.', ''); } }
}
function smokeStep(dt) {
  const S = G.smoke ||= { srcs: [], here: 0, fx: null, fog: 1, coughT: 0, sayT: -99 };
  const al = world && !G.away ? smokeAlerts(G.comms?.alerts?.active?.()) : [], deckNo = G.shipDeck ?? 0;   // alert.deck is the 0-based ship deck index (the HUD / PA show deck + 1)
  S.srcs = []; let haze = 0;
  for (const a of al) {
    const id = a.def.id, def = SMOKE_DEFS[id], age = G.comms.alerts.elapsed(a); if (def.haze) haze = Math.max(haze, def.haze * Math.min(1, age / 6));
    if (smokeDeckOf(a, deckNo) !== deckNo) continue;   // smoke stays on its own deck
    if (id === 'hull_breach' && G.breach?.deck === G.deck) { S.srcs.push({ id, kind: 'point', x: G.breach.x, z: G.breach.z, age, ts: TS }); continue; }
    const key = `${G.runSeed}|${deckNo}|${id}|${a.seq}`; if (a.smokeKey !== key) { a.smokeKey = key; const named = a.roomType && world.d.rooms.filter(r => r.type === a.roomType); a.smokeRoom = pickSourceRoom(named?.length ? named : world.d.rooms, key); }
    if (!a.smokeRoom) continue; const R = a.smokeRoom, [cx, cz] = world.center(R.x + (R.w >> 1), R.y + (R.h >> 1));
    S.srcs.push({ id, kind: 'room', room: R, age, ts: TS, cx, cz });
    if (!a.smokeSeen) { a.smokeSeen = 1; caption('smoke', cx, cz); }
  }
  const lit = S.srcs.find(s => s.id === 'fire' && s.room); burn(world, lit?.room || null, lit ? lit.age * (1 - (G.dousing?.k || 0)) - 6 * (G.dousing?.k || 0) : 0); dousingStep(dt, lit); tickFlames(dt, CFG.calm);
  const densAt = (x, z) => { const [tx, ty] = world.tile(x, z); let d = haze; for (const s of S.srcs) d = Math.max(d, densityAt(s, x, z, tx, ty)); return Math.min(1, d); };
  const play = G.phase === 'play' && world;
  S.here = play && (S.srcs.length || haze) ? densAt(P.x, P.z) * (P.crouch ? 0.7 : 1) : 0;
  const thick = play ? S.srcs.filter(s => densityAt(s, P.x, P.z, ...world.tile(P.x, P.z)) * (P.crouch ? 0.7 : 1) >= DENSE) : [], hurt = Math.max(0, ...thick.map(s => SMOKE_DEFS[s.id].hurt));   // what is thick where you stand: a fire down the corridor does not make the vapour at a breach burn
  const foul = thick.length > 0 && thick.every(s => s.id === 'contamination');   // bad air, no smoke
  S.fx = smokeEffects(S.here, hurt, { breather: G.carry?.item === 'breather', calm: !!CFG.calm });
  P.smokeSlow = S.fx.slow;
  S.fog += (S.fx.fog - S.fog) * Math.min(1, dt * (CFG.calm ? 0.8 : 1.5)); if (scene.fog && G.fogBase) scene.fog.density = G.fogBase * S.fog;
  if (play && S.fx.dense) {
    G.hp -= S.fx.drain * dt * (G.dousing?.k > 0 ? 0.6 : 1);   // busy putting it out: keep low, half the smoke
    if (G.time - S.sayT > 12) { S.sayT = G.time; G.say(`${foul ? 'Foul air' : 'Thick smoke'}. ${G.carry?.item === 'breather' ? 'The breather is keeping most of it out.' : 'You can hardly breathe: get low and get out.'}`, 'warn'); }
    if (S.fx.cough && (S.coughT -= dt) <= 0) { S.coughT = 1.6 + Math.random() * 2; sound.noise?.(0.13, 0.22, 650, 0.9, 'bandpass'); sound.noise?.(0.11, 0.18, 600, 0.9, 'bandpass', 0.2); caption('you cough'); if (!CFG.calm) P.shake = Math.max(P.shake, 0.12); }
    if (G.hp <= 0) { nomDie(foul ? 'toxic atmosphere' : 'smoke inhalation'); }
  } else S.coughT = Math.min(S.coughT, 0.4);
  // particles: dark haze pooling under the ceiling, only where the smoke is (bad air is a paler green-grey)
  if (play && (S.srcs.length || haze)) for (let k = 0, n = Math.random() < dt * 30 ? 2 : 0; k < n; k++) {
    const a = Math.random() * 6.283, r = 2 + Math.random() * 12, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, [tx, ty] = world.tile(x, z);
    if (world.solid(tx, ty)) continue; const d = densAt(x, z); if (Math.random() > d * 1.3) continue;
    const bad = S.srcs.length && S.srcs.every(s => s.id === 'contamination');
    smoke.add(x, world.ceilAt(tx, ty) - 0.4 - d * Math.random() * 1.2, z, (Math.random() - 0.5) * 0.5, -0.05 - Math.random() * 0.1, (Math.random() - 0.5) * 0.5, bad ? BADAIR_COL : SMOKE_COL, 5 + Math.random() * 3);
  }
}
function later(fn, ms) { if (G.manual) timers.push({ at: manT + ms / 1000, fn }); else setTimeout(fn, ms); }
const doorList = [], doorPool = [];
function doorWho() {   // who the doors part for besides you; the same objects are filled in again every frame
  doorList.length = 0; for (const e of ents) if (e.simmed) { const w = doorPool[doorList.length] || (doorPool[doorList.length] = {}); w.x = e.x; w.z = e.z; w.w = !!e.walk; doorList.push(w); } return doorList;
}
function step(dt, t) {
  lpMemo.on = false;   // a new frame: look again (doors move, crew walk in front)
  sound.setListener(P.x, P.z, P.yaw);   // positional audio: enemies / screams / footsteps pan and fade from here (js/audio.js)
  if (G.menuPause) return;   // a menu / wheel / panel / map is open: the whole world holds still (js/menus.js keeps the UI alive)
  if (invuln > 0) invuln -= dt;
  tickZap(dt);
  G.time += dt; G.deckTime += dt;

  // look fallback (arrow keys)
  if (G.hands?.open) { keys.ArrowLeft = keys.ArrowRight = keys.ArrowUp = keys.ArrowDown = false; pressed.jump = false; }
  if (keys.ArrowLeft) P.yaw += 2 * dt; if (keys.ArrowRight) P.yaw -= 2 * dt;
  if (keys.ArrowUp) P.pitch = Math.min(1.4, P.pitch + 1.5 * dt); if (keys.ArrowDown) P.pitch = Math.max(-1.4, P.pitch - 1.5 * dt);

  // movement
  let fx = 0, fz = 0;
  if (keys.KeyW) fz -= 1; if (keys.KeyS) fz += 1; if (keys.KeyA) fx -= 1; if (keys.KeyD) fx += 1;
  if (G.touchMove) { fx += G.touchMove.x; fz += G.touchMove.z; }   // js/touch.js: the on-screen move stick (analog direction)
  if (G.seat || G.hands?.open) { fx = 0; fz = 0; }   // at a station panel: you stay put until you step away (E / Esc)
  if (G.doing) {   // using a fitting: a step, a jump or being pulled away ends it (js/doing.js)
    if (G.seat || G.hands?.open || G.away || ((fx || fz || pressed.jump) && G.doing.t > 0.35)) G.doing.stop(); fx = fz = 0; pressed.jump = false;
    if (!G.doing.tick(dt)) G.doing = null; else P.yaw += G.doing.view.turn;
  }
  const moving = fx || fz;
  P.slow = (P.cbSlow ?? 1) * (P.smokeSlow ?? 1);   // smokeSlow: dense alert smoke (smokeStep)   // cbSlow: holding / grabbed / restrained / staggered (js/grapple.js)
  movePlayer(dt, P, world, { fx, fz, sprint: !!(keys.ShiftLeft || keys.ShiftRight), crouch: !!(keys.KeyC || keys.ControlLeft), crouchPressed: pressed.crouch, jump: pressed.jump, grappleCancel: pressed.grappleCancel }, moveApi);
  pressed.jump = pressed.crouch = pressed.grappleCancel = false;
  updateRope(dt);
  const speedNow = Math.hypot(P.vx, P.vz);

  // stamina
  if (P.sprint && P.grounded) G.stamina -= dt * 20 * (1 - P.flow * 0.35); else if (P.mode === 'wallrun' || P.mode === 'grapple' || P.mode === 'mantle') { } else G.stamina = Math.min(100, G.stamina + dt * 14 * (moving ? 0.6 : 1.2) * (G.away ? 1 : G.fx.staminaRegen));
  if (G.stamina < 0) G.stamina = 0;

  // footsteps / noise
  P.stepD += speedNow * dt;
  const stride = P.sprint ? 1.5 : 1.9;
  if (P.stepD > stride && speedNow > 0.8 && (P.grounded || P.mode === 'wallrun') && P.mode !== 'slide') {
    P.stepD = 0;
    if (world.flooded) { sound.splash(P.crouch ? 0.05 : P.sprint ? 0.2 : 0.11); for (let i = 0; i < (P.sprint ? 10 : 5); i++) water.add(P.x + (Math.random() - 0.5) * 0.4, 0.08, P.z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 1.4, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4, WATER, 0.6); }
    else if (world.isTube(...world.tile(P.x, P.z))) sound.crawl(0.1);
    else sound.step(P.crouch ? 0.05 : P.sprint ? 0.22 : 0.13, stepFloor());
  }
  P.bob += speedNow * dt * (P.sprint ? 1.8 : 1.5);

  if (!worldPaused()) G.comms?.tick(dt); nomTick(dt); alertMood(); G.kit?.tick(dt); G.combat?.tick(dt); updateShipSystems(dt); carStep(dt); riderStep(dt);
  $('danger').style.opacity = G.hp < 35 ? 0.25 : 0;

  // entities
  for (const e of [...ents]) {
    e.t += dt;
    const d = Math.hypot(e.x - P.x, e.z - P.z);
    if (e.kind === 'tribble') {
      const b = e.mesh.userData.body; b.scale.y = 0.85 + Math.sin(e.t * 4) * 0.04; e.mesh.position.y = Math.abs(Math.sin(e.t * 1.6)) * 0.03;
      if (d < 7) { const a = Math.atan2(P.x - e.x, P.z - e.z) - b.rotation.y; b.rotation.y += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 3); }   // it turns to look at you
      if (d < 0.9) { G.tribbles++; G.hp = Math.min(G.maxHp, G.hp + 3); remove(e); sound.purr(); G.say(['Coo-coo… a furble!', 'It purrs. Your stress level drops.', 'Furble acquired. Do NOT feed it.'][G.tribbles % 3], 'npc'); updateHUD(); }
    } else if (e.kind === 'crew' || e.kind === 'emh') {
      const a = Math.atan2(P.x - e.x, P.z - e.z); let da = a - e.mesh.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da));
      const H = e.mesh.userData.human;
      if (e.simmed && !e.walk) dodgeCheck(e, dt, d);
      if (e.op && e.walk) opEnd(e);   // leaving the equipment: put things away
      const q = e.ease; if (q) { const k = Math.max(0, 1 - dt * 3.5); q[0] *= k; q[1] *= k; if (q[0] * q[0] + q[1] * q[1] < 4e-4) { q[0] = q[1] = 0; e.ease = null; } }   // opEnd left the mesh on the seat / use point: it eases back onto the logical position instead of snapping
      if (e.walk && (wearWalk(e, G, d), walkStep(e, dt, d))) { if (q) { e.mesh.position.x += q[0]; e.mesh.position.z += q[1]; } continue; }
      if (q && !e.op) { e.mesh.position.x = e.x + q[0]; e.mesh.position.z = e.z + q[1]; }
      if (e.repairing) repairBodyStep(e, dt, d);   // crew repair (js/repair.js)
      if (e.faceAt && !e.walk && H && !H.standing) { let fa = Math.atan2(e.faceAt[0] - e.x, e.faceAt[1] - e.z) - e.mesh.rotation.y; fa = Math.atan2(Math.sin(fa), Math.cos(fa)); e.mesh.rotation.y += fa * Math.min(1, dt * 3); }
      if (H) {
        if (d > 22) continue;                       // far away: skip skinning updates
        if (H.standing && d < 9) e.mesh.rotation.y += da * Math.min(1, dt * 2.5);
        H.lookYaw += ((d < 7 ? Math.max(-0.9, Math.min(0.9, da)) : 0) - H.lookYaw) * Math.min(1, dt * 4);
        liveFace(H, e.t, e.mesh.id); if (e.simmed) { fidgetStep(e, dt, d); wearStep(e, dt, d, G, world); }
        H.update(dt);
      } else { e.mesh.rotation.y += da * Math.min(1, dt * 2.5); animateCrew(e.mesh, e.t); }
    }
  }
  function remove(e) { scene.remove(e.mesh); releaseHuman(e.mesh); ents.splice(ents.indexOf(e), 1); }
  if (G.away) awayTick(dt);

  // prompt
  let prompt = '';
  if (G.doing) prompt = G.doing.prompt(); else if (G.away) prompt = awayPrompt(); else {
  const npc = personHere(), ladder = wellLadder(), zz = !npc && G.hud2 && sleeperHere();
  const rp = nearestRepair(true), hole = breachHere(), blaze = !hole && !inCarTile() && fireHere(), wallX = !hole && wallExtinguisher();
  if (wallX) prompt = '[E] Take the fire extinguisher';
  else if (blaze) prompt = G.dousing?.k > 0 ? `Putting it out… ${Math.floor(G.dousing.k * 100)}%` : `[Hold E] ${hasExtinguisher() ? 'Put out the fire' : 'Beat out the fire'}`;
  else if (hole) prompt = hole.t > 0 ? `Patching the breach… ${Math.floor(hole.t / 8 * 100)}%` : '[Hold E] Patch the breach';
  else if (rp && SHIP().status(rp.sys) !== 'nominal') prompt = G.repairT > 0 ? `Repairing ${SYS[rp.sys].name}… ${Math.floor(G.repairT / repairTime(rp) * 100)}%` : `[E] Repair ${SYS[rp.sys].name} (${SHIP().status(rp.sys)})`;
  else if (storyHere() && (G.duty.order?.kind === 'place' || !facedCrew())) prompt = storyPrompt();
  else if (storyNear()) prompt = nearPrompt(storyNear());
  else if (ladder) prompt = ladderPrompt();
  else if (G.haul?.atHand()) prompt = G.haul.prompt();
  else if (G.combat?.prompt()) prompt = G.combat.prompt();   // the arms locker: E asks it before anybody or anything beside it
  else if (npc) prompt = npc.kind === 'emh' ? '[E] Speak to hologram' : `[E] Talk to ${npc.mesh.userData.rank || 'crewman'}`;
  else if (zz) prompt = `${zz.person.short} is asleep`;
  else if (G.hud2 && G.shipCore && !G.carry && (() => { const lp = lookedPropObj(); return lp && stationFor(lp.kind, world.d.room[lp.ty]?.[lp.tx]) && Math.hypot((lp.tx + 0.5) * 2.5 - P.x, (lp.ty + 0.5) * 2.5 - P.z) < 3.4; })()) { const lp = lookedPropObj(); prompt = `[E] Use the ${PANELS[stationFor(lp.kind, world.d.room[lp.ty]?.[lp.tx])]?.title.toLowerCase() || 'station'} panel`; }
  else if (G.hud2 && ['console', 'servers'].includes(lookedPropObj()?.kind)) prompt = '[E] Use terminal';   // before a loose item, as interact() has it
  else if (takeable()) prompt = `[E] Take the ${lowFirst(plainName(takeable().name))}`;
  else if (G.hud2 && stowTarget()) { const so = stowTarget(); prompt = `[E] Open ${stowName(so.kind)}${G.stow.map.has(so.key) ? ` (${G.stow.count(so.key)} items)` : ''}`; }
  else if (G.hud2 && fixtureAt()) prompt = `[E] ${fixtureAt().verb}`;
  else if (Math.hypot(P.x - world.liftPos.x, P.z - world.liftPos.z) < 2.8) prompt = G.fx.liftLocked ? 'The tubelift is out of order' : inCarTile() ? (G.nav?.rideTarget?.() != null ? `[E] Take the lift to deck ${G.nav.rideTarget() + 1}` : '[E] Choose a deck') : '';
  if (!wallX && G.sites?.wants()) prompt = G.sites.hint();   // at a work site: E works the site (js/worksite-ui.js), not the clutter beside it
  if (!prompt && G.haul) prompt = G.haul.prompt();
  if (!prompt && G.combat) prompt = G.combat.prompt();
  if (!prompt && G.hud2) { const lp = lookedPropObj(); if (lp && lp.kind === 'ship_ladder' && lp.cw) prompt = P.y < 0.5 ? '[E] Climb the ladder to the catwalk' : ''; else if (G.carry) prompt = `Carrying: ${plainName(G.carry.name)}. [G] put it down`; }
  if (!prompt) { const c = nearestClutter(); if (c) prompt = plainName(c.name).replace(/^./, x => x.toUpperCase()); else { const lp = lookedProp(); if (lp) prompt = lookedPropObj()?.kind === 'viewscreen' ? 'Main viewscreen' : plainName(lp.name).replace(/^./, c => c.toUpperCase()); } }
  if (!/\[(Hold )?E\]/.test(prompt) && !G.repairT && !G.dousing && !hole) { const sd = world.sealedDoorNear(P.x, P.z); if (sd) prompt = sd.pry > 0 ? `Forcing the door… ${Math.floor(sd.pry / 3 * 100)}%` : '[Hold E] Force the door open'; }
  if (G.phase === 'play' && !wallX && !G.carry && !G.sites?.wants() && !facedCrew() && dutyHere()) prompt = '';   // the duty bar below names what E starts; no competing talk / take line
  }
  G.eatE = !!G.carry?.own && !G.doing && !G.away && !G.sites?.wants() && !/\[(Hold )?E\]/.test(prompt) && !dutyHere(); if (G.eatE) prompt = `[E] ${G.carry.own} the ${G.carry.name}`;   // your own meal or drink, when nothing else is in reach
  if (G.combat?.g || G.combat?.grabbedBy) prompt = '';   // hands full of somebody: no talk line, the fight has its own controls
  setText('prompt', prompt); G.askE = /\[(Hold )?E\]/.test(prompt);

  // room label + exploration
  const [tx, ty] = world.tile(P.x, P.z);
  const rt = world.d.room[ty]?.[tx];
  setText('roomname', G.away ? G.away.label : rt ? ROOMS[rt].label : 'Corridor'); document.body.classList.toggle('away-now', !!G.away); setRoom(G.away ? 'away' : rt || null, roomPaint(G.away ? null : rt)?.stripe);
  sound.setSite(G.away ? G.away.trip?.kind || null : null); { const F = !G.away ? G.shipCore?.flight : null; sound.setDrive(F ? F.impulse || 0 : 0, F ? F.warp || 0 : 0); }   // away-site bed and wind; the drive under the deck
  sound.setRoom(rt || null); sound.roomTick(dt); music.set(musicMood()); music.tick();   // per-room ambience bed + events (js/audio.js ROOM_AMB)
  if (rt === 'jefferies' && !G.hints.tube) { G.hints.tube = 1; G.say('You squeeze into the Jiffy tube.', 'npc'); }
  mapT += dt; if (mapT > 0.12) { mapT = 0; world.reveal(P.x, P.z, 3); drawMap(); updateHUD(); }
  if (G.away) G.nav?.awayFrame(dt, ents); else G.nav?.frame(dt);   // route tick 0.12 s inside; minimap / compass 30 Hz; floor chevrons + beacon

  // environment flicker / lights
  // door locks: a blackout seals the doors (crew force them), a red alert locks them down (crew key through with their codes, js/world.js
  // slideDoors); the player pries either with E. Not in the collapse (index >= 4): evacuation needs the doors
  if (!G.away) { const red = !!G.comms?.alerts?.has('red') && !(G.phases?.index >= 4), mode = world.powerTarget === 0 ? 'power' : red ? 'alert' : false;
    if (mode === 'alert' && world.doorLock !== 'alert') { sayEvery('lockdown', 240, 'Red alert lockdown: doors are sealed. Hold E at a door to pry it open.', 'warn'); G.sealMsgT = 6; }
    world.setDoorLock(mode); }
  { const sd = keys.KeyE && P.grounded ? world.pryDoor(P.x, P.z, dt) : -1;
    if (sd >= 0) { G.pryT = (G.pryT || 0) - dt; if (G.pryT <= 0) { G.pryT = 0.5; sound.pry?.(world.sealedDoorNear(P.x, P.z)?.mat); } if (sd >= 1) G.say('You force the door open.', 'good'); }
    else if (world.sealedDoorNear(P.x, P.z)) { if (!(G.sealMsgT > 0) && !(G.storyHold > 0)) sayEvery('sealed', 120, world.doorLock === 'alert' ? 'Door sealed (red alert lockdown). Hold E to pry it open.' : 'Door sealed (no power). Hold E to pry it open.', 'warn'); }
    if (G.sealMsgT > 0) G.sealMsgT -= dt; }
  { let n = 0; world.steadyLamps = CFG.calm || G.reduceMotion; world.update(dt, t); world.slideDoors(dt, P.x, P.z, doorWho(), (d, dr, kind) => { if (d < 12 && n++ < 3) sound.door?.(kind, dr.mat, d); }); }   // at most 3 door sounds a frame (a lockdown slams every door in earshot)
  lamp.position.set(P.x, 2.4, P.z);
  flickT -= dt;
  if (flickT <= 0) { flickT = 0.05 + Math.random() * 0.1; hemi.intensity = (1.9 + (Math.random() < 0.02 ? -1.2 : 0)) * (0.03 + 0.97 * world.powerAmt); }
  lamp.intensity = 9 * (0.15 + 0.85 * world.powerAmt);

  // particles & ambient events
  sparks.update(dt); steam.update(dt); smoke.update(dt); water.update(dt); dust.update(dt, P.x, P.z, camera, P.torch);
  updatePanelLights(dt);
  // rolling blackouts: the hum stops, the lights something is still walking
  if (G.blackout > 0) { G.blackout -= dt; if (G.blackout <= 0) { world.setPower(true); sound.setPower(true); sound.powerUp(); } }
  else if (!G.away) { G.blackT -= dt; if (G.blackT <= 0 && G.deckTime > 25) { G.blackout = 5 + Math.random() * 5; G.blackT = (G.fx.blackoutEvery || 170) * (0.7 + Math.random() * 0.6); world.setPower(false); sound.setPower(false); sound.powerDown(); sayEvery('blackout', 240, 'Computer: Main power failure. Emergency lighting only.', 'comp'); } }
  world.powerTarget = G.away ? (G.away.trip.power ? 1 : 0) : G.blackout > 0 ? 0 : G.fx.power * storyLight(); world.lightFault = G.away ? 0 : G.fx.lightFlicker;   /* an away site has its own power, or none until the engineer gets it going */ world.shipState = G.shipState;
  for (const dr of world.drips) if (dr.fire) { dr.fire = false; if (Math.hypot(dr.x - P.x, dr.z - P.z) < 16) { for (let i = 0; i < 4; i++) water.add(dr.x, dr.y - 0.1, dr.z, (Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3, WATER, 1.2); sound.drip(); } }
  
  for (const sp of world.sparkers) {
    sp.t -= dt;
    if (sp.t <= 0) {
      sp.t = 5 + Math.random() * 14; const d = Math.hypot(sp.x - P.x, sp.z - P.z);
      if (d < 22) { for (let i = 0; i < 14; i++) sparks.add(sp.x, 1.1, sp.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 3, SPARK, 0.5 + Math.random() * 0.5); if (d < 14) sound.zap(); }
    }
  }
  smokeStep(dt);
  // hull breach: while the alert is up a breach opens at one spot on the deck (seeded per deck): air rushes toward it, pulling you in and hurting inside 3 m.
  // Holding an emergency breather halves the damage; getting out of line of sight / > 14 m ends the pull. Cleared when the alert clears.
  { const al = G.comms?.alerts?.get?.('hull_breach'); if (!al || (G.breach && G.breach.seq !== al.seq)) G.breach = null;   // one hole for as long as that alert lasts, also when another alert is on top of it
    if (al && !G.away && (al.deck == null || al.deck === G.shipDeck) && G.phase === 'play' && world) {
      if (!G.breach || G.breach.deck !== G.deck) { const t = (al.roomType && world.d.pickTile(([x, y]) => world.d.room[y][x] === al.roomType)) || world.d.pickTile(([x, y]) => !world.d.room[y][x] && world.d.dist[x + y * world.W] > world.d.maxD * 0.3) || world.d.start; const [bx, bz] = world.center(t[0], t[1]); G.breach = { deck: G.deck, seq: al.seq, x: bx, z: bz }; G.say('Hull breach on this deck: air is venting. Get away from the roar, or patch it.', 'warn'); caption('air venting', bx, bz); }
      const B = G.breach, dx = B.x - P.x, dz = B.z - P.z, d = Math.hypot(dx, dz);
      if (breachHere() && keys.KeyE) { B.t = (B.t || 0) + dt * (G.carry?.item === 'patch_plate' ? 2 : 1); if (Math.random() < dt * 4) sound.clang?.(0.12); if (B.t >= 8) { B.sealed = true; G.say('Breach sealed. The roar dies away.', 'good'); G.shipCore?.events?.seal({ core: G.shipCore, alerts: G.comms?.alerts }, G.time || 0); if (G.comms?.alerts?.has('hull_breach')) G.phases?.patchBreach(); caption('air stops venting'); } else if (!B.hinted2) { B.hinted2 = 1; } }
      else if (!keys.KeyE && B.t && !B.sealed) B.t = Math.max(0, B.t - dt);   // let go and the patch slips
      if (!B.sealed && !B.hinted && d < 12) { B.hinted = 1; G.say('Someone has to patch that breach. A hull patch plate in hand halves the time.', ''); }
      if (!B.sealed && d < 14 && world.los(P.x, P.z, B.x, B.z)) { const pull = (1 - d / 14) * 4.5; P.kbx += dx / (d || 1) * pull * dt * 6; P.kbz += dz / (d || 1) * pull * dt * 6; if (Math.random() < dt * 8) steam.add(B.x, 0.3 + Math.random() * 1.8, B.z, (Math.random() - 0.5) * 3, 0.4, (Math.random() - 0.5) * 3, STEAM, 1.2); if (d < 3) { G.hp -= (G.carry?.item === 'breather' ? 3 : B.t > 0 ? 4 : 7) * dt; P.shake = Math.max(P.shake, 0.2); if (G.hp <= 0) { nomDie('decompression at the hull breach'); } } }
    } }
  for (const st of world.steamers) {
    st.t -= dt;
    if (st.t <= 0 && Math.hypot(st.x - P.x, st.z - P.z) < 20) { st.t = 0.08; steam.add(st.x, 0.3, st.z, (Math.random() - 0.5) * 0.4, 1.2 + Math.random(), (Math.random() - 0.5) * 0.4, STEAM, 2.2); }
  }
  G.annT = (G.annT ?? 40) - dt;
  if (G.annT <= 0) { G.annT = 80 + Math.random() * 60; const line = G.fx.comms < 2 && !G.away && announcement(); if (line) { sound.chirp(); G.say('Computer: ' + garble(line), 'comp'); } }
  if (G.stamina < 25) { G.breathT = (G.breathT || 0) - dt; if (G.breathT <= 0) { G.breathT = 0.7; sound.breath(0.1); } }

  { const pa = world ? world.powerAmt : 1, al = world ? world.alertAmt : 0; vmHemi.intensity = 0.05 + 0.5 * pa; vmKey.intensity = 0.1 + 1.3 * pa; vmKey.color.set(ship ? ship.light : 0xffffff).lerp(new THREE.Color(0xff2010), al * 0.6); vmRim.intensity = P.torch ? 1.2 : 0; }
  { const handMode = ['mantle', 'ladder', 'slide', 'grapple', 'wallrun'].includes(P.mode) && G.phase === 'play';
    hands?.pose(handMode ? P.mode : 'none', P.mant ? Math.min(1, P.mant.t) : 0, dt, { time: G.time, side: P.wallSide || 1 }); }
  // camera
  sound.setMuffle?.(world.isTube(...world.tile(P.x, P.z)));
  P.shake = Math.max(0, P.shake - dt * 1.5); const shakeK = CFG.calm || G.reduceMotion ? 0.2 : 1;
  const onFoot = P.grounded && P.mode !== 'slide';
  const bobY = onFoot ? Math.sin(P.bob * 2.2) * (0.04 + P.flow * 0.02) * Math.min(1, speedNow / 3) : 0;
  const dip = Math.sin(Math.min(1, P.land) * Math.PI) * 0.14 * Math.min(1, P.land * 2);
  camera.position.set(P.x, P.y + P.eye + bobY - dip, P.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(P.pitch - dip * 0.35 + (Math.random() - 0.5) * P.shake * 0.05 * shakeK, P.yaw + (onFoot ? Math.sin(P.bob * 1.1) * 0.004 : 0) + (Math.random() - 0.5) * P.shake * 0.05 * shakeK, P.roll + (onFoot ? Math.sin(P.bob * 1.1) * 0.006 : 0));
  if (G.doing) { const v = G.doing.view; camera.position.x += v.x; camera.position.y += v.y; camera.position.z += v.z; camera.rotation.x = Math.max(-1.5, Math.min(1.5, camera.rotation.x + v.pitch));   /* never past straight up or down */ camera.rotation.z += v.roll; }
  const fovT = 75 + Math.max(0, Math.min(1, (speedNow - 3.6) / 6)) * 15 + (P.mode === 'grapple' ? 7 : 0) + (P.mode === 'slide' ? 4 : 0);
  camera.fov += (fovT - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix();
  { const c = P.mode === 'grapple' ? 'on' : P.grapCd > 0 ? 'cd' : ''; if ($('grap').className !== c) $('grap').className = c; } $('grap').firstElementChild.style.width = (100 - Math.min(1, P.grapCd / MOVE.grapCooldown) * 100) + '%';
  $('speed').style.opacity = Math.max(0, Math.min(0.6, (speedNow - 7) / 8));
}

// ---------------- traversal glue: sound ----------------
const moveApi = {
  stamina: () => G.stamina,
  spend: (n) => { G.stamina = Math.max(0, G.stamina - n); },
  onEvent(name, d) {
    if (name === 'jump') { sound.step(0.16); }
    else if (name === 'land') { const hard = d.impact > 8; sound.thud(Math.min(0.45, 0.08 + d.impact * 0.03)); if (hard) P.shake = Math.max(P.shake, 0.25); }
    else if (name === 'mantle' || name === 'vault') { sound.noise(0.12, 0.09, 500, 0.8, 'lowpass'); sound.step(0.12); }
    else if (name === 'slide') { sound.noise(0.55, 0.12, 900, 0.7, 'bandpass'); }
    else if (name === 'wallrun') { sound.step(0.2); }
    else if (name === 'walljump') { sound.step(0.22); }
    else if (name === 'rung') { sound.tone(180 + Math.random() * 40, 0.06, 'square', 0.03, -60); sound.step(0.07); }
    else if (name === 'ladder') { if (!G.hints.ladder) { G.hints.ladder = 1; G.say(document.body.classList.contains('touch') ? 'Stick forward climbs, stick back climbs down. Jump lets go.' : 'W climbs, S climbs down. Space lets go.', ''); } }
    else if (name === 'release') { sound.noise(0.18, 0.08, 2600, 2, 'bandpass'); }
  },
};
// grapple line: Q or right mouse. Reels you to walls, ceilings and prop tops.
const ropeGeo = new THREE.BufferGeometry(); ropeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0xd8e2ea })); rope.frustumCulled = false; rope.visible = false; scene.add(rope);
const hook = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 1, roughness: 0.3, emissive: 0x40c8ff, emissiveIntensity: 0.6 })); hook.visible = false; scene.add(hook);
const _h = new THREE.Vector3();
function fireGrapple() {
  if (G.phase !== 'play' || P.pushing) return;   // no grapple while pushing a cart
  if (P.mode === 'grapple') { pressed.grappleCancel = true; return; }
  if (P.grapCd > 0 || P.mode === 'mantle') { sound.empty(); return; }
  camera.getWorldDirection(_f); const eye = camera.position;
  const hit = world.raycast(eye.x, eye.y, eye.z, _f.x, _f.y, _f.z, MOVE.grapRange);
  sound.noise(0.1, 0.16, 3200, 3, 'bandpass'); sound.tone(520, 0.12, 'square', 0.05, 900);
  if (!hit || hit.dist < 1.6) { ropeFlash = 0.18; ropeEnd.copy(eye).addScaledVector(_f, hit ? hit.dist : MOVE.grapRange); P.grapCd = 0.5; if (!hit) G.say('Nothing in range for the grapple line.', ''); return; }
  startGrapple(P, hit); ropeEnd.set(hit.x, hit.y, hit.z); sound.clang(0.1);
}
const ropeEnd = new THREE.Vector3(); let ropeFlash = 0;
function updateRope(dt) {
  ropeFlash = Math.max(0, ropeFlash - dt);
  const on = P.mode === 'grapple' || ropeFlash > 0; rope.visible = hook.visible = on; if (!on) return;
  // from the left hand (lower-left of the view) to the anchor, with a little slack that tightens
  _h.set(-0.22, -0.2, -0.45).applyQuaternion(camera.quaternion).add(camera.position);
  const a = ropeGeo.attributes.position, slack = P.mode === 'grapple' ? Math.max(0, 0.5 - P.grap.t * 2) : 0.3, n = a.count;
  for (let i = 0; i < n; i++) { const k = i / (n - 1); a.setXYZ(i, _h.x + (ropeEnd.x - _h.x) * k, _h.y + (ropeEnd.y - _h.y) * k - Math.sin(k * Math.PI) * slack + Math.sin(k * 14 + performance.now() * 0.03) * slack * 0.08, _h.z + (ropeEnd.z - _h.z) * k); }
  a.needsUpdate = true; hook.position.copy(ropeEnd); hook.lookAt(_h); hook.rotateX(-Math.PI / 2);
}

// ---------------- ship systems: repair points, faults, effects ----------------
let repairPts = [], statusOpen = false, statusT = 0;
const SHIP = () => G.shipState;
const garble = (t) => G.fx.comms ? t.replace(/[a-z]/gi, c => Math.random() < 0.35 ? '▒' : c) : t;
const repairTime = (r) => SYS[r.sys].repair * (r.main ? 1 : 1.5) / (G.kit ? G.kit.repairMul() : toolBonus(G.carry));   // tool in hand / a carried toolbox repairs 25% faster
function nearestRepair(any = false) {
  let best = null, bd = 1e9;
  for (const r of repairPts) { if (Math.abs(r.x - P.x) >= bd || Math.abs(r.z - P.z) >= bd) continue; const d = Math.hypot(r.x - P.x, r.z - P.z); if (d < r.reach && d < bd && (any || SHIP().status(r.sys) !== 'nominal')) { bd = d; best = r; } }
  return best;
}
// E at broken hardware: mend it with your own hands in the close-up (js/hands/, plan-desk.js REPAIRS). A clean job restores it fully; a botched one is a patch.
function mendByHand(rp) {
  if (G.hands?.open || !P.grounded) return; const sys = SYS[rp.sys], main = !!rp.main, id = 'repair:' + rp.sys + (main ? '' : ':jct'), steps = stepsFor(id) || stepsFor('repair:eps:jct'); G.mend = rp; keys.KeyE = false;
  G.hands.desk({ id, title: 'Repair ' + sys.name, dept: sys.dept }, steps, { seed: hash('mend', G.runSeed || 1, rp.sys, G.jobSeq++), paint: roomPaint(world?.d.room[world.tile(P.x, P.z)[1]]?.[world.tile(P.x, P.z)[0]]) || {},
    apply: (res) => { G.mend = null; if (SHIP().status(rp.sys) === 'nominal') return; const ok = res.quality === 'proper'; SHIP().repair(rp.sys, ok ? {} : { hp: 0.85 }); if (!ok) G.say(`${sys.name}: patched. It will hold, but it is not pretty.`, 'warn'); },
    cancelled: () => { G.mend = null; G.say(`${sys.name}: you step away. It still needs mending.`, 'warn'); } });
}
function placeRepairPoints(data) {
  repairPts = []; const rnd = mulberry32(G.runSeed * 7 + G.deck * 131);
  const faces = world.wallFaces.filter(f => { const ox = f.tx + f.dx, oy = f.ty + f.dy; return (f.jct || !f.deco) && data.grid[oy]?.[ox] === 0 && !world.isTube(ox, oy) && !(ox === data.exit[0] && oy === data.exit[1]); });
  for (let i = faces.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [faces[i], faces[j]] = [faces[j], faces[i]]; }
  const taken = [], deckCode = String(G.shipDeck + 1).padStart(2, '0');
  const takeFace = (dept) => {
    const zone = DEPT[dept].zone, ok = (f, gap) => taken.every(t => Math.hypot(t.px - f.px, t.pz - f.pz) > gap);
    for (const gap of [7, 4, 1.5]) { const f = faces.find(f => ok(f, gap) && f.room) || faces.find(f => ok(f, gap)); if (f) { taken.push(f); return f; } }
    return null;
  };
  let jn = 0; const sites = hardwareSites(data);
  for (const s of SYSTEMS) {
    let pt = null;
    const site = sites.find(h => h.sys === s.id);
    if (site?.kind === 'lift') pt = { x: world.liftPos.x, z: world.liftPos.z, main: true, reach: 2.8, y: 2.2, where: 'tubelift controls' };
    else if (site) { const [x, z] = world.center(site.tx, site.ty); pt = { x, z, tx: site.tx, ty: site.ty, main: true, reach: 2.2, y: site.kind === 'warpcore' ? 2.0 : 1.6, where: HOST_LABEL[s.host] }; }
    if (!pt) {
      const f = takeFace(s.dept); if (!f) continue; jn++;
      const j = makeJunction(s, `JCT ${deckCode}-${String(jn).padStart(2, '0')}`, DEPT[s.dept].name, DIVISION[DEPT[s.dept].division].color);
      j.group.position.set(f.px + f.dx * 0.01, 0.85, f.pz + f.dy * 0.01); j.group.rotation.y = f.ry; scene.add(j.group);
      j.group.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
      pt = { x: f.px + f.dx * 0.55, z: f.pz + f.dy * 0.55, main: false, reach: 1.6, obj: j.group, lamp: j.lamp, door: j.door, open: 0, y: 1.25, px: f.px, pz: f.pz, where: `junction ${deckCode}-${String(jn).padStart(2, '0')}` };
      { const ox = f.tx + f.dx, oy = f.ty + f.dy; G.repair?.bindJunction(s.id, G.shipDeck + 1, [ox, oy], [f.tx, f.ty], data.room[oy]?.[ox] || 'corridor'); }   // crew sent to this system go to this very junction
    }
    if (!pt.obj) { pt.obj = makeBeacon(); pt.obj.position.set(pt.x, pt.y + 0.3, pt.z); scene.add(pt.obj); }
    pt.sys = s.id; repairPts.push(pt);
  }
  // coolant vents for when the plumbing goes
  G.vents = []; for (let i = 0; i < 5; i++) { const t = data.openTiles[Math.floor(rnd() * data.openTiles.length)]; if (data.grid[t[1]][t[0]] === 0 && !world.isTube(t[0], t[1])) { const [x, z] = world.center(t[0], t[1]); G.vents.push({ x: x + (rnd() - 0.5), z: z + (rnd() - 0.5), t: rnd() }); } }
}
// gameplay effects: ShipState's (system health), plus the ship core's power brownouts in Systems Nominal (js/shipcore.js)
function shipFx() { const base = SHIP().effects(); return G.shipCore ? G.shipCore.effects(base) : base; }
// power comes and goes for several groups at once: one message for all of them, half a second later. Late in a watch the grid flickers every few seconds,
// so the next message waits 90 s and then tells how things stand against what you were last told
function powerNews() { const N = (G.powerSaid ||= { t: 0.5, off: new Set(), told: new Set(), byHand: new Set(), warp: false, next: 0, due: false }); if (!N.due) { N.due = true; N.t = 0.5; } return N; }
// something that comes and goes: say it the first time, then not again for secs (you can see the lights and the doors yourself)
function sayEvery(key, secs, text, kind) { const m = (G.saidAt ||= {}), t = G.time || 0; if (t - (m[key] ?? -1e9) < secs) return; m[key] = t; G.say(text, kind); }
function neglectTell() { const c = G.neglect; if (!c) return; G.neglect = null; G.say(`Nobody looked after ${c.name}: ${be(c.name) === 'are' ? 'they are' : 'it is'} ${c.status}.`, 'warn'); }   // a round someone else let slide
function powerTell(dt) {
  const N = G.powerSaid; if (!N?.due || (N.t -= dt) > 0 || (!N.warp && G.time < N.next)) return; N.due = false;
  const list = (l) => { const u = [...new Set(l)].map(n => n === 'Lights and services' ? 'the lights' : lowFirst(n)); return u.length > 1 ? `${u.slice(0, -1).join(', ')} and ${u.at(-1)}` : u[0]; }, down = [...N.off].filter(n => !N.told.has(n)), up = [...N.told].filter(n => !N.off.has(n)), warp = N.warp;
  N.told = new Set(N.off); N.warp = false; if (down.length || up.length || warp) N.next = G.time + 90;
  if (down.length || warp) G.say(`Computer: ${down.length ? `Too little power for ${list(down)}${warp ? ', so we are out of warp' : ''}.` : 'Dropped out of warp, not enough power to the engines.'}`, 'warn');
  if (up.length) G.say(`Computer: Power is back for ${list(up)}.`, 'good');
}
function raidOver() { G.raidRed = false; G.shipCore?.setAlert(null); if ((G.phases?.index || 0) < 4) G.comms?.alerts?.clear('red'); }
function onCoreEvent(ev) {   // js/shipcore.js: warp engaged / dropped, power brownouts, alert condition, shields
  G.fx = shipFx(); if (!world || G.phase !== 'play') return;
  crewRespond(ev);   // the crew answer it: engineers go, the bay clears, someone near you says something (js/crewresp.js)
  if (ev.type === 'warp') sound.warp?.(ev.state === 'engaged');
  if (ev.type === 'warp' && ev.state !== 'engaged' && /not enough power/.test(ev.why || '')) powerNews().warp = true;
  else if (ev.type === 'warp' && ev.why !== 'ordered') G.say(ev.state === 'engaged' ? `Helm: warp ${ev.warp.toFixed(1)}, engaged.` : `Computer: dropped out of warp, ${ev.why}.`, ev.state === 'engaged' ? 'comp' : 'warn');
  else if (ev.type === 'brownout' && ev.breaker) { const N = powerNews(); N.off.add(ev.name); N.told.add(ev.name); N.byHand.add(ev.name); G.say(`Computer: ${ev.name} breaker open, no power.`, 'warn'); sound.powerDown(); }
  else if (ev.type === 'brownout') { powerNews().off.add(ev.name); sound.powerDown(); }
  else if (ev.type === 'powered') { const N = powerNews(); N.off.delete(ev.name); if (N.byHand.delete(ev.name)) N.next = 0; sound.powerUp(); }
  else if (ev.type === 'scram') { G.say(ev.why === 'overheat' ? 'Computer: reactor overheating, output cut to 40 %. Open the coolant valve.' : 'Engineering: reactor scrammed. Output zero.', 'warn'); sound.powerDown(); }
  else if (ev.type === 'space') {   // js/space.js: arriving, dropping out of warp, scan results, a new system ahead
    const SAY = { arrive: [`Helm: arriving at ${inSentence(ev.name)}. All stop.`, 'comp'], dropout: [`Helm: dropping out of warp, ${inSentence(ev.name)} ahead.`, 'comp'], manual: ['Helm: autopilot off, flying by hand.', 'comp'], targetgone: ['Helm: the ship we were heading for is gone. All stop.', 'comp'],
      scan: [`Science: ${ev.name}, ${ev.kind}, ${{ passive: 'identified', active: 'scanned', survey: 'surveyed' }[ev.mode]}.${ev.finds?.length ? ` Found: ${ev.finds.join(', ')}.` : ' Nothing new.'}`, ev.finds?.length ? 'good' : 'comp'],
      scanlost: [`Science: lost the scan of ${inSentence(ev.name)}.`, 'warn'], sector: [`Helm: we have left the system. Long-range sensors show the ${ev.name} ahead.`, 'comp'],
      jump: [`Helm: warp jump to ${ev.name}, ${(+ev.ly).toFixed(1)} light years. About ${ev.secs} seconds.`, 'comp'], jumplost: [`Helm: out of warp. The jump to ${ev.name} is lost.`, 'warn'],
      system: [`Helm: arriving in the ${ev.name}. ${ev.desc ? ev.desc[0].toUpperCase() + ev.desc.slice(1) + '.' : ''} All stop.`, 'good'] }[ev.what];
    if (ev.what === 'system') sound.warp?.(false);
    if (SAY && !(ev.what === 'sector' && G.duty?.ep?.tense)) G.say(SAY[0], SAY[1]); if (ev.what !== 'manual' && ev.what !== 'dropout') saveShip();   // the view ahead can wait while a story holds its breath
  }
  else if (ev.type === 'traffic') {   // js/traffic.js: hails, docking, trades, distress calls, raiders and phaser fire
    if (['hit', 'miss'].includes(ev.what)) { if (G.lead) sayEvery('shots', 12, ev.text, ev.tone || 'comp'); }   // every shot is heard and felt; how the shields stand is said now and then
    else if (G.lead || !['fire_hit', 'fire_miss'].includes(ev.what)) G.say(ev.text, ev.tone || 'comp');   // shot by shot only for whoever is on the bridge: the rest of the ship feels it
    if (['fire_hit', 'fire_miss', 'friendly_fire', 'miss'].includes(ev.what)) sound.phaser?.();
    if (ev.what === 'hit' || ev.what === 'hull') { sound.phaser?.(); sound.hit?.(); P.shake = Math.max(P.shake, ev.what === 'hull' ? 0.6 : 0.3); if (ev.what === 'hull') flash('#c00', 0.25); }
    if (ev.what === 'attack' || ev.what === 'contact') { if (G.shipCore?.alert.level !== 'red' && ev.what === 'attack') { G.raidRed = true; try { panelCtx.condition('red'); } catch (er) { G.shipCore?.setAlert('red'); } } else sound.klaxon?.(); }
    if (G.raidRed && ['disabled', 'escaped', 'gone'].includes(ev.what)) raidOver();   // the fight is over: the red alert it raised comes down
    if (['saved', 'trade', 'disabled', 'escaped', 'comply', 'bluff_ok'].includes(ev.what)) saveShip();
  }
  else if (ev.type === 'heat') G.say('Computer: reactor core heat high. Open the coolant valve or lower the setting.', 'warn');
  else if (ev.type === 'jolt') {   // inertial dampers down: a change of speed throws the deck (the same kick as a helm lurch)
    const a = Math.random() * 6.28, k = 3.2 * ev.k * (G.fx.knockMul || 2.1); if (!G.seat) { P.kbx += Math.cos(a) * k; P.kbz += Math.sin(a) * k; } P.shake = Math.max(P.shake, 0.3 * ev.k * 2); sound.thud(0.3 * ev.k + 0.1);
    if (ev.k >= 1 && !G.seat) { G.hp = Math.max(Math.min(1, G.hp), G.hp - 3); flash('#c00', 0.2); } G.say(ev.why === 'warp' ? 'The deck heaves: the dampers are down.' : 'The deck shoves under you: the dampers are down.', 'warn'); }
  else if (ev.type === 'dampers') G.say(ev.on ? 'Engineering: inertial dampers on.' : 'Engineering: inertial dampers off. Brace for any change of speed.', ev.on ? 'comp' : 'warn');
  else if (ev.type === 'air') G.say(ev.level === 'clear' ? 'Computer: air quality back to normal.' : ev.level === 'stale' ? `Computer: CO2 at ${(Math.round(ev.co2 / 100) * 100).toLocaleString('en-US')} ppm. The scrubbers are falling behind.` : `Computer: CO2 at ${(Math.round(ev.co2 / 100) * 100).toLocaleString('en-US')} ppm. Air not safe to breathe for long.`, ev.level === 'clear' ? 'good' : 'warn');
  else if (ev.type === 'fix') G.say(FIX_SAY[ev.key]?.[ev.on ? 1 : 0] || `Computer: ${ev.key} ${ev.on ? 'on' : 'off'}.`, ev.exposed ? 'warn' : 'comp');
  else if (ev.type === 'holo') G.say(ev.program === 'off' ? 'Computer: holo-playroom program ended.' : `Computer: holo-playroom running "${ev.program}".`, 'comp');
  else if (ev.type === 'airlock') G.say(ev.state === 'outer' ? 'Computer: airlock chamber open to space.' : ev.state === 'inner' ? 'Computer: airlock inner door open.' : 'Computer: airlock sealed.', ev.state === 'outer' ? 'warn' : 'comp');
  else if (ev.type === 'shields') {   // a flickering grid drops them and raises them again: that is told once a minute, an order always
    if (ev.why) { G.shieldsCut = true; sayEvery('shieldsno', 60, `Computer: shields cannot be raised, ${ev.why}.`, 'comp'); }
    else if (ev.up && G.shieldsCut) { G.shieldsCut = false; sayEvery('shieldsback', 60, 'Computer: shields up.', 'comp'); }
    else G.say(ev.up ? 'Computer: shields up.' : 'Computer: shields down.', 'comp');
  }
}
function crewRespond(ev) {
  const S = G.sim; if (!S || !G.roster) return; const R = G.crewResp && G.crewResp.seed === G.runSeed ? G.crewResp : (G.crewResp = new CrewResponse({ seed: G.runSeed }));
  const people = G.roster.people.filter(p => !p.isPlayer && p !== G.player && !['dead', 'corpse', 'evacuated'].includes(p.status));
  const r = R.on(ev, { people, where: (p) => S.where(p), overridden: (p) => S.overridden(p), t: G.time || 0 });
  for (const o of r.orders) S.redirect(o.person, o.room, o.spot, o.secs, o.activity, { prio: o.prio });
  if (r.bark) { let best = null, bd = 12; for (const e of ents) if (e.simmed && e.person && !e.board && !asleep(e)) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < bd) { bd = d; best = e; } }
    if (best) { G.say(`${best.person.short}: ${r.bark.line}`, 'npc'); try { speak(best.person, r.bark.line, { gain: Math.max(0.3, 1.1 - 0.08 * bd) }); } catch (er) { } } }
  return r;
}
G.crewRespond = crewRespond;
const cap1 = (s) => s[0].toUpperCase() + s.slice(1);
const FIX_SAY = { bayDoors: ['Computer: shuttle bay doors shut.', 'Computer: shuttle bay doors opening.'], bayField: ['Computer: shuttle bay force field down.', 'Computer: shuttle bay force field up.'], brig: ['Security: brig force fields down.', 'Security: brig force fields up.'], sensors: ['Computer: internal sensors off.', 'Computer: internal sensors on.'], holoSafe: ['Computer: holo-playroom safeties off. Injuries possible.', 'Computer: holo-playroom safeties on.'] };
// ---- station panels (js/panels.js): sit or stand at a station, the panel opens, the world keeps running
const STATION_SAY = { helm: 'You take the helm.', nav: 'You sit at navigation.', ops: 'You sit at operations.', command: 'You take the command chair.', comms: 'You sit at communications.', science: 'You sit at the science station.', reactor: 'Reactor control.', power: 'EPS distribution panel.', coolant: 'Coolant loop controls.', fields: 'Field generator controls.', life: 'Life support controls.', damage: 'Engineering: damage control.', transporter: 'Transporter controls.', security: 'You sit at the security desk.', shuttlebay: 'Shuttle bay control.', holo: 'Holo-playroom controls.', replicator: 'The replicator chimes, ready.', airlock: 'Airlock controls.', computer: 'Computer core access.', sickbay: 'Sickbay: biobed controls.' };
function sitAt(lp, pid) {
  if (!G.panels || G.phase !== 'play' || P.cart || G.carry) return false;
  const x = (lp.tx + 0.5) * 2.5, z = (lp.ty + 0.5) * 2.5; if (Math.hypot(x - P.x, z - P.z) > 3.4) return false;
  if (!G.panels.show(pid)) return false; sound.panel(true);
  P.yaw = Math.atan2(-(x - P.x), -(z - P.z)); P.pitch = -0.28; P.vx = 0; P.vz = 0; G.seat = { pid, kind: lp.kind, tx: lp.tx, ty: lp.ty };
  G.say(STATION_SAY[pid] || 'Station panel.', 'comp'); return true;
}
function standUp() { G.seat = null; sound.panel(false); }
// what the panels reach beyond the ship core (js/panels.js ctx)
const panelCtx = {
  say: (m, c) => G.say(m, c),
  now: () => G.time || 0,
  missionChanged: () => saveShip(),
  eventsChanged: () => saveShip(),
  alerts: () => G.comms?.alerts || null,
  plan: () => G.ship?.plan || null,
  decks: () => G.ship?.decks || 5,
  orderCrew(r) {   // js/research.js order: { dept, room, text }
    const pick = missionCrew(r.dept, r.room, 300, 'mission'), who = pick[0];
    G.say(`You: ${DEPT_SAY[r.dept] || r.dept}, ${r.text.replace(/^[A-Z][a-z]+ to (the |sickbay)?/, (m, place) => place ? `to ${place}` : '')}.`, 'comp');
    if (who) later(() => { G.say(`${who.short}: Aye. On my way${pick.length > 1 ? ` with ${pick[1].short}` : ''}.`, 'npc'); try { speak(who, 'Aye. On my way.', { gain: 0.6 }); } catch (er) { } }, 900);
    else G.say(`Computer: no one from ${DEPT_SAY[r.dept] || r.dept} free. Logged as ordered.`, 'warn');
  },
  survivors(n) { const pick = missionCrew('medical', 'sickbay', 400, 'mission'); later(() => G.say(`${pick[0]?.short || 'Medical'}: ${n} survivors aboard. Taking them to sickbay.`, 'npc'), 1200); },
  goAway(by) { return startAway(by); },   // js/panels.js away team buttons (transporter room, shuttle bay)
  pilotView() { if (G.seat?.pid !== 'helm') return G.say('The outside view is at the helm.', 'warn'); if (!G.pilot) G.pilot = new PilotView({ renderer, getCore: () => G.shipCore, getHull: () => G.ship?.hull, say: (m, c) => G.say(m, c), onExit: () => G.say('Back at the helm console.', 'comp') }); G.pilot.open(); },
  takeFind(it) {   // the transporter pad: a find beamed aboard goes into your hands (G put it down, like anything you carry)
    if (G.carry) { G.say(`Your hands are full (${G.carry.name}). [G] to put it down first.`, 'warn'); return false; }
    G.carry = { name: it.name, real: it.name, item: classifyItem(it.name, it.name), from: `transporter pad, from ${it.from}` }; sound.pickup?.(); G.say(`You take: ${plainName(it.name)}. [G] put it down`, 'good'); return true;
  },
  condition(v) {   // the bridge sets the condition through the ship's alert system: klaxon, PA, crew to stations, lockdown (js/alerts.js, comms.js)
    const A = G.comms?.alerts, C = G.shipCore; if (!A) return C?.setAlert(v); C.setAlert(null);
    const o = { source: 'bridge', byPerson: G.player, reason: 'Ordered from the bridge' };
    if (v === 'red') { A.raise('red', o); A.clear('yellow'); } else if (v === 'yellow') { A.raise('yellow', o); A.clear('red'); } else { A.clear('red'); A.clear('yellow'); }
    if (['trouble', 'fix'].includes(G.duty?.ep?.s.stage)) storyAlert(true);   // the story's own alert is not the bridge's to take down
    C.updateAlert(A.condition()); if (C.alert.level !== v) { const t = A.top(); G.say(`Condition stays ${C.alert.level}: ${t ? t.def.label.toLowerCase() : 'an active alert'}.`, 'warn'); }
  },
  announce(text) { const m = G.comms?.bus.send({ from: commParty(G.player), to: ALL_PARTY, text, priority: 'routine', channel: 'comm' }); G.say(`You, ship-wide: ${text}`, 'comp'); return m; },
  openRadio() { G.comms?.hud?.openPanel('radio'); },
  faults: () => (G.shipState?.faulted() || []).map(s => ({ id: s.id, name: s.name, status: G.shipState.status(s.id) })),
  repairs: () => { const j = G.repair?.status().jobs || []; return j.length ? j.map(x => `${SYS[x.sys]?.name || x.sys} ${x.state}${x.lead ? ` (${x.lead})` : ''} ${x.pct} %`).join(', ') : null; },
  sendTeam() {   // damage control: a repair team to the worst fault nobody is on yet
    const S = G.shipState, R = G.repair; if (!S || !R) return G.say('Engineering: no repair crew to send.', 'warn');
    const open = new Set((R.status().jobs || []).map(j => j.sys)), f = S.faulted().filter(s => !open.has(s.id)).sort((a, b) => S.hp(a.id) - S.hp(b.id))[0];
    if (!f) return G.say(S.faulted().length ? 'Engineering: every fault already has a team on it.' : 'Engineering: nothing to repair. All systems nominal.', 'comp');
    R.request(f.id); G.say(`Engineering: repair team to ${f.name}.`, 'comp'); return f.id;
  },
  beamTo(i) {   // the transporter: you to another deck's pad (or its ladder well, or its lift car); the same fade as the ladder
    const D = G.ship?.decks || 5; if (!(i >= 0 && i < D) || G.phase !== 'play') return false; if (i === G.shipDeck) { G.say('Transporter: you are on that deck already.', 'comp'); return false; }
    if (G.carry) { G.say('Transporter: put down what you carry first. Cargo goes by the cargo pad.', 'warn'); return false; }
    G.panels?.hide?.(); standUp(); G.phase = 'lift'; sound.beam?.('out'); flash('#9cf', 0.5); fade(1, 400);
    later(() => { loadDeck(i + 1); deckPrograms(); standBeside('pad', 'transporter'); sound.beam?.('in');
      P.vx = P.vz = 0; P.pitch = 0; G.phase = 'play'; fade(0, 500); G.say(`You materialise on Deck ${i + 1}.`, 'good'); }, 600);
    return true;
  },
  replicate(what, label) {   // a tool to your belt, a cup or tray to your hands
    if (['cup', 'glass', 'tray'].includes(what)) { if (G.carry) { G.say(`Your hands are full (${G.carry.name}).`, 'warn'); return false; }
      const name = { cup: 'cup of coffee, black', glass: 'glass of synthehol', tray: 'meal tray, hot' }[what]; G.carry = { name, real: name, item: classifyItem(name, name), own: what === 'tray' ? 'Eat' : 'Drink' }; G.say(`The replicator hums. ${cap1(name)}. [G] put it down.`, 'good'); return true; }
    const K = G.kit; if (!K || !HANDHELDS[what]) { G.say('Replicator: pattern not on file.', 'warn'); return false; }
    if (K.belt.length >= 5) { G.say('Your belt is full: five things. Stow one first.', 'warn'); return false; }
    K.add(newInstance(what, G.runSeed + 977 + (G.repN = (G.repN || 0) + 1))); G.say(`The replicator hums. ${label}, on your belt.`, 'good'); return true;
  },
  terminal() { G.panels?.hide?.(); standUp(); terminalMenu(); },
  medScan() { const t = `Biobed: health ${Math.round(G.hp)} of ${G.maxHp}, stamina ${Math.round(G.stamina)} %.${G.hp < G.maxHp * 0.5 ? ' Treatment advised.' : ' No treatment needed.'}`; G.say(t, 'comp'); return t; },
  heal(n, msg) { if (G.hp >= G.maxHp) { G.say('Biobed: no injuries to treat.', 'comp'); return 0; } const was = G.hp; G.hp = Math.min(G.maxHp, G.hp + n); sound.heal?.(); G.say(`${msg} (+${Math.round(G.hp - was)} health)`, 'good'); updateHUD(); return G.hp - was; },
  lastMessage() { const m = G.comms?.bus.recent(1)[0]; return m ? `${m.from?.short || '?'}: ${String(m.text).replace(/^(.{44}\S*)\s.+$/, '$1…')}` : null; },
  internalScan(grain) {
    const n = G.ship?.decks || 5, by = []; let all = 0;
    for (let d = 1; d <= n; d++) { const k = (G.sim ? G.sim.bodies(d, true).size : 0) + (d === G.shipDeck + 1 ? 1 : 0); all += k; by.push(k); }   // with the ones walking, and you
    const lifts = G.sim ? G.sim.inTransit().filter(t => t.lift).length : 0; all += lifts;
    const text = grain === 'fine' ? `Internal scan: ${all} crew aboard. ${by.map((k, i) => `Deck ${i + 1}: ${k}`).join(', ')}${lifts ? `, in the lifts: ${lifts}` : ''}.` : `Internal scan (coarse): about ${Math.round(all / 5) * 5} life signs aboard.`;
    G.say(text, 'comp'); return text;
  },
};
// ---- away teams (js/away.js): the site's own 3D world while the team is out. The ship runs on without you (crew sim, duties), but no ship
// events start and no crew bodies are built; what you pick up goes to the transporter pad when you come back (space.hold)
const AWT = () => G.shipCore?.away || null;
function awayDeck(type) { const ds = G.shipDecks || [], i = ds.findIndex(s => s.data.rooms?.some(r => r.type === type)); return i >= 0 ? i : G.shipDeck; }   // the deck with the transporter room / shuttle bay
function standBeside(kind, type) {   // after loadDeck: step off a prop (the pad is solid) to a free tile beside it, else into its room, else the ladder well / lift
  const d = world.d, pr = d.props.find(p => p.kind === kind), w = d.ladderWell;
  const free = pr && [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [2, 0], [0, -2], [-2, 0]].map(([a, b]) => [pr.tx + a, pr.ty + b]).find(([x, y]) => { const [cx, cz] = world.center(x, y); return !world.solid(x, y) && !ents.some(e => e.kind === 'crew' && Math.hypot(e.x - cx, e.z - cz) < 0.8); });
  const inRoom = !free && type && d.openTiles.find(([x, y]) => d.room[y]?.[x] === type && !world.solid(x, y));
  if (free) { const [cx, cz] = world.center(free[0], free[1]); P.x = cx; P.z = cz; P.yaw = Math.atan2(-(pr.tx - free[0]), -(pr.ty - free[1])) + Math.PI; }
  else if (inRoom) { const [cx, cz] = world.center(inRoom[0], inRoom[1]); P.x = cx; P.z = cz; }
  else if (w) { const [cx, cz] = world.center(w[0] + w[2], w[1] + w[3]); P.x = cx; P.z = cz; } else { P.x = world.liftPos.x; P.z = world.liftPos.z; }
}
function startAway(by) {
  const W = AWT(), C = G.shipCore, sp = C?.space; if (!W || !sp || G.phase !== 'play') return { ok: false, why: 'Not now.' }; if (['trouble', 'fix'].includes(G.duty?.ep?.s.stage)) { G.say('Not now. Every hand is needed aboard.', 'warn'); return { ok: false, why: 'Every hand is needed aboard.' }; }
  if (G.carry) { G.say(`Your hands are full (${G.carry.name}). [G] to put it down first.`, 'warn'); return { ok: false, why: 'Hands full.' }; }
  const team = W.pickTeam(G.roster, G.player), r = W.go(sp.focus, sp, C, team, by, G.time || 0); if (!r.ok) { G.say(r.why, 'warn'); return r; }
  if (C.flight.kms > 1 || C.helm.impulse > 0 || C.helm.warp > 0) { sp.auto = false; C.allStop(); G.say('Helm: all stop. Holding here until the team is back.', 'comp'); }   // she used to fly on, even to warp, and beam you up from there
  G.panels?.hide?.(); standUp(); if (G.sites?.active) G.sites.cancel('left the ship'); clearJobGo(); G.phase = 'lift';
  const names = team.map(m => m.person.short).join(', '), who = `you${names ? `, ${names}` : ''}`;
  if (by === 'shuttle') { G.say(`Shuttle away to ${r.trip.name}: ${who}. Down in ${r.secs} seconds.`, 'comp'); sound.shuttle?.(true); fade(1, 900); later(() => showFlight(G.ship.name, r.trip.name, r.secs - 0.9), 900); later(() => loadSite(r.trip), r.secs * 1000); }
  else { G.say(`Energize. Away team to ${r.trip.name}: ${who}.`, 'comp'); sound.beam?.('out'); flash('#9cf', 0.5); fade(1, 400); later(() => loadSite(r.trip), 600); }
  saveShip(); return r;
}
function awayMarker(by) {   // where you came down: a ring on the ground (and a light) to come back to
  const g = new THREE.Group(), col = by === 'shuttle' ? 0xf7a541 : 0x9cd0ff;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: col })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.04; g.add(ring);
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 2.4, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })); glow.position.y = 1.2; g.add(glow);
  const L = new THREE.PointLight(col, 3, 7, 1.6); L.position.y = 1.6; g.add(L); return g;
}
function loadSite(trip) {
  hideFlight();
  const W = AWT(); if (!W || W.trip !== trip) { G.phase = 'play'; fade(0, 400); return; }
  const C = G.shipCore, p = C.space.poi(trip.poi), d = p && siteData(p, trip.kind); if (!d) { W.abandon(); G.phase = 'play'; fade(0, 400); G.say('Nowhere to set down.', 'warn'); return; }
  saveDeckState(); clearRider(); G.hud2?.setHint(''); if (trip.by === 'shuttle') sound.shuttle?.(false); else sound.beam?.('in');
  clearLevel(); decals.clear(); sparks.clear(); steam.clear(); smoke.clear();
  resetMover(P); rope.visible = hook.visible = false; G.haul?.dispose(); G.haul = null;
  d.visit = 1; d.flooded = false; G.fieldCache = null;
  W.placeFinds(findTiles(d, trip.finds.length));
  const S = SITES[trip.kind], site = { ...G.ship, ...(d.pal || S.pal), name: d.siteName };
  world = new World(d, site); giUse(world, TS, renderer); scene.add(world.group); world.setFancy(CFG.quality === 'high');
  if (trip.kind === 'caves' && LOOK.value > 0.5) caveSkin(world, d.pal || S.pal);   // rock in place of the ship's walls (js/caveskin.js)
  world.nearFn = (x, z, r) => Math.hypot(P.x - x, P.z - z) < r || ents.some(e => e.mesh && Math.abs(e.x - x) < r && Math.abs(e.z - z) < r && Math.hypot(e.x - x, e.z - z) < r);
  if (world.lift) world.lift.visible = false; if (world.liftLight) world.liftLight.visible = false;   // no tubelift on a planet
  scene.fog = new THREE.FogExp2(site.fog, site.fogD); G.fogBase = site.fogD; scene.background = new THREE.Color(site.fog);
  post?.setGradeFor(site, null, { instant: true, mode: G.mode }); hemi.color.set(site.light); hemi.groundColor.set(site.floor); lamp.color.set(site.light);
  const [sx, sy] = d.start; [P.x, P.z] = world.center(sx, sy);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => d.grid[sy + dy]?.[sx + dx] === 0), [dx, dy] = dirs[0] || [1, 0];
  P.yaw = Math.atan2(-dx, -dy); P.pitch = 0; P.vx = P.vz = 0; world.reveal(P.x, P.z, 3);
  const rnd = d.rnd || Math.random, add = (kind, x, z, mesh, extra = {}) => { mesh.position.x = x; mesh.position.z = z; scene.add(mesh); const e = { kind, mesh, x, z, t: rnd() * 6, ...extra }; ents.push(e); return e; };
  trip.finds.forEach((f, i) => { if (f.got) return; const [cx, cz] = world.center(f.tile[0], f.tile[1]); add('awayfind', cx, cz, makeItem('chip'), { idx: i }); });
  add('awayexit', P.x, P.z, awayMarker(trip.by));
  trip.team.forEach((m, i) => { const mesh = makeSurvivor(rnd, m.person) || makeCrew(0x2a5fb0); mesh.userData.rank = m.person.short; const side = [-1, 1, 0][i % 3] * 0.75, q = { x: P.x, z: P.z, y: 0 }; for (const ah of [2.6 + (i % 3) * 0.5, 1.7, -1.4]) { q.x = P.x + dx * ah - dy * side; q.z = P.z + dy * ah + dx * side; if (!world.solidAt(q.x, q.z) && world.los(P.x, P.z, q.x, q.z)) break; }   // down with you a few steps ahead, not in your face
    world.resolve(q, 0.3); const e = add('awaymate', q.x, q.z, mesh, { person: m.person, k: i }); e.mesh.rotation.y = Math.atan2(P.x - q.x, P.z - q.z); });
  world.setLiftOpen(false); world.setAlert(false); world.setPower(!!trip.power); sound.setPower(!!trip.power);
  P.torch = !trip.power; torch.visible = P.torch; if (beamCone) beamCone.visible = P.torch && CFG.quality === 'high';
  G.blackout = 0; G.blackT = 1e9; G.lurchT = 1e9; G.repairT = 0; G.hints = { tube: 1 };
  G.away = { trip, data: d, trail: [[P.x, P.z]], label: S.name };
  $('decklbl').textContent = trip.name; $('shipname').textContent = `Away from ${G.ship.name}`;
  G.phase = 'play'; fade(0, 600); deckPrograms(); updateHUD();
  const n = trip.finds.length;
  G.say(`${trip.by === 'shuttle' ? 'Shuttle down' : 'You materialise'} on ${trip.name}. ${n ? `${n} find${n > 1 ? 's' : ''} to pick up.` : 'Nothing to find here.'} ${trip.by === 'shuttle' ? '[E] at the shuttle flies you home.' : '[U] beams you up.'}`, 'good');
}
function mateStep(e, dt, d, tr) {   // the team follows your trail, a few steps apart, and stops short of you
  const H = e.mesh.userData.human, tgt = tr[Math.max(0, tr.length - 1 - (e.k + 1) * 4)], dx = tgt[0] - e.x, dz = tgt[1] - e.z, dist = Math.hypot(dx, dz);
  let v = 0, a;
  if (dist > 0.15 && d > 1.9 + e.k * 0.6) { v = Math.min(dist * 2, d > 6 ? 3.4 : 1.4); const s = Math.min(dist, v * dt); e.x += dx / dist * s; e.z += dz / dist * s; a = Math.atan2(dx, dz); }
  else a = Math.atan2(P.x - e.x, P.z - e.z);
  if (d < 1.1) {   // you walk into them: they step aside, to whichever side of your view they are on
    const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), sd = (e.x - P.x) * -fz + (e.z - P.z) * fx >= 0 ? 1 : -1, s = (1.1 - d) * 4 * dt, q = { x: e.x - fz * sd * s + (e.x - P.x) * s, z: e.z + fx * sd * s + (e.z - P.z) * s, y: 0 }; world.resolve(q, 0.3); e.x = q.x; e.z = q.z;
  }
  let da = a - e.mesh.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); e.mesh.rotation.y += da * Math.min(1, dt * (v ? 6 : 2));
  e.mesh.position.x = e.x; e.mesh.position.z = e.z;
  if (H) { const clip = v > 2.2 ? 'jog_fwd' : v > 0.1 ? 'walk' : 'idle'; if (e.clip !== clip) { try { H.play(clip, { fade: 0.25 }); } catch (er) { H.play('idle'); } e.clip = clip; } if (d < 22) { liveFace(H, e.t, e.mesh.id); H.update(dt); } }
  else animateCrew(e.mesh, e.t);
}
function awayTick(dt) {
  const A = G.away, W = AWT(); if (!A || !W?.trip || G.phase !== 'play') return;
  const tr = A.trail, last = tr[tr.length - 1]; if (Math.hypot(P.x - last[0], P.z - last[1]) > 0.4) { tr.push([P.x, P.z]); if (tr.length > 200) tr.shift(); }
  let near = null, nd = 1e9;
  for (const e of ents.slice()) {
    const d = Math.hypot(e.x - P.x, e.z - P.z);
    if (e.kind === 'awayfind') {
      e.mark = Math.max(0, (e.mark || 0) - dt); e.mesh.rotation.y += dt * 2; e.mesh.position.y = 0.9 + Math.sin(e.t * 2) * 0.08 + (e.mark ? Math.abs(Math.sin(e.t * 5)) * 0.35 : 0);
      if (d < 1.2) { const f = W.collect(e.idx, G.shipCore.space); scene.remove(e.mesh); ents.splice(ents.indexOf(e), 1); if (f) { sound.pickup?.(); const left = W.left(); G.say(`Picked up: ${f.name}. ${left ? `${left} more here.` : 'That is everything here.'}`, 'good'); } }
      else if (d < nd) { nd = d; near = e; }
    } else if (e.kind === 'awaymate') mateStep(e, dt, d, tr);
    else if (e.kind === 'awayexit') e.mesh.children[0].rotation.z += dt * 0.8;
  }
  for (const l of W.help(dt, { near: near ? { dist: nd, dx: near.x - P.x, dz: near.z - P.z } : null, hp: G.hp, maxHp: G.maxHp })) {
    G.say(`${l.who.short}: ${l.text}`, 'npc'); try { speak(l.who, l.text, { gain: 0.7 }); } catch (er) { }
    if (l.mark && near) near.mark = 6;
    if (l.power) { world.setPower(true); sound.setPower(true); P.torch = false; torch.visible = false; if (beamCone) beamCone.visible = false; }
    if (l.heal && G.hp < G.maxHp) { G.hp = Math.min(G.maxHp, G.hp + l.heal); sound.heal?.(); updateHUD(); }
  }
}
function awayExitNear() { const x = ents.find(e => e.kind === 'awayexit'); return x && Math.hypot(x.x - P.x, x.z - P.z) < 2.4; }
function awayPrompt() {
  const T = AWT()?.trip; if (!T) return ''; const got = T.finds.filter(f => f.got).length;
  if (awayExitNear()) return T.by === 'shuttle' ? `[E] Fly home (${got} of ${T.finds.length} finds)` : `[E] Beam up (${got} of ${T.finds.length} finds)`;
  if (conduitOn()) return '';   // the plate on the left counts the finds; the line stays free for what the team says
  return `${got} of ${T.finds.length} finds${T.by === 'shuttle' ? ' · back to the shuttle to leave' : ' · [U] beam up'}`;
}
function awayInteract() {
  const T = AWT()?.trip; if (!T || G.phase !== 'play') return;
  if (awayExitNear()) {
    if (!T.finds.some(f => f.got) && AWT().left() && !(G.time - G.away.askT < 5)) { G.away.askT = G.time; G.say(`Nothing picked up yet. [E] again to ${T.by === 'shuttle' ? 'fly home' : 'beam up'} anyway.`, 'warn'); return; }   // you land on the way home: the first press must not end the trip
    endAway(); return;
  }
  const left = AWT().left(); G.say(`${left ? `${left} find${left > 1 ? 's' : ''} left here.` : 'Nothing left here.'} ${T.by === 'shuttle' ? 'Walk back to the shuttle to leave.' : '[U] beams you up.'}`, 'comp');
}
function endAway() {
  const W = AWT(), C = G.shipCore; if (!W?.trip || !G.away || G.phase !== 'play') return false;
  const r = W.back(C.space, C, G.time || 0); if (!r.ok) { G.say(r.why, 'warn'); return false; }
  G.phase = 'lift'; const shuttle = r.by === 'shuttle';
  if (shuttle) { G.say(`Shuttle lifting off from ${r.name}.`, 'comp'); sound.shuttle?.(true); fade(1, 900); later(() => showFlight(r.name, G.ship.name, r.secs - 0.9), 900); } else { G.say('Energize.', 'comp'); sound.beam?.('out'); flash('#9cf', 0.5); fade(1, 400); }
  later(() => homeFrom(r), shuttle ? r.secs * 1000 : 600); saveShip(); return true;
}
function homeFrom(r) {
  hideFlight();
  const team = (G.away?.trip.team || []).map(m => m.person).filter(p => !['dead', 'corpse', 'evacuated'].includes(p.status));
  G.away = null; const shuttle = r.by === 'shuttle'; if (shuttle) sound.shuttle?.(false); else sound.beam?.('in');
  P.torch = false; torch.visible = false; if (beamCone) beamCone.visible = false;
  { const room = shuttle ? 'shuttlebay' : 'transporter', deckNo = awayDeck(room) + 1; for (const p of team) { const st = G.sim?.st.get(p.id), at = st && G.sim.site(p, room, deckNo, { room }); if (at?.deckNo === deckNo) Object.assign(st, { ...at, room, spot: 'door', activity: 'working', free: false, transit: null }); } }   // the team steps out with you, then goes back to its day
  loadDeck(awayDeck(shuttle ? 'shuttlebay' : 'transporter') + 1); deckPrograms(); standBeside(shuttle ? 'shuttle' : 'pad', shuttle ? 'shuttlebay' : 'transporter');
  P.vx = P.vz = 0; P.pitch = 0; G.phase = 'play'; fade(0, 500);
  const n = r.items.length, what = n > 1 ? `${n} finds` : 'find'; G.say(n ? shuttle ? `Back aboard. The crew took your ${what} to the transporter pad.` : `Back aboard. Your ${what} ${n > 1 ? 'are' : 'is'} on the transporter pad.` : 'Back aboard. Nothing brought back.', 'good');   // short enough to be shown whole; each find was named when you picked it up
  if (G.duty?.career) later(() => { if (!G.away && !G.jobGo && G.duty?.order?.state === 'active') G.careerGo = true; }, 2500);   // the work you left for the trip: the guide leads back to it, and it starts when you get there
}
function towTick(dt) {   // the tractor beam holds on whatever the ship is doing, aboard or away
  const W = AWT(), C = G.shipCore; if (!W || !C?.space) return;
  for (const e of W.tick(dt, C.space, C)) {
    if (e.what === 'towed') { G.say(`Tractor beam: ${e.item.toLowerCase()} from ${e.name} reeled into the shuttle bay.`, 'good'); sound.tractor?.(); saveShip(); }
    else if (e.what === 'lost') G.say(`Tractor beam lost the ${e.item.toLowerCase()}: ${e.why}`, 'warn');
  }
}
// the bridge's view of the flight: windows and viewscreen turn and streak with it; the viewscreen's mode; its status page
let vsT = 0;
function bridgeTick(dt) {
  const C = G.shipCore; if (!C || !world) return;
  setSpaceFlight(C.flight);
  world.setFixState?.(C.fix); world.liveTick?.(dt, G.time || 0, (tx, ty) => (G.fixCycles.get(`${G.shipDeck}:${tx}:${ty}`) || 0) > (G.time || 0));   // brig fields, holo program, airlock doors, laundry running (js/world.js)
  if (world.vsMode !== C.viewscreen) world.setViewscreen(C.viewscreen);
  { const red = C.alert.level === 'red' && !G.away ? 1 : 0; if (world.alertTarget !== red) world.setAlert(red); }   // red alert: the deck's lights go red (js/world.js)
  if (C.viewscreen === 'status' && (vsT -= dt) <= 0) { vsT = 0.5; drawViewStatus(viewscreenCanvas(), C); }
}
function drawViewStatus(V, C) {
  const cv = V?.canvas; if (!cv) return; const x = cv.getContext('2d'), W = cv.width, H = cv.height, m = C.summary();
  const red = C.alert.level === 'red', yel = C.alert.level === 'yellow', acc = red ? '#ff4a3a' : yel ? '#ffd23f' : '#f7a541';
  x.fillStyle = '#05070c'; x.fillRect(0, 0, W, H); x.fillStyle = acc; x.fillRect(0, 0, 18, H); x.fillRect(0, 0, W, 34);
  x.fillStyle = '#05070c'; x.font = 'bold 22px Arial Narrow, Arial, sans-serif'; x.fillText(`${(G.ship?.name || 'Saint John').toUpperCase()} · SHIP STATUS`, 30, 25);
  x.font = '20px Arial Narrow, Arial, sans-serif'; const line = (t, y, c = '#f3d9a9') => { x.fillStyle = c; x.fillText(t, 32, y); };
  line(`CONDITION ${m.alert.toUpperCase()}`, 66, acc); line(`HEADING ${String(m.heading).padStart(3, '0')}  ·  ${m.speed.toUpperCase()}`, 94); line(`SHIELDS ${m.shields.toUpperCase()}`, 122);
  line(`REACTOR ${m.reactor} MW  ·  HEAT ${m.heat} %  ·  SPARE ${m.spare} MW`, 150);
  const groups = Object.entries(C.power).filter(([k]) => k !== 'spare'); x.font = '15px Arial Narrow, Arial, sans-serif';
  groups.forEach(([id, p], i) => { const y = 170 + i * 18, bw = 300; x.fillStyle = '#9aa7c7'; x.fillText(id.toUpperCase(), 32, y + 12); x.fillStyle = '#232838'; x.fillRect(150, y, bw, 12);
    x.fillStyle = !C.breakers[id] ? '#555b6e' : p.sat < 0.6 ? '#ff6a4d' : '#9aa7ff'; x.fillRect(150, y, bw * Math.max(0, Math.min(1, p.sat)), 12); });
  V.tex.needsUpdate = true;
}
let shipSaveT = 0;
function panelChanged(pid, id, r) {   // engineering settings are kept between shifts (js/save.js ship slot)
  sound.console(!!r?.ok);   // console acknowledge / refuse (js/audio.js)
  if (!r?.ok || !G.shipCore) return; G.fx = shipFx();
  if (G.testMode && G.mode !== 'career') return; clearTimeout(shipSaveT); shipSaveT = setTimeout(saveShip, 400);
}
const shipJSON = () => ({ core: G.shipCore.persist(), space: G.shipCore.space?.toJSON(), research: G.shipCore.research?.toJSON(), events: G.shipCore.events?.toJSON(), away: G.shipCore.away?.toJSON(), traffic: G.shipCore.traffic?.toJSON() });
function saveShip() { if (G.mode === 'career') { saveCareer(); return; } if (!G.shipCore || G.testMode || G.mode === 'roam' || G.voyageStale) return; SAVE.setShip({ ...shipJSON(), voyage: voyageJSON() }, G.ship?.hull); }   // the sector, the scans and the pad's finds are kept between shifts too
// the tab closes, or a phone puts the game away (and may never come back to it): keep the ship as she is now, not as she was at the last event
{ const keep = () => { if (G.phase === 'play' || G.phase === 'paused' || (G.mode === 'career' && ['talk', 'ride', 'select'].includes(G.phase))) saveShip(); }; addEventListener('pagehide', keep); document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); }); }
function shipCarryOver() {   // a new shift: the reactor, coolant valve and breakers are as the last watch left them
  const C = G.shipCore; if (!C || G.mode === 'roam' || (G.testMode && G.mode !== 'career')) return; const sv = G.mode === 'career' ? G.file.ship : SAVE.ship(G.ship?.hull); if (!sv?.core) return; C.loadPersist(sv.core); if (sv.space) C.space?.load(sv.space); if (sv.research) C.research?.load(sv.research, C.space);
  if (C.research?.active) { C.allStop(); C.flight.impulse = C.flight.warp = 0; }   // on a mission she waits where the last watch stopped, instead of setting off at the new watch's cruise away from the target
  if (sv.events) C.events?.load(sv.events); if (sv.away) C.away?.load(sv.away); if (sv.traffic) C.traffic?.load(sv.traffic); C.traffic?.sync(C.space);
  const open = Object.entries(C.breakers).filter(([, v]) => !v).length, r = C.reactor;
  if (open || r.setting < 1 || Math.abs(r.coolant - 0.7) > 0.01) later(() => G.say(`Engineering log: reactor ${Math.round(r.setting * 100)} %, coolant valve ${Math.round(r.coolant * 100)} %${open ? `, ${open} breaker${open > 1 ? 's' : ''} open` : ''}.`, 'comp'), 4000);
}
// The same few systems break and get patched all through a bad watch. The whole message (what, where, how far) once in a while; in between, one short line
// when it goes down again; the board lists it all the time.
const FAULT_QUIET = 240, FAULT_AGAIN = 75;
function faultNews(ev, off) {
  const F = (G.faultSaid ||= {})[ev.id] ||= {}, k = off ? 'off' : 'deg', t = G.time, since = (x) => t - (x ?? -1e9);
  if (since(F[k]) > FAULT_QUIET && !(k === 'deg' && since(F.off) < FAULT_QUIET)) { F[k] = F.any = t; return 'full'; }
  if (off && ev.was !== 'offline' && since(F.any) > FAULT_AGAIN) { F.any = t; return 'again'; }
  return '';
}
function onShipEvent(ev) {
  if (ev.type === 'repair' && !ev.npc) G.phases?.onRepair(ev.id);   // crew patches (js/repair.js) call onRepair(sys, { npc: true }) themselves
  if (ev.quiet || !world || G.phase !== 'play') return;
  G.fx = shipFx();
  const r = repairPts.find(r => r.sys === ev.id);
  if (ev.type === 'fault') {
    const dist = r ? Math.round(Math.hypot(r.x - P.x, r.z - P.z)) : null;
    const off = ev.status === 'offline', know = G.fx.comms < 2 || ev.id === 'comms', how = know ? faultNews(ev, off) : '';   // what broke stays readable even when the comms are the thing that broke
    if (how === 'full') G.say(`${ev.name} ${be(ev.name)} ${off ? 'offline' : 'failing'}.` + (r ? ` Mend ${be(ev.name) === "are" ? "them" : "it"} at ${/^junction/i.test(r.where) ? "" : "the "}${r.where.replace(/^the /i, "")}, ${dist < 2 ? 'right here' : `${dist} m away`}.` : ''), 'warn');
    else if (how === 'again') G.say(`${ev.name} ${be(ev.name)} offline again.`, 'warn');
    if (G.away) { sound.chirp(); updateFaultHud(); return; }   // heard over the comms: no sparks and no dark on the planet
    sound.zap(); sound.chirp(); P.shake = Math.max(P.shake, 0.15);
    if (r) for (let i = 0; i < 30; i++) sparks.add(r.x, r.y, r.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, SPARK, 0.6);
    if (ev.id === 'eps' || ev.id === 'reactor') { G.blackT = Math.min(G.blackT, 0.5); sound.powerDown(); }
    if (ev.id === 'emh' && ev.status === 'offline') for (const e of ents) if (e.kind === 'emh') e.mesh.visible = false;
  } else if (ev.type === 'repair') {
    const F = (G.faultSaid ||= {})[ev.id] ||= {}; if (!ev.npc) { G.faultSaid[ev.id] = {}; const drain = ev.id === 'life' && G.duty?.ep?.s.stage === 'trouble' && !G.duty.ep.s.open; G.say(drain ? 'It will not hold. Something else is taking the power.' : `${ev.name} restored.`, drain ? 'warn' : 'good'); }
    else if (ev.id === 'life' && G.duty?.ep?.s.stage === 'trouble') return;
    else if (G.time - (F.patch ?? -1e9) > FAULT_QUIET) { F.patch = G.time; G.say(`The crew have patched up ${ev.name}. ${be(ev.name) === 'are' ? 'They still want' : 'It still wants'} a proper repair.`, 'good'); }
    if (ev.id === 'reactor' || ev.id === 'eps') sound.powerUp(); else sound.ding();
    if (ev.id === 'emh') for (const e of ents) if (e.kind === 'emh') e.mesh.visible = true;
  }
  updateFaultHud();
}
function updateShipSystems(dt) {
  neglectTell(); powerTell(dt);
  if (G.raidRed && !['closing', 'demand', 'attack', 'fleeing', 'leaving'].includes(G.shipCore?.traffic?.raider(G.shipCore.space)?.ship.state)) raidOver();   // it ended while you rode the lift or talked, or she jumped away: nobody heard the event
  const S = SHIP(); if (!worldPaused()) { S.tick(dt, { deckTime: G.deckTime, tension: 0, deck: G.deck }); G.shipCore?.tick(dt, G.comms?.alerts?.condition()); } bridgeTick(dt); G.fx = shipFx();
  const t = performance.now() / 1000;
  // repair: E at a faulted point opens the close-up (mendByHand); the key held without it (tests) still fills the bar
  const rp = nearestRepair();
  if (G.mend && G.hands?.bench) { const m = G.mend; G.repair?.assist(m.sys, dt); if (S.status(m.sys) === 'nominal') { G.mend = null; const b = G.hands.bench; G.hands.close(true); b.cancel(); G.hands.bench = null; G.say(`${SYS[m.sys].name}: the repair crew finished it with you.`, 'good'); } }
  if (rp && keys.KeyE && P.grounded && !G.hands?.open) {
    G.repairT += dt; G.repair?.assist(rp.sys, dt);   // a crew member already working it: your hands add speed to theirs
    G.repSparkT = (G.repSparkT || 0) - dt; if (G.repSparkT <= 0) { G.repSparkT = 0.35; for (let i = 0; i < 6; i++) sparks.add(rp.x, rp.y, rp.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, SPARK, 0.4); sound.zap(); }
    if (G.repairT >= repairTime(rp)) { G.repairT = 0; S.repair(rp.sys); }
  } else G.repairT = rp ? Math.max(0, G.repairT - dt * 0.3) : 0;
  $('repbar').style.opacity = G.repairT > 0 && rp ? 1 : 0; if (rp) $('repbar').firstElementChild.style.width = Math.min(100, G.repairT / repairTime(rp) * 100) + '%';
  // faulted hardware sparks, steams and blinks
  for (const r of repairPts) {
    const st = S.status(r.sys); if (r.lamp) setLamp(r.lamp, st, t);
    if (r.door) { const want = (rp === r && G.repairT > 0) || G.mend === r || G.repair?.workingOn(r.sys) ? 1 : 0; if (want || r.open > 0.001) { r.open += (want - r.open) * Math.min(1, dt * 3); setJunctionDoor(r, r.open); } }   // the junction door opens while someone works at it (docs/propart-integration.md request 2)
    if (!r.lamp) { r.obj.visible = st !== 'nominal'; r.obj.rotation.y = t * 2; r.obj.material.color.set(G.repair?.workingOn(r.sys) && Math.sin(t * 6) > 0 ? 0x40e0ff : st === 'offline' ? 0xff3020 : 0xffa020); }   // cyan blink: being worked
    if (st === 'nominal') continue;
    r.fxT = (r.fxT || Math.random() * 2) - dt;
    if (r.fxT <= 0) { r.fxT = (st === 'offline' ? 1.2 : 2.8) + Math.random() * 2; const d = Math.hypot(r.x - P.x, r.z - P.z); if (d < 24) { const ox = r.px !== undefined ? r.px : r.x, oz = r.pz !== undefined ? r.pz : r.z; for (let i = 0; i < 10; i++) sparks.add(ox, r.y, oz, (Math.random() - 0.5) * 2.5, 0.5 + Math.random() * 2, (Math.random() - 0.5) * 2.5, SPARK, 0.5); if (d < 12) sound.zap(); } }
  }
  // coolant: steam from the junction (degraded) and scalding corridor vents (offline)
  if (G.fx.steam && !G.away) {   // not on a planet
    const cr = repairPts.find(r => r.sys === 'coolant');
    for (const v of [...(cr ? [{ x: cr.x, z: cr.z, t: 0 }] : []), ...(G.fx.steam > 1 ? G.vents : [])]) { if (Math.hypot(v.x - P.x, v.z - P.z) < 20 && Math.random() < dt * 14) steam.add(v.x, 0.3, v.z, (Math.random() - 0.5) * 0.4, 1.4 + Math.random(), (Math.random() - 0.5) * 0.4, STEAM, 2.2); }
    if (G.fx.steam > 1 && !G.away) for (const v of G.vents) if (Math.hypot(v.x - P.x, v.z - P.z) < 0.9 && G.phase === 'play') { G.hp -= 9 * dt; P.shake = Math.max(P.shake, 0.1); if (Math.random() < dt * 3) { flash('#fff', 0.15); sayEvery('steam', 20, 'Scalding steam! Step out of the jet.', 'warn'); } if (G.hp <= 0) return nomDie('scalding steam from a coolant leak'); }
  }
  // gravity
  P.gMul = G.away ? 1 : G.fx.gravity;   // a planet keeps its own
  // life support: thin air, then suffocation
  if (G.fx.suffocate && G.phase === 'play' && !G.away) { G.hp -= G.fx.suffocate * dt; G.co2T = (G.co2T || 0) - dt; if (G.co2T <= 0) { G.co2T = 9; sound.breath(0.16); if (G.time - (G.co2Said ?? -1e9) > 60) { G.co2Said = G.time; G.say(`${SHIP().status('life') === 'nominal' ? 'Bad air. Life support is running again, so it will clear' : 'Bad air: it hurts to breathe. Mend life support'}${SHIP().status('life') !== 'nominal' ? lifeFaultAt() : ''}.`, 'warn'); } } updateHUD(); if (G.hp <= 0) return nomDie('suffocation: the air ran out'); }
  // helm: the deck lurches; dampers decide how hard
  if (G.fx.lurchEvery && !G.away) { G.lurchT -= dt; if (G.lurchT <= 0) { G.lurchT = G.fx.lurchEvery * (0.6 + Math.random() * 0.8); const a = Math.random() * 6.28, k = 3.2 * G.fx.lurchMul; P.kbx += Math.cos(a) * k; P.kbz += Math.sin(a) * k; P.shake = Math.max(P.shake, 0.35 * G.fx.lurchMul); sound.clang(0.3); sound.thud(0.35); if (G.fx.lurchHurts) { G.hp = Math.max(Math.min(1, G.hp), G.hp - 4); flash('#c00', 0.25); } if (G.time - (G.lurchSaid ?? -1e9) > 180) { G.lurchSaid = G.time; G.say('The deck lurches. It will keep doing that until the helm is mended.', 'warn'); } } }
  statusT -= dt; if (statusOpen && statusT <= 0) { statusT = 0.5; renderStatus(); }
  G.faultHudT = (G.faultHudT || 0) - dt; if (G.faultHudT <= 0) { G.faultHudT = 0.5; updateFaultHud(); }
}
/** what is broken and can be mended on this deck, nearest first: the board, the row on a phone, the compass and the guide all read this */
function broken() {
  if (!G.shipState || !world || G.away) return [];
  return G.shipState.faulted().map(s => { const r = repairPts.find(r => r.sys === s.id); if (!r) return null; const [tx, ty] = world.tile(r.x, r.z); return { id: s.id, name: s.name, offline: G.shipState.status(s.id) === 'offline', where: r.where, d: Math.round(Math.hypot(r.x - P.x, r.z - P.z)), tx, ty, deck: G.shipDeck, note: G.repair?.hudNote(s.id) || '' }; }).filter(Boolean).sort((a, b) => a.d - b.d);
}
function updateFaultHud() {
  if (!G.shipState || !world) return;
  const rows = G.shipState.faulted().map(s => { const st = G.shipState.status(s.id), r = repairPts.find(r => r.sys === s.id), d = r ? Math.round(Math.hypot(r.x - P.x, r.z - P.z)) : null; return `<div class="${st}">⚠ ${s.name.toUpperCase()} ${st === 'offline' ? 'OFFLINE' : 'DEGRADED'}${d != null ? ` · ${d} m` : ''}${G.repair?.hudNote(s.id) ? ` · ${G.repair.hudNote(s.id)}` : ''}</div>`; });
  $('faults').innerHTML = conduitOn() ? broken().map(f => `<div class="${f.offline ? 'offline' : 'degraded'}">${f.name} ${f.offline ? 'offline' : 'failing'}, ${f.d} m${f.note ? `<small>${f.note}</small>` : ''}</div>`).join('') : rows.join('');
}
function showStatus(on) { statusOpen = on; $('shipstatus').style.display = on ? 'block' : 'none'; if (on) renderStatus(); }
function renderStatus() {
  if (G.nav?.renderStatus($('shipstatus'))) return;   // systems schematic (js/schematic.js)
  const S = G.shipState, R = G.roster, here = {};
  for (const r of repairPts) here[r.sys] = `On this deck: ${r.where} · ${Math.round(Math.hypot(r.x - P.x, r.z - P.z))} m`;
  const zone = deckName(G.ship, G.shipDeck);
  const depts = DEPARTMENTS.map(d => {
    const crew = R.people.filter(p => p.dept === d.id), c = (st) => crew.filter(p => p.status === st).length;
    const sys = SYSTEMS.filter(s => s.dept === d.id).map(s => { const st = S.status(s.id); return `<div class="sr ${st}"><span>${s.name}</span>${statusPill(st)}${st !== 'nominal' ? `<em>${st === 'offline' ? s.eff.off : s.eff.deg}</em><small>${here[s.id] || ''}</small>` : ''}</div>`; }).join('');
    return `<div class="sd" style="--u:#${DIVISION[d.division].color.toString(16).padStart(6, '0')}"><h4>${d.name}<span>${crew.length} crew · ${c('alive') + c('evacuated')} found alive · ${c('dead')} dead · ${crew.length - c('alive') - c('evacuated') - c('dead')} unaccounted for</span></h4>${sys}</div>`;
  }).join('');
  $('shipstatus').innerHTML = `<div class="ssh"><b>${G.ship.name}</b> ${G.ship.reg} · ${G.ship.cls}-class · deck ${String(G.shipDeck + 1).padStart(2, '0')} of ${G.ship.decks} · ${zone}<span>Hold TAB · faults marked ▲ on the scan-o-matic · hold E at the hardware to repair (noisy)</span></div><div class="ssg">${depts}</div>`;
}
function showCompany() {
  const here = {}; for (const r of repairPts) here[r.sys] = `On this deck: ${r.where}`;
  $('companybody').innerHTML = `<h3 class="ch">Chain of command — ${G.ship.name}</h3>${renderOrgChart(G.roster)}<h3 class="ch">Departments &amp; loadout</h3>${renderLoadout(G.shipState, G.roster, { here })}`;
  showScreen('company');
}

// ---------------- tubelift (Systems Nominal): a real car at every deck's lift ----------------
// The exit tile of each deck is the car; its doors sit at the mouth. Walk in and the doors close behind you, the deck panel opens, you pick a deck,
// the car rides for 3-8 s (by distance, deck indicator ticking, hum, shake) and the doors open on the destination deck with you still inside.
const NOTABLE = ['bridge', 'readyroom', 'engineering', 'sickbay', 'mess', 'lounge', 'gym', 'holodeck', 'lab', 'arboretum', 'shuttlebay', 'cargo', 'transporter', 'armory', 'brig', 'datacore', 'stores', 'quarters', 'laundry', 'workshop', 'plant', 'airlock'];   // the lift's deck directory lists every room a visitor would ride there for
const NOTE_LABEL = { mess: 'Galley', holodeck: 'Holodeck', transporter: 'Transporter', lab: 'Lab', gym: 'Gym', lounge: 'Lounge', datacore: 'Datacore', cargo: 'Cargo', stores: 'Stores', quarters: 'Quarters', readyroom: 'Ready Room', laundry: 'Laundry', workshop: 'Workshop', plant: 'Plant Room', airlock: 'Airlock' };
// icon badges for the lift panel: one small room-type icon per notable room on the deck (labels are the tooltips)
const deckBadges = (i) => NOTABLE.filter(t => G.plan?.[t]?.some(r => r.deck === i)).map(t => { let s = ''; try { s = iconSvg(t, { size: 14 }) || ''; } catch (e) { /* unknown icon */ } return s ? `<em title="${NOTE_LABEL[t] || ROOMS[t].label}">${s}</em>` : ''; }).join('');
const deckNotes = (i) => NOTABLE.filter(t => G.plan?.[t]?.some(r => r.deck === i)).map(t => conduitOn() ? ROOMS[t].label : NOTE_LABEL[t] || ROOMS[t].label);   // the same names as on the doors and the duty rows
const deckZone = (i) => zoneOfDeck(G.ship, i).label;
const inCarTile = () => { const c = world?.car; if (!c) return false; const [tx, ty] = world.tile(P.x, P.z); return tx === c.tx && ty === c.ty && P.y < 0.5; };
function renderLiftPanel() {
  const L = G.lift, D = G.ship.decks, ride = L.state === 'ride';
  $('liftsub').textContent = `${G.ship.name} · ${G.ship.reg}`;
  $('liftbig').textContent = ride ? `${L.to > L.from ? '▼' : '▲'} DECK ${String(L.disp + 1).padStart(2, '0')}` : '';
  $('liftfoot').textContent = ride ? `Riding to Deck ${L.to + 1} — ${deckName(G.ship, L.to)}` : document.body.classList.contains('touch') ? 'Tap a deck. Back steps out.' : 'Press 1 to ' + D + ' or click a deck. Esc steps out.';
  const airless = airlessDeck(), pinDeck = !ride ? G.nav?.rideTarget?.() : null;   // the pinned destination's deck is marked (and Enter picks it)
  $('liftrows').innerHTML = Array.from({ length: D }, (_, i) => { const nt = i === airless ? ['Hull breach, losing air'] : deckNotes(i); return `<div class="lr${!ride && i === G.shipDeck ? ' cur' : ''}${pinDeck === i ? ' pinned' : ''}${ride && i === L.to ? ' dest' : ''}${ride && i === L.disp ? ' here' : ''}" data-i="${i}"><i>${i + 1}</i><b>Deck ${i + 1}${conduitOn() ? ':' : ' —'} ${deckName(G.ship, i)} </b><span>${!nt.length ? '' : conduitOn() ? nt.join(', ') : '· ' + nt.join(' · ')}</span><u class="bds">${deckBadges(i)}</u></div>`; }).join('');
  $('liftui').className = 'show' + (ride ? ' ride' : '');
}
$('liftrows').onclick = (e) => { const r = e.target.closest('.lr'); if (r && G.phase === 'select') chooseDeck(+r.dataset.i); };
function openLiftPanel() {
  if (!world?.car || G.phase !== 'play') return;
  if (G.fx.liftLocked) { sound.denied(); G.say('The tubelift is out of order. Mend its controls, just outside the doors.', 'warn'); return; }
  G.phase = 'select'; G.lift.state = 'select'; world.setLiftOpen(false, true); sound.clang(0.2); sound.thud(0.3);
  P.vx = P.vz = 0; P.kbx = P.kbz = 0; $('prompt').textContent = ''; renderLiftPanel(); if (locked && G.menus) G.menus.UI.expectUnlock = true; document.exitPointerLock?.();   // our own unlock: should its event land late, it is no pause
}
function closeLiftPanel() {
  if (G.phase !== 'select') return;
  $('liftui').className = ''; G.lift.state = 'idle'; G.lift.armed = false; world.setLiftOpen(true); G.phase = 'play'; requestLock();
}
function chooseDeck(i) {
  const L = G.lift; if (G.phase !== 'select' || !(i >= 0 && i < G.ship.decks)) return;
  if (i === G.shipDeck) { G.say(`You are already on Deck ${i + 1}.`, 'comp'); closeLiftPanel(); return; }
  if (G.fx.liftLocked) { sound.denied(); G.say('The tubelift is out of order. The car will not move.', 'warn'); return; }
  const D = G.ship.decks, dist = Math.abs(i - G.shipDeck);
  Object.assign(L, { state: 'ride', from: G.shipDeck, to: i, disp: G.shipDeck, t: 0, dur: 3 + 5 * (dist - 1) / Math.max(1, D - 2), hum: 0 });
  // you say where you are going (in your own voice), then anyone already in the car says their stop
  const said = speak(G.player, liftLine(G.player, destOf(i), { rank: L.rider?.person.rank })); L.said = said.text;
  if (L.rider) boardLift(L.rider.person, destOf(riderDest(L.rider.person, G.shipDeck, i)), said.dur + 0.4);
  G.phase = 'ride'; sound.lift(); renderLiftPanel(); requestLock();
}
// ---------------- NPC riders: someone is sometimes already in the car. Tags (js/voice.js) decide where they stand and what they do; ----------------
// liftLine / speak / boardLift(person, dest) are the pieces the future NPC sim reuses for anyone taking the lift.
G.riderChance = 0.35; G.liftLog = [];
const destOf = (i) => ({ deckNo: i + 1, zone: deckZone(i), rooms: deckNotes(i) });
function riderDest(person, from, to) {   // a stop on the way (or the player's own), preferring decks of their department's zone
  const dir = Math.sign(to - from), cands = []; for (let k = from + dir; k !== to + dir; k += dir) cands.push(k);
  const mine = cands.filter(k => deckZone(k) === DEPT[person.dept].zone), pool = mine.length ? mine : cands; return pool[Math.floor(G.liftRnd() * pool.length)];
}
function pickRider() {
  const zone = deckZone(G.shipDeck), up = G.roster.people.filter(p => p !== G.player && p.billet !== 'co' && !['dead'].includes(p.status)), free = up.filter(p => !G.sim?.overrideOf(p) && !/^sleep/.test(G.sim?.where(p)?.activity || '')), pool = free.length ? free : up, local = pool.filter(p => DEPT[p.dept].zone === zone);
  const from = local.length && G.liftRnd() < 0.7 ? local : pool; return from[Math.floor(G.liftRnd() * from.length)];
}
function placeRider(person) {
  const c = world.car; if (!c) return null; clearRider(); const T = new Set(person.tags || []), px = -c.dy, pz = c.dx, side = person.id % 2 ? 1 : -1;
  const spot = T.has('lift:stands-at-back') ? [-0.85, 0.55] : T.has('lift:holds-door') ? [0.7, 0.75] : [-0.35, 0.85];   // along the doors' axis, sideways: a tidy spot at the back or against the side wall
  const m = world.carMode ? makeHuman({ person, kind: person.body, rank: person.rank, uniform: person.uniform ?? G.roster.uniformOf(person), rnd: mulberry32(person.id + 77) }) : null;
  const x = c.x + c.dx * spot[0] + px * spot[1] * side, z = c.z + c.dy * spot[0] + pz * spot[1] * side;
  if (m) { m.position.set(x, 0, z); m.rotation.y = T.has('lift:small-talk') ? Math.atan2(c.x - x, c.z - z) : Math.atan2(c.dx, c.dy); scene.add(m);   // everyone faces the doors; the chatty ones face you
    m.userData.human.play('idle', { fade: 0 }); }
  return G.lift.rider = { person, mesh: m, h: m?.userData.human || null, x, z, dest: null, destIdx: -1, left: false, clock: 0, events: [] };
}
function rollRider(force = false) { if (!world?.car || G.lift.rider || !G.roster) return null; if (!force && G.liftRnd() >= G.riderChance) return null; const p = pickRider(); return p ? placeRider(p) : null; }
function boardLift(person, dest, delay = 0) {   // person is (now) in the car; they announce their stop and behave by their lift: tags
  let r = G.lift.rider; if (!r || r.person !== person) r = placeRider(person); if (!r) return null;
  r.dest = dest; r.destIdx = dest.deckNo - 1; const T = new Set(person.tags || []), rnd = G.liftRnd, say = speak(person, liftLine(person, dest, { rank: G.player?.rank }), { delay }); r.said = say.text; G.liftLog.push(`board:${person.id}:${dest.deckNo}`);
  if (!T.has('lift:rides-in-silence')) {
    if (T.has('lift:small-talk') && rnd() < 0.8) r.events.push({ t: 1.2 + delay, fn: () => { r.h?.has('idle_talking') && r.h.play('idle_talking'); speak(person, (G.duty?.ep?.tense && G.duty.ep.talk(person)) || voiceBark(person, 'smalltalk')); } });
    else if (T.has('lift:corrects-others') && Math.abs(r.destIdx - G.shipDeck) >= 1 && rnd() < 0.6) r.events.push({ t: 1 + delay, fn: () => speak(person, voiceBark(person, 'correct')) });
    const hc = habitCue(person, rnd); if (hc && (T.has('lift:hums-in-lift') || rnd() < 0.5)) r.events.push({ t: 2 + delay, fn: () => voiceCue(person, T.has('lift:hums-in-lift') ? 'hum' : hc.sound) });
  }
  if (T.has('lift:presses-twice')) r.events.push({ t: 0.2 + delay, fn: () => voiceCue(person, 'click2') });
  return r;
}
function leaveRider() {
  const r = G.lift.rider; if (!r || r.left) return; r.left = true; G.liftLog.push(`leave:${r.person.id}:${r.destIdx + 1}`);
  const th = (r.person.tags || []).includes('lift:says-thanks') && TAG_EFFECTS['lift:says-thanks'].leave; if (th) speak(r.person, th[r.person.id % th.length]);
  if (r.mesh) { scene.remove(r.mesh); releaseHuman(r.mesh); } r.mesh = null; r.h = null;
}
function clearRider() { const r = G.lift?.rider; if (r?.mesh) { scene.remove(r.mesh); releaseHuman(r.mesh); } if (r) { r.mesh = null; r.h = null; } if (G.lift) G.lift.rider = null; }
function riderStep(dt) {
  const r = G.lift?.rider; if (!r) return; r.clock += dt; if (r.h) { r.h.update(dt); liveFace(r.h, G.time, r.person.id * 3.1); }
  for (const e of r.events) if (!e.done && r.clock >= e.t) { e.done = true; e.fn(); }
}
// people called forward from the line (e.liftGo) still walking up to the open car: it waits for them (up to 7 s of boarding instead of 4),
// else they reached the doors as they shut and walked back to the line, a crowd churning at the mouth (iteration 5, Manitoba surge deck)
const liftCalled = () => { const c = world.car; return !!c && ents.some(e => e.liftGo && e.walk?.vanish && !e.board && Math.hypot(e.x - c.x, e.z - c.z) < 11); };
function carStep(dt) {
  const c = world.car, L = G.lift; if (!c || G.phase !== 'play') return;
  const dx = P.x - c.x, dz = P.z - c.z, d = Math.hypot(dx, dz), inT = inCarTile(), s = dx * c.dx + dz * c.dy, locked = !!G.fx.liftLocked;
  world.setCarLocked(locked);
  if (!inT) L.armed = true;   // the panel only pops up when you walk into the car, not when you arrive in it
  if (d > 10) { L.far = true; if (L.rider) clearRider(); } else if (d < 6.5 && L.far) { L.far = false; rollRider(); }   // wander off and the rider is gone; come back and someone may be waiting
  // crew use the car too (simBodies): the doors open for someone walking up or stepping out (npcT), and shut for a moment (shutT) when
  // someone has boarded or is about to arrive while the player looks in — nobody appears or vanishes in an open car
  L.npcT = Math.max(0, (L.npcT || 0) - dt); L.closedT = world.liftOpen ? 0 : (L.closedT || 0) + dt; if (L.shutT > 0) { L.shutT -= dt; if (inT || L.shutT < 0) L.shutT = 0; } else if (L.boardN && !inT && world.liftOpen && ((!(L.npcT > 0) && !liftCalled()) || L.boardW > (liftCalled() ? 7 : 4) || L.boardN >= CAR_SLOTS.length)) L.shutT = 1.6;   // boarders leave when nobody else is coming, or after 4 s / a full car even if more are (they wait for the next car)
  L.boardW = L.boardN ? (L.boardW || 0) + dt : 0; const shut = L.shutT > 0 || (!!L.boardN && !world.liftOpen && !L.held);   // shut doors with boarders behind them stay shut until the car has gone (closedT > 1.2), not reopen on the queue (iteration 5)
  // the player stands in the open car without using its panel (it keeps the doors open): after a few seconds the crew stop boarding, those
  // inside step back out to wait beside the doors ("We'll take the next one."), and they board once the player is out (docs/pathing.md iteration 4)
  L.inCarT = inT && world.liftOpen ? (L.inCarT || 0) + dt : 0; const held0 = L.held; L.held = L.inCarT > 5;
  if (L.held && !held0 && L.boardN) { let said = false; for (const e of ents) if (e.board && e.simmed) { e.board = false; e.boardSlot = null; startWalk(e, c.tx, c.ty, true, { sim: 'lift' }); e.simKey = 'lift'; if (!said && e.person) { said = true; const line = "We'll take the next one."; G.say(`${e.person.short}: ${line}`, 'npc'); try { speak(e.person, line); } catch (er) { } } } L.boardN = 0; L.boardW = 0; }
  if (L.closedT > 1.2) { if (L.boardN) { for (const e of ents.slice()) if (e.board) dropBody(e); L.boardN = 0; } if (L.arrive) { L.arrive = false; G.simT = 0; } }
  if (!locked && !shut && !world.liftOpen && (d < 4.4 || L.npcT > 0)) world.setLiftOpen(true);
  else if (!inT && world.liftOpen && (locked || shut || (d > 5.6 && !(L.npcT > 0)))) { if (ents.some(e => e.simmed && !e.board && Math.abs(e.x - c.x) < 1.2 && Math.abs(e.z - c.z) < 1.2)) L.npcT = Math.max(L.npcT, 0.3); else if (L.shutT > 0 && !L.boardN && !locked && liftComing()) L.shutT = 0; else world.setLiftOpen(false); }   // never shut on someone in the doorway; an arrival's shut (simBodies, nobody boarding) gives way to someone walking up meanwhile: they board first and the arrival comes behind their doors (iteration 6: the empty car shut in their face)
  if (inT && L.armed && !locked && s < 0.25 && P.grounded) openLiftPanel();
}
function liftStep(dt, t) {
  const L = G.lift; G.time += dt; world.update(dt, t); dust.update(dt, P.x, P.z, camera, P.torch); updatePanelLights(dt);
  if (!worldPaused()) { SHIP().tick(dt, { deckTime: G.deckTime, tension: 0, deck: G.deck }); G.shipCore?.tick(dt, G.comms?.alerts?.condition()); G.comms?.tick(dt); } bridgeTick(dt); G.fx = shipFx(); nomTick(dt);
  let sh = 0;
  if (G.phase === 'ride') {
    L.t += dt; const k = Math.min(1, L.t / L.dur), e = k * k * (3 - 2 * k), disp = Math.round(L.from + (L.to - L.from) * e);
    if (disp !== L.disp) { L.disp = disp; sound.tone(1500, 0.05, 'square', 0.035); renderLiftPanel(); }
    const R = L.rider; if (R && !R.left && R.destIdx !== L.to && (L.to > L.from ? disp >= R.destIdx : disp <= R.destIdx)) { sound.ding(); leaveRider(); }   // their stop is on the way: they step out, you ride on
    riderStep(dt);
    L.hum -= dt; if (L.hum <= 0) { L.hum = 0.5; sound.tone(58 + 4 * Math.sin(L.t), 0.65, 'sine', 0.06); }
    sh = 0.006 + (k < 0.12 || k > 0.88 ? 0.008 : 0);
    if (k < 1) preDeckStep(L);   // the next deck, a piece per ride frame
    if (k >= 1) { if (L.rider) leaveRider(); $('liftui').className = ''; loadDeck(L.to + 1); deckPrograms(); G.phase = 'play'; sound.ding(); sound.thud(0.3); return; }
  }
  camera.position.set(P.x + (Math.random() - 0.5) * sh, P.y + P.eye + (Math.random() - 0.5) * sh * 1.5, P.z + (Math.random() - 0.5) * sh);
  camera.rotation.order = 'YXZ'; camera.rotation.set(P.pitch + (Math.random() - 0.5) * sh * 0.5, P.yaw + (Math.random() - 0.5) * sh * 0.5, (Math.random() - 0.5) * sh * 0.4);
}

function frame(ts = performance.now()) {
  requestAnimationFrame(frame);
  const raw = pacer.tick(ts); if (!raw) return;   // js/pacer.js: 0 = not this refresh. About 60 to 100 frames a second, evenly spaced: 120/144/240 Hz displays drew 2-4x the frames (heat, fans) for no gameplay gain
  const dt = Math.min(0.05, raw / 1000);   // whole refreshes, so motion advances by even steps
  if (G.manual) return;   // test clock (tools/test.mjs): nothing runs on the wall clock (world, UI frame incl. portrait warm-up, drawing); tests drive __game.step / advance / menus.frame / renderOnce
  elapsed += dt; tickWorld(dt, elapsed); G.menus?.frame(dt); G.pad?.tick(dt); G.jobgame?.tick(dt); G.phone?.tick(dt);   // UI: wheel hold, gamepad, name tags, portraits, belt (runs while the world is paused)
  if (G.talk?.active && G.phase !== 'talk') G.talk.abort();   // death / lift / end of watch took over mid-conversation: restore camera + speaker at once
  // auto-downgrade if the machine struggles
  { const lv = gov.tick(raw, G.phase === 'play'); if (lv >= 0) { const L = LEVELS[lv]; if (L.quality !== CFG.quality) { setQuality(L.quality, true); if (L.quality === 'low') G.say('Performance mode enabled (change in pause menu)', 'comp'); } else { applyPerf(); if (CFG.quality === 'high' && !TEST_MODE) G.talk?.warmDof?.(); } } }   /* a new render scale re-creates the post buffers (talk DoF: js/talk.js warmDof) */   // js/perfgov.js: steps down / recovers with hysteresis
  if (G.phase !== 'loading' && !Loading.visible && !titleUp()) render(dt, elapsed);   // the loading overlay (boot and boarding) is opaque: do not spend the GPU drawing behind it (at boot that drawing starved the asset decode and uniform prewarm: ~11 s of a 19 s headless boot)
}
function tickWorld(dt, t) {   // what one frame does to the world, by phase (frame() and the test clock's advance())
  G.panels?.frame(dt, G.phase); if (G.stowUI?.open && G.phase !== 'play') G.stowUI.hide();
  if (G.phase === 'play' && world) step(dt, t);
  else if ((G.phase === 'ride' || G.phase === 'select') && world) liftStep(dt, t);
  else if (G.phase === 'talk' && world) G.talk.step(dt, t);   // conversation close-up: only the speaker, the camera and the talk UI run (js/talk.js)
  else if (world) { world.update(dt, t); dust.update(dt, P.x, P.z, camera, P.torch); }
}
let titleEl = null; const titleUp = () => (titleEl || (titleEl = $('title')))?.classList.contains('show');   // the title screen is opaque (#title background #04060b): no drawing behind it either
const renderStats = { n: 0, ms: 0 };   // frames drawn and main-thread ms spent submitting them (tools/loadtime.mjs)
function render(dt, t) {
  if (perfWorld !== world) applyPerf();
  const t0 = performance.now(); cullCrowd(G.storyObjs?.some(o => o.human) ? [...ents, ...G.storyObjs.filter(o => o.human)] : ents, camera, P.x, P.z, G.phase === 'talk' || !!G.talk?.active, G.phase === 'play' ? world : null); if (G.phase === 'play' && !G.away) cullRooms(world, scene, camera, TS); try { render1(dt, t); } finally { uncullCrowd(); showRooms(); renderStats.n++; renderStats.ms += performance.now() - t0; }
}
function render1(dt, t) {
  if (G.hands?.open && G.hands.render(renderer)) return;   // hands on the job: the close-up is drawn instead of the deck
  if (G.pilot?.active) { if (G.phase === 'play' && G.seat?.pid === 'helm') return G.pilot.render(dt); G.pilot.close(); }   // the outside view draws instead of the deck
  if (CFG.quality === 'high') {
    const danger = parseFloat($('danger').style.opacity) || 0;
    if (world && ship && G.phase !== 'talk') post.gradeAt(world, P.x, P.z, ship, { mode: G.mode });   // js/fx.js GRADES: hull class + room type (0.8 s blend, room looked up <= 4x/s)
    post.render(dt, t, Math.min(1, danger), Math.max(0, invuln - 0.5) * 1.2);
  } else if (CFG.look !== 'classic') (lowInk || (lowInk = new LowInk(renderer))).render(scene, camera, { scene: vmScene, camera: vmCam });   // Low + cel look: ink on props and walls too (js/fx.js LowInk)
  else { renderer.render(scene, camera); renderer.autoClear = false; renderer.clearDepth(); renderer.render(vmScene, vmCam); renderer.autoClear = true; }
}
// test clock: advance(dt) = one frame of game time without drawing (step / liftStep / talk / idle world as frame() picks), plus the game timers now due
function advance(dt = 1 / 30, t) {   // t: the caller's own clock (tests pass the t they give step()); default the frame clock
  scene.updateMatrixWorld(); elapsed += dt; tickWorld(dt, t ?? elapsed);
  if (G.talk?.active && G.phase !== 'talk') G.talk.abort();
  runTimers(dt);
}
function runTimers(dt) { manT += dt; for (let i = 0; i < timers.length; i++) if (timers[i].at <= manT) { const { fn } = timers.splice(i--, 1)[0]; fn(); } }   // game timers due under the test clock

// expose for debugging/tests
let baked = null, baking = false, bakeDone = 0, bakeSay = null, warmed = null;   // duty-clothes prewarm (js/actors.js prewarmOutfits): tests await __game.warmed so no idle job lands mid-section
// Boot: models, textures, lighting, crew data and the uniform prewarm, with a real progress bar on the loading screen (js/loading.js); the title comes up at once, Begin opens when all of it is done.
const BOOT_W = { models: MODEL_FILES.length, tex: PBR_SETS.length, env: 3, small: 4, warm: 4 }, BOOT_TOTAL = Object.values(BOOT_W).reduce((a, b) => a + b, 0); let bootDone = 0;
// performance marks for tools/loadtime.mjs (boot / boarding phase breakdown); cheap, no-op where the User Timing API is missing
function mark(name) { try { performance.mark(name); } catch { /* old browsers */ } }
const bump = (n, label) => { bootDone += n; Loading.set(bootDone / BOOT_TOTAL, label); const b = $('begin'); if (b.disabled) b.textContent = `Loading ${Math.min(99, Math.floor(bootDone / BOOT_TOTAL * 100))}%`; };
const ready = (async () => {
  Loading.show('Powering up', "The ship's systems are coming online"); Loading.set(0.01, 'Starting…');
  mark('boot:start');
  const small = Promise.all([loadPersonas(), loadItems(), loadCommsData(), loadDuties()]).then(() => { mark('boot:small'); bump(BOOT_W.small, 'Crew files read'); });
  const models = loadModels(undefined, () => bump(1, 'Loading models…')).then(() => mark('boot:models'));
  const envP = loadEnv(renderer, 'lobby').then((e) => { mark('boot:env'); bump(BOOT_W.env, 'Lighting the lobby…'); return e; });
  const tex = loadTextures(undefined, () => bump(1, 'Loading textures…')).then(() => mark('boot:tex'));
  const [, , env] = await Promise.all([small, models, envP, tex, jobsReady]); mark('boot:assets');
  scene.environment = env || roomEnvFallback(); if (!env) console.warn('lobby.exr did not load: RoomEnvironment fallback'); buildViewmodel();
  // the uniform prewarm (~0.4 s of CPU in small steps) runs behind the title screen instead of before it: the title is opaque and draws nothing, so the steps
  // land while the player reads it, and Begin waits for whatever is left (startRun). Tests await __game.warmed themselves.
  // the per-body-kind face / hair / cloth / eye bakes (js/humans.js bakeKinds): in slices behind the open title, so Begin opens without them and nothing freezes; startRun waits for the rest. Under test all at once
  if (TEST_MODE) { try { bakeKinds(); } catch (e) { console.warn('bakeKinds', e.message); } mark('boot:bake'); }
  else { baking = true; baked = bakeKindsSliced(undefined, (n, all) => { bakeDone = n / all; bakeSay?.(); }).catch(e => console.warn('bakeKinds', e.message)).then(() => { baking = false; mark('boot:bake'); }); }
  warmed = TEST_MODE ? prewarmOutfits() : baked.then(() => prewarmOutfits(undefined, { eager: true })); warmed.then(() => { mark('boot:warm'); if (!TEST_MODE) G.hands.warm(renderer, titleUp).then(() => mark('boot:hands')); });   // + the hands-on close-ups' programs (js/hands/ui.js warm)
  bump(BOOT_W.warm, 'Ready'); const b = $('begin'); b.disabled = false; b.textContent = BEGIN_TEXT[G.mode];
  Loading.hide(TEST_MODE); mark('boot:title'); if (baked) await baked;   // `ready`: the bodies are there too (the company's faces, tests)
})();
if (!TEST_MODE) setTimeout(() => { if (window.__bootStopped) return; Loading.hide(); mark('boot:title-early'); }, 80);   // read the title, pick a ship, change a setting while the models and textures (~9 MB) arrive: Begin counts up and opens when they have
$('begin').disabled = true; $('begin').textContent = 'Loading 0%'; $('companybtn').disabled = true; ready.then(() => { $('companybtn').disabled = false; });   // the company's faces need the models
window.__game = { storyProps, storyNear, nearTouch, coldDeck, storyHere, storyTouch, roomCull, ready, outfitStats, renderStats, SAVE, recordRun, titleBoard, gov, get cullStats() { return cullStatsRef; }, lodCfg, lodStats, lodsSettled, get jobgame() { return G.jobgame; }, get sites() { return G.sites; }, startJob, goJob, atJob, jobFor, dutyHere, get hands() { return hands; }, get warmed() { return ready.then(() => warmed); }, CFG, setQuality, decals, sparks, post, G, P, get world() { return world; }, get repairPts() { return repairPts; }, get shipState() { return G.shipState; }, get shipCore() { return G.shipCore; }, get panels() { return G.panels; }, sitAt, standUp, crewRespond, useFixture, fixtureAt, panelCtx, get stow() { return G.stow; }, get stowUI() { return G.stowUI; }, stowTarget, get alerts() { return G.comms?.alerts; }, get comms() { return G.comms?.bus; }, get commsSim() { return G.comms?.sim; }, get bridge() { return G.comms?.bridge; }, get clock() { return G.comms?.clock; }, get commsHud() { return G.comms?.hud; }, get roster() { return G.roster; }, get sim() { return G.sim; }, get social() { return G.social; }, get duty() { return G.duty; }, get phases() { return G.phases; }, nomDie, nomEnd, switchPlayer, talkMenu, terminalMenu, startWalk, pathField, gaitFor, describeGait, fidgetStep, dodgeCheck, evacuationStep, simBodies, simTileFor, liftWaitSpots: () => world?.car ? liftWaitSpots(world.car) : [], liftQueueSpots: () => world?.car ? liftQueueSpots(world.car) : [], refuseReact, get hud2() { return G.hud2; }, get ents() { return ents; }, newRun, loadDeck, fire, fireGrapple, advance, renderOnce: () => render(1 / 30, elapsed), panelLights, updatePanelLights, get manualTimers() { return timers.length; }, step: (dt, t) => { if (G.manual) scene.updateMatrixWorld();   /* what the skipped render did: world matrices for look-at raycasts, name tags */ const r = (G.phase === 'ride' || G.phase === 'select') ? liftStep(dt, t) : step(dt, t); if (G.manual) runTimers(dt); return r; }, liftTo: chooseDeck, rollRider, boardLift, leaveRider, destOf, riderDest, get rider() { return G.lift?.rider; }, speak, liftLine, openLiftPanel, closeLiftPanel, inCarTile, setMode(m) { G.mode = ['roam', 'career'].includes(m) ? m : 'nominal'; }, saveCareer, playFile, newFile, afterDeath, careerDie, careerEnd, careerAnswer, careerMenu, shipPlan, camera, scene, renderer, sound, stepFloor };
window.__game.GI = GI;   // js/gi.js shared uniforms (tools/test.mjs smoke)
Object.defineProperty(window.__game, 'menus', { get: () => G.menus }); Object.defineProperty(window.__game, 'ui', { get: () => G.menus?.UI });   // js/menus.js, js/ui-mode.js
Object.defineProperty(window.__game, 'haul', { get: () => G.haul }); Object.defineProperty(window.__game, 'kit', { get: () => G.kit }); window.__game.repairTime = (r) => repairTime(r); Object.assign(window.__game, { opStart, opEnd });   // equipment / carts (js/haul.js)
Object.defineProperty(window.__game, 'repair', { get: () => G.repair }); Object.defineProperty(window.__game, 'role', { get: () => G.role });   // { choice, billet, mission, miss } (js/role.js)
Object.defineProperty(window.__game, 'pace', { get: () => G.pace, set: (p) => { G.pace = paceFor(p?.id ?? p); } }); Object.assign(window.__game, { repairStand, repairBodies, ambientBarks });   // crew repair / pace (js/repair.js, js/pace.js)
Object.defineProperty(window.__game, 'away', { get: () => G.away }); Object.defineProperty(window.__game, 'voyage', { get: () => G.voyage }); Object.assign(window.__game, { voyageEnd, newVoyage, musicMood, music, sound }); Object.assign(window.__game, { startAway, endAway, awayTick });   // away teams (js/away.js)
Object.defineProperty(window.__game, 'talk', { get: () => G.talk }); window.__game.interact = interact; window.__game.deckPrograms = deckPrograms; window.__game.warmDraws = warmDraws;   // conversation close-up (js/talk.js)
window.__game.preDeckInfo = () => preDeck && { to: G.shipDecks?.findIndex(s => s.data === preDeck.data), built: preDeck.world.built, gi: !!preDeck.world.gi, warmed: preDeck.warmed, extras: preDeck.extras && { left: preDeck.extras.todo.length, built: preDeck.extras.group.children.length } };   // tools/decktime.mjs: how far the next deck got during the ride   // conversation close-up (js/talk.js)
titleBoard();
mountSaveControls(document, SAVE, { onChange: () => { G.voyageStale = G.fileStale = true; /* a save was imported or wiped: the watch in memory must not be written over it, and the next one starts from the file */ const c = SAVE.cfg(), q0 = CFG.quality; for (const k in CFG) if (!(k in c)) delete CFG[k];   /* what a wiped save no longer has (tools explained, reduce motion) must not be written back */ Object.assign(CFG, c); if (CFG.quality !== q0) setQuality(CFG.quality, true); sound.setMix(mixOf(CFG)); for (const [id, k] of MIX_UI) if ($(id)) $(id).value = CFG[k] ?? MIX_DEF[k]; G.best = SAVE.best(); sound.vol = CFG.vol; sound.setVolume?.(CFG.vol); $('sens').value = CFG.sens; $('vol').value = CFG.vol; setMapPalette(!!CFG.cb); $('qsel').value = CFG.quality; $('calm').checked = !!CFG.calm; if ($('aoon')) $('aoon').checked = !!CFG.ao; post.setAO?.(CFG.ao); if ($('looksel')) $('looksel').value = CFG.look === 'classic' ? 'classic' : 'celtv'; post.setLook?.(CFG.look); document.body.classList.toggle('lc-refined', CFG.look !== 'classic'); $('capson').checked = !!CFG.caps; $('cbmode').checked = !!CFG.cb; document.body.classList.toggle('cb', !!CFG.cb); document.body.classList.toggle('lc-calm', !!CFG.calm); post.setCalm?.(CFG.calm); a11y(); titleBoard(); } });   // pause menu: export / import / reset save (js/save-ui.js)
frame();
