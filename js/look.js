// The art style shared by the post chain and the crew programs (pause menu Look, CFG.look). LOOK.value: 1 = cel + retro TV set (default), 0 = classic.
// js/fx.js Post.setLook sets it; every lit material bands its lighting with it (js/gi.js CEL_FRAG, all graphics levels); the crew skin / hair / uniform programs (js/humans.js) read it through lookPatch, so switching costs no recompile.
export const LOOK = { value: 1 };
// The outline pass (js/fx.js INK_GLSL) draws rooms and objects heavier than people: crew materials and their ink hulls (js/ink.js) store their depth signal this much
// lower, so its sign tells them apart. 16 keeps it under 16 in size (half float steps of 1/128 there) and leaves 4 per MSAA quarter, more than the signal's own range.
export const CREW_TAG = 16;
// Crew finish for the cel look: flat paint in crisp tones. The room only sets how bright and what colour a person is: while the lights run, the normal
// is swapped for one that is the same all over the body, so no light leaves a gradient on it. The form is then drawn from the real (smooth) normal
// against one key direction, upper left of the picture: a lit tone and a coloured shadow, one hard edge between them, plus a thin cut-out rim light.
// part: 'skin' | 'hair' | 'cloth'. Call after giPatch. No light, texture or program added; the classic look skips all of it (uLook 0).
// A shader may set lkS (0..1) before the lights to paint its own shadow shapes (under the fringe, beside the nose: js/toonhead.js).
const TONE = {   // shadow: the paint is multiplied by this; edge: where the shadow starts (dot with the key); rim: strength
  skin: { shadow: [0.71, 0.5, 0.52], edge: 0.12, rim: 0.34, gloss: 0.3 },
  hair: { shadow: [0.55, 0.43, 0.56], edge: 0.2, rim: 0.42, gloss: 0 },
  cloth: { shadow: [0.56, 0.5, 0.7], edge: 0.42, rim: 0.2, gloss: 0 },
};
const v3 = (a) => `vec3(${a.map(x => x.toFixed(3)).join(', ')})`;
export function lookPatch(sh, part) {
  sh.uniforms.uLook = LOOK; const T = TONE[part];
  if (part === 'cloth') sh.fragmentShader = sh.fragmentShader.replaceAll('uHWDetail > 0.5', 'uHWDetail > 0.5 && uLook < 0.5');   // no weave folds, pilling or wear in the paint (js/hairwear.js clothPatch)
  sh.fragmentShader = sh.fragmentShader.replace('+ 0.3 * dot( eGN', '+ 0.06 * dot( eGN');   // js/gi.js EDGE_FRAG: the outline pass draws people where the depth jumps, not on every dip of a cheek or wrinkle of a sleeve
  sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor.a = 1.5 +', `gl_FragColor.a = ${(1.5 - CREW_TAG).toFixed(1)} +`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#define CEL_PEOPLE\nuniform float uLook; float lkS = 0.0;\n#include <common>')
    .replace('#include <lights_physical_fragment>', `vec3 lkN = normal; if (uLook > 0.5) { ${part === 'cloth' ? 'lkN = nonPerturbedNormal; ' : ''}normal = vec3(0.0, 0.5, 0.866); }
    #include <lights_physical_fragment>`)
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nvec3 lkE = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;   // before the bands')
    .replace('vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;', `vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
    if (uLook > 0.5) { normal = lkN;
      const vec3 LW = vec3(0.2126, 0.7152, 0.0722); vec3 lkL = lkE / max(diffuseColor.rgb, vec3(0.004)); float lkV = max(dot(lkL, LW), 1e-4);
      vec3 lkH = clamp(lkL / lkV, 0.0, 2.0); lkV *= 1.3 / pow(1.0 + lkV / 0.45, 0.78);   // a bright room lifts a person only a little past a normal one: the paint keeps its colour instead of washing out
      vec3 lkC = mix(vec3(1.0), lkH, 0.35) * lkV;   // the room's light: its level (compressed), and about a third of its colour
      float lkD = dot(lkN, vec3(-0.5, 0.52, 0.692)), lkW = clamp(fwidth(lkD), 0.004, 0.06);
      float lkLit = smoothstep(${T.edge.toFixed(2)} - lkW, ${T.edge.toFixed(2)} + lkW, lkD) * (1.0 - lkS);
      // black cloth is never black in a cartoon: it is painted deep navy, with a clear lit side and a brighter rim, so the body keeps its form
      vec3 lkP = diffuseColor.rgb; float lkK = ${part === 'cloth' ? '1.0 - smoothstep(0.02, 0.08, dot(lkP, LW))' : '0.0'}; lkP += lkK * mix(vec3(0.006, 0.007, 0.02), vec3(0.026, 0.034, 0.078), lkLit);
      totalDiffuse = lkP * lkC * mix(${v3(T.shadow)}, vec3(1.15, 1.09, 1.01), lkLit);${T.gloss ? `
      totalDiffuse *= 1.0 + ${T.gloss.toFixed(2)} * smoothstep(0.955 - lkW, 0.955 + lkW, lkD) * lkLit;   // a third flat tone where the light sits: forehead, cheekbone, bridge of the nose` : ''}
      float lkR = 1.0 - clamp(dot(lkN, normalize(vViewPosition)), 0.0, 1.0), lkRW = clamp(fwidth(lkR), 0.01, 0.2);
      totalDiffuse += vec3(0.55, 0.85, 1.0) * lkV * ${T.rim.toFixed(2)} * (0.2 + diffuseColor.rgb) * (1.0 + 1.6 * lkK) * smoothstep(0.7 - lkRW, 0.7 + lkRW, lkR) * smoothstep(0.15, 0.3, lkN.x) * step(0.0, lkN.z);
      reflectedLight.directSpecular = reflectedLight.indirectSpecular = vec3(0.0); }`);
}
// Where the toon hair ends (js/toonhair.js cuts the shell with it, js/toonhead.js paints its shadow on the forehead with it). f: face space (js/toonhead.js),
// st = (part angle, height at the part, lowest y of the long hair, style: 0 long, 1 swept, 2 crew cut, 3 curls, 4 pixie, 5 bun, 6 ponytail). Returns > 0 inside the hair (metres in y, roughly); lk = (across a lock 0..1, -).
export const HAIR_EDGE = `
float hrAng(vec3 f) { return atan(f.x, f.z + 0.085); }   // 0 = front, only jumps at the back
float hrSaw(float x) { float f = fract(x); return f < 0.8 ? pow(f / 0.8, 1.7) : (1.0 - f) / 0.2; }   // one lock: a long sweep down to a point, a quick way back up
float hairIn(vec3 f, vec4 st) {
  float a = hrAng(f), b = abs(a);
  if (st.w > 0.5) {   // short: a hairline of its own per style, clear round the ear, down to the nape
    float y, tm = 0.044, sb = 0.008;
    if (st.w < 1.5) y = 0.066 + 0.012 * clamp(a / 0.6, -1.0, 1.0) - 0.007 * hrSaw(a * 1.9 + 0.3);   // swept to one side
    else if (st.w < 2.5) { y = 0.068 - 0.006 * smoothstep(0.1, 0.4, b); tm = 0.054; sb = 0.012; }   // crew cut: a clean square line
    else if (st.w < 3.5) { y = 0.062 - 0.007 * abs(sin(a * 7.0 + 0.6)); tm = 0.045; }   // curls: scalloped
    else if (st.w < 4.5) { y = 0.055 + 0.014 * clamp(a / 0.5, -1.0, 1.0) - 0.024 * hrSaw(a * 2.1 + 0.35); tm = 0.03 + 0.008 * sign(a); sb = -0.03 + 0.05 * abs(b - 1.12); }   // pixie: a slanted fringe, points in front of the ear
    else { float d = a - st.x * 0.55, e = abs(d); y = 0.063 + 0.013 * exp(-e * e * 60.0) + 0.004 * smoothstep(0.1, 0.3, e) - 0.012 * smoothstep(0.3, 0.75, e); tm = 0.043; sb = 0.004; }   // tied back: a notch at the part, falling away in a curve to the temples
    y = mix(y, tm, smoothstep(0.45, 0.8, b)); y = mix(y, sb, smoothstep(0.92, 1.2, b)); y = mix(y, 0.008, smoothstep(1.3, 1.42, b)); y = mix(y, st.w > 4.5 ? -0.05 : -0.078, smoothstep(1.95, 2.2, b));
    float h = f.y - y;
    if (st.w > 4.5) {   // loose locks: one curling in front of each ear (one longer), and a thin one across the forehead from the part
      float sd = st.x >= 0.0 ? 1.0 : -1.0, lo = a * sd > 0.0 ? -0.03 : -0.02, q = clamp((0.05 - f.y) / (0.05 - lo), 0.0, 1.0);
      h = max(h, min(0.0075 * (1.0 - q * q) + 0.0006 - abs(b - 0.93 - 0.13 * sin(q * 3.6) + 0.1 * q) * 0.085, min(f.y - lo, 0.068 - f.y)));
      float g = clamp((0.074 - f.y) / 0.042, 0.0, 1.0); h = max(h, min(0.0048 * (1.0 - g * g) + 0.0003 - abs(a - st.x * 0.55 - sd * (0.03 + 0.42 * g * g)) * 0.07, min(f.y - 0.032, 0.086 - f.y))); }
    return h; }
  float d = a - st.x, u = abs(d) * 3.3 + 0.12, n = floor(u), am = 0.012 + 0.006 * fract(sin(n * 12.9 + st.x * 7.0) * 43.7);
  float y = mix(st.y, 0.037, smoothstep(0.0, 0.62, abs(d))) - am * hrSaw(u) * smoothstep(0.0, 0.2, abs(d));
  float side = (b - 0.76 - 0.07 * smoothstep(0.0, -0.07, f.y)) * 0.1;   // the long hair beside the face
  float len = st.z - 0.016 * hrSaw(b * 1.9 + 0.3);
  return min(max(f.y - y, side), f.y - len);
}`;
