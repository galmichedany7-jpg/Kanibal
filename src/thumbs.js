// Vignettes de l'écran « Personnaliser » : chaque objet est photographié en 3D sur le personnage, une seule fois.
import * as THREE from 'three';
import { loadCharacter } from './characters.js';
import { applyLook, fullLook, DEFAULT_LOOK } from './cosmetics.js';

const W = 132, H = 132;
// cadrage par catégorie : [hauteur visée, demi-hauteur du cadre, angle, tenue de base]
const FRAME = {
  cult: { robe: [1.1, 0.62, 20], motif: [1.0, 0.66, 20], mask: [1.63, 0.23, 24], extra: [1.72, 0.34, 24], eyes: [1.63, 0.17, 0], main: [0.92, 0.36, 50], dos: [1.2, 0.56, 205] },
  exo: { coat: [1.1, 0.62, 20], motif: [0.75, 0.72, 200], stole: [1.2, 0.46, 12], cross: [1.2, 0.26, -35], hat: [1.7, 0.27, 24], face: [1.63, 0.17, 22], belt: [0.86, 0.3, -30] },
};
const cache = new Map(), queue = [];
let R = null, scene, cam, busy = false;
const chars = {};

function setup() {
  R = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(W, H, false);
  scene = new THREE.Scene(); cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x4a3a34, 2));
  const k = new THREE.DirectionalLight(0xffe6c8, 3.2); k.position.set(2, 3, 4);
  const b = new THREE.DirectionalLight(0xff4028, 1.6); b.position.set(-3, 2, -3);
  scene.add(k, b);
}
async function shoot({ role, cat, id }) {
  if (!R) setup();
  const c = (chars[role] ||= await loadCharacter(role === 'cult' ? 'secte' : 'exorciste'));
  if (!c) return null;
  if (!c.root.parent) scene.add(c.root);
  const base = { ...DEFAULT_LOOK[role] }; if (cat === 'eyes' || cat === 'extra') base.mask = 'aucun';
  applyLook(c, fullLook({ [role]: { ...base, [cat]: id } }));
  await new Promise((r) => setTimeout(r, 60));   // les masques en fichier arrivent juste après
  c.update(1, 0, 0);
  const [y, h, deg] = FRAME[role][cat], a = deg * Math.PI / 180;
  cam.top = h; cam.bottom = -h; cam.right = h * W / H; cam.left = -cam.right; cam.updateProjectionMatrix();
  cam.position.set(Math.sin(a) * 6, y + 0.5, Math.cos(a) * 6); cam.lookAt(0, y, 0);
  for (const k in chars) chars[k].root.visible = k === role;
  R.render(scene, cam);
  return R.domElement.toDataURL('image/png');
}
async function run() {
  if (busy) return; busy = true;
  while (queue.length) {
    const j = queue.shift();
    try { const url = await shoot(j); if (url) { cache.set(j.key, url); j.done(url); } } catch (e) { console.warn('[vignette]', j.key, e); }
  }
  busy = false;
}
// remplit les <img data-th="role/cat/id"> d'un conteneur ; les demandes de l'ancienne catégorie sont abandonnées
export function fillThumbs(root) {
  queue.length = 0;
  root.querySelectorAll('img[data-th]').forEach((img) => {
    const key = img.dataset.th, have = cache.get(key);
    const done = (url) => { img.src = url; img.classList.add('in'); };
    if (have) { done(have); return; }
    const [role, cat, id] = key.split('/');
    queue.push({ key, role, cat, id, done });
  });
  run();
}
