// HUD for the player's billet (Systems Nominal): briefing screen, compact duty HUD (clock rings + task pips), the full
// duty board panel (tap J: swim lanes on a watch-long axis, click a block for exactly that block's verbs), the generic
// list menu (#bd-menu: talk / terminal / legacy duty lists, now clickable) and the end-of-run summary.
// DOM only; injects its own markup + CSS. Menus and the board are UI layers (js/ui-mode.js): opening one frees the
// cursor and pauses the world; Esc pops exactly one layer (one menu level), Backspace goes back.
// Keys (routed by js/menus.js): tap J board, hold J duty wheel; B cycles the compact HUD (rings / rings + labels / off).
// Repair-crew rows (js/repair.js via duty.repairRows: status doing / needs / enroute) show as their own lane + HUD pips.
import { Q_LABEL, QUALITIES, SHIP_SEC_PER_MIN } from './duty.js';
import { iconSvg, hasIcon } from './icons.js';
import { UIHUB } from './ui-mode.js';
import { conduitOn, padName, touchName, touchText } from './conduit.js';

const CSS = `
#bd-brief{position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;background:rgba(3,6,12,.9);font:14px/1.45 'Helvetica Neue',Arial,sans-serif;color:#e6eef7}
#bd-brief.show{display:flex}#bd-brief .card{width:min(720px,94vw);max-height:92vh;overflow:auto;border:1px solid rgba(150,180,210,.3);border-top:3px solid var(--lc1,#f2a03d);padding:22px 26px;background:rgba(8,12,20,.96)}
#bd-brief h2{margin:0 0 2px;font:800 24px var(--f-d,Arial);letter-spacing:.16em;text-transform:uppercase;color:var(--lc4,#ffd9a0)}#bd-brief .sub{opacity:.65;margin-bottom:12px}
#bd-brief h4{margin:14px 0 4px;font:700 11px var(--f-d,Arial);letter-spacing:.2em;text-transform:uppercase;color:var(--lc1,#f2a03d)}#bd-brief ul{margin:0;padding-left:18px}#bd-brief li{margin:2px 0}
#bd-brief button{margin-top:18px;padding:10px 26px;font:800 15px var(--f-d,Arial);letter-spacing:.18em;text-transform:uppercase;background:var(--lc1,#f2a03d);color:#08101a;border:0;cursor:pointer}
#bd-board{position:fixed;left:14px;top:92px;z-index:5;pointer-events:none;font:12px/1.3 'Helvetica Neue',Arial,sans-serif;color:#e6eef7;text-shadow:0 1px 2px #000}
#bd-board.off{display:none}
.dhud{display:inline-flex;flex-direction:column;padding:5px 9px 7px;background:rgba(5,8,14,.62);border-left:3px solid var(--lc1,#f2a03d);clip-path:polygon(0 0,calc(100% - 9px) 0,100% 9px,100% 100%,0 100%)}
.dhud .t{font:700 9px var(--f-d,Arial);letter-spacing:.2em;text-transform:uppercase;color:var(--lc1,#f2a03d);margin-bottom:3px;display:flex;gap:8px}.dhud .t em{font:9px var(--f-m,monospace);font-style:normal;color:#8fa0b6;letter-spacing:0}
.rings{display:flex;gap:6px}.rg{--c:#7e8ea6;position:relative;width:44px;text-align:center}
.rg svg.r{width:40px;height:40px;display:block;margin:0 auto;transform:rotate(-90deg)}.rg .tr{fill:rgba(5,8,14,.7);stroke:#1f2b3d;stroke-width:4}.rg .pg{fill:none;stroke:var(--c);stroke-width:4}
.rg .ic{position:absolute;left:0;right:0;top:10px;display:grid;place-items:center;color:var(--c)}.rg .ic .ico{width:18px;height:18px}
.rg small{display:block;font:700 9px var(--f-m,monospace);color:var(--c);margin-top:1px}.rg .lb{display:block;font:9px var(--f-d,Arial);letter-spacing:.04em;color:#cfe0f0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:56px;margin:0 -6px}
.rg.s-due{--c:#ffb347}.rg.s-overdue{--c:#ff5a4a}.rg.s-doing{--c:#8fd8ff}.rg.s-done{--c:#4fd18b}.rg.s-delegated{--c:#b79cff}.rg.s-pending{--c:#7e8ea6}.rg.s-rushed{--c:#c8d94a}.rg.s-faked{--c:#d38bff}.rg.s-skipped,.rg.s-missed{--c:#6b7586}
.rg.s-overdue svg.r{animation:bdpulse 1s ease-in-out infinite}.rg.s-due svg.r{animation:bdpulse 1.8s ease-in-out infinite}
@keyframes bdpulse{50%{filter:drop-shadow(0 0 5px var(--c))}}body.reduce-motion .rg svg.r{animation:none!important}@media (prefers-reduced-motion:reduce){.rg svg.r{animation:none!important}}
.pipsrow{display:flex;gap:4px;align-items:center;margin-top:5px;font:9px var(--f-m,monospace);color:#8fa0b6}
.pipsrow i{width:8px;height:8px;border:1.5px solid #7e8ea6;transform:rotate(45deg);display:inline-block}.pipsrow i.d{background:#4fd18b;border-color:#4fd18b}.pipsrow i.a{border-color:#ffb347;background:#ffb347}.pipsrow i.m{border-color:#ff5a4a;background:#ff5a4a}
.pipsrow .ico{width:12px;height:12px;color:#ffb347}.pipsrow .rp{display:inline-flex;align-items:center;gap:2px;color:#8fd8ff}.pipsrow .rp.needs{color:#ff7a6b}
#bd-menu{position:fixed;left:50%;bottom:20%;transform:translateX(-50%);z-index:9;display:none;min-width:min(420px,90vw);background:rgba(4,7,13,.94);border:1px solid rgba(150,180,210,.3);border-top:3px solid var(--lc1,#f2a03d);padding:12px 16px;font:13px/1.5 'Helvetica Neue',Arial,sans-serif;color:#e6eef7}
#bd-menu.show{display:block}#bd-menu h3{margin:0 0 6px;font:700 12px var(--f-d,Arial);letter-spacing:.18em;text-transform:uppercase;color:var(--lc4,#ffd9a0);display:flex;gap:8px;align-items:center}#bd-menu h3 img{width:28px;height:28px;border:1px solid #345}
#bd-menu .o{cursor:pointer;padding:1px 4px;display:flex;gap:6px;align-items:center}#bd-menu .o:hover{background:rgba(242,160,61,.14)}#bd-menu .o b{display:inline-block;min-width:18px;color:var(--lc1,#f2a03d)}#bd-menu .o.off{opacity:.45}#bd-menu .o.info{cursor:default}#bd-menu .o img{width:22px;height:22px}#bd-menu .o .ico{width:16px;height:16px;color:#9fd0ee}#bd-menu .hint{font-size:11px;opacity:.55;margin-top:6px}
#bd-hint{position:fixed;left:50%;bottom:15%;transform:translateX(-50%);z-index:5;pointer-events:none;font:700 12px var(--f-d,Arial);letter-spacing:.14em;text-transform:uppercase;color:#ffe9a8;background:rgba(5,8,14,.7);padding:4px 12px;display:none;align-items:center;gap:6px}#bd-hint .ico{width:16px;height:16px}
#bd-end{position:fixed;inset:0;z-index:21;display:none;align-items:center;justify-content:center;background:rgba(3,6,12,.92);font:14px/1.45 'Helvetica Neue',Arial,sans-serif;color:#e6eef7}#bd-end.show{display:flex}
#bd-end .card{width:min(720px,94vw);max-height:92vh;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box;border:1px solid rgba(150,180,210,.3);border-top:3px solid #ff5a4a;padding:22px 26px;background:rgba(8,12,20,.97)}
#bd-end .scr{overflow:auto;min-height:0;flex:1 1 auto}#bd-end .acts{flex:none;max-height:42vh;overflow:auto}#bd-end .acts small{display:block;color:inherit!important;font-size:.8em;font-weight:600;opacity:.8}#bd-end .acts.pick{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:6px}#bd-end .acts.pick button{margin:0!important}#bd-end .tiles{display:flex;gap:8px;margin:12px 0}#bd-end .tiles>div{flex:1;padding:8px 6px;text-align:center;border-radius:8px;background:rgba(255,255,255,.08)}#bd-end .tiles b{display:block;font-size:1.5em;line-height:1.1;white-space:nowrap}#bd-end .tiles .bad b{color:#ff9d8f}#bd-end .c b{display:block}#bd-end .merit{height:10px;margin:4px 0 6px;border-radius:5px;background:rgba(255,255,255,.14);overflow:hidden}#bd-end .merit i{display:block;height:100%;background:#ffd23a}#bd-end summary{cursor:pointer;padding:8px 0;font-weight:700}
#bd-end h2{margin:0 0 6px;font:800 24px var(--f-d,Arial);letter-spacing:.16em;text-transform:uppercase;color:#ff8a7a}#bd-end h4{margin:14px 0 4px;font:700 11px var(--f-d,Arial);letter-spacing:.2em;text-transform:uppercase;color:var(--lc1,#f2a03d)}
#bd-end .c{padding:3px 0 3px 12px;border-left:2px solid #567;margin:2px 0;font-size:13px}#bd-end button{margin:14px 10px 0 0;padding:9px 18px;font:700 13px var(--f-d,Arial);letter-spacing:.14em;text-transform:uppercase;background:#1b2a3c;color:#e6eef7;border:1px solid #567;cursor:pointer}#bd-end button:hover{background:var(--lc1,#f2a03d);color:#08101a}
#bd-panel{position:fixed;inset:5% 3% 6% 3%;z-index:10;display:none;flex-direction:column;background:rgba(7,11,19,.985);border:1px solid rgba(150,180,210,.26);border-top:3px solid var(--lc1,#f2a03d);font:12px/1.35 'Helvetica Neue',Arial,sans-serif;color:#e8eef6}
#bd-panel.show{display:flex}#bd-panel .ph{display:flex;align-items:center;gap:10px;padding:7px 12px;border-bottom:1px solid rgba(150,180,210,.26)}#bd-panel .ph h3{margin:0;font:700 13px var(--f-d,Arial);letter-spacing:.16em;text-transform:uppercase;color:#ffd9a0}
#bd-panel .x{margin-left:auto;background:none;border:1px solid rgba(150,180,210,.26);padding:1px 8px;font:11px var(--f-m,monospace);color:#8fa0b6;cursor:pointer}
#bd-panel .pb{position:relative;overflow:auto;padding:10px 12px;flex:1}#bd-panel .ico{width:1.3em;height:1.3em;vertical-align:-.3em}
.dp-hd{display:flex;gap:12px;align-items:center;margin-bottom:10px;flex-wrap:wrap}.dp-hd img{width:46px;height:46px;border:1px solid rgba(150,180,210,.3)}
.dp-hd b{font:800 15px var(--f-d,Arial);letter-spacing:.1em;text-transform:uppercase;color:#ffd9a0;display:block}.dp-hd small{color:#8fa0b6;font-size:11px}
.dp-sc{margin-left:auto;display:flex;gap:14px;align-items:center}.dp-sc div{text-align:center;font:9px var(--f-d,Arial);letter-spacing:.14em;text-transform:uppercase;color:#8fa0b6}.dp-sc b{display:block;font:800 18px var(--f-m,monospace);color:#e8eef6;letter-spacing:0}
.lanes{position:relative;display:grid;grid-template-columns:150px 1fr;font-size:11px}
.lanes .lh{padding:3px 6px 3px 0;display:flex;align-items:center;gap:6px;border-top:1px solid rgba(255,255,255,.07);height:34px;overflow:hidden;box-sizing:border-box}
.lanes .lh.grp{height:20px;font:700 9px var(--f-d,Arial);letter-spacing:.18em;text-transform:uppercase;color:var(--lc1,#f2a03d);border-top:1px solid rgba(150,180,210,.26);margin-top:4px}
.lanes .lh>span{min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.lanes .lh small{overflow:hidden;text-overflow:ellipsis;color:#8fa0b6;display:block;font-size:9px;line-height:1.1;white-space:nowrap}.lanes .lh img{width:24px;height:24px;flex:none;border:1px solid #345}.lanes .lh .ico{flex:none;color:#cfe0f0}
.lanes .ln{position:relative;height:34px;box-sizing:border-box;border-top:1px solid rgba(255,255,255,.07);background:repeating-linear-gradient(90deg,transparent 0 calc(5% - 1px),rgba(255,255,255,.05) calc(5% - 1px) 5%)}
.lanes .ln.grp{height:20px;border-top:1px solid rgba(150,180,210,.26);margin-top:4px;background:none}
.lanes .axis{height:18px;position:relative;font:9px var(--f-m,monospace);color:#8fa0b6}.lanes .axis span{position:absolute;transform:translateX(-50%);top:2px}
.blk{--c:#7e8ea6;position:absolute;top:4px;bottom:4px;display:flex;align-items:center;gap:4px;padding:0 5px;background:color-mix(in srgb,var(--c) 22%,#0a1019);border:1.5px solid var(--c);color:#fff;font:700 10px var(--f-d,Arial);letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-align:left;cursor:pointer;clip-path:polygon(0 0,calc(100% - 6px) 0,100% 6px,100% 100%,0 100%)}
.blk .ico{width:13px;height:13px;color:var(--c);flex:none}.blk.nar span{display:none}.blk.nar{justify-content:center;padding:0}
.blk:hover,.blk.sel{outline:2px solid #fff;outline-offset:1px;z-index:3}
.blk.s-pending{border-style:dashed}.blk.s-due,.blk.s-active{--c:#ffb347;background:color-mix(in srgb,#ffb347 35%,#0a1019)}.blk.s-overdue,.blk.s-needs{--c:#ff5a4a;background:color-mix(in srgb,#ff5a4a 40%,#0a1019)}
.blk.s-doing,.blk.s-working{--c:#8fd8ff;background:repeating-linear-gradient(135deg,rgba(143,216,255,.3) 0 6px,rgba(143,216,255,.1) 6px 12px)}
.blk.s-done{--c:#4fd18b}.blk.s-rushed{--c:#c8d94a}.blk.s-faked{--c:#d38bff}.blk.s-skipped,.blk.s-missed{--c:#6b7586;border-style:dotted;opacity:.8}.blk.s-delegated{--c:#b79cff}.blk.s-enroute{--c:#8fd8ff;border-style:dashed}
.dp-now{position:absolute;top:0;bottom:0;width:0;border-left:2px solid #ff6b5a;z-index:2;pointer-events:none}.dp-now::before{content:'NOW';position:absolute;top:-1px;left:3px;font:700 8px var(--f-m,monospace);color:#ff6b5a}
.dp-band{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(135deg,rgba(255,179,71,.14) 0 6px,rgba(255,179,71,.05) 6px 12px);border-left:1px solid #ffb347;border-right:1px solid #ffb347;pointer-events:none;z-index:1}
.dp-band span{position:absolute;top:1px;left:4px;font:700 8px var(--f-d,Arial);letter-spacing:.14em;color:#ffb347;text-transform:uppercase;display:flex;gap:3px;align-items:center}
.dp-pop{position:absolute;z-index:6;background:#0a111c;border:1px solid var(--lc1,#f2a03d);padding:9px 10px;width:min(340px,92%);box-shadow:0 8px 30px #000a}
.dp-pop h4{margin:0 0 2px;font:700 12px var(--f-d,Arial);letter-spacing:.12em;text-transform:uppercase;color:#ffd9a0}.dp-pop small{color:#8fa0b6;display:block;margin-bottom:6px;font-size:11px}
.dp-pop .row{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px}.dp-pop .lbl{font:700 9px var(--f-d,Arial);letter-spacing:.16em;color:var(--lc1,#f2a03d);text-transform:uppercase;margin:4px 0 3px}
.dp-pop .x{float:right;background:none;border:1px solid rgba(150,180,210,.26);font:10px var(--f-m,monospace);padding:0 6px;color:#8fa0b6;cursor:pointer}
.act{display:flex;flex-direction:column;align-items:center;gap:2px;min-width:62px;padding:5px 8px;background:rgba(255,255,255,.05);border:1px solid rgba(150,180,210,.26);color:#e8eef6;font:9px var(--f-d,Arial);letter-spacing:.1em;text-transform:uppercase;cursor:pointer}
.act .ico{width:22px;height:22px}.act:hover{border-color:var(--lc1,#f2a03d);background:rgba(242,160,61,.14)}.act.off{opacity:.4;pointer-events:none}.act img{width:26px;height:26px}.act em{font-style:normal;opacity:.6;letter-spacing:0;text-transform:none}
.dp-legend{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px;font:9px var(--f-d,Arial);letter-spacing:.08em;text-transform:uppercase;color:#8fa0b6}.dp-legend span{display:flex;align-items:center;gap:5px}.dp-legend i{width:20px;height:10px;border:1.5px solid var(--c);background:color-mix(in srgb,var(--c) 25%,transparent)}
`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ico = (n, o) => iconSvg(n, o);
const SYS_ICON = { hydro: 'arboretum', computer: 'datacore', transport: 'transporter', lifts: 'lift', replicators: 'replicator', alert: 'red' };
/** icon for a duty loop / task: its ship system, else a verb guessed from the label, else its room */
export function loopIcon(l) {
  const s = SYS_ICON[l.sys] || l.sys; if (s && hasIcon(s)) return s;
  const lab = (l.label || l.task || '').toLowerCase();
  for (const [re, n] of [[/log|record|report/, 'log'], [/patrol|walk|round/, 'patrol'], [/scan|survey/, 'scan'], [/calib|align|tune/, 'calib'], [/clean|mop|wash/, 'clean'], [/restock|stock|inventory/, 'restock'], [/deliver|carry|haul/, 'deliver'], [/repair|fix|maint/, 'repair'], [/inspect|check/, 'inspect']]) if (re.test(lab)) return n;
  return hasIcon(l.room) ? l.room : 'duty';
}
const STC = { pending: '#7e8ea6', due: '#ffb347', overdue: '#ff5a4a', doing: '#8fd8ff', done: '#4fd18b', rushed: '#c8d94a', faked: '#d38bff', skipped: '#6b7586', delegated: '#b79cff' };
const Q2ST = { proper: 'done', rushed: 'rushed', faked: 'faked', skipped: 'skipped', missed: 'missed' };
const ST_ICON = { done: 'check', rushed: 'rush', faked: 'fake', skipped: 'skip', missed: 'x', delegated: 'delegate', doing: 'clock', working: 'person', due: 'clock', overdue: 'alert', pending: 'clock', active: 'clock', needs: 'box', enroute: 'patrol' };
const fmtLeft = (s) => s >= 60 ? Math.ceil(s / 60) + 'm' : Math.max(0, Math.ceil(s)) + 's';
const mmss = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/** display state of a loop right now */
export function loopState(D, l) {
  if (l.state === 'doing') return 'doing'; if (l.state === 'delegated') return 'delegated';
  if (l.state === 'due') return D.status ? D.status(l) : (D.t - l.dueAt > 60 ? 'overdue' : 'due');
  const e = D.entries.length && D.entries[D.entries.length - 1]?.loop === l.id ? D.entries[D.entries.length - 1] : [...D.entries].reverse().find(x => x.loop === l.id);
  if (e && D.t - e.t < 8 && !e.by) return Q2ST[e.q] || 'done';
  return 'pending';
}
/** one clock ring's numbers: { st, frac, txt } */
export function ringFor(D, l) {
  const st = loopState(D, l), per = l.period || 120;
  if (st === 'pending') { const left = l.next - D.t; return { st, frac: Math.max(0, Math.min(1, 1 - left / per)), txt: fmtLeft(left) }; }
  if (st === 'due') { const win = per * 0.9; return { st, frac: Math.max(0, Math.min(1, 1 - (D.t - l.dueAt) / win)), txt: fmtLeft(win - (D.t - l.dueAt)) }; }
  if (st === 'overdue') return { st, frac: 1, txt: '!' };
  if (st === 'doing') { const b = D.busy; return { st, frac: b ? Math.max(0, Math.min(1, 1 - b.left / (b.total || 1))) : 0.5, txt: '…' }; }
  if (st === 'delegated') { const j = D.jobs.find(x => x.delegateOf === l.id); return { st, frac: 0.6, txt: j ? (j.person.family || j.person.short || '').slice(0, 3) : '…' }; }
  return { st, frac: 1, txt: st === 'done' ? '✓' : st === 'missed' ? '✗' : '·' };
}

const DUE_RANK = { doing: 0, overdue: 1, due: 2, task: 3, pending: 4, delegated: 5 };
/** the duty rounds as stops on the pipe (js/conduit.js look), most urgent first: { id, label, icon, st, txt, next } */
export function dutyStops(D, max = 4) {
  const rows = D.loops.map(l => {
    const st = loopState(D, l), sec = st === 'pending' ? l.next - D.t : st === 'due' ? (l.period || 120) * 0.9 - (D.t - l.dueAt) : st === 'doing' ? D.busy?.left ?? 0 : 0, r = ringFor(D, l);
    return { id: l.id, label: l.label, room: l.room, icon: loopIcon(l), st, sec, txt: st === 'pending' ? `in ${mmss(sec)}` : st === 'due' ? `${mmss(sec)} left` : st === 'overdue' ? 'Late' : st === 'doing' ? `${mmss(sec)} to go` : st === 'delegated' ? r.txt : st === 'done' ? 'Done' : st[0].toUpperCase() + st.slice(1) };
  });
  for (const t of D.tasks || []) if (t.state === 'active') rows.push({ id: t.id, label: t.task, room: t.room, icon: 'mission', st: 'task', sec: 1e5, txt: 'Mission task' });
  const rank = (r) => DUE_RANK[r.st] ?? -1;   // a round just finished stays on top for the few seconds its result shows
  rows.sort((a, b) => rank(a) - rank(b) || a.sec - b.sec); return rows.slice(0, max).map((r, i) => ({ ...r, next: i === 0, where: i === 0 && r.st !== 'done' ? D.placeOf?.(r.room) || '' : '' }));
}

/** on an away site: what is still lying there, or the way home. The watch and its rounds wait until you are back (js/main.js simTick) */
export function awayStops(D, trip) {
  const n = trip.finds.length, got = trip.finds.filter(f => f.got).length, left = got < n;
  return [{ id: 'away', label: left ? 'Pick up the finds' : trip.by === 'shuttle' ? 'Walk back to the shuttle' : 'Beam home', icon: 'star', st: left ? 'doing' : 'done', txt: n ? `${got} of ${n}` : 'Nothing here', next: true, where: '' }];
}
/** free roam (js/roam.js): how the mission stands, the work you picked, and the last thing someone finished */
export function roamStops(D) {
  const pr = D.missionProgress(), k = D.picked, last = D.crew.last, b = D.busy, out = [{ id: 'mission', label: D.crew.breakLeft > 0 ? 'Mission complete' : MISSION_NAME(D.mission), icon: 'mission', st: 'doing', txt: D.crew.breakLeft > 0 ? 'The next one is coming' : `Crew: ${pr.done} of ${pr.total} jobs done`, roam: true }];
  if (k) out.unshift({ id: k.id, label: k.label || k.task, icon: loopIcon(k), st: b ? 'doing' : 'due', txt: b ? `${mmss(b.left)} to go` : D.placeOf?.(k.room) || 'You picked this', next: true, where: b ? D.placeOf?.(k.room) || '' : '', roam: true });
  else if (last && D.t - last.t < 40 && last.person !== D.player) out.push({ id: 'last', label: last.label, icon: 'person', st: 'done', txt: `Done by ${last.person.short}`, roam: true });
  return out;
}
/** career (js/career.js): what your boss wants from you now with the time left, and how the day stands */
export function careerStops(D) {
  const o = D.order, b = D.boss, k = D.picked, name = b?.short || 'your boss', at = (r) => D.placeOf?.(r) || r, row = (id, label, icon, st, txt, x = {}) => ({ id, label, icon, st, txt, next: true, roam: true, ...x }), out = [];
  const ep = D.ep?.s; if (D.shift === 'report') out.push(row('report', `Report to ${name}`, 'person', 'due', at(D.meetRoom)));
  else if (o?.state === 'asked') out.push(row('order', o.label, o.offer ? loopIcon(o.offer.src) : 'mission', 'due', `${name} wants an answer`, { where: at(o.room) }));
  else if (o) out.push(row('order', o.label, o.offer ? loopIcon(o.offer.src) : 'mission', D.working || D.busy ? 'doing' : o.called ? 'overdue' : 'due', D.busy ? `${mmss(D.busy.left)} to go` : D.working && !D.ep?.racing ? 'Take your time' : `${mmss(Math.max(0, o.left))} left`, { where: at(o.room) }));
  else if (k) out.push(row(k.id, k.label || k.task, loopIcon(k), D.busy ? 'doing' : 'due', D.busy ? `${mmss(D.busy.left)} to go` : at(k.room)));
  else if (ep?.stage === 'evening') out.push(row('off', 'Ask around', 'person', 'doing', ep.heard.length < 2 ? `${ep.heard.length} of 2 stories heard` : 'You have heard enough'));
  else if (ep?.stage === 'close') out.push(row('off', 'See who woke up', 'heart', 'doing', at('mess')));
  else if (D.shift === 'off') out.push(row('off', 'Off duty', 'heart', 'doing', 'Turn in when you like'));
  else out.push(row('wait', 'Between jobs', 'clock', 'doing', `${name} will call you`));
  out.push({ id: 'day', label: `Day ${D.file?.day || 1}`, icon: 'star', st: 'done', txt: ((n) => `${n} career point${n === 1 ? '' : 's'}`)(Math.max(0, (D.file?.points || 0) + D.points)), roam: true }); return out;
}
export const MISSION_NAME = (m) => { const t = String(m || '').replace(/_/g, ' '); return t[0]?.toUpperCase() + t.slice(1); };

export class DutyHUD {
  constructor(o = {}) {
    this.o = o; this.duty = null; this.menuStack = []; this.big = false; this.hudMode = 0; this.pop = null;
    if (typeof document === 'undefined') return;
    if (!document.getElementById('bd-css')) { const st = document.createElement('style'); st.id = 'bd-css'; st.textContent = CSS; document.head.appendChild(st); }
    const mk = (id, html = '', cls = '') => { document.getElementById(id)?.remove(); const d = document.createElement('div'); d.id = id; if (cls) d.className = cls; d.innerHTML = html; document.body.appendChild(d); return d; };
    this.brief = mk('bd-brief'); this.boardEl = mk('bd-board'); this.menuEl = mk('bd-menu', '', 'ui-layer'); this.hintEl = mk('bd-hint'); this.endEl = mk('bd-end'); this.panelEl = mk('bd-panel', '', 'ui-layer');
    this.panelEl.setAttribute('role', 'dialog'); this.panelEl.setAttribute('aria-label', 'Duty board');
    this.menuEl.addEventListener('mousedown', (e) => { e.stopPropagation(); const r = e.target.closest('.o'); if (r) this.choose(+r.dataset.i); });
    this.panelEl.addEventListener('mousedown', (e) => { e.stopPropagation(); this.panelClick(e); });
    this.key = (e) => this.onKey(e); addEventListener('keydown', this.key, true);
  }
  get ui() { return this.o.ui || UIHUB.ui; }
  get PT() { return this.o.portraits || UIHUB.portraits; }
  destroy() { if (typeof document === 'undefined') return; removeEventListener('keydown', this.key, true); if (this.menuOpen) this.closeMenu(); if (this.boardOpen) this.closeBoard(); for (const e of [this.brief, this.boardEl, this.menuEl, this.hintEl, this.endEl, this.panelEl]) e.remove(); }
  attach(duty) { this.duty = duty; this.closeMenu(); this.closeBoard(); this.endEl?.classList.remove('show'); }
  get menuOpen() { return !!this.menuEl && this.menuEl.classList.contains('show'); }
  get boardOpen() { return !!this.panelEl && this.panelEl.classList.contains('show'); }
  showBriefing(b, onBegin) {
    this.brief.innerHTML = `<div class="card"><div class="bdc"><h2>${esc(b.rank)} ${esc(b.given ? b.given + ' ' + b.family : b.name.replace(/^\S+\s/, ''))}</h2><div class="sub">${esc(b.title)} · reports to ${esc(b.boss)}${b.subs ? ` · ${b.subs} under your command` : ''}</div>
      <h4>Mission</h4><div>${esc(b.missionText[0].toUpperCase() + b.missionText.slice(1))}.</div><h4>Your role</h4><div>${esc(b.role)}</div>
      <h4>Your duty rounds</h4><ul>${b.loops.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <h4>Mission tasks</h4><ul>${b.tasks.map(x => `<li>${esc(x)}</li>`).join('') || '<li>None assigned.</li>'}</ul>
      <h4>How you can play it</h4><ul>${b.can.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${b.tempt ? `<h4>Temptation</h4><div>${esc(b.tempt)}</div>` : ''}
      <h4>First minute</h4><div>A step-by-step guide runs at the top of the screen. Just do what it says.${document.body.classList.contains('touch') ? '' : ' <b>?</b> shows the controls any time.'}</div>${document.body.classList.contains('touch') ? '' : '<h4>Keys</h4><div>WASD move · mouse look · Shift run · E use · M map · Tab ship status · Hold Q quick wheel · J duty board (hold: duty wheel) · H radio (hold: radio wheel) · V tools · 1-9 belt · K alerts · L comm log · P pause</div>'}</div><button id="bd-go">Begin watch</button></div>`;
    this.brief.classList.add('show'); const go = () => { this.brief.classList.remove('show'); onBegin?.(); };
    this.brief.querySelector('#bd-go').onclick = go; this._brGo = go;
  }
  get briefing() { return !!this.brief && this.brief.classList.contains('show'); }

  // ---- generic list menu (talk / terminal / legacy duty lists): one UI layer; Esc / Backspace pop one level
  openMenu(title, opts, hint = '', o = {}) {
    const first = !this.menuStack.length; this.menuStack.push({ title, opts, hint, person: o.person || null }); this.renderMenu();
    if (first) this.ui?.open('menu', { close: () => this.closeMenu(true), back: () => { this.back(true); return this.menuOpen; }, key: (e) => this.menuKey(e) });
  }
  closeMenu(fromUI = false) { const was = this.menuOpen || this.menuStack.length; this.menuStack = []; this.menuEl?.classList.remove('show'); if (typeof document !== 'undefined') document.body.classList.remove('bd-menu-open'); if (was && !fromUI) this.ui?.closed('menu'); }
  back(fromUI = false) { this.menuStack.pop(); if (this.menuStack.length) this.renderMenu(); else this.closeMenu(fromUI); }
  renderMenu() {
    const m = this.menuStack[this.menuStack.length - 1]; if (!m || !this.menuEl) return;
    const face = m.person && this.PT ? this.PT.img(m.person, 28, 'mp') : '';
    this.menuEl.innerHTML = `<h3>${face}${esc(String(m.title).replace(/ — /g, ', '))}</h3>` + m.opts.map((o, i) => `<div class="o${o.info ? ' info' : o.off ? ' off' : ''}" data-i="${i}">${o.info ? '' : `<b>${i + 1}</b>`}${o.person && this.PT ? this.PT.img(o.person, 22, 'op') : o.icon ? ico(o.icon) : ''}<span>${esc(String(o.label).replace(/ — /g, ', '))}${o.note ? ` <small style="opacity:.7">${esc(o.note)}</small>` : ''}</span></div>`).join('') + `<div class="hint">${esc(document.body.classList.contains('touch') ? touchText(String(m.hint || '').split(' · ').filter(t => !/\b(digit|Esc|Backspace)\b/.test(t)).join(' · ')) : m.hint || 'digit or click · Backspace back · Esc closes')}</div>`;
    this.menuEl.classList.add('show'); document.body.classList.add('bd-menu-open');
  }
  choose(i) { const m = this.menuStack[this.menuStack.length - 1], o = m?.opts[i]; if (!o || o.off || o.info) return false;   /* info: a line to read, not to choose */ if (o.keepOpen) o.run?.(); else { this.closeMenu(); o.run?.(); } return true; }
  menuKey(e) { const d = /^(?:Digit|Numpad)(\d)$/.exec(e.code); if (d) { this.choose(+d[1] - 1); return true; } return false; }
  onKey(e) {
    if (this.briefing) { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); e.stopImmediatePropagation(); this._brGo?.(); } return; }
    const ph = this.o.getPhase?.(); if (ph !== 'play') { if (ph !== 'paused') { if (this.menuOpen) this.closeMenu(); if (this.boardOpen) this.closeBoard(); } return; }
    if (this.ui) return;   // js/menus.js routes keys to the UI layers (J / B / digits / Esc / Backspace)
    if (this.menuOpen) {   // fallback without the UI router: the old behaviour
      if (e.code === 'Escape' || e.code === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); this.back(); }
      else if (this.menuKey(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyJ') { e.stopImmediatePropagation(); this.o.onMenu?.(); } else if (e.code === 'KeyB') this.cycleHud();
  }
  cycleHud() { this.hudMode = (this.hudMode + 1) % 3; this.big = this.hudMode === 1; this.renderBoard(); }

  // ---- compact HUD (called each frame by main; also refreshed while the world is paused)
  update(dt) {
    if (!this.duty || !this.boardEl) return; this._t = (this._t || 0) - dt; if (this._t > 0) return; this._t = 0.25; this.renderBoard();
    if (this.boardOpen && !this.pop && (this._pt = (this._pt || 0) - 0.25) <= 0) { this._pt = 1; this.renderPanel(); }
  }
  repairs() { try { return this.duty?.repairRows?.() || []; } catch { return []; } }
  renderBoard() {
    const D = this.duty; if (!D || !this.boardEl) return;
    this.boardEl.classList.toggle('off', this.hudMode === 2); if (this.hudMode === 2) return;
    if (conduitOn()) { this.renderStops(D); return; }
    const C = 2 * Math.PI * 16, rings = D.loops.map(l => { const r = ringFor(D, l); return `<div class="rg s-${r.st}" title="${esc(l.label)} · ${r.st}"><svg class="r" viewBox="0 0 40 40"><circle class="tr" cx="20" cy="20" r="16"/><circle class="pg" cx="20" cy="20" r="16" stroke-dasharray="${(C * r.frac).toFixed(1)} ${C.toFixed(1)}"/></svg><span class="ic">${ico(loopIcon(l))}</span><small>${esc(r.txt)}</small>${this.big ? `<span class="lb">${esc(l.label)}</span>` : ''}</div>`; }).join('');
    const pips = D.tasks.map(t => `<i class="${t.state === 'done' ? 'd' : t.state === 'missed' ? 'm' : t.state === 'active' ? 'a' : ''}" title="${esc(t.task)}"></i>`).join('');
    const rep = this.repairs().map(r => `<span class="rp ${r.status}" title="${esc(r.label)} · ${r.status}">${ico(r.status === 'needs' ? 'box' : 'repair')}</span>`).join('');
    const alert = UIHUB.menus?.alertTop?.();
    this.boardEl.innerHTML = `<div class="dhud"><div class="t">Duty <em>${mmss(D.t)}${D.shiftLen ? ' / ' + mmss(D.shiftLen) : ''}</em></div><div class="rings">${rings}</div><div class="pipsrow">${pips}${D.tasks.length ? `<span>&nbsp;${D.tasks.filter(t => t.state === 'done').length}/${D.tasks.length}</span>` : ''}${rep}${alert ? `<span style="color:${alert.colour || '#ffb347'}">${ico('alert')}</span>` : ''}</div></div>`;
  }
  /** the duty rounds as boxes bolted to the left pipe; hudMode 1 (key B) = times only */
  renderStops(D) {
    const done = D.tasks.filter(t => t.state === 'done').length, bad = D.tasks.some(t => t.state === 'missed'), reps = this.repairs(), alert = UIHUB.menus?.alertTop?.();
    const trip = UIHUB.menus?.G?.away?.trip, rows = (trip ? awayStops(D, trip) : D.career ? careerStops(D) : D.roam ? roamStops(D) : dutyStops(D)).map(r => `<div class="cds s-${r.st}${r.next ? ' nx' : ''}${r.roam ? ' rm' : ''}"${!trip && !r.roam && r.room && r.room !== 'any' ? ` data-go="${esc(r.id)}"` : ''}><i></i><div class="bx">${ico(r.icon)}<span><b>${esc(r.label)}</b><em>${esc(r.txt)}</em>${r.where ? `<small>${esc(r.where)}</small>` : ''}</span></div></div>`); if (!trip) rows.splice(1, 0, this.faultRow(D)); const h = rows.join('')
      + (D.tasks.length ? `<div class="cds tk${bad ? ' bad' : ''}"><i></i><div class="bx">${ico('mission')}<span>Tasks ${done} of ${D.tasks.length}</span>${reps.map(r => `<span class="rp ${r.status}" title="${esc(r.label)} · ${r.status}">${ico(r.status === 'needs' ? 'box' : 'repair')}</span>`).join('')}${alert ? `<span style="color:${alert.colour || '#ffb347'}">${ico('alert')}</span>` : ''}</div></div>` : '');
    if (h === this._stops && this.boardEl.firstChild) return; this._stops = h; this.boardEl.innerHTML = `<div class="cdu${this.big ? ' small' : ''}">${h}</div>`;
  }
  /** a quick tap on one of the boxes (js/touch.js; they take no touches themselves, so the stick still works under them): the guide leads there */
  tapStop(x, y) {
    const N = UIHUB.menus?.G?.nav; if (!N?.setPin || !this.boardEl || !conduitOn() || this.hudMode === 2) return false;
    const el = [...this.boardEl.querySelectorAll('.cds[data-go], .cds[data-fault]')].find(e => { const r = e.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }); if (!el) return false;
    if (el.dataset.fault) return !!N.pinFault(el.dataset.fault);
    const it = N.items?.find(i => i.id === el.dataset.go); if (!it) return false;
    N.setPin({ kind: it.kind, id: it.id, room: it.room, label: it.label, icon: it.icon, ahead: !it.due }); return true;   // 'ahead': picked before it was due
  }
  /** phones have no fault list in the corner, so what is broken gets a row under the first round */
  faultRow(D) {
    const F = D.broken?.() || [], f = F[0]; if (!f || !document.body.classList.contains('touch')) return '';
    const N = UIHUB.menus?.G?.nav, m = N?.pin?.sys === f.id && N.route ? Math.round(N.route.len * N.TS) : f.d;   // on the way there: the same metres as the compass
    return `<div class="cds s-fault" data-fault="${esc(f.id)}"><i></i><div class="bx"><span><b>${esc(f.name)} ${f.offline ? 'is out' : 'is failing'}</b><em>${m < 2 ? 'Here' : `${m} m`}${F.length > 1 ? `, ${F.length - 1} more` : ''}</em></span></div></div>`;
  }
  setHint(t, icon = null) { if (!this.hintEl) return; const html = t ? (icon ? ico(icon) : '') + `<span>${conduitOn() ? esc(t).replace(/\[([^\]]{1,10})\]/g, (all, k) => `<kbd>${(document.body.classList.contains('pad-on') ? padName(k) : document.body.classList.contains('touch') && touchName(k)) || { LMB: 'Left click', RMB: 'Right click' }[k] || k}</kbd>`) : esc(t)}</span>` : ''; if (html === this._hint) return; this._hint = html;   /* asked every frame: the same words again would only restyle the page */ this.hintEl.innerHTML = html; this.hintEl.style.display = t ? 'flex' : 'none'; }

  // ---- full board panel (tap J): swim lanes
  openBoard() { if (!this.duty || !this.panelEl) return; if (this.duty.roam) { this.o.onMenu?.(); return; }   /* free roam has no board: the same key offers work to pick up (js/main.js roamMenu) */ this.pop = null; this.panelEl.classList.add('show'); this.renderPanel(); this.ui?.open('board', { close: () => this.closeBoard(true), back: () => { if (this.pop) { this.pop = null; this.renderPanel(); return true; } this.closeBoard(true); return false; }, key: (e) => this.boardKey(e), toggle: 'KeyJ' }); }
  closeBoard(fromUI = false) { if (!this.panelEl) return; const was = this.boardOpen; this.panelEl.classList.remove('show'); this.pop = null; if (was && !fromUI) this.ui?.closed('board'); }
  toggleBoard() { if (this.duty?.roam && this.menuOpen) { this.closeMenu(); return; } if (this.boardOpen) this.closeBoard(); else this.openBoard(); }
  boardKey(e) { if (this.pop && /^(?:Digit|Numpad)(\d)$/.test(e.code)) { const b = this.panelEl.querySelectorAll('.dp-pop .act:not(.off)')[+e.code.slice(-1) - 1]; if (b) { this.act(b.dataset.do, b.dataset.k); return true; } } return false; }
  /** model of the swim lanes (tests read it): { t0, t1, now, lanes:[{ kind, id, label, icon, sub, person, blocks:[{ k, a, b, st, label, ref }] }], band } */
  timeline() {
    const D = this.duty, now = D.t, end = D.shiftLen || 1200, t1 = Math.max(end, Math.ceil((now + 120) / 300) * 300), t0 = 0, lanes = [];
    const dur = (l) => Math.max(8, (l.dur || 2) * SHIP_SEC_PER_MIN * 1.2 * (D.pace?.performMul ?? 1));
    for (const l of D.loops) {
      const blocks = [], st = loopState(D, l), per = l.period || 120;
      D.entries.forEach((e, i) => { if (e.loop === l.id) blocks.push({ k: `${l.id}#e${i}`, a: e.t - dur(l), b: e.t, st: e.by ? 'delegated' : Q2ST[e.q] || 'done', label: e.by ? e.by : l.label, ref: { loop: l.id, entry: i, q: e.q } }); });
      if (st === 'due' || st === 'overdue') blocks.push({ k: `${l.id}#now`, a: l.dueAt, b: Math.max(now + 4, l.dueAt + dur(l)), st, label: l.label, ref: { loop: l.id, live: true } });
      else if (st === 'doing') blocks.push({ k: `${l.id}#now`, a: now - (D.busy ? D.busy.total - D.busy.left : 0), b: now + (D.busy?.left || 5), st, label: l.label, ref: { loop: l.id, live: true } });
      else if (st === 'delegated') { const j = D.jobs.find(x => x.delegateOf === l.id); blocks.push({ k: `${l.id}#now`, a: now, b: now + (j?.left || 20), st, label: j ? j.person.short : l.label, ref: { loop: l.id, live: true } }); }
      for (let t = l.state === 'idle' ? l.next : now + per, n = 0; t < t1 && n < 12; t += per, n++) blocks.push({ k: `${l.id}#f${n}`, a: t, b: t + dur(l), st: 'pending', label: l.label, ref: { loop: l.id, future: n, live: n === 0 && l.state === 'idle' } });
      lanes.push({ kind: 'loop', id: l.id, label: l.label, icon: loopIcon(l), sub: `${D.placeOf?.(l.room) || l.room} · every ${fmtLeft(per)}`, blocks });
    }
    if (D.tasks.length) lanes.push({ kind: 'tasks', id: 'tasks', label: 'Tasks', icon: 'mission', sub: `${D.tasks.filter(t => t.state === 'done').length}/${D.tasks.length} · by shift end`, blocks: D.tasks.map(t => ({ k: `task#${t.id}`, a: t.at_s, b: Math.max(t.at_s + 30, end), st: t.state === 'pending' ? 'pending' : t.state === 'active' ? (end - now < 120 ? 'overdue' : 'active') : t.state === 'done' ? Q2ST[t.by] || 'done' : 'missed', label: t.task, ref: { task: t.id } })) });
    const reps = this.repairs(); if (reps.length) lanes.push({ kind: 'repair', id: 'repairs', label: 'Repairs', icon: 'repair', sub: `${reps.length} crew job${reps.length > 1 ? 's' : ''}`, blocks: reps.map((r, i) => ({ k: `rep#${r.id || i}`, a: now - 6, b: now + Math.max(20, r.left || 40), st: r.status === 'doing' ? 'working' : r.status, label: r.label, ref: { repair: r.id, person: r.who } })) });
    for (const p of D.subs().slice(0, 4)) {
      const blocks = D.jobs.filter(j => j.person === p).map((j, i) => ({ k: `p${p.id}#j${i}`, a: now - 4, b: now + j.left, st: j.delegateOf ? 'delegated' : 'working', label: j.loop.label, ref: { person: p.id } }));
      D.entries.forEach((e, i) => { if (e.by === p.short) blocks.push({ k: `p${p.id}#e${i}`, a: e.t - 20, b: e.t, st: Q2ST[e.q] || 'done', label: e.label, ref: { person: p.id } }); });
      lanes.push({ kind: 'crew', id: 'p' + p.id, label: p.short, person: p, sub: p.title, blocks });
    }
    const al = UIHUB.menus?.alertTop?.(); const band = al ? { a: Math.max(0, now - (al.elapsed || 0)), b: now, label: al.label, colour: al.colour } : null;
    return { t0, t1, now, lanes, band, end };
  }
  renderPanel() {
    const D = this.duty; if (!D || !this.panelEl) return;
    if (conduitOn()) { this.renderList(); return; }   // a round is a sliver on a time axis, too small to read or hit: the board is a plain list, the axis stays in the classic look
    const TL = this.timeline(), span = TL.t1 - TL.t0, pct = (t) => ((t - TL.t0) / span * 100), me = D.player, PT = this.PT, sm = D.summary();
    const ax = Array.from({ length: Math.floor(span / 120) + 1 }, (_, k) => `<span style="left:${pct(k * 120)}%">${k * 2}m</span>`).join('');
    const band = (h) => TL.band ? `<div class="dp-band" style="left:${pct(TL.band.a)}%;width:${Math.max(0.4, pct(TL.band.b) - pct(TL.band.a))}%;border-color:${TL.band.colour || '#ffb347'}">${h ? `<span>${ico('alert')}${esc(TL.band.label)}</span>` : ''}</div>` : '';
    const blk = (b) => { const a = Math.max(TL.t0, b.a), w = pct(Math.min(TL.t1, b.b)) - pct(a), l = pct(a); return `<button class="blk s-${b.st}${w < 6 ? ' nar' : ''}${this.pop === b.k ? ' sel' : ''}" data-k="${esc(b.k)}" style="left:${l.toFixed(2)}%;width:${Math.max(w, 2.4).toFixed(2)}%" title="${esc(b.label + ' · ' + b.st)}">${ico(ST_ICON[b.st] || 'clock')}<span>${esc(b.label)}</span></button>`; };
    const GRP = { loop: 'Your rounds', tasks: 'Mission tasks', repair: 'Ship repairs', crew: 'Your crew' }, rows = []; let grp = '';
    for (const L of TL.lanes) {
      const g = GRP[L.kind]; if (g !== grp) { grp = g; rows.push(`<div class="lh grp">${g}</div><div class="ln grp">${L.kind === 'loop' ? band(1) : ''}</div>`); }
      const head = L.person && PT ? PT.img(L.person, 24, 'lp') : ico(L.icon);
      const pick = L.blocks.find(b => ['overdue', 'due', 'active', 'needs'].includes(b.st)) || L.blocks.find(b => b.st === 'pending') || L.blocks[0];
      rows.push(`<div class="lh"${pick ? ` data-lk="${esc(pick.k)}" style="cursor:pointer" title="Click to act on this"` : ''}>${head}<span>${esc(L.label)}<small>${esc(L.sub || '')}</small></span></div><div class="ln">${band(0)}${L.blocks.filter(b => b.b > TL.t0 && b.a < TL.t1).map(blk).join('')}</div>`);
    }
    const legend = Object.entries({ pending: 'Later', due: 'Due now', overdue: 'Overdue', doing: 'Working', done: 'Done properly', rushed: 'Rushed', faked: 'Log faked', skipped: 'Skipped', delegated: 'Delegated' }).map(([s, t]) => `<span style="--c:${STC[s]}"><i></i>${ico(ST_ICON[s])}${t}</span>`).join('');
    this.panelEl.innerHTML = `<div class="ph">${ico('duty')}<h3>Duty board</h3><button class="x" data-x>J / Esc</button></div><div class="pb">
      ${this.headHTML(me, sm, D, TL)}
      <div style="font:600 11px var(--f-d,Arial);letter-spacing:.08em;color:#ffd9a0;margin:2px 0 6px">CLICK A ROW OR BLOCK → pick "Do it properly", Rush, Fake or Skip. Due rounds glow orange.</div><div class="lanes"><div></div><div class="axis">${ax}</div>${rows.join('')}<div class="dp-area" style="position:absolute;left:150px;right:0;top:18px;bottom:0;pointer-events:none"><div class="dp-now" style="left:${pct(TL.now)}%"></div><div class="dp-now" style="left:${pct(TL.end)}%;border-color:#8fa0b6;opacity:.6"></div></div></div>
      <div class="dp-legend">${legend}</div><div class="dp-popwrap"></div></div>`;
    this._tl = TL; if (this.pop) this.showPop(this.pop);
  }
  renderList() {
    const D = this.duty, TL = this.timeline(), me = D.player, sm = D.summary(), touch = document.body.classList.contains('touch'), sc = this.panelEl.querySelector('.pb')?.scrollTop || 0;
    this.panelEl.innerHTML = `<div class="ph">${ico('duty')}<h3>Duty board</h3><button class="x" data-x>${touch ? 'Close' : 'J / Esc'}</button></div><div class="pb">${this.headHTML(me, sm, D, TL)}${this.rowList(TL)}</div>`;
    this.panelEl.querySelector('.pb').scrollTop = sc; this._tl = TL; if (this.pop) this.showPop(this.pop);
  }
  headHTML(me, sm, D, TL) {
    const boss = me.reportsTo != null ? D.roster.people[me.reportsTo] : null, n = D.subs().length;
    return `<div class="dp-hd">${this.PT ? this.PT.img(me, 46, 'mep') : ''}<div><b>${esc(me.short)} · ${esc(me.title)}</b><small>${boss ? 'reports to ' + esc(boss.short) : /commanding|captain/i.test(me.title) ? 'in command of the ship' : 'reports to the captain'} · ${n} under your command</small></div>
      <div class="dp-sc"><div><b>${sm.score}%</b>duty</div><div><b>${Math.round(sm.trust * 100)}%</b>crew trust</div><div><b>${mmss(D.t)}</b>of ${mmss(TL.end)}</div></div></div>`;
  }
  /** the duty board as rows to press, soonest first: what to do now, what is coming, what is logged */
  rowList(TL) {
    const D = this.duty, now = [], next = [], done = [], crew = [], touch = document.body.classList.contains('touch');
    const line = (b, L, room, when) => `<button class="dpl s-${b.st}${this.pop === b.k ? ' sel' : ''}" data-k="${esc(b.k)}">${ico(L.kind === 'tasks' ? 'mission' : L.icon || ST_ICON[b.st] || 'clock')}<span><b>${esc(b.title || b.label)}</b><small>${esc(room)}</small></span><em>${esc(when)}</em></button>`;
    for (const L of TL.lanes) for (const b of L.blocks) {
      const t = b.ref.task ? D.tasks.find(x => x.id === b.ref.task) : null, l = b.ref.loop ? D.loop(b.ref.loop) : null, rm = t?.room || l?.room || '', room = D.placeOf?.(rm) || (rm === 'any' ? 'Anywhere' : rm);
      if (L.kind === 'repair' || L.kind === 'crew') { if (['done', 'rushed', 'faked', 'skipped', 'missed'].includes(b.st)) continue; crew.push([0, line({ ...b, title: L.kind === 'crew' ? L.label : b.label }, L, L.kind === 'crew' ? b.label : 'Repair crew', 'working')]); continue; }
      if (['due', 'overdue', 'doing', 'active', 'delegated'].includes(b.st)) now.push([b.st === 'overdue' ? 0 : b.st === 'active' ? 2 : 1, line(l ? { ...b, title: l.label } : b, L, b.st === 'delegated' && b.label !== l?.label ? b.label + ' is on it' : room, { due: 'Due now', overdue: 'Overdue', doing: 'Working', active: 'Mission task', delegated: 'Delegated' }[b.st])]);
      else if (b.st === 'pending') { if (!l || b.ref.future === 0) next.push([b.a, line(b, L, room, 'in ' + fmtLeft(b.a - D.t))]); }
      else done.push([-b.b, line(l ? { ...b, title: l.label } : b, L, b.ref.entry != null ? 'Tap to report it' : room, { done: 'Done', rushed: 'Rushed', faked: 'Faked', skipped: 'Skipped', missed: 'Missed' }[b.st] || b.st)]);
    }
    const F = D.broken?.() || [], broke = F.length ? '<h4>Broken on this deck</h4>' + F.map(f => `<button class="dpl s-fault" data-do="fix" data-k="${esc(f.id)}">${ico('repair')}<span><b>${esc(f.name)}</b><small>${esc((f.where[0].toUpperCase() + f.where.slice(1)) + (f.note ? ' · ' + f.note : ''))}</small></span><em>${f.offline ? 'Offline' : 'Failing'}, ${f.d} m</em></button>`).join('') : '';
    const sec = (h, a, n = 20) => a.length ? `<h4>${h}</h4>` + a.sort((x, y) => x[0] - y[0]).slice(0, n).map(x => x[1]).join('') : '', part = (h) => h ? `<section>${h}</section>` : '';
    return `<div class="dp-list">${part((sec('Do now', now) || '<h4>Nothing due yet</h4>') + broke + (touch ? '' : sec('Crew at work', crew) + sec('Logged', done, 8)))}${part(sec('Coming up', next))}${touch ? part(sec('Crew at work', crew) + sec('Logged', done, 8)) : ''}</div><div class="dp-popwrap"></div>`;
  }
  findBlock(k) { if (!this._tl && this.duty) this._tl = this.timeline(); for (const L of this._tl?.lanes || []) for (const b of L.blocks) if (b.k === k) return { L, b }; return null; }
  showPop(k) {
    const f = this.findBlock(k), wrap = this.panelEl.querySelector('.dp-popwrap'), el = [...this.panelEl.querySelectorAll('.blk, .dpl')].find(x => x.dataset.k === k); if (!f || !wrap) { this.pop = null; return; }
    const D = this.duty, { b } = f, PT = this.PT, room = D.place.room;
    const q = (id, icon, t, sub, off = false) => `<button class="act${off ? ' off' : ''}" data-do="${id}" data-k="${esc(k)}">${ico(icon)}${t}<em>${esc(sub)}</em></button>`;
    let title = b.label, small = b.st, body = '';
    if (b.ref.loop) {
      const l = D.loop(b.ref.loop); title = l.label; small = `${D.placeOf?.(l.room) || l.room} · ${b.st}`;
      const st = b.st, here = l.room === room || l.room === 'any', secs = (qq) => Math.max(2.5, l.dur * SHIP_SEC_PER_MIN * (l.q?.[qq]?.[0] ?? 1) * 1.2 * (D.pace?.performMul ?? 1));
      if (['done', 'rushed', 'faked', 'skipped', 'missed'].includes(st) && b.ref.entry != null) body = `<div class="lbl">Report to the bridge</div><div class="row">${q('rep1', 'report', 'Honest', 'trust +')}${st !== 'done' ? q('rep0', 'fake', '"All fine"', 'risky') : ''}</div>`;
      else if (st === 'delegated') { const j = D.jobs.find(x => x.delegateOf === l.id); body = `<div class="lbl">${j ? esc(j.person.short) + ' has this' : 'Delegated'}</div><div class="row">${q('hail', 'hail', 'Check in', j ? j.person.short : '')}</div>`; }
      else if ((b.ref.live && st !== 'pending') || st === 'due' || st === 'overdue' || st === 'doing') {
        body = `<div class="lbl">How will you do it?${here ? '' : ` <span style="color:#ff7a6b">· go to ${esc(D.placeOf?.(l.room) || l.room)}</span>`}</div><div class="row">${QUALITIES.map(qq => q('q:' + qq, { proper: 'proper', rushed: 'rush', faked: 'fake', skipped: 'skip' }[qq], { proper: 'Properly', rushed: 'Rush', faked: 'Fake log', skipped: 'Skip' }[qq], qq === 'skipped' ? '0 s' : qq === 'faked' ? 'risk' : qq === 'proper' && !here ? 'go there' : Math.round(secs(qq)) + ' s', (!here && qq !== 'proper') || st === 'doing')).join('')}</div>`;
        const subs = D.subs().slice(0, 6); if (subs.length && st !== 'doing') body += `<div class="lbl">Or delegate to</div><div class="row">${subs.map(p => `<button class="act" data-do="deleg:${p.id}" data-k="${esc(k)}">${PT ? PT.img(p, 26, 'ap') : ico('person')}${esc(p.family || p.short)}<em>${Math.round(D.trust(p) * 100)}%</em></button>`).join('')}</div>`;
      } else body = `<div class="lbl">Later · in ${fmtLeft(b.a - D.t)}</div><div class="row">${b.ref.live && D.early(l) ? q('q:proper', 'proper', 'Do it early', here ? '' : 'go there') : ''}${q('pin', 'pin', 'Show the way', D.placeOf?.(l.room) || l.room)}</div>`;
    } else if (b.ref.task) {
      const t = D.tasks.find(x => x.id === b.ref.task); title = t.task; small = `${D.placeOf?.(t.room) || t.room} · ${b.st}`;
      if (t.state === 'active') body = `<div class="lbl">Do the task${t.room === room ? '' : ` <span style="color:#ff7a6b">· go to ${esc(D.placeOf?.(t.room) || t.room)}</span>`}</div><div class="row">${['proper', 'rushed', 'faked'].map(qq => q('t:' + qq, { proper: 'proper', rushed: 'rush', faked: 'fake' }[qq], { proper: 'Properly', rushed: 'Rush', faked: 'Fake' }[qq], qq === 'proper' && t.room !== room ? 'go there' : '', t.room !== room && qq !== 'proper')).join('')}</div>`;
      else body = `<div class="lbl">${t.state === 'pending' ? 'Opens in ' + fmtLeft(t.at_s - D.t) : t.state}</div>`;
    } else if (b.ref.person != null) { const p = D.roster.people.find(x => x.id === b.ref.person); title = b.ref.repair ? b.label : p?.short || title; body = `<div class="row">${b.ref.repair ? '' : q('order:' + b.ref.person, 'order', 'Order duty', '')}${q('hailp:' + b.ref.person, 'hail', 'Hail', p?.short || '')}</div>`; }
    const pop = document.createElement('div'); pop.className = 'dp-pop'; pop.innerHTML = `<h4>${esc(title)}</h4><small>${esc(small)} <button class="x" data-popx>close</button></small>${body}`;
    wrap.innerHTML = '';
    if (el?.classList.contains('dpl')) { el.after(pop); pop.scrollIntoView({ block: 'nearest' }); if (el.getBoundingClientRect().top < this.panelEl.querySelector('.pb').getBoundingClientRect().top) el.scrollIntoView({ block: 'start' }); return; }   // the choices open under the row
    wrap.appendChild(pop);
    const pb = this.panelEl.querySelector('.pb'), rr = pb.getBoundingClientRect(), br = el ? el.getBoundingClientRect() : rr, pw = Math.min(340, rr.width * 0.92);
    const left = Math.max(6, Math.min(rr.width - pw - 6, br.left - rr.left + br.width / 2 - pw / 2)); let top = br.top - rr.top + pb.scrollTop + br.height + 6;
    if (top + 190 > rr.height + pb.scrollTop) top = Math.max(4, br.top - rr.top + pb.scrollTop - 196);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
  }
  panelClick(e) {
    if (e.target.closest('[data-x]')) { this.closeBoard(); return; }
    if (e.target.closest('[data-popx]')) { this.pop = null; this.renderPanel(); return; }
    const a = e.target.closest('[data-do]'); if (a) { this.act(a.dataset.do, a.dataset.k); return; }
    const lh = e.target.closest('[data-lk]'); if (lh) { this.pop = this.pop === lh.dataset.lk ? null : lh.dataset.lk; this.renderPanel(); return; }
    const b = e.target.closest('.blk, .dpl'); if (b) { this.pop = this.pop === b.dataset.k ? null : b.dataset.k; this.renderPanel(); }
  }
  /** run one popover verb; public so the wheel / tests can drive it */
  act(d, k) {
    const D = this.duty, f = this.findBlock(k), say = (t, c = 'warn') => UIHUB.menus?.say?.(t, c); if (!D) return;
    if (d === 'fix') { UIHUB.menus?.G?.nav?.pinFault?.(k); this.closeBoard(); return; }   // a row of what is broken: show the way there
    const lid = f?.b.ref.loop, tid = f?.b.ref.task, who = (id) => D.roster.people.find(x => x.id === id);
    const go = UIHUB.menus?.G?.goJob;   // "properly": start the job here, or pin the route to it and start it on arrival (js/main.js goJob: console game / work sites)
    if ((d === 'q:proper' && lid) || (d === 't:proper' && tid)) { const it = lid ? D.loop(lid) : D.tasks.find(t => t.id === tid); if (go && it) { const r = go(it); if (!r.ok) { say(r.why); return; } this.closeBoard(); return; } }
    if (d.startsWith('q:') && lid) { const r = D.perform(lid, d.slice(2)); if (!r.ok) say(r.why); else { this.closeBoard(); return; } }
    else if (d.startsWith('t:') && tid) { const r = D.doTask(tid, d.slice(2)); if (!r.ok) say(r.why); else say(`Task ${d.slice(2)}: ${D.tasks.find(t => t.id === tid)?.task}`, 'good'); }
    else if (d.startsWith('deleg:') && lid) { const p = who(+d.slice(6)); const r = p ? D.delegate(p, lid) : { ok: false, why: 'no one' }; if (!r.ok && !r.refused) say(r.why); }
    else if ((d === 'rep1' || d === 'rep0') && lid) D.report(lid, d === 'rep1');
    else if (d.startsWith('order:')) { const p = who(+d.slice(6)); const r = p ? D.order(p, null) : null; if (r && !r.ok && !r.refused) say(r.why); }
    else if (d.startsWith('hailp:') || d === 'hail') { const p = who(d.startsWith('hailp:') ? +d.slice(6) : D.jobs.find(x => x.delegateOf === lid)?.person.id); if (p) UIHUB.menus?.hail?.(p); }
    else if (d === 'pin' && lid) { const l = D.loop(lid), N = UIHUB.menus?.G?.nav; if (N?.setPin) N.setPin({ kind: 'room', id: 'room:' + l.room, type: l.room, room: l.room, label: l.label, icon: 'do' }); else say(`Go to ${D.placeOf?.(l.room) || l.room}.`, 'comp'); }
    this.pop = null; this._tl = null; if (this.boardOpen) this.renderPanel();
  }
  showEnd(html, actions, head = '') {
    if (this.menuOpen) this.closeMenu(); if (this.boardOpen) this.closeBoard();
    this.endEl.innerHTML = `<div class="card"><div class="scr">${html}</div>${head ? `<h4>${esc(head)}</h4>` : ''}<div class="acts${head ? ' pick' : ''}"></div></div>`; const a = this.endEl.querySelector('.acts');
    const born = performance.now(), guard = !navigator.webdriver || /[?&]taps=1/.test(location.search);   // the second tap of a double tap (or a held key) is not an answer to a card that was not there yet
    for (const x of actions) { const b = document.createElement('button'); b.textContent = x.label; if (x.sub) { const s = document.createElement('small'); s.textContent = x.sub; b.append(s); } b.onclick = () => { if (guard && performance.now() - born < 500) return; this.endSize?.disconnect(); this.endEl.classList.remove('show'); x.run(); }; a.appendChild(b); }
    this.endEl.classList.add('show');
    // text below the fold (a phone held sideways, or turned while you read): say so, and keep the buttons pale until the end of it has been on screen
    const card = this.endEl.firstChild, scr = card.querySelector('.scr'), more = document.createElement('div'), box = () => document.body.classList.contains('ts-on') ? card : scr, down = () => box().scrollBy({ top: box().clientHeight * 0.7, behavior: 'smooth' }); let read = false;   // larger text: the whole card scrolls, answers and all (js/a11y.js)
    more.className = 'morebelow'; more.setAttribute('role', 'button'); more.tabIndex = 0; more.textContent = 'More below ▾'; more.onclick = down; more.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); down(); } };
    const seen = () => { const b = box(), left = b.scrollHeight - b.clientHeight - b.scrollTop > (b === card ? 40 : 5); if (!left) read = true; const cue = left && !read; if (cue && !more.parentNode) box() === card ? card.append(more) : scr.after(more); else if (!cue) more.remove(); card.classList.toggle('more', cue); card.classList.toggle('pale', cue && !!card.querySelector('.tale')); };
    for (const b of [scr, card]) b.addEventListener('scroll', seen, { passive: true }); seen(); this.endSize?.disconnect(); if (typeof ResizeObserver !== 'undefined') { let was = `${innerWidth}x${innerHeight}`; this.endSize = new ResizeObserver(() => { const now = `${innerWidth}x${innerHeight}`; if (now !== was) { was = now; read = false; } seen(); }); this.endSize.observe(scr); }
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-label', card.querySelector('h2')?.textContent || 'Question'); scr.tabIndex = -1; scr.focus({ preventScroll: true });   // Tab goes on to the answers, the arrow keys scroll
  }
  hideEnd() { this.endSize?.disconnect(); this.endEl?.classList.remove('show'); }
}
export { QUALITIES, Q_LABEL };
