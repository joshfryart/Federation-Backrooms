import * as THREE from 'three';
import { iconSvg } from './icons.js';
import { setMapPalette } from './minimap.js';
import { setRoom } from './conduit.js';   // the console look: pipes in the room's paint colour
import { roomPaint } from './roompaint.js';
import { Loading, paint } from './loading.js';
import { SHIPS, ROOMS, PERKS, REDSHIRT_LINES, DEATH_LINES, pick } from './data.js';
import { generate, World, TS, genShip, shipPlan, setSpaceFlight, viewscreenCanvas } from './world.js';
import { tubeStep } from './tube.js';
import { Sound } from './audio.js';
import { Music } from './music.js';   // procedural music: travel and crisis moods (musicMood), into the mixer's music bus
import { makeEnemy, S, THREATS } from './enemies.js';
import { loadModels, loadEnv, loadTextures, has as hasModel, instance, MODEL_FILES, PBR_SETS } from './assets.js';
import { makeCrew, makeHologram, animateCrew, makeTribble, makeItem, makeViewmodel, makeHands, dressCrew, prewarmOutfits, outfitStats } from './actors.js';
import { wearStep, wearWalk } from './wearglue.js';   // headsets, breathers, suit donning, sleepers lying on bunks (js/wearart.js)
import { makeSurvivor, makeCorpse, makeMedHolo, liveFace, markImpostor, makeHuman, releaseHuman, bakeKinds } from './humans.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { Post, Particles, Decals, Dust, LowInk } from './fx.js';
import { GI, installGI, bindScene as giBindScene, giUse, giStep, giFrame, giDispose } from './gi.js';   // per-deck baked bounce light + contact occlusion, one shared shader hook (js/gi.js)
import { shipDeckFor, deckOptions, drawSchematic, deckZone as zoneOfDeck, deckName } from './ships.js';
import { readShipChoice, saveShipChoice, nominalShip, mountShipControl } from './shippick.js';   // which ship Systems Nominal boards: ?ship= / title-screen buttons
import { ShipCore } from './shipcore.js';
import { setInkHeight } from './ink.js';   // cel look ink outlines: line width in px follows the canvas height
import { CEL_WASH } from './gi.js';   // the TV set wash in the materials when the post chain is off (Low)
import { Space } from './space.js';
import { Research } from './research.js';
import { ShipEvents, EVENT_TYPES } from './events.js';   // ship events: ion storms, hull breaches, outbreaks, power cascades, hails, drills (G.shipCore.events)   // research missions: the mission board at the command chair, log and service record (G.shipCore.research)
import { Voyage } from './voyage.js';   // voyage and career: same crew watch after watch, promotions, captain's log (G.voyage, kept in the ship save)
import { Traffic } from './traffic.js';   // other ships in the sector: traders, science ships, distress calls, raiders (G.shipCore.traffic)
import { AwayTeam, siteData, findTiles, SITES } from './away.js';   // away teams: walk a contact's site with up to three crew, bring finds back; the tractor beam (G.shipCore.away)
import { addZap, fireZap, tickZap } from './zap.js'; import { caveSkin } from './caveskin.js'; import { LOOK } from './look.js'; import { addFlames, burn, tickFlames } from './flames.js';
import { PilotView } from './pilotview.js';   // the helm's outside view: fly the ship from outside (V at the helm)   // the sector outside: course to a contact, scans, finds beamed aboard (G.shipCore.space)   // flight, power, alert and shields on top of ShipState (Systems Nominal)
import { PanelUI, stationFor, PANELS } from './panels.js';
import { Stowage, StowUI, isStowProp, stowName } from './stowage.js';
import { fixtureFor } from './fixtures.js';
import { CrewResponse } from './crewresp.js';
import { makeComplement, ShipState, SYSTEMS, SYS, DEPT, DEPARTMENTS, DIVISION, HOST_LABEL, DEPT_LINES, pickCrewFor, nextMadness, CAN_TURN, hardwareSites, renderOrgChart, renderLoadout, statusPill, STATUS_CSS } from './crew.js';
import { makeJunction, setLamp, makeBeacon, setJunctionDoor } from './sysview.js';
import { Director } from './director.js';
import { loadItems, searchFixture, fixtureName, examineProp } from './items.js';
import { mulberry32 } from './data.js';
import { findLoopRun, loopCheck, findEmptyRuns } from './liminal.js';   // liminal set dressing (madness): impossible corridor, empty unlit stretches, sign shifts
import { hash01, hash } from './clock.js';
import { gameFor, rushNote, learnedStore } from './jobgames.js';   // job mini-games (chosen by what the job is) + first-use instruction cards (js/jobgame-ui.js)
import { JobGameUI } from './jobgame-ui.js';
import { jobFor, siteRushNote } from './worksites.js';   // physical jobs: work sites in the room (beds, shelves, grime patches, straps…) with the item in hand
import { WorkSites } from './worksite-ui.js';
import { liftLine, loadPersonas, bark as voiceBark, habitCue, TAG_EFFECTS } from './voice.js';
import { speak, cue as voiceCue, attach as attachSpeech, getMode as voiceMode, setMode as setVoiceMode, MODES as VOICE_MODES } from './speech.js';
import { movePlayer, resetMover, startGrapple, MOVE } from './move.js';
import { createShipComms, loadCommsData, commsData } from './shipcomms.js';
import { CrewSim } from './sim.js';
import { generateSocial } from './social.js';
import { Duty, pickBillet, pickMission, briefing as makeBriefing, Q_LABEL, QUALITIES, JOB_WAIT } from './duty.js';
import { DutyHUD } from './hud-duty.js';
import { applyA11y, textScale, reduceMotion } from './a11y.js';   // text size, reduce motion (Options)
import { Coach } from './coach.js';   // first-shift guided steps + controls card (Systems Nominal)
import { Phases, PHASES, FAILURE_MODES } from './phases.js';
import { createSave } from './save.js';   // versioned local save: settings, meta, best deck, run stats, top-10 boards (js/save.js; UI in js/save-ui.js)
import { renderBoard, mountSaveControls } from './save-ui.js';
import { readRole, saveRole, resolveRole, readMission, mountRoleControl } from './role.js';   // role choice: ?role= / ?mission= / title-screen select
import { readPace, savePace, mountPaceControl, paceFor } from './pace.js';   // shift length / pace presets (title screen, ?pace=)
import { RepairCrew } from './repair.js';   // NPC repair response (Systems Nominal)
import { barkGate, gestureFor } from './etiquette.js';   // NPC speech etiquette (when crew may speak / nod)
import { holdItem, dropItem, makeCart } from './carry.js';
import { HANDHELDS, newInstance } from './handhelds.js';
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
import { Talk } from './talk.js';   // Systems Nominal conversation close-up: E on crew -> phase 'talk' (docs/talk.md)
import { Governor, LEVELS, applyLevel } from './perfgov.js';
import { touchWanted } from './touch.js';   // auto-quality ladder (dynamic resolution, shadow size, cones, Performance) + crowd draw culling (js/perfcull.js)
import { cullCrowd, uncullCrowd, cullStats as cullStatsRef, lodCfg } from './perfcull.js';
import { lodStats, lodsSettled } from './meshlod.js';   // crowd LODs built in a worker (js/humans.js queues them)
import { NavHUD } from './nav-hud.js';   // Systems Nominal navigation + visual HUD: pins, routes, minimap, compass, big map (M), schematic (js/nav.js, minimap.js)
import { SMOKE_DEFS, smokeAlerts, smokeDeckOf, pickSourceRoom, densityAt, smokeEffects } from './smoke.js';   // per-deck / per-room alert smoke that hurts (js/smoke.js)
import { BRIDGE_PARTY, ALL_PARTY } from './comms.js';   // NPC schedules (abstract everywhere, bodies only on the player's deck)   // bridge comms + ship-wide alerts (js/alerts.js, comms.js, bridge.js, hud-comms.js)

const $ = (id) => document.getElementById(id);
{ const st = document.createElement('style'); st.textContent = STATUS_CSS; document.head.appendChild(st); }
const NOM = () => G.mode === 'nominal';
const winDeck = () => G.ship ? G.ship.decks : 8;   // a run is one ship, top deck to keel
const ANN_NOM = ['All decks report nominal.', 'Reminder: tubelift maintenance window is at 0300.', 'Galley: second seating begins in twenty minutes.', 'Engineering: warp core output is steady.', 'Shift change on all decks in forty minutes.', 'Holodeck reservations are now open for tomorrow.', 'Cargo: please clear the loading corridor on Deck 6.'];
const COMPUTER = ['Life support failure on Deck 4.', 'Intruder alert. Intruder alert.', 'Warning: structural integrity field fluctuating.', 'Beam room 3 reports unauthorized biosign.',
  'Please remain calm. All decks are safe.', 'Hull breach detected. Sealing bulkheads.', 'Unable to locate captain.', 'Gravity plating offline in section 12.', 'Security teams respond to the cargo bay.', 'Self-destruct sequence: cancelled.', 'There are no lifeforms aboard.'];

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

const blood = new Particles(scene, 500, { size: 0.07, gravity: 9 });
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
  if (ship) { GI_COL.set(ship.light).lerp(ALERT_RED, al * (CFG.look === 'classic' || G.mode === 'madness' ? 0.7 : 0.92)).multiplyScalar(CFG.look === 'classic' || G.mode === 'madness' ? 1 : 1 - al * 0.35); giFrame(GI_COL, pa * (0.85 + 0.15 * (world ? world.flickerF : 1))); }   // baked bounce follows the ship's light colour, power and alert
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
blood.onLand = (x, z) => { if (Math.random() < 0.35) decals.floor('blood', x, z, 0.12 + Math.random() * 0.3); };
const RED = new THREE.Color(0x7a0808), RED2 = new THREE.Color(0xa01010), SPARK = new THREE.Color(0xffb050), STEAM = new THREE.Color(0xcfd8e0);
function bloodBurst(x, y, z, n, speed, dx = 0, dz = 0) {
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = Math.random() * speed; blood.add(x, y, z, Math.cos(a) * sp + dx, 1 + Math.random() * 3, Math.sin(a) * sp + dz, Math.random() < 0.5 ? RED : RED2, 0.6 + Math.random() * 0.8); }
}
function screenSplat(n, persist = false) {
  for (let i = 0; i < n; i++) {
    const d = document.createElement('div'); const sz = 90 + Math.random() * 260;
    d.style.cssText = `position:fixed;z-index:4;pointer-events:none;left:${Math.random() * 100}%;top:${Math.random() * 100}%;width:${sz}px;height:${sz * (0.7 + Math.random() * 0.6)}px;margin:-${sz / 2}px;border-radius:${40 + Math.random() * 20}% ${40 + Math.random() * 20}% ${50 + Math.random() * 20}% ${40 + Math.random() * 20}%;background:radial-gradient(circle at 40% 40%,rgba(150,8,8,.95),rgba(80,0,0,.9) 60%,rgba(60,0,0,.55));filter:blur(1px);box-shadow:0 ${sz * 0.5}px ${sz * 0.12}px -${sz * 0.3}px rgba(100,0,0,.7);transition:opacity 5s ease-in ${persist ? 99 : 1.5}s,transform 6s ease-in;opacity:1;transform:scale(1)`;
    document.body.appendChild(d);
    if (!persist) requestAnimationFrame(() => { d.style.opacity = 0; d.style.transform = 'translateY(40px) scale(1.1)'; setTimeout(() => d.remove(), 7000); });
    else d.className = 'persist-splat';
  }
}
function clearSplats() { document.querySelectorAll('.persist-splat').forEach(e => e.remove()); }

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
  mode: new URLSearchParams(location.search).get('mode') === 'madness' ? 'madness' : 'nominal',   // 'nominal' = Systems Nominal (default); 'madness' = the roguelike
  phase: 'title', deck: 0, runSeed: 1, shipOrder: [], hp: 100, maxHp: 100, stamina: 100,
  phaser: 3, maxPhaser: 3, perks: {}, chips: 0, tribbles: 0, kills: 0, stuns: 0, time: 0, deckTime: 0,
  shield: false, endless: false, best: SAVE.best(),
};
const P = { x: 0, z: 0, vx: 0, vz: 0, yaw: 0, pitch: 0, crouch: false, sprint: false, bob: 0, stepD: 0, torch: true, shake: 0, kbx: 0, kbz: 0 };
resetMover(P);
const keys = {}, pressed = { jump: false, crouch: false, grappleCancel: false };
let beamCone = null, wasChased = false, world = null, gorns = [], ents = [], ship = null, shot = 0, noiseNow = 0, mapOn = true, locked = false, lastHeart = 0, invuln = 0;

const perk = (id) => G.perks[id] || 0;

// ---------------- UI helpers ----------------
let toastTimer = 0;
G.say = function (msg, cls = '') {
  const t = $('toast'); t.textContent = msg; t.className = 'hud ' + cls; t.style.opacity = 1;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.style.opacity = 0, 3800);
};
function showScreen(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id); }
function hideScreens() { for (const s of document.querySelectorAll('.screen')) s.classList.remove('show'); }
function flash(color = '#c00', op = 0.6) { if (CFG.calm) op *= 0.3; if (CFG.cb && /^#([4-9a-f])[0-3]?[0-3]?/i.test(color) && color !== '#fff') color = '#a60'; /* colour-blind palette: red damage flashes become amber */ const f = $('flash'); f.style.background = color; f.style.transition = 'none'; f.style.opacity = op; requestAnimationFrame(() => { f.style.transition = 'opacity .5s'; f.style.opacity = 0; }); }
function fade(to, ms = 700) { const f = $('fade'); f.style.transition = `opacity ${ms}ms`; f.style.opacity = to; }

function updateHUD() {
  $('hpbar').style.width = Math.max(0, G.hp / G.maxHp * 100) + '%';
  $('stbar').style.width = Math.max(0, G.stamina) + '%';
  const cells = $('cells'); let h = '';
  for (let i = 0; i < G.maxPhaser; i++) h += `<span class="${i < G.phaser ? '' : 'off'}"></span>`; cells.innerHTML = h;
  if (vm && !vm.reloading?.()) { vm.cells.forEach((c, i) => c.material.color.set(i < Math.ceil(G.phaser / G.maxPhaser * 3) ? 0x40c8ff : 0x10222c)); vm.ring.material.color.set(G.phaser > 0 ? 0xff9a3a : 0x30180a); }
  const need = world ? world.d.chips.length : 0;
  $('objective').innerHTML = NOM() ? '' : G.chips >= need
    ? `<b>Tubelift online</b> — reach the lift<br>Chips ${G.chips}/${need}`
    : `Logic chips <b>${G.chips}/${need}</b><br>Restore power to the tubelift`;
  const pl = Object.entries(G.perks).map(([id, n]) => PERKS.find(p => p.id === id).name + (n > 1 ? ' ×' + n : '')).join(' · ');
  $('perks').textContent = pl;
}

// ---------------- level loading ----------------
function clearLevel() {
  if (world) { scene.remove(world.group); giDispose(world); world.dispose(preDeck ? geoSet(preDeck.world.group) : null); }   // geometries the next deck's prebuilt world shares (model instances) stay uploaded
  for (const g of gorns) { scene.remove(g.mesh); releaseHuman(g.mesh); }
  for (const e of ents) { scene.remove(e.mesh); releaseHuman(e.mesh); }   // bone textures (js/humans.js releaseHuman)
  for (const r of repairPts) if (r.obj) scene.remove(r.obj);
  gorns = []; ents = []; repairPts = [];
}

// per-deck state of the persistent ship (Systems Nominal): what was searched and explored survives leaving the deck
const siteKey = (s) => `${Math.round(s.x * 10)},${Math.round(s.z * 10)},${s.kind}`;
function saveDeckState() {
  const S = NOM() && world && G.shipDecks && G.shipDecks[G.shipDeck]; if (!S || S.data !== world.d) return;   // after newRun the old world belongs to the previous ship
  for (const s of world.searchSites || []) if (s.used) S.st.sites.add(siteKey(s));
  S.st.explored = world.explored.slice();
}

// impossible corridor (madness mode, deck 4+): the longest straight, enclosed corridor run sends you back to near its start (same lateral offset, same speed) the first two times you walk it end to end;
// the third time it lets you through. Each loop changes the deck: its signs read differently (World.loopShift). Pure parts in js/liminal.js (findLoopRun / loopCheck / findEmptyRuns).
function loopStep() {
  const L = G.liminal; if (!L || NOM() || G.phase !== 'play' || L.count >= 2) return;
  const [tx, ty] = world.tile(P.x, P.z), run = L.run, u = run.ax === 'x' ? tx : ty, v = run.ax === 'x' ? ty : tx, speed = run.ax === 'x' ? P.vx : P.vz;
  const nu = loopCheck(L, u, v, speed); if (nu == null) return;
  const [cx, cz] = world.center(run.ax === 'x' ? nu : run.fixed, run.ax === 'x' ? run.fixed : nu);
  if (run.ax === 'x') P.x = cx + (P.x - world.center(tx, ty)[0]); else P.z = cz + (P.z - world.center(tx, ty)[1]);
  if (run.ax === 'x') P.z = cz; else P.x = cx;
  world.loopShift?.(L.count);
  if (L.count === 1) G.say('This corridor was shorter a moment ago.', 'warn'); caption('the lights flicker'); flash('#000', 0.5);
}
function loadDeck(n) {
  if (G.away) { G.shipCore?.away?.abandon(); G.away = null; P.torch = false; torch.visible = false; if (beamCone) beamCone.visible = false; }   // died or left the run on a site: the trip and its finds are lost
  saveDeckState(); releaseCling();
  clearLevel(); decals.clear(); blood.clear(); sparks.clear(); steam.clear(); smoke.clear(); clearSplats();
  resetMover(P); rope.visible = hook.visible = false;
  G.deck = n; G.chips = 0; G.deckTime = 0; G.shield = !!perk('shield');
  ship = G.ship;
  G.shipDeck = shipDeckFor(ship, n, winDeck());
  const NM = NOM(), SD = NM ? G.shipDecks[G.shipDeck] : null; let data;
  if (SD) { data = SD.data; data.used.clear(); for (const k of SD.used0) data.used.add(k); data.flooded = false; }   // the ship's data is kept for the whole run; only this deck gets a 3D build
  else { data = generate(n - 1, G.runSeed + n * 7919, { ...deckOptions(ship, G.shipDeck), liminal: n >= 3 }); data.flooded = n === 3 || n === 6 || (n > 8 && Math.random() < 0.25); }
  G.visits = G.visits || {}; G.visits[n] = (G.visits[n] || 0) + 1; data.visit = NOM() ? 1 : G.visits[n]; G.fieldCache = null; G.liminal = (!NOM() && n >= 4) ? ((r) => r ? { run: r, count: 0, walked: 0 } : null)(findLoopRun(data)) : null; data.loopRun = G.liminal?.run || null; data.emptyRuns = (!NOM() && n >= 3) ? findEmptyRuns(data, data.loopRun) : null; world = takePreDeck(SD ? data : null) || new World(data, ship); { const g0 = performance.now(); giUse(world, TS, renderer); try { performance.measure('deck:gi', { start: g0 }); } catch { } } scene.add(world.group); world.setFancy(CFG.quality === 'high'); world.nearFn = (x, z, r) => Math.hypot(P.x - x, P.z - z) < r || ents.some(e => e.mesh && Math.hypot(e.x - x, e.z - z) < r) || gorns.some(e => !e.dead && Math.hypot(e.x - x, e.z - z) < r);   // anyone near a tube hatch opens it
  if (NM) { world.mountCar(); clearRider(); for (const s of world.searchSites || []) if (SD.st.sites.has(siteKey(s))) s.used = true; if (SD.st.explored && SD.st.explored.length === world.explored.length) world.explored.set(SD.st.explored);   /* a new run can inherit the previous run's save of a differently sized deck */ G.lift = { state: 'idle', armed: false, far: true, rider: null }; }
  scene.fog = new THREE.FogExp2(ship.fog, ship.fogD); G.fogBase = ship.fogD; scene.background = new THREE.Color(ship.fog);
  post?.setGradeFor(ship, null, { instant: true, mode: G.mode });   // js/fx.js grade: snap to the hull's grade, no blend across the lift doors
  hemi.color.set(ship.light); hemi.groundColor.set(ship.floor);
  lamp.color.set(ship.light);
  if (earlyCompile) { earlyCompile = false; if (!TEST_MODE) try { prewarmPrograms(); } catch (e) { console.warn('compile', e.message); } }   // boarding (startRun): queue the deck's programs now, see earlyCompile

  if (NM) { const c = world.car; P.x = c.x; P.z = c.z; P.yaw = Math.atan2(-c.dx, -c.dy); P.pitch = 0; P.vx = P.vz = 0; }   // standing in the lift car, facing the doors
  else {
  const [sx, sy] = data.start; [P.x, P.z] = world.center(sx, sy);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => data.grid[sy + dy]?.[sx + dx] === 0);
  const [dx, dy] = dirs[0] || [1, 0]; P.yaw = Math.atan2(-dx, -dy); P.pitch = 0; P.vx = P.vz = 0; }
  world.reveal(P.x, P.z, 3);

  const rnd = data.rnd;
  const luck = perk('luck');
  const add = (kind, tile, mesh, extra = {}) => {
    const [cx, cz] = world.center(tile[0], tile[1]);
    mesh.position.x = cx + (extra.ox || 0); mesh.position.z = cz + (extra.oz || 0);
    scene.add(mesh); const e = { kind, mesh, x: mesh.position.x, z: mesh.position.z, t: rnd() * 6, ...extra }; ents.push(e); return e;
  };
  if (!NM) for (const c of data.chips) add('chip', c, makeItem('chip'));
  const sup = G.fx ? G.fx.supplies : 0;   // broken replicators = emptier supply lockers
  const nb = Math.max(0, 1 + (n > 2 ? 1 : 0) + luck + sup), nm = Math.max(1, 1 + luck + (n > 3 ? 1 : 0) + sup);
  for (let i = 0; i < (NM ? 0 : nb); i++) { const t = data.pickTile(() => true); if (t) add('battery', t, makeItem('battery')); }
  for (let i = 0; i < (NM ? 0 : nm); i++) { const t = data.pickTile(() => true); if (t) add('medkit', t, makeItem('medkit')); }
  const nt = 3 + Math.floor(rnd() * 4);
  for (let i = 0; i < nt; i++) { const t = data.pickTile(() => true); if (t) add('tribble', t, makeTribble(), { ox: (rnd() - 0.5) * 1.2, oz: (rnd() - 0.5) * 1.2 }); }
  // survivors + bodies
  if (NM && G.sim) simBodies(0, true);
  G.haul?.dispose(); G.haul = NM ? new Haul() : null;   // parked carts, NPC hauling, player carry/push (js/haul.js)
  if (NM && (!G.stow || G.stow.seed !== G.runSeed)) G.stow = new Stowage({ seed: G.runSeed });   // what is in every container this run (js/stowage.js)
  if (!G.kit || G.kit.who !== G.player || G.kit.run !== G.runSeed) { G.kit?.dispose(); G.kit = new Kit(NM ? G.player : null, G.runSeed, NM ? null : ['crowbar', 'tricorder_sec', 'flashlight']); G.kit.who = G.player; G.kit.run = G.runSeed; } else G.kit.dispose();   // belt kit (V/X/T, click)
  for (let i = 0; i < (NM ? 0 : 3 + (n > 2 ? 1 : 0)); i++) {
    const t = data.pickTile(() => true); if (!t) continue;
    const person = pickCrewFor(G.roster, zoneOfDeck(ship, G.shipDeck).label, rnd); if (person) person.status = 'seen';
    const m = makeSurvivor(rnd, person) || makeCrew([0xb02a20, 0xd0a020, 0x2a5fb0][Math.floor(rnd() * 3)]); m.rotation.y = rnd() * 6.28;
    if (person) m.userData.rank = person.short;
    const fake = !NM && n >= 2 && rnd() < 0.3; if (fake) markImpostor(m);   // a Slimeling wearing a face: small tells (js/humans.js)
    add('crew', t, m, { used: false, fake, person });
  }
  for (let i = 0; i < (NM ? 0 : n >= 3 ? 2 : 1); i++) { const t = data.pickTile(() => true); if (!t) continue; const person = pickCrewFor(G.roster, zoneOfDeck(ship, G.shipDeck).label, rnd); if (person) person.status = 'corpse'; add('body', t, makeCorpse(rnd, person) || makeCrew(0xb02a20, true), { used: false, person }); }
  { const t = data.rooms.find(r => r.type === 'sickbay'); if (t) {
      const tile = data.pickTile(([x, y]) => data.room[y][x] === 'sickbay');
      if (tile && (!G.fx || G.fx.emh)) add('emh', tile, makeMedHolo() || makeHologram(), { used: false });
  } }

  // Jiffy tubes: something worth crawling for in the middle, and sometimes something waiting
  for (const t of NM ? [] : data.tubes) {
    const mid = t.tiles[(t.ladder > 0 ? t.ladder : t.tiles.length) >> 1];   // on the lower run
    const kind = rnd() < 0.5 ? 'battery' : 'medkit'; add(kind, mid, makeItem(kind));
  }
  if (NM) G.threats = []; else spawnThreats(data, n, rnd);
  for (const t of data.tubes) if (!NM && n >= 3 && t.tiles.length >= 3 && rnd() < 0.4) gorns.push(makeEnemy('clinger', world, t.tiles[t.ladder === 1 ? 0 : 1], n, 0, scene, sound));
  if (!NM) placeGore(data, rnd, n);
  placeRepairPoints(data);
  if (NM) G.mad = null; else startDeckMadness(data, n, rnd);
  G.director?.reset(n);
  world.setLiftOpen(NM); world.setAlert(false); G.comms?.hud?.syncLighting(); world.setPower(true); sound.setPower(true);
  G.blackout = 0; G.blackT = NM ? 1e9 : 40 + Math.random() * 50; G.lurchT = 20 + Math.random() * 20; G.repairT = 0; G.distT = NM ? 1e9 : 20 + Math.random() * 20; G.hints = {};
  showCard(n, ship, data.flooded);
  $('decklbl').textContent = 'DECK ' + n;
  $('shipcls').textContent = ship.cls + '-class';
  $('shipname').textContent = ship.name + ' · ' + ship.reg;
  updateHUD();
  if (NM && !G.navTour && !G.coach && !localStorage.getItem('fb_navtour')) { G.navTour = 1; const tips = ['Nav: M opens the big map, G cycles guide pins, Tab shows the ship schematic.', 'Nav: the compass strip and the floor chevrons lead to your pinned destination.', 'Nav: in the lift, Enter takes the deck your guide pin needs.'];
    tips.forEach((t, i) => later(() => { if (G.phase === 'play') { G.say(t, 'good'); { const kh = $('keyhint'), keys = [['M', 'G', 'Tab'], [], ['Enter']][i] || []; if (kh) { kh.innerHTML = keys.map(k => `<kbd>${k}</kbd>`).join(''); kh.style.opacity = 1; setTimeout(() => { kh.style.opacity = 0; }, 9000); } } if (i === tips.length - 1) try { localStorage.setItem('fb_navtour', '1'); } catch (e) { /* private window */ } } }, 25000 + i * 14000)); }
  if (NM) { G.say(`${ship.name} ${ship.reg} — Deck ${n}, ${deckName(ship, G.shipDeck)}. All systems nominal.`, 'good'); if (!G.hinted) { G.hinted = 1; later(() => { if (G.phase === 'play') G.say('Step into any tubelift and pick a deck (E calls the panel). Tab: ship status.', 'comp'); }, 5000); } }
  else G.say(`${ship.name} ${ship.reg} — find ${data.chips.length} logic chips`, 'good');
  if (n === 1 && !NM) later(() => { if (G.phase === 'play' && G.deck === 1) G.say('Space: jump / climb crates · C while sprinting: slide · Q: grapple line', ''); }, 4500);
}

function spawnThreats(data, n, rnd) {
  const pool = shuffle(['gronk', 'drone', 'phantom']);
  const chosen = n === 1 ? [] :   // deck 1 is only the madness: a redshirt who loses it in front of you
    pool.slice(0, n < 3 ? 1 : n < 6 ? 2 : 3);
  G.threats = ['crazed'];
  const far = (f) => data.pickTile(([x, y]) => data.dist[x + y * data.W] >= data.maxD * f) || data.gornSpawn;
  chosen.forEach((type, i) => {
    const delay = Math.max(14, 30 - n * 2) + i * (n >= 6 ? 30 : 22) + 15;   // deeper decks: hostiles arrive further apart (a 3-hostile deck was brutal)
    gorns.push(makeEnemy(type, world, i === 0 ? data.gornSpawn : far(0.4), n, delay, scene, sound));
    G.threats.push(type);
  });
  const nc = n >= 2 ? Math.min(n >= 6 ? 2 : 3, 1 + Math.floor(rnd() * (1 + n / 3))) : 0; let made = 0;   // clingers capped (2 on deck 6+: the pool already holds three other hostiles)
  for (let i = 0; i < nc; i++) { const t = data.pickTile(([x, y]) => !data.room[y][x] && data.dist[x + y * data.W] > data.maxD * 0.15); if (t) { gorns.push(makeEnemy('clinger', world, t, n, 0, scene, sound)); made++; } }
  if (made) G.threats.push('clinger');
  if (n >= 2 && ents.some(e => e.fake)) G.threats.push('slimeling');
  // tutorial beyond deck 1: the first deck a threat appears on, one plain line about how to deal with it (once per run, a few seconds in)
  const TEACH = { gronk: 'Gronk: it cannot climb or crawl. Jump onto a crate, or duck into a Jiffy tube.', drone: 'Compliance Drone: a stun slows it, but it adapts to your zapper. Break line of sight.', phantom: 'Mr. Grinsworth only moves when you look away. Keep it in view and back off, or find the light.',
    clinger: 'Clingon Crawlers drop from the ceiling. Watch for dark patches overhead; grapple (Q) one off, or mash E if it lands.', slimeling: 'Some survivors are not. If one never blinks or ticks wetly when close, do not hug it.' };
  if (!NOM()) for (const k of G.threats) if (TEACH[k] && !G.taught[k]) { G.taught[k] = 1; later(() => { if (G.phase === 'play') G.say(TEACH[k], ''); }, 5000 + Object.keys(G.taught).length * 6500); }
}
function showCard(n, ship, flooded) {
  const c = $('card'); c.innerHTML = `<small>${ship.cls.toUpperCase()}-CLASS</small><b>DECK ${n}</b><span>${ship.name} · ${ship.reg} · ship deck ${String(G.shipDeck + 1).padStart(2, '0')} of ${ship.decks}</span>${flooded ? '<em>Coolant leak — deck flooded</em>' : ''}<div class="thr">${(G.threats || []).map(t => '<i>▲</i>' + THREATS[t]).join('<br>')}</div>`;
  { const cv = document.createElement('canvas'); cv.width = 640; cv.height = 250; drawSchematic(cv, ship, G.shipDeck); c.insertBefore(cv, c.querySelector('.thr')); }
  c.classList.remove('show'); void c.offsetWidth; c.classList.add('show');
}
function placeGore(data, rnd, n) {
  const w = world;
  const randOpen = () => data.openTiles[Math.floor(rnd() * data.openTiles.length)];
  const jit = (v, r) => v + (rnd() - 0.5) * r;
  // scattered splatters, more on deeper decks
  const nSplat = 5 + n * 3;
  for (let i = 0; i < nSplat; i++) { const t = randOpen(); if (data.grid[t[1]][t[0]] !== 0) continue; const [cx, cz] = w.center(t[0], t[1]); decals.floor('blood', jit(cx, TS * 0.8), jit(cz, TS * 0.8), 0.5 + rnd() * 1.1, rnd()); }
  // wall splats + claw marks + scorch
  const faces = w.wallFaces;
  for (let i = 0; i < 3 + n * 2 && faces.length; i++) { const f = faces[Math.floor(rnd() * faces.length)]; decals.wall('blood', f.px + f.dx * 0.01, 0.8 + rnd() * 1.6, f.pz + f.dy * 0.01, f.ry, 0.8 + rnd() * 1.4); }
  for (let i = 0; i < 2 + n && faces.length; i++) { const f = faces[Math.floor(rnd() * faces.length)]; decals.wall('claw', f.px + f.dx * 0.02, 1.3 + rnd() * 0.8, f.pz + f.dy * 0.02, f.ry, 1.0 + rnd() * 0.6); }
  for (let i = 0; i < 2 + n && faces.length; i++) { const f = faces[Math.floor(rnd() * faces.length)]; decals.wall('scorch', f.px + f.dx * 0.015, 0.7 + rnd() * 1.6, f.pz + f.dy * 0.015, f.ry, 0.8 + rnd() * 1.2); }
  // pools + drag trails at bodies
  for (const e of ents) if (e.kind === 'body') {
    decals.floor('blood0', e.x, e.z + 0.8, 2.2, 1); decals.floor('blood1', e.x + 0.3, e.z + 0.5, 1.6, 1);
    const [tx, ty] = w.tile(e.x, e.z); let cx = tx, cy = ty, dir = null;
    for (let seg = 0; seg < 5; seg++) {
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => data.grid[cy + b]?.[cx + a] === 0);
      if (!opts.length) break; if (!dir || rnd() < 0.3) dir = opts[Math.floor(rnd() * opts.length)];
      for (let k = 0; k < 4; k++) { const [px, pz] = w.center(cx, cy); decals.floor('blood2', px + dir[0] * k * 0.6 + jit(0, 0.3), pz + dir[1] * k * 0.6 + jit(0, 0.3), 1.1, 1 - seg * 0.12); }
      cx += dir[0]; cy += dir[1]; if (data.grid[cy]?.[cx] !== 0) break;
    }
  }
}



// ---- NPC walking on the player's deck: descend the path field toward a tile at walking pace, then take the pose of the spot
const WALK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]], POSE_OF = { console: 'interact', desk: 'interact', workbench: 'interact', labbench: 'interact', junction: 'interact', warpcore: 'interact', replicator: 'interact', bar: 'sitting_idle', table: 'sitting_idle', sofa: 'sitting_idle', bunk: 'sitting_idle', biobed: 'idle_talking', treadmill: 'jog_fwd', weightbench: 'idle_torch' };
function poseFor(e) { const H = e.mesh.userData.human; if (!H) return; const rep = atRepairStand(e); if (!rep && opStart(e)) return;   // simmed crew run the equipment's use script (js/haul.js, js/equipment.js); POSE_OF is the fallback
  const pose = rep ? 'idle' : POSE_OF[e.spot] || 'idle'; try { H.play(pose, { fade: 0.25 }); } catch (er) { H.play('idle', { fade: 0.25 }); } H.standing = pose.startsWith('idle'); e.walking = false; }
function pathField(tx, ty, tubes = false) { const c = G.fieldCache || (G.fieldCache = new Map()), k = tx + ',' + ty + (tubes ? 't' : ''); let f = c.get(k); if (!f) { f = tubes ? world.field(tx, ty, false, true) : world.field(tx, ty, true); const car = world.car; if (car && f[car.tx + car.ty * world.W] < 0) { const m = f[car.tx + car.dx + (car.ty + car.dy) * world.W]; if (m >= 0) f[car.tx + car.ty * world.W] = m + 1; }   /* the lift car counts as floor even while its doors are shut (crew step out of it) */ c.set(k, f); if (c.size > 60) c.delete(c.keys().next().value); } return f; }


// ---- fidgets and gestures (js/movement.js): an additive bone layer + face morphs on top of whatever clip is playing
const SIT_SPOTS = new Set(['bar', 'table', 'sofa', 'bunk']), WORK_SPOTS = new Set(['console', 'desk', 'workbench', 'labbench', 'junction', 'warpcore', 'replicator', 'tank', 'servers', 'weaponrack', 'tree']), CUE_OF = { yawn: 'sigh', groan: 'sigh', cough: 'clear', knuckles: 'crack', sigh: 'sigh', hum: 'hum', whistle: 'whistle' };
function fidgetStep(e, dt, d) {
  const H = e.mesh.userData.human; if (!H || !e.person || e.fake) return;
  if (opHook(e, dt, d)) return;   // an equipment Operator / cart / carried load drives the additive layer instead of the fidgeter
  const fid = e.fid || (e.fid = new Fidgeter(e.person, G.runSeed)), gtx = e.gaitCtx, h = G.comms ? G.comms.clock.localHour(e.person) : 2;
  const state = e.walk ? 'walking' : SIT_SPOTS.has(e.spot) ? 'sitting' : WORK_SPOTS.has(e.spot) ? 'working' : (d < 3.2 && G.phase === 'play' ? 'talking' : 'standing');
  const o = fid.update(dt, { state, stress: Math.max(0, Math.min(1, (G.comms?.alerts?.top()?.def.severity ?? 0) / 4)), tired: Math.max(0, Math.min(1, (h - 5) / 3)), late: !!gtx && h > 7 && h < 8, bored: state === 'sitting', playerNear: d < 4 });
  H.add = o.bones; const f = {}; for (const k of e.fidFace || []) f[k] = 0; Object.assign(f, o.face); H.face(f); e.fidFace = Object.keys(o.face);
  if (o.cue && d < 9) voiceCue(e.person, CUE_OF[o.cue] || o.cue);
}


// ---- dodging: step aside when the player sprints at someone standing still, then drift back to the spot
const DODGE_LINES = ['Whoa!', 'Watch it!', 'Hey, careful!', 'Coming through, huh?'];
function dodgeCheck(e, dt, d) {
  if (e.retT > 0) { e.retT -= dt; if (e.retT <= 0 && !e.walk && e.returnTo) { const r = e.returnTo; e.returnTo = null; startWalk(e, 0, 0, false, { point: r, run: false }); } }
  e.dodgeCool = (e.dodgeCool || 0) - dt; if (e.walk || e.dodgeCool > 0 || d > 2.6 || G.phase !== 'play') return;
  const sp = Math.hypot(P.vx || 0, P.vz || 0); if (!P.sprint || sp < 4.6 || G.menuPause) return;   // only a real sprint at someone makes them hop aside; walking up to people never scatters them
  const vx = P.vx / sp, vz = P.vz / sp, rx = e.x - P.x, rz = e.z - P.z, ahead = rx * vx + rz * vz, lat = rx * -vz + rz * vx; if (ahead < 0.1 || ahead > 2.3 || Math.abs(lat) > 0.7) return;
  const s = lat >= 0 ? 1 : -1, home = e.returnTo || [e.x, e.z];
  for (const k of [s, -s]) { const px = e.x + -vz * k * 0.95, pz = e.z + vx * k * 0.95; if (world.los(e.x, e.z, px, pz) && world.los(e.x + -vz * k * 0.3, e.z + vx * k * 0.3, px + -vz * k * 0.3, pz + vx * k * 0.3)) { e.dodgeCool = 5; startWalk(e, 0, 0, false, { point: [px, pz], run: true, returnTo: home }); if (e.person && Math.random() < 0.5) { const t = DODGE_LINES[Math.floor(Math.random() * DODGE_LINES.length)]; G.say(`${e.person.short}: ${t}`, 'npc'); try { speak(e.person, t); } catch (er) { } } return; } }
}
// collapse: the crew make for the shuttlebay (running, crawling through tubes when it is quicker) and the sim keeps them there
function evacuationStep(dt) {
  if (!G.phases || G.phases.index < 4 || !G.sim) return; G.evacT = (G.evacT || 0) - dt; if (G.evacT > 0) return; G.evacT = 1.2;
  const room = G.plan?.shuttlebay ? 'shuttlebay' : 'transporter';
  for (const p of G.roster.people) if (!p.isPlayer && !['dead', 'crazed', 'evacuated'].includes(p.status) && !G.sim.overridden(p) && ['mess', 'quarters', 'lounge', 'gym', 'holodeck', 'cargo', 'stores', 'laundry', 'arboretum'].includes(G.sim.where(p)?.room)) { if (hash01('evac', G.runSeed, p.id) < 0.6) G.sim.redirect(p, room, 'door', undefined, 'evacuating'); }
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
    if (p.isPlayer || st.sent.has(p) || ['dead', 'crazed', 'evacuated', 'corpse'].includes(p.status) || !S.st.has(p.id) || (S.overrideOf(p)?.prio ?? 0) >= 3 || onOrder(p)) continue;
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
  if (!chain.length) { gx = fx; gz = fz; } else { let pick = chain[0]; for (const c of chain) { const [cx, cz] = world.center(c[0], c[1]); if (c === chain[0] || (world.los(e.x, e.z, cx, cz) && [[0.34, 0], [-0.34, 0], [0, 0.34], [0, -0.34]].every(([ox, oz]) => world.los(e.x + ox, e.z + oz, cx + ox, cz + oz)))) pick = c; else break; } [gx, gz] = world.center(pick[0], pick[1]); }
  if (av === 0 && chain.length && chain[chain.length - 1][0] === w.tx && chain[chain.length - 1][1] === w.ty && world.los(e.x, e.z, fx, fz)) { gx = fx; gz = fz; }
  if (cur === 0) { gx = fx; gz = fz; }
  // pass others on the right-hand side (so two people meeting both step the same way), slow for anyone you cannot get round
  let slow = 1; const dxg = gx - e.x, dzg = gz - e.z, dg = Math.hypot(dxg, dzg) || 1, ux = dxg / dg, uz = dzg / dg, rx = uz, rz = -ux;   // (rx, rz) = right of travel
  const others = [...ents.filter(o => o !== e && o.kind === 'crew' && o.mesh && !o.board).map(o => ({ x: o.mesh.position.x, z: o.mesh.position.z, walk: !!o.walk, ent: o })), { x: P.x, z: P.z, player: true }];   // where their body really is (a seated / operating body sits on the seat or use point, not on its logical tile centre)
  if (cur < (e.bestF ?? 1e9) - 0.5) { e.bestF = cur; e.bestT = G.time; w.np = 0; } if (G.time - (e.bestT ?? G.time) > 5 && toEnd > 0.5) { e.forceT = 2; e.bestT = G.time; e.bestF = cur; if (++w.np >= 4 && w.opts.sim && (w.vanish ? hiddenFar : unseenAt)(e.x, e.z)) return finish(); }   /* a lift walk cut short vanishes: only where nobody can see it */   // no progress for 5 s: ignore everyone and head straight down the field for a moment; a schedule walk held up for 20 s is cut short, but only out of sight
  if (e.forceT > 0) e.forceT -= dt;
  for (const o of (tubeish || e.forceT > 0) ? [] : others) {
    const ox = o.x - e.x, oz = o.z - e.z, od = Math.hypot(ox, oz); if (od > 3.0 || od < 1e-3) continue; const ahead = (ox * ux + oz * uz) / od; if (ahead < 0.3) continue; const lat = ox * rx + oz * rz; if (Math.abs(lat) > 1.3) continue;
    const need = gt.space * 1.05 - (o.player ? 0.1 : 0), k = Math.max(0.25, 1 - od / 3.0) * 1.2, off = Math.min(need * k, dg * 0.6, 1.0); gx += rx * off; gz += rz * off;   // always bear right of them
    if (od < 0.8 + gt.space * 0.3 && (!(e.ghost > 0) || o.player)) slow = Math.min(slow, Math.max(0.05, (od - 0.35) / 0.8));
  }
  const carFull = (G.lift?.boardN || 0) >= CAR_SLOTS.length;   // a full car takes nobody else (they wait for the next one)
  if (w.vanish && toEnd < 2.4 && (world.grid[w.ty]?.[w.tx] !== 0 || ((G.lift?.shutT > 0 || carFull) && toEnd > 1.3))) slow = 0.05;   // the lift doors are shut (or closing on a full car): wait in front of them
  // waiting for the lift: stand beside the doors (LIFT_WAIT) while the car is shut / cycling or someone is stepping out (arrivals first)
  let liftWait = false; const car = world.car;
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
      if (k >= 0) { e.liftWait = k; liftWait = true; const [qx, qz] = spots[k], dq = Math.hypot(qx - e.x, qz - e.z); if (dq < 0.2) { gx = car.x; gz = car.z; slow = 0; atSpot = true; } else if (dq < 1.5 || world.los(e.x, e.z, qx, qz)) { gx = qx; gz = qz; slow = Math.max(0.05, Math.min(1, dq / 1.2)); }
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
  const sep = G.walkSep ?? WALK_SEP; if (!tubeish && (!nearCar || Math.hypot(e.x - world.car.x, e.z - world.car.z) > 1.3) && !atSpot && toEnd > 0.3 && !(e.ghost > 0)) for (const o of others) { if (o.player) continue; const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz); if (od < sep) { const side = od > 1e-3 ? Math.sign(ox * rx + oz * rz) || 1 : (e.person.id & 1 ? 1 : -1), k = Math.min(sep - od, 0.8 * dt) * side; e.x += rx * k; e.z += rz * k; } }   // personal space: a walker slides sideways (never back) off anyone closer than `sep` (side by side in a doorway, overtaking) instead of walking through them; not while squeezing past (ghost)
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
function simTileFor(person, e) {   // a tile in the person's room: beside the furniture of their spot (facing it) when there is some, else spread by id
  if (e.activity === 'repairing') { const t = repairStand(person); if (t) return t; }   // crew repair (js/repair.js): the tile beside the hardware / junction
  const d = world.d, S = G.social, sx = e.tx ?? e.stx, sy = e.ty ?? e.sty, kinds = propsFor(e.spot);   // spot -> prop kinds (js/equipment.js: bar -> table, locker -> shelving …)
  let R = sx == null ? null : d.rooms?.find(r => r.type === e.room && sx >= r.x && sx < r.x + r.w && sy >= r.y && sy < r.y + r.h) || null;   // the room instance the sim chose (friends converge on one), not any room of that type
  const inR = (x, y) => !R || (x >= R.x && x < R.x + R.w && y >= R.y && y < R.y + R.h), ok = (x, y) => d.grid[y]?.[x] === 0 && !world.isTube(x, y) && d.room[y][x] === e.room && inR(x, y) && !liftKeepClear(x, y);
  const takenN = (x, y) => ents.reduce((n, o) => { if (!o.simmed || o.person === person || o.board || o.walk?.vanish) return n; const [ox, oy] = o.walk && !o.walk.opts.point ? [o.walk.tx, o.walk.ty] : world.tile(o.x, o.z); return n + (ox === x && oy === y ? 1 : 0); }, 0), taken = (x, y) => takenN(x, y) > 0;   // someone stands there or is on the way to it
  // free time (js/social.js): sit down with whoever of your people is already there, else at your circle's table (anchorOf)
  let h = (person.id * 2654435761 + 7) >>> 0, pal = null;
  if (S && e.free) { for (const t of S.seekTargets(person).slice(0, 5)) { pal = ents.find(o => o.simmed && o.person?.id === t.id && o.room === e.room && !o.board && !o.walk?.vanish && inR(...(o.walk && !o.walk.opts.point ? [o.walk.tx, o.walk.ty] : world.tile(o.x, o.z)))); if (pal) break; } h = (S.anchorOf(person) * 2654435761 + 7) >>> 0; }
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
  const place = (e, o, t) => { e.room = o.room; e.spot = o.spot; e.stx = o.tx; e.sty = o.ty; e.free = o.free; e.faceAt = t.face || null; e.simProp = t.prop || null; };
  for (const e of ents.slice()) {   // leave / move
    if (e.kind !== 'crew' || !e.simmed) continue; const o = here.get(e.person.id), k = o ? `${o.room}|${o.spot}|${o.tx},${o.ty}` : 'lift';
    if (force) { if (!o || o.room !== e.room || e.board || e.walk?.vanish) { dropBody(e); have.delete(e.person); } continue; }
    if (e.board) continue;
    if (e.walk ? (!e.walk.opts.sim && !(!o && e.haul && car)) || e.walk.opts.sim === k : e.simKey === k || (o && o.room === e.room && busy(e))) continue;   // on its way there / already there / someone else's walk (haul, repair, dodge) / held (combat, repair pose). A cart job does not outlast the person's time on the deck: when the sim sends them off it, they leave the cart and walk to the lift (js/haul.js drops a job whose walk is replaced; iteration 6: the sim had them riding while the body kept pushing, one body too many on the deck)
    if (!o) { if (car) startWalk(e, car.tx, car.ty, true, { sim: k, ...(runFor(e.person) ? { run: true, tubes: true } : {}) }); else if (unseenAt(e.x, e.z)) dropBody(e); continue; }   // left the deck: walk to the lift and go
    const t = simTileFor(e.person, o); if (t) { place(e, o, t); startWalk(e, t[0], t[1], false, { sim: k, off: t.off, ...(runFor(e.person) ? { run: true } : {}) }); }   // a new room or spot on this deck: walk there
  }
  let n = 0; for (const o of here.values()) {   // arrive: out of the lift car (its doors are shut, or it is out of sight), a few at a time
    if (have.has(o.person) || o.person.status === 'dead' || o.person.status === 'crazed') continue;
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
initHaul({ camera, get gorns() { return gorns; }, killMad, nearestRepair, get world() { return world; }, get ents() { return ents; }, scene, P, G, vmScene, sound, startWalk, simTileFor, gaitFor, pathField, cue: (p, c) => voiceCue(p, c), speak });   // js/haul.js glue context
G.nav = new NavHUD({ G, P, TS, NOM, get world() { return world; }, get repairPts() { return repairPts; } });   // js/nav-hud.js
G.menus = new Menus({ G, P, NOM, camera, renderer, canvas, get world() { return world; }, get ents() { return ents; }, isLocked: () => locked, requestLock, resumeGame, pause: () => { G.phase = 'paused'; showScreen('pause'); }, interact, talkMenu, terminalMenu, dutyMenu, showStatus });   // js/menus.js (key router: registered before main's keydown)
G.panels = new PanelUI({ getCore: () => G.shipCore, getCtx: () => panelCtx, ui: G.ui, say: (m, c) => G.say(m, c), onChange: panelChanged, onClose: standUp });   // js/panels.js: station panels (live: the world keeps running)
G.stowUI = new StowUI({ stow: () => G.stow, take: stowTake, put: stowPut, stowables, ui: G.ui, say: (m, c) => G.say(m, c) });   // js/stowage.js: lockers, cabinets, drawers, crates (live layer, like a panel)
G.pad = new PadInput({ G, P, CFG, NOM, fire, secondary: () => { if (!(NOM() && G.combat?.secondary(true))) fireGrapple(); }, resume: () => resumeGame() });
G.jobgame = new JobGameUI({ G, CFG, sound, caption: (t) => caption(t), store: learnedStore(() => CFG.learned, (v) => { CFG.learned = v; saveCfg(); }) });   // the job mini-game layer (js/jobgame-ui.js); CFG.learned = tools already explained
// Do a duty round / mission task "properly": at a station, the mini-game for what the job is (js/jobgames.js gameFor: label / room / sys, then the
// station itself; duty loops and mission tasks alike), after a one-time
// instruction card for that tool; the result sets the job's quality and time (win: proper and faster; fail: rushed, still done). Esc cancels:
// nothing happens and the job stays due. No tool at the spot, no UI (headless node), or the job cannot start here: the old direct path.
G.jobSeq = 0;
G.sites = new WorkSites({ THREE, G, P, keys, scene, getWorld: () => world, CFG, sound });   // js/worksite-ui.js: in-room work sites (markers, checklist, item in hand)
// opts.console: play the station's console game even when the job is physical (tests / debugging)
const resultCard = (res, label) => { if (res.quality === 'proper') { G.sites?.card?.(`${String(res.label || 'Done').toUpperCase()} — ${label}`, ''); return; } const ok = res.why === 'time' ? 'OUT OF TIME' : res.label.startsWith('Ran') ? 'OUT OF TIME' : 'FUMBLED'; G.sites?.card?.(`${ok} — ${label}. Logged as RUSHED, duty score down.`, 'bad'); };   // one full-width card for every job end (games, console jobs, work sites)
function startJob(it, opts = {}) {
  const D = G.duty; if (!D) return { ok: false, why: 'no duty' };
  const run = (q, o) => it.task ? D.doTask(it.id, q) : D.perform(it.id, q, o), label = it.label || it.task;
  const job = jobFor({ ...it, label }), c = D.check(it.id); if (!c.ok) return c;
  if (G.sites?.active) return { ok: false, why: `Finish ${G.sites.run.def.name.toLowerCase()} first ([J] stop working)` };
  if (job?.type === 'job' && !opts.console && G.ui) {   // the job's own mechanic (js/jobs/<billet>__<slug>.js): in the room (work-site host) or on the console overlay
    const mod = job.mod, seed = hash('job', G.runSeed || 1, it.id, G.jobSeq++);
    const apply = (res) => { resultCard(res, label); const rr = run(res.quality, { timeMul: res.timeMul, game: res }); if (!rr.ok) { G.say(rr.why, 'warn'); return; } G.say(`${res.label}: ${label}${rr.secs > 4 ? ` — logging it, ~${Math.round(rr.secs)} s` : ''}`, res.quality === 'proper' ? 'good' : 'warn'); };
    const cancelled = () => G.say(`Stopped — ${label} is still due.`);
    if (mod.host === 'room' && world) { const r = G.sites.start(it, null, { seed, mod, apply, cancelled }); return r.ok ? { ok: true, sites: true, job: mod.id } : r; }
    if (mod.host === 'console' && G.jobgame && !G.jobgame.active) { G.jobgame.start({ tool: { id: 'job:' + mod.id, name: mod.tool || mod.title, kind: 'job', how: mod.how, keys: mod.keys, mech: mod }, seed, label, station: stationName(it), apply, cancelled }); return { ok: true, game: true, job: mod.id }; }
  }
  if (job?.type === 'sites' && !opts.console && world && G.ui) {
    const seed = hash('worksite', G.runSeed || 1, it.id, G.jobSeq++);
    const r = G.sites.start(it, job.def, { seed, variant: job.variant, apply: (res) => {
      resultCard(res, label); const rr = run(res.quality, { timeMul: res.timeMul, game: res }); if (!rr.ok) { G.say(rr.why, 'warn'); return; }
      G.say(`${res.label}: ${label}`, res.quality === 'proper' ? 'good' : 'warn'); },
      cancelled: () => G.say(`Stopped — ${label} is still due.`) });
    return r.ok ? { ok: true, sites: true } : r;
  }
  const tool = job?.type === 'game' ? job.tool : gameFor({ ...it, label });
  if (!tool || !G.jobgame || !G.ui || G.jobgame.active) return run('proper');
  const seed = hash('jobgame', G.runSeed || 1, it.id, G.jobSeq++);
  G.jobgame.start({ tool, seed, label, station: stationName(it), apply: (res) => {
    resultCard(res, label); const r = run(res.quality, { timeMul: res.timeMul, game: res }); if (!r.ok) { G.say(r.why, 'warn'); return; }
    G.say(`${res.label}: ${label}${res.quality === 'proper' ? ` (${res.perfect ? 'half' : '40 % less'} time)` : ''}`, res.quality === 'proper' ? 'good' : 'warn'); },
    cancelled: () => G.say(`Cancelled — ${label} is still due.`) });
  return { ok: true, game: true };
}
const SPOT_NAME = { console: 'console', desk: 'desk terminal', captain_chair: 'command chair', 'command chair': 'command chair', holocube: 'holo-emitter', pad: 'transporter pad', lift: 'lift panel', junction: 'junction box', door: 'door panel', corridor: 'relay box', warpcore: 'core', replicator: 'replicator', stove: 'range', sink: 'sink', workbench: 'workbench', biobed: 'biobeds', locker: 'stores locker', tree: 'grow beds', table: 'tables', counter: 'counter' };
function stationName(it) { return `${ROOMS[it.room]?.label || it.room} · ${SPOT_NAME[it.spot] || it.spot || 'station'}`; }
// ---- "Do it properly" from anywhere (J board, J menu, hold-J wheel): start now when you are at the job, otherwise pin the route there and
// start it when you arrive (G.jobGo; checked in nomTick). One pending job at a time; a new choice replaces it.
const NO_STATION = ['door', 'corridor', 'lift', 'any', 'post'];
function nearSpot(spot, room, r = 3.6) { if (!world || !spot || NO_STATION.includes(spot)) return true; const ps = world.d.props.filter(p => p.kind === spot && world.d.room[p.ty]?.[p.tx] === room); if (!ps.length) return true; return ps.some(p => { const [x, z] = world.center(p.tx, p.ty); return Math.hypot(x - P.x, z - P.z) < r; }); }
function atJob(it) { const D = G.duty; if (!D || D.place.room !== it.room) return false; const j = jobFor({ ...it, label: it.label || it.task }); return j?.type === 'sites' || (j?.type === 'job' && j.host === 'room') || nearSpot(it.spot, it.room); }
function jobTarget(it) {   // a pin for the job's station on this deck (tile), else the room type (any deck: nav plans lift + walk)
  const cur = G.shipDeck ?? 0, rooms = world?.d.rooms.filter(r => r.type === it.room) || [];
  if (rooms.length) { const [ptx, pty] = world.tile(P.x, P.z), r = rooms.sort((a, b) => Math.hypot(a.x + a.w / 2 - ptx, a.y + a.h / 2 - pty) - Math.hypot(b.x + b.w / 2 - ptx, b.y + b.h / 2 - pty))[0];
    const jt = jobFor({ ...it, label: it.label || it.task }), st = jt?.type !== 'sites' && jt?.host !== 'room' && world.d.props.find(p => p.kind === it.spot && p.tx >= r.x && p.tx < r.x + r.w && p.ty >= r.y && p.ty < r.y + r.h);
    return { deck: cur, tx: st ? st.tx : r.x + (r.w >> 1), ty: st ? st.ty : r.y + (r.h >> 1), type: it.room }; }
  return { type: it.room };
}
function findJob(g) { const D = G.duty; return g.task ? D?.tasks.find(t => t.id === g.id) : D?.loop(g.id); }
function goJob(it) {
  const D = G.duty; if (!D || !it) return { ok: false, why: 'no duty' }; const label = it.label || it.task, c = D.check(it.id);
  if (!c.ok && !/^(Do this in|Go to) /.test(c.why || '')) return c;   // busy / not due: say why
  if (G.sites?.active) return { ok: false, why: `Finish ${G.sites.run.def.name.toLowerCase()} first ([J] stop working)` };
  if (c.ok && atJob(it)) { clearJobGo(); return startJob(it); }
  const j = jobFor({ ...it, label }), where = j?.type === 'sites' || j?.host === 'room' ? (ROOMS[it.room]?.label || it.room) : stationName(it);
  G.jobGo = { id: it.id, task: !!it.task, label, room: it.room, spot: it.spot, where, at: G.time };
  G.nav?.setPin?.({ kind: 'job', id: 'job:' + it.id, label, icon: 'do', ...jobTarget(it) }, false);
  G.say(`${label}: head to the ${where} — route pinned. It starts when you get there.`, 'comp'); sound.tone?.(520, 0.07, 'sine', 0.05);
  return { ok: true, routed: true };
}
function clearJobGo() { if (!G.jobGo) return; G.jobGo = null; const N = G.nav; if (N?.pin?.kind === 'job') { N.setPin(null, false); N.pins.cleared = false; } }
function jobGoTick() {
  const g = G.jobGo; if (!g || G.phase !== 'play' || G.jobgame?.active || G.sites?.active) return; const it = findJob(g);
  if (!it || (g.task ? it.state !== 'active' : !['due', 'idle'].includes(it.state))) { clearJobGo(); return; }
  if (atJob(it)) { clearJobGo(); const r = startJob(it); if (!r.ok) G.say(r.why, 'warn'); }
}
G.goJob = goJob; G.clearJobGo = clearJobGo;
G.startJob = startJob;
G.combat = new Melee();   // js/grapple.js (uses the initHaul context above)
G.talk = new Talk({ G, P, THREE, NOM, camera, scene, renderer, CFG, vmScene, get post() { return post; }, get world() { return world; }, get ents() { return ents; }, speak, commsData, duties: () => DUTIES, voiceBark, canTalk: () => (G.phases?.hazard?.(G.shipDeck + 1, { zone: G.duty?.place.room === 'engineering' ? 'engineering' : '' }) ? 'Not now!' : null) });   // js/talk.js (after Menus: its key listener runs after the router)


// ---- NPC repair response glue (js/repair.js decides who goes where, in the abstract): here bodies walk (run when urgent) to the hardware
// on the player's deck, kneel / work the console with their handheld in hand, sparks fly, a small floating marker shows en route / working
// (progress ring) / needs a part, and the comm bus carries their lines. The player can hold E alongside (assist), take over, or order.
const runFor = (p) => { const ov = G.sim?.overrideOf?.(p); return !!ov && ((ov.prio >= 2 && ov.activity !== 'ordered') || (ov.activity === 'repairing' ? !!G.repair?.jobOf(p)?.urgent : true)); };
function setupRepair() {
  G.repair = null; if (!NOM() || !G.sim || !G.shipDecks) return;
  const say = (p, text, o = {}) => {
    const e = ents.find(x => x.simmed && x.person === p), d = e ? Math.hypot(e.x - P.x, e.z - P.z) : 1e9;
    if (!o.local) G.comms?.sim?.say?.({ from: commParty(p), to: o.to || BRIDGE_PARTY, text, priority: o.priority || 'routine', channel: 'comm', kind: 'repair' });
    else if (d < 8) G.say(`${p.short}: ${text}`, 'npc');
    if (d < 6) { try { speak(p, text, { gain: Math.max(0.25, Math.min(1, 1.2 - 0.15 * d)) }); } catch (er) { } }
  };
  G.repair = new RepairCrew({ roster: G.roster, sim: G.sim, shipState: G.shipState, clock: G.comms.clock, duties: DUTIES, decks: G.shipDecks.map(s => s.data), ship: G.ship, seed: G.runSeed, pace: G.pace, phases: G.phases, duty: G.duty, social: G.social, say, bodyState: repairBodyState, player: G.player });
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
  G.pin = { kind: 'task', id: ev.id, room: ev.room, deck: s?.deck ?? G.shipDeck, tx: s?.tx, ty: s?.ty, label: ev.task };
  G.intro = { task: ev.task, id: ev.id, room: ev.room, t: 0 }; G.hud2?.hintEl?.classList.add('glow');
}
function endIntro() { G.intro = null; G.introDone = true; G.pin = null; G.hud2?.hintEl?.classList.remove('glow'); }
function introHint(dt) {
  const I = G.intro; if (!I) return ''; I.t += dt; if (I.t > 12) G.hud2?.hintEl?.classList.remove('glow');
  return G.duty.place.room === I.room ? `[J] Mission task: ${I.task} — due by end of shift` : `✦ Mission task: ${I.task} → ${ROOMS[I.room]?.label || I.room}, deck ${G.pin ? G.pin.deck + 1 : '?'} · route pinned`;
}

// ---- the player's billet: duty loops, orders, delegation, reports, mission task board (js/duty.js, js/hud-duty.js)
function setupDuty() {
  G.hud2?.destroy(); G.hud2 = null; G.duty = null; G.coach?.destroy(); G.coach = null; if (!NOM()) return;
  const say = (m) => { if (m.kind === 'report') G.comms?.sim?.say?.({ from: commParty(m.from), to: BRIDGE_PARTY, text: m.text, priority: 'routine', channel: 'comm', kind: 'report' }); };
  // pace (js/pace.js): one scalar T, applied once each: clock rate, ShipState cascades, Duty constructor, Phases constructor (docs/pacing.md)
  G.pace = G.pace || readPace(location.search, localStorage, navigator.webdriver); G.comms.clock.setPace(G.pace.T); G.shipState.paceT = G.pace.T;
  G.duty = new Duty({ player: G.player, roster: G.roster, clock: G.comms.clock, sim: G.sim, duties: DUTIES, shipState: G.shipState, say, seed: G.runSeed, mission: G.mission, pace: G.pace });
  G.duty.atJob = orderAt;   G.hud2 = new DutyHUD({ getPhase: () => G.phase, onMenu: dutyMenu }); G.hud2.attach(G.duty);
  if (!navigator.webdriver && new URLSearchParams(location.search).get('coach') !== '0') G.coach = new Coach({ G, P, getPhase: () => G.phase }); if (G.coach && G.duty) G.duty.hold = () => G.coach.step >= 0 && G.coach.step < 5;   // a newcomer still in training never loses a round to the walk
  G.phases = new Phases({ shipState: G.shipState, alerts: G.comms.alerts, roster: G.roster, duty: G.duty, seed: G.runSeed, say: (t, k) => G.say(t, k), enabled: !navigator.webdriver || new URLSearchParams(location.search).get('phases') === '1', pace: G.pace });
  setupRepair(); G.pin = null; G.jobGo = null; G.sites?.cancel('new run'); G.intro = null; G.introDone = false; G.attn = {}; G.barkAt = G.nodAt = undefined;
  G.phases.on((ev) => { if (ev.type === 'end') nomEnd(); else if (ev.type === 'sabotage') G.say(`Security: ${ev.who}'s badge was used at a junction panel.`, 'warn'); });
  G.duty.on((ev) => {
    const g = G.say;
    if (ev.type === 'due') g(`Duty: ${ev.label} (${ev.room}). [J]`, 'comp');
    else if (ev.type === 'task') { g(`Task open: ${ev.task} (${ev.room}) — due by end of shift`, 'comp'); if (ev.first) startIntro(ev); }
    else if (ev.type === 'taskdone' && G.intro && G.intro.task === ev.task) endIntro();
    else if (ev.type === 'done') g(ev.auto ? `Round skipped: ${ev.label}. It comes round again.` : ev.quality === 'proper' ? `${ev.label}: done properly.` : `${ev.label}: ${ev.quality}.`, ev.quality === 'proper' ? 'good' : ev.auto ? 'comp' : 'warn');
    else if (ev.type === 'refused') { g(ev.text.startsWith(ev.who) ? ev.text : `${ev.who}: ${ev.text}`, 'warn'); if (ev.person) refuseReact(ev.person, ev.text); }
    else if (ev.type === 'witness' || ev.type === 'audit') g(`${ev.who}: ${ev.text}`, 'warn');
    else if (ev.type === 'consequence') g(`${ev.name} is ${ev.status} — neglected maintenance.`, 'warn');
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
// the board's crew orders: the department's free people (head first) walk to the room the step needs
const DEPT_SAY = { sciences: 'Sciences', medical: 'Medical', security: 'Security', engineering: 'Engineering' };
function missionCrew(dept, room, secs, activity) {
  const S = G.sim, people = (G.roster?.people || []).filter(p => !p.isPlayer && p !== G.player && p.dept === dept && !['dead', 'corpse', 'crazed', 'evacuated'].includes(p.status));
  const heads = new Set((G.roster?.heads || []).filter(Boolean).map(p => p.id)), pick = people.sort((a, b) => (heads.has(b.id) ? 1 : 0) - (heads.has(a.id) ? 1 : 0) || b.rank - a.rank).slice(0, 2);
  if (S) for (const p of pick) S.redirect(p, room, 'door', secs, activity, { prio: 2 });
  return pick;
}
// ship events (js/events.js): something happens to the ship every few minutes; the bridge works through the steps
function eventsTick(dt) {
  const E = G.shipCore?.events; if (!E || G.phase !== 'play') return;
  const ctx = { core: G.shipCore, alerts: G.comms?.alerts, ship: G.shipState, plan: G.ship?.plan };
  if (G.eventUrl && EVENT_TYPES[G.eventUrl] && !E.active) { const r = E.start(G.eventUrl, ctx, G.time || 0); G.eventUrl = null; if (r.ok) G.say(`${r.text}`, 'warn'); }   // ?event=ion_storm etc.: start one at once (testing)
  const evs = E.tick(dt, ctx, G.time || 0);
  for (const e of evs) {
    if (e.what === 'start') { G.say(e.text, 'warn'); if (e.type === 'first_contact') { sound.chirp?.(); G.say('Comms: incoming hail. Answer at the comms station (Hails).', 'comp'); } }
    else if (e.what === 'worse') { G.say(e.text, 'warn'); P.shake = Math.max(P.shake, 0.2); sound.thud?.(0.3); }
    else if (e.what === 'done') { G.say(e.text, 'good'); music.sting('win'); }
    else if (e.what === 'fail') G.say(e.text, 'warn');
    else G.say(`Event: ${e.text}`, 'comp');
  }
  if (evs.some(e => e.what === 'done' || e.what === 'fail')) saveShip();
}
function nomTick(dt) {
  if (!NOM() || !G.sim || worldPaused()) return;   // a menu / wheel / map / terminal / conversation is open: the ship holds still
  G.sim.tick(dt); if (!G.away) { alertStations(dt); evacuationStep(dt); simBodies(dt); G.haul?.tick(dt); } G.repair?.tick(dt); if (!G.away) repairBodies(dt);   // on an away site the ship runs on without you: no crew bodies, no alerts here
  const D = G.duty; if (!D) return;
  const d = !G.away && world?.d; if (d) { const tx = Math.floor(P.x / TS), ty = Math.floor(P.z / TS); D.setPlace(G.shipDeck + 1, d.room?.[ty]?.[tx] || 'corridor'); }
  D.tick(dt); G.hud2?.update(dt); G.coach?.tick(dt); if (!G.away) { ambientBarks(dt); G.sites?.tick(dt); jobGoTick(); } researchTick(dt); towTick(dt); if (!G.away) eventsTick(dt);   // no ship events start while the away team is out
  if (G.phases && !G.away) { G.phases.tick(dt); const hz = G.phase === 'play' ? G.phases.hazard(G.shipDeck + 1, { zone: D.place.room === 'engineering' ? 'engineering' : '' }) : null; if (hz) { G.hp -= hz.rate * dt; $('danger').style.opacity = 0.5; if (!G.hazT || G.hazT < G.time - 8) { G.hazT = G.time; G.say(`Warning: ${hz.cause}. Get out!`, 'warn'); } if (G.hp <= 0) nomDie(hz.cause); } else if (G.phase === 'play' && G.hp < G.maxHp && !G.smoke?.fx?.dense) G.hp = Math.min(G.maxHp, G.hp + dt * 2); }   // no regen in dense smoke
  if (G.hud2 && G.phase === 'play' && !G.away) { const room = D.place.room, due = D.loops.find(l => l.state === 'due' && l.room === room) || D.tasks.find(t => t.state === 'active' && t.room === room); G.hud2.setHint(G.sites?.active ? G.sites.hint() : D.busy ? `Working: ${D.busy.loop.label}…` : G.jobGo ? `✦ ${G.jobGo.label}: go to the ${G.jobGo.where} — it starts when you get there · [G] guide` : (G.intro && (!due || due.task === G.intro.task)) ? introHint(dt) : (dutyHere() ? `[E] ${(dutyHere().label || dutyHere().task)}   ·   [J] rush / skip…` : '')); }
}
// the whole world pauses while any menu / wheel / panel / map / terminal / conversation is open (G.menuPause is set by the menus agent)
function worldPaused() { return !!(G.menuPause || G.paused); }
G.worldPaused = worldPaused;
function dutyMenu() {
  const D = G.duty, H = G.hud2; if (!D || !H) return; const room = D.place.room, say = G.say;
  const doIt = (it) => H.openMenu(it.label || it.task, QUALITIES.map(q => ({ label: Q_LABEL[q], note: q === 'proper' ? `${Math.round((it.dur || 2) * 3.3 * 1.2)}s` : '', run: () => { if (q === 'proper') { H.closeMenu?.(); const r = goJob(it); if (!r.ok) say(r.why, 'warn'); return; } const r = it.task ? D.doTask(it.id, q === 'skipped' ? 'skipped' : q) : D.perform(it.id, q); if (!r.ok) say(r.why, 'warn'); else if (q === 'rushed') { const j = jobFor({ ...it, label: it.label || it.task }); say(`Rushed: ${j?.type === 'job' ? j.mod.rush : j?.type === 'sites' ? siteRushNote(j.def, G.jobSeq++) : rushNote(j?.tool, G.jobSeq++)}`, 'warn'); } else if (it.task) say(`Task ${q}: ${it.task}`, 'good'); } })), 'How will you do it?');   /* rushing never plays a game: one key, one line about the corner cut */
  const here = [...D.loops.filter(l => l.state === 'due' || l.state === 'idle').map(l => ({ ...l, off: l.room !== room || l.state === 'delegated', note: l.room !== room ? `go to ${l.room}` : l.state === 'due' ? 'due' : 'not yet' })), ...D.tasks.filter(t => t.state === 'active').map(t => ({ ...t, label: t.task, off: t.room !== room, note: t.room !== room ? `go to ${t.room}` : 'now' }))];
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


// ---- death in Systems Nominal: you are not out of the run, you pick someone else to be. End of watch: summary.
// ---- voyage and career (js/voyage.js): the voyage rides in the ship save slot
// ---- sound: the mixer (settings sliders) and the music mood (js/music.js)
function mixOf(c) { const v = (k) => Number.isFinite(+c?.[k]) ? Math.max(0, Math.min(1, +c[k])) : MIX_DEF[k]; return { sfx: v('mixSfx'), amb: v('mixAmb'), music: v('mixMusic'), voice: v('mixVoice') }; }
const CRISIS_ALERTS = ['red', 'fire', 'hull_breach', 'intruder', 'abandon_ship', 'contamination'];
// what the player walks on (footsteps, js/audio.js step): carpet in quarters and lounges, grating in engineering, the tubes and cargo, ground on away sites, deck plate elsewhere
const FLOOR_CARPET = new Set(['quarters', 'readyroom', 'lounge', 'holodeck']), FLOOR_GRATE = new Set(['engineering', 'jefferies', 'cargo', 'shuttlebay', 'workshop', 'stores', 'datacore']);
function stepFloor() { if (G.away) return 'ground'; const [tx, ty] = world.tile(P.x, P.z), rt = world.d.room[ty]?.[tx]; return FLOOR_CARPET.has(rt) ? 'carpet' : FLOOR_GRATE.has(rt) ? 'grate' : 'plate'; }
function musicMood() {   // crisis: red alert or a ship emergency; explore / dread: an away site; travel: the ship under way; duty: a social room at rest; otherwise quiet
  if (!NOM() || !G.shipCore || !['play', 'briefing'].includes(G.phase)) return null;
  const A = G.comms?.sim?.alerts || G.comms?.alerts, ev = G.shipCore.events?.active;
  if (CRISIS_ALERTS.some(id => A?.has?.(id)) || (ev && ev.type !== 'drill')) return 'crisis';
  if (G.away) return G.away.trip?.kind === 'derelict' ? 'dread' : 'explore';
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
  return { r, html: `<h4>Captain's log, stardate ${r.stardate.toFixed(1)}</h4>${r.promoted ? `<div><b>Promoted: ${esc(G.player.full)}</b></div>` : ''}<div class="c">${esc(r.entry.text)}</div><div class="c">Voyage: ${V.watches} watch${V.watches === 1 ? '' : 'es'} · merit ${V.merit} of ${r.need} for the next promotion${G.player.rank >= 5 ? ' (top rank reached)' : ''}</div>` };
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
function summaryHTML(title, lead) {
  const D = G.duty, sm = D.summary(), ph = G.phases?.status(), mp = D.missionProgress(ph?.index || 0), md = MISSIONS[G.mission] || G.mission;
  const chain = [...D.chain]; if (ph?.label) chain.unshift(`${ph.label} reached ${ph.phase} (${Math.round(ph.severity * 100)}% severity)`);
  return `<h2>${title}</h2><div>${lead}</div><h4>Mission</h4><div>${md} — crew tasks ${mp.pct}% on track, your duties ${sm.score}% (${sm.stats.proper} proper, ${sm.stats.rushed} rushed, ${sm.stats.faked} faked, ${sm.stats.skipped} skipped${sm.stats.missed ? `, ${sm.stats.missed} rounds missed` : ''})${sm.tasks?.total ? `, mission tasks ${sm.tasks.done}/${sm.tasks.total}` : ''}</div>
    <h4>What happened</h4>${chain.length ? chain.map(c => `<div class="c">${c.replace(/[&<>]/g, '')}</div>`).join('') : '<div class="c">Nothing went wrong that you could be blamed for.</div>'}
    ${researchHTML()}
    <h4>Crew opinion of you</h4><div>${Math.round(sm.trust * 100)}% trust · ${sm.stats.caught} times caught · ${sm.stats.orders} orders (${sm.stats.refused} refused) · ${sm.stats.delegated} delegated</div>`;
}
function nomDie(cause) {
  releaseCling();
  if (G.phase === 'nomdead' || !G.duty) return; G.phase = 'nomdead'; document.exitPointerLock?.(); sound.death?.(); G.hp = 0; $('danger').style.opacity = 0;
  G.nomDeaths = (G.nomDeaths || 0) + 1; G.lastCause = cause; const old = G.player; old.status = 'dead'; G.duty.chain.push(`${old.short} (${old.title}) died: ${cause}`);
  const near = G.roster.people.filter(p => !p.isPlayer && !['dead', 'corpse', 'crazed', 'evacuated'].includes(p.status));
  const mine = near.filter(p => p.dept === old.dept), pool = [...mine.slice(0, 3), ...near.filter(p => !mine.includes(p)).sort((a, b) => b.rank - a.rank).slice(0, 3)].slice(0, 5);
  G.hud2.showEnd(summaryHTML(`${old.short} is dead`, `${old.full || old.short}, ${old.title} — ${cause}.`) + '<h4>Carry on</h4>', [...pool.map(p => ({ label: `Continue as ${p.short} (${p.title})`, run: () => switchPlayer(p) })), { label: 'Back to the menu', run: () => toMenu() }]);
}
function nomEnd() {
  if (G.phase === 'nomend' || G.phase === 'nomdead' || !G.duty) return; G.phase = 'nomend'; document.exitPointerLock?.();
  const left = G.duty.shiftEnd(), pc = paceFor(G.pace?.id), ph = G.phases.status();   // shift end: unfinished mission tasks count against the score (js/duty.js)
  const tasksLine = G.duty.tasks.length ? ` Mission tasks: ${G.duty.tasks.length - left.length} of ${G.duty.tasks.length} done${left.length ? `, ${left.length} left unfinished` : ''}.` : '';
  const rec = G.recorded ? { rank: G.lastRank } : (G.recorded = true, recordRun({ cause: `Watch ended, ship ${ph.phase === 'nominal' ? 'in good order' : ph.phase}`, won: true }));
  const vy = voyageEnd(ph);
  G.hud2.showEnd(summaryHTML('Watch ended', `${pc.label} — ${pc.minutes} minutes on ${G.ship.name}. The ship is ${ph.phase === 'nominal' ? 'in good order' : ph.phase}.${tasksLine}${G.repair ? ` The crew patched ${G.repair.stats.done} fault${G.repair.stats.done === 1 ? '' : 's'}.` : ''}`) + vy.html, [{ label: G.voyage ? 'Next watch' : 'New watch', run: () => newRun() }, ...(G.voyage ? [{ label: 'Start a new voyage', run: () => H2menu() }] : []), { label: 'Back to the menu', run: () => toMenu() }]);
  { const card = G.hud2.endEl?.querySelector('.card'); if (card) { const el = document.createElement('div'); card.insertBefore(el, card.querySelector('.acts')); renderBoard(el, SAVE, G.mode, rec.rank); } }
}
function toMenu() { if (G.phase === 'nomdead' && G.duty && !G.recorded) { G.recorded = true; recordRun({ cause: G.lastCause || 'Died on watch' }); } G.hud2?.hideEnd(); G.hud2?.destroy(); G.hud2 = null; G.phase = 'title'; titleBoard(); showScreen('title'); }
function switchPlayer(p) {
  const at = G.sim.where(p), old = G.player; if (G.voyage && old.status === 'dead') { G.voyage.died(old, G.lastCause, p); saveShip(); } old.isPlayer = false; p.isPlayer = true; G.player = p; G.sim.setPlayer(p); G.comms?.sim.setPlayer(p);
  const nd = new Duty({ player: p, roster: G.roster, clock: G.comms.clock, sim: G.sim, duties: DUTIES, shipState: G.shipState, say: G.duty.say, seed: G.runSeed, mission: G.mission, pace: G.pace }).inherit(G.duty); if (G.repair) { G.repair.duty = nd; G.repair.player = p; }
  G.duty = nd; G.phases.duty = nd; G.hud2.attach(nd); G.hp = G.maxHp; G.stamina = 100; G.hud2.hideEnd(); hideScreens(); fade(0);
  loadDeck(Math.min(G.ship.decks, Math.max(1, at?.deckNo ?? 1))); deckPrograms(); G.phase = 'play'; requestLock(); G.say(`You are now ${p.full || p.short}, ${p.title}.`, 'good');
}


// ---- conversation menu, terminals, carry/give (Systems Nominal)
function talkMenu(e) {
  const pr = e.person, D = G.duty, H = G.hud2, me = G.player, bk = commsData().billets?.[pr.billet]?.bark || {}, rank = me.rank - pr.rank;
  const say = (text) => { G.say(`${pr.short}: ${text}`, 'npc'); try { speak(pr, text); } catch (er) { } };
  const pool = (rank > 0 ? bk.greetHi : rank < 0 ? bk.greetLo : bk.greet) || bk.greet || [], pickOf = (a, f) => a?.length ? a[Math.floor(Math.random() * a.length)] : f;
  const w = G.sim?.where(pr), act = (w?.activity || 'my work').replace(/_/g, ' '), t = D.trust(pr), mood = t > 0.7 ? 'warm' : t < 0.3 ? 'cold' : 'neutral';
  const opts = [
    { label: 'Greet them', run: () => say(pickOf(pool, voiceBark(pr, 'idle'))) },
    { label: 'Ask what they are doing', run: () => say(`${act.charAt(0).toUpperCase() + act.slice(1)}${w?.room ? ` — ${w.room}` : ''}. ${mood === 'cold' ? 'Anything else, sir?' : mood === 'warm' ? 'Good to see you.' : ''}`.trim()) },
    { label: 'Ask about their duty', run: () => { const l = DUTIES.billets?.[pr.billet]?.loops?.[0]; say(l ? `Mostly ${l.label.toLowerCase()}, every so often. ${DUTIES.billets[pr.billet].rules?.[0] ? '' : ''}` : 'Keeping the ship running.'); } },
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
    { label: 'Mission progress', keepOpen: true, run: () => { const mp = D.missionProgress(G.phases?.index || 0); rows(`Mission: ${G.mission.replace(/_/g, ' ')}`, [`Crew tasks on track: ${mp.pct}% (${mp.done}/${mp.due} due)`, ...D.tasks.map(t => `${t.state === 'done' ? '✓' : t.state === 'missed' ? '✗' : '·'} ${t.task} (${t.room})`)]); } },
    { label: 'Locate crew', keepOpen: true, run: () => { const who = [...D.subs().slice(0, 4), ...G.roster.people.filter(p => ['co', 'xo', 'ce', 'cmo', 'cso', 'cos'].includes(p.billet) && !p.isPlayer)].slice(0, 9); H.openMenu('Locate whom?', who.map(p => ({ label: `${p.short} — ${p.title}`, keepOpen: true, run: () => { const w = G.sim?.where(p); rows(p.short, [w ? (w.transit ? `In transit${w.deckNo ? ' on deck ' + w.deckNo : ' (tubelift)'}` : `Deck ${w.deckNo}, ${w.room}`) + ` — ${(w.activity || '').replace(/_/g, ' ')}` : 'Not on the roster board.']); } }))); } },
    { label: 'Alert log', keepOpen: true, run: () => rows('Active alerts', (G.comms?.alerts?.active() || []).map(a => `${a.def.label}: ${a.def.meaning.slice(0, 70)}`).concat(G.comms?.alerts?.active().length ? [] : ['Condition green.'])) },
  ], 'digit to choose · Esc to leave');
}
// nearby crew greet you now and then, with their own profile barks
function ambientBarks(dt) {   // speech etiquette (js/etiquette.js): a tight ship is not a chatty one. T0 nods / smiles, rare spoken T1/T2, never in corridors
  if (G.phase !== 'play' || !world) return; G.attnT = (G.attnT || 0) - dt; if (G.attnT > 0) return; const step = 0.2 - G.attnT; G.attnT = 0.2;
  const cfg = G.pace?.bark, sp = Math.hypot(P.vx || 0, P.vz || 0), fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), A = G.attn || (G.attn = {}), D = G.duty;
  const busy = !!(G.hud2?.menuOpen || worldPaused() || P.cart || P.pushing || D?.busy || P.sprint), pRoom = D?.place.room || 'corridor';
  for (const e of ents) {
    if (!e.simmed || !e.person || e.kind !== 'crew') continue; const a = A[e.person.id] || (A[e.person.id] = { dwell: 0 });
    const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d > 4) { a.dwell = 0; continue; }
    const los = world.los(P.x, P.z, e.x, e.z), facing = (dx * fx + dz * fz) / (d || 1) > 0.82, [tx, ty] = world.tile(e.x, e.z), eRoom = world.d.room[ty]?.[tx];
    const st = { t: G.time, d, speed: sp, facing, los, npcWalking: !!e.walk || !!e.climbing, npcBusy: !!(e.pushing || e.carrying || e.haul || e.cower), corridor: pRoom === 'corridor' || !eRoom || world.isTube(tx, ty), playerBusy: busy, spokeAt: a.spokeAt, globalAt: G.barkAt, nodAt: a.nodAt, nodGlobalAt: G.nodAt, nodded: !!a.nodded };
    a.dwell = d < (cfg?.range ?? 2.4) && sp < 0.6 && facing && los ? a.dwell + step : 0; st.dwell = a.dwell;
    const tier = barkGate(st, cfg);
    if (tier === 'nod') { const t = D ? D.trust(e.person) : 0.5, rival = G.social?.relation?.(e.person, G.player)?.valence < -0.3; if (e.fid?.force(gestureFor({ rank: G.player.rank - e.person.rank, trust: t, rival }))) { a.nodAt = G.time; G.nodAt = G.time; a.nodded = true; } continue; }
    if (tier !== 'speak') continue;
    a.spokeAt = G.time; G.barkAt = G.time; a.dwell = 0; const pr = e.person, bk = commsData().billets?.[pr.billet]?.bark || {}, rank = G.player.rank - pr.rank, pool = (rank > 0 ? bk.greetHi : rank < 0 ? bk.greetLo : bk.greet) || bk.greet;
    const due = D?.loops.find(l => (l.state === 'due' || l.state === 'overdue') && l.room === pRoom), sir = rank > 0 ? (G.player.rank >= 4 ? 'sir' : 'Lieutenant') : '';
    const text = e.repairing ? `Mind the panel${sir ? ', ' + sir : ''}. I am on it.` : due && T2ok(pr) ? `${due.label}: that one is due${sir ? ', ' + sir : ''}.` : pool?.length ? pool[Math.floor(Math.random() * pool.length)] : voiceBark(pr, 'idle');   // T2: something about your situation, else a T1 greeting
    if (d <= 2.5) G.say(`${pr.short}: ${text}`, 'npc'); try { speak(pr, text, { gain: Math.max(0.25, Math.min(1, 1.2 - 0.35 * d)) }); } catch (er) { } return;
  }
}
const T2ok = (p) => !(p.tags || []).includes('habit:avoids-eye-contact');

// ---------------- run control ----------------
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

let DUTIES = { billets: {} };
async function loadDuties() { try { DUTIES = await (await fetch('./assets/data/duties.json')).json(); } catch (e) { console.warn('duties not loaded', e); } return DUTIES; }

// career (localStorage fb_meta): runs, best deck, kills, wins. Milestones give a free starting perk in the next run (madness mode)
const META_KEY = 'fb_meta';
function metaGet() { return SAVE.meta(); }
// one finished run -> career counters + best deck + stats + the mode's top 10 (js/save.js); returns { rank }
function recordRun(extra) {
  const D = G.duty, sm = NOM() && D ? D.summary() : null;
  const r = SAVE.recordRun({ mode: G.mode, ship: G.ship?.name, seed: G.runSeed, decks: NOM() ? Object.keys(G.visits || {}).length : G.deck, time: NOM() && D ? D.t : G.time, kills: G.kills + G.stuns, deaths: G.nomDeaths || 0,
    proper: sm?.stats.proper || 0, rushed: sm?.stats.rushed || 0, review: sm ? sm.score : null, ...extra });
  G.best = SAVE.best(); G.lastRank = r.rank; return r;
}
function endBoard(screenId, rank) { const host = $(screenId)?.querySelector('.in'); if (!host) return; let el = host.querySelector('.sv-board'); if (!el) { el = document.createElement('div'); host.appendChild(el); } renderBoard(el, SAVE, G.mode, rank); }
// The title's controls card: the roguelike's keys (index.html) or Systems Nominal's, swapped with the mode.
const KEYS_NOM = [['W A S D', 'move'], ['Shift', 'run'], ['E', 'use · talk · sit · open'], ['Q', 'quick wheel (hold)'], ['G', 'put down what you carry'], ['J', 'duty board'], ['Tab', 'ship status · M map'], ['P / Esc', 'pause · ? all keys']];
let keysMad = null;   // index.html's own card, kept for ?mode=madness
function titleKeys() { const el = document.querySelector('#title .keys'); if (!el) return; if (keysMad == null) keysMad = el.innerHTML; el.innerHTML = NOM() ? KEYS_NOM.map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join('') : keysMad; el.dataset.mode = NOM() ? 'nominal' : 'madness'; }
function titleBoard() { titleKeys(); let el = $('svtitle'); if (!el) { el = document.createElement('div'); el.id = 'svtitle'; $('best').after(el); } renderBoard(el, SAVE, G.mode); $('best').textContent = G.best ? `Best run: Deck ${G.best}` : ''; }
const META_UNLOCKS = [[(M) => M.bestDeck >= 3, 'boots', 'Reached deck 3'], [(M) => M.kills >= 8, 'cell', '8 hostiles stunned or downed'], [(M) => M.wins >= 1, 'legs', 'Escaped a ship'], [(M) => M.runs >= 5, 'hypo', '5 shifts survived or not']];
function metaGrant() { const M = metaGet(), got = []; for (const [ok, id, why] of META_UNLOCKS) if (ok(M)) { G.perks[id] = (G.perks[id] || 0) + 1; if (id === 'hypo') { G.maxHp += 25; G.hp = G.maxHp; } if (id === 'cell') { G.maxPhaser++; G.phaser++; } got.push(`${PERKS.find(p => p.id === id).name} (${why})`); } G.metaBonus = got; if (got.length) later(() => { if (G.phase === 'play') G.say('Career bonus: ' + got.join(', '), 'good'); }, 3500); }
G.metaGet = metaGet;
function newRun(opts = {}) {   // opts.hold: build everything but stay in phase 'loading' and return enter() (the loading screen's button calls it from a click, so pointer lock is allowed)
  try { if (G.ui?.frozen) G.ui.closeAll(); } catch { /* nothing open */ }   // a new shift starts with no radio, panel or wheel left open from the last one
  releaseCling(); G.taught = {}; G.visits = {}; G.nomDeaths = 0; G.recorded = false;
  Object.assign(G, { hp: 100, maxHp: 100, stamina: 100, phaser: 3, maxPhaser: 3, perks: {}, tribbles: 0, kills: 0, stuns: 0, time: 0, endless: false, runSeed: G.forceSeed ?? Math.floor(Math.random() * 1e6) });   // G.forceSeed: tools/test.mjs seed-set smoke runs
  if (!NOM()) metaGrant();
  G.shipOrder = shuffle(SHIPS.map((_, i) => i));
  G.ship = NOM() && G.forceShip == null ? nominalShip(G.shipChoice) : SHIPS[G.forceShip ?? G.shipOrder[0]];   // Systems Nominal boards the ship picked on the title screen (USF Saint John or USF Fredericton, js/shippick.js); G.forceShip (tests, tools) still picks a province ship
  if (G.voyage && G.voyageHull !== G.ship.hull) G.voyage = null; G.voyageHull = G.ship.hull;   // each ship keeps its own voyage
  G.voyage = NOM() && (G.testMode ? G.voyageTest : G.forceSeed == null) ? (G.voyage || loadVoyage()) : null; const VS = G.voyage?.seed ?? G.runSeed;   // a voyage keeps its crew and deck plan (seed VS); missions, events and the rest still vary by G.runSeed
  G.roster = makeComplement(G.ship, VS); for (const p of G.roster.people) p.uniform = G.roster.uniformOf(p); G.portraits?.clear();   // portraits are cached by person id: a new crew needs new faces
  if (earlyCompile) queuePortraitPrograms();   // boarding: the faces' programs link on the GPU while the rest of newRun runs (see queuePortraitPrograms)
  { G.roleChoice = G.roleChoice || readRole(location.search, localStorage); const want = resolveRole(G.roleChoice, G.runSeed), inRoster = G.roster.people.some(p => p.billet === want && p.billet !== 'player');   // role choice (js/role.js): preferred billet, falls back to a random one when this hull has none
    const was = G.voyage?.player ? G.roster.people[G.voyage.player.id] : null;   // on a voyage you stay the same person, watch after watch
    G.player = NOM() ? (was && was.billet === G.voyage.player.billet && was.billet !== 'player' ? was : pickBillet(G.roster, G.runSeed, inRoster ? want : null)) : (G.roster.byBillet.comp?.[0] || G.roster.people[G.roster.people.length - 1]);
    if (G.voyage) { G.voyage.begin(G.player); G.voyage.dress(G.player); }
    if (NOM()) { G.player.isPlayer = true; G.mission = readMission(location.search) ?? pickMission(G.runSeed); G.role = { choice: G.roleChoice, billet: G.player.billet, mission: G.mission, miss: G.roleChoice !== 'random' && !inRoster }; } }   // Systems Nominal: you are dealt (or pick) a billet; the old mode keeps a stable crew member whose voice speaks for you
  G.liftRnd = mulberry32((G.runSeed ^ 0x11f7a3) >>> 0);
  G.shipState = new ShipState(G.ship, G.runSeed); G.shipState.auto = false; if (NOM()) for (const sy of SYSTEMS) G.shipState.repair(sy.id); /* Systems Nominal: nothing is broken when you start */ G.fx = G.shipState.effects(); G.shipState.on(onShipEvent); G.shipCore = NOM() ? new ShipCore({ shipState: G.shipState, mission: G.mission }) : null; if (G.shipCore) { G.shipCore.space = new Space({ seed: G.runSeed }); G.shipCore.research = new Research(); G.shipCore.away = new AwayTeam({ seed: G.runSeed }); G.shipCore.traffic = new Traffic({ seed: G.runSeed, raids: !navigator.webdriver || new URLSearchParams(location.search).get('raids') === '1', shipName: G.ship.name.replace(/^USF /, '') }); G.shipCore.traffic.sync(G.shipCore.space); G.shipCore.events = new ShipEvents({ seed: G.runSeed, enabled: !navigator.webdriver || new URLSearchParams(location.search).get('events') === '1' }); G.eventUrl = new URLSearchParams(location.search).get('event'); } G.shipCore?.on(onCoreEvent); shipCarryOver(); G.fx = shipFx();
  G.director = NOM() ? null : new Director();   // no pacing pressure in Systems Nominal
  G.comms?.destroy(); G.comms = NOM() ? createShipComms({ roster: G.roster, shipState: G.shipState, seed: VS, mission: G.mission, player: G.player, sound: { alertTone: (p) => { caption('alarm klaxon'); if (G.fx?.alert !== false) sound.alertTone(p); } }, G, onLighting: (on) => { if (world && (!on || G.fx?.alert !== false)) world.setAlert(on); }, urlAlert: new URLSearchParams(location.search).get('alert') }) : null;   // bridge comms + alerts: Systems Nominal only
  if (G.voyage && G.comms) G.comms.clock.start = { alpha: 0, beta: 8, gamma: 16 }[G.comms.clock.watchOf(G.player)] + 0.5;   // a voyage: you stand your own watch each ship day
  document.body.classList.toggle('nominal', NOM()); P.torch = !NOM(); torch.visible = P.torch; if (beamCone) beamCone.visible = P.torch && CFG.quality === 'high';
  if (NOM()) { const decks = genShip(G.ship, VS); G.plan = shipPlan(G.ship, VS, decks); G.shipDecks = decks.map((data, i) => ({ idx: i, data, used0: new Set(data.used), st: { sites: new Set(), explored: null } })); }
  else { G.plan = null; G.shipDecks = null; }
  G.sim = NOM() ? new CrewSim({ roster: G.roster, clock: G.comms.clock, plan: G.plan, data: commsData(), seed: G.runSeed, decks: G.ship.decks, lifts: G.shipDecks?.map(x => x.data.exit) }) : null; if (G.sim) { G.sim.setPlayer(G.player); G.sim.holdBody = simHold; G.sim.on('depart', simDepart); }
  G.social = G.sim ? generateSocial(G.roster, { seed: VS, plan: G.plan, data: commsData(), clock: G.comms.clock, ship: G.ship }) : null; if (G.social) G.sim.setSocial(G.social);   // js/social.js: groups, friendships, rivalries (before setupDuty: seeds trust)
  setupDuty(); voyageStart();
  hideScreens(); fade(0);
  loadDeck(1);
  const enter = () => {
    if (NOM() && G.duty && !navigator.webdriver && new URLSearchParams(location.search).get('brief') !== '0') { G.phase = 'briefing'; document.exitPointerLock?.(); G.hud2.showBriefing(makeBriefing(G.player, G.roster, G.mission, DUTIES, MISSIONS), () => { G.phase = 'play'; requestLock(); }); briefNotes(G.hud2, G.social, G.player); return; }
    requestLock();
    G.phase = 'play';
  };
  if (opts.hold) { G.phase = 'loading'; return enter; }
  enter();
}
// Compile the deck's shader programs for the target the world is really drawn into. On High that is the post chain's linear HalfFloat buffer, not the canvas, and
// three.js keys programs on the output colour space and tone mapping, so compiling against the canvas (as this used to) built a second, never-used set of ~30
// programs while the real ones were still compiled on the first frame, and anything off screen then compiled mid-play when it first came into view.
function prewarmPrograms() {
  const prev = renderer.getRenderTarget(), tgt = CFG.quality === 'high' && post?.composer ? post.composer.readBuffer : lowTarget();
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
    for (const o of culled) o.frustumCulled = true; for (const o of hid) o.visible = true;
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
  if (L.preFail || !NOM() || !G.shipDecks || !world) return; const SD = G.shipDecks[L.to]; if (!SD) return;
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
  w.setFancy(CFG.quality === 'high');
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
  const PT = G.portraits; ptPre = null; if (TEST_MODE || !PT || !NOM() || !G.menus || !G.roster) return;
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
    document.exitPointerLock?.(); Loading.show('Boarding', NOM() ? 'Generating the ship, its crew and their schedules' : 'Generating the ship'); Loading.set(0.03, 'Preparing…'); await paint();
    // Begin pressed before the title-screen uniform prewarm (js/actors.js prewarmOutfits) finished: it is no longer waited for here (that wait was ~0.7-0.9 s
    // of boarding when Begin is pressed at once, tools/loadtime.mjs). Its jobs keep running one per task (own random stream) between the awaits below, mostly while
    // the main thread waits on the GPU for the portraits; an outfit newRun needs before its job ran is built there (wearart.js caches it per body kind).
    Loading.set(0.08, 'Generating the ship, crew and first deck…'); await paint();
    mark('run:start'); earlyCompile = true; let enter; try { enter = newRun({ hold: true }); } finally { earlyCompile = false; } mark('run:newRun');   // the heavy part: blocks for a moment, the overlay keeps its CSS motion
    Loading.set(0.5, 'Compiling shaders…'); await paint();
    try { world && prewarmPrograms(); } catch (e) { console.warn('compile', e.message); } mark('run:compile');
    // the post passes (and the conversation's depth of field) first, in both buffer orders: they draw onto the canvas, and presenting the canvas waits for all the GPU
    // work queued before it, so this goes before the big warm-up below (when it went after, the main thread sat ~7 s in that wait, headless). The world is skipped here
    // (warmDraws draws it) unless the torch is on: its shadow-map pass, left out of warmDraws, is then drawn in this frame.
    if (!TEST_MODE) { try { G.talk?.warm?.({ world: !world || torch.visible }); } catch (e) { console.warn('talk warm', e.message); } } mark('run:talkWarm');
    if (NOM() && G.menus && !TEST_MODE) {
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
    // every object's first draw into both post buffers (warmDraws: no canvas, so nothing waits on it here): the first play frames after Enter did ~70 of them
    // (tools/loadtime.mjs enterFrames). Queued last, so the faces above are not stuck behind it; the GPU works through it while the player reads the button,
    // and a click before it is done keeps the overlay up ("Almost ready…") until a fence says the GPU is idle, instead of a frozen first frame.
    let idle = null; if (!TEST_MODE && world) { try { warmDraws(); idle = gpuIdle().then(() => mark('run:gpuIdle')); } catch (e) { console.warn('warm draws', e.message); } } mark('run:warmDraws');
    Loading.set(0.99, 'Almost ready…'); await paint();
    mark('run:ready'); runRetries = 0; Loading.ready(NOM() ? 'Enter the ship' : 'Begin shift', enter, idle ? { until: idle, onPress: requestLock } : undefined);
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
  const why = NOM() && G.menus ? G.menus.UI.onLockChange(locked, G.phase) : (!locked && G.phase === 'play' ? 'pause' : 'ignore');   // js/ui-mode.js: our own unlocks (menus) never pause
  if (why === 'pause' && !(NOM() && G.menuPause)) { G.phase = 'paused'; G.scriptPaused = false; showScreen('pause'); } else if (why === 'pause') G.menus?.UI.onLockError();
});

function completeDeck() {
  G.phase = 'lift'; sound.lift(); fade(1, 900);
  G.hp = Math.min(G.maxHp, G.hp + 20);
  later(() => {
    if (G.deck >= winDeck() && !G.endless) {
      document.exitPointerLock?.();
      $('winstats').innerHTML = `${winDeck()} decks of the ${G.ship.name} · ${G.tribbles} furbles rescued · ${G.stuns} hostiles stunned<br>Time on shift ${fmtTime(G.time)}`;
      if (!NOM()) { const r = recordRun({ won: true, cause: 'Escaped' }); endBoard('win', r.rank); }
      showScreen('win'); G.phase = 'win'; return;
    }
    offerPerks();
  }, 1000);
}

function offerPerks() {
  document.exitPointerLock?.();
  const avail = PERKS.filter(p => perk(p.id) < p.max);
  const choices = shuffle(avail.slice()).slice(0, 3);
  const cards = $('cards'); cards.innerHTML = '';
  choices.forEach((p, i) => {
    const el = document.createElement('div'); el.className = 'card';
    el.innerHTML = `<svg class="pi" viewBox="0 0 40 40"><use href="#pk-${p.id}"/></svg><h3>${i + 1}. ${p.name}</h3><p>${p.desc}</p><small>${perk(p.id) ? 'Owned ×' + perk(p.id) : 'New'}</small>`;
    el.onclick = () => choosePerk(p.id); cards.appendChild(el);
  });
  G.perkChoices = choices.map(p => p.id);
  showScreen('perkscreen'); G.phase = 'perk';
}
function choosePerk(id) {
  if (G.phase !== 'perk') return;
  G.perks[id] = perk(id) + 1;
  if (id === 'hypo') { G.maxHp += 25; G.hp = Math.min(G.maxHp, G.hp + 25); }
  if (id === 'cell') { G.maxPhaser++; G.phaser++; }
  hideScreens(); fade(0, 600);
  loadDeck(G.deck + 1); deckPrograms(); requestLock(); G.phase = 'play';
}
function fmtTime(s) { s |= 0; return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }

function die(by, line = null) {
  releaseCling(); G.phase = 'dying'; G.dyingT = 0; sound.death(); document.exitPointerLock?.();
  bloodBurst(P.x, 1.0, P.z, 120, 5); for (let i = 0; i < 6; i++) decals.floor('blood', P.x + (Math.random() - 0.5) * 2, P.z + (Math.random() - 0.5) * 2, 1.2 + Math.random(), 1);
  screenSplat(14, true); sound.roar(0.35); by.roar = 1.5; $('danger').style.opacity = 1; $('prompt').textContent = '';
  const deckReached = G.deck;
  const rec = NOM() ? null : recordRun({ cause: by?.name || 'Unknown' });
  $('deathline').textContent = line || pick(DEATH_LINES);
  $('stats').innerHTML = [['Last known position', `Deck ${deckReached} · ${ship.name}`], ['Registry', ship.reg], ['Cause', by?.name || 'Unknown'], ['Furbles rescued', G.tribbles], ['Hostiles stunned', G.stuns], ['Time on shift', fmtTime(G.time)], ['Best run', `Deck ${G.best}`]].map(([k, v]) => `<div class="row"><span>${k}</span><b>${v}</b></div>`).join('');
  later(() => { if (rec) endBoard('dead', rec.rank); showScreen('dead'); }, 2400);
}

// callbacks used by Gorn AI
G.onEnemyStep = (g, d) => { if (d < 30) { if (d < 20) caption('footsteps', g.x, g.z); sound.at(g.x, g.z, () => sound.thud(Math.max(0.04, 0.4 - d * 0.013)), !world.los(g.x, g.z, P.x, P.z)); if (d < 11) P.shake = Math.max(P.shake, (11 - d) / 11 * 0.35); } };
// sound captions (accessibility): a short bracketed line with a direction arrow relative to where you face; throttled per text
let capLast = {};
function caption(text, x, z) {
  if (!CFG.caps) return; const now = performance.now(); if (now - (capLast[text] || 0) < 1800) return; capLast[text] = now;
  let dir = ''; if (x !== undefined) { const a = Math.atan2(-(x - P.x), -(z - P.z)) - P.yaw, d = Math.atan2(Math.sin(a), Math.cos(a)); dir = Math.abs(d) < 0.6 ? ' ↑' : Math.abs(d) > 2.5 ? ' ↓' : d > 0 ? ' ←' : ' →'; if (Math.hypot(x - P.x, z - P.z) > 18) dir += ' (far)'; }
  const el = $('caps'); if (!el) return; const li = document.createElement('div'); li.textContent = `[${text}]${dir}`; el.appendChild(li); while (el.children.length > 3) el.firstChild.remove(); setTimeout(() => li.remove(), 2800);
}
G.caption = caption; sound.onCaption = caption;   // enemy emitters (js/audio.js emitter) caption growls / tells / skitters through the same setting
// distraction (madness mode): a noise made at (x, z) pulls hunters that are not chasing you to investigate that spot; the closer, the surer
G.distract = (x, z, radius = 20) => {
  radius *= 1 + 0.3 * perk('noisemaker');
  sound.at(x, z, () => sound.clang?.(0.25)); caption('clatter', x, z); const [tx, ty] = world.tile(x, z); if (world.grid[ty]?.[tx] !== 0) return 0; let n = 0;
  for (const g of gorns) { if (!g.active || g.dead || ![S.PATROL, S.INVESTIGATE, S.SEARCH].includes(g.state) || !g.setTarget) continue; const d = Math.hypot(g.x - x, g.z - z); if (d > radius || (d > radius * 0.6 && Math.random() < 0.4)) continue; g.state = S.INVESTIGATE; g.timer = 7; g.setTarget(tx, ty); n++; }
  return n; };
G.onEnemySpotted = (g) => { caption(g.name + ' roars', g.x, g.z); flash('#600', 0.35); G.say(g.name.toUpperCase() + ' SEES YOU — RUN', 'warn'); };
G.bloodAt = (x, y, z, n) => bloodBurst(x, y, z, n, 3);
G.canBeAttacked = () => G.phase === 'play' && invuln <= 0 && !(P.clung > 0);
G.isClung = () => P.clung > 0;
G.drainStamina = (n) => { G.stamina = Math.max(0, G.stamina - n); };
G.glitch = (sec) => { G.glitchT = sec; };
// a latched clinger must never outlive the moment: death, deck change and new runs all drop it and its overlay
function releaseCling() { P.hidden = null; { const o = $('hidefx'); if (o) o.style.opacity = 0; } P.clung = 0; P.clungMax = 0; const c = $('clung'); if (c) { c.style.opacity = 0; c.style.transform = ''; } const b = $('clungbar'); if (b) b.style.width = '100%'; }
G.clingOn = (c) => { G.director?.bump(0.3, 'face-hugged'); P.clung = 4.5; P.clungMax = 4.5; G.say('SOMETHING IS ON YOUR FACE! Mash E to tear it off!', 'warn'); $('clung').style.opacity = 1; sound.squelch(); G.hp -= 6; flash('#600', 0.5); bloodBurst(P.x, 1.5, P.z, 20, 2); if (G.hp <= 0) die(c); };
G.dragDown = (e) => { G.director?.bump(0.2, 'dragged down'); const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1; P.kbx = -dx / d * 9 * G.fx.knockMul; P.kbz = -dz / d * 9 * G.fx.knockMul; P.vy = 2; P.grounded = false; if (P.mode !== 'grapple') P.mode = 'air'; P.shake = 0.5; G.hp -= 6; flash('#c00', 0.4); sound.hit(); G.say(e.name + ' drags you down!', 'warn'); updateHUD(); if (G.hp <= 0) die(e); };
G.hitPlayer = (gorn, dmg) => {
  if (invuln > 0 || G.phase !== 'play') return;
  G.director?.bump(0.35, 'hit by ' + gorn.kind);
  if (G.shield) { G.shield = false; G.say('Deflector absorbed the hit!', 'good'); flash('#39f', 0.5); sound.hit(); }
  else { G.hp -= dmg; flash('#c00', 0.7); sound.hit(); G.say(gorn.name + ' attacks!', 'warn'); }
  P.shake = 0.6; invuln = 1.2;
  if (!G.shield || G.hp < G.maxHp) { bloodBurst(P.x, 1.2, P.z, 60, 4, Math.sin(gorn.yaw) * 2, Math.cos(gorn.yaw) * 2); decals.floor('blood1', P.x, P.z, 1.4, 1); sound.squelch(); screenSplat(4); gorn.bloodTrail = 14; }
  const dx = P.x - gorn.x, dz = P.z - gorn.z, d = Math.hypot(dx, dz) || 1;
  const kb = (perk('dampener') ? 4 : 8) * G.fx.knockMul; P.kbx = dx / d * kb; P.kbz = dz / d * kb;
  if (gorn.cfg) { gorn.attackCd = Math.max(gorn.attackCd, gorn.cfg.atkCd); gorn.state = S.SEARCH; gorn.timer = 4; }
  if (G.hp <= 0) die(gorn);
  updateHUD();
};

// ---------------- input ----------------
addEventListener('keydown', (e) => {
  if (e.code === 'Tab') { e.preventDefault(); if (!e.repeat && G.phase === 'play') showStatus(true); }
  if (!e.repeat) { if (e.code === 'Space') pressed.jump = true; if (e.code === 'KeyC' || e.code === 'ControlLeft') pressed.crouch = true; }
  keys[e.code] = true;
  if (G.phase === 'select') { const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code); if (m && +m[1] >= 1 && +m[1] <= G.ship.decks) chooseDeck(+m[1] - 1); else if (e.code === 'Enter' && NOM() && G.nav?.rideTarget?.() != null && G.nav.rideTarget() !== G.shipDeck) chooseDeck(G.nav.rideTarget()); else if (e.code === 'Escape' || e.code === 'KeyE') closeLiftPanel(); }
  if (G.phase === 'perk') { const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (i >= 0 && G.perkChoices[i]) choosePerk(G.perkChoices[i]); }
  if (G.phase === 'play') {
    if (e.code === 'KeyF') { P.torch = !P.torch; torch.visible = P.torch; if (beamCone) beamCone.visible = P.torch && CFG.quality === 'high'; sound.flick(); }
    if (e.code === 'KeyG' && NOM() && G.carry && !G.haul?.putDown()) { G.say(`You put ${G.carry.name} down.`); G.carry = null; }   // onto a cart / surface in js/haul.js
    if (e.code === 'KeyR' && NOM()) G.haul?.takeFromCart();
    if (e.code === 'KeyV' && G.kit) { if (e.shiftKey && G.kit.inst) { const st = G.kit.cycleSetting(); if (st) G.say(`Setting: ${st}`); } else G.kit.cycle(); }   // handhelds: V switch (Shift+V phaser setting), X use, T throw
    if (e.code === 'KeyX' && G.kit) G.kit.useJob();
    if (e.code === 'KeyT' && G.kit) G.kit.throwIt();
    if (e.code === 'KeyU' && G.away && !e.repeat) { if (G.away.trip.by === 'shuttle') G.say('Walk back to the shuttle to leave (E there).', 'warn'); else endAway(); }   // away site: beam up from anywhere
    if (e.code === 'KeyM') { mapOn = !mapOn; $('minimap').style.display = mapOn ? '' : 'none'; }
    if (e.code === 'KeyE') { if (P.clung > 0) { P.clung -= 0.8 + 0.5 * perk('tough'); sound.squelch(); bloodBurst(P.x, 1.5, P.z, 6, 1.5); const m = $('clungmash'); if (m) { m.style.transform = 'scale(1.35)'; setTimeout(() => { m.style.transform = 'scale(1)'; }, 70); } } else interact(); }
    if (e.code === 'KeyQ' && !e.repeat && !NOM()) fireGrapple();   // Systems Nominal: Q is the quick wheel (js/menus.js)
  }
  if ((e.code === 'Enter') && (G.phase === 'dead' || G.phase === 'title')) startRun();
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', (e) => { keys[e.code] = false; if (e.code === 'Tab') showStatus(false); });
addEventListener('mousemove', (e) => {
  if (NOM() && G.phase === 'play' && G.menus?.mouse(e)) return;   // a held wheel takes the deltas; any open menu freezes the look
  if (!locked || (G.phase !== 'play' && G.phase !== 'ride')) return;
  P.yaw -= e.movementX * 0.0022 * CFG.sens; P.pitch = Math.max(-1.45, Math.min(1.45, P.pitch - e.movementY * 0.0022 * CFG.sens));
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousedown', (e) => { if (e.target.closest?.('.ui-layer') || (NOM() && G.phase === 'play' && (G.menuPause || G.panels?.open || G.stowUI?.open))) return; if (G.phase === 'play' && locked && e.button === 2) { if (!(NOM() && G.combat?.secondary(true))) fireGrapple(); } else if (G.phase === 'play' && locked && e.button === 0) { if (performance.now() - lockAt > 400) fire(); } else if (G.phase === 'paused' && !e.target.closest('.settings, .noresume')) resumeGame(); else if (G.phase === 'play' && !locked && !e.target.closest('#liftui')) requestLock(); });
function resumeGame() { hideScreens(); G.phase = 'play'; requestLock(); }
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
  if (cr) cr.onclick = () => { try { localStorage.removeItem('fb_coach'); localStorage.removeItem('fb_vcoach'); } catch { /* private window */ } cr.textContent = 'Training plays next shift'; }; }
{ const set = document.querySelector('#pause .settings'), home = set?.parentNode;   // one settings block: the title's Options screen borrows it from the pause menu
  $('optbtn').onclick = () => { if (set) $('optslot').appendChild(set); showScreen('options'); $('optback').focus(); };
  $('optback').onclick = () => { if (set && home) home.appendChild(set); showScreen('title'); $('optbtn').focus(); }; }
$('sharebtn').onclick = async () => { const m = $('sharemsg'), data = { title: 'Starfarers: The Backdecks', text: 'A free starship ship-life sim in your browser.', url: SHARE_URL };
  try { if (navigator.share) { await navigator.share(data); m.textContent = ''; } else { await navigator.clipboard.writeText(SHARE_URL); m.textContent = 'Link copied: ' + SHARE_URL; } }
  catch { m.textContent = 'Link: ' + SHARE_URL; } };
{ const cl = $('calm'); if (cl) { cl.checked = !!CFG.calm; cl.onchange = (e) => { CFG.calm = e.target.checked; post.setCalm?.(CFG.calm); saveCfg(); }; } }
$('vsel').onchange = (e) => { setVoiceMode(e.target.value); if (G.player) speak(G.player, 'Crew voice check.'); };
$('vsel').value = voiceMode(); $('sens').value = CFG.sens; $('vol').value = CFG.vol; $('qsel').value = CFG.quality;
if (CFG.quality === 'low') setQuality('low');
else if (!TEST_MODE && touchWanted(new URLSearchParams(location.search).get('touch'), window.matchMedia?.('(pointer: coarse)').matches)) gov.startAt(2);   // phone / tablet: start at 70 % scale, climb if fast
$('resume').onmousedown = (e) => e.stopPropagation();
$('credbtn').onclick = () => showScreen('credits'); $('companybtn').onclick = (e) => { e.stopPropagation(); showCompany(); }; $('companyback').onclick = (e) => { e.stopPropagation(); showScreen('pause'); }; $('credback').onclick = () => showScreen('title');
$('begin').onclick = startRun; $('again').onclick = startRun; $('again2').onclick = startRun; $('resume').onclick = resumeGame;
G.pace = readPace(location.search, localStorage, navigator.webdriver); mountPaceControl(document, G.pace, (p) => { G.pace = p; savePace(p.id, localStorage); });
G.shipChoice = readShipChoice(location.search, localStorage); mountShipControl(document, G.shipChoice, (c) => { G.shipChoice = c; saveShipChoice(c, localStorage); }, { show: NOM() });
G.roleChoice = readRole(location.search, localStorage); G.roleCtl = mountRoleControl(document, G.roleChoice, (c) => { G.roleChoice = c; saveRole(c, localStorage); }, DUTIES); loadDuties().then(d => G.roleCtl?.setDuties(d));   // title screen: shift length (js/pace.js)
$('cont').onclick = () => { G.endless = true; hideScreens(); fade(0, 600); offerPerks(); };

// ---------------- actions ----------------
const _v = new THREE.Vector3(), _f = new THREE.Vector3();
function fire() {
  if (NOM() && G.combat?.primary()) return;   // Systems Nominal: strike / swing the handheld / throw down a held person (js/grapple.js); a charged phaser falls through to the kit
  if (G.phase === 'play' && G.kit?.inst && G.kit.attack()) return;   // a handheld in hand: phaser shot or improvised swing (js/kit.js)
  if (G.phase !== 'play' || shot > 0 || NOM()) return;   // no zapper in Systems Nominal
  if (G.phaser <= 0) { sound.empty(); G.say('Zapper depleted — find a power cell', 'warn'); shot = 0.3; return; }
  gunKick = 1; G.phaser--; shot = 0.45; sound.phaser(); noiseNow = Math.max(noiseNow, 16); updateHUD();
  camera.getWorldDirection(_f);
  const eye = camera.position;
  let hit = null, hitD = 40;
  for (const g of gorns) {
    if (!g.active || (g.state === S.STUNNED && !g.mad)) continue;
    _v.set(g.x - eye.x, g.hitY + (g.y || 0) - eye.y, g.z - eye.z); const d = _v.length(); _v.normalize();
    const ang = Math.acos(Math.max(-1, Math.min(1, _v.dot(_f))));
    if (d < 28 && ang < Math.atan2(g.hitR, d) + 0.04 && world.los(eye.x, eye.z, g.x, g.z) && d < hitD) { hit = g; hitD = d; }
  }
  // beam visual
  const end = hit ? new THREE.Vector3(hit.x, hit.hitY + (hit.y || 0), hit.z) : eye.clone().addScaledVector(_f, 12);
  const start = eye.clone().add(new THREE.Vector3(0.25, -0.22, 0).applyQuaternion(camera.quaternion)).addScaledVector(_f, 0.4);
  fireZap(start, end);
  if (hit && hit.mad && --hit.hp <= 0) { killMad(hit); return; }
  if (hit) {
    const r = hit.stunFor(4 + perk('overload') * 3); G.stuns++;
    const msg = hit.kind === 'drone' ? (r === 'adapted' ? 'The drone has ADAPTED to your zapper!' : 'Drone stunned — it will adapt. Run.') :
      hit.kind === 'phantom' ? 'Hologram dissolved… for now.' : hit.kind === 'clinger' ? 'Splat. One less ceiling-dweller.' : hit.mad ? `${hit.person.short} is down — one more shot ends it.` : `Direct hit! ${hit.name} is stunned — RUN`;
    G.say(msg, 'good'); flash('#fa5', 0.25);
  }
}


// the duty round or mission task you can do right here (right room and, when it names a station, standing at it): E does it properly, J/the wheel offer rushed/fake/skip
function dutyHere() {
  const D = G.duty; if (!NOM() || !D || !world) return null; const room = D.place.room;
  const near = (spot) => nearSpot(spot, room);
  return D.loops.find(l => l.state === 'due' && l.room === room && near(l.spot)) || D.tasks.find(t => t.state === 'active' && t.room === room && near(t.spot)) || null;
}
// hiding (madness mode): E on a rack / drawer bank / shelving within reach while crouched crouches you behind it. Hunters only spot a hidden player within 1.8 m, ignore her noise, and lose the chase. Moving or E steps out.
const HIDE_KINDS = new Set(['suitrack', 'drawers', 'shelving', 'weaponrack', 'tank']);
function enterHide(lp) { P.hidden = { tx: lp.tx, ty: lp.ty }; P.hideR = perk('ghost') ? 1.0 : 1.8; P.vx = P.vz = 0; G.say('You crouch out of sight. Hunters only find you up close. [E] or move to step out.', 'good'); const o = $('hidefx'); if (o) o.style.opacity = 1; for (const g of gorns) if (g.state === S.CHASE && Math.hypot(g.x - P.x, g.z - P.z) > 3.5) { g.state = S.SEARCH; g.timer = 6; } }
function exitHide() { if (!P.hidden) return; P.hidden = null; const o = $('hidefx'); if (o) o.style.opacity = 0; }
// service ladder well (Systems Nominal): E at the ship's ladder in a dead-end corridor climbs down to the next deck (Shift+E up); you arrive at that deck's own ladder well. Fades out and in over ~1.7 s.
function climbWell(dir) {
  if (G.phase !== 'play' || !NOM() || !G.ship) return false; const D = G.ship.decks; let to = G.shipDeck + dir; if (to < 0 || to >= D) { to = G.shipDeck - dir; if (to < 0 || to >= D) return false; }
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
function interact() {
  if (G.away) { awayInteract(); return; }   // on an away site E only boards the shuttle / beams up at the landing spot
  if (P.hidden) { exitHide(); return; }
  if (NOM() && G.sites?.press()) return;   // E at a work site wins (js/worksite-ui.js); holding E there does the work
  if (NOM() && G.phase === 'play' && G.sites?.near()) { G.say('Face the marked item, then hold [E].', 'warn'); return; }   // never talk to a crew member standing at the job
  if (NOM() && G.phase === 'play') { const lp = lookedPropObj(); if (lp && lp.kind === 'ship_ladder' && !lp.cw && Math.hypot((lp.tx + 0.5) * 2.5 - P.x, (lp.ty + 0.5) * 2.5 - P.z) < 4.2 && climbWell(keys.ShiftLeft || keys.ShiftRight ? -1 : 1)) return; }
  if (G.phase === 'play' && P.y < 0.5 && !P.mant && P.mode !== 'mantle') { const lp = lookedPropObj(); if (lp && lp.kind === 'ship_ladder' && lp.cw && climbCatwalkLadder(lp)) return; }   // E at a catwalk's ship ladder (tall rooms): up its rungs to the deck's end
  if (G.phase === 'play' && P.y < 0.5 && !P.mant && P.mode !== 'mantle') { const lp = lookedPropObj(), top = lp && lp.kind === 'catwalk' ? world.topAt(lp.tx, lp.ty) : 0;   // E at a catwalk module: climb the ladder rungs up onto its deck (a scripted 1.8 s mantle; step off an edge to come down)
    if (top > 1 && Math.hypot((lp.tx + 0.5) * 2.5 - P.x, (lp.ty + 0.5) * 2.5 - P.z) < 3.4) { P.mode = 'mantle'; P.grap = null; P.mant = { x0: P.x, z0: P.z, y0: P.y, x: (lp.tx + 0.5) * 2.5, z: (lp.ty + 0.5) * 2.5, top, dx: 0, dz: 0, t: 0, dur: 1.8, exit: 0, fast: false }; G.say('You climb onto the catwalk.', 'good'); return; } }
  if (!NOM() && G.phase === 'play') { const lp = lookedPropObj(); if (lp && HIDE_KINDS.has(lp.kind) && Math.hypot((lp.tx + 0.5) * 2.5 - P.x, (lp.ty + 0.5) * 2.5 - P.z) < 3.2 && (P.crouch || P.mode === 'slide' || keys.KeyC || keys.ControlLeft)) { enterHide(lp); return; } }
  if (nearestRepair()) return;   // E is held to repair; handled in step()
  if (NOM() && G.phase === 'play' && !P.cart && !G.carry) { const du1 = dutyHere(); if (du1) { const r1 = goJob(du1); if (!r1.ok) G.say(r1.why, 'warn'); return; } }   // a due duty here beats grabbing a cart
  if (NOM() && G.haul?.interact()) return;   // grab / let go of a cart, pick a put-down item back up
  if (NOM() && G.combat?.interact()) return;   // the armory arms locker (draw a phaser) / someone knocked down or in a fight (js/grapple.js)
  if (NOM() && G.phase === 'play') { const du0 = dutyHere(); if (du0) { const r0 = goJob(du0); if (!r0.ok) G.say(r0.why, 'warn'); return; } }   // a duty due at this station wins over talking / taking / searching
  const near = nearest(2.2, e => ['crew', 'body', 'emh'].includes(e.kind) && !e.used);
  if (near && NOM() && near.kind === 'crew' && near.person && !near.fake && G.hud2) { if (G.talk && world) hemi.intensity = 1.9 * (0.03 + 0.97 * world.powerAmt);   /* the world freezes during the talk: never start it inside a flicker dip (intensity only, no program change) */ if (!G.talk?.begin(near)) talkMenu(near); return; }   // close-up conversation (js/talk.js); the list menu is the fallback
  if (!near && NOM() && G.hud2) {
    const lp = lookedPropObj(), st = lp && G.shipCore && stationFor(lp.kind, world.d.room[lp.ty]?.[lp.tx]);
    if (st && sitAt(lp, st)) return;   // a station: its control panel (js/panels.js)
    if (lp && (lp.kind === 'console' || lp.kind === 'servers')) { terminalMenu(); return; }
    const c = !G.carry && nearestClutter(); if (c && world.takeClutter(c)) { G.carry = { name: c.name, real: c.real, item: classifyItem(c.name, c.real) }; sound.pickup(); G.say(`You take: ${c.name}. [G] put it down`, 'good'); return; }
    const so = stowTarget(lp); if (so && G.stowUI.show(so)) { sound.pickup(); return; }   // a container: open it, see everything in it (js/stowage.js)
    if (useFixture(lp)) return;   // an everyday fitting: rest on a bunk, run the washer, cook a meal (js/fixtures.js)
  }
  if (near) {
    near.used = true; sound.pickup();
    if (near.kind === 'crew' && near.fake) {
      scene.remove(near.mesh); ents.splice(ents.indexOf(near), 1); if (near.person) near.person.status = 'dead';   // the real one is long gone
      const en = makeEnemy('slimeling', world, world.tile(near.x, near.z), G.deck, 0, scene, sound, near.person ? { human: { person: near.person, uniform: near.person.uniform, rank: near.person.rank } } : {}); en.yaw = near.mesh.rotation.y; en.state = S.PATROL; en.mesh.visible = true; en.x = near.x; en.z = near.z; en.pickPatrol(P); en.state = S.CHASE; en.timer = 6; en.setTarget(...world.tile(P.x, P.z)); gorns.push(en);
      G.say('"Hello fellow crewman! I am definitely not— *SCHLOOORP*"', 'warn'); sound.shriek(0.3); flash('#240', 0.4); P.shake = 0.5; return;
    }
    if (near.kind === 'crew') {
      const pr = near.person, who = pr ? `${pr.short}, ${pr.title}` : 'Crewman';
      if (near.repairing) { near.used = false; G.say(`${who}: "Cover me — ${SYS[near.repairing.sys].name} is ${Math.floor(near.repairing.t / near.repairing.need * 100)}% there. Keep that thing off me."`, 'npc'); return; }
      const line = pr && Math.random() < 0.7 ? pick(DEPT_LINES[pr.dept]) : pick(REDSHIRT_LINES);
      if (G.fx.evac && !NOM()) {   // transporters up: beam them to safety
        G.say(`${who}: ${line} — Transporter room, one to beam out!`, 'npc'); if (pr) pr.status = 'evacuated';
        for (let i = 0; i < 40; i++) sparks.add(near.x + (Math.random() - 0.5) * 0.6, Math.random() * 1.9, near.z + (Math.random() - 0.5) * 0.6, 0, 0.4 + Math.random(), 0, BEAM, 0.9);
        sound.tone(880, 0.9, 'sine', 0.06, 600); later(() => { scene.remove(near.mesh); const i = ents.indexOf(near); if (i >= 0) ents.splice(i, 1); }, 650); giveLoot();
      } else { G.say(`${who}: ${line}`, 'npc'); if (pr) pr.status = 'alive'; if (Math.random() < 0.6) giveLoot(); }
    } else if (near.kind === 'body') { const pr = near.person; if (pr && pr.status !== 'dead') pr.status = 'dead'; G.say(pr ? `${pr.full}, ${pr.title} (${DEPT[pr.dept].name}). Dead. You take what they had.` : 'You search the crewman\'s body…', 'npc'); giveLoot(true); }
    else if (near.kind === 'emh' && !G.fx.emh) { G.say('The emitter crackles. No hologram. (Medical Hologram offline)', 'warn'); near.used = false; }
    else if (near.kind === 'emh') { G.say('Hologram: "Please describe your medical emergency. Or don\'t. I\'m a projection, not a mind-reader." (healed)', 'good'); G.hp = Math.min(G.maxHp, G.hp + 50); sound.heal(); }
    updateHUD(); return;
  }
  { const du = dutyHere(); if (du) { const r = goJob(du); if (!r.ok) G.say(r.why, 'warn'); return; } }   // a duty due at this station wins over searching a locker
  const site = nearestSite();
  if (site) {
    site.used = true; sound.pickup();
    const r = searchFixture(site.room, site.kind);
    if (r) { G.say(r.text, 'npc'); if (r.loot === 'heal') { G.hp = Math.min(G.maxHp, G.hp + 15); later(() => G.say('Found a hypospray (+15 health)', 'good'), 900); sound.heal(); } else if (r.loot === 'cell') { G.phaser = Math.min(G.maxPhaser, G.phaser + 1); later(() => G.say('Found a zapper power cell (+1)', 'good'), 900); } }
    else G.say(`${fixtureName(site.kind)}: nothing useful.`, 'npc');
    updateHUD(); return;
  }
  { const du = dutyHere(); if (du && !(world && Math.hypot(P.x - world.liftPos.x, P.z - world.liftPos.z) < 2.8)) { const r = goJob(du); if (!r.ok) G.say(r.why, 'warn'); return; } }
  // lift
  if (world && Math.hypot(P.x - world.liftPos.x, P.z - world.liftPos.z) < 2.8) {
    if (G.fx.liftLocked) { sound.denied(); G.say('Tubelift controller OFFLINE — repair it at the lift controls (hold E)', 'warn'); }
    else if (NOM()) { if (inCarTile()) openLiftPanel(); }
    else if (G.chips >= world.d.chips.length) completeDeck();
    else { sound.denied(); G.say(`Tubelift offline — ${world.d.chips.length - G.chips} logic chip(s) missing`, 'warn'); }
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
  const f = fixtureAt(lp); if (!f) return false; const r = f.run(fixtureCtx, world.d.room[lp.ty]?.[lp.tx] || 'corridor', `${G.shipDeck}:${lp.tx}:${lp.ty}`);
  if (r?.text) G.say(r.text, r.cls || 'comp'); sound.pickup(); updateHUD(); return true;
}
function nearestFixture() {   // like nearestSite, searched or not (a container can be opened again)
  if (!world?.searchSites) return null; const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); let best = null, bd = 1.9;
  for (const s of world.searchSites) { const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.35) { bd = d; best = s; } }
  return best;
}
// what taking a thing from a container does (js/stowage.js): a tool to the belt, first-aid stock used, a cell charged, anything else carried
function stowTake(it, cont) {
  if (it.use === 'tool') { const K = G.kit; if (!K || K.belt.length >= 5) return { ok: false, why: 'Your belt is full: five things. Stow one first.' };
    K.add(newInstance(it.tool, G.runSeed + K.belt.length * 7 + (G.stowN = (G.stowN || 0) + 1))); G.say(`You take the ${it.name}. On your belt, in hand.`, 'good'); return { ok: true }; }
  if (it.use === 'heal') { if (G.hp >= G.maxHp) return { ok: false, why: 'You are not hurt. Leave it for someone who is.' }; G.hp = Math.min(G.maxHp, G.hp + 15); sound.heal(); G.say(`You use the ${it.name}: +15 health.`, 'good'); updateHUD(); return { ok: true }; }
  if (it.use === 'cell') { if (G.phaser >= G.maxPhaser) return { ok: false, why: 'Your zapper is fully charged.' }; G.phaser = Math.min(G.maxPhaser, G.phaser + 1); G.say(`You take the ${it.name}: zapper +1 charge.`, 'good'); updateHUD(); return { ok: true }; }
  if (G.carry) return { ok: false, why: `Your hands are full (${G.carry.name}). Stow it or put it down [G] first.` };
  G.carry = { name: it.name, real: it.name, item: classifyItem(it.name, it.name), from: cont.name }; G.say(`You take: ${it.name}. [G] put it down`, 'good'); return { ok: true };
}
function stowables() {
  const out = []; if (G.carry) out.push({ id: 'carry', name: G.carry.name });
  const it = G.kit?.inst; if (it && it.id !== 'commbadge') out.push({ id: 'hand', name: HANDHELDS[it.id]?.name || it.id });
  return out;
}
function stowPut(id) {
  if (id === 'carry' && G.carry) { const c = G.carry; G.carry = null; return { name: c.name, use: 'thing' }; }
  if (id === 'hand') { const it = G.kit?.takeOff(); if (it) return { name: HANDHELDS[it.id]?.name || it.id, use: 'tool', tool: it.id }; }
  return null;
}
// the nearest unsearched wall fixture within reach that the player is facing
function nearestSite() {
  if (!world?.searchSites) return null;
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); let best = null, bd = 1.9;
  for (const s of world.searchSites) { if (s.used) continue; const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.35) { bd = d; best = s; } }
  return best;
}
// true when the real-world equivalent adds nothing to the name
const same = (a, b) => !b || a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase());
// loose clutter in reach and in front of the player
function nearestClutter() {
  if (!world?.clutter) return null;
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); let best = null, bd = 2.0;
  for (const c of world.clutter) { const dx = c.x - P.x, dz = c.z - P.z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.8) { bd = d; best = c; } }
  return best;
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
const lpMemo = { key: '', d: null, v: null }, lpDir = new THREE.Vector3();
function lookedPropObj() {
  if (!world) return null; const o = camera.position, q = camera.quaternion, key = `${o.x},${o.y},${o.z},${q.x},${q.y},${q.z},${q.w}`;
  if (lpMemo.key === key && lpMemo.d === world.d) return lpMemo.v;
  const dir = camera.getWorldDirection(lpDir), h = world.raycast(o.x, o.y, o.z, dir.x, dir.y, dir.z, 3.0);
  lpMemo.key = key; lpMemo.d = world.d; lpMemo.v = h && h.kind === 'prop' ? world.d.props.find(p => p.tx === h.tx && p.ty === h.ty) || null : null; return lpMemo.v;
}
function giveLoot(forced) {
  const r = Math.random();
  if (r < 0.45) { G.phaser = Math.min(G.maxPhaser, G.phaser + 1); later(() => G.say('Found a zapper power cell (+1)', 'good'), 1200); }
  else if (r < 0.8 || forced) { G.hp = Math.min(G.maxHp, G.hp + 25); later(() => G.say('Found a hypospray (+25 health)', 'good'), 1200); sound.heal(); }
}
function nearest(r, pred) {
  let best = null, bd = r;
  for (const e of ents) { if (pred && !pred(e)) continue; const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < bd) { bd = d; best = e; } }
  return best;
}

// ---------------- minimap ----------------
const mm = $('minimap'), mctx = mm.getContext('2d');
function drawMap() {
  if (!mapOn || !world || (NOM() && G.nav)) return;   // Systems Nominal: js/nav-hud.js draws the minimap
  const W = world.W, H = world.H, s = mm.width / Math.max(W, H);
  mctx.clearRect(0, 0, mm.width, mm.height);
  const ex = world.explored;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!ex[x + y * W]) continue;
    mctx.fillStyle = world.grid[y][x] === 1 ? '#2a3050' : (world.d.room[y][x] ? '#4a5a8a' : '#6a7aa8');
    mctx.fillRect(x * s, y * s, Math.ceil(s), Math.ceil(s));
  }
  if (G.fx.mapOff) { for (let i = 0; i < 260; i++) { const v = Math.random() * 90 | 0; mctx.fillStyle = `rgb(${v},${v},${v + 30})`; mctx.fillRect(Math.random() * mm.width, Math.random() * mm.height, 2, 2); } mctx.fillStyle = '#f66'; mctx.font = '8px monospace'; mctx.fillText('CORE OFFLINE', 4, 10); }
  const R = (7 + perk('tricorder') * 4) * G.fx.scanMul;
  const blip = (x, z, c, r = 1.4) => { mctx.fillStyle = c; mctx.beginPath(); mctx.arc(x / TS * s, z / TS * s, r, 0, 7); mctx.fill(); };
  if (G.fx.mapItems) for (const e of ents) if (e.kind === 'chip' && Math.hypot(e.x - P.x, e.z - P.z) < R * TS) blip(e.x, e.z, '#40ffa0');
  const lp = world.liftPos; const ld = Math.hypot(lp.x - P.x, lp.z - P.z);
  if ((G.fx.liftOnMap && ld < (R + 3) * TS) || world.explored[world.d.exit[0] + world.d.exit[1] * W]) blip(lp.x, lp.z, NOM() || G.chips >= world.d.chips.length ? '#6f6' : '#f55', 2);
  for (const r of repairPts) { const st = SHIP().status(r.sys); if (st === 'nominal') continue; const pulse = 1.6 + Math.sin(performance.now() / 160) * 0.8; mctx.fillStyle = st === 'offline' ? '#ff4a3a' : '#ffb347'; const x = r.x / TS * s, y = r.z / TS * s; mctx.beginPath(); mctx.moveTo(x, y - pulse - 1); mctx.lineTo(x + pulse + 1, y + pulse); mctx.lineTo(x - pulse - 1, y + pulse); mctx.fill(); }
  if (perk('scan') && G.fx.lifeScan) for (const g of gorns) if (g.active && Math.hypot(g.x - P.x, g.z - P.z) < 18) blip(g.x, g.z, '#f33', 2);
  blip(P.x, P.z, '#fff', 1.8);
  mctx.strokeStyle = '#fff'; mctx.beginPath(); mctx.moveTo(P.x / TS * s, P.z / TS * s); mctx.lineTo(P.x / TS * s - Math.sin(P.yaw) * 5, P.z / TS * s - Math.cos(P.yaw) * 5); mctx.stroke();
}

// ---------------- main loop ----------------
// flashlight volumetric cone (cheap fake: additive cone fading with distance)
beamCone = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  const geo = new THREE.ConeGeometry(7, 15, 24, 1, true); geo.translate(0, -7.5, 0); geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xfff1d0, transparent: true, opacity: 0.02, alphaMap: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(0.12, -0.1, 0); m.frustumCulled = false; m.userData.noAO = true; camera.add(m); return m;
})();
// first-person zapper: procedural sidearm + hand (js/actors.js makeViewmodel)
let gunVM = null, gunKick = 0, muzzle = null, vm = null, hands = null;
function buildViewmodel() {
  vm = makeViewmodel(); gunVM = vm.group; muzzle = vm.flash;
  gunVM.traverse(o => { if (o.isMesh) o.renderOrder = 10; });
  gunVM.rotation.set(0.05, 0.1, 0); gunVM.userData.baseRx = 0.05; gunVM.scale.setScalar(0.9);
  hands = makeHands(); vmScene.add(hands.group);   // parkour hands (mantle / ladder / slide / grapple / wall-run)
  vmScene.add(gunVM); vmScene.environment = scene.environment; vmScene.environmentIntensity = 0.25; updateHUD();
}
G.testMode = TEST_MODE;
let lastT = performance.now(), elapsed = 0; let acc = 0, mapT = 0, flickT = 0;
// game timers: setTimeout normally; under the test clock (G.manual, tools/test.mjs) they wait for __game.advance() game time instead of the wall clock
let manT = 0; const timers = [];
// alert smoke (js/smoke.js): each smoking alert fills one source room on one deck (the alert's deck, else the deck you were on
// when it was first seen) and creeps outward; abandon ship adds a thin harmless haze everywhere. Dense smoke (>= DENSE) makes
// you cough, drains health (no regen), slows you and closes the fog in; crouching (smoke pools under the ceiling) and an
// emergency breather help. Calm mode halves the fog and drops the cough shake; captions say "you cough" / "smoke".
function smokeStep(dt) {
  const S = G.smoke ||= { srcs: [], here: 0, fx: null, fog: 1, coughT: 0, sayT: -99 };
  const al = NOM() && world ? smokeAlerts(G.comms?.alerts?.active?.()) : [], deckNo = G.shipDeck ?? 0;   // alert.deck is the 0-based ship deck index (the HUD / PA show deck + 1)
  S.srcs = []; let haze = 0;
  for (const a of al) {
    const id = a.def.id, def = SMOKE_DEFS[id], age = G.comms.alerts.elapsed(a); if (def.haze) haze = Math.max(haze, def.haze * Math.min(1, age / 6));
    if (smokeDeckOf(a, deckNo) !== deckNo) continue;   // smoke stays on its own deck
    if (id === 'hull_breach' && G.breach?.deck === G.deck) { S.srcs.push({ id, kind: 'point', x: G.breach.x, z: G.breach.z, age, ts: TS }); continue; }
    const key = `${G.runSeed}|${deckNo}|${id}|${a.seq}`; if (a.smokeKey !== key) { a.smokeKey = key; a.smokeRoom = pickSourceRoom(world.d.rooms, key); }
    if (!a.smokeRoom) continue; const R = a.smokeRoom, [cx, cz] = world.center(R.x + (R.w >> 1), R.y + (R.h >> 1));
    S.srcs.push({ id, kind: 'room', room: R, age, ts: TS, cx, cz });
    if (!a.smokeSeen) { a.smokeSeen = 1; caption('smoke', cx, cz); }
  }
  const lit = S.srcs.find(s => s.id === 'fire' && s.room); burn(world, lit?.room || null, lit?.age); tickFlames(dt, CFG.calm);
  const densAt = (x, z) => { const [tx, ty] = world.tile(x, z); let d = haze; for (const s of S.srcs) d = Math.max(d, densityAt(s, x, z, tx, ty)); return Math.min(1, d); };
  const play = G.phase === 'play' && world;
  S.here = play && (S.srcs.length || haze) ? densAt(P.x, P.z) * (P.crouch ? 0.7 : 1) : 0;
  const hurt = Math.max(0, ...S.srcs.map(s => SMOKE_DEFS[s.id].hurt));
  S.fx = smokeEffects(S.here, hurt, { breather: G.carry?.item === 'breather', calm: !!CFG.calm });
  P.smokeSlow = S.fx.slow;
  S.fog += (S.fx.fog - S.fog) * Math.min(1, dt * (CFG.calm ? 0.8 : 1.5)); if (scene.fog && G.fogBase) scene.fog.density = G.fogBase * S.fog;
  if (play && S.fx.dense) {
    G.hp -= S.fx.drain * dt;
    if (G.time - S.sayT > 12) { S.sayT = G.time; G.say(G.carry?.item === 'breather' ? 'Thick smoke. The breather is keeping most of it out.' : 'Thick smoke — you can hardly breathe. Get low and get out.', 'warn'); }
    if (S.fx.cough && (S.coughT -= dt) <= 0) { S.coughT = 1.6 + Math.random() * 2; sound.noise?.(0.13, 0.22, 650, 0.9, 'bandpass'); sound.noise?.(0.11, 0.18, 600, 0.9, 'bandpass', 0.2); caption('you cough'); if (!CFG.calm) P.shake = Math.max(P.shake, 0.12); }
    if (G.hp <= 0) { if (NOM()) nomDie('smoke inhalation'); else G.hp = 1; }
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
function step(dt, t) {
  lpMemo.key = '';   // a new frame: look again (doors move, crew walk in front)
  sound.setListener(P.x, P.z, P.yaw);   // positional audio: enemies / screams / footsteps pan and fade from here (js/audio.js)
  if (NOM() && G.menuPause) return;   // a menu / wheel / panel / map is open: the whole world holds still (js/menus.js keeps the UI alive)
  if (shot > 0) shot -= dt;
  if (invuln > 0) invuln -= dt;
  tickZap(dt);
  G.time += dt; G.deckTime += dt;

  // look fallback (arrow keys)
  if (keys.ArrowLeft) P.yaw += 2 * dt; if (keys.ArrowRight) P.yaw -= 2 * dt;
  if (keys.ArrowUp) P.pitch = Math.min(1.4, P.pitch + 1.5 * dt); if (keys.ArrowDown) P.pitch = Math.max(-1.4, P.pitch - 1.5 * dt);

  // movement
  let fx = 0, fz = 0;
  if (keys.KeyW) fz -= 1; if (keys.KeyS) fz += 1; if (keys.KeyA) fx -= 1; if (keys.KeyD) fx += 1;
  if (G.touchMove) { fx += G.touchMove.x; fz += G.touchMove.z; }   // js/touch.js: the on-screen move stick (analog direction)
  if (G.seat) { fx = 0; fz = 0; }   // at a station panel: you stay put until you step away (E / Esc)
  if (P.hidden) { fx = fz = 0; if (keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || pressed.jump) exitHide(); }   // hiding: stand still; any move key steps out
  const moving = fx || fz;
  P.slow = (P.clung > 0 ? 0.4 : 1) * (P.cbSlow ?? 1) * (P.smokeSlow ?? 1);   // smokeSlow: dense alert smoke (smokeStep)   // cbSlow: holding / grabbed / restrained / staggered (js/grapple.js)
  movePlayer(dt, P, world, { fx, fz, sprint: !!(keys.ShiftLeft || keys.ShiftRight), crouch: !!(keys.KeyC || keys.ControlLeft), crouchPressed: pressed.crouch, jump: pressed.jump && !(P.clung > 0), grappleCancel: pressed.grappleCancel }, moveApi);
  pressed.jump = pressed.crouch = pressed.grappleCancel = false;
  updateRope(dt);
  const speedNow = Math.hypot(P.vx, P.vz);

  // stamina
  const legs = perk('legs');
  if (P.sprint && P.grounded) G.stamina -= dt * (20 - legs * 3.5) * (1 - P.flow * 0.35); else if (P.mode === 'wallrun' || P.mode === 'grapple' || P.mode === 'mantle') { } else G.stamina = Math.min(100, G.stamina + dt * (14 + legs * 5) * (moving ? 0.6 : 1.2) * G.fx.staminaRegen);
  if (G.stamina < 0) G.stamina = 0;
  if (P.clung > 0) { const cb = $('clungbar'); if (cb) cb.style.width = Math.max(0, P.clung / (P.clungMax || 4.5) * 100) + '%'; }
  if (P.clung > 0) { P.clung -= dt; G.hp -= 2.5 * dt; $('clung').style.transform = `translate(${(Math.random() - 0.5) * 6}px,${(Math.random() - 0.5) * 6}px)`; if (P.clung <= 0) { $('clung').style.opacity = 0; G.say('You tear it off and hurl it away!', 'good'); bloodBurst(P.x, 1.5, P.z, 25, 3); if (G.hp <= 0) { die(gorns.find(g => g.kind === 'clinger') || gorns[0]); return; } } updateHUD(); }
  if (G.glitchT > 0) G.glitchT -= dt;

  // footsteps / noise
  P.stepD += speedNow * dt;
  const stride = P.sprint ? 1.5 : 1.9;
  if (P.stepD > stride && speedNow > 0.8 && (P.grounded || P.mode === 'wallrun') && P.mode !== 'slide') {
    P.stepD = 0;
    if (world.flooded) { sound.splash(P.crouch ? 0.05 : P.sprint ? 0.2 : 0.11); for (let i = 0; i < (P.sprint ? 10 : 5); i++) water.add(P.x + (Math.random() - 0.5) * 0.4, 0.08, P.z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 1.4, 1.2 + Math.random() * 1.2, (Math.random() - 0.5) * 1.4, WATER, 0.6); }
    else if (world.isTube(...world.tile(P.x, P.z))) sound.crawl(0.1);
    else sound.step(P.crouch ? 0.05 : P.sprint ? 0.22 : 0.13, stepFloor());
  }
  const boots = (1 - perk('boots') * 0.3) * (perk('boots') >= 2 && perk('ghost') ? 0.6 : 1);   // Ghost Protocol synergy
  const sneakNoise = !P.grounded ? 0 : speedNow < 0.5 ? 0 : P.mode === 'slide' ? 9 : P.crouch ? 2.5 : P.sprint ? 15 : 7;
  noiseNow = Math.max(noiseNow * (1 - dt * 3), sneakNoise * boots);
  P.bob += speedNow * dt * (P.sprint ? 1.8 : 1.5);

  slideTackle(dt);
  // gorn
  let tension = 0;
  for (const g of gorns) {
    g.update(dt, P, noiseNow, P.crouch, G);
    if (g.active && !g.quiet) {
      const d = Math.hypot(g.x - P.x, g.z - P.z);
      const t = Math.max(0, 1 - d / 22) * (g.state === S.STUNNED ? 0.3 : 1) * (g.state === S.CHASE ? 1.3 : 1);
      tension = Math.max(tension, t);
    }
  }
  tension = Math.min(1, tension);
  const chased = gorns.some(g => g.active && g.state === S.CHASE && g.kind !== 'drone' && g.kind !== 'phantom' && g.kind !== 'clinger');
  if (chased !== wasChased) { if (G.fx.alert) { world.setAlert(chased); if (chased) sound.klaxon(); } else world.setAlert(false); wasChased = chased; }
  if (!worldPaused()) G.comms?.tick(dt); nomTick(dt); G.kit?.tick(dt); G.combat?.tick(dt); updateShipSystems(dt, tension); updateMadness(dt); updateDirector(dt, tension); if (NOM()) { carStep(dt); riderStep(dt); }
  for (const g of gorns) if (g.bloodTrail > 0 && g.speed > 0.5) { g.trailD = (g.trailD || 0) + g.speed * dt; if (g.trailD > 1.1) { g.trailD = 0; g.bloodTrail--; decals.floor('blood1', g.x, g.z, 0.45, 1); } }
  sound.setTension(tension);
  $('danger').style.opacity = Math.max(0, tension - 0.3) * 1.1 + (G.hp < 35 ? 0.25 : 0);
  if (tension > 0.35 && t - lastHeart > 1.2 - tension * 0.7) { lastHeart = t; sound.heartbeat(0.2 + tension * 0.3); }

  // entities
  for (const e of [...ents]) {
    e.t += dt;
    const d = Math.hypot(e.x - P.x, e.z - P.z);
    if (e.kind === 'chip') {
      e.mesh.rotation.y += dt * 2; e.mesh.position.y = 0.9 + Math.sin(e.t * 2) * 0.08;
      if (d < 1.1) { G.chips++; remove(e); sound.chip(); const need = world.d.chips.length;
        if (G.chips >= need) { world.setLiftOpen(true); G.say('All chips installed — TUBELIFT ONLINE. Find it!', 'good'); sound.ding(); } else G.say(`Logic chip acquired (${G.chips}/${need})`, 'good');
        updateHUD(); }
    } else if (e.kind === 'battery') {
      e.mesh.rotation.y += dt * 2; e.mesh.position.y = 0.8 + Math.sin(e.t * 2) * 0.06;
      if (d < 1.0 && G.phaser < G.maxPhaser) { const y = G.fx.cellYield; G.phaser = Math.min(G.maxPhaser, G.phaser + y); remove(e); sound.pickup(); G.say(`Zapper power cell (+${y})${y < 2 ? ' — armory chargers are down' : ''}`, 'good'); updateHUD(); }
    } else if (e.kind === 'medkit') {
      e.mesh.rotation.y += dt * 1.5; e.mesh.position.y = 0.8 + Math.sin(e.t * 2) * 0.06;
      if (d < 1.0 && G.hp < G.maxHp) { const h = G.fx.medkit; G.hp = Math.min(G.maxHp, G.hp + h); remove(e); sound.heal(); G.say(`Medkit (+${h} health)${h < 35 ? ' — sickbay supplies are failing' : ''}`, 'good'); updateHUD(); }
    } else if (e.kind === 'tribble') {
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
      if (e.turning !== undefined) { turnStep(e, dt, d); continue; }
      if (e.repairing) (e.repairing.npc ? repairBodyStep : repairerStep)(e, dt, d);   // npc: Systems Nominal crew repair (js/repair.js); else the madness-mode repairer
      if (H && e.kind === 'crew' && !e.fake) { const mad = gorns.find(g => g.mad && !g.dead && g.state !== S.DORMANT && Math.hypot(g.x - e.x, g.z - e.z) < 10 && world.los(g.x, g.z, e.x, e.z)); if (mad && !e.cower) { if (e.repairing) { e.repairing = null; G.say(`${e.person.short} drops their tools and hides.`, 'warn'); } e.cower = true; H.standing = false; H.play('crouch_idle', { fade: 0.2 }); H.face({ JawDrop: 0.7, LeftInnerBrowUp: 1, RightInnerBrowUp: 1, LeftUpperLidOpen: 1, RightUpperLidOpen: 1 }); if (d < 30) { sound.shriek(Math.max(0.05, 0.25 - d * 0.007)); if (d < 18) G.say(`${e.person ? e.person.short : 'A crewman'} screams: "${pick(['It\'s ' + (mad.person ? mad.person.given : 'him') + '! Something\'s wrong with ' + (mad.person ? mad.person.given : 'him') + '!', 'Stay back! STAY BACK!', 'No no no no—'])}"`, 'warn'); } } }
      if (e.faceAt && !e.walk && H && !H.standing) { let fa = Math.atan2(e.faceAt[0] - e.x, e.faceAt[1] - e.z) - e.mesh.rotation.y; fa = Math.atan2(Math.sin(fa), Math.cos(fa)); e.mesh.rotation.y += fa * Math.min(1, dt * 3); }
      if (H) {
        if (d > 22) continue;                       // far away: skip skinning updates
        if (H.standing && d < 9) e.mesh.rotation.y += da * Math.min(1, dt * 2.5);
        H.lookYaw += ((d < 7 ? Math.max(-0.9, Math.min(0.9, da)) : 0) - H.lookYaw) * Math.min(1, dt * 4);
        if (!e.fake) { liveFace(H, e.t, e.mesh.id); if (e.simmed) { fidgetStep(e, dt, d); wearStep(e, dt, d, G, world); } }   // impostors never blink
        if (e.fake && d < 5) { e.tellT = (e.tellT ?? 2 + Math.random() * 3) - dt; if (e.tellT <= 0) { e.tellT = 3.5 + Math.random() * 3; sound.at(e.x, e.z, () => sound.tell?.()); caption('wet tick', e.x, e.z); } }   // impostor tell: a faint wet tick, only heard up close
        H.update(dt * (e.fake ? 0.82 : 1));
      } else { e.mesh.rotation.y += da * Math.min(1, dt * 2.5); animateCrew(e.mesh, e.t); }
    }
  }
  function remove(e) { scene.remove(e.mesh); releaseHuman(e.mesh); ents.splice(ents.indexOf(e), 1); }
  if (G.away) awayTick(dt);

  // prompt
  let prompt = '';
  if (G.away) prompt = awayPrompt(); else {
  const npc = nearest(2.2, e => ['crew', 'body', 'emh'].includes(e.kind) && !e.used);
  const rp = nearestRepair(true);
  if (rp && SHIP().status(rp.sys) !== 'nominal') prompt = G.repairT > 0 ? `Repairing ${SYS[rp.sys].name}… ${Math.floor(G.repairT / repairTime(rp) * 100)}%` : `[Hold E] Repair ${SYS[rp.sys].name} (${SHIP().status(rp.sys)})`;
  else if (npc) prompt = npc.kind === 'body' ? '[E] Search body' : npc.kind === 'emh' ? '[E] Speak to hologram' : `[E] Talk to ${npc.mesh.userData.rank || 'crewman'}`;
  else if (NOM() && G.hud2 && stowTarget()) { const so = stowTarget(); prompt = `[E] Open ${stowName(so.kind)}${G.stow.map.has(so.key) ? ` (${G.stow.count(so.key)} items)` : ''}`; }
  else if (NOM() && G.hud2 && fixtureAt()) prompt = `[E] ${fixtureAt().verb}`;
  else if (NOM() && G.hud2 && G.shipCore && !G.carry && (() => { const lp = lookedPropObj(); return lp && stationFor(lp.kind, world.d.room[lp.ty]?.[lp.tx]) && Math.hypot((lp.tx + 0.5) * 2.5 - P.x, (lp.ty + 0.5) * 2.5 - P.z) < 3.4; })()) { const lp = lookedPropObj(); prompt = `[E] Use the ${PANELS[stationFor(lp.kind, world.d.room[lp.ty]?.[lp.tx])]?.title.toLowerCase() || 'station'} panel`; }
  else if (nearestSite()) prompt = `[E] Search ${fixtureName(nearestSite().kind)}`;
  else if (Math.hypot(P.x - world.liftPos.x, P.z - world.liftPos.z) < 2.8) prompt = NOM() ? (G.fx.liftLocked ? 'Tubelift locked out — lift controller offline' : inCarTile() ? '[E] Deck selection' : '') : G.chips >= world.d.chips.length ? '[E] Board tubelift' : 'Tubelift offline';
  if (NOM() && G.sites?.wants()) prompt = G.sites.hint();   // at a work site: E works the site (js/worksite-ui.js), not the clutter beside it
  if (!prompt && NOM() && G.haul) prompt = G.haul.prompt();
  if (!prompt && NOM() && G.combat) prompt = G.combat.prompt();
  if (!prompt && NOM() && G.hud2) { const lp = lookedPropObj(); if (lp && (lp.kind === 'console' || lp.kind === 'servers')) prompt = '[E] Use terminal'; else if (lp && lp.kind === 'ship_ladder' && lp.cw) prompt = P.y < 0.5 ? '[E] Climb the ladder to the catwalk' : ''; else if (lp && lp.kind === 'ship_ladder') prompt = `[E] Climb down to Deck ${G.shipDeck + 2 <= G.ship.decks ? G.shipDeck + 2 : G.shipDeck} · [Shift+E] up`; else if (G.carry) prompt = `Carrying: ${G.carry.name} — [G] put it down`; }
  if (!prompt) { const c = nearestClutter(); if (c) prompt = (NOM() && G.hud2 && !G.carry ? '[E] Take ' : '') + (same(c.name, c.real) || c.real.length > 40 ? c.name : `${c.name} (${c.real})`); else { const lp = lookedProp(); if (lp) prompt = same(lp.name, lp.real) || String(lp.real).length > 40 ? lp.name : `${lp.name} — ${lp.real}`; } }
  if (!prompt && rp) prompt = `${SYS[rp.sys].name} — nominal`;   // status label last: a junction beside a fixture, clutter or terminal must not hide what [E] does there
  if (NOM() && G.phase === 'play' && !G.carry && !G.sites?.wants() && dutyHere()) prompt = '';   // the duty bar below names what E starts; no competing talk / take line
  }
  $('prompt').textContent = prompt;

  // room label + exploration
  const [tx, ty] = world.tile(P.x, P.z);
  const rt = world.d.room[ty]?.[tx];
  $('roomname').textContent = G.away ? G.away.label : rt ? ROOMS[rt].label : 'Corridor'; setRoom(G.away ? 'away' : rt || null, roomPaint(G.away ? null : rt)?.stripe);
  sound.setSite(G.away ? G.away.trip?.kind || null : null); { const F = NOM() && !G.away ? G.shipCore?.flight : null; sound.setDrive(F ? F.impulse || 0 : 0, F ? F.warp || 0 : 0); }   // away-site bed and wind; the drive under the deck
  sound.setRoom(rt || null); sound.roomTick(dt); music.set(musicMood()); music.tick();   // per-room ambience bed + events (js/audio.js ROOM_AMB)
  if (rt === 'jefferies' && !G.hints.tube) { G.hints.tube = 1; G.say('You squeeze into a Jiffy tube. The big ones cannot follow — the small ones can.', 'npc'); }
  mapT += dt; if (mapT > 0.12) { mapT = 0; world.reveal(P.x, P.z, 3); drawMap(); updateHUD(); }
  if (NOM() && !G.away) G.nav?.frame(dt);   // route tick 0.12 s inside; minimap / compass 30 Hz; floor chevrons + beacon

  // environment flicker / lights
  // door locks: a blackout seals the doors (crew force them), a red alert locks them down (crew key through with their codes, js/world.js
  // slideDoors); the player pries either with E. Not in the collapse (index >= 4): evacuation needs the doors
  { const red = NOM() && !!G.comms?.alerts?.has('red') && !(G.phases?.index >= 4), mode = !NOM() ? false : world.powerTarget === 0 ? 'power' : red ? 'alert' : false;
    if (mode === 'alert' && world.doorLock !== 'alert') { G.say('Red alert lockdown: doors are sealed. Crew key through; hold E to pry a door.', 'warn'); G.sealMsgT = 6; }
    world.setDoorLock(mode); }
  { const sd = NOM() && keys.KeyE && P.grounded && !(P.clung > 0) ? world.pryDoor(P.x, P.z, dt) : -1;
    if (sd >= 0) { noiseNow = Math.max(noiseNow, 7); G.pryT = (G.pryT || 0) - dt; if (G.pryT <= 0) { G.pryT = 0.5; sound.pry?.(world.sealedDoorNear(P.x, P.z)?.mat); } if (sd >= 1) G.say('You force the door open.', 'good'); }
    else if (NOM() && world.sealedDoorNear(P.x, P.z)) { if (!(G.sealMsgT > 0)) { G.say(world.doorLock === 'alert' ? 'Door sealed (red alert lockdown). Hold E to pry it open.' : 'Door sealed (no power). Hold E to pry it open.', 'warn'); G.sealMsgT = 6; } }
    if (G.sealMsgT > 0) G.sealMsgT -= dt; }
  { let n = 0; world.update(dt, t); world.slideDoors(dt, P.x, P.z, ents.filter(e => e.simmed).map(e => ({ x: e.x, z: e.z, w: !!e.walk })), (d, dr, kind) => { if (d < 12 && n++ < 3) sound.door?.(kind, dr.mat, d); }); }   // at most 3 door sounds a frame (a lockdown slams every door in earshot)
  lamp.position.set(P.x, 2.4, P.z);
  flickT -= dt;
  if (flickT <= 0) { flickT = 0.05 + Math.random() * 0.1; const bad = tension > 0.5 && Math.random() < 0.15; hemi.intensity = (bad ? 0.5 : 1.9 + (Math.random() < 0.02 ? -1.2 : 0)) * (0.03 + 0.97 * world.powerAmt); }
  lamp.intensity = 9 * (0.15 + 0.85 * world.powerAmt);

  // particles & ambient events
  blood.update(dt); sparks.update(dt); steam.update(dt); smoke.update(dt); water.update(dt); dust.update(dt, P.x, P.z, camera, P.torch);
  updatePanelLights(dt);
  // rolling blackouts: the hum stops, the lights die, something is still walking
  if (G.blackout > 0) { G.blackout -= dt; if (G.blackout <= 0) { world.setPower(true); sound.setPower(true); sound.powerUp(); } }
  else { G.blackT -= dt; if (G.blackT <= 0 && G.deckTime > 25) { G.director?.bump(0.1, 'blackout'); G.blackout = 5 + Math.random() * 5; G.blackT = (G.fx.blackoutEvery || 170) * (0.7 + Math.random() * 0.6); world.setPower(false); sound.setPower(false); sound.powerDown(); G.say('Computer: Main power failure. Emergency lighting only.', 'comp'); } }
  world.powerTarget = G.blackout > 0 ? 0 : G.fx.power; world.lightFault = G.fx.lightFlicker; world.shipState = G.shipState;
  G.distT -= dt; if (G.distT <= 0) { G.distT = 25 + Math.random() * 30; sound.distant(pick(['steps', 'steps', 'scrape', 'door', 'whisper'])); }
  for (const dr of world.drips) if (dr.fire) { dr.fire = false; if (Math.hypot(dr.x - P.x, dr.z - P.z) < 16) { for (let i = 0; i < 4; i++) water.add(dr.x, dr.y - 0.1, dr.z, (Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3, WATER, 1.2); sound.drip(); } }
  if (G.phase === 'play' && G.deck === 1 && !NOM()) {
    const h = G.hints, dt2 = G.deckTime;
    if (dt2 > 4 && !h.a) { h.a = 1; G.say('WASD to move · mouse to look · find the green logic chips', 'comp'); }
    if (dt2 > 16 && !h.b) { h.b = 1; G.say('Check the scan-o-matic map (top right). Hold C to creep silently.', 'comp'); }
    if (dt2 > 30 && !h.c) { h.c = 1; G.say('Click or Space fires the zapper. It only stuns. Then run.', 'comp'); }
  }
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
  { const top = G.comms?.alerts?.top?.(), on = !!top && top.def.id === 'hull_breach' && G.phase === 'play' && world;
    if (!on) G.breach = null;
    else {
      if (!G.breach || G.breach.deck !== G.deck) { const t = world.d.pickTile(([x, y]) => !world.d.room[y][x] && world.d.dist[x + y * world.W] > world.d.maxD * 0.3) || world.d.start; const [bx, bz] = world.center(t[0], t[1]); G.breach = { deck: G.deck, x: bx, z: bz }; G.say('HULL BREACH on this deck — air is venting. Get away from the roar.', 'warn'); caption('air venting', bx, bz); }
      const B = G.breach, dx = B.x - P.x, dz = B.z - P.z, d = Math.hypot(dx, dz);
      if (!B.sealed && d < 3.2 && keys.KeyE) { B.t = (B.t || 0) + dt * (G.carry?.item === 'patch_plate' ? 2 : 1); if (Math.random() < dt * 4) sound.clang?.(0.12); if (B.t >= 8) { B.sealed = true; G.say('Breach sealed. The roar dies away.', 'good'); caption('air stops venting'); } else if (!B.hinted2) { B.hinted2 = 1; } }
      else if (!keys.KeyE && B.t && !B.sealed) B.t = Math.max(0, B.t - dt);   // let go and the patch slips
      if (!B.sealed && !B.hinted && d < 12) { B.hinted = 1; G.say('Hold E at the breach to patch it (a hull patch plate in hand halves the time).', ''); }
      if (!B.sealed && d < 14 && world.los(P.x, P.z, B.x, B.z)) { const pull = (1 - d / 14) * 4.5; P.kbx += dx / (d || 1) * pull * dt * 6; P.kbz += dz / (d || 1) * pull * dt * 6; if (Math.random() < dt * 8) steam.add(B.x, 0.3 + Math.random() * 1.8, B.z, (Math.random() - 0.5) * 3, 0.4, (Math.random() - 0.5) * 3, STEAM, 1.2); if (d < 3) { G.hp -= (G.carry?.item === 'breather' ? 3 : 7) * dt; P.shake = Math.max(P.shake, 0.2); if (G.hp <= 0) { NOM() ? nomDie('decompression at the hull breach') : G.hp = 1; } } }
    } }
  for (const st of world.steamers) {
    st.t -= dt;
    if (st.t <= 0 && Math.hypot(st.x - P.x, st.z - P.z) < 20) { st.t = 0.08; steam.add(st.x, 0.3, st.z, (Math.random() - 0.5) * 0.4, 1.2 + Math.random(), (Math.random() - 0.5) * 0.4, STEAM, 2.2); }
  }
  G.annT = (G.annT ?? 40) - dt;
  if (G.annT <= 0) { G.annT = 50 + Math.random() * 40; if (G.fx.comms < 2) { sound.chirp(); G.say('Computer: ' + garble(pick(NOM() ? ANN_NOM : COMPUTER)), 'comp'); } }
  G.clangT = (G.clangT ?? 20) - dt;
  if (G.clangT <= 0) { G.clangT = 18 + Math.random() * 30; if (!NOM()) sound.clang(0.15); }
  if (G.stamina < 25) { G.breathT = (G.breathT || 0) - dt; if (G.breathT <= 0) { G.breathT = 0.7; sound.breath(0.1); } }

  if (gunVM) { gunKick = Math.max(0, gunKick - dt * 6); vm.tick?.(dt, gunKick, G.phaser); gunVM.position.set(0.18 + Math.sin(P.bob * 1.1) * 0.006, -0.15 + Math.abs(Math.sin(P.bob * 1.1)) * 0.008 + (P.crouch ? 0.02 : 0) - Math.max(-0.04, Math.min(0.05, P.vy * 0.006)) - P.land * 0.03, -0.4 + gunKick * 0.05); gunVM.rotation.z = -P.roll * 1.5;
    { const pa = world ? world.powerAmt : 1, al = world ? world.alertAmt : 0; vmHemi.intensity = 0.05 + 0.5 * pa; vmKey.intensity = 0.1 + 1.3 * pa; vmKey.color.set(ship ? ship.light : 0xffffff).lerp(new THREE.Color(0xff2010), al * 0.6); vmRim.intensity = P.torch ? 1.2 : 0; } gunVM.rotation.x = 0.05 + gunKick * 0.25; muzzle.material.opacity = gunKick > 0.6 ? 1 : 0; const handMode = ['mantle', 'ladder', 'slide', 'grapple', 'wallrun'].includes(P.mode) && G.phase === 'play' && !P.hidden;
    hands?.pose(handMode ? P.mode : 'none', P.mant ? Math.min(1, P.mant.t) : 0, dt, { time: G.time, side: P.wallSide || 1 });
    gunVM.visible = G.phase === 'play' && !NOM() && !(handMode && P.mode !== 'grapple'); }
  // camera
  sound.setMuffle?.(world.isTube(...world.tile(P.x, P.z))); loopStep();
  P.shake = Math.max(0, P.shake - dt * 1.5); const shakeK = CFG.calm || G.reduceMotion ? 0.2 : 1;
  const onFoot = P.grounded && P.mode !== 'slide';
  const bobY = onFoot ? Math.sin(P.bob * 2.2) * (0.04 + P.flow * 0.02) * Math.min(1, speedNow / 3) : 0;
  const dip = Math.sin(Math.min(1, P.land) * Math.PI) * 0.14 * Math.min(1, P.land * 2);
  camera.position.set(P.x, P.y + P.eye + bobY - dip, P.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(P.pitch - dip * 0.35 + (Math.random() - 0.5) * P.shake * 0.05 * shakeK, P.yaw + (onFoot ? Math.sin(P.bob * 1.1) * 0.004 : 0) + (Math.random() - 0.5) * P.shake * 0.05 * shakeK, P.roll + (onFoot ? Math.sin(P.bob * 1.1) * 0.006 : 0));
  const fovT = 75 + Math.max(0, Math.min(1, (speedNow - 3.6) / 6)) * 15 + (P.mode === 'grapple' ? 7 : 0) + (P.mode === 'slide' ? 4 : 0);
  camera.fov += (fovT - camera.fov) * Math.min(1, dt * 5); camera.updateProjectionMatrix();
  $('grap').className = P.mode === 'grapple' ? 'on' : P.grapCd > 0 ? 'cd' : ''; $('grap').firstElementChild.style.width = (100 - Math.min(1, P.grapCd / MOVE.grapCooldown) * 100) + '%';
  $('speed').style.opacity = Math.max(0, Math.min(0.6, (speedNow - 7) / 8));
}

// ---------------- traversal glue: sound, noise, enemies ----------------
const moveApi = {
  stamina: () => G.stamina,
  spend: (n) => { G.stamina = Math.max(0, G.stamina - n); },
  onEvent(name, d) {
    if (name === 'jump') { sound.step(0.16); noiseNow = Math.max(noiseNow, 6); }
    else if (name === 'land') { const hard = d.impact > 8; sound.thud(Math.min(0.45, 0.08 + d.impact * 0.03)); noiseNow = Math.max(noiseNow, hard ? 14 : 7); if (hard) P.shake = Math.max(P.shake, 0.25); }
    else if (name === 'mantle' || name === 'vault') { sound.noise(0.12, 0.09, 500, 0.8, 'lowpass'); sound.step(0.12); noiseNow = Math.max(noiseNow, 6); }
    else if (name === 'slide') { sound.noise(0.55, 0.12, 900, 0.7, 'bandpass'); slideHit = 0.9; }
    else if (name === 'wallrun') { sound.step(0.2); }
    else if (name === 'walljump') { sound.step(0.22); noiseNow = Math.max(noiseNow, 8); }
    else if (name === 'rung') { sound.tone(180 + Math.random() * 40, 0.06, 'square', 0.03, -60); sound.step(0.07); noiseNow = Math.max(noiseNow, 4); }
    else if (name === 'ladder') { if (!G.hints.ladder) { G.hints.ladder = 1; G.say('Ladder: W climbs · S or C climbs down · Space lets go', ''); } }
    else if (name === 'release') { sound.noise(0.18, 0.08, 2600, 2, 'bandpass'); }
  },
};
let slideHit = 0;
// slide-tackle: sweeps the legs of man-sized hostiles
function slideTackle(dt) {
  if (P.mode !== 'slide') { slideHit = 0; return; }
  slideHit -= dt; if (slideHit <= 0) return;
  for (const g of gorns) {
    if (!g.active || g.state === S.STUNNED || !['crazed', 'slimeling'].includes(g.kind)) continue;
    if (Math.hypot(g.x - P.x, g.z - P.z) < 1.15) { g.stunFor(1.6); G.stuns++; slideHit = 0; P.shake = 0.3; sound.hit(); G.say('Slide tackle!', 'good'); P.flow = 1; break; }
  }
}

// grapple line: Q or right mouse. Reels you to walls, ceilings and prop tops; yanks small hostiles.
const ropeGeo = new THREE.BufferGeometry(); ropeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0xd8e2ea })); rope.frustumCulled = false; rope.visible = false; scene.add(rope);
const hook = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 6), new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 1, roughness: 0.3, emissive: 0x40c8ff, emissiveIntensity: 0.6 })); hook.visible = false; scene.add(hook);
const _h = new THREE.Vector3();
function fireGrapple() {
  if (G.phase !== 'play' || P.clung > 0 || P.pushing) return;   // no grapple while pushing a cart
  if (P.mode === 'grapple') { pressed.grappleCancel = true; return; }
  if (P.grapCd > 0 || P.mode === 'mantle') { sound.empty(); return; }
  camera.getWorldDirection(_f); const eye = camera.position;
  const hit = world.raycast(eye.x, eye.y, eye.z, _f.x, _f.y, _f.z, MOVE.grapRange);
  const maxD = hit ? hit.dist : MOVE.grapRange;
  // living targets in the way?
  let tgt = null, tD = maxD;
  for (const g of gorns) {
    if (g.dead || g.state === S.DORMANT || g.kind === 'phantom') continue;
    const gy = g.kind === 'clinger' && g.mode === 'lurk' ? g.ceil - 0.2 : g.hitY + (g.y || 0);
    _v.set(g.x - eye.x, gy - eye.y, g.z - eye.z); const d = _v.length(); _v.normalize();
    if (d < tD && Math.acos(Math.max(-1, Math.min(1, _v.dot(_f)))) < Math.atan2(g.hitR, d) + 0.03) { tgt = g; tD = d; }
  }
  sound.noise(0.1, 0.16, 3200, 3, 'bandpass'); sound.tone(520, 0.12, 'square', 0.05, 900); noiseNow = Math.max(noiseNow, 9);
  if (tgt) {
    P.grapCd = MOVE.grapCooldown; ropeFlash = 0.25; ropeEnd.set(tgt.x, tgt.kind === 'clinger' && tgt.mode === 'lurk' ? tgt.ceil - 0.2 : tgt.hitY + (tgt.y || 0), tgt.z);
    if (tgt.kind === 'clinger') { tgt.kill(); G.kills++; G.say('Hooked it off the ceiling!', 'good'); }
    else if (tgt.kind === 'crazed' || tgt.kind === 'slimeling') { tgt.stunFor(1.4); G.stuns++; const dx = P.x - tgt.x, dz = P.z - tgt.z, d = Math.hypot(dx, dz) || 1, pull = Math.min(2.5, Math.max(0, d - 1.6)); tgt.x += dx / d * pull; tgt.z += dz / d * pull; if (world.solidAt(tgt.x, tgt.z)) { tgt.x -= dx / d * pull; tgt.z -= dz / d * pull; } G.say('Hooked! It stumbles.', 'good'); }
    else G.say('The hook skitters off the ' + tgt.name + '.', 'warn');
    return;
  }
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
const BEAM = new THREE.Color(0x8fd8ff);
const garble = (t) => G.fx.comms ? t.replace(/[a-z]/gi, c => Math.random() < 0.35 ? '▒' : c) : t;
const repairTime = (r) => SYS[r.sys].repair * (r.main ? 1 : 1.5) * (1 + perk('boots') * 0) / (G.kit ? G.kit.repairMul() : toolBonus(G.carry));   // tool in hand / a carried toolbox repairs 25% faster
function nearestRepair(any = false) {
  let best = null, bd = 1e9;
  for (const r of repairPts) { const d = Math.hypot(r.x - P.x, r.z - P.z); if (d < r.reach && d < bd && (any || SHIP().status(r.sys) !== 'nominal')) { bd = d; best = r; } }
  return best;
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
function onCoreEvent(ev) {   // js/shipcore.js: warp engaged / dropped, power brownouts, alert condition, shields
  G.fx = shipFx(); if (!world || G.phase !== 'play') return;
  crewRespond(ev);   // the crew answer it: engineers go, the bay clears, someone near you says something (js/crewresp.js)
  if (ev.type === 'warp') sound.warp?.(ev.state === 'engaged');
  if (ev.type === 'warp' && ev.why !== 'ordered') G.say(ev.state === 'engaged' ? `Helm: warp ${ev.warp.toFixed(1)}, engaged.` : `Computer: dropped out of warp, ${ev.why}.`, ev.state === 'engaged' ? 'comp' : 'warn');
  else if (ev.type === 'brownout') { G.say(`Computer: ${ev.name} ${ev.breaker ? 'breaker open, no power' : 'brownout, not enough power'}.`, 'warn'); sound.powerDown(); }
  else if (ev.type === 'powered') { G.say(`Computer: ${ev.name} power restored.`, 'good'); sound.powerUp(); }
  else if (ev.type === 'scram') { G.say(ev.why === 'overheat' ? 'Computer: reactor overheating, output cut to 40 %. Open the coolant valve.' : 'Engineering: reactor scrammed. Output zero.', 'warn'); sound.powerDown(); }
  else if (ev.type === 'space') {   // js/space.js: arriving, dropping out of warp, scan results, a new system ahead
    const SAY = { arrive: [`Helm: arriving at ${ev.name}. All stop.`, 'comp'], dropout: [`Helm: dropping out of warp, ${ev.name} ahead.`, 'comp'], manual: ['Helm: autopilot off, flying by hand.', 'comp'],
      scan: [`Science: ${ev.name}, ${ev.kind}, ${{ passive: 'identified', active: 'scanned', survey: 'surveyed' }[ev.mode]}.${ev.finds?.length ? ` Found: ${ev.finds.join(', ')}.` : ' Nothing new.'}`, ev.finds?.length ? 'good' : 'comp'],
      scanlost: [`Science: lost the scan of ${ev.name}.`, 'warn'], sector: [`Helm: we have left the system. Long-range sensors show the ${ev.name} ahead.`, 'comp'],
      jump: [`Helm: warp jump to ${ev.name}, ${(+ev.ly).toFixed(1)} light years. About ${ev.secs} seconds.`, 'comp'], jumplost: [`Helm: out of warp. The jump to ${ev.name} is lost.`, 'warn'],
      system: [`Helm: arriving in the ${ev.name}. ${ev.desc ? ev.desc[0].toUpperCase() + ev.desc.slice(1) + '.' : ''} All stop.`, 'good'] }[ev.what];
    if (ev.what === 'system') sound.warp?.(false);
    if (SAY) G.say(SAY[0], SAY[1]); if (ev.what !== 'manual' && ev.what !== 'dropout') saveShip();
  }
  else if (ev.type === 'traffic') {   // js/traffic.js: hails, docking, trades, distress calls, raiders and phaser fire
    G.say(ev.text, ev.tone || 'comp');
    if (['fire_hit', 'fire_miss', 'friendly_fire', 'miss'].includes(ev.what)) sound.phaser?.();
    if (ev.what === 'hit' || ev.what === 'hull') { sound.phaser?.(); sound.hit?.(); P.shake = Math.max(P.shake, ev.what === 'hull' ? 0.6 : 0.3); if (ev.what === 'hull') flash('#c00', 0.25); }
    if (ev.what === 'attack' || ev.what === 'contact') { if (G.shipCore?.alert.level !== 'red' && ev.what === 'attack') { try { panelCtx.condition('red'); } catch (er) { G.shipCore?.setAlert('red'); } } else sound.klaxon?.(); }
    if (['saved', 'trade', 'disabled', 'escaped', 'comply', 'bluff_ok'].includes(ev.what)) saveShip();
  }
  else if (ev.type === 'heat') G.say('Computer: reactor core heat high. Open the coolant valve or lower the setting.', 'warn');
  else if (ev.type === 'jolt') {   // inertial dampers down: a change of speed throws the deck (the same kick as a helm lurch)
    const a = Math.random() * 6.28, k = 3.2 * ev.k * (G.fx.knockMul || 2.1); if (!G.seat) { P.kbx += Math.cos(a) * k; P.kbz += Math.sin(a) * k; } P.shake = Math.max(P.shake, 0.3 * ev.k * 2); sound.thud(0.3 * ev.k + 0.1);
    if (ev.k >= 1 && !G.seat) { G.hp -= 3; flash('#c00', 0.2); } G.say(ev.why === 'warp' ? 'The deck heaves: the dampers are down.' : 'The deck shoves under you: the dampers are down.', 'warn'); }
  else if (ev.type === 'dampers') G.say(ev.on ? 'Engineering: inertial dampers on.' : 'Engineering: inertial dampers off. Brace for any change of speed.', ev.on ? 'comp' : 'warn');
  else if (ev.type === 'air') G.say(ev.level === 'clear' ? 'Computer: air quality back to normal.' : ev.level === 'stale' ? `Computer: CO2 at ${ev.co2} ppm. The scrubbers are falling behind.` : `Computer: CO2 at ${ev.co2} ppm. Air not safe to breathe for long.`, ev.level === 'clear' ? 'good' : 'warn');
  else if (ev.type === 'fix') G.say(FIX_SAY[ev.key]?.[ev.on ? 1 : 0] || `Computer: ${ev.key} ${ev.on ? 'on' : 'off'}.`, ev.exposed ? 'warn' : 'comp');
  else if (ev.type === 'holo') G.say(ev.program === 'off' ? 'Computer: holo-playroom program ended.' : `Computer: holo-playroom running "${ev.program}".`, 'comp');
  else if (ev.type === 'airlock') G.say(ev.state === 'outer' ? 'Computer: airlock chamber open to space.' : ev.state === 'inner' ? 'Computer: airlock inner door open.' : 'Computer: airlock sealed.', ev.state === 'outer' ? 'warn' : 'comp');
  else if (ev.type === 'shields') G.say(ev.up ? 'Computer: shields up.' : ev.why ? `Computer: shields cannot be raised, ${ev.why}.` : 'Computer: shields down.', 'comp');
}
function crewRespond(ev) {
  const S = G.sim; if (!S || !G.roster || !NOM()) return; const R = G.crewResp && G.crewResp.seed === G.runSeed ? G.crewResp : (G.crewResp = new CrewResponse({ seed: G.runSeed }));
  const people = G.roster.people.filter(p => !p.isPlayer && p !== G.player && !['dead', 'corpse', 'crazed', 'evacuated'].includes(p.status));
  const r = R.on(ev, { people, where: (p) => S.where(p), overridden: (p) => S.overridden(p), t: G.time || 0 });
  for (const o of r.orders) S.redirect(o.person, o.room, o.spot, o.secs, o.activity, { prio: o.prio });
  if (r.bark) { let best = null, bd = 12; for (const e of ents) if (e.simmed && e.person && !e.board) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < bd) { bd = d; best = e; } }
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
  orderCrew(r) {   // js/research.js order: { dept, room, text }
    const pick = missionCrew(r.dept, r.room, 300, 'mission'), who = pick[0];
    G.say(`You: ${DEPT_SAY[r.dept] || r.dept}, ${r.text.replace(/^[A-Z][a-z]+ to /, '')}.`, 'comp');
    if (who) later(() => { G.say(`${who.short}: Aye. On my way${pick.length > 1 ? ` with ${pick[1].short}` : ''}.`, 'npc'); try { speak(who, 'Aye. On my way.', { gain: 0.6 }); } catch (er) { } }, 900);
    else G.say(`Computer: no one from ${DEPT_SAY[r.dept] || r.dept} free. Logged as ordered.`, 'warn');
  },
  survivors(n) { const pick = missionCrew('medical', 'sickbay', 400, 'mission'); later(() => G.say(`${pick[0]?.short || 'Medical'}: ${n} survivors aboard. Taking them to sickbay.`, 'npc'), 1200); },
  goAway(by) { return startAway(by); },   // js/panels.js away team buttons (transporter room, shuttle bay)
  pilotView() { if (G.seat?.pid !== 'helm') return G.say('The outside view is at the helm.', 'warn'); if (!G.pilot) G.pilot = new PilotView({ renderer, getCore: () => G.shipCore, getHull: () => G.ship?.hull, say: (m, c) => G.say(m, c), onExit: () => G.say('Back at the helm console.', 'comp') }); if (G.pilot.open()) G.say('Outside view. W/S impulse, A/D turn, R/F pitch, V to come back.', 'comp'); },
  takeFind(it) {   // the transporter pad: a find beamed aboard goes into your hands (G put it down, like anything you carry)
    if (G.carry) { G.say(`Your hands are full (${G.carry.name}). [G] to put it down first.`, 'warn'); return false; }
    G.carry = { name: it.name, real: it.name, item: classifyItem(it.name, it.name), from: `transporter pad, from ${it.from}` }; sound.pickup?.(); G.say(`You take: ${it.name}. [G] put it down`, 'good'); return true;
  },
  condition(v) {   // the bridge sets the condition through the ship's alert system: klaxon, PA, crew to stations, lockdown (js/alerts.js, comms.js)
    const A = G.comms?.alerts, C = G.shipCore; if (!A) return C?.setAlert(v); C.setAlert(null);
    const o = { source: 'bridge', byPerson: G.player, reason: 'Ordered from the bridge' };
    if (v === 'red') { A.raise('red', o); A.clear('yellow'); } else if (v === 'yellow') { A.raise('yellow', o); A.clear('red'); } else { A.clear('red'); A.clear('yellow'); }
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
      const name = { cup: 'cup of coffee, black', glass: 'glass of synthehol', tray: 'meal tray, hot' }[what]; G.carry = { name, real: name, item: classifyItem(name, name) }; G.say(`The replicator hums. ${cap1(name)}. [G] put it down.`, 'good'); return true; }
    const K = G.kit; if (!K || !HANDHELDS[what]) { G.say('Replicator: pattern not on file.', 'warn'); return false; }
    if (K.belt.length >= 5) { G.say('Your belt is full: five things. Stow one first.', 'warn'); return false; }
    K.add(newInstance(what, G.runSeed + 977 + (G.repN = (G.repN || 0) + 1))); G.say(`The replicator hums. ${label}, on your belt.`, 'good'); return true;
  },
  terminal() { G.panels?.hide?.(); standUp(); terminalMenu(); },
  medScan() { const t = `Biobed: health ${Math.round(G.hp)} of ${G.maxHp}, stamina ${Math.round(G.stamina)} %.${G.hp < G.maxHp * 0.5 ? ' Treatment advised.' : ' No treatment needed.'}`; G.say(t, 'comp'); return t; },
  heal(n, msg) { if (G.hp >= G.maxHp) { G.say('Biobed: no injuries to treat.', 'comp'); return 0; } const was = G.hp; G.hp = Math.min(G.maxHp, G.hp + n); sound.heal?.(); G.say(`${msg} (+${Math.round(G.hp - was)} health)`, 'good'); updateHUD(); return G.hp - was; },
  lastMessage() { const m = G.comms?.bus.recent(1)[0]; return m ? `${m.from?.short || '?'}: ${String(m.text).slice(0, 38)}` : null; },
  internalScan(grain) {
    const n = G.ship?.decks || 5, by = []; let all = 0;
    for (let d = 1; d <= n; d++) { const k = G.sim ? G.sim.onDeck(d).length : 0; all += k; by.push(k); }
    const text = grain === 'fine' ? `Internal scan: ${all} crew aboard. ${by.map((k, i) => `Deck ${i + 1}: ${k}`).join(', ')}.` : `Internal scan (coarse): about ${Math.round(all / 5) * 5} life signs aboard.`;
    G.say(text, 'comp'); return text;
  },
};
// ---- away teams (js/away.js): the site's own 3D world while the team is out. The ship runs on without you (crew sim, duties), but no ship
// events start and no crew bodies are built; what you pick up goes to the transporter pad when you come back (space.hold)
const AWT = () => G.shipCore?.away || null;
function awayDeck(type) { const ds = G.shipDecks || [], i = ds.findIndex(s => s.data.rooms?.some(r => r.type === type)); return i >= 0 ? i : G.shipDeck; }   // the deck with the transporter room / shuttle bay
function standBeside(kind, type) {   // after loadDeck: step off a prop (the pad is solid) to a free tile beside it, else into its room, else the ladder well / lift
  const d = world.d, pr = d.props.find(p => p.kind === kind), w = d.ladderWell;
  const free = pr && [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [2, 0], [0, -2], [-2, 0]].map(([a, b]) => [pr.tx + a, pr.ty + b]).find(([x, y]) => !world.solid(x, y));
  const inRoom = !free && type && d.openTiles.find(([x, y]) => d.room[y]?.[x] === type && !world.solid(x, y));
  if (free) { const [cx, cz] = world.center(free[0], free[1]); P.x = cx; P.z = cz; P.yaw = Math.atan2(-(pr.tx - free[0]), -(pr.ty - free[1])) + Math.PI; }
  else if (inRoom) { const [cx, cz] = world.center(inRoom[0], inRoom[1]); P.x = cx; P.z = cz; }
  else if (w) { const [cx, cz] = world.center(w[0] + w[2], w[1] + w[3]); P.x = cx; P.z = cz; } else { P.x = world.liftPos.x; P.z = world.liftPos.z; }
}
function startAway(by) {
  const W = AWT(), C = G.shipCore, sp = C?.space; if (!W || !sp || G.phase !== 'play') return { ok: false, why: 'Not now.' };
  if (G.carry) { G.say(`Your hands are full (${G.carry.name}). [G] to put it down first.`, 'warn'); return { ok: false, why: 'Hands full.' }; }
  const team = W.pickTeam(G.roster, G.player), r = W.go(sp.focus, sp, C, team, by, G.time || 0); if (!r.ok) { G.say(r.why, 'warn'); return r; }
  G.panels?.hide?.(); standUp(); if (G.sites?.active) G.sites.cancel('left the ship'); clearJobGo(); G.phase = 'lift';
  const names = team.map(m => m.person.short).join(', '), who = `you${names ? `, ${names}` : ''}`;
  if (by === 'shuttle') { G.say(`Shuttle away to ${r.trip.name}: ${who}. Down in ${r.secs} seconds.`, 'comp'); sound.shuttle?.(true); fade(1, 900); later(() => loadSite(r.trip), r.secs * 1000); }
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
  const W = AWT(); if (!W || W.trip !== trip) { G.phase = 'play'; fade(0, 400); return; }
  const C = G.shipCore, p = C.space.poi(trip.poi), d = p && siteData(p, trip.kind); if (!d) { W.abandon(); G.phase = 'play'; fade(0, 400); G.say('Nowhere to set down.', 'warn'); return; }
  saveDeckState(); releaseCling(); clearRider(); if (trip.by === 'shuttle') sound.shuttle?.(false); else sound.beam?.('in');
  clearLevel(); decals.clear(); blood.clear(); sparks.clear(); steam.clear(); smoke.clear(); clearSplats();
  resetMover(P); rope.visible = hook.visible = false; G.haul?.dispose(); G.haul = null;
  d.visit = 1; d.flooded = false; d.loopRun = null; d.emptyRuns = null; G.fieldCache = null; G.liminal = null;
  W.placeFinds(findTiles(d, trip.finds.length));
  const S = SITES[trip.kind], site = { ...G.ship, ...(d.pal || S.pal), name: d.siteName };
  world = new World(d, site); giUse(world, TS, renderer); scene.add(world.group); world.setFancy(CFG.quality === 'high');
  if (trip.kind === 'caves' && LOOK.value > 0.5) caveSkin(world, d.pal || S.pal);   // rock in place of the ship's walls (js/caveskin.js)
  world.nearFn = (x, z, r) => Math.hypot(P.x - x, P.z - z) < r || ents.some(e => e.mesh && Math.hypot(e.x - x, e.z - z) < r);
  if (world.lift) world.lift.visible = false; if (world.liftLight) world.liftLight.visible = false;   // no tubelift on a planet
  scene.fog = new THREE.FogExp2(site.fog, site.fogD); G.fogBase = site.fogD; scene.background = new THREE.Color(site.fog);
  post?.setGradeFor(site, null, { instant: true, mode: G.mode }); hemi.color.set(site.light); hemi.groundColor.set(site.floor); lamp.color.set(site.light);
  const [sx, sy] = d.start; [P.x, P.z] = world.center(sx, sy);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => d.grid[sy + dy]?.[sx + dx] === 0), [dx, dy] = dirs[0] || [1, 0];
  P.yaw = Math.atan2(-dx, -dy); P.pitch = 0; P.vx = P.vz = 0; world.reveal(P.x, P.z, 3);
  const rnd = d.rnd || Math.random, add = (kind, x, z, mesh, extra = {}) => { mesh.position.x = x; mesh.position.z = z; scene.add(mesh); const e = { kind, mesh, x, z, t: rnd() * 6, ...extra }; ents.push(e); return e; };
  trip.finds.forEach((f, i) => { if (f.got) return; const [cx, cz] = world.center(f.tile[0], f.tile[1]); add('awayfind', cx, cz, makeItem('chip'), { idx: i }); });
  add('awayexit', P.x, P.z, awayMarker(trip.by));
  trip.team.forEach((m, i) => { const mesh = makeSurvivor(rnd, m.person) || makeCrew(0x2a5fb0); mesh.userData.rank = m.person.short; const e = add('awaymate', P.x + (i - 1) * 0.5, P.z + 0.3, mesh, { person: m.person, k: i }); e.mesh.rotation.y = P.yaw + Math.PI; });
  world.setLiftOpen(false); world.setAlert(false); world.setPower(!!trip.power); sound.setPower(!!trip.power);
  P.torch = !trip.power; torch.visible = P.torch; if (beamCone) beamCone.visible = P.torch && CFG.quality === 'high';
  G.blackout = 0; G.blackT = 1e9; G.distT = 1e9; G.lurchT = 1e9; G.repairT = 0; G.threats = []; G.mad = null; G.hints = { tube: 1 };
  G.away = { trip, data: d, trail: [[P.x, P.z]], label: S.name };
  $('decklbl').textContent = S.name.toUpperCase(); $('shipname').textContent = d.siteName;
  G.phase = 'play'; fade(0, 600); deckPrograms(); updateHUD();
  const n = trip.finds.length;
  G.say(`${trip.by === 'shuttle' ? 'Shuttle down' : 'You materialise'} on ${trip.name}. ${n ? `${n} find${n > 1 ? 's' : ''} to pick up.` : 'Nothing to find here.'} ${trip.by === 'shuttle' ? 'E at the shuttle to fly home.' : 'U beams you up.'}`, 'good');
}
function mateStep(e, dt, d, tr) {   // the team follows your trail, a few steps apart, and stops short of you
  const H = e.mesh.userData.human, tgt = tr[Math.max(0, tr.length - 1 - (e.k + 1) * 4)], dx = tgt[0] - e.x, dz = tgt[1] - e.z, dist = Math.hypot(dx, dz);
  let v = 0, a;
  if (dist > 0.15 && d > 1.4 + e.k * 0.6) { v = Math.min(dist * 2, d > 6 ? 3.4 : 1.4); const s = Math.min(dist, v * dt); e.x += dx / dist * s; e.z += dz / dist * s; a = Math.atan2(dx, dz); }
  else a = Math.atan2(P.x - e.x, P.z - e.z);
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
  return `${got} of ${T.finds.length} finds${T.by === 'shuttle' ? ' · back to the shuttle to leave' : ' · [U] beam up'}`;
}
function awayInteract() {
  const T = AWT()?.trip; if (!T || G.phase !== 'play') return;
  if (awayExitNear()) { endAway(); return; }
  const left = AWT().left(); G.say(`${left ? `${left} find${left > 1 ? 's' : ''} left here.` : 'Nothing left here.'} ${T.by === 'shuttle' ? 'Walk back to the shuttle to leave.' : 'U beams you up.'}`, 'comp');
}
function endAway() {
  const W = AWT(), C = G.shipCore; if (!W?.trip || !G.away || G.phase !== 'play') return false;
  const r = W.back(C.space, C, G.time || 0); if (!r.ok) { G.say(r.why, 'warn'); return false; }
  G.phase = 'lift'; const shuttle = r.by === 'shuttle';
  if (shuttle) { G.say(`Shuttle lifting off from ${r.name}.`, 'comp'); sound.shuttle?.(true); fade(1, 900); } else { G.say('Energize.', 'comp'); sound.beam?.('out'); flash('#9cf', 0.5); fade(1, 400); }
  later(() => homeFrom(r), shuttle ? r.secs * 1000 : 600); saveShip(); return true;
}
function homeFrom(r) {
  G.away = null; const shuttle = r.by === 'shuttle'; if (shuttle) sound.shuttle?.(false); else sound.beam?.('in');
  P.torch = false; torch.visible = false; if (beamCone) beamCone.visible = false;
  loadDeck(awayDeck(shuttle ? 'shuttlebay' : 'transporter') + 1); deckPrograms(); standBeside(shuttle ? 'shuttle' : 'pad', shuttle ? 'shuttlebay' : 'transporter');
  P.vx = P.vz = 0; P.pitch = 0; G.phase = 'play'; fade(0, 500);
  const n = r.items.length; G.say(`Back aboard${shuttle ? ' in the shuttle bay' : ''}. ${n ? `${n} find${n > 1 ? 's' : ''} on the transporter pad: ${r.items.join(', ')}.` : 'Nothing brought back.'}`, 'good');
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
  { const red = C.alert.level === 'red' ? 1 : 0; if (world.alertTarget !== red && !wasChased) world.setAlert(red); }   // red alert: the deck's lights go red (js/world.js)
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
  if (G.testMode) return; clearTimeout(shipSaveT); shipSaveT = setTimeout(saveShip, 400);
}
function saveShip() { if (!G.shipCore || G.testMode) return; SAVE.setShip({ core: G.shipCore.persist(), space: G.shipCore.space?.toJSON(), research: G.shipCore.research?.toJSON(), events: G.shipCore.events?.toJSON(), away: G.shipCore.away?.toJSON(), traffic: G.shipCore.traffic?.toJSON(), voyage: voyageJSON() }, G.ship?.hull); }   // the sector, the scans and the pad's finds are kept between shifts too
function shipCarryOver() {   // a new shift: the reactor, coolant valve and breakers are as the last watch left them
  const C = G.shipCore; if (!C || G.testMode) return; const sv = SAVE.ship(G.ship?.hull); if (!sv?.core) return; C.loadPersist(sv.core); if (sv.space) C.space?.load(sv.space); if (sv.research) C.research?.load(sv.research, C.space); if (sv.events) C.events?.load(sv.events); if (sv.away) C.away?.load(sv.away); if (sv.traffic) C.traffic?.load(sv.traffic); C.traffic?.sync(C.space);
  const open = Object.entries(C.breakers).filter(([, v]) => !v).length, r = C.reactor;
  if (open || r.setting < 1 || Math.abs(r.coolant - 0.7) > 0.01) later(() => G.say(`Engineering log: reactor ${Math.round(r.setting * 100)} %, coolant valve ${Math.round(r.coolant * 100)} %${open ? `, ${open} breaker${open > 1 ? 's' : ''} open` : ''}.`, 'comp'), 4000);
}
function onShipEvent(ev) {
  if (ev.type === 'repair' && !ev.npc) G.phases?.onRepair(ev.id);   // crew patches (js/repair.js) call onRepair(sys, { npc: true }) themselves
  if (ev.quiet || !world || G.phase !== 'play') return;
  G.fx = shipFx();
  const r = repairPts.find(r => r.sys === ev.id);
  if (ev.type === 'fault') {
    G.director?.bump(ev.cascade ? 0.12 : 0.08, 'fault ' + ev.id);
    if (!NOM() && !ev.cascade && G.director?.phase !== 'peak' && Math.random() < 0.55) spawnRepairer(ev.id);   // madness mode only; Systems Nominal: G.repair (js/repair.js)
    const dist = r ? Math.round(Math.hypot(r.x - P.x, r.z - P.z)) : null;
    if (G.fx.comms < 2 || ev.id === 'comms') G.say(garble(`Computer: ${ev.name} ${ev.status === 'offline' ? 'OFFLINE' : 'failing'} — ${ev.part}.`) + (r ? ` Repair at ${r.where}${dist != null ? ` (${dist} m)` : ''}.` : ''), 'warn');
    sound.zap(); sound.chirp(); P.shake = Math.max(P.shake, 0.15);
    if (r) for (let i = 0; i < 30; i++) sparks.add(r.x, r.y, r.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, SPARK, 0.6);
    if (ev.id === 'eps' || ev.id === 'reactor') { G.blackT = Math.min(G.blackT, 0.5); sound.powerDown(); }
    if (ev.id === 'emh' && ev.status === 'offline') for (const e of ents) if (e.kind === 'emh') e.mesh.visible = false;
  } else if (ev.type === 'repair') {
    G.say(ev.npc ? `${ev.name} patched by the crew (${Math.round(ev.hp * 100)}%).` : `${ev.name} restored.`, 'good'); if (ev.id === 'reactor' || ev.id === 'eps') sound.powerUp(); else sound.ding();
    if (ev.id === 'emh') for (const e of ents) if (e.kind === 'emh') e.mesh.visible = true;
  }
  updateFaultHud();
}
function updateShipSystems(dt, tension) {
  const S = SHIP(); if (!worldPaused()) { S.tick(dt, { deckTime: G.deckTime, tension, deck: G.deck }); G.shipCore?.tick(dt, G.comms?.alerts?.condition()); } bridgeTick(dt); G.fx = shipFx();
  const t = performance.now() / 1000;
  // repair: hold E at a faulted point. Noisy — whatever is hunting you will hear it.
  const rp = nearestRepair();
  if (rp && keys.KeyE && !(P.clung > 0) && P.grounded) {
    G.repairT += dt; noiseNow = Math.max(noiseNow, 9); G.repair?.assist(rp.sys, dt);   // a crew member already working it: your hands add speed to theirs
    G.repSparkT = (G.repSparkT || 0) - dt; if (G.repSparkT <= 0) { G.repSparkT = 0.35; for (let i = 0; i < 6; i++) sparks.add(rp.x, rp.y, rp.z, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, SPARK, 0.4); sound.zap(); }
    if (G.repairT >= repairTime(rp)) { G.repairT = 0; S.repair(rp.sys); }
  } else G.repairT = rp ? Math.max(0, G.repairT - dt * 0.3) : 0;
  $('repbar').style.opacity = G.repairT > 0 && rp ? 1 : 0; if (rp) $('repbar').firstElementChild.style.width = Math.min(100, G.repairT / repairTime(rp) * 100) + '%';
  // faulted hardware sparks, steams and blinks
  for (const r of repairPts) {
    const st = S.status(r.sys); if (r.lamp) setLamp(r.lamp, st, t);
    if (r.door) { const want = (rp === r && G.repairT > 0) || G.repair?.workingOn(r.sys) ? 1 : 0; if (want || r.open > 0.001) { r.open += (want - r.open) * Math.min(1, dt * 3); setJunctionDoor(r, r.open); } }   // the junction door opens while someone works at it (docs/propart-integration.md request 2)
    if (!r.lamp) { r.obj.visible = st !== 'nominal'; r.obj.rotation.y = t * 2; r.obj.material.color.set(G.repair?.workingOn(r.sys) && Math.sin(t * 6) > 0 ? 0x40e0ff : st === 'offline' ? 0xff3020 : 0xffa020); }   // cyan blink: being worked
    if (st === 'nominal') continue;
    r.fxT = (r.fxT || Math.random() * 2) - dt;
    if (r.fxT <= 0) { r.fxT = (st === 'offline' ? 1.2 : 2.8) + Math.random() * 2; const d = Math.hypot(r.x - P.x, r.z - P.z); if (d < 24) { const ox = r.px !== undefined ? r.px : r.x, oz = r.pz !== undefined ? r.pz : r.z; for (let i = 0; i < 10; i++) sparks.add(ox, r.y, oz, (Math.random() - 0.5) * 2.5, 0.5 + Math.random() * 2, (Math.random() - 0.5) * 2.5, SPARK, 0.5); if (d < 12) sound.zap(); } }
  }
  // coolant: steam from the junction (degraded) and scalding corridor vents (offline)
  if (G.fx.steam) {
    const cr = repairPts.find(r => r.sys === 'coolant');
    for (const v of [...(cr ? [{ x: cr.x, z: cr.z, t: 0 }] : []), ...(G.fx.steam > 1 ? G.vents : [])]) { if (Math.hypot(v.x - P.x, v.z - P.z) < 20 && Math.random() < dt * 14) steam.add(v.x, 0.3, v.z, (Math.random() - 0.5) * 0.4, 1.4 + Math.random(), (Math.random() - 0.5) * 0.4, STEAM, 2.2); }
    if (G.fx.steam > 1) for (const v of G.vents) if (Math.hypot(v.x - P.x, v.z - P.z) < 0.9 && G.phase === 'play') { G.hp -= 9 * dt; P.shake = Math.max(P.shake, 0.1); if (Math.random() < dt * 3) { flash('#fff', 0.15); G.say('Scalding steam!', 'warn'); } if (G.hp <= 0) return die({ name: 'Scalding steam', roar: 0 }, 'Boiled alive in a coolant leak. The plumbers were the real heroes.'); }
  }
  // gravity
  P.gMul = G.fx.gravity;
  // life support: thin air, then suffocation
  if (G.fx.suffocate && G.phase === 'play') { G.hp -= G.fx.suffocate * dt; G.co2T = (G.co2T || 0) - dt; if (G.co2T <= 0) { G.co2T = 9; sound.breath(0.16); G.say('CO₂ levels critical — repair life support!', 'warn'); } updateHUD(); if (G.hp <= 0) return die({ name: 'Suffocation', roar: 0 }, 'The air ran out before the hostiles did.'); }
  // helm: the deck lurches; dampers decide how hard
  if (G.fx.lurchEvery) { G.lurchT -= dt; if (G.lurchT <= 0) { G.lurchT = G.fx.lurchEvery * (0.6 + Math.random() * 0.8); const a = Math.random() * 6.28, k = 3.2 * G.fx.lurchMul; P.kbx += Math.cos(a) * k; P.kbz += Math.sin(a) * k; P.shake = Math.max(P.shake, 0.35 * G.fx.lurchMul); sound.clang(0.3); sound.thud(0.35); noiseNow = Math.max(noiseNow, 6); if (G.fx.lurchHurts) { G.hp -= 4; flash('#c00', 0.25); } G.say('The deck lurches violently.', 'warn'); } }
  statusT -= dt; if (statusOpen && statusT <= 0) { statusT = 0.5; renderStatus(); }
  G.faultHudT = (G.faultHudT || 0) - dt; if (G.faultHudT <= 0) { G.faultHudT = 0.5; updateFaultHud(); }
}
function updateFaultHud() {
  if (!G.shipState || !world) return;
  const rows = G.shipState.faulted().map(s => { const st = G.shipState.status(s.id), r = repairPts.find(r => r.sys === s.id), d = r ? Math.round(Math.hypot(r.x - P.x, r.z - P.z)) : null; return `<div class="${st}">⚠ ${s.name.toUpperCase()} ${st === 'offline' ? 'OFFLINE' : 'DEGRADED'}${d != null ? ` · ${d} m` : ''}${G.repair?.hudNote(s.id) ? ` · ${G.repair.hudNote(s.id)}` : ''}</div>`; });
  $('faults').innerHTML = rows.join('');
}
function showStatus(on) { statusOpen = on; $('shipstatus').style.display = on ? 'block' : 'none'; if (on) renderStatus(); }
function renderStatus() {
  if (NOM() && G.nav?.renderStatus($('shipstatus'))) return;   // systems schematic (js/schematic.js)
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
const deckNotes = (i) => NOTABLE.filter(t => G.plan?.[t]?.some(r => r.deck === i)).map(t => NOTE_LABEL[t] || ROOMS[t].label);
const deckZone = (i) => zoneOfDeck(G.ship, i).label;
const inCarTile = () => { const c = world?.car; if (!c) return false; const [tx, ty] = world.tile(P.x, P.z); return tx === c.tx && ty === c.ty && P.y < 0.5; };
function renderLiftPanel() {
  const L = G.lift, D = G.ship.decks, ride = L.state === 'ride';
  $('liftsub').textContent = `${G.ship.name} · ${G.ship.reg}`;
  $('liftbig').textContent = ride ? `${L.to > L.from ? '▼' : '▲'} DECK ${String(L.disp + 1).padStart(2, '0')}` : '';
  $('liftfoot').textContent = ride ? `Riding to Deck ${L.to + 1} — ${deckName(G.ship, L.to)}` : 'Press 1–' + D + ' or click a deck · Esc to step out';
  const pinDeck = !ride && NOM() ? G.nav?.rideTarget?.() : null;   // the pinned destination's deck is marked (and Enter picks it)
  $('liftrows').innerHTML = Array.from({ length: D }, (_, i) => { const nt = deckNotes(i); return `<div class="lr${!ride && i === G.shipDeck ? ' cur' : ''}${pinDeck === i ? ' pinned' : ''}${ride && i === L.to ? ' dest' : ''}${ride && i === L.disp ? ' here' : ''}" data-i="${i}"><i>${i + 1}</i><b>Deck ${i + 1} — ${deckName(G.ship, i)} </b><span>${nt.length ? '· ' + nt.join(' · ') : ''}</span><u class="bds">${deckBadges(i)}</u></div>`; }).join('');
  $('liftui').className = 'show' + (ride ? ' ride' : '');
}
$('liftrows').onclick = (e) => { const r = e.target.closest('.lr'); if (r && G.phase === 'select') chooseDeck(+r.dataset.i); };
function openLiftPanel() {
  if (!world?.car || G.phase !== 'play') return;
  if (G.fx.liftLocked) { sound.denied(); G.say('Tubelift controller OFFLINE — repair it at the lift controls (hold E)', 'warn'); return; }
  G.phase = 'select'; G.lift.state = 'select'; world.setLiftOpen(false, true); sound.clang(0.2); sound.thud(0.3);
  P.vx = P.vz = 0; P.kbx = P.kbz = 0; $('prompt').textContent = ''; renderLiftPanel(); document.exitPointerLock?.();
}
function closeLiftPanel() {
  if (G.phase !== 'select') return;
  $('liftui').className = ''; G.lift.state = 'idle'; G.lift.armed = false; world.setLiftOpen(true); G.phase = 'play'; requestLock();
}
function chooseDeck(i) {
  const L = G.lift; if (G.phase !== 'select' || !(i >= 0 && i < G.ship.decks)) return;
  if (i === G.shipDeck) { G.say(`You are already on Deck ${i + 1}.`, 'comp'); closeLiftPanel(); return; }
  if (G.fx.liftLocked) { sound.denied(); G.say('Tubelift controller OFFLINE — the car will not move.', 'warn'); return; }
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
  const zone = deckZone(G.shipDeck), pool = G.roster.people.filter(p => p !== G.player && p.billet !== 'co' && !['dead', 'crazed'].includes(p.status)), local = pool.filter(p => DEPT[p.dept].zone === zone);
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
    if (T.has('lift:small-talk') && rnd() < 0.8) r.events.push({ t: 1.2 + delay, fn: () => { r.h?.has('idle_talking') && r.h.play('idle_talking'); speak(person, voiceBark(person, 'smalltalk')); } });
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

// ---------------- space madness ----------------
// One crew member at a time loses their mind, lowest rank first. They hunt the deck's other crew before you. Kill them
// and, shortly after, someone else on the deck starts screaming.
function npcFor(person, rnd = Math.random) { person.uniform = person.uniform || G.roster.uniformOf(person); const m = makeSurvivor(rnd, person) || makeCrew(person.uniform); dressCrew(m, person); m.userData.rank = person.short; return m; }
function startDeckMadness(data, n, rnd) {
  G.mad = { t: n === 1 ? 1e9 : 16 + rnd() * 14, pending: null };
  if (n !== 1) return;
  // the opener: the lowest-ranked redshirt, standing a few corridors from where you start, in plain view
  const person = nextMadness(G.roster, rnd, 'operations'); if (!person) return;
  const t = data.pickTile(([x, y]) => { const d = data.dist[x + y * data.W]; return d >= 3 && d <= 6 && !world.isTube(x, y); }) || data.pickTile(() => true); if (!t) return;
  person.status = 'seen'; const [cx, cz] = world.center(t[0], t[1]); const m = npcFor(person, rnd); m.position.set(cx, 0, cz); scene.add(m);
  const e = { kind: 'crew', mesh: m, x: cx, z: cz, t: 0, used: false, person, opener: true, openT: 16 }; ents.push(e); G.mad.pending = e;
}
function nextMadVictim() {
  const person = nextMadness(G.roster); if (!person) return;
  let e = ents.find(e => e.kind === 'crew' && e.person === person && !e.fake);
  if (!e) {   // they are somewhere else on this deck, out of sight
    const W = world.W, d = world.d, cand = d.openTiles.filter(([x, y]) => d.grid[y][x] === 0 && !world.isTube(x, y) && Math.hypot((x + 0.5) * TS - P.x, (y + 0.5) * TS - P.z) > 16 && !world.los((x + 0.5) * TS, (y + 0.5) * TS, P.x, P.z));
    const t = cand.length ? cand[Math.floor(Math.random() * cand.length)] : d.gornSpawn; const [cx, cz] = world.center(t[0], t[1]);
    person.status = 'seen'; const m = npcFor(person); m.position.set(cx, 0, cz); scene.add(m); e = { kind: 'crew', mesh: m, x: cx, z: cz, t: 0, used: true, person }; ents.push(e);
  }
  beginTurn(e);
}
function beginTurn(e) {
  G.director?.bump(0.2, 'someone turned');
  e.turning = 2.6; e.used = true; G.mad.pending = e; const H = e.mesh.userData.human, d = Math.hypot(e.x - P.x, e.z - P.z);
  if (H) { H.standing = false; H.play('hit_head', { loop: false, fade: 0.1 }); H.face({ JawDrop: 1, NoseWrinkler: 1, LeftBrowDown: 1, RightBrowDown: 1, UpperLipUp: 1 }); }
  sound.at(e.x, e.z, () => sound.shriek(Math.max(0.06, 0.35 - d * 0.008))); caption('scream', e.x, e.z); if (d < 9) P.shake = Math.max(P.shake, 0.25);
  const who = `${e.person.short}, ${e.person.title}`;
  if (d < 14 && world.los(e.x, e.z, P.x, P.z)) G.say(`${who} clutches their head and starts to laugh…`, 'warn');
  else if (G.fx.comms < 2) G.say(garble(`Computer: Medical emergency — ${who}. Crew are advised to keep clear.`), 'warn');
  else G.say('Somewhere on this deck, someone starts screaming. Then laughing.', 'warn');
}
function turnStep(e, dt, d) {
  const H = e.mesh.userData.human; e.turning -= dt;
  e.mesh.rotation.y += (Math.random() - 0.5) * 0.25; if (H) { H.face({ JawDrop: 0.6 + Math.random() * 0.4 }); if (d < 30) H.update(dt); }
  if (e.turning > 0) return;
  const p = e.person, en = makeEnemy('crazed', world, world.tile(e.x, e.z), G.deck, 0, scene, sound, { human: { uniform: p.uniform, rank: p.rank, kind: p.body, person: p }, cfg: { name: `${p.short} (space madness)`, spawnMsg: '' } });
  en.mad = true; en.person = p; en.hp = 2; en.x = e.x; en.z = e.z; en.yaw = e.mesh.rotation.y; en.state = S.PATROL; en.mesh.visible = true; en.place(); gorns.push(en);
  p.status = 'crazed'; scene.remove(e.mesh); ents.splice(ents.indexOf(e), 1); G.mad.pending = null;
}
function updateMadness(dt) {
  const M = G.mad; if (!M || !world || G.phase !== 'play') return;
  const op = M.pending; if (op && op.opener && op.turning === undefined) { op.openT -= dt; if (op.openT <= 0 || Math.hypot(op.x - P.x, op.z - P.z) < 6.5) beginTurn(op); return; }
  if (M.pending || gorns.some(g => g.mad && !g.dead)) return;
  if (!G.director?.relaxing) M.t -= dt;   // the director's breather holds the next turn back
  if (M.t <= 0) { M.t = 1e9; nextMadVictim(); }
}
G.preyFor = (h) => { let best = null, bd = 1e9; for (const e of ents) { if (e.kind !== 'crew' || e.fake || e.turning !== undefined || e.dying) continue; const d = Math.hypot(e.x - h.x, e.z - h.z); if (d < bd) { bd = d; best = e; } } if (best && !best.id) best.id = Math.random(); return best; };
G.killNpc = (e, by) => {
  e.dying = true; const d = Math.hypot(e.x - P.x, e.z - P.z), p = e.person;
  bloodBurst(e.x, 1.2, e.z, 70, 3); decals.floor('blood0', e.x, e.z, 1.8, 1); sound.at(e.x, e.z, () => sound.squelch());
  if (d < 40) { sound.at(e.x, e.z, () => sound.shriek(Math.max(0.04, 0.32 - d * 0.008))); caption('scream', e.x, e.z); G.director?.bump(d < 20 ? 0.25 : 0.12, 'crew killed'); }
  if (d < 20 && world.los(e.x, e.z, P.x, P.z)) G.say(`${by.person ? by.person.short : 'The madman'} tears into ${p ? p.short : 'a crewman'}!`, 'warn');
  else if (d < 40) G.say('A scream, somewhere close. Then nothing.', 'warn');
  scene.remove(e.mesh); ents.splice(ents.indexOf(e), 1);   // game time, not wall time: no timers here
  const m = p ? makeCorpse(Math.random, p) : makeCrew(0xb02a20, true); if (m) { m.position.set(e.x, 0, e.z); m.rotation.y = Math.random() * 6.28; scene.add(m); ents.push({ kind: 'body', mesh: m, x: e.x, z: e.z, t: 0, used: false, person: p }); } if (p) p.status = 'corpse';
};
function killMad(e) {
  e.dead = true; e.mesh.visible = false; scene.remove(e.mesh); G.kills++; const p = e.person;
  bloodBurst(e.x, 1.2, e.z, 60, 3); decals.floor('blood1', e.x, e.z, 1.6, 1); sound.squelch(); flash('#fa5', 0.25);
  const m = makeCorpse(Math.random, p); if (m) { m.position.set(e.x, 0, e.z); scene.add(m); ents.push({ kind: 'body', mesh: m, x: e.x, z: e.z, t: 0, used: false, person: p }); }
  p.status = 'dead'; G.say(`${p.short} goes still. The madness isn't over — it never stops at one.`, 'good');
  G.mad.t = 12 + Math.random() * 8;
}

// ---------------- pacing director ----------------
function updateDirector(dt, tension) {
  const D = G.director; if (!D || G.phase !== 'play') return;
  const live = gorns.filter(g => !g.dead);
  const madAlive = live.some(g => g.mad);
  const act = D.update(dt, { tension, deckTime: G.deckTime, faults: G.shipState.faulted().length, dormant: live.filter(g => g.state === S.DORMANT && !g.mad && g.kind !== 'clinger').length, active: live.filter(g => g.active && g.kind !== 'clinger').length, madPending: G.mad && !G.mad.pending && !madAlive ? G.mad.t : Infinity });
  if (act === 'fault') G.shipState.randomFault({ deckTime: G.deckTime }, live.some(g => g.active && g.kind !== 'clinger') ? ['eps', 'lighting', 'reactor', 'comms', 'computer'] : null);
  else if (act === 'blackout') G.blackT = Math.min(G.blackT, 0.1);
  else if (act === 'wake') { const g = live.filter(g => g.state === S.DORMANT && !g.mad && g.kind !== 'clinger').sort((a, b) => a.delay - b.delay)[0]; if (g) g.delay = Math.min(g.delay, 2); }
  else if (act === 'madness') G.mad.t = Math.min(G.mad.t, 2.5);
  else if (act === 'nudge') {   // something "hears" you: it starts working its way toward your area
    const g = live.filter(g => g.active && g.kind !== 'clinger').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
    if (g?.kind === 'phantom') g.relocate(P, 9, 13);
    else if (g && g.state !== S.CHASE && g.state !== S.STUNNED) { const [tx, ty] = world.tile(P.x + (Math.random() - 0.5) * 8, P.z + (Math.random() - 0.5) * 8); if (world.grid[ty]?.[tx] === 0) g.setTarget(tx, ty); else g.setTarget(...world.tile(P.x, P.z)); g.state = S.INVESTIGATE; g.timer = 12; sound.distant('steps'); }
  }
  if (dirDbg) { const el = $('dirdbg'); el.style.display = 'block'; el.textContent = `DIRECTOR ${D.phase.toUpperCase()} ${D.phase !== 'build' ? D.phaseT.toFixed(0) + 's' : 'next ' + D.gap.toFixed(0) + 's'}\nintensity ${'█'.repeat(Math.round(D.intensity * 20)).padEnd(20, '·')} ${D.intensity.toFixed(2)} / target ${D.target.toFixed(2)}\ntension ${tension.toFixed(2)} · faults ${G.shipState.faulted().length} · madness ${madAlive ? 'ACTIVE' : G.mad?.pending ? 'turning' : (G.mad?.t < 1e8 ? G.mad.t.toFixed(0) + 's' : '—')}\n${D.log.join('\n')}`; }
}
let dirDbg = false;
addEventListener('keydown', (e) => { if (e.code === 'F3') { e.preventDefault(); dirDbg = !dirDbg; if (!dirDbg) $('dirdbg').style.display = 'none'; } });

// crew who turn out to fix a fault: slow, and the madman's favourite target
function spawnRepairer(id) {
  const pt = repairPts.find(r => r.sys === id); if (!pt || ents.some(e => e.repairing?.sys === id)) return;
  const pool = G.roster.people.filter(p => p.dept === SYS[id].dept && p.status === 'unknown'); if (!pool.length) return;
  const person = pool[Math.floor(Math.random() * pool.length)];
  let x, z, face;
  if (!pt.main) { x = pt.x; z = pt.z; face = Math.atan2(pt.px - x, pt.pz - z); }
  else {
    const tt = pt.tx !== undefined ? [pt.tx, pt.ty] : world.d.exit; const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => world.grid[tt[1] + b]?.[tt[0] + a] === 0); if (!nb) return;
    [x, z] = world.center(tt[0] + nb[0], tt[1] + nb[1]); const [cx, cz] = world.center(tt[0], tt[1]); x += (cx - x) * 0.25; z += (cz - z) * 0.25; face = Math.atan2(cx - x, cz - z);
  }
  person.status = 'seen'; const m = npcFor(person); m.position.set(x, 0, z); m.rotation.y = face; scene.add(m);
  const H = m.userData.human; if (H) { H.standing = false; H.play(pt.main ? 'interact' : 'fixing_kneeling', { fade: 0 }); }
  ents.push({ kind: 'crew', mesh: m, x, z, t: 0, used: false, person, repairing: { sys: id, t: 0, need: 35 + Math.random() * 20 } });
  if (G.fx.comms < 2) G.say(garble(`Computer: ${person.short}, ${person.title}, responding to ${SYS[id].name}.`), 'comp');
}
function repairerStep(e, dt, d) {
  const R = e.repairing, H = e.mesh.userData.human;
  if (G.shipState.status(R.sys) === 'nominal') { e.repairing = null; if (H) { H.play('idle'); H.standing = true; } return; }
  R.t += dt; if (Math.random() < dt * 2 && d < 24) { for (let i = 0; i < 5; i++) sparks.add(e.x + Math.sin(e.mesh.rotation.y) * 0.5, 0.6 + Math.random() * 0.6, e.z + Math.cos(e.mesh.rotation.y) * 0.5, (Math.random() - 0.5) * 2, Math.random() * 2, (Math.random() - 0.5) * 2, SPARK, 0.4); }
  if (R.t >= R.need) { G.shipState.repair(R.sys); G.say(`${e.person.short} got ${SYS[R.sys].name} back online.`, 'good'); e.person.status = 'alive'; e.repairing = null; if (H) { H.play('idle'); H.standing = true; } }
}

function dyingStep(dt, t) {
  G.dyingT += dt; world.update(dt, t); blood.update(dt); sparks.update(dt); steam.update(dt);
  const k = Math.min(1, G.dyingT / 1.3);
  camera.position.set(P.x, 1.65 - 1.4 * k * k, P.z);
  camera.rotation.order = 'YXZ'; camera.rotation.set(P.pitch + 0.6 * k, P.yaw, k * 1.3);
  for (const g of gorns) if (g.active) { g.mesh.rotation.y = Math.atan2(P.x - g.x, P.z - g.z); }
}
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(), raw = now - lastT;
  if (!TEST_MODE && !G.manual && raw < 12) return;   // frame cap ~60-70 fps: 120/144/240 Hz displays drew 2-4x the frames (heat, fans) for no gameplay gain
  const dt = Math.min(0.05, raw / 1000); lastT = now;
  if (G.manual) return;   // test clock (tools/test.mjs): nothing runs on the wall clock (world, UI frame incl. portrait warm-up, drawing); tests drive __game.step / advance / menus.frame / renderOnce
  elapsed += dt; tickWorld(dt, elapsed); G.menus?.frame(dt); G.pad?.tick(dt); G.jobgame?.tick(dt);   // UI: wheel hold, gamepad, name tags, portraits, belt (runs while the world is paused)
  if (G.talk?.active && G.phase !== 'talk') G.talk.abort();   // death / lift / end of watch took over mid-conversation: restore camera + speaker at once
  // auto-downgrade if the machine struggles
  { const lv = gov.tick(raw, G.phase === 'play'); if (lv >= 0) { const L = LEVELS[lv]; if (L.quality !== CFG.quality) { setQuality(L.quality, true); if (L.quality === 'low') G.say('Performance mode enabled (change in pause menu)', 'comp'); } else { applyPerf(); if (CFG.quality === 'high' && !TEST_MODE) G.talk?.warmDof?.(); } } }   /* a new render scale re-creates the post buffers (talk DoF: js/talk.js warmDof) */   // js/perfgov.js: steps down / recovers with hysteresis
  if (G.phase !== 'loading' && !Loading.visible && !titleUp()) render(dt, elapsed);   // the loading overlay (boot and boarding) is opaque: do not spend the GPU drawing behind it (at boot that drawing starved the asset decode and uniform prewarm: ~11 s of a 19 s headless boot)
}
function tickWorld(dt, t) {   // what one frame does to the world, by phase (frame() and the test clock's advance())
  G.panels?.frame(dt, G.phase); if (G.stowUI?.open && G.phase !== 'play') G.stowUI.hide();
  if (G.phase === 'play' && world) step(dt, t);
  else if ((G.phase === 'ride' || G.phase === 'select') && world) liftStep(dt, t);
  else if (G.phase === 'dying' && world) dyingStep(dt, t);
  else if (G.phase === 'talk' && world) G.talk.step(dt, t);   // conversation close-up: only the speaker, the camera and the talk UI run (js/talk.js)
  else if (world) { world.update(dt, t); dust.update(dt, P.x, P.z, camera, P.torch); }
}
let titleEl = null; const titleUp = () => (titleEl || (titleEl = $('title')))?.classList.contains('show');   // the title screen is opaque (#title background #04060b): no drawing behind it either
const renderStats = { n: 0, ms: 0 };   // frames drawn and main-thread ms spent submitting them (tools/loadtime.mjs)
function render(dt, t) {
  if (perfWorld !== world) applyPerf();
  const t0 = performance.now(); cullCrowd(ents, camera, P.x, P.z, G.phase === 'talk' || !!G.talk?.active, G.phase === 'play' ? world : null); try { render1(dt, t); } finally { uncullCrowd(); renderStats.n++; renderStats.ms += performance.now() - t0; }
}
function render1(dt, t) {
  if (G.pilot?.active) { if (G.phase === 'play' && G.seat?.pid === 'helm') return G.pilot.render(dt); G.pilot.close(); }   // the outside view draws instead of the deck
  if (CFG.quality === 'high') {
    const danger = parseFloat($('danger').style.opacity) || 0;
    if (world && ship && G.phase !== 'talk') post.gradeAt(world, P.x, P.z, ship, { mode: G.mode });   // js/fx.js GRADES: hull class + room type (0.8 s blend, room looked up <= 4x/s)
    post.render(dt, t, Math.min(1, danger), Math.max(0, invuln - 0.5) * 1.2 + Math.max(0, (G.glitchT || 0)) * 0.5 + (G.phase === 'dying' ? Math.min(1, G.dyingT / 1.5) * 0.6 : 0));
  } else if (CFG.look !== 'classic') (lowInk || (lowInk = new LowInk(renderer))).render(scene, camera, { scene: vmScene, camera: vmCam });   // Low + cel look: ink on props and walls too (js/fx.js LowInk)
  else { renderer.render(scene, camera); renderer.autoClear = false; renderer.clearDepth(); renderer.render(vmScene, vmCam); renderer.autoClear = true; }
}
// test clock: advance(dt) = one frame of game time without drawing (step / liftStep / dyingStep / talk / idle world as frame() picks), plus the game timers now due
function advance(dt = 1 / 30, t) {   // t: the caller's own clock (tests pass the t they give step()); default the frame clock
  scene.updateMatrixWorld(); elapsed += dt; tickWorld(dt, t ?? elapsed);
  if (G.talk?.active && G.phase !== 'talk') G.talk.abort();
  runTimers(dt);
}
function runTimers(dt) { manT += dt; for (let i = 0; i < timers.length; i++) if (timers[i].at <= manT) { const { fn } = timers.splice(i--, 1)[0]; fn(); } }   // game timers due under the test clock

// expose for debugging/tests
let warmed = null;   // duty-clothes prewarm (js/actors.js prewarmOutfits): tests await __game.warmed so no idle job lands mid-section
// Boot: models, textures, lighting, crew data and the uniform prewarm, with a real progress bar on the loading screen (js/loading.js); the title only appears once all of it is done.
const BOOT_W = { models: MODEL_FILES.length, tex: PBR_SETS.length, env: 3, small: 4, warm: 4 }, BOOT_TOTAL = Object.values(BOOT_W).reduce((a, b) => a + b, 0); let bootDone = 0;
// performance marks for tools/loadtime.mjs (boot / boarding phase breakdown); cheap, no-op where the User Timing API is missing
function mark(name) { try { performance.mark(name); } catch { /* old browsers */ } }
const bump = (n, label) => { bootDone += n; Loading.set(bootDone / BOOT_TOTAL, label); };
const ready = (async () => {
  Loading.show('Powering up', "The ship's systems are coming online"); Loading.set(0.01, 'Starting…');
  mark('boot:start');
  const small = Promise.all([loadPersonas(), loadItems(), loadCommsData(), loadDuties()]).then(() => { mark('boot:small'); bump(BOOT_W.small, 'Crew files read'); });
  const models = loadModels(undefined, () => bump(1, 'Loading models…')).then(() => mark('boot:models'));
  const envP = loadEnv(renderer, 'lobby').then((e) => { mark('boot:env'); bump(BOOT_W.env, 'Lighting the lobby…'); return e; });
  const tex = loadTextures(undefined, () => bump(1, 'Loading textures…')).then(() => mark('boot:tex'));
  const [, , env] = await Promise.all([small, models, envP, tex]); mark('boot:assets');
  scene.environment = env || roomEnvFallback(); if (!env) console.warn('lobby.exr did not load: RoomEnvironment fallback'); buildViewmodel();
  // the uniform prewarm (~0.4 s of CPU in small steps) runs behind the title screen instead of before it: the title is opaque and draws nothing, so the steps
  // land while the player reads it, and Begin waits for whatever is left (startRun). Tests await __game.warmed themselves.
  try { bakeKinds(); } catch (e) { console.warn('bakeKinds', e.message); } mark('boot:bake');   // per-body-kind face / hair / cloth / eye bakes on the boot screen, not in boarding (js/humans.js bakeKinds)
  warmed = prewarmOutfits(undefined, TEST_MODE ? {} : { eager: true }); warmed.then(() => mark('boot:warm'));
  bump(BOOT_W.warm, 'Ready'); const b = $('begin'); b.disabled = false; b.textContent = 'Begin shift';
  Loading.hide(TEST_MODE); mark('boot:title');
})();
$('begin').disabled = true; $('begin').textContent = 'Loading assets…';
window.__game = { ready, outfitStats, renderStats, SAVE, recordRun, titleBoard, gov, get cullStats() { return cullStatsRef; }, lodCfg, lodStats, lodsSettled, get jobgame() { return G.jobgame; }, get sites() { return G.sites; }, startJob, goJob, atJob, jobFor, dutyHere, enterHide, exitHide, get hands() { return hands; }, get warmed() { return ready.then(() => warmed); }, CFG, setQuality, decals, blood, sparks, post, die, G, P, get world() { return world; }, get director() { return G.director; }, get repairPts() { return repairPts; }, get shipState() { return G.shipState; }, get shipCore() { return G.shipCore; }, get panels() { return G.panels; }, sitAt, standUp, crewRespond, useFixture, fixtureAt, panelCtx, get stow() { return G.stow; }, get stowUI() { return G.stowUI; }, stowTarget, get alerts() { return G.comms?.alerts; }, get comms() { return G.comms?.bus; }, get commsSim() { return G.comms?.sim; }, get bridge() { return G.comms?.bridge; }, get clock() { return G.comms?.clock; }, get commsHud() { return G.comms?.hud; }, get roster() { return G.roster; }, get sim() { return G.sim; }, get social() { return G.social; }, get duty() { return G.duty; }, get phases() { return G.phases; }, nomDie, nomEnd, switchPlayer, talkMenu, terminalMenu, startWalk, pathField, gaitFor, describeGait, fidgetStep, dodgeCheck, evacuationStep, simBodies, simTileFor, liftWaitSpots: () => world?.car ? liftWaitSpots(world.car) : [], liftQueueSpots: () => world?.car ? liftQueueSpots(world.car) : [], refuseReact, get hud2() { return G.hud2; }, get gorns() { return gorns; }, get ents() { return ents; }, newRun, loadDeck, fire, killMad, advance, renderOnce: () => render(1 / 30, elapsed), panelLights, updatePanelLights, get manualTimers() { return timers.length; }, S, spawnRepairer, complete: completeDeck, step: (dt, t) => { if (G.manual) scene.updateMatrixWorld();   /* what the skipped render did: world matrices for look-at raycasts, name tags */ const r = (G.phase === 'ride' || G.phase === 'select') ? liftStep(dt, t) : step(dt, t); if (G.manual) runTimers(dt); return r; }, liftTo: chooseDeck, rollRider, boardLift, leaveRider, destOf, riderDest, get rider() { return G.lift?.rider; }, speak, liftLine, openLiftPanel, closeLiftPanel, inCarTile, setMode(m) { G.mode = m === 'madness' ? 'madness' : 'nominal'; }, shipPlan, camera, scene, renderer, makeEnemy, sound, stepFloor };
window.__game.GI = GI;   // js/gi.js shared uniforms (tools/test.mjs smoke)
Object.defineProperty(window.__game, 'menus', { get: () => G.menus }); Object.defineProperty(window.__game, 'ui', { get: () => G.menus?.UI });   // js/menus.js, js/ui-mode.js
Object.defineProperty(window.__game, 'haul', { get: () => G.haul }); Object.defineProperty(window.__game, 'kit', { get: () => G.kit }); window.__game.repairTime = (r) => repairTime(r); Object.assign(window.__game, { opStart, opEnd });   // equipment / carts (js/haul.js)
Object.defineProperty(window.__game, 'repair', { get: () => G.repair }); Object.defineProperty(window.__game, 'role', { get: () => G.role });   // { choice, billet, mission, miss } (js/role.js)
Object.defineProperty(window.__game, 'pace', { get: () => G.pace, set: (p) => { G.pace = paceFor(p?.id ?? p); } }); Object.assign(window.__game, { repairStand, repairBodies, ambientBarks });   // crew repair / pace (js/repair.js, js/pace.js)
Object.defineProperty(window.__game, 'away', { get: () => G.away }); Object.defineProperty(window.__game, 'voyage', { get: () => G.voyage }); Object.assign(window.__game, { voyageEnd, newVoyage, musicMood, music, sound }); Object.assign(window.__game, { startAway, endAway, awayTick });   // away teams (js/away.js)
Object.defineProperty(window.__game, 'talk', { get: () => G.talk }); window.__game.interact = interact; window.__game.deckPrograms = deckPrograms; window.__game.warmDraws = warmDraws;   // conversation close-up (js/talk.js)
window.__game.preDeckInfo = () => preDeck && { to: G.shipDecks?.findIndex(s => s.data === preDeck.data), built: preDeck.world.built, gi: !!preDeck.world.gi, warmed: preDeck.warmed, extras: preDeck.extras && { left: preDeck.extras.todo.length, built: preDeck.extras.group.children.length } };   // tools/decktime.mjs: how far the next deck got during the ride   // conversation close-up (js/talk.js)
titleBoard();
mountSaveControls(document, SAVE, { onChange: () => { Object.assign(CFG, SAVE.cfg()); G.best = SAVE.best(); sound.vol = CFG.vol; sound.setVolume?.(CFG.vol); $('sens').value = CFG.sens; $('vol').value = CFG.vol; $('qsel').value = CFG.quality; $('calm').checked = !!CFG.calm; if ($('aoon')) $('aoon').checked = !!CFG.ao; post.setAO?.(CFG.ao); if ($('looksel')) $('looksel').value = CFG.look === 'classic' ? 'classic' : 'celtv'; post.setLook?.(CFG.look); document.body.classList.toggle('lc-refined', CFG.look !== 'classic'); $('capson').checked = !!CFG.caps; $('cbmode').checked = !!CFG.cb; document.body.classList.toggle('cb', !!CFG.cb); document.body.classList.toggle('lc-calm', !!CFG.calm); post.setCalm?.(CFG.calm); a11y(); titleBoard(); } });   // pause menu: export / import / reset save (js/save-ui.js)
frame();
