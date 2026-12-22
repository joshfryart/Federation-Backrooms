// The shuttlecraft's hull: one smooth lofted shell with a painted livery (js/world.js buildProp 'shuttle' puts it in place of the plain boxes; the nacelles, the footprint
// and the height stay). One mesh, one 1024 px texture drawn once, no text but the hull number. Nose points to +x, origin on the floor under the middle.
import * as THREE from 'three';
// section: x, bottom, top, half width
const SEC = [[-1.12, 0.42, 1.02, 0.46], [-1.09, 0.34, 1.12, 0.6], [-1.0, 0.29, 1.2, 0.7], [-0.8, 0.28, 1.24, 0.75], [-0.3, 0.28, 1.25, 0.76], [0.3, 0.28, 1.24, 0.76], [0.66, 0.28, 1.2, 0.75], [0.9, 0.28, 1.05, 0.73], [1.16, 0.28, 0.86, 0.69], [1.4, 0.3, 0.75, 0.61], [1.56, 0.33, 0.67, 0.5], [1.65, 0.39, 0.6, 0.36]];
const N = 56, X0 = SEC[0][0], X1 = SEC[SEC.length - 1][0], P = 0.42;   // P: superellipse power, a box with generous round corners
let geo = null, mat = null;
function hullGeo() {
  const pos = [], uv = [], ix = [], ring = N + 1;
  const put = ([x, y0, y1, w], squash = 1) => {
    const pts = []; for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pts.push([Math.sign(c) * Math.abs(c) ** P * w * squash, (y0 + y1) / 2 + Math.sign(s) * Math.abs(s) ** P * (y1 - y0) / 2 * squash]); }
    let L = 0; const at = [0]; for (let i = 1; i <= N; i++) at.push(L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    pts.forEach(([z, y], i) => { pos.push(x, y, z); uv.push((x - X0) / (X1 - X0), L ? at[i] / L : i / N); });
  };
  put(SEC[0], 0.001); SEC.forEach(s => put(s)); put(SEC[SEC.length - 1], 0.001);
  for (let r = 0; r < SEC.length + 1; r++) for (let i = 0; i < N; i++) { const a = r * ring + i, b = a + ring; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal; for (let r = 0; r < SEC.length + 2; r++) { const a = r * ring, b = a + N, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / l, y / l, z / l); n.setXYZ(b, x / l, y / l, z / l); }   // the seam under the belly
  return g;
}
function livery() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), INK = '#14101f', X = (x) => (x - X0) / (X1 - X0) * S;
  g.fillStyle = '#f3ead2'; g.fillRect(0, 0, S, S);
  const side = () => {   // one flank, drawn upright in metres: x along the hull, v = share of the way round (0.15 the sill, 0.35 the shoulder)
    const Y = (v) => S * (1 - v), path = (...p) => { g.beginPath(); p.forEach(([x, v], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(v))); };
    g.fillStyle = '#2b3566'; path([-1.2, 0], [1.8, 0], [1.8, 0.172], [1.0, 0.172], [0.8, 0.158], [-1.2, 0.158]); g.closePath(); g.fill();
    ['#c9283a', '#f0641e', '#ffc23c'].forEach((col, i) => { const d = i * 0.024; g.strokeStyle = col; g.lineWidth = 0.0245 * S; g.lineJoin = 'miter'; path([1.53 - i * 0.075, 0.52], [1.44 - i * 0.075, 0.36], [1.12 - i * 0.06, 0.186 + d], [0.12 - i * 0.05, 0.186 + d], [-0.46 - i * 0.05, 0.36 + d * 1.2], [-0.5 - i * 0.05, 0.52]); g.stroke(); });   // three bands that climb over the back and meet on the nose
    g.strokeStyle = INK; g.lineWidth = 5; path([1.57, 0.52], [1.48, 0.355], [1.14, 0.173], [0.12, 0.173], [-0.44, 0.34], [-0.44, 0.52]); g.stroke(); path([1.33, 0.52], [1.25, 0.37], [0.97, 0.247], [0.0, 0.247], [-0.6, 0.43], [-0.62, 0.52]); g.stroke();
    const win = (x, v, w, h) => { g.fillStyle = '#1d2a58'; g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.roundRect(X(x), Y(v + h), w * 368, h * S, 16); g.fill(); g.save(); g.clip(); g.fillStyle = '#6fb7e8'; for (const [o, k] of [[0.16, 0.12], [0.36, 0.05]]) { g.beginPath(); g.moveTo(X(x) + w * 368 * o, Y(v)); g.lineTo(X(x) + w * 368 * (o + k), Y(v)); g.lineTo(X(x) + w * 368 * (o + k + 0.28), Y(v + h)); g.lineTo(X(x) + w * 368 * (o + 0.28), Y(v + h)); g.fill(); } g.restore(); g.stroke(); };
    win(0.3, 0.266, 0.34, 0.06);                                                                                              // cockpit side window
    g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.roundRect(X(-0.98), Y(0.335), 0.5 * 368, 0.17 * S, 14); g.stroke(); win(-0.87, 0.268, 0.26, 0.045); g.fillStyle = '#ffc23c'; g.fillRect(X(-0.6), Y(0.226), 26, 12); g.lineWidth = 4; g.strokeRect(X(-0.6), Y(0.226), 26, 12);   // hatch, its window and handle
    for (const [x, v] of [[1.44, 0.262]]) { g.fillStyle = '#fff2b0'; g.strokeStyle = INK; g.lineWidth = 7; g.beginPath(); g.ellipse(X(x), Y(v + 0.004), 22, 34, 0, 0, 7); g.fill(); g.stroke(); }   // headlamp
    g.lineWidth = 3; g.strokeStyle = '#a99c86'; path([0.72, 0.262], [0.72, 0.4]); g.stroke();
  };
  side();
  const half = document.createElement('canvas'); half.width = S; half.height = S / 2; half.getContext('2d').drawImage(c, 0, S / 2, S, S / 2, 0, 0, S, S / 2);
  g.save(); g.translate(0, S / 2); g.scale(1, -1); g.drawImage(half, 0, 0); g.restore();   // the other flank mirrors it
  for (const [y, r] of [[0.713, 0], [0.287, Math.PI]]) { g.save(); g.translate(X(0.06), S * y); g.rotate(r); g.scale(1, 0.63); g.font = '900 112px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = INK; g.fillStyle = '#c9283a'; g.strokeText('07', 0, 0); g.fillText('07', 0, 0); g.restore(); }   // hull number, upright on both flanks (a metre is longer across the sheet than down it)
  // windscreen: across the slope over the nose, two panes and a post
  const W0 = X(0.7), W1 = X(1.13), T = S * 0.375, B = S * 0.625; g.fillStyle = '#1d2a58'; g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(W0, T + 26); g.lineTo(W1, T); g.lineTo(W1 + 14, S / 2); g.lineTo(W1, B); g.lineTo(W0, B - 26); g.closePath(); g.fill();
  g.save(); g.clip(); g.fillStyle = '#6fb7e8'; for (const [y, h] of [[0.41, 0.03], [0.455, 0.012], [0.545, 0.03], [0.59, 0.012]]) { g.beginPath(); g.moveTo(W0, S * y); g.lineTo(W0, S * (y + h)); g.lineTo(W1 + 20, S * (y + h - 0.045)); g.lineTo(W1 + 20, S * (y - 0.045)); g.fill(); } g.restore(); g.stroke();
  g.lineWidth = 12; g.beginPath(); g.moveTo(W0, S / 2); g.lineTo(W1 + 14, S / 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** the painted hull and its engine panel, ready to add to the shuttle prop. m: the world's shared materials */
export function shuttleHull(m, box) {
  const out = new THREE.Group(); out.name = 'shuttle_hull'; geo ||= hullGeo(); mat ||= new THREE.MeshStandardMaterial({ map: livery(), roughness: 0.45, metalness: 0.05 });
  const h = new THREE.Mesh(geo, mat); h.castShadow = h.receiveShadow = true; out.add(h);
  out.add(box(0.05, 0.34, 0.9, m.dark, -1.12, 0.52, 0)); for (const z of [-0.24, 0.24]) out.add(box(0.03, 0.16, 0.34, m.glowO, -1.145, 0.61, z));   // engine panel
  return out;
}
