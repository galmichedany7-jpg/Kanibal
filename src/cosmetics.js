// Personnalisation des personnages : bures et masques de la secte, tenue de l'exorciste.
// Chaque élément se débloque à un niveau du profil (profile.js). applyLook() habille un personnage de characters.js.
import * as THREE from 'three';
import { loadModel, hasModel } from './models.js';

export const CULT = {
  robe: [
    { id: 'gris', name: 'Bure grise', color: 0x9a968c, lvl: 1 },
    { id: 'brun', name: 'Bure de bure', color: 0x6a5238, lvl: 1 },
    { id: 'noir', name: 'Bure noire', color: 0x2e2b28, lvl: 1 },
    { id: 'bordeaux', name: 'Bure lie-de-vin', color: 0x6a2026, lvl: 2 },
    { id: 'mousse', name: 'Bure de mousse', color: 0x4a5636, lvl: 3 },
    { id: 'ivoire', name: 'Bure de lin sale', color: 0xd8cfb6, lvl: 4 },
    { id: 'nuit', name: 'Bure bleu nuit', color: 0x232c46, lvl: 5 },
    { id: 'sang', name: 'Bure trempée de sang', color: 0x8e0c0c, lvl: 7 },
    { id: 'cendre', name: 'Bure de cendre', color: 0x5a5856, lvl: 2 },
    { id: 'rouille', name: 'Bure rouille', color: 0x7a4020, lvl: 4 },
    { id: 'eveque', name: 'Bure violette', color: 0x4a2050, lvl: 6 },
    { id: 'ocre', name: 'Bure ocre', color: 0x9a7a3a, lvl: 9 },
    { id: 'linceul', name: 'Linceul', color: 0xeeeae0, lvl: 12 },
  ],
  mask: [
    { id: 'aucun', name: 'Visage nu', lvl: 1 },
    { id: 'bandeau', name: 'Bandeau rouge', lvl: 2 },
    { id: 'sac', name: 'Sac de jute', file: 'masque_sac', lvl: 1 },
    { id: 'cochon', name: 'Masque de cochon', file: 'masque_cochon', lvl: 3 },
    { id: 'porcelaine', name: 'Masque de porcelaine', file: 'masque_porcelaine', lvl: 4 },
    { id: 'bouc', name: 'Crâne de bouc', file: 'masque_bouc', lvl: 6 },
    { id: 'bec', name: 'Bec de médecin', file: 'masque_bec', lvl: 8 },
    { id: 'cerf', name: 'Crâne de cerf', file: 'masque_cerf', lvl: 10 },
    { id: 'bois', name: 'Masque de bois fendu', file: 'masque_bois', lvl: 13 },
    { id: 'bandes', name: 'Bandages', lvl: 5 },
  ],
  extra: [
    { id: 'aucun', name: 'Rien', lvl: 1 },
    { id: 'corde', name: 'Corde au cou', lvl: 2 },
    { id: 'bougies', name: 'Couronne de bougies', lvl: 3 },
    { id: 'bois', name: 'Bois de cerf', lvl: 5 },
    { id: 'clous', name: 'Couronne de clous', lvl: 8 },
    { id: 'halo', name: 'Auréole noire', lvl: 11 },
    { id: 'chapelet', name: "Chapelet d'os", lvl: 4 },
    { id: 'cornes', name: 'Cornes', lvl: 14 },
  ],
  eyes: [
    { id: 'aucun', name: 'Éteints', lvl: 1 },
    { id: 'rouge', name: 'Braises', color: 0xff2010, lvl: 3 },
    { id: 'blanc', name: 'Yeux blancs', color: 0xf0f0ff, lvl: 6 },
    { id: 'vert', name: 'Lueur verte', color: 0x40ff60, lvl: 9 },
    { id: 'or', name: 'Yeux dorés', color: 0xffb020, lvl: 15 },
  ],
};

export const EXO = {
  coat: [
    { id: 'noire', name: 'Soutane noire', color: 0x8a8a8a, lvl: 1 },
    { id: 'grise', name: 'Soutane grise', color: 0xb4b0a8, lvl: 2 },
    { id: 'brune', name: 'Bure de moine', color: 0x8a6a48, lvl: 3 },
    { id: 'blanche', name: 'Aube blanche', color: 0xf0ece0, lvl: 6 },
    { id: 'pourpre', name: 'Soutane pourpre', color: 0x7a2a4a, lvl: 4 },
    { id: 'bleue', name: 'Soutane bleu nuit', color: 0x3a4a6a, lvl: 8 },
    { id: 'cuir', name: 'Manteau de chasseur', color: 0x5a4030, lvl: 11 },
  ],
  stole: [
    { id: 'violette', name: 'Étole violette', color: 0x4a1a5a, lvl: 1 },
    { id: 'rouge', name: 'Étole rouge', color: 0x8a1010, lvl: 2 },
    { id: 'noire', name: 'Étole noire', color: 0x121212, lvl: 3 },
    { id: 'or', name: 'Étole dorée', color: 0xb08a30, lvl: 5 },
    { id: 'verte', name: 'Étole verte', color: 0x1a4a2a, lvl: 4 },
    { id: 'blanche', name: 'Étole blanche', color: 0xe8e4d8, lvl: 7 },
    { id: 'aucune', name: 'Sans étole', lvl: 1 },
  ],
  cross: [
    { id: 'bois', name: 'Crucifix de bois', color: 0x5a3a20, lvl: 1 },
    { id: 'fer', name: 'Crucifix de fer', color: 0x4a4a50, lvl: 2 },
    { id: 'argent', name: "Crucifix d'argent", color: 0xc8c8d0, lvl: 4 },
    { id: 'os', name: "Crucifix d'os", color: 0xd8ccb0, lvl: 7 },
    { id: 'or', name: "Crucifix d'or", color: 0xd8a830, lvl: 10 },
    { id: 'noir', name: 'Crucifix noirci', color: 0x1a1a1a, lvl: 13 },
  ],
  hat: [
    { id: 'aucun', name: 'Tête nue', lvl: 1 },
    { id: 'barrette', name: 'Barrette', lvl: 2 },
    { id: 'chapeau', name: 'Chapeau de prêtre', lvl: 5 },
    { id: 'capuche', name: 'Capuche', lvl: 3 },
    { id: 'chasseur', name: 'Chapeau de chasseur', lvl: 9 },
  ],
};

export const DEFAULT_LOOK = {
  cult: { robe: 'gris', mask: 'sac', extra: 'aucun', eyes: 'aucun' },
  exo: { coat: 'noire', stole: 'violette', cross: 'bois', hat: 'aucun' },
};

export const find = (list, id) => list.find((x) => x.id === id) || list[0];

// un habillage au hasard parmi ce qui existe (secte IA)
export function randomLook(rnd = Math.random) {
  const pick = (l) => l[Math.floor(rnd() * l.length)].id;
  return { cult: { robe: pick(CULT.robe), mask: pick(CULT.mask.filter((m) => m.id !== 'aucun')), extra: pick(CULT.extra), eyes: rnd() < 0.3 ? pick(CULT.eyes) : 'aucun' }, exo: DEFAULT_LOOK.exo };
}

// ---------------------------------------------------------------- petits objets faits par code
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
function proceduralMask(id) {
  const g = new THREE.Group();
  if (id === 'bandeau') {
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 4, 16).scale(1, 1, 1.15).rotateX(Math.PI / 2), M(0x8a1010)));
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.01), M(0x8a1010)); tail.position.set(0.03, -0.07, -0.12); tail.rotation.z = 0.3; g.add(tail);
    g.position.y = 0.03;
  } else if (id === 'bandes') {
    const mat = M(0xcfc6ae);
    for (let k = 0; k < 6; k++) {
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.105 - Math.abs(k - 2.5) * 0.008, 0.018, 4, 14).scale(1, 1, 1.12).rotateX(Math.PI / 2 + (k % 2 ? 0.15 : -0.12)), mat);
      b.position.y = -0.09 + k * 0.038; g.add(b);
    }
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 0.01), M(0x0a0806)); eye.position.set(-0.035, 0.0, 0.118); g.add(eye);
    g.position.y = 0.02;
  }
  return g;
}
function proceduralExtra(id) {
  const g = new THREE.Group();
  if (id === 'corde') {
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.014, 5, 18).rotateX(Math.PI / 2), M(0x8a7448));
    rope.position.y = -0.17; g.add(rope);
    const end = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.35, 5), M(0x8a7448)); end.position.set(0.02, -0.33, 0.1); end.rotation.x = 0.2; g.add(end);
  } else if (id === 'bougies') {
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 5, 16).rotateX(Math.PI / 2), M(0x3a2a18)));
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2, c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.07 + (k % 3) * 0.02, 6), M(0xe8dcc0));
      c.position.set(Math.cos(a) * 0.11, 0.045, Math.sin(a) * 0.11); g.add(c);
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.01, 5, 4).scale(1, 1.8, 1), new THREE.MeshBasicMaterial({ color: 0xffb040 }));
      f.position.set(c.position.x, 0.1 + (k % 3) * 0.01, c.position.z); g.add(f);
    }
    g.position.y = 0.1;
  } else if (id === 'bois') {
    const mat = M(0x8a7458);
    for (const s of [-1, 1]) {
      const main = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.018, 0.32, 5), mat);
      main.position.set(s * 0.1, 0.2, -0.02); main.rotation.z = -s * 0.45; g.add(main);
      for (let k = 0; k < 3; k++) {
        const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.12, 4), mat);
        tine.position.set(s * (0.13 + k * 0.035), 0.2 + k * 0.06, 0.02); tine.rotation.set(0.4, 0, s * (0.2 - k * 0.3)); g.add(tine);
      }
    }
  } else if (id === 'clous') {
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 4, 16).rotateX(Math.PI / 2), M(0x3a3a3a, { metalness: 0.7 })));
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, n = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.08, 4), M(0x6a6a6a, { metalness: 0.8 }));
      n.position.set(Math.cos(a) * 0.105, 0.04, Math.sin(a) * 0.105); n.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); g.add(n);
    }
    g.position.y = 0.08;
  } else if (id === 'halo') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 4, 24), M(0x0a0a0a, { metalness: 0.5, roughness: 0.4 }));
    ring.position.set(0, 0.14, -0.09); g.add(ring);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, sp = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.07, 4), M(0x0a0a0a)); sp.position.set(Math.cos(a) * 0.19, 0.14 + Math.sin(a) * 0.19, -0.09); sp.rotation.z = a - Math.PI / 2; g.add(sp); }
  } else if (id === 'chapelet') {
    const mat = M(0xd8ccb0);
    for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.014, 5, 4), mat); b.position.set(Math.sin(a) * 0.12, -0.2 - (1 - Math.cos(a)) * 0.06, Math.cos(a) * 0.1); g.add(b); }
    const sk = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), mat); sk.position.set(0, -0.33, 0.13); g.add(sk);
  } else if (id === 'cornes') {
    const mat = M(0x2a2018);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.02 - k * 0.0035, 0.024 - k * 0.0035, 0.06, 6), mat);
        const a = k * 0.42; seg.position.set(s * (0.08 + Math.sin(a) * 0.06), 0.06 + k * 0.045, -0.02 - k * 0.025); seg.rotation.set(-0.5, 0, -s * (0.5 - k * 0.15)); g.add(seg);
      }
    }
  }
  return g;
}
function eyesGlow(color) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4).scale(1.3, 0.8, 0.6), mat); e.position.set(s * 0.035, 0, 0.13); g.add(e); }
  const light = new THREE.PointLight(color, 0.35, 1.2); light.position.z = 0.2; g.add(light);
  return g;
}
function hat(id) {
  const g = new THREE.Group();
  if (id === 'barrette') {
    const mat = M(0x141414);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.1, 0.23), mat));
    for (let k = -1; k <= 1; k++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.05, 0.2), mat); f.position.set(k * 0.06, 0.07, 0); g.add(f); }
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), M(0x101010)); pom.position.y = 0.1; g.add(pom);
    g.position.y = 0.08;
  } else if (id === 'chapeau' || id === 'chasseur') {
    const mat = M(id === 'chapeau' ? 0x101010 : 0x3a2c20);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(id === 'chapeau' ? 0.24 : 0.2, id === 'chapeau' ? 0.24 : 0.2, 0.015, 16), mat); g.add(brim);
    const crown = new THREE.Mesh(id === 'chapeau' ? new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2) : new THREE.CylinderGeometry(0.095, 0.11, 0.13, 10), mat);
    crown.position.y = id === 'chapeau' ? 0.005 : 0.07; g.add(crown);
    if (id === 'chasseur') { const band = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.025, 10), M(0x1a1008)); band.position.y = 0.025; g.add(band); }
    g.position.y = 0.07;
  } else if (id === 'capuche') {
    const mat = M(0x1a1a1a, { side: THREE.DoubleSide });
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8, Math.PI * 0.15, Math.PI * 1.7, 0, Math.PI * 0.75), mat);
    hood.rotation.y = Math.PI / 2; hood.scale.set(1, 1.15, 1.1); hood.position.set(0, -0.02, -0.02); g.add(hood);
  }
  return g;
}
function stole(color) {
  const g = new THREE.Group(), mat = M(color, { side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.012), mat);
    band.position.set(s * 0.085, -0.3, 0.13); band.rotation.z = s * 0.06; g.add(band);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.008, 0.014), M(0xc8a040, { metalness: 0.6 }));
    cross.position.set(s * 0.085, -0.52, 0.138); g.add(cross);
  }
  return g;
}

// accessoire collé à un os mais qui garde l'orientation du corps (le rig n'a pas d'axes propres)
function attach(char, boneName, obj, offset) {
  const b = char.bones[boneName]?.bone;
  const holder = new THREE.Group();
  holder.add(obj);
  char.root.add(holder);
  char.root.updateMatrixWorld(true);
  const base = new THREE.Vector3();
  const rootInv = new THREE.Matrix4();
  const follow = () => {
    if (!b) { holder.position.copy(offset); return; }
    b.getWorldPosition(base);
    rootInv.copy(char.root.matrixWorld).invert();
    holder.position.copy(base.applyMatrix4(rootInv)).add(offset);
  };
  follow();
  return { holder, follow };
}

export function applyLook(char, look) {
  const isCult = char.kind !== 'exorciste';
  const L = isCult ? (look.cult || DEFAULT_LOOK.cult) : (look.exo || DEFAULT_LOOK.exo);
  // couleur du vêtement (la texture est multipliée)
  const tint = new THREE.Color(isCult ? find(CULT.robe, L.robe).color : find(EXO.coat, L.coat).color);
  char.root.traverse((o) => {
    if (!o.isMesh || o.userData.accessory) return;
    o.material = o.material.clone();
    o.material.color = tint.clone();
  });
  // on enlève les accessoires d'avant
  for (const a of char.accessories || []) char.root.remove(a.holder);
  char.accessories = [];
  const scale = char.cfg.height / 1.8;
  const add = (bone, obj, off) => {
    obj.traverse((o) => { o.userData.accessory = true; o.castShadow = true; });
    obj.scale.multiplyScalar(scale);
    const a = attach(char, bone, obj, off.multiplyScalar(scale));
    char.accessories.push(a);
    return a;
  };
  if (isCult) {
    const m = find(CULT.mask, L.mask);
    if (m.file && hasModel(m.file)) {
      const holder = new THREE.Group();
      add('head', holder, new THREE.Vector3(0, 0.1, 0.06));
      loadModel(m.file, { size: 0.27, axis: 'max', texSize: 128 }).then((mm) => {
        if (!mm) return;
        mm.position.y = -mm.userData.size.y / 2;
        mm.traverse((o) => { o.userData.accessory = true; });
        holder.add(mm);
      }).catch(() => {});
    } else if (m.id !== 'aucun') add('head', m.file ? proceduralMask('bandeau') : proceduralMask(m.id), new THREE.Vector3(0, 0.1, 0.02));
    const e = find(CULT.extra, L.extra);
    if (e.id !== 'aucun') add('head', proceduralExtra(e.id), new THREE.Vector3(0, 0.12, 0));
    const ey = find(CULT.eyes, L.eyes);
    if (ey.color) add('head', eyesGlow(ey.color), new THREE.Vector3(0, 0.11, 0.02));
  } else {
    const st = find(EXO.stole, L.stole);
    if (st.color != null) add('chest', stole(st.color), new THREE.Vector3(0, 0.12, 0));
    const h = find(EXO.hat, L.hat);
    if (h.id !== 'aucun') add('head', hat(h.id), new THREE.Vector3(0, 0.12, 0));
  }
  // les accessoires suivent les os pendant l'animation
  if (!char._lookWrapped) {
    const upd = char.update;
    char.update = (...args) => { upd(...args); for (const a of char.accessories || []) a.follow(); };
    char._lookWrapped = true;
  }
  return char;
}
