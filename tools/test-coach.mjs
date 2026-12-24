// First-shift training (js/coach.js) and the guide pin: every lesson can be finished with a finger, a mouse or a pad, and says so in the right words.
//   node tools/test.mjs --only coach
export async function coachBrowser(page, fail) {
  const { installHelpers } = await import('./test-helpers.mjs'); await installHelpers(page); const vp = page.viewportSize(); await page.setViewportSize({ width: 844, height: 390 });
  const R = await page.evaluate(async () => {
    const { Coach } = await import('/js/coach.js'), g = __game, G = g.G, P = g.P, cl = document.body.classList, out = {}, old = localStorage.getItem('fb_coach'), hide = () => document.querySelectorAll('.screen').forEach(s => s.classList.remove('show'));
    g.newRun(); hide(); G.phase = 'play'; const restore = __T.quiet(); const had = ['touch', 'pad-on'].filter(c => cl.contains(c)); let C = null;
    const txt = () => document.querySelector('#fc-card').textContent, run = (s = 1.3) => { for (let i = 0; i < s * 20; i++) C.tick(0.05); C.render(true); };
    for (const how of ['keys', 'touch', 'pad']) {
      cl.toggle('touch', how === 'touch'); cl.toggle('pad-on', how === 'pad'); localStorage.removeItem('fb_coach'); C = G.coach = new Coach({ G, P, getPhase: () => G.phase }); const o = out[how] = { said: [], steps: [] }; const x0 = P.x;
      C.tick(0.05); C.render(true); o.said.push(txt()); o.keys = getComputedStyle(document.querySelector('#fc-keys')).display !== 'none'; o.inView = (() => { const r = document.querySelector('#fc-card').getBoundingClientRect(); return (r.left >= 0 && r.right <= innerWidth && r.width > 100) || [r.left, r.right, r.width, innerWidth, innerHeight, document.body.className]; })();
      for (let i = 0; i < 10; i++) { P.yaw += 0.12; C.tick(0.05); } run(); o.steps.push(C.step); o.said.push(txt());   // the head turned, whatever turned it
      for (let i = 0; i < 40; i++) { P.x += 0.2; C.tick(0.05); } run(); o.steps.push(C.step); o.said.push(txt());
      C.keys.add('Shift'); for (let i = 0; i < 40; i++) { P.x -= 0.2; C.tick(0.05); } C.keys.delete('Shift'); run(); o.steps.push(C.step); o.said.push(txt());
      C.mapped = true; run(); o.steps.push(C.step); o.said.push(txt()); const f = C.firstLoop(), due = (l) => l.dueAt ?? l.next ?? 0; o.first = !G.duty.loops.some(l => G.plan?.[l.room]?.length && due(l) < due(f)); o.routed = !!G.jobGo || !!G.hands?.open || !!G.sites?.active || !!G.jobgame?.active;
      G.sites?.cancel?.('test'); G.hands?.close?.(); G.clearJobGo(); P.x = x0; C.destroy(); G.coach = null;
    }
    // a career's first day: the last lesson is to find your boss, and reporting in ends the training
    { cl.add('touch'); localStorage.removeItem('fb_coach'); const D = { career: true, shift: 'report', boss: { short: 'Ensign Test' }, meetRoom: 'sickbay', placeOf: () => 'Sickbay', loops: [], tasks: [], on() {} }; C = new Coach({ G: Object.create(G, { duty: { value: D }, nav: { value: null } }), P, getPhase: () => G.phase });
      C.step = 4; C.tick(0.05); C.render(true); const a = txt(); D.shift = 'duty'; C.tick(0.05); C.render(true); out.career = [/Report to Ensign Test/.test(a) && /Sickbay/.test(a), C.step === 5 && /You know the basics/.test(txt()), a]; C.destroy(); cl.remove('touch'); }
    // Options, Replay training: the lessons come back the next morning of a career, not in the middle of a day
    { const { askTraining, teachToday } = await import('/js/coach.js'), was = localStorage.getItem('fb_vcoach'), f = (day, shift) => ({ day, snap: shift ? { duty: { shift } } : null }); localStorage.setItem('fb_coach', '1'); const no = teachToday(f(3)); askTraining(); C = new Coach({ G, P, getPhase: () => G.phase });
      out.again = [!no, teachToday(f(3)), teachToday(f(3, 'report')), !teachToday(f(3, 'duty')), teachToday(f(1)), C.step === 0]; C.destroy(); if (was) localStorage.setItem('fb_vcoach', was); }
    // a round that is nearly due may be done early by someone who is there; one that is far off may not
    { const D = G.duty, l = D.loops[0], s0 = [l.state, l.next]; l.state = 'idle'; l.next = D.t + 30; out.early = D.early(l); l.next = D.t + 400; out.late = D.early(l); [l.state, l.next] = s0; }
    // the end of a watch on a phone held sideways: the buttons are in view without scrolling, and the ship's state reads as English
    { cl.add('touch'); const H = G.hud2, ph0 = G.phase, i0 = G.phases.index, rec = G.recorded; G.recorded = true; G.phases.index = 4; g.nomEnd(); const b = [...document.querySelectorAll('#bd-end .acts button')], t = document.getElementById('bd-end').innerText;
      out.end = { n: b.length, inView: b.every(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight; }), text: /coming apart/.test(t) && !/is collapse|undefined|NaN/.test(t), tiles: document.querySelectorAll('#bd-end .tiles > div').length }; H.hideEnd(); G.phase = ph0; G.phases.index = i0; G.recorded = rec; }
    // at your own station before the round is due, E still talks to the person beside you
    { const D = G.duty, l = D.loops[0], s0 = [l.state, l.next, l.room, l.spot]; const e = g.ents.find(x => x.kind === 'crew' && x.simmed && x.person && x.mesh), W = g.world, o = e && [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].find(([a, b]) => !W.solidAt(e.x + a, e.z + b));
      if (o) { const at = [P.x, P.z, P.yaw]; P.x = e.x + o[0]; P.z = e.z + o[1]; P.yaw = Math.atan2(o[0], o[1]); g.step(1 / 30, 1); l.state = 'idle'; l.next = D.t + 30; l.room = D.place.room; l.spot = 'no such thing'; G.talk?.end?.(); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true }));
        out.talkFirst = l.state === 'idle' && !D.busy && !G.sites?.active && !G.jobgame?.active && !G.hands?.open; g.talk?.end?.(); G.hud2.closeMenu?.(); G.phase = 'play'; [P.x, P.z, P.yaw] = at; [l.state, l.next, l.room, l.spot] = s0; } }
    cl.remove('touch', 'pad-on'); for (const c of had) cl.add(c); if (old) localStorage.setItem('fb_coach', old); else localStorage.removeItem('fb_coach'); restore(); return out;
  });
  await page.setViewportSize(vp);
  const chk = (c, m) => { if (!c) fail('training: ' + m + ' ' + JSON.stringify(R)); };
  chk(R.again.every(Boolean), `Replay training works in a career too: ${R.again}`);
  chk(R.career[0] && R.career[1], 'on the first day of a career the last lesson leads to your boss');
  chk(R.talkFirst !== false, 'a round that is not due yet does not take E from talking'); chk(R.end.n >= 2 && R.end.inView && R.end.text && R.end.tiles >= 4, 'the end of a watch: buttons in view, plain words'); chk(R.early && !R.late, 'a round can be started early, but not long before'); for (const how of ['keys', 'touch', 'pad']) { const o = R[how]; chk(o.steps.join() === '1,2,3,4', how + ': every lesson can be finished'); chk(o.inView === true, how + ': the card is in view'); chk(o.first && o.routed, how + ': it leads to the duty that is due first'); if (how !== 'keys') chk(!o.keys && !/Mouse|WASD|Shift|\bskip\b/.test(o.said.join(' ')), how + ': no keyboard or mouse words'); else chk(/Mouse/.test(o.said[0]) && o.keys, 'keys: mouse and keys are named'); }
}
