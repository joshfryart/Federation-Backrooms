// The drawn face of the toon heads (js/toonhead.js): who has which face, and how it moves. Cel + TV set only.
//   personaOf():   one face per person from their seed: eye size and slant, brows, lips, 80s eye paint and blush, freckles, beards, wrinkles, a resting expression
//   noseRows() / shapeHead(): real noses and jaws, a few of each, built once per body kind and combination and shared by everyone who has it
//   faceDriver():  the expression weights the game already sets for the realistic head (js/faceanim.js: blinks, speech, moods, fear) drive the drawing
//   FACE_GLSL:     the drawing itself, in face space (metres, origin between the eyes, y up, z forward, x to the person's left)
import * as THREE from 'three';

const hash = (s, k) => { let h = Math.imul((s >>> 0) ^ 0x7f4a7c15, 2654435761) ^ Math.imul(k + 1, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2d); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- noses: rows from the bridge to under the tip: [y, how far it stands out, half width] (mm)
const NOSES = {
  straight: [[0, 0, 3], [-9, 3, 3.4], [-18, 6.5, 4.2], [-26, 10.5, 5.6], [-32, 13, 7], [-36, 11.5, 7.6], [-39.5, 6, 6.4], [-41.5, -1, 4]],
  button: [[-8, 0, 3], [-15, 2, 3.6], [-22, 5, 5], [-27, 10, 7.4], [-32, 13, 8.8], [-36.5, 11, 8.6], [-40, 5.5, 6.8], [-42, -1, 4]],
  long: [[3, 0, 3], [-8, 5, 3.4], [-18, 10, 4.2], [-28, 15.5, 5.2], [-36, 19, 6.4], [-41, 17, 7], [-44, 8, 6], [-45.5, -1, 3.8]],
  hook: [[3, 0, 3.4], [-6, 6.5, 4], [-14, 11.5, 4.8], [-23, 13.5, 5.6], [-32, 15.5, 6.8], [-39.5, 14.5, 7.6], [-43, 7, 6.4], [-44.5, -1, 4]],
  ski: [[0, 0, 2.8], [-9, 2.4, 3.2], [-18, 5, 3.8], [-25, 10.5, 4.8], [-29.5, 15, 5.8], [-34, 13, 6.6], [-38, 6, 5.8], [-40, -1, 3.8]],
  broad: [[-2, 0, 4], [-11, 3, 5], [-20, 6.5, 6.4], [-28, 11, 9], [-33.5, 13, 11.4], [-37.5, 11, 12], [-41, 5.5, 9.6], [-43, -1, 6]],
};
const NOSE_KEYS = Object.keys(NOSES);
// jaws: w: jaw width, c: cheek width, l: chin length (mm, + = longer), f: chin forward (mm), b: chin breadth (mm)
const JAWS = { plain: null, square: { w: 0.13, c: 0.02, l: 5, f: 3, b: 5 }, round: { w: 0.1, c: 0.1, l: -5, f: -1, b: 3 }, point: { w: -0.12, c: 0.02, l: 7, f: 4, b: -2 }, long: { w: 0, c: -0.06, l: 12, f: 2, b: 2 } };
const pick = (list, r) => { let n = 0; for (const [, w] of list) n += w; r *= n; for (const [k, w] of list) if ((r -= w) < 0) return k; return list[0][0]; };

// 80s eye paint: electric blue, violet, hot pink, teal, orange, lime
const PAINT = [[0.03, 0.2, 0.85], [0.33, 0.08, 0.75], [0.85, 0.05, 0.36], [0.0, 0.5, 0.45], [0.9, 0.3, 0.02], [0.4, 0.62, 0.03]];
const LIPS = [[0.5, 0.03, 0.05], [0.72, 0.05, 0.3], [0.42, 0.05, 0.3], [0.75, 0.14, 0.06], [0.33, 0.03, 0.07]];
// resting faces: how a person looks when nothing else moves the face. smile l / r, brow up l / r, brow down l / r, lids, teeth
const REST = {
  calm: [0.12, 0.08, 0, 0, 0, 0, 0, 0], grin: [0.75, 0.7, 0.2, 0.2, 0, 0, 0.1, 1], smirk: [0.75, -0.1, 0.55, 0, 0, 0.3, 0.12, 0], stern: [-0.35, -0.35, 0, 0, 0.7, 0.7, 0.12, 0],
  worry: [-0.3, -0.2, 0.75, 0.7, 0, 0, -0.35, 0], sleepy: [-0.05, 0, 0.35, 0.3, 0, 0, 0.5, 0], keen: [0.35, 0.35, 0.6, 0.6, 0, 0, -0.5, 0], doubt: [-0.2, 0.1, 0, 0.85, 0.5, 0, 0.12, 0],
};
export function personaOf(seed, { female = false, kind = '', grey = false } = {}) {
  const h = (k) => hash(seed, k), heavy = /heavy/.test(kind);
  const nose = pick(female ? [['straight', 3], ['button', 3], ['ski', 3], ['long', 1.2], ['hook', 0.8], ['broad', 1.6]] : [['straight', 2.4], ['button', 1.2], ['ski', 0.8], ['long', 2], ['hook', 2], ['broad', 2.4]], h(1));
  const jaw = pick(female ? [['plain', 3], ['round', 2.4], ['point', 2], ['square', 0.8], ['long', 0.8]] : [['plain', 1.5], ['square', heavy ? 4 : 2.6], ['round', 1.4], ['point', 1], ['long', 1.6]], h(2));
  const paint = h(3) < (female ? 0.62 : 0.14), beard = female ? 0 : pick([[0, 3.2], [1, 2], [2, 1.5], [3, 1.6], [4, 1.2], [5, 1.3], [6, 1.6]], h(4));   // 0 none, 1 moustache, 2 handlebar, 3 full beard, 4 goatee, 5 mutton chops, 6 stubble
  return { nose, jaw, beard, rest: pick([['calm', 3], ['grin', 1.6], ['smirk', 1.8], ['stern', 1.3], ['worry', 0.8], ['sleepy', 1], ['keen', 1.6], ['doubt', 1.2]], h(5)),
    eye: 0.94 + 0.26 * h(6), slant: (h(7) - 0.4) * 0.2, brow: (female ? 0.75 : 0.95) + h(8) * h(8) * 0.95, lip: 0.85 + 0.4 * h(9), round: h(10),
    paint: paint ? new THREE.Vector4(...PAINT[Math.floor(h(11) * PAINT.length)], h(12) < 0.35 ? 1 : 0.62) : new THREE.Vector4(0, 0, 0, 0), lips: female && h(13) < 0.75 ? LIPS[Math.floor(h(14) * LIPS.length)] : null,
    blush: female ? 0.35 + 0.45 * h(15) : 0.25 * h(15), freckles: h(16) < 0.24 ? 1 : 0, lines: grey ? 1 : h(17) < 0.22 ? 0.7 : 0, mole: h(18) < 0.18 ? (h(19) < 0.5 ? 1 : -1) : 0 };
}

// ---------------------------------------------------------------- the head's shape
const ss = (a, b, x) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
/** a look from the character builder (js/looks.js) over what the seed gave */
export function wearLook(who, own) {
  if (!own) return who; const P = PAINT[own.paint];
  return Object.assign(who, { nose: own.nose, jaw: own.jaw, rest: own.rest, beard: own.beard, freckles: own.marks === 'freckles' ? 1 : 0, mole: own.marks === 'mole' ? 1 : 0, lines: own.marks === 'lines' ? 1 : 0, paint: P ? new THREE.Vector4(...P, 1) : new THREE.Vector4(0, 0, 0, 0), lips: P ? LIPS[own.paint % LIPS.length] : null });
}
/** moves one point of the head (face space, in place) for a jaw; the neck, the skull and the hairline stay where the hair and the collar expect them */
function jawAt(f, J) {
  if (!J) return f; const y = f.y, fr = ss(-0.1, -0.05, f.z), up = ss(-0.135, -0.112, y), k = fr * up;
  f.x *= 1 + J.w * ss(-0.03, -0.085, y) * k + J.c * Math.exp(-(((y + 0.045) / 0.028) ** 2)) * k;
  const ch = ss(-0.07, -0.108, y) * ss(-0.075, -0.025, f.z); f.y -= J.l * 1e-3 * ch * up; f.z += J.f * 1e-3 * ch;
  f.x += Math.sign(f.x) * J.b * 1e-3 * Math.min(1, Math.abs(f.x) / 0.012) * ch; return f;
}
export const NOSE_COLS = 11, NOSE_ROWS = 8;
/** the nose as a patch standing on the face, NOSE_ROWS x NOSE_COLS points in face space (its rim sunk into the skin); front(x, y) = the z of the face there */
export function nosePoints(name, front, k = 1) {
  const out = []; for (const [y, h, w] of NOSES[name] || NOSES.straight) for (let i = 0; i < NOSE_COLS; i++) { const a = (i / (NOSE_COLS - 1) - 0.5) * Math.PI, x = Math.sin(a) * w * 1e-3 * k, c = Math.cos(a);
    out.push(new THREE.Vector3(x, y * 1e-3, front(x, y * 1e-3) + (Math.pow(c, 0.8) * (h + 1.5) - 1.5) * 1e-3 * k)); }
  return out;
}
/** a head with this person's nose and jaw: base = buildToonHead's geometry (userData: skull vertex count, frame, face -> mesh map). Cached on the base. */
export function shapeHead(base, nose, jaw) {
  const U = base.userData, key = nose + '|' + jaw, C = U.shapes || (U.shapes = {}); if (C[key]) return C[key];
  const FA = base.attributes.aFace, n = FA.count, i0 = U.nose0, P = new Float32Array(n * 3), F2 = FA.array.slice(), f = new THREE.Vector3(), J = JAWS[jaw], np = nosePoints(nose, U.front, U.noseK);
  for (let i = 0; i < n; i++) { if (i >= i0) { f.copy(np[i - i0]); f.toArray(F2, i * 3); } else f.fromBufferAttribute(FA, i); jawAt(f, i < U.skull || i >= i0 ? J : null); U.toMesh(f).toArray(P, i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aFace', new THREE.BufferAttribute(F2, 3));
  g.setAttribute('skinIndex', base.attributes.skinIndex); g.setAttribute('skinWeight', base.attributes.skinWeight); g.setIndex(base.index); U.smooth(g); g.userData = { face: U.face, ear: U.ear };
  return (C[key] = g);
}

// ---------------------------------------------------------------- expression: weights -> uniforms
const cl = (x, a, b) => (x < a ? a : x > b ? b : x);
export function faceUniforms(p, skin, hairCol) {
  const u = {
    uFA: { value: new THREE.Vector4() }, uFB: { value: new THREE.Vector4() }, uFC: { value: new THREE.Vector4() }, uFD: { value: new THREE.Vector4() },
    uPS: { value: new THREE.Vector4(p.eye, p.slant, p.brow, p.lip) }, uPT: { value: new THREE.Vector4(p.beard, p.freckles, p.blush, p.lines) }, uPaint: { value: p.paint },
    uLipC: { value: p.lips ? new THREE.Vector4(...p.lips, 1) : new THREE.Vector4(0, 0, 0, 0) }, uBeard: { value: hairCol.clone() }, uPX: { value: new THREE.Vector2(p.mole, p.round) },
  };
  return u;
}
/** set(faceW, yaw, pitch): the game's expression weights plus the person's resting face. Cheap: a few numbers, no geometry. */
export function faceDriver(u, p) {
  const R = REST[p.rest] || REST.calm;
  let W = {}; const g = (k) => W[k] || 0;   // set runs for every face every frame: its helpers are made once
  const lid = (c, o) => cl(Math.max(c, 0) - o * 0.8 + (R[6] * (1 - cl(c * 2, 0, 1)) * (R[6] > 0 ? 0.55 : 0.8)), -0.6, 1);
  const set = (w = {}, yaw = 0, pitch = 0) => {
    W = w; const jaw = g('JawDrop'), busy = cl(Math.max(jaw * 1.6, g('MouthLeftPullUp'), g('MouthRightPullUp'), g('MouthLeftPullDown'), g('MouthRightPullDown')) * 1.5 - 0.15, 0, 1), rs = 1 - busy * 0.75;
    const bw = cl(Math.max(g('LeftBrowDown'), g('RightBrowDown'), g('LeftInnerBrowUp'), g('RightInnerBrowUp')) * 1.6 - 0.2, 0, 1), rb = 1 - bw * 0.8;
    u.uFA.value.set(lid(g('LeftUpperLidClosed'), g('LeftUpperLidOpen')), lid(g('RightUpperLidClosed'), g('RightUpperLidOpen')), cl(yaw * 0.021, -0.0062, 0.0062), cl(pitch * 0.021, -0.0042, 0.0036));
    const rnd = Math.min(g('MouthLeftPullDown'), g('MouthRightPullDown')) * cl(jaw * 5, 0, 1);   // both corners in while the jaw is open: the "oh" of js/faceanim.js, not a frown
    u.uFB.value.set(cl(jaw, 0, 1), cl(g('MouthLeftPullUp') * 1.7 - (g('MouthLeftPullDown') - rnd) * 1.5 + R[0] * rs, -1, 1.1), cl(g('MouthRightPullUp') * 1.7 - (g('MouthRightPullDown') - rnd) * 1.5 + R[1] * rs, -1, 1.1), cl(rnd * 1.8, 0, 1));
    u.uFC.value.set(cl(g('LeftInnerBrowUp') * 1.3 + R[2] * rb, 0, 1.2), cl(g('RightInnerBrowUp') * 1.3 + R[3] * rb, 0, 1.2), cl(g('LeftBrowDown') * 1.2 + R[4] * rb, 0, 1.2), cl(g('RightBrowDown') * 1.2 + R[5] * rb, 0, 1.2));
    u.uFD.value.set(g('UpperLipUp'), g('NoseWrinkler'), R[7] * rs, 0);
  };
  set(); return set;
}

// ---------------------------------------------------------------- the drawing
// uTF = (mouth y, nose y, chin y, nose z); uTP = (female, three weights -1..1 / 0..1 / -1..1)
// uFA: lid left / right (1 shut, below 0 wide open), gaze x, y (m); uFB: jaw 0..1, smile left / right -1..1, round; uFC: brow up l / r, brow down l / r; uFD: upper lip up, nose wrinkled, teeth
// uPS: eye size, slant, brow weight, lip size; uPT: beard, freckles, blush, lines; uPaint: eye paint rgb + amount; uLipC: lipstick; uPX: mole side, eye roundness
export const FACE_UNIFORMS = 'uniform vec4 uTF, uTP, uEar, uCut, uFA, uFB, uFC, uFD, uPS, uPT, uPaint, uLipC; uniform vec3 uIris, uBrow, uBeard; uniform vec2 uPX;';
export const FACE_GLSL = `
float tAA(float d, float w) { return 1.0 - smoothstep(-w, w, d); }   // inside (d < 0), one pixel soft
float sat(float x) { return clamp(x, 0.0, 1.0); }
float cap1(float u) { return sqrt(max(0.0, 1.0 - u * u)); }
float hs1(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void toonFace(inout vec3 col, vec3 f, vec3 skin) {
  float fem = uTP.x, nY = uTF.y, fr = smoothstep(-0.045, -0.02, f.z);
  vec2 q = f.xy; float px = max(max(fwidth(q.x), fwidth(q.y)), 1e-5), s = q.x < 0.0 ? -1.0 : 1.0, ax = abs(q.x), far = smoothstep(0.0014, 0.004, px);
  bool lf = s > 0.0; float lid = lf ? uFA.x : uFA.y, up = lf ? uFC.x : uFC.y, dn = lf ? uFC.z : uFC.w, smA = 0.5 * (uFB.y + uFB.z), sm = mix(uFB.z, uFB.y, smoothstep(-0.012, 0.012, q.x));
  vec3 ink = vec3(0.02, 0.01, 0.012), deep = skin * vec3(0.4, 0.25, 0.25);
  // cheeks: blush, swept up to the temple like the photographs; freckles over the nose
  { vec2 c = vec2(ax - 0.044, q.y + 0.034 - 0.004 * sm); c = vec2(c.x * 0.8 + c.y * 0.6, c.y * 0.8 - c.x * 0.6); float b = length(c / vec2(0.021, 0.0095)) - 1.0;
    col = mix(col, skin * vec3(1.12, 0.62, 0.62), tAA(b, max(px / 0.0095, 0.05)) * uPT.z * fr * step(-0.075, f.z));
    if (uPT.y > 0.5) { vec2 g = vec2(q.x, q.y) / 0.0068, id = floor(g), o = vec2(hs1(id), hs1(id + 7.3)) * 0.6 + 0.2; float r = length(fract(g) - o) * 0.0068, m = step(0.42, hs1(id + 3.1)) * smoothstep(0.052, 0.04, ax) * smoothstep(0.017, 0.010, abs(q.y + 0.030));
      col = mix(col, skin * vec3(0.66, 0.46, 0.4), tAA(r - 0.0009 - 0.0005 * hs1(id + 1.7), px) * m * fr * (1.0 - far)); } }
  // beard: a flat shape in the hair colour with a cut edge; it opens round the mouth and moves with it
  float mw = mix(0.0225, 0.0205, fem) * (1.0 + 0.16 * smA - 0.36 * uFB.w - 0.08 * uFB.x), lx = q.x / mw, cx = min(lx * lx, 1.7);
  float mY = uTF.x + 0.0006 + (0.0068 * sm - 0.0004) * cx - 0.0022 * smA, opn = (0.021 * uFB.x + 0.0052 * uFD.z * sat(smA)) * (1.0 - 0.25 * uFB.w * 0.0);
  float bo = opn * pow(max(0.0, 1.0 - lx * lx), 0.55), upL = mY + bo * 0.2 + 0.0035 * uFD.x * cap1(clamp(lx, -1.0, 1.0)), loL = mY - bo * 0.8;
  if (uPT.x > 0.5) { float st = uPT.x, d = 1.0, jag = 0.0016 * abs(fract(q.x / 0.0055) - 0.5) * 2.0, u = ax / 0.030;
    float mus = max(abs(q.y - (mY + 0.0128 - 0.0075 * u * u)) - 0.0062 * (1.0 - 0.45 * u) - jag * 0.7, ax - 0.031);   // a chevron under the nose
    mus = max(mus, 0.0009 - ax);   // the parting
    float curl = min(abs(length(vec2(ax - 0.0345, q.y - mY - 0.0105)) - 0.0062) - 0.0021, max(abs(q.y - (mY + 0.0105 - 0.012 * u + 0.004 * u * u)) - 0.0050 * (1.1 - u * 0.62), ax - 0.0335)); if (ax < 0.0345 && q.y > mY + 0.0105) curl = max(curl, 0.0345 - ax - 0.004);   // waxed ends
    float jawl = -(f.y - (uTF.x + 0.012 + 0.034 * smoothstep(0.030, 0.056, ax) + 0.004 * smoothstep(0.02, 0.03, ax))) * 1.0, beardD = -jawl - jag * 1.2; float keep = length(vec2(q.x / 1.25, (q.y - mY + 0.002 + 0.4 * opn) / (0.8 + opn * 40.0))) - 0.0165;   // clear of the lips
    float back = -0.088 - f.z;
    float full = min(max(max(beardD, -keep), back), mus), goat = min(max(max(length(vec2(q.x / 0.95, (f.y - uTF.x + 0.030) / 1.35)) - 0.0205 - jag, -keep), f.y - uTF.x + 0.006), mus);
    float blob = (length(vec2((ax - 0.050) / 0.019, (f.y - uTF.x - 0.004) / 0.021)) - 1.0) * 0.019, chops = min(blob, max(max(f.y - 0.006, uTF.x - f.y), 0.0545 - ax)) + jag * 1.2;   // narrow in front of the ear, a rounded bush on the jaw
    chops = max(chops, max(back, uEar.z + 0.0175 - 0.12 * (f.y - uEar.y) - f.z));
    d = st < 1.5 ? mus : st < 2.5 ? curl : st < 3.5 ? full : st < 4.5 ? goat : st < 5.5 ? chops : 1.0;
    if (st > 5.5) { float g = max(max(beardD, back), -max(keep + 0.004, -0.02)); g = min(g, mus); float dots = step(0.35, hs1(floor(f.xy / 0.0021 + f.z * 90.0))); col = mix(col, mix(skin, uBeard * 0.6 + skin * vec3(0.3, 0.26, 0.3), 0.42), tAA(g, 0.0012) * mix(dots * 0.5 + 0.5, 0.75, smoothstep(0.0003, 0.0008, px))); }
    float w = max(px, 1e-5) * 1.2, in1 = tAA(d, w), wh = fract((q.x * (0.6 + 6.0 * max(0.0, -q.y - 0.05)) + (st < 3.0 ? 0.35 * s * q.y : 0.0)) / 0.0052);
    vec3 bc = uBeard * (1.0 - 0.38 * step(0.78, wh) * (1.0 - far)); float zf = smoothstep(-0.115, -0.1, f.z);
    col = mix(col, bc, in1 * zf); col = mix(col, uBeard * 0.16, tAA(abs(d) - 0.00055, px) * (1.0 - far) * zf); }
  // eyes: a big almond, the iris clipped by the lids, pupil and two glints. The upper lid closes over it
  { vec2 e = vec2(ax - 0.0315, q.y - 0.001); e.y -= uPS.y * e.x; float sz = uPS.x, hw = 0.0202 * (1.0 + 0.35 * (sz - 1.0)), u = clamp(e.x / hw, -1.0, 1.0), c2 = max(0.0, 1.0 - u * u), wide = max(0.0, -lid);
    float top = (0.0124 + 0.0022 * uPX.y + 0.003 * wide) * sz * pow(c2, 0.68) * (1.0 - 0.16 * u), bot = -(0.0070 + 0.0016 * uPX.y + 0.0012 * wide - 0.0026 * sat(sm)) * sz * c2 * (1.0 + 0.15 * u);
    float inX = tAA(abs(e.x) - hw, px), inE = inX * tAA(e.y - top, px) * tAA(bot - e.y, px);
    // eye paint: a wing of colour from the lash line to the brow, past the outer corner
    if (uPaint.a > 0.01) { float pu = e.x / hw, pt = mix(0.0075, 0.0125, uPaint.a) * (1.0 - 0.55 * (pu - 0.35) * (pu - 0.35)) + max(0.0, pu - 0.6) * 0.004, pd = max(e.y - 0.0118 * sz * pow(max(0.0, 1.0 - pu * pu * 0.42), 1.5) - pt * sqrt(max(0.0, 1.0 - pow(abs(pu - 0.12) / 1.24, 3.0))), -(e.y - bot - 0.002)); pd = max(pd, (abs(pu - 0.14) - 1.2 + 0.05 * step(e.y, 0.0)) * hw);
      col = mix(col, uPaint.rgb * (0.35 + 0.85 * dot(skin, vec3(0.33)) + 0.35), tAA(pd, px) * fr * 0.9); }
    float rest = 0.13 + 0.05 * uTP.w, shut = sat(lid), lidY = mix(top - rest * (1.0 - wide) * (top - bot) * (0.6 + 0.4 * c2), bot + 0.0006, shut);
    vec3 eye = vec3(0.95, 0.93, 0.89);
    vec2 ic = e - vec2(-0.0010 + uFA.z * s, 0.0014 + uFA.w); float ir = length(ic), irR = 0.0097 * sz * (1.0 - 0.10 * wide), a = tAA(ir - irR, px);
    eye = mix(eye, uIris, a); eye = mix(eye, uIris * 1.7 + 0.02, tAA(length(ic + vec2(0.0, 0.0028)) - irR * 0.62, px) * a * 0.75);   // the lower half of the iris catches the light
    eye = mix(eye, uIris * 0.22, a * (1.0 - tAA(ir - irR * 0.84, px)));   // a dark ring
    eye = mix(eye, vec3(0.02, 0.012, 0.015), tAA(ir - irR * 0.44, px));
    eye = mix(eye, eye * vec3(0.62, 0.62, 0.74), tAA(lidY - 0.0030 - e.y, px));   // the lid's hard shadow on the ball
    eye = mix(eye, vec3(1.0), max(tAA(length(ic - vec2(-0.0032 * s, 0.0036)) - 0.0022, px), tAA(length(ic - vec2(0.0034 * s, -0.0036)) - 0.0011, px)));
    vec3 lc = uPaint.a > 0.01 ? uPaint.rgb * (0.3 + 0.7 * dot(skin, vec3(0.33)) + 0.3) * 0.85 : skin * vec3(0.86, 0.78, 0.76);
    eye = mix(eye, lc, tAA(lidY - e.y, px));
    eye = mix(eye, uIris * 0.25, far * 0.55 * (1.0 - shut));   // far away the white, iris and pupil share a pixel or two: read as dark eyes, not blank ones
    col = mix(col, eye, inE * fr);
    // upper lid line: thick, sweeping past the outer corner in a small flick; a thin lower line on the outer half
    float ux = e.x / hw, lw = mix(0.0013, 0.0021, fem), aw = abs(ux); lw = max(lw, px * 0.7); float flick = smoothstep(0.85, 1.25, ux) * 0.004 * (ux - 0.85) * (1.0 - 1.6 * shut);
    float dU = abs(e.y - (mix(top, lidY, 0.94) + flick)) - lw * (1.0 - 0.6 * smoothstep(0.9, 1.35, aw));
    float lines = tAA(dU, px) * tAA(abs(e.x) - hw * mix(1.2, 1.32, fem), px) * step(-1.05, ux);
    float low = tAA(abs(e.y - bot) - 0.0006, px) * smoothstep(-0.1, 0.6, ux) * inX * 0.8;
    float crease = tAA(abs(e.y - top - 0.0016 * c2 - 0.0004) - 0.0005, px) * inX * smoothstep(-0.8, 0.0, u) * 0.6 * (1.0 - far);
    col = mix(col, ink, max(lines, max(low, crease)) * fr);
    // under the eye: a fold when the cheek lifts, bags and crow's feet with age
    float bag = tAA(abs(e.y - bot + 0.0042 + 0.0008 * uPT.w) - 0.00045, px) * smoothstep(0.95, 0.5, abs(ux + 0.1)) * max(0.5 * smoothstep(0.35, 0.9, sm), 0.6 * uPT.w);
    vec2 cf = vec2(ax - 0.0555, q.y - 0.001); float crow = tAA(abs(abs(cf.y) - 0.0032 - 0.32 * max(cf.x, 0.0)) - 0.00045, px) * step(0.0, cf.x) * step(cf.x, 0.0085) * max(0.75 * uPT.w, 0.6 * smoothstep(0.55, 1.0, sm));
    col = mix(col, deep, max(bag, crow) * fr * (1.0 - far));
    // brows: thick and dark, tapering to the tail. Up: the arch lifts; down: the inner end drops into a frown; worry: the inner end lifts
    float bx = (ax - 0.0305) / 0.0235, wor = up * (1.0 - sat(sm + 0.4)), bw = uPS.z;
    float by = mix(0.0232, 0.0250, fem) + 0.0015 * (uPS.x - 1.0) * 10.0 * 0.12 - mix(0.0030, 0.0044, fem) * (1.0 + 0.4 * uTP.y) * bx * bx - mix(0.0011, 0.0014, fem) * (1.0 + 0.5 * uTP.w) * bx + uPS.y * 0.02 * bx;
    by += up * (0.0068 - 0.0044 * wor * bx) - dn * (0.0046 - 0.0050 * bx) - 0.0016 * shut;
    float bt = mix(0.0042, 0.0029, fem) * bw * (1.0 - 0.6 * smoothstep(0.0, 1.0, bx)) * smoothstep(-1.12, -0.8, bx), hair = 0.0011 * bw * abs(fract(q.x / 0.0042 - q.y / 0.009 * s) - 0.5) * (1.0 - far);
    float brow = tAA(abs(q.y - by) - bt + hair, px) * tAA(abs(bx) - 1.0, px / 0.0235);
    col = mix(col, uBrow, brow * fr);
    float frown = tAA(abs(ax - 0.0052 - 0.12 * (q.y - 0.012)) - 0.0005, px) * step(0.0125, q.y) * step(q.y, 0.024) * smoothstep(0.35, 0.8, dn);
    float fore = tAA(abs(q.y - (0.0435 + 0.006 * floor(q.y / 0.0075 - 5.3) * 0.0 - 9.0 * q.x * q.x + 0.004 * up)) - 0.0005, px) * smoothstep(0.03, 0.02, ax) * max(0.8 * uPT.w, 0.7 * smoothstep(0.6, 1.0, min(uFC.x, uFC.y)));
    col = mix(col, deep, max(frown, fore * 0.7) * fr * (1.0 - far)); }
  // ears: a bowl in shadow, open to the front, the fold inside the rim, and a line where the ear meets the cheek
  { float ey = (f.y - uEar.y) / uEar.w, eb = (uEar.z - f.z) / uEar.w - 0.2 * ey, side = step(uEar.x - 0.004, abs(f.x)); vec2 e = vec2(eb / 0.0145, ey / 0.0265); float r = length(e), pe = max(fwidth(r), 1e-4), on = side * step(r, 1.12);
    float bowl = length((e - vec2(-0.12, -0.1)) / vec2(0.5, 0.46)) - 1.0; lkS = max(lkS, tAA(bowl, pe * 2.0) * on);
    float rim = tAA(abs(length((e - vec2(-0.05, 0.02)) / vec2(0.72, 0.76)) - 1.0) - 0.09, pe) * step(-0.35, e.y) * smoothstep(-0.75, -0.5, e.x);
    float hinge = tAA(abs(e.x + 0.92 - 0.25 * e.y * e.y) - 0.07, pe) * step(abs(e.y), 0.5);
    col = mix(col, skin * vec3(0.36, 0.22, 0.22), max(rim, hinge) * on * (1.0 - smoothstep(0.0025, 0.005, px)) * 0.85); }
  // nose: the shape is real (js/toonface.js nosePoints); here its underside, the nostrils, the wrinkles of a snarl, and the shadow it throws to the right
  { float under = nY - 0.0035; lkS = max(lkS, tAA(q.y - under - 0.12 * ax, px) * step(under - 0.0085, q.y) * tAA(ax - 0.0085, px) * fr);
    float nos = tAA(length((vec2(ax - 0.0043, q.y - under + 0.0008)) / vec2(0.0021, 0.0011)) - 1.0, px / 0.0015);
    float wr = tAA(abs(q.y + 0.010 + 0.0045 * floor(-(q.y + 0.008) / 0.0045) * 0.0 + 0.3 * ax) - 0.0005, px) * step(ax, 0.009) * step(0.003, ax) * smoothstep(0.25, 0.7, uFD.y);
    lkS = max(lkS, tAA(abs(q.x - 0.0085 - 0.10 * (nY + 0.004 - q.y)) - 0.0030 * sat((0.012 - q.y + nY) / 0.02), px) * step(nY - 0.006, q.y) * step(q.y, nY + 0.012) * fr);
    col = mix(col, deep * 0.8, max(nos, wr) * fr); }
  // mouth: it opens (dark, teeth, tongue), smiles, frowns and rounds; a cupid's bow on the upper lip, a fuller lower lip
  { float inM = tAA(abs(lx) - 1.0, px / mw), b1 = ax / 0.004 - 1.0, b2 = q.x / 0.0022;   // squared by hand: pow() of a negative number is undefined and some phone drivers return NaN
    float thin = uPS.w * (1.0 - 0.22 * sat(smA)), bow = 0.0016 * exp(-b1 * b1 * 2.0) - 0.0012 * exp(-b2 * b2);
    float hu = (mix(0.0050, 0.0072, fem) * (1.0 + 0.14 * uTP.w) * pow(max(0.0, 1.0 - lx * lx), 0.55) + bow) * thin, hl = mix(0.0066, 0.0088, fem) * thin * pow(max(0.0, 1.0 - lx * lx), 0.65);
    float inU = inM * tAA(q.y - upL - hu, px) * tAA(upL - q.y, px), inD = inM * tAA(q.y - loL, px) * tAA(loL - hl - q.y, px), inO = inM * tAA(q.y - upL, px) * tAA(loL - q.y, px) * smoothstep(0.0004, 0.0016, bo);
    vec3 lp = mix(skin * vec3(0.78, 0.52, 0.49), skin * vec3(0.80, 0.34, 0.35), fem); lp = mix(lp, uLipC.rgb * (0.55 + 0.9 * dot(skin, vec3(0.33))), uLipC.a);
    col = mix(col, lp * 0.68, inU * fr); col = mix(col, lp, inD * fr);
    col = mix(col, min(lp * 1.5 + 0.07, vec3(1.0)), tAA(length(vec2(q.x + 0.004, q.y - loL + hl * 0.42) / vec2(0.0062, 0.0011)) - 1.0, px / 0.0011) * inD * (0.25 + 0.75 * max(fem, uLipC.a)) * fr);
    vec3 mo = vec3(0.10, 0.012, 0.02); mo = mix(mo, vec3(0.62, 0.13, 0.15), tAA(length(vec2(q.x / 1.5, q.y - loL - 0.0008)) - 0.0062, px) * step(0.25, uFB.x));   // the tongue
    float th = 0.0050 + 0.003 * (1.0 - uFB.x); mo = mix(mo, vec3(0.93, 0.91, 0.86), tAA(upL - th - q.y, px) * tAA(ax - mw * 0.86, px) * smoothstep(0.0018, 0.0036, bo + 0.002 * uFD.x));   // the upper teeth, one white band
    mo = mix(mo, mo * 0.45, tAA(upL - 0.0012 - q.y, px) * (1.0 - step(0.6, uFD.z) * 0.5));
    col = mix(col, mo, inO * fr);
    float edge = max(tAA(abs(q.y - upL - hu) - 0.0005, px), tAA(abs(q.y - loL + hl) - 0.0005, px)) * tAA(abs(lx) - 1.02, px / mw) * (0.3 + 0.3 * uLipC.a);
    float sw = 0.0008 * (1.0 - 0.7 * min(lx * lx, 1.0)), seam = max(tAA(abs(q.y - upL) - sw, px), tAA(abs(q.y - loL) - sw, px)) * tAA(abs(lx) - 1.1, px / mw);
    float dim = tAA(length(vec2((ax - mw * 1.12) * 1.6, q.y - mY)) - 0.0014, px) * smoothstep(0.2, 0.6, abs(sm)) * 0.8;
    col = mix(col, vec3(0.11, 0.035, 0.04), max(max(edge, seam), dim) * fr);
    // the fold from the nose round the mouth: with a smile, or with age; a short line under the lower lip
    float fx = 0.0135 + (nY - q.y) * (0.40 + 0.14 * sm) + 0.004 * sat(sm), fold = tAA(abs(ax - fx) - 0.00055, px) * step(q.y, nY + 0.001) * step(mY - 0.001, q.y) * max(0.8 * smoothstep(0.4, 0.8, sm), 0.7 * uPT.w) * step(uPT.x, 0.5);
    float chin = tAA(abs(length(vec2(q.x / 1.6, q.y - loL + hl + 0.0095)) - 0.006) - 0.0005, px) * step(q.y, loL - hl - 0.0065) * step(ax, 0.008) * 0.5 * step(uPT.x, 2.5);
    col = mix(col, deep, max(fold, chin) * fr * (1.0 - far));
    if (abs(uPX.x) > 0.5) col = mix(col, vec3(0.09, 0.04, 0.03), tAA(length(vec2(q.x - uPX.x * 0.0265, q.y - mY - 0.0095)) - 0.0012, px) * fr * (1.0 - far)); }
  // painted shadows: what the hair throws on the forehead, and the neck under the chin
  { float hd = hairIn(f + vec3(0.003, 0.0085, 0.0), uCut), pw = max(fwidth(hd), 1e-5); lkS = max(lkS, smoothstep(-pw, pw, hd) * step(-0.03, f.y));
    float jl = f.y - (uTF.z - 0.004) - 0.45 * max(0.0, -0.02 - f.z); lkS = max(lkS, tAA(jl, px)); }
}`;
