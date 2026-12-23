// Ink outlines for the cel + TV set look (CFG.look): an inverted hull drawn behind a mesh. A copy of the mesh with the same geometry, skeleton
// and morph weights is drawn back faces only in ink, each vertex pushed out along its normal by INK_PX pixels (worked out from the projection and the
// drawing buffer height, so the line keeps one width on screen at any distance and resolution). Done in the vertex shader, so it works on every graphics level (the post chain's ink only runs
// on High). The line thins out from INK_FADE[0] m and is gone by INK_FADE[1] m; js/perfcull.js stops drawing it past FACE_FAR (material name
// 'ink' is one of its face parts). The classic look (LOOK = 0) drops the hull in the vertex shader: no recompile, nothing else to toggle.
import * as THREE from 'three';
import { LOOK, CREW_TAG } from './look.js';
import { GI } from './gi.js';
export const INK_COLOR = 0x0a0610, INK_PX = 1.6, INK_FADE = [8, 13];
const INK_W = { value: INK_PX }, INK_H = { value: 1080 };   // line width in px, and the drawing buffer's height in px (setInkHeight, js/main.js resize)
// call when the canvas (or a render target the crew are drawn into) changes height, so the line stays INK_PX wide
export function setInkHeight(h) { INK_H.value = Math.max(1, h || 1080); }
const mats = new Map();
export function inkMaterial(color = INK_COLOR, cut = false) {
  const key = cut ? 'cut' + color : color; let m = mats.get(key); if (m) return m;
  m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide, name: 'ink' });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uInkW = INK_W; sh.uniforms.uInkH = INK_H; sh.uniforms.uLook = LOOK; sh.uniforms.giAmt = GI.u.giAmt;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uInkW; uniform float uInkH; uniform float uLook; varying float vInkD;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_SKINNING
        vec3 inkN = normalize( transformedNormal );
      #else
        vec3 inkN = normalize( normalMatrix * normal );
      #endif
      float inkD = -mvPosition.z;
      mvPosition.xyz += inkN * uInkW * 2.0 / ( projectionMatrix[ 1 ][ 1 ] * uInkH ) * inkD * smoothstep( ${INK_FADE[1].toFixed(1)}, ${INK_FADE[0].toFixed(1)}, inkD );
      gl_Position = projectionMatrix * mvPosition; vInkD = inkD;
      { vec4 inkB = projectionMatrix * vec4( mvPosition.xy, mvPosition.z - 0.03, 1.0 ); gl_Position.z = inkB.z / inkB.w * gl_Position.w; }   // 3 cm further back in depth only: in the creases of a bent sleeve the hull poked through the cloth as black specks
      if ( uLook < 0.5 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );   // classic look: no outline`);
    // the outline pass reads depth from alpha (js/gi.js EDGE_FRAG): the hull reports its own, so it gets no second line and a pinhole in far clothing no blot
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vInkD; uniform vec4 giAmt;').replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.a = 1.5 + 0.5 * log2( 1.0 + vInkD ) - ( giAmt.x > 0.5 ? ${CREW_TAG.toFixed(1)} : 0.0 );`);   // tagged as crew in the main scene (js/look.js CREW_TAG)
    if (cut) {   // a body with a drawn toon head (js/toonhead.js): no hull round the realistic head (its nose and lips poke through the toon head)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHead; varying float vHC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHC = aHead;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHC;').replace('#include <clipping_planes_fragment>', 'if (vHC > 0.02) discard;\n#include <clipping_planes_fragment>'); }
  };
  m.customProgramCacheKey = () => cut ? 'ink-hull-cut' : 'ink-hull';
  m.userData.shared = true;   // one material for every body: js/portraits.js must not dispose it with a face (that deleted the world's outline programs too, and the next frame compiled them again)
  mats.set(key, m); return m;
}
// three draws Math.random for every object's and material's uuid; the hulls are made on a private stream so a seeded run's
// page stream (crowd sim, test seeds) is exactly what it was without them
function ownRandom(fn) { const R = Math.random; let s = 0x1c0ffee; Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; try { return fn(); } finally { Math.random = R; } }
// add an ink hull behind each mesh of root that pick(name) accepts (skinned or not); returns the hulls
export function addInk(root, pick, color = INK_COLOR) { return ownRandom(() => addInk0(root, pick, color)); }
function addInk0(root, pick, color) {
  const list = []; root.traverse(o => { if (o.isMesh && !o.userData.ink && pick(o.material?.name || o.name || '', o)) list.push(o); });
  const out = [];
  for (const o of list) {
    const ink = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, inkMaterial(color)) : new THREE.Mesh(o.geometry, inkMaterial(color));
    if (o.isSkinnedMesh) { ink.bindMode = o.bindMode; ink.bind(o.skeleton, o.bindMatrix); }
    if (o.morphTargetInfluences) { ink.morphTargetInfluences = o.morphTargetInfluences; ink.morphTargetDictionary = o.morphTargetDictionary; }
    ink.name = 'ink'; ink.visible = o.visible; ink.userData.ink = true; ink.userData.noAO = true; ink.castShadow = false; ink.receiveShadow = false; ink.frustumCulled = o.frustumCulled;
    ink.position.copy(o.position); ink.quaternion.copy(o.quaternion); ink.scale.copy(o.scale); ink.renderOrder = o.renderOrder;
    o.parent.add(ink); out.push(ink);
  }
  return out;
}
