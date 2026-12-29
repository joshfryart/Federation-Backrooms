// The three career files on the title screen: go on, start new, copy, erase, and what happens after a death (js/career.js decides, this only asks).
//   const files = mountFiles({ save, onPlay(i), onNew(i), onDeath(i, choice), onBack })     save: js/save.js createSave
//   files.open(i?)   show them (i: straight to the choice after a death in that file)      files.close()   files.isOpen   files.paint()
import { SLOTS, postOf, nameOf, deathChoices } from './career.js';
import { nominalShip } from './shippick.js';
import { RANKS } from './data.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const whenSaved = (t, now = Date.now()) => {
  const s = (now - t) / 1000; if (!(t > 0)) return ''; if (s < 90) return 'just now'; const n = (k, w) => { const v = Math.max(1, Math.floor(s / k)); return `${v} ${w}${v === 1 ? '' : 's'} ago`; }; if (s < 3600) return n(60, 'minute'); if (s < 86400) return n(3600, 'hour');
  return n(86400, 'day');
};
export const playedFor = (s) => s < 60 ? 'under a minute' : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`;

export function mountFiles({ save, onPlay = () => {}, onNew = () => {}, onDeath = () => {}, onBack = () => {}, doc = document }) {
  const el = doc.getElementById('files'), list = el.querySelector('#filelist'), head = el.querySelector('h2'), msg = el.querySelector('#filemsg'); let open = false, armed = null, armedAt = 0, dead = null;
  const card = (f, i) => {
    if (!f) return `<section class="fcard empty" data-i="${i}"><h3>File ${i + 1}</h3><p>Empty</p><div class="fbtns"><button type="button" class="btn" data-do="new">New career</button></div></section>`;
    const p = postOf(f), ship = nominalShip(f.hull), pts = Math.max(0, f.points + (f.snap?.duty?.points || 0));   // today's points too, as the screen shows them
    return `<section class="fcard" data-i="${i}"><h3>${esc(nameOf(f))}</h3><p class="frank">${esc(RANKS[p.rank][0])}, ${esc(p.title)}</p><p>${esc(ship.name)}</p><p>Day ${f.day}, ${pts} career point${pts === 1 ? '' : 's'}</p>
      <p class="fsoft">${f.dead ? `Died on day ${f.dead.day}: ${esc(f.dead.cause)}` : `Played ${playedFor(f.played)}, saved ${whenSaved(f.savedAt)}`}</p>
      <div class="fbtns"><button type="button" class="btn" data-do="${f.dead ? 'dead' : 'play'}">${f.dead ? 'What happens now?' : 'Continue'}</button><button type="button" class="btn alt" data-do="copy">Copy</button><button type="button" class="btn alt" data-do="erase">${armed === i ? 'Really erase?' : 'Erase'}</button></div></section>`;
  };
  function paint(at = null) {   // at: the button just pressed; the list is drawn anew, and the keyboard focus goes back to it (or to the first button left on that card)
    const F = save.careers(), f = dead != null ? F[dead] : null; if (dead != null && !f?.dead) dead = null; el.classList.toggle('ask', dead != null);
    head.textContent = dead != null ? `${nameOf(f)} died` : 'Choose a file';
    list.innerHTML = dead != null ? `<section class="fcard fdead" data-i="${dead}"><p>Day ${f.dead.day}. Cause: ${esc(f.dead.cause)}.</p><div class="fways">${deathChoices(f).filter(c => c.id !== 'menu').map(c => `<button type="button" class="btn alt" data-do="way" data-way="${c.id}">${esc(c.label)}<small>${esc(c.sub)}</small></button>`).join('')}</div></section>` : F.map(card).join('');
    if (at) (list.querySelector(`[data-i="${at[0]}"] [data-do="${at[1]}"]`) || list.querySelector(`[data-i="${at[0]}"] .btn`) || list.querySelector('.btn'))?.focus({ preventScroll: true });
  }
  const say = (t) => { msg.textContent = t; }, guard = !navigator.webdriver || /[?&]taps=1/.test(location.search);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !open) return; const i = +b.closest('[data-i]')?.dataset.i, d = b.dataset.do; say('');
    if (b.id === 'fileback') { if (dead != null) { const i = dead; dead = null; paint([i, 'dead']); } else { api.close(); onBack(); } return; }
    if (d !== 'erase') armed = null;
    if (d === 'new') { api.close(); onNew(i); } else if (d === 'play') { api.close(); onPlay(i); } else if (d === 'dead') { dead = i; paint([i, 'way']); } else if (d === 'way') { const at = dead; dead = null; api.close(); onDeath(at, b.dataset.way); }
    else if (d === 'copy') { const to = save.careers().findIndex(f => !f); if (to < 0) say('All three files are in use. Erase one first.'); else { const f = save.career(i), full = !save.setCareer(to, f) && save.setCareer(to, null); if (!full) save.setCareer(to, f);   /* full: it saves without the copy, but not with it */ say(full ? 'This browser has no room for a copy.' : `Copied to file ${to + 1}.`); } paint([i, d]); }
    else if (d === 'erase') { if (armed !== i) { armed = i; armedAt = performance.now(); paint([i, d]); say('Press again to erase this file for good.'); } else if (guard && performance.now() - armedAt < 600) say('Press again to erase this file for good.');   /* the second half of a double click is not an answer */ else { armed = null; save.setCareer(i, null); say(`File ${i + 1} is empty.`); paint([i, d]); } }
  });
  el.addEventListener('keydown', (e) => { if (e.code === 'Escape' && open) { e.stopPropagation(); el.querySelector('#fileback').click(); } });
  const api = {
    get isOpen() { return open; }, paint,
    open(i = null) { open = true; armed = null; dead = i; say(save.persistent ? '' : 'This browser does not let the game save. A career lasts until you close the page.'); paint(); list.querySelector('.btn')?.focus({ preventScroll: true }); },
    close() { open = false; },
  };
  return api;
}
export { SLOTS };
