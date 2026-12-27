// Passages secrets des cheminées : les conduits d'une même maison communiquent. Seule la secte s'y glisse ;
// l'exorciste entend la suie tomber aux deux bouts et voit la marque rouge tracée dans l'âtre.
// Une cheminée seule dans son bâtiment communique avec les autres solitaires. Réglages : rules.js → CHIMNEY.
import * as THREE from 'three';
import * as R from './rules.js';
import { locate } from './layout.js';

export function createChimneys({ world, scene }) {
  const list = (world.modelSpots || []).filter((s) => s.name === 'fireplace').map((s) => {
    const at = new THREE.Vector3().setFromMatrixPosition(s.matrix), dir = new THREE.Vector3(0, 0, 1).transformDirection(s.matrix).setY(0).normalize();
    const hit = locate(world.layout, at.clone().addScaledVector(dir, 0.9).setY(at.y + 0.2));
    return { pos: at.clone().addScaledVector(dir, 0.3).setY(at.y + 0.55), floor: at.y, dir, inside: at.clone().addScaledVector(dir, 0.05).setY(at.y + 0.05), front: at.clone().addScaledVector(dir, 0.85).setY(at.y + 0.02), building: hit?.building?.name || '', room: hit?.room?.name || hit?.building?.name || 'ailleurs', cool: 0 };
  });
  const groups = new Map();
  for (const c of list) (groups.get(c.building) || groups.set(c.building, []).get(c.building)).push(c);
  const alone = [];
  for (const [k, g] of groups) if (g.length < 2) { alone.push(...g); groups.delete(k); }
  if (alone.length === 1) { const big = [...groups.values()].sort((a, b) => b.length - a.length)[0]; if (big) big.push(alone[0]); } else if (alone.length) groups.set('*', alone);
  for (const g of groups.values()) g.forEach((c, i) => { c.to = g[(i + 1) % g.length]; });
  const linked = list.filter((c) => c.to);
  // la marque de la secte, tracée au sang sur le fond de l'âtre
  if (linked.length) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'); g.strokeStyle = '#b3140c'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.arc(32, 30, 19, 0.3, 6.1); g.moveTo(32, 6); g.lineTo(32, 58); g.moveTo(20, 40); g.lineTo(32, 56); g.lineTo(44, 40); g.stroke();
    const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.8, depthWrite: false });
    for (const c of linked) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), mat);
      m.position.copy(c.front).addScaledVector(c.dir, -0.28).setY(c.floor + 0.025);
      m.rotation.set(-Math.PI / 2, 0, Math.atan2(c.dir.x, c.dir.z)); scene.add(m);
    }
  }
  return {
    list: linked,
    near(pos, reach = R.CHIMNEY.reach) {
      let best = null, bd = reach;
      for (const c of linked) { if (Math.abs(pos.y - c.floor) > 1) continue; const d = Math.hypot(pos.x - c.front.x, pos.z - c.front.z); if (d < bd) { bd = d; best = c; } }
      return best;
    },
  };
}
