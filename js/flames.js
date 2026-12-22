// A fire you can see: during a fire alert the burning room (js/smoke.js picks it) gets drawn flames along its walls. Flat tongues in three tones with an ink line, moving
// in steps like a hand-drawn cycle. One instanced mesh, one draw call, all motion in the shader; folded away while nothing burns, so its program is compiled with the deck.
// Only a picture: the smoke does the harm (main.js smokeStep), nobody bumps into a flame, and it adds no light. The classic look does not show it.
//   addFlames(scene)   burn(world, room | null, age)   tickFlames(dt, calm)
import * as THREE from 'three'; import { LOOK } from './look.js'; import { ownRandom } from './roompaint.js';
const MAX = 18, U = { time: { value: 0 }, grow: { value: 0 }, uCel: LOOK };
let mesh = null, at = null, clock = 0;
export function addFlames(scene) {
  if (!mesh) ownRandom(() => {
    const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, side: THREE.DoubleSide,
      vertexShader: `uniform float grow, uCel; varying vec2 vP; flat varying float vS;
        void main(){ vec4 o = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = length(instanceMatrix[0].xyz) * grow; vS = fract(o.x * 3.17 + o.z * 5.71) * 40.0;
          if (k <= 0.0 || uCel < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 v = normalize(vec3(cameraPosition.x - o.x, 0.0, cameraPosition.z - o.z) + 1e-4), s = vec3(v.z, 0.0, -v.x); vP = vec2(position.x * 2.0, position.y);
          gl_Position = projectionMatrix * viewMatrix * vec4(o.xyz + s * position.x * k * 1.15 + vec3(0.0, position.y * k * 1.5, 0.0), 1.0); }`,
      fragmentShader: `uniform float time; varying vec2 vP; flat varying float vS;
        float h(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
        float tongue(vec2 p, float x, float top, float w, float i, float f){   // how far inside one tongue this point is (0 at the edge), a teardrop that leans and licks
          float y = p.y / top; if (y >= 1.0) return -1.0; float lean = sin(y * 4.2 - f * 0.9 + i * 2.1 + vS) * 0.17 * y;
          return w * pow(1.0 - y, 0.72) * (0.62 + 0.38 * smoothstep(0.0, 0.22, y)) - abs(p.x - x - lean); }
        float fire(vec2 p, float f){ float d = -1.0; for (int k = 0; k < 5; k++) { float i = float(k), r = h(i + vS), c = 0.5 + 0.5 * sin(f * 0.8 + r * 6.28);
            d = max(d, tongue(p, (i - 2.0) * 0.27, (0.97 - 0.2 * abs(i - 2.0)) * mix(0.68, 1.0, c), 0.3 - 0.035 * abs(i - 2.0), i, f)); } return d; }
        void main(){ float f = floor(time * 11.0 + vS), d = min(fire(vP, f), (vP.y - 0.16 * vP.x * vP.x) * 1.6); if (d < 0.0) discard;
          float m = fire(vec2(vP.x * 1.22, vP.y * 1.32 + 0.0), f + 1.0), c = fire(vec2(vP.x * 1.7, vP.y * 2.1), f + 2.0);
          vec3 col = d < 0.045 ? vec3(0.02, 0.003, 0.006) : c > 0.04 ? vec3(1.0, 0.86, 0.32) : m > 0.05 ? vec3(1.0, 0.36, 0.02) : vec3(0.82, 0.055, 0.012);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }), MAX);
    mesh.count = 1; mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.name = 'flames'; mesh.userData.noAO = true;
  });
  scene.add(mesh); return mesh;
}
/** where flames stand in a room: along its solid walls, two to a tile, never across a doorway (floor outside the room), the same places every time. Pure: node-testable.
 *  grid[y][x]: 0 floor, 1 wall, 2 fitting. Returns [{ x, y (tiles, fractional), k (0..1, its size) }] */
export function flameSpots(grid, r, max = MAX) {
  const out = [], hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (grid[y]?.[x] === 0) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (grid[y + dy]?.[x + dx] === 1)
    for (const s of [-1, 1]) { const a = s * (0.14 + 0.18 * hash(x + s, y + dx * 3 + dy)); out.push({ x: x + dx * 0.34 + (dy ? a : 0), y: y + dy * 0.34 + (dx ? a : 0), k: hash(x * 2 + s + dy, y * 2 + dx) }); }
  return out.sort((a, b) => a.k - b.k).slice(0, max);
}
export function burn(world, room, age = 0) {
  if (!mesh) return;
  if (!room) { at = null; U.grow.value = 0; mesh.count = 1; return; }
  U.grow.value = Math.min(1, 0.25 + age / 25);
  if (at && at.world === world && at.room === room) return;
  at = { world, room }; const M = new THREE.Matrix4(), S = flameSpots(world.d.grid, room), [ax, az] = world.center(0, 0), [bx] = world.center(1, 0), ts = bx - ax;
  S.forEach((s, i) => { const k = 0.85 + (s.k * 7.3 % 1) * 0.8; M.makeScale(k, k, k); M.setPosition(ax + s.x * ts, 0.01, az + s.y * ts); mesh.setMatrixAt(i, M); });
  mesh.count = Math.max(1, S.length); mesh.instanceMatrix.needsUpdate = true; if (!S.length) U.grow.value = 0;
}
export function tickFlames(dt, calm) { if (U.grow.value <= 0) return; clock += dt * (calm ? 0.35 : 1); U.time.value = clock % 1000; }
