// The energy weapon's shot, drawn: a jagged bolt in three flat layers (ink, colour, white core) with a starburst where it lands. One shared mesh, one draw
// call, everything computed in the vertex shader; it stays in the scene (folded away while idle) so its program is compiled with the rest of the deck.
//   addZap(scene)   fireZap(from, to, seconds)   tickZap(dt)
import * as THREE from 'three';
const SEG = 13, RAYS = 9, LAYERS = [[0.066, 0.42], [0.043, 0.34], [0.016, 0.19]];   // half width of the bolt, radius of the burst (m)
const U = { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, life: { value: 0 }, seed: { value: 0 } };
let mesh = null, dur = 0.16;
export function addZap(scene) {
  if (!mesh) {
    const P = [], I = [], L = [];   // position: (t along the bolt | angle index, side | ray out or in, size); layer: 0..2, +10 for the burst
    LAYERS.forEach(([w, r], l) => {
      const b = P.length / 3; for (let i = 0; i <= SEG; i++) for (const s of [-1, 1]) { P.push(i / SEG, s, w); L.push(l); }
      for (let i = 0; i < SEG; i++) { const k = b + i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    });
    LAYERS.forEach(([, r], l) => {
      const b = P.length / 3; P.push(0, 0, 0); L.push(l + 10); for (let i = 0; i < RAYS * 2; i++) { P.push(i / (RAYS * 2), i % 2 ? 0.42 : 1, r); L.push(l + 10); }
      for (let i = 0; i < RAYS * 2; i++) I.push(b, b + 1 + i, b + 1 + (i + 1) % (RAYS * 2));
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('layer', new THREE.Float32BufferAttribute(L, 1)); g.setIndex(I);
    mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute float layer; uniform vec3 a, b; uniform float life, seed; varying float vL;
        float h(float n){ return fract(sin(n * 12.9898 + seed * 7.13) * 43758.5453); }
        void main(){ vL = mod(layer, 10.0); vec3 p; if (life <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 dir = b - a; float len = length(dir); dir /= max(len, 1e-3);
          if (layer < 9.5) { float t = position.x, i = floor(t * ${SEG}.0 + 0.5); vec3 c = mix(a, b, t), v = normalize(cameraPosition - c), s = cross(dir, v); s /= max(length(s), 0.05); vec3 u = cross(dir, s);
            float amp = min(len * 0.07, 0.26) * smoothstep(0.0, 0.25, t) * smoothstep(1.0, 0.9, t); c += (s * (h(i) - 0.5) + u * (h(i + 40.0) - 0.5)) * 2.0 * amp;
            p = c + s * position.y * position.z * mix(0.3, 1.0, smoothstep(0.0, 0.5, t)) * (0.35 + 0.65 * life); }
          else { vec3 v = normalize(cameraPosition - b), s = normalize(cross(vec3(0.0, 1.0, 0.01), v)), u = cross(v, s); float an = position.x * 6.2832 + seed, r = position.y * position.z * (0.75 + 0.5 * h(floor(position.x * ${RAYS * 2}.0 + 0.5) + 80.0)) * (0.5 + 0.7 * life);
            p = b + v * 0.12 + (s * cos(an) + u * sin(an)) * r; }
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `varying float vL;
        void main(){ gl_FragColor = vec4(vL < 0.5 ? vec3(0.004, 0.002, 0.01) : vL < 1.5 ? vec3(1.0, 0.2, 0.01) : vec3(1.0, 0.95, 0.75) * 1.4, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'zap'; mesh.userData.noAO = true;
  }
  scene.add(mesh); return mesh;
}
export function fireZap(from, to, seconds = 0.16) { U.a.value.copy(from); U.b.value.copy(to); dur = seconds; U.life.value = 1; U.seed.value = (U.seed.value + 1.37) % 100; }
export function tickZap(dt) { if (U.life.value <= 0) return; const l = U.life.value - dt / dur; if (Math.floor(l * 3) !== Math.floor(U.life.value * 3)) U.seed.value = (U.seed.value + 1.37) % 100; U.life.value = Math.max(0, l); }
