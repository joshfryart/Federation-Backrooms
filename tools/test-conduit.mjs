// Conduit look (js/conduit.js, css/conduit.css): the pure helpers.   node tools/test.mjs --only conduit
//   conduitTests(fail): room colours stay in a readable range, key names become button names on a phone, duty stops sort by urgency,
//   and the list form of the conversation choices (js/wheel.js line*) opens, steps, picks and goes back.
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), imp = (p) => import(pathToFileURL(join(ROOT, p)).href);

export async function conduitTests(fail) {
  const ck = (c, m) => { if (!c) fail('conduit: ' + m); }, C = await imp('js/conduit.js'), W = await imp('js/wheel.js'), H = await imp('js/hud-duty.js');
  ck(!C.conduitOn(), 'off without a page');
  for (const c of [0x000000, 0xffffff, 0x18b8a8, 0xd84030, 0x5f82d8, '#f08a24']) { const p = C.pipeColours(c), l = C.toHsl(p.band)[2]; ck(l > 0.48 && l < 0.66 && C.toHsl(p.shade)[2] < l && C.toHsl(p.shine)[2] > l, `pipe colours for ${c}: ${JSON.stringify(p)}`); }
  { const [h, s, l] = C.toHsl('#5f82d8'); ck(C.fromHsl(h, s, l) === '#5f82d8', 'hsl round trip'); }
  ck(C.touchText('[E] Talk to Fraser') === 'Use: Talk to Fraser' && C.touchText('Press [RMB] to grab') === 'Press Grab to grab' && C.touchText('[Hold E] Repair') === 'Hold Use: Repair' && C.touchText('[3 items]') === '[3 items]', 'key names read as button names on a phone');
  ck(C.touchText('You take a glass. [G] put it down, or hand it to someone.') === 'You take a glass.' && C.touchText('Your hands are full (tray). [G] to put it down first.') === 'Your hands are full (tray). Put it down first.', `carrying reads as a sentence: ${C.touchText('Your hands are full (tray). [G] to put it down first.')}`);
  ck(C.touchText('Park grabs you from behind! [click] to break free') === 'Park grabs you from behind! Strike to break free' && C.touchText('[X] Scan · [click] strike') === 'More, Use tool: Scan · Strike', 'a click is the Strike button on a phone: ' + C.touchText('[X] Scan · [click] strike'));
  ck(C.touchText('Hold E at a door to pry it open.') === 'Hold Use at a door to pry it open.', 'a key named in plain words becomes the button too');
  ck(C.touchText('[LMB] strike · [RMB] grab') === 'Strike · Grab', `a button name is said once: ${C.touchText('[LMB] strike · [RMB] grab')}`);
  { const p = C.keyParts('[E] Open locker (2 items)'); ck(p.length === 2 && p[0].key === 'E' && p[1].text === 'Open locker (2 items)', 'prompt splits into key and words'); }
  ck(C.padName('E') === 'X' && C.padName('Hold E') === 'Hold X' && C.padName('LMB') === 'RT' && C.padName('U') === null, 'with a gamepad the prompt names the pad button');
  const D = { t: 100, entries: [], jobs: [], busy: null, loops: [{ id: 'a', label: 'Later', state: 'idle', next: 300, period: 200 }, { id: 'b', label: 'Soon', state: 'idle', next: 130, period: 200 }, { id: 'c', label: 'Due', state: 'due', dueAt: 90, period: 200 }] };
  const st = H.dutyStops(D); ck(st.map(s => s.id).join() === 'c,b,a' && st[0].next && !st[1].next && st[1].txt === 'in 0:30' && st[0].txt === '2:50 left', 'duty stops: due first, then the soonest ' + JSON.stringify(st.map(s => [s.id, s.txt])));
  { D.tasks = [{ id: 't0', task: 'Deliver the coil', room: 'lab', state: 'active' }]; D.placeOf = (r) => 'place ' + r; const q = H.dutyStops(D); ck(q.map(s => s.id).join() === 'c,t0,b,a' && q[0].where === 'place undefined' && !q[1].where, 'an open mission task is listed after what is due, and the first line says where: ' + JSON.stringify(q)); }
  const w = W.newWheel([{ id: 'hi', label: 'Hi' }, { id: 'ask', label: 'Ask', kids: [{ id: 'k0', label: 'One' }, { id: 'k1', label: 'Two', off: true, why: 'no' }] }, { id: 'x', label: 'X', off: true }]);
  ck(W.linePick(w, 0).item.id === 'hi' && W.linePick(w, 2).off.id === 'x' && W.linePick(w, 9) === null, 'line: pick, unavailable, out of range');
  ck(W.linePick(w, 1).open === 1 && W.lineItems(w).length === 2 && W.linePick(w, 0).item.id === 'k0' && W.linePick(w, 1).off.id === 'k1', 'line: a category opens its own list');
  ck(W.lineStep(w, 1) === 0 && W.lineStep(w, 1) === 1 && W.lineStep(w, 1) === 0 && W.lineBack(w) && w.sel === 1 && !W.lineBack(w), 'line: arrows wrap, Back returns to the category');
}
