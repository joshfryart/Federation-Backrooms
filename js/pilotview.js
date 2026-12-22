// The pilot's outside view (Systems Nominal): sit at the helm, press V (or the panel's Outside view button) and the
// screen shows your ship (the Saint John or the Fredericton) from outside, flying through the sector (js/space.js). Fly her from here:
//   W / S  impulse up / down        A / D  turn port / starboard        R / F  pitch up / down
//   1-7    warp factor              0 or X  all stop                    Q  engage on the plotted course
//   T      flight assist on / off   drag  look around the ship          wheel  closer / further
//   V, E or Esc  back to the bridge
// Flight assist (on by default) smooths every input: the stick eases in and out, the ship banks into a turn and
// levels when you let go, and the camera trails softly. With it off, inputs act at once and nothing is eased.
// Every input goes through the helm (core.setCourse / setImpulse / setWarp), so the bridge panels, the autopilot
// (a hand on the helm cancels it) and the crew all see the same orders.
import * as THREE from 'three';
import { INK_COLOR } from './ink.js';
import { dirOf, fmtKm, KIND_COLOR } from './space.js';
import { MAX_WARP } from './shipcore.js';

const ease = (x, to, k, dt) => x + (to - x) * (1 - Math.exp(-k * dt));
const D2R = Math.PI / 180;
const SKY = 900;   // contacts and stars are drawn on a sphere this far from the camera (the ship sits at the origin)

// ---------------------------------------------------------------- the Saint John, built from shapes (cel shaded, outlined)
function toonRamp() { const d = new Uint8Array([70, 150, 255]), t = new THREE.DataTexture(d, 3, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; }
// hull: which ship (js/ships.js hull id). 'fredericton' is the scout (an arrowhead with two low drive pods); anything else is the Saint John.
function buildShip(cls = 'saintjohn') {
  if (cls === 'fredericton') return buildScout();
  const g = new THREE.Group(), ramp = toonRamp();
  const hull = new THREE.MeshToonMaterial({ color: 0xc9ced6, gradientMap: ramp }), dark = new THREE.MeshToonMaterial({ color: 0x6d7480, gradientMap: ramp });
  const glowB = new THREE.MeshBasicMaterial({ color: 0x66c8ff }), glowR = new THREE.MeshBasicMaterial({ color: 0xff5a3c }), glowA = new THREE.MeshBasicMaterial({ color: 0xffb060 });
  const ink = new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.BackSide });   // the same ink as the crew outlines (js/ink.js)
  const part = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, outline = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m);
    if (outline) { const o = new THREE.Mesh(geo, ink); o.position.copy(m.position); o.rotation.copy(m.rotation); o.scale.setScalar(1.045); g.add(o); }
    return m;
  };
  // saucer: a flattened lathe, forward; bridge dome on top
  const prof = [[0, -0.55], [3.2, -0.38], [4.4, -0.1], [4.5, 0.08], [3.6, 0.34], [1.2, 0.62], [0, 0.66]].map(([x, y]) => new THREE.Vector2(x, y));
  part(new THREE.LatheGeometry(prof, 40), hull, 0, 0.9, 2.4);
  part(new THREE.SphereGeometry(0.75, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), dark, 0, 1.5, 2.4);
  part(new THREE.CylinderGeometry(4.52, 4.52, 0.08, 40, 1, true), glowA, 0, 0.92, 2.4, 0, 0, 0, false);   // window band
  // neck and secondary hull
  part(new THREE.BoxGeometry(0.9, 1.4, 2.2), hull, 0, 0.1, -0.4, -0.45);
  const sec = part(new THREE.CapsuleGeometry(1.05, 4.2, 8, 20), hull, 0, -0.55, -2.4, Math.PI / 2); sec.scale.set(1, 1, 0.85);
  part(new THREE.CircleGeometry(0.42, 24), glowA, 0, -0.55, 0.7, 0, 0, 0, false);   // deflector dish, facing forward
  // pylons and nacelles with blue warp grilles and red bussard caps
  for (const s of [-1, 1]) {
    part(new THREE.BoxGeometry(0.28, 2.2, 1.0), dark, s * 1.35, 0.35, -3.2, 0, 0, s * -0.62);
    part(new THREE.CapsuleGeometry(0.42, 5.2, 6, 16), hull, s * 2.25, 1.35, -3.3, Math.PI / 2);
    part(new THREE.BoxGeometry(0.16, 0.1, 4.4), glowB, s * 2.25 + s * 0.38, 1.35, -3.3, 0, 0, 0, false);
    part(new THREE.SphereGeometry(0.4, 16, 10), glowR, s * 2.25, 1.35, -0.45, 0, 0, 0, false);
  }
  part(new THREE.SphereGeometry(0.35, 12, 8), glowB, 0, -0.55, -5.3, 0, 0, 0, false);   // impulse glow, aft
  g.userData.engine = g.children[g.children.length - 1];
  return g;
}

// USF Fredericton, Fredericton Class Scout: a flat arrowhead that widens aft, a command blister forward, two drive pods slung low off the stern
function buildScout() {
  const g = new THREE.Group(), ramp = toonRamp();
  const hull = new THREE.MeshToonMaterial({ color: 0xc4cad0, gradientMap: ramp }), dark = new THREE.MeshToonMaterial({ color: 0x5f6873, gradientMap: ramp }), trim = new THREE.MeshToonMaterial({ color: 0x3fae8a, gradientMap: ramp });
  const glowB = new THREE.MeshBasicMaterial({ color: 0x66c8ff }), glowR = new THREE.MeshBasicMaterial({ color: 0xff5a3c }), glowA = new THREE.MeshBasicMaterial({ color: 0xffb060 });
  const ink = new THREE.MeshBasicMaterial({ color: INK_COLOR, side: THREE.BackSide });
  const part = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, outline = true, sc = null) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); if (sc) m.scale.set(...sc); g.add(m);
    if (outline) { const o = new THREE.Mesh(geo, ink); o.position.copy(m.position); o.rotation.copy(m.rotation); o.scale.copy(m.scale).multiplyScalar(1.045); g.add(o); }
    return m;
  };
  // the arrowhead: a three-sided cone laid flat, point forward (+z), one face up
  part(new THREE.ConeGeometry(3.0, 9, 3), hull, 0, 0, 0.6, Math.PI / 2, 0, Math.PI, true, [1, 1, 0.34]);
  part(new THREE.BoxGeometry(3.4, 0.7, 2.2), hull, 0, -0.15, -3.0);                                             // the wide stern block (bays below)
  part(new THREE.BoxGeometry(3.42, 0.1, 0.2), trim, 0, 0.22, -1.9, 0, 0, 0, false);                              // a green hull stripe
  part(new THREE.SphereGeometry(0.62, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark, 0, 0.42, 1.2, 0, 0, 0, true, [1, 0.7, 1.5]);   // command blister
  part(new THREE.BoxGeometry(0.9, 0.06, 0.12), glowA, 0, 0.62, 2.0, 0, 0, 0, false);                             // bridge windows
  part(new THREE.CircleGeometry(0.3, 18), glowA, 0, -0.25, 4.9, 0, 0, 0, false);                                 // sensor dish at the point
  for (const s of [-1, 1]) {   // drive pods under the stern quarters, on short struts
    part(new THREE.BoxGeometry(0.2, 0.8, 0.9), dark, s * 1.45, -0.6, -2.7, 0, 0, s * 0.35);
    part(new THREE.CapsuleGeometry(0.34, 3.2, 6, 14), hull, s * 1.9, -1.0, -2.6, Math.PI / 2);
    part(new THREE.BoxGeometry(0.12, 0.08, 2.6), glowB, s * 1.9 + s * 0.3, -1.0, -2.6, 0, 0, 0, false);
    part(new THREE.SphereGeometry(0.3, 14, 8), glowR, s * 1.9, -1.0, -0.8, 0, 0, 0, false);
  }
  part(new THREE.SphereGeometry(0.3, 12, 8), glowB, 0, -0.1, -4.15, 0, 0, 0, false);   // impulse glow, aft
  g.userData.engine = g.children[g.children.length - 1];
  return g;
}

// ---------------------------------------------------------------- stars, dust, contacts
function buildStars(seed = 7) {
  let a = seed; const r = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  const n = 2600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const u = r() * 2 - 1, t = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); pos.set([s * Math.cos(t) * SKY * 1.1, u * SKY * 1.1, s * Math.sin(t) * SKY * 1.1], i * 3); const w = 0.55 + r() * 0.45, tint = r(); col.set([w * (tint > 0.8 ? 1 : 0.85), w * 0.9, w * (tint < 0.2 ? 0.7 : 1)], i * 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
}
const DUST = 260, DUST_BOX = 60;
function buildDust() {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 6), 3));
  const seeds = []; for (let i = 0; i < DUST; i++) seeds.push([(Math.random() - 0.5) * DUST_BOX * 2, (Math.random() - 0.5) * DUST_BOX * 2, (Math.random() - 0.5) * DUST_BOX * 2]);
  const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x9fc6ff, transparent: true, opacity: 0.55, depthWrite: false })); l.userData.seeds = seeds; l.frustumCulled = false; return l;
}

export class PilotView {
  // o: { renderer, getCore, onExit(), say(msg, cls) }
  constructor(o) {
    this.o = o; this.active = false; this.assist = true; this.keys = {};
    this.stick = { yaw: 0, pitch: 0, thr: 0 }; this.bank = 0; this.orbit = { yaw: 0.35, pitch: 0.22, dist: 24 }; this.cam = null;
    this.onKey = (e) => this.key(e, true); this.onKeyUp = (e) => this.key(e, false);
    this.onDown = (e) => { if (!this.active || e.target.closest?.('#pilothud .btns')) return; this.drag = { x: e.clientX, y: e.clientY }; e.stopPropagation(); };
    this.onMove = (e) => { if (!this.active || !this.drag) return; const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag = { x: e.clientX, y: e.clientY }; this.orbit.yaw -= dx * 0.006; this.orbit.pitch = Math.max(-1.2, Math.min(1.3, this.orbit.pitch + dy * 0.005)); };
    this.onUp = () => { this.drag = null; };
    this.onWheel = (e) => { if (!this.active) return; this.orbit.dist = Math.max(12, Math.min(70, this.orbit.dist * (e.deltaY > 0 ? 1.1 : 0.91))); };
  }
  build() {
    if (this.scene) return;
    const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(0x020308);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 4000);
    s.add(new THREE.HemisphereLight(0x8aa0ff, 0x1a1020, 0.7)); this.sun = new THREE.DirectionalLight(0xfff0d8, 2.4); s.add(this.sun);
    this.stars = buildStars(); s.add(this.stars); this.dust = buildDust(); s.add(this.dust);
    this.setHull(this.o.getHull?.());
    this.bodies = new Map(); this.contactGroup = new THREE.Group(); s.add(this.contactGroup);
    if (typeof document !== 'undefined') {
      const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      this.hud = document.createElement('div'); this.hud.id = 'pilothud'; this.hud.innerHTML = `<div class="tl"></div><div class="labels"></div><div class="help">W/S impulse · A/D turn · R/F pitch · 1-7 warp · 0 or X all stop · Q engage course · T flight assist · drag to look · V or Esc back</div><div class="btns"><button data-k="assist">Flight assist</button><button data-k="back">Back to the helm</button></div>`;
      this.hud.querySelector('.btns').addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.k; if (k === 'assist') this.toggleAssist(); else if (k === 'back') this.close(); });
      document.body.appendChild(this.hud);
    }
  }
  // the outside model follows the ship you boarded (o.getHull: js/ships.js hull id)
  setHull(hull = 'saintjohn') {
    if (this.ship && this.hull === hull) return;
    if (this.ship) this.scene.remove(this.ship);
    this.hull = hull; this.ship = buildShip(hull); this.ship.rotation.order = 'YXZ'; this.scene.add(this.ship);
  }
  open() {
    const core = this.o.getCore(); if (!core?.space) { this.o.say?.('Helm: no sector data for an outside view.', 'warn'); return false; }
    this.build(); this.setHull(this.o.getHull?.()); this.active = true; this.keys = {}; this.cam = null; this.stick = { yaw: 0, pitch: 0, thr: 0 };
    addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.onKeyUp, true); addEventListener('pointerdown', this.onDown, true); addEventListener('pointermove', this.onMove); addEventListener('pointerup', this.onUp); addEventListener('wheel', this.onWheel, { passive: true });
    this.hud?.classList.add('show'); if (typeof document !== 'undefined') document.body.classList.add('pilot-on'); return true;
  }
  close() {
    if (!this.active) return; this.active = false; this.drag = null;
    removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.onKeyUp, true); removeEventListener('pointerdown', this.onDown, true); removeEventListener('pointermove', this.onMove); removeEventListener('pointerup', this.onUp); removeEventListener('wheel', this.onWheel);
    this.hud?.classList.remove('show'); if (typeof document !== 'undefined') document.body.classList.remove('pilot-on'); this.o.onExit?.();
  }
  toggleAssist() { this.assist = !this.assist; this.o.say?.(`Helm: flight assist ${this.assist ? 'on' : 'off'}.`, 'comp'); }
  // keys: held ones steer, single presses give orders. Every key is kept from the game underneath while the view is up.
  key(e, down) {
    if (!this.active) return; if (/^F\d+$/.test(e.code)) return;
    e.preventDefault(); e.stopImmediatePropagation(); this.keys[e.code] = down; if (!down || e.repeat) return;
    const core = this.o.getCore(); if (!core) return;
    const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (e.code === 'KeyV' || e.code === 'Escape' || e.code === 'KeyE') this.close();
    else if (e.code === 'KeyT') this.toggleAssist();
    else if (m && +m[1] === 0 || e.code === 'KeyX') { core.allStop(); this.stick.thr = 0; }
    else if (m) { const w = Math.min(+m[1], MAX_WARP), cap = core.warpCap(); if (cap < 1) this.o.say?.('Helm: no warp available.', 'warn'); else core.setWarp(Math.min(w, cap)); }
    else if (e.code === 'KeyQ') { const r = core.space.engage(core); this.o.say?.(r.ok ? (r.warp ? `Helm: warp ${r.warp}, engage.` : 'Helm: full impulse.') : `Helm: ${r.why}.`, r.ok ? 'comp' : 'warn'); }
  }
  // per frame while active: inputs to the helm, then draw. dt real seconds.
  render(dt) {
    const core = this.o.getCore(), R = this.o.renderer; if (!core?.space || !R) return;
    this.steer(dt, core); this.place(dt, core);
    const w = R.domElement.clientWidth || innerWidth, h = R.domElement.clientHeight || innerHeight;
    if (this.camera.aspect !== w / h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    R.render(this.scene, this.camera); this.drawHud(core);
  }
  steer(dt, core) {
    const k = this.keys, ax = (a, b) => (k[a] ? 1 : 0) - (k[b] ? 1 : 0), A = this.assist;
    const want = { yaw: ax('KeyD', 'KeyA'), pitch: ax('KeyR', 'KeyF'), thr: ax('KeyW', 'KeyS') };
    for (const n of ['yaw', 'pitch', 'thr']) this.stick[n] = A ? ease(this.stick[n], want[n], 5, dt) : want[n];
    const s = this.stick, h = core.helm, f = core.flight;
    // a turn: the order runs a little ahead of the ship, so she turns at her own rate and stops where you let go
    if (Math.abs(s.yaw) > 0.01 || Math.abs(s.pitch) > 0.01) {
      const lead = f.warp > 0 ? 6 : 14;
      core.setCourse(f.heading + s.yaw * lead, Math.max(-60, Math.min(60, f.pitch + s.pitch * lead)));
    } else if (A && core.space.auto === false && (Math.abs(((h.heading - f.heading + 540) % 360) - 180) > 0.5 || Math.abs(h.pitch - f.pitch) > 0.5) && this.wasSteering) core.setCourse(f.heading, f.pitch);   // assist: let go and she holds the heading she has
    this.wasSteering = Math.abs(s.yaw) > 0.01 || Math.abs(s.pitch) > 0.01;
    if (Math.abs(s.thr) > 0.01 && f.warp === 0 && h.warp === 0) core.setImpulse(Math.max(0, Math.min(1, h.impulse + s.thr * 0.35 * dt)));
    else if (s.thr < -0.5 && h.warp > 0) core.setWarp(0);
  }
  place(dt, core) {
    const f = core.flight, S = core.space, A = this.assist;
    // the ship: heading, pitch, and a bank into the turn (assist eases it and levels it out)
    const turn = ((core.helm.heading - f.heading + 540) % 360) - 180, bankTo = Math.max(-0.5, Math.min(0.5, turn * 0.03));   // a turn to starboard dips the starboard side
    this.bank = A ? ease(this.bank, bankTo, 2.5, dt) : bankTo;
    this.ship.rotation.set(-f.pitch * D2R, -f.heading * D2R, this.bank);   // YXZ: bank, then pitch, then heading (heading turns from +Z toward -X, js/space.js dirOf)
    const eng = this.ship.userData.engine; if (eng) eng.scale.setScalar(0.6 + 1.6 * Math.min(1, f.impulse + (f.warp > 0 ? 1 : 0)));
    // camera: behind and above, orbit by drag; assist trails it softly
    const o = this.orbit, yaw = -f.heading * D2R + Math.PI + o.yaw, p = o.pitch + f.pitch * D2R * 0.5;
    const want = new THREE.Vector3(Math.sin(yaw) * Math.cos(p) * o.dist, Math.sin(p) * o.dist + 2, Math.cos(yaw) * Math.cos(p) * o.dist);
    if (!this.cam || !A) this.cam = want.clone(); else this.cam.lerp(want, 1 - Math.exp(-4 * dt));
    this.camera.position.copy(this.cam); this.camera.lookAt(0, 0.5, 0);
    this.stars.position.copy(this.camera.position);
    // sunlight comes from the star
    const star = S.sector.pois.find(q => q.kind === 'star'); if (star) { const d = new THREE.Vector3(...star.pos.map((x, i) => x - S.pos[i])).normalize(); this.sun.position.copy(d.multiplyScalar(50)); }
    this.dust_(dt, f); this.contacts(core);
  }
  // dust streaks past at impulse; at warp they stretch into lines
  dust_(dt, f) {
    const d = dirOf(f.heading, f.pitch), v = f.warp > 0 ? 400 : f.impulse * 60, stretch = f.warp > 0 ? 6 + f.warp * 2 : Math.max(0.05, f.impulse * 1.2), seeds = this.dust.userData.seeds, a = this.dust.geometry.attributes.position;
    for (let i = 0; i < DUST; i++) {
      const s = seeds[i]; for (let j = 0; j < 3; j++) { s[j] -= d[j] * v * dt; if (s[j] < -DUST_BOX) s[j] += DUST_BOX * 2; else if (s[j] > DUST_BOX) s[j] -= DUST_BOX * 2; }
      a.setXYZ(i * 2, s[0], s[1], s[2]); a.setXYZ(i * 2 + 1, s[0] + d[0] * stretch, s[1] + d[1] * stretch, s[2] + d[2] * stretch);
    }
    a.needsUpdate = true; this.dust.material.opacity = f.warp > 0 ? 0.8 : 0.25 + 0.4 * f.impulse;
  }
  // contacts on the sky sphere, sized by how big they look; the near ones get a name on the HUD
  contacts(core) {
    const S = core.space, cam = this.camera.position, list = [], seen = new Set();
    for (const p of S.sector.pois) {
      const key = `${S.sector.seed}|${p.id}`; seen.add(key);
      let m = this.bodies.get(key);
      if (!m) {
        const glow = p.kind === 'star' || p.kind === 'anomaly', trans = p.kind === 'nebula' || p.kind === 'asteroids', ship = p.kind === 'ship';
        const mat = glow ? new THREE.MeshBasicMaterial({ color: p.color ?? KIND_COLOR[p.kind] }) : trans ? new THREE.MeshBasicMaterial({ color: KIND_COLOR[p.kind], transparent: true, opacity: 0.18, depthWrite: false }) : new THREE.MeshToonMaterial({ color: p.ship?.type === 'raider' ? 0x9a5a4a : p.color ?? KIND_COLOR[p.kind], gradientMap: toonRamp() });
        m = new THREE.Mesh(ship ? new THREE.ConeGeometry(0.5, 1.6, 6) : new THREE.SphereGeometry(1, 28, 16), mat); m.renderOrder = -1; if (ship) m.rotation.set(Math.PI / 2, 0, 0); this.contactGroup.add(m); this.bodies.set(key, m);
      }
      const rel = p.pos.map((x, i) => x - S.pos[i]), dist = Math.hypot(...rel) || 1, ang = Math.atan(p.r / dist);
      const at = SKY * 0.8, rad = Math.max(ang * at, p.kind === 'star' ? 3 : p.kind === 'ship' ? (dist < 3e5 ? 4 : 1.6) : 0.9);
      m.position.set(cam.x + rel[0] / dist * at, cam.y + rel[1] / dist * at, cam.z + rel[2] / dist * at); m.scale.setScalar(Math.min(rad, at * 0.9));
      if (p.kind === 'ship') m.rotation.y += 0.004;
      list.push({ p, dist, pos: m.position });
    }
    for (const [k, m] of this.bodies) if (!seen.has(k)) { this.contactGroup.remove(m); m.geometry.dispose(); m.material.dispose(); this.bodies.delete(k); }
    this.near = list.sort((a, b) => a.dist - b.dist).slice(0, 7);
    // phaser fire between the Saint John and another ship (js/traffic.js shot): a short bright line
    const shot = core.traffic?.shot, other = shot && this.bodies.get(`${S.sector.seed}|${shot.from === 'us' ? shot.to : shot.from}`);
    if (!this.beam) { this.beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xff7a3a })); this.beam.frustumCulled = false; this.scene.add(this.beam); }
    this.beam.visible = !!other;
    if (other) { const a = this.beam.geometry.attributes.position; a.setXYZ(0, 0, 0, 0); a.setXYZ(1, other.position.x, other.position.y, other.position.z); a.needsUpdate = true; this.beam.material.color.setHex(shot.from === 'us' ? 0xff7a3a : 0x6aff6a); }
  }
  drawHud(core) {
    if (!this.hud) return;
    const f = core.flight, S = core.space, t = S.poi(S.target), eta = S.eta(core);
    const sp = f.warp > 0 ? `warp ${f.warp.toFixed(1)}` : f.impulse > 0.005 ? `impulse ${Math.round(f.impulse * 100)} %` : 'all stop';
    this.hud.querySelector('.tl').innerHTML = `<b>Outside view</b> · flight assist <i class="${this.assist ? 'on' : 'off'}">${this.assist ? 'on' : 'off'}</i><br>${sp} · heading ${String(Math.round(f.heading)).padStart(3, '0')}° · pitch ${Math.round(f.pitch)}°<br>`
      + `${S.sector.name}${t ? `<br>Course: ${esc(S.label(t))}, ${fmtKm(S.dist(t))}${eta != null ? `, ${eta < 90 ? Math.round(eta) + ' s' : Math.round(eta / 60) + ' min'}` : ''}${S.auto ? ' (autopilot)' : ''}` : '<br>No course plotted'}`;
    const w = innerWidth, h = innerHeight, v = new THREE.Vector3();
    this.hud.querySelector('.labels').innerHTML = (this.near || []).map(({ p, dist, pos }) => { v.copy(pos).project(this.camera); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return ''; return `<span class="${p.id === S.target ? 'tgt' : ''}" style="left:${((v.x + 1) / 2 * w).toFixed(0)}px;top:${((1 - v.y) / 2 * h).toFixed(0)}px">${esc(S.label(p))}<em>${fmtKm(dist)}</em></span>`; }).join('');
  }
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const CSS = `
#pilothud{position:fixed;inset:0;z-index:58;pointer-events:none;display:none;font:14px/1.35 'Antonio','Arial Narrow',sans-serif;color:#f3d9a9;letter-spacing:.03em}
#pilothud.show{display:block}
#pilothud .tl{position:absolute;left:18px;top:16px;padding:10px 16px 10px 22px;background:rgba(6,8,14,.66);border-left:10px solid #f7a541;border-radius:18px 4px 4px 18px;text-transform:uppercase}
#pilothud .tl b{color:#f7a541;font-weight:600}
#pilothud .tl i{font-style:normal;color:#7fd37a}#pilothud .tl i.off{color:#ff6a4d}
#pilothud .labels span{position:absolute;transform:translate(10px,-50%);white-space:nowrap;font-size:12px;color:#c9d4ff;text-shadow:0 0 4px #000}
#pilothud .labels span em{display:block;font-style:normal;color:#8a93ad;font-size:11px}
#pilothud .labels span.tgt{color:#ffd08a}
#pilothud .help{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);color:#9aa7c7;font-size:12px;text-transform:uppercase;background:rgba(6,8,14,.5);padding:4px 12px;border-radius:10px}
#pilothud .btns{position:absolute;right:18px;top:16px;pointer-events:auto;display:flex;gap:6px}
#pilothud .btns button{font:inherit;cursor:pointer;border:0;border-radius:12px;padding:5px 12px;background:#9aa7ff;color:#111;text-transform:uppercase}
#pilothud .btns button:last-child{background:#f7a541}
body.pilot-on #sn-panel{display:none!important}
`;
