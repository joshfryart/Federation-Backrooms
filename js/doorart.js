// The sliding doors as the animated series would paint them: one small canvas, the left half of the pair (js/world.js mirrors it for the right one).
// u 0 = door frame, u 1 = seam. Flat shapes only: light and shadow come from the cel shader.
import * as THREE from 'three';
export function doorArt(accent, stripe = accent) {
  const c = document.createElement('canvas'), W = c.width = 256, H = c.height = 512, x = c.getContext('2d'), A = new THREE.Color(accent).lerp(new THREE.Color(stripe), 0.35);
  const css = (k, l) => '#' + A.clone().lerp(new THREE.Color(k), l).getHexString(), poly = (f, ...p) => { x.fillStyle = f; x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); };
  const base = css(0x4f6484, 0.72), light = css(0x6c82a2, 0.76), dark = css(0x1f2b40, 0.8), ink = '#070a12', band = '#' + new THREE.Color(stripe).getHexString();
  x.fillStyle = base; x.fillRect(0, 0, W, H);
  // recessed panel, its corner cut toward the seam
  const panel = (y0, y1, cut, f) => poly(f, [26, y0], [W - 20 - cut, y0], [W - 20, y0 + cut], [W - 20, y1], [26, y1]);
  panel(30, 226, 46, dark); panel(38, 226, 46, light);
  panel(312, 470, 0, dark); panel(320, 470, 0, light);
  // a tall window at the seam side with a slanted glint
  poly(ink, [150, 66], [196, 66], [214, 84], [214, 200], [150, 200]); poly('#2f5f8c', [157, 73], [193, 73], [207, 87], [207, 193], [157, 193]); poly('#8fd0f0', [157, 150], [207, 100], [207, 122], [157, 172]);
  // slats
  x.fillStyle = dark; for (let i = 0; i < 5; i++) x.fillRect(46, 78 + i * 24, 80, 9);
  // the ship's colour: a band at the height of the wall stripe that turns into an arrow at the seam (two leaves shut = one diamond)
  x.fillStyle = ink; x.fillRect(0, 244, W, 52); x.fillStyle = band; x.fillRect(0, 250, W, 40);
  poly(ink, [W, 206], [W, 334], [W - 66, 270]); poly('#f4f6fa', [W, 222], [W, 318], [W - 49, 270]); poly(band, [W, 242], [W, 298], [W - 29, 270]);
  // shine across the lower panel
  poly('rgba(225,238,255,0.28)', [70, 470], [130, 320], [160, 320], [100, 470]); poly('rgba(225,238,255,0.28)', [116, 470], [176, 320], [186, 320], [126, 470]);
  // kick plate with hazard bars
  x.fillStyle = ink; x.fillRect(0, 478, W, 34); for (let i = -1; i < 9; i++) poly('#f0b428', [i * 34 + 4, 508], [i * 34 + 20, 508], [i * 34 + 38, 484], [i * 34 + 22, 484]);
  // seam and frame edge
  x.fillStyle = ink; x.fillRect(W - 7, 0, 7, H); x.fillRect(0, 0, 5, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
