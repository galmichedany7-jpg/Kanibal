// Personnages jouables : modèles avec squelette (fichiers src/assets/personnages/<nom>.glb, faits par outils/rig.py).
// Pas d'animation dans les fichiers : la marche et la respiration sont calculées ici, os par os.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { loadGltf, ps2ify } from './models.js';

const FILES = import.meta.glob('./assets/personnages/*.glb', { eager: true, query: '?url', import: 'default' });

// rot : quarts de tour pour que le personnage regarde vers +z ; height : taille en jeu (m)
export const CHARACTERS = {
  exorciste: { file: 'exorciste', name: "L'exorciste", height: 1.84, rot: 0 },          // modèle unique
  secte: { file: 'secte', name: 'Membre de la secte', height: 1.76, rot: 0 },          // modèle de base, à personnaliser
};

// Réglages de la marche (angles en radians). sign : sens de rotation des os pour ce squelette.
const GAIT = { freq: 1.7, thigh: 0.45, knee: 0.75, arm: 0.35, elbow: 0.25, bob: 0.035, sign: 1 };

export async function loadCharacter(kind) {
  const cfg = CHARACTERS[kind];
  const url = FILES[`./assets/personnages/${cfg.file}.glb`];
  if (!url) return null;
  const gltf = await loadGltf(url);
  const model = cloneSkinned(gltf.scene);
  ps2ify(model, { texSize: 256 });
  model.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; });

  const inner = new THREE.Group();          // échelle + orientation du modèle
  inner.add(model);
  inner.rotation.y = (cfg.rot || 0) * Math.PI / 2;
  inner.scale.setScalar(cfg.height / 1.8);  // rig.py ramène tous les modèles à 1,8 m
  const root = new THREE.Group();           // à placer / tourner par le jeu (regarde vers +z)
  root.add(inner);
  root.name = 'personnage:' + kind;

  // os par nom (Three.js retire les points : « upperarm.L » devient « upperarmL »)
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name] = { bone: o, rest: o.quaternion.clone() }; });
  const q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
  const pose = (name, ax, az = 0) => {
    const b = bones[name];
    if (!b) return;
    b.bone.quaternion.copy(b.rest).multiply(q.setFromAxisAngle(X, ax));
    if (az) b.bone.quaternion.multiply(q.setFromAxisAngle(Z, az));
  };

  let phase = 0, walk = 0;
  return {
    root, kind, cfg, bones,
    // speed : vitesse au sol (m/s) ; 0 = immobile
    update(t, dt, speed = 0) {
      walk += (Math.min(1, speed / 1.4) - walk) * Math.min(1, dt * 6);
      phase += dt * GAIT.freq * Math.PI * 2 * (0.55 + 0.45 * Math.min(1.6, speed / 1.4)) * (walk > 0.02 ? 1 : 0);
      const s = Math.sin(phase), c = Math.cos(phase), w = walk, k = GAIT.sign;
      const breath = Math.sin(t * 1.6) * 0.025;
      pose('thighL', k * s * GAIT.thigh * w);
      pose('thighR', -k * s * GAIT.thigh * w);
      pose('shinL', k * Math.max(0, -c) * GAIT.knee * w);
      pose('shinR', k * Math.max(0, c) * GAIT.knee * w);
      pose('upperarmL', -k * s * GAIT.arm * w);
      pose('upperarmR', k * s * GAIT.arm * w);
      pose('forearmL', -k * GAIT.elbow * w * 0.6);
      pose('forearmR', -k * GAIT.elbow * w * 0.6);
      pose('spine', 0.04 * w, 0);
      pose('chest', breath, 0);
      pose('neck', -breath * 0.6);
      pose('head', Math.sin(t * 0.37) * 0.04);
      inner.position.y = Math.abs(Math.sin(phase)) * GAIT.bob * w;
    },
  };
}
