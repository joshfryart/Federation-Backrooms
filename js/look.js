// The art style shared by the post chain and the crew programs (pause menu Look, CFG.look). LOOK.value: 1 = cel + retro TV set (default), 0 = classic.
// js/fx.js Post.setLook sets it; every lit material bands its lighting with it (js/gi.js CEL_FRAG, all graphics levels); the crew skin / hair / uniform programs (js/humans.js) read it through lookPatch, so switching costs no recompile.
export const LOOK = { value: 1 };
// Crew finish for the cel + TV set look (crew design round 3): a coloured rim light, warm skin in shadow, a soft shine band on hair.
// part: 'skin' | 'hair' | 'cloth'. Added just before opaque_fragment, on outgoingLight (HDR, before tone mapping); no light or texture added.
const RIM = { skin: 0.3, hair: 0.36, cloth: 0.24 };
export function lookPatch(sh, part) {
  sh.uniforms.uLook = LOOK;
  const extra = part === 'skin'
    ? `{ float lo = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)); outgoingLight *= mix(vec3(1.0), vec3(1.14, 0.9, 0.84), (1.0 - smoothstep(0.04, 0.32, lo)) * 0.65 * uLook); }   // warm skin shadows\n`
    : part === 'hair'
      ? `{ float b = smoothstep(0.46, 0.5, nl.y) * smoothstep(0.7, 0.66, nl.y); outgoingLight += (diffuseColor.rgb * 0.6 + 0.12) * b * 0.5 * uLook; }   // a crisp painted shine band across the crown (design target)\n`
      : '';
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLook;')
    .replace('#include <opaque_fragment>', `if (uLook > 0.001) { vec3 nl = normalize(normal), vv = normalize(vViewPosition);
      float rim = pow(1.0 - clamp(dot(nl, vv), 0.0, 1.0), 3.0);
      vec3 rc = mix(vec3(1.0, 0.45, 0.85), vec3(0.35, 0.85, 1.0), smoothstep(-0.4, 0.4, nl.x));   // magenta from the left, teal from the right, as the TV set wash
      outgoingLight += rc * rim * ${RIM[part].toFixed(2)} * uLook * (0.25 + diffuseColor.rgb);
      ${extra}}
    #include <opaque_fragment>`);
}
