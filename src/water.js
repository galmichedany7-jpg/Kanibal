// Étangs : surface animée (deux couches de rides qui glissent l'une sur l'autre) et marche dans l'eau.
// On s'y enfonce jusqu'à la taille, on avance lentement, sans pouvoir sauter, et on ressort à pied par n'importe quelle rive.
// Sert aux deux camps (game.js et exogame.js).
import * as THREE from 'three';

export const WATER = { depth: 0.95, slope: 0.6 };   // profondeur max (m), pente de la rive

function ripples() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), im = g.createImageData(n, n), T = Math.PI * 2 / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const v = Math.sin((x + 9 * Math.sin(y * T * 2)) * T * 3) + Math.sin((y + 7 * Math.sin(x * T * 3)) * T * 4) + Math.sin((x + y) * T * 5 + Math.sin(y * T) * 2);
    const k = Math.pow(Math.max(0, 1 - Math.abs(v) * 0.9), 2.2), i = (y * n + x) * 4;
    im.data[i] = 16 + k * 70; im.data[i + 1] = 30 + k * 105; im.data[i + 2] = 32 + k * 100; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createWater({ world, scene, player, sound }) {
  const ponds = world.activities.filter((a) => a.kind === 'water').map((a) => ({ x: a.pos.x, z: a.pos.z, r: a.r }));
  if (!ponds.length) return { update() { return null; }, in: () => false };
  const A = ripples(), B = A.clone(); B.needsUpdate = true;
  const deep = new THREE.MeshPhongMaterial({ map: A, color: 0x8fa8a4, shininess: 40, specular: 0x2c3a3c, emissive: 0x0c181a });
  const film = new THREE.MeshBasicMaterial({ map: B, color: 0x24383a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const ringGeo = new THREE.RingGeometry(0.86, 1, 20).rotateX(-Math.PI / 2);
  const rings = [];
  for (const p of ponds) {
    for (const [mat, y, tile] of [[deep, 0.045, 2.6], [film, 0.06, 4.1]]) {
      const geo = new THREE.CircleGeometry(p.r, 36).rotateX(-Math.PI / 2), uv = geo.attributes.uv, q = geo.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, q.getX(i) / tile, q.getZ(i) / tile);
      const m = new THREE.Mesh(geo, mat); m.position.set(p.x, y, p.z); m.receiveShadow = mat === deep; scene.add(m);
    }
  }
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x9fc0bc, transparent: true, opacity: 0, depthWrite: false }));
    m.visible = false; m.userData.t = 1; scene.add(m); rings.push(m);
  }
  let next = 0, walked = 0, wasIn = false;
  const last = new THREE.Vector2();
  function ring(x, z, size = 1) {
    const m = rings[next = (next + 1) % rings.length];
    m.position.set(x, 0.075, z); m.userData.t = 0; m.userData.size = size; m.visible = true;
  }
  const at = (pos) => ponds.find((p) => Math.hypot(pos.x - p.x, pos.z - p.z) < p.r);
  return {
    ponds, ring,
    in: (pos) => pos.y < 0.12 && !!at(pos),
    // renvoie l'étang quand on vient d'y tomber (depuis un pieu ou le ponton), sinon null
    update(dt, t) {
      A.offset.set(t * 0.018, t * 0.011); B.offset.set(-t * 0.013, t * 0.02);
      for (const m of rings) if (m.visible) {
        const k = (m.userData.t += dt / 1.3);
        if (k >= 1) { m.visible = false; continue; }
        m.scale.setScalar((0.2 + k * 1.3) * m.userData.size); m.material.opacity = (1 - k) * 0.5;
      }
      const p = player.mode === 'normal' && !player.move && player.pos.y < 0.12 ? at(player.pos) : null;
      if (!p) { player.wade = 0; if (!player.move) wasIn = false; return null; }
      const d = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
      player.wade = Math.min(WATER.depth, (p.r - d) * WATER.slope);
      if (!wasIn) {
        wasIn = true; last.set(player.pos.x, player.pos.z);
        ring(player.pos.x, player.pos.z, 1.6);
        const fell = player.wade > 0.35;   // en marchant, on entre par le bord
        sound.splash(player.pos, fell ? 0.9 : 0.25);
        world.motion?.burst(player.pos.clone().setY(0.15), 'water', fell ? 34 : 10, { floor: 0.02 });
        if (fell) return p;
      } else if ((walked += Math.hypot(player.pos.x - last.x, player.pos.z - last.y)) > 0.75) {
        walked = 0; ring(player.pos.x, player.pos.z, 1); sound.splash(player.pos, 0.16 + 0.12 * Math.random()); world.motion?.burst(player.pos.clone().setY(0.1), 'water', 5, { floor: 0.02 });
      }
      last.set(player.pos.x, player.pos.z);
      return null;
    },
  };
}
