// La trappe (EQUILIBRAGE.md §12) : une dernière chance pour le dernier membre de la secte.
// Elle s'ouvre quelque part dans le domaine ; l'atteindre ([E]), c'est survivre (match nul « évadé »).
// L'exorciste peut la refermer ([E] maintenu). Réglages : rules.js → HATCH.
import * as THREE from 'three';
import * as R from './rules.js';

export function createHatch({ scene, nav, sound, rng }) {
  let pos = null;
  for (let k = 0; k < 40 && !pos; k++) {
    const p = nav.randomPoint(() => rng.next(), new THREE.Vector3(0, 0, 0), R.HATCH.radius);
    if (p && p.y < 0.6) pos = p;
  }
  if (!pos) pos = nav.point(nav.nearest(new THREE.Vector3(0, 0, 20), 3) ?? 0);
  const g = new THREE.Group();
  g.position.copy(pos);
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x030202 }));
  hole.position.y = 0.012;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 1.1), new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.95 }));
  lid.geometry.translate(0, 0, 0.55);
  lid.position.set(0, 0.04, -0.55);
  const glow = new THREE.PointLight(0x6a8aff, 0, 6, 1.6);
  glow.position.y = 0.3;
  g.add(hole, lid, glow);
  g.visible = false;
  scene.add(g);
  let state = 'hidden', creak = 0;
  return {
    get pos() { return pos; },
    get open() { return state === 'open'; },
    get state() { return state; },
    openUp() {
      if (state !== 'hidden') return false;
      state = 'open'; g.visible = true; lid.rotation.x = -1.9; glow.intensity = 1.4;
      sound.creak(pos, 1); sound.clockStrike(2, 0.8);
      return true;
    },
    close() { if (state !== 'open') return; state = 'closed'; lid.rotation.x = 0; glow.intensity = 0; sound.slam(pos, 1); },
    update(dt) { if (state === 'open' && (creak -= dt) <= 0) { creak = 6; sound.creak(pos, 0.7); } },
  };
}
