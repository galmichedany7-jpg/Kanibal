// Nos mains en vue subjective, seulement pendant une escalade ou un passage de fenêtre :
// elles se posent sur le rebord, poussent, puis redescendent hors du cadre.
import * as THREE from 'three';

export function createHands(camera, role) {
  // toujours présentes mais derrière la caméra au repos : pas de compilation de matière en pleine action
  const skin = new THREE.MeshLambertMaterial({ color: 0x3a2a22 }), cloth = new THREE.MeshLambertMaterial({ color: 0x24100e });
  const arms = [-1, 1].map((s) => {
    const g = new THREE.Group(), add = (geo, m, x, y, z, rx = 0, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.frustumCulled = false; g.add(o); };
    add(new THREE.BoxGeometry(0.085, 0.03, 0.09), skin, 0, 0, 0);                                                             // paume
    for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.018, 0.02, 0.075 - Math.abs(i - 1.4) * 0.01), skin, (i - 1.5) * 0.022, -0.004, -0.076, 0.18);   // doigts
    add(new THREE.BoxGeometry(0.02, 0.022, 0.06), skin, -s * 0.05, -0.002, -0.02, 0, s * 0.7);                                 // pouce
    add(new THREE.CylinderGeometry(0.034, 0.045, 0.16, 7).rotateX(Math.PI / 2), skin, 0, -0.012, 0.11, 0.12);
    add(new THREE.CylinderGeometry(0.058, 0.085, 0.36, 8).rotateX(Math.PI / 2), cloth, 0, -0.045, 0.32, 0.16);                  // manche
    g.position.z = 2; g.userData.s = s; camera.add(g);
    return g;
  });
  return {
    update(player) {
      cloth.color.setHex(role() === 'exo' ? 0x0e0e12 : 0x24100e);
      const m = player.move, on = m && (m.kind === 'climb' || m.kind === 'vault'), k = on ? m.k || 0 : 0;
      for (const g of arms) {
        if (!on) { g.position.z = 2; continue; }
        const s = g.userData.s, reach = Math.min(1, k / 0.22), push = Math.max(0, (k - 0.3) / 0.7), late = s > 0 ? 0.06 : 0;
        // la main monte sur le rebord, puis reste en place pendant que le corps passe au-dessus
        g.position.set(s * (0.2 + push * 0.07), -0.62 + reach * 0.38 - push * 0.55 - late, -0.42 - reach * 0.12 + push * 0.12);
        g.rotation.set(0.35 - reach * 0.25 + push * 0.5, -s * 0.18, s * 0.08);
      }
    },
  };
}
