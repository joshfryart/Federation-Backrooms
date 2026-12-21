// Ship choice (Systems Nominal): which ship you board, picked on the title screen. Pure logic + a guarded DOM control (like js/role.js).
//   readShipChoice(search, storage)  URL ?ship=<hull> > localStorage fb_ship > the first of NOMINAL_SHIPS (invalid ids fall through)
//   saveShipChoice(id, storage)      nominalShip(id) -> the ship object (js/ships.js)
//   mountShipControl(doc, cur, onChange)   title-screen buttons in #shipsel + a line in #shipsum (class, length, decks)
import { NOMINAL_SHIPS, CLASSES } from './ships.js';

export const SHIP_KEYS = NOMINAL_SHIPS.map(s => s.hull);
const isKey = (v) => SHIP_KEYS.includes(v);
export function readShipChoice(search = '', storage = null) {
  const v = new URLSearchParams(search).get('ship'); if (isKey(v)) return v;
  try { const s = storage?.getItem('fb_ship'); if (isKey(s)) return s; } catch (e) { /* private window / blocked storage */ }
  return SHIP_KEYS[0];
}
export function saveShipChoice(id, storage = null) { try { storage?.setItem('fb_ship', isKey(id) ? id : SHIP_KEYS[0]); } catch (e) { /* ignore */ } }
export const nominalShip = (id) => NOMINAL_SHIPS.find(s => s.hull === id) || NOMINAL_SHIPS[0];
export function shipSummary(id) {
  const s = nominalShip(id), c = CLASSES[s.hull];
  return `${s.name} · ${c.name} Class ${c.role} · ${c.length} m · ${s.decks} decks`;
}
export function mountShipControl(doc, cur = SHIP_KEYS[0], onChange = () => {}, { show = true } = {}) {
  const box = doc?.getElementById?.('shipsel'), sum = doc?.getElementById?.('shipsum'); if (!box) return null;
  if (!show) { box.hidden = true; if (sum) sum.hidden = true; return null; }
  if (!box.querySelector('button')) for (const s of NOMINAL_SHIPS) {
    const b = doc.createElement('button'); b.type = 'button'; b.dataset.ship = s.hull; b.textContent = s.name.replace(/^USF /, ''); box.append(b);
  }
  const paint = (id) => { for (const b of box.querySelectorAll('button')) { const on = b.dataset.ship === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } if (sum) sum.textContent = shipSummary(id); };
  box.addEventListener('click', (e) => { const id = e.target.closest?.('button')?.dataset.ship; if (!isKey(id)) return; paint(id); onChange(id); });
  paint(isKey(cur) ? cur : SHIP_KEYS[0]); return { paint };
}
