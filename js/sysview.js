// In-world hardware for ship systems: wall-mounted maintenance junction panels with a readable label and a status lamp.
import * as THREE from 'three';
import { makeJunctionOpen, setJunctionOpen } from './propart-plant.js';

const STATUS = { nominal: new THREE.Color(0.25, 1.4, 0.55), degraded: new THREE.Color(1.6, 0.9, 0.15), offline: new THREE.Color(1.8, 0.18, 0.12) };
// returns { group, lamp, door } — group's +Z faces out of the wall. ENG-2 cabinet (js/propart-plant.js): a hinged door carrying the label over a dead-front,
// breakers and one insert module per system (power tap, fan cartridge, valve manifold, relay cards, field coil). Built closed; the status lamp rides on the
// door so it stays in view. setJunctionDoor(j, t) swings it (t 0 shut .. 1 open, the door then sticks 0.6 m out of the wall).
export function makeJunction(sys, code, deptName, color) {
  const j = makeJunctionOpen(sys, code, deptName, color, 0), door = j.door, lamp = j.lamp;
  lamp.removeFromParent(); lamp.position.set(0.53, 0.38, 0.0175); door.add(lamp);   // was at (0.22, 0.38, 0.1) inside the cabinet, behind the shut door
  j.group.userData.junction = { door, open: 0, want: 0 };
  return { group: j.group, lamp, door, insert: j.insert };
}
export function setJunctionDoor(j, t) { setJunctionOpen({ door: j.door || j.userData?.junction?.door }, t); }
export function setLamp(lamp, status, t) {
  lamp.material.color.copy(STATUS[status]); if (status === 'offline' && Math.sin(t * 9) < 0) lamp.material.color.multiplyScalar(0.15);
}
// a floating status beacon over main hardware (warp core, biobeds…) while it is faulted
export function makeBeacon() {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: STATUS.degraded.clone() })); return m;
}
