// Toasts as icon + one short line (Systems Nominal). G.say(msg, cls, { icon, short }) keeps its old signature: callers that
// pass a full sentence are mapped by SAY_RULES below to an icon and a short label, or shown as written when no rule fits (at most two lines, cut only at a sentence or a word); the full sentence is kept in
// G.sayLog (and as the tooltip). Explicit opts win. Pure (no DOM) so the mapping is unit-tested in tools/test-ui.mjs.
//   toastOf('Duty: Reactor log (engineering). [J]', 'comp') -> { icon: 'duty', text: 'Due: Reactor log', full, cls }
import { iconSvg } from './icons.js';

const words = (s, n) => { const w = String(s).replace(/\s+/g, ' ').trim().split(' '); return w.length > n ? w.slice(0, n).join(' ') + '…' : w.join(' '); };
/** the whole message when it fits, else as many whole sentences (the dot of a rank ends none) as do, else whole words: a warning cut off after five words tells nobody what to do */
export const fit = (s, n = 88) => {
  const t = String(s).replace(/\s+/g, ' ').trim(); if (t.length <= n) return t.replace(/\.$/, '');
  let out = ''; for (const p of t.match(/(?:\b(?:Lt|Cmdr|Capt|Ens|Dr|J\.G)\.|[^.!?])+[.!?]+(?=\s|$)|.+$/g) || []) { if ((out + p).trim().length > n) break; out += p; } if (out.trim()) return out.trim().replace(/\.$/, '');
  return t.slice(0, n).replace(/[\s,;:—-]+\S*$/, '') + '…';
};
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
// [pattern, icon, (match) => short text]   first match wins
export const SAY_RULES = [
  [/^Duty: (.+?) \((.+?)\)/, 'duty', m => 'Due: ' + fit(m[1], 60)],
  [/^Task now: (.+?) \(/, 'mission', m => 'Task: ' + fit(m[1], 60)],
  [/^Task open: (.+?) \(/, 'mission', m => 'New task: ' + fit(m[1], 60)],
  [/^Task (\w+): (.+)/, 'check', m => fit(m[2], 60) + ' ' + m[1]],
  [/^(.+?): done properly\.?$/, 'proper', m => fit(m[1], 60) + ' done'],
  [/^You never got to: (.+?)\.?$/, 'skip', m => 'Missed: ' + fit(m[1], 60)],
  [/^(.+?): (rushed|faked|skipped)\.?$/, null, m => fit(m[1], 60) + ' ' + m[2], m => ({ rushed: 'rush', faked: 'fake', skipped: 'skip' })[m[2]]],
  [/^(.+?) (?:is|are) (degraded|offline): nobody/, 'warn', m => fit(m[1], 60) + ' ' + m[2]],
  [/^Missed: (.+?)\./, 'x', m => 'Missed: ' + fit(m[1], 60)],
  [/^(\S+(?: \S+)?) finished (.+?) \((\w+)\)/, 'check', m => m[1] + ': ' + fit(m[2], 60)],
  [/^(\S+(?: \S+)?) takes the job: (.+?)\.?$/, 'delegate', m => m[1] + ': ' + fit(m[2], 60)],
  [/^You take: (.+?)\./, 'hand', m => 'Took ' + fit(m[1], 60)],
  [/^You put (.+?) down/, 'putdown', m => 'Put down ' + fit(m[1], 60)],
  [/^You give (.+?) to (.+?)\./, 'give', m => 'Gave ' + fit(m[2], 60)],
  [/^In hand: (.+)/, 'tools', m => fit(cap(m[1]), 60)],
  [/^Hands empty/, 'empty', () => 'Hands empty'],
  [/^Setting: (.+)/, 'gear', m => 'Setting: ' + fit(m[1], 60)],
  [/^Warning: (.+?)\. Get out/, 'warn', m => fit(cap(m[1]), 60) + ' — out!'],
  [/^Security: (.+?)'s badge/, 'security', m => 'Badge used: ' + m[1]],
  [/^The tubelift is out of order/, 'lift', () => 'The tubelift is out of order'],
  [/^You are already on Deck (\d+)/, 'lift', m => 'Already on deck ' + m[1]],
  [/terminal is dead/i, 'console', () => 'Terminal dead'],
  [/^You are now (.+?),/, 'person', m => 'You are ' + fit(m[1], 60)],
  [/^Performance mode/, 'gear', () => 'Performance mode'],
  [/^(?:Do this in the|Go to the) (.+?)\.?$/, 'pin', m => 'Go to ' + fit(m[1], 60)],
  [/^No one to delegate|^No one reports/, 'x', () => 'No one to delegate'],
  [/^Nothing due/, 'clock', () => 'Nothing due'],
  [/^Nothing (?:in hand|to)/, 'x', m => fit(m.input)],
  [/does not report to you/, 'x', () => 'Not your report'],
  [/^Computer: (.+)/, 'comms', m => fit(cap(m[1]))],
  [/^Reported|^Bridge, /, 'report', m => fit(m.input)],
  [/^(\w+) \(comm\): "(.+?)"?$/, 'comms', m => m[1] + ': ' + fit(m[2], 70)],   // a call over the comm has no subtitle: the whole line
  [/^(.{2,28}?): "(.+?)"?$/, 'greet', m => m[1] + ': ' + words(m[2], 4)],   // crew speech "Name: line" (subtitles carry the full line)
];
const CLS_ICON = { warn: 'warn', good: 'check', npc: 'greet', comp: 'comms' };

/** map one message to { icon, text, full, cls } */
export function toastOf(msg, cls = '', o = {}) {
  const full = String(msg ?? '');
  if (o && (o.icon || o.short)) return { icon: o.icon || CLS_ICON[cls] || 'dots', text: o.short || fit(full), full, cls };
  if (cls === 'npc') { const m = /^(.{2,28}?): "?(.+?)"?$/.exec(full); if (m) return { icon: 'greet', text: m[1] + ': ' + words(m[2], 4), full, cls }; }
  for (const [re, icon, fn, iconFn] of SAY_RULES) { const m = re.exec(full); if (m) return { icon: icon || iconFn?.(m) || CLS_ICON[cls] || 'dots', text: fn(m), full, cls }; }
  return { icon: CLS_ICON[cls] || 'dots', text: fit(full.replace(/\s*\[[A-Z ]+\]\s*$/, '')), full, cls };
}
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** how long a line of text stays up: time to notice it, then to read it */
export const toastMs = (text) => Math.min(7500, Math.max(3200, 1900 + String(text).length * 52));
/** markup for the #toast element */
export function toastHTML(t) { return `<span class="tst" title="${esc(t.full)}">${iconSvg(t.icon, { cls: 'tico' })}<span>${esc(t.text)}</span></span>`; }
export const TOAST_CSS = `#toast .tst{display:inline-flex;align-items:center;gap:8px;background:rgba(5,8,14,.78);border-left:3px solid currentColor;padding:4px 12px 4px 8px}
#toast .tico{width:20px;height:20px;flex:none}#toast.npc .tst{text-transform:none}`;
