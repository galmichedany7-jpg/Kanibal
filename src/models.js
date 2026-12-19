// Modèles 3D générés (Krea) : chargement GLB + rendu « PS2 » (textures basse résolution, couleurs écrasées)
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const FILES = import.meta.glob('./assets/modeles/*.glb', { eager: true, query: '?url', import: 'default' });
const loader = new GLTFLoader();
const cache = new Map();

// XHR plutôt que fetch : fonctionne aussi en file:// dans l'application Electron
function readBuffer(url) {
  return new Promise((ok, ko) => {
    const x = new XMLHttpRequest();
    x.open('GET', url); x.responseType = 'arraybuffer';
    x.onload = () => (x.status === 200 || x.status === 0) && x.response ? ok(x.response) : ko(new Error(url));
    x.onerror = () => ko(new Error(url));
    x.send();
  });
}

export function modelUrl(name) {
  return FILES[`./assets/modeles/${name}.glb`] || null;
}
export const hasModel = (name) => !!modelUrl(name);

export async function loadGltf(url) {
  if (!cache.has(url)) cache.set(url, readBuffer(url).then((buf) => loader.parseAsync(buf, '')));
  return cache.get(url);
}

// Réduit une texture à `size` px, en couleurs un peu écrasées (15 bits comme sur PS2), filtrage linéaire flou
function ps2Texture(tex, size) {
  const img = tex?.image;
  if (!img || !img.width) return tex;
  const s = Math.min(size, img.width);
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.drawImage(img, 0, 0, s, s);
  const d = g.getImageData(0, 0, s, s);
  for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) d.data[i + k] = d.data[i + k] & 0xf8;
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = tex.flipY;
  t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
}

export function ps2ify(root, { texSize = 256, tint = null, roughness = 0.85 } = {}) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    const src = Array.isArray(o.material) ? o.material[0] : o.material;
    const m = new THREE.MeshStandardMaterial({
      map: ps2Texture(src.map, texSize),
      color: tint ? new THREE.Color(tint) : (src.map ? 0xffffff : src.color),
      roughness, metalness: 0,
      flatShading: false,
    });
    o.material = m;
  });
  return root;
}

// Charge un modèle et le met à l'échelle : `fit` = taille voulue sur un axe ('x' | 'y' | 'z' | 'max'),
// l'origine est posée au centre du bas de la boîte englobante.
export async function loadModel(name, { size = 1, axis = 'max', texSize = 256, tint = null } = {}) {
  const url = modelUrl(name);
  if (!url) return null;
  const gltf = await loadGltf(url);
  const obj = gltf.scene.clone(true);
  ps2ify(obj, { texSize, tint });
  const box = new THREE.Box3().setFromObject(obj);
  const dim = box.getSize(new THREE.Vector3());
  const ref = axis === 'max' ? Math.max(dim.x, dim.y, dim.z) : dim[axis];
  const k = size / (ref || 1);
  const centre = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  obj.position.set(-centre.x, -box.min.y, -centre.z);
  wrap.add(obj);
  wrap.scale.setScalar(k);
  const out = new THREE.Group();
  out.add(wrap);
  out.userData.size = dim.multiplyScalar(k);
  return out;
}

// Meuble : le modèle est tourné (fit.rot quarts de tour), étiré pour remplir la boîte du meuble (w × h × d),
// posé au sol, puis dessiné en InstancedMesh à toutes les positions `matrices`.
export async function loadInstanced(name, item, fit, matrices) {
  const url = modelUrl(name);
  if (!url || !matrices.length) return null;
  const gltf = await loadGltf(url);
  const root = gltf.scene.clone(true);
  let rot = fit.rot ?? (item.wallDeco ? 0 : null);   // décor mural : face avant du modèle vers la pièce
  if (rot == null) {   // automatique : le côté le plus long du modèle suit le côté le plus long du meuble
    root.updateMatrixWorld(true);
    const d0 = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
    rot = (d0.x >= d0.z) === (item.w >= item.d) ? 0 : 1;
  }
  root.rotation.y = rot * Math.PI / 2;
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const dim = box.getSize(new THREE.Vector3());
  const wall = !!item.wallDeco;     // décor mural : centré en hauteur sur le point d'accroche, dos contre le mur
  const pad = fit.pad ?? (wall ? 0 : 0.02);
  const sx = (item.w - pad * 2) / dim.x, sy = item.h / dim.y, sz = (item.d - pad * 2) / dim.z;
  const c = box.getCenter(new THREE.Vector3());
  const norm = new THREE.Matrix4().makeScale(sx, sy, sz).multiply(new THREE.Matrix4().makeTranslation(-c.x, wall ? -c.y : -box.min.y, -c.z));
  if (wall) norm.premultiply(new THREE.Matrix4().makeTranslation(0, 0, -0.06 + (item.d - pad * 2) / 2));
  const out = new THREE.Group();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(norm, o.matrixWorld));
    const tmp = new THREE.Mesh(geo, o.material);
    ps2ify(tmp, { texSize: fit.tex || 256 });
    const inst = new THREE.InstancedMesh(geo, tmp.material, matrices.length);
    matrices.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.castShadow = inst.receiveShadow = true;
    inst.name = 'modele:' + name;
    out.add(inst);
  });
  return out;
}
