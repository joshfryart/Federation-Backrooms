// "Who are you?" before a free roam: a random crew member, or your own (name, post, looks) with the person turning beside the choices.
//   const who = mountWho({ renderer, roster: () => ({ roster, seed }), brief: (person, roster) => makeBriefing(...), duties: () => DUTIES, onBegin, onBack })
//   who.open({ career: { title, go, posts, hull, ships, seed } | null, done(r), back() })   career: your own person only, in one of the starting posts; ships: also pick the ship
//   who.open()  .close()  .isOpen  .begin()  .state   (state: { tab, pick, own, sec })      onBegin({ seed, kind: 'random', id } | { seed, kind: 'own', character })
// The crew shown is the crew you board with: roster() makes it from the seed that the run then uses (js/main.js newRun).
// The picture is drawn with the game's own renderer into a corner of its canvas (the title screen does not use it) and copied into a small 2D canvas.
import * as THREE from 'three';
import { makeHuman, releaseHuman, humansReady } from './humans.js';
import { DEPARTMENTS, RANK_SHORT } from './crew.js';
import { RANKS } from './data.js';
import { LOOKS, POSTS, optionsFor, randomLook, randomName, newCharacter, cleanLook, readCharacter, saveCharacter } from './looks.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const HAIR = 0.8;
const SECTIONS = [
  { id: 'post', label: 'Role', near: 0 },
  { id: 'body', label: 'Body', near: 0, rows: [['body', 'Shape'], ['build', 'Build'], ['tall', 'Height'], ['skin', 'Skin']] },
  { id: 'hair', label: 'Hair', near: HAIR, rows: [['cut', 'Cut'], ['hair', 'Colour'], ['dye', 'Dye'], ['dyeAs', 'Dye goes']] },
  { id: 'face', label: 'Face', near: 1, rows: [['nose', 'Nose'], ['jaw', 'Jaw'], ['eyes', 'Eyes'], ['rest', 'Usual look'], ['beard', 'Beard'], ['paint', 'Eye paint'], ['marks', 'Marks']] },
  { id: 'wear', label: 'Extras', near: 1, rows: [['glasses', 'Glasses'], ['earrings', 'Earrings']] },
];

export function mountWho({ renderer, roster, brief, onBegin = () => {}, onBack = () => {}, storage = null, doc = document }) {
  const el = doc.getElementById('who'), body = el.querySelector('#whobody'), cv = el.querySelector('#whopic'), cx = cv.getContext('2d');
  const S = { tab: 'random', sec: 'post', crew: null, seed: 0, pick: null, own: readCharacter(storage), open: false, career: null, hull: null };
  const view = stage(renderer, cv, cx);
  const post = () => POSTS.find(b => b.key === S.own.billet);
  const deal = () => { const list = S.crew.people.filter(p => p.billet !== 'player' && p !== S.pick); S.pick = list[Math.floor(Math.random() * list.length)]; };
  const person = () => { if (S.tab === 'random') return S.pick; const b = post(); return { given: S.own.given, family: S.own.family, billet: b.key, dept: b.dept, rank: b.rank, title: b.title, body: S.own.look.body, look: S.own.look }; };
  const show = () => { const p = person(); view.set({ ...p, uniform: S.crew.uniformOf(p) }, S.tab === 'own' ? SECTIONS.find(s => s.id === S.sec).near : 0); };
  const about = (p, b) => `<p class="wdo">${esc(b.role)}</p><p class="wrep">${b.boss && !/no one|nobody/i.test(b.boss) ? `Reports to ${esc(b.boss)}. ` : ''}${b.subs ? `${b.subs} ${b.subs === 1 ? 'person reports' : 'people report'} to you.` : ''}</p>`;
  const allowed = (key) => !S.career || S.career.posts.includes(key);
  const same = (billet) => S.crew.people.find(p => p.billet === billet);

  function randomHTML() {
    const p = S.pick, b = brief(p, S.crew);
    return `<div class="wcard"><h3>${esc(p.given)} ${esc(p.family)}</h3><div class="wrank">${esc(p.rankTitle)}, ${esc(p.title)}</div>${about(p, b)}</div>
      <div class="wrow"><button type="button" class="btn alt" data-do="another">Someone else</button></div>`;
  }
  function ownHTML() {
    const o = S.own, sec = SECTIONS.find(s => s.id === S.sec);
    const nav = `<div class="wsecs" role="tablist">${SECTIONS.map(s => `<button type="button" role="tab" data-sec="${s.id}" aria-selected="${s.id === S.sec}">${s.label}</button>`).join('')}</div>`;
    if (sec.id === 'post') {
      const p = same(o.billet), b = brief(p, S.crew);
      return nav + `<div class="wrow names"><label>First name <input id="whogiven" maxlength="18" autocomplete="off" value="${esc(o.given)}"></label><label>Last name <input id="whofamily" maxlength="18" autocomplete="off" value="${esc(o.family)}"></label><button type="button" class="btn alt" data-do="name">Another name</button></div>
        <label class="wpost">Position <select id="whopost">${DEPARTMENTS.map(d => { const l = POSTS.filter(x => x.dept === d.id && same(x.key) && allowed(x.key)); return l.length ? `<optgroup label="${esc(d.name)}">${l.map(x => `<option value="${x.key}"${x.key === o.billet ? ' selected' : ''}>${esc(x.title)} (${esc(RANK_SHORT[x.rank])})</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
        ${S.career?.ships ? `<label class="wpost">Ship <select id="whoship">${S.career.ships.map(x => `<option value="${x.hull}"${x.hull === S.hull ? ' selected' : ''}>${esc(x.name)}, ${x.decks} decks</option>`).join('')}</select></label>` : ''}
        <div class="wcard"><div class="wrank">${esc(RANKS[post().rank][0])}, ${esc(post().title)}</div>${about(p, b)}</div>`;
    }
    return nav + sec.rows.filter(([k]) => k !== 'dyeAs' || o.look.dye !== 'none').map(([k, label]) => `<div class="wopt" role="group" aria-label="${label}"><span>${label}</span><div>${optionsFor(k, o.look).map(x => { const on = o.look[k] === x.key, sw = LOOKS[k]?.some(q => q.css); return `<button type="button" data-k="${k}" data-v="${esc(x.key)}" aria-pressed="${on}"${sw ? ` class="sw${x.css ? '' : ' off'}" title="${esc(x.label)}" aria-label="${esc(x.label)}" style="--sw:${x.css || 'transparent'}"` : ''}>${sw ? '' : esc(x.label)}</button>`; }).join('')}${LOOKS[k]?.some(q => q.css) ? `<em>${esc(optionsFor(k, o.look).find(x => x.key === o.look[k])?.label || '')}</em>` : ''}</div></div>`).join('')
      + `<div class="wrow"><button type="button" class="btn alt" data-do="look">Surprise me</button></div>`;
  }
  function paint(keep = false) {
    const top = keep ? body.scrollTop : 0, f = keep && doc.activeElement?.dataset ? { ...doc.activeElement.dataset } : null;
    for (const b of el.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === S.tab));
    body.innerHTML = S.tab === 'random' ? randomHTML() : ownHTML(); body.scrollTop = top; el.dataset.tab = S.tab;
    if (f?.k) body.querySelector(`[data-k="${f.k}"][data-v="${f.v}"]`)?.focus({ preventScroll: true });
    show();
  }
  const keepOwn = () => { if (!S.career) saveCharacter(S.own, storage); };   // a career's person lives in its file, not here
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !S.open) return; const d = b.dataset;
    if (d.tab) { S.tab = d.tab; paint(); } else if (d.sec) { S.sec = d.sec; paint(); }
    else if (d.k) { const v = optionsFor(d.k, S.own.look).find(x => String(x.key) === d.v); if (v) { S.own.look = cleanLook({ ...S.own.look, [d.k]: v.key }); keepOwn(); paint(true); } }
    else if (d.do === 'another') { deal(); paint(); } else if (d.do === 'name') { Object.assign(S.own, randomName()); keepOwn(); paint(true); }
    else if (d.do === 'look') { S.own.look = randomLook(); keepOwn(); paint(true); }
    else if (b.id === 'whogo') api.begin(); else if (b.id === 'whoback') { api.close(); back(); }
  });
  el.addEventListener('input', (e) => { const id = e.target.id; if (id === 'whogiven') S.own.given = e.target.value; else if (id === 'whofamily') S.own.family = e.target.value; else return; keepOwn(); });
  el.addEventListener('change', (e) => { if (e.target.id === 'whopost') { S.own.billet = e.target.value; keepOwn(); paint(true); body.querySelector('#whopost')?.focus(); } else if (e.target.id === 'whoship') { S.hull = e.target.value; crew(); paint(true); body.querySelector('#whoship')?.focus(); } });
  el.addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.stopPropagation(); api.close(); back(); } else if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') { e.stopPropagation(); api.begin(); } else if (/INPUT|SELECT|BUTTON/.test(e.target.tagName)) e.stopPropagation(); });   // typing a name never reaches the game's keys

  /** the crew you would board with; a post this ship does not have gives way to one it has */
  function crew() { const r = roster(S.career ? { hull: S.hull, seed: S.career.seed } : {}); S.crew = r.roster; S.seed = r.seed; if (!same(S.own.billet) || !allowed(S.own.billet)) S.own.billet = POSTS.find(b => same(b.key) && allowed(b.key)).key; }
  const back = () => (S.career && S.o.back ? S.o.back : onBack)();
  const api = {
    get isOpen() { return S.open; }, state: S, view, person, repaint: () => paint(true),
    open(o = {}) {
      S.career = o.career || null; S.o = o; S.hull = S.career?.hull || null; S.pick = null; S.sec = 'post'; if (S.career) { S.wasTab ??= S.tab; S.tab = 'own'; S.was ??= S.own; S.own = { ...newCharacter(), billet: S.career.posts[Math.floor(Math.random() * S.career.posts.length)] }; } else { S.own = S.was || S.own || newCharacter(); S.tab = S.wasTab || S.tab; S.was = S.wasTab = null; }
      crew(); deal(); el.classList.toggle('career', !!S.career); el.querySelector('h2').textContent = S.career?.title || 'Who are you?'; el.querySelector('#whogo').textContent = S.career?.go || 'Go aboard';
      S.open = true; paint(); view.start(); el.querySelector('#whogo').focus({ preventScroll: true });
    },
    close() { S.open = false; view.stop(); },
    begin() { if (!S.open) return; api.close(); if (S.career) { S.o.done?.({ character: structuredClone(S.own), hull: S.hull }); return; } onBegin(S.tab === 'random' ? { seed: S.seed, kind: 'random', id: S.pick.id } : { seed: S.seed, kind: 'own', character: structuredClone(S.own) }); },
  };
  return api;
}

// the person on a small turntable: drag (or let them turn), the camera close on the face or back for the whole body
function stage(renderer, cv, cx) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 3 / 4, 0.05, 20), head = new THREE.Vector3(), vtx = new THREE.Vector3();
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0x30343c, 1.5));
  for (const [c, i, x, y, z] of [[0xfff1e2, 2.6, 0.8, 1.2, 1.6], [0xdfe8ff, 0.7, -1.4, 0.2, 1], [0xfff0dd, 1.2, 0, 1, -1.5]]) { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); scene.add(l); }   // as js/portraits.js
  let who = null, key = '', near = 0, zoom = 0, yaw = 0.35, held = null, free = 0, raf = 0, last = 0, wait = null, H = null, headY = 1.55, topY = 1.8, side = 0.2, all = 0;   // topY, side: how high and how wide the hair goes; all: 1 = the Hair tab, where the whole of it must be in the picture
  let look = 0;   // seconds until the hair is measured (again: it is put on a moment after the body is made)
  const measure = () => {
    let top = headY + 0.2, wide = 0.2; who.updateMatrixWorld(true);
    who.traverse(o => { const P = o.isMesh && o.visible && o.geometry?.attributes.position; if (P) for (let i = 0; i < P.count; i += 7) { o.getVertexPosition(i, vtx).applyMatrix4(o.matrixWorld); if (vtx.y > headY + 0.05 && vtx.y < headY + 1.2) { top = Math.max(top, vtx.y); wide = Math.max(wide, Math.min(0.8, Math.hypot(vtx.x, vtx.z))); } } });
    if (Math.abs(top - topY) > 0.03) topY = top; if (Math.abs(wide - side) > 0.03) side = wide;   // not for every breath
  };
  const drop = () => { if (!who) return; scene.remove(who); releaseHuman(who); who = null; H = null; };
  const build = () => {
    const p = wait; wait = null; if (!p || !humansReady()) { wait = p; return; }
    drop(); who = makeHuman({ person: p, kind: p.body, rank: p.rank, uniform: p.uniform, shadow: true }); if (!who) return; H = who.userData.human; scene.add(who); H.play('idle', { fade: 0 }); H.update(0.4); who.updateMatrixWorld(true);
    if (H.bones.Head) { H.bones.Head.getWorldPosition(head); headY = head.y; }
    look = 0;
  };
  const draw = (dt) => {
    if (wait) build(); if (!who) return; const R = renderer, dpr = Math.min(2, globalThis.devicePixelRatio || 1), size = R.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.min(size.x, Math.round(cv.clientWidth * dpr)), h = Math.min(size.y, Math.round(cv.clientHeight * dpr)); if (w < 8 || h < 8) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    zoom += (near - zoom) * Math.min(1, dt * 6); all += ((near === HAIR ? 1 : 0) - all) * Math.min(1, dt * 6);
    if (held == null && (free -= dt) <= 0) yaw += ((near ? 0.3 : 0) + 0.5 * Math.sin(performance.now() / 2600) * (near ? 0.4 : 1) - Math.atan2(Math.sin(yaw), Math.cos(yaw))) * Math.min(1, dt * 2.5);   // left alone, they shift a little from side to side; a drag stays put for a few seconds
    who.rotation.y = yaw; H.update(Math.min(dt, 0.05)); cam.aspect = w / h; if (near === HAIR && (look -= dt) <= 0) { look = 0.5; measure(); }
    const wide = Math.max(1, 0.48 / cam.aspect), t = Math.tan(cam.fov * Math.PI / 360), low = headY - 0.22, hd = Math.max((topY + 0.06 - low) / 2 / t + side * 0.5, Math.min(3.4, 0.85 * side / t / cam.aspect)); let dist = (5.1 + (1.25 - 5.1) * zoom) * wide, y = 1.05 + (headY + 0.075 - 1.05) * zoom; dist += (hd - dist) * all; y += (topY + 0.06 - (hd - side * 0.5) * t - y) * all; cam.position.set(0, y + 0.12 * (1 - zoom), dist); cam.lookAt(0, y, 0); cam.updateProjectionMatrix();
    const T = R.getRenderTarget(), tm = R.toneMapping, col = R.getClearColor(new THREE.Color()), a = R.getClearAlpha(), auto = R.autoClear, pr = R.getPixelRatio(), sh = R.shadowMap.autoUpdate;
    try { R.setRenderTarget(null); R.toneMapping = THREE.NoToneMapping; R.shadowMap.autoUpdate = false; R.autoClear = true; R.setClearColor(0x2a2438, 1); R.setViewport(0, 0, w / pr, h / pr); R.setScissor(0, 0, w / pr, h / pr); R.setScissorTest(true); R.render(scene, cam); cx.drawImage(R.domElement, 0, size.y - h, w, h, 0, 0, w, h); }
    finally { R.setScissorTest(false); R.setViewport(0, 0, size.x / pr, size.y / pr); R.setRenderTarget(T); R.toneMapping = tm; R.setClearColor(col, a); R.autoClear = auto; R.shadowMap.autoUpdate = sh; }
  };
  const loop = (t) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (t - last) / 1000); if (dt < 0.028) return; last = t; draw(dt); };   // about 30 a second is plenty here
  cv.addEventListener('pointerdown', (e) => { held = e.clientX; cv.setPointerCapture?.(e.pointerId); e.preventDefault(); });
  cv.addEventListener('pointermove', (e) => { if (held == null) return; yaw += (e.clientX - held) * 0.012; held = e.clientX; });
  for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => { held = null; free = 6; });
  return {
    set(p, close) { near = close; const k = JSON.stringify([p.id, p.given, p.family, p.body, p.rank, p.uniform, p.look]); if (k === key && (who || wait)) return; key = k; wait = p; },
    start() { last = performance.now(); if (!raf) raf = requestAnimationFrame(loop); },
    stop() { cancelAnimationFrame(raf); raf = 0; drop(); key = ''; },
    draw, turn(y) { yaw = y; }, snap() { zoom = near; all = near === HAIR ? 1 : 0; }, get person() { return who; },
  };
}
