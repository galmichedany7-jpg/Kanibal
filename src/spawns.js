// Points de départ (pensés pour le multijoueur) :
// - la secte apparaît groupée dans une pièce du manoir tirée au sort (jamais la salle du rituel ni un couloir) ;
// - l'exorciste apparaît devant la maison, 5 s après le début (rules.js → START).
import * as THREE from 'three';
import { CELL } from './layout.js';

const AVOID = /couloir|escalier|palier|descente|accès|toilettes|cachot/i;

export function cultSpawn(world, nav, rnd = Math.random) {
  const manor = world.layout.buildings.find((b) => b.kind === 'manor') || world.layout.buildings[0];
  const rooms = manor.rooms.filter((r) => !r.ritual && !AVOID.test(r.name) && (r.x1 - r.x0) * (r.z1 - r.z0) >= 120);
  for (let k = rooms.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [rooms[k], rooms[j]] = [rooms[j], rooms[k]]; }
  for (const r of rooms) {
    const lv = manor.levels[r.level];
    const c = new THREE.Vector3(manor.ox + ((r.x0 + r.x1 + 1) / 2) * CELL, lv.y, manor.oz + ((r.z0 + r.z1 + 1) / 2) * CELL);
    const n = nav.nearest(c, 1.2);
    if (n < 0) continue;
    const p = nav.point(n);
    if (Math.hypot(p.x - c.x, p.z - c.z) > 3) continue;
    return { pos: p, room: r.name, level: lv.name, center: c };
  }
  return { pos: world.spawn.pos.clone(), room: 'Dehors', level: '', center: world.spawn.pos.clone() };
}

// n positions serrées autour d'un point (les membres de la secte côte à côte)
export function groupAround(nav, center, n, rnd = Math.random) {
  const out = [];
  for (let k = 0; k < n; k++) {
    let p = null;
    for (let t = 0; t < 8 && !p; t++) {
      const q = nav.randomPoint(rnd, center, 2.2);
      if (q && Math.abs(q.y - center.y) < 0.4 && out.every((o) => o.distanceTo(q) > 0.7)) p = q;
    }
    out.push(p || center.clone());
  }
  return out;
}

// devant la porte du manoir, face à la maison
export const exoSpawn = (world) => ({ pos: world.spawn.pos.clone(), yaw: world.spawn.yaw });
