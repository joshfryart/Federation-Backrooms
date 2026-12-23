// Compass strip (top centre, Systems Nominal): ship axes FWD / STBD / AFT / PORT with 15 degree ticks, and icon-disc markers:
// the lift (white), due duties on this deck (status-coloured clock ring) and the guided target (large, cyan, with metres).
// Off-strip markers clamp to the edge with an arrow. Heading = -P.yaw (clockwise from ship-forward = map up = -z).
import { conduitOn, colours, INK, CREAM, PANEL, YELLOW } from './conduit.js';
import { drawIcon } from './icons.js';

const WORD = { 0: 'Fore', 90: 'Starboard', 180: 'Aft', 270: 'Port' }, FIELD = { 0: 'North', 90: 'East', 180: 'South', 270: 'West' };   // FIELD: on an away site, where there is no bow (the Conduit look spells them out)
const LAB = { 0: 'FWD', 90: 'STBD', 180: 'AFT', 270: 'PORT' };
export const bearing = (dx, dy) => Math.atan2(dx, -dy);          // tile/world delta -> clockwise angle from ship-forward
export const relAngle = (a, heading) => Math.atan2(Math.sin(a - heading), Math.cos(a - heading));

export class Compass {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); }
  /** s = {yaw, px, py, markers:[{x, y, icon, color, frac?, main?, txt?}]} (tile units) */
  draw(s) {
    if (conduitOn()) return this.drawConduit(s);
    const c = this.c, g = this.g, w = c.width, h = c.height, span = Math.PI * 1.1, head = -s.yaw;
    const X = (a) => { const d = relAngle(a, head); return { x: w / 2 + d / span * w, d }; };
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(7,11,19,.62)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w - 18, h * 0.52); g.lineTo(18, h * 0.52); g.closePath(); g.fill(); g.strokeStyle = 'rgba(150,180,210,.3)'; g.lineWidth = 2; g.stroke();
    const bh = h * 0.52;
    for (let a = 0; a < 360; a += 15) {
      const p = X(a * Math.PI / 180); if (Math.abs(p.d) > span / 2) continue; const maj = a % 90 === 0;
      g.strokeStyle = maj ? '#ffd9a0' : 'rgba(190,210,235,.5)'; g.lineWidth = maj ? 3 : 2; g.beginPath(); g.moveTo(p.x, bh - 3); g.lineTo(p.x, bh - (maj ? 16 : 9)); g.stroke();
      if (maj) { g.fillStyle = '#ffd9a0'; g.font = `800 ${Math.round(bh * 0.42)}px "Roboto Condensed","Arial Narrow",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(LAB[a], p.x, bh - 19); }
    }
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w / 2 - 8, 0); g.lineTo(w / 2 + 8, 0); g.lineTo(w / 2, 11); g.fill();
    const ms = (s.markers || []).slice().sort((a, b) => (a.main ? 1 : 0) - (b.main ? 1 : 0));
    for (const m of ms) {
      const p = X(bearing(m.x - s.px, m.y - s.py)); let x = p.x, edge = 0; const r = m.main ? h * 0.2 : h * 0.14, lim = w / 2 - r - 14;
      if (Math.abs(x - w / 2) > lim) { edge = Math.sign(x - w / 2); x = w / 2 + edge * lim; }
      g.save(); g.translate(x, bh + r + 4); g.fillStyle = 'rgba(5,10,16,.9)'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = m.color; g.lineWidth = m.main ? 4 : 3; g.stroke();
      if (m.frac != null) { g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(0, 0, r + 4, 0, 7); g.stroke(); g.strokeStyle = m.color; g.beginPath(); g.arc(0, 0, r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.03, Math.min(1, m.frac))); g.stroke(); }
      drawIcon(g, m.icon, 0, 0, r * 1.25, '#fff', 2.4);
      if (edge) { const A = m.main ? 1.9 : 1; g.fillStyle = m.color; g.beginPath(); g.moveTo(edge * (r + 11 * A), 0); g.lineTo(edge * (r + 3), -7 * A); g.lineTo(edge * (r + 3), 7 * A); g.fill();
        if (m.main && Math.abs(p.d) > Math.PI * 0.55) { g.font = `800 ${Math.round(h * 0.17)}px "Roboto Condensed",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = m.color; g.fillText('BEHIND · TURN ' + (edge > 0 ? 'RIGHT' : 'LEFT'), -edge * 0, r + 14); } }
      if (m.main && m.txt) { g.fillStyle = m.color; g.font = `700 ${Math.round(h * 0.2)}px ui-monospace,monospace`; g.textBaseline = 'middle'; const tw = g.measureText(m.txt).width; g.textAlign = 'left'; g.fillText(m.txt, edge > 0 ? -r - 8 - tw : r + 8, 1); }
      g.restore();
    }
  }
  /** the Conduit look (js/conduit.js): an eight-sided box on the top pipe with the four ship directions in words; markers hang from its lower edge */
  drawConduit(s) {
    // standing still changes nothing here: the strip is painted again only when what it shows moved by a pixel (or once a second: a late font, a resized box)
    const key = `${colours.band}|${this.c.width}|${s.field ? 1 : 0}|${Math.round(s.yaw * 400)}|` + (s.markers || []).map(m => `${m.icon}${m.color}${m.main ? 1 : 0}${m.txt || ''}${m.frac == null ? '' : Math.round(m.frac * 60)}@${Math.round(bearing(m.x - s.px, m.y - s.py) * 400)}`).join(), now = performance.now();
    if (key === this._key && now - this._at < 1000) return; this._key = key; this._at = now;
    const c = this.c, g = this.g, w = c.width, h = c.height, span = Math.PI * 1.1, head = -s.yaw, bh = h * 0.55, X = (a) => { const d = relAngle(a, head); return { x: w / 2 + d / span * w, d }; };
    const oct = (x, y, W, H, k) => { g.beginPath(); g.moveTo(x + k, y); g.lineTo(x + W - k, y); g.lineTo(x + W, y + k); g.lineTo(x + W, y + H - k); g.lineTo(x + W - k, y + H); g.lineTo(x + k, y + H); g.lineTo(x, y + H - k); g.lineTo(x, y + k); g.closePath(); };
    const F = (px, wt = 700) => `${wt} ${Math.round(px)}px "Saira Condensed","Arial Narrow",Arial,sans-serif`;
    g.clearRect(0, 0, w, h); g.lineJoin = 'miter';
    oct(4, 4, w - 8, bh - 4, 20); g.fillStyle = colours.band; g.fill(); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); oct(17, 16, w - 34, bh - 28, 13); g.fillStyle = PANEL; g.fill(); g.lineWidth = 4; g.stroke();
    g.save(); g.clip(); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let a = 0; a < 360; a += 15) {
      const p = X(a * Math.PI / 180); if (Math.abs(p.d) > span / 2) continue;
      if (a % 90 === 0) { g.fillStyle = Math.abs(p.d) < 0.5 ? '#fff' : CREAM; g.font = F(bh * 0.5); const t = (s.field ? FIELD : WORD)[a], half = g.measureText(t).width / 2; if (p.x - half > 20 && p.x + half < w - 20) g.fillText(t, p.x, bh * 0.52); } else { g.fillStyle = '#6d6386'; g.fillRect(p.x - 2, bh * (a % 45 ? 0.46 : 0.38), 4, bh * (a % 45 ? 0.12 : 0.28)); }
    }
    g.restore(); g.fillStyle = YELLOW; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(w / 2 - 13, 3); g.lineTo(w / 2 + 13, 3); g.lineTo(w / 2, 19); g.closePath(); g.fill(); g.stroke();
    const ms = (s.markers || []).slice().sort((a, b) => (a.main ? 1 : 0) - (b.main ? 1 : 0));
    const put = (m) => { const p = X(bearing(m.x - s.px, m.y - s.py)), r = m.main ? h * 0.2 : h * 0.15, lim = w / 2 - r - 14, edge = Math.abs(p.x - w / 2) > lim ? Math.sign(p.x - w / 2) : 0; return { p, r, edge, x: edge ? w / 2 + edge * lim : p.x }; };
    const words = (m, q) => q.edge && Math.abs(q.p.d) > Math.PI * 0.55 ? `Behind you, turn ${q.edge > 0 ? 'right' : 'left'}` : m.txt;
    let taken = null; { const m = ms.find(m => m.main); if (m) { const q = put(m), t = words(m, q); g.font = F(h * 0.24); const tw = t ? g.measureText(t).width + 20 : 0; m._left = q.edge > 0 || q.x + q.r + tw > w; taken = m._left ? [q.x - q.r - tw, q.x + q.r] : [q.x - q.r, q.x + q.r + tw]; } }   // where the guide and its words stand: a lesser marker under them would only make both unreadable
    for (const m of ms) {
      const { p, r, edge, x } = put(m); if (!m.main && taken && x + r > taken[0] && x - r < taken[1]) continue;
      g.save(); g.translate(x, h - r - 4); oct(-r, -r, 2 * r, 2 * r, r * 0.58); g.fillStyle = m.main ? YELLOW : CREAM; g.fill(); g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
      if (m.frac != null) { oct(-r + 5, -r + 5, 2 * r - 10, 2 * r - 10, r * 0.5); g.strokeStyle = m.color; g.lineWidth = 4; g.setLineDash([Math.max(0.05, Math.min(1, m.frac)) * r * 6, 999]); g.stroke(); g.setLineDash([]); }
      drawIcon(g, m.icon, 0, 0, r * 1.2, INK, 2.6);
      const say = (t, tx, al) => { g.font = F(h * 0.24); g.textAlign = al; g.textBaseline = 'middle'; g.lineWidth = 9; g.strokeStyle = INK; g.strokeText(t, tx, 0); g.fillStyle = '#fff'; g.fillText(t, tx, 0); };
      if (m.main) { const t = words(m, { p, edge }); if (t) say(t, m._left ? -r - 12 : r + 12, m._left ? 'right' : 'left'); }   // words that would run off the end of the strip go on the other side
      g.restore();
    }
  }
}
