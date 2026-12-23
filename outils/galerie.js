// Galerie de contrôle (serveur de dev seulement) : http://localhost:5173/outils/galerie.html
//   ?r=cult|exo &cat=mask            tous les éléments d'une catégorie
//   ?r=cult|exo &modes               toutes les poses        &a=angle de vue en degrés   &z=zoom (1 = corps entier)
import * as THREE from 'three';
import { loadCharacter } from '../src/characters.js';
import { applyLook, CULT, EXO, DEFAULT_LOOK } from '../src/cosmetics.js';
const P = new URLSearchParams(location.search), r = P.get('r') || 'cult', A = +(P.get('a') || 20) * Math.PI / 180, Z = +(P.get('z') || 1);
const R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(innerWidth, innerHeight); document.body.append(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color(0x4a4a4e);
S.add(new THREE.HemisphereLight(0xffffff, 0x555555, 2.2)); const d = new THREE.DirectionalLight(0xffe8d0, 2.5); d.position.set(2, 3, 4); S.add(d);
const L = r === 'cult' ? CULT : EXO, cat = P.get('cat');
const POSES = [['repos', {}, 0], ['marche', {}, 1.4], ['marche2', {}, 1.4, 0.4], ['course', {}, 4.2], ['course2', {}, 4.2, 0.3], ['accroupi', { crouch: true }, 0], ['acc. marche', { crouch: true }, 1.0], ['boite', { limp: true }, 1.4], ['à terre', { mode: 'down' }, 0], ['en cage', { mode: 'caged' }, 0], ['porté', { mode: 'carried' }, 0], ['sonné', { mode: 'stunned' }, 0], ['bénit', { mode: 'bless' }, 0], ['offrande', { mode: 'feed' }, 0], ['arme', { mode: 'aim' }, 0], ['porte', { carry: true }, 1.4], ['lampe', { torch: true, pitch: -0.3 }, 0], ['coup', { act: 'swing' }, 0]];
const items = cat ? L[cat].map((x) => ({ name: x.name, look: { [cat]: x.id } })) : POSES.map(([name, set, v, t]) => ({ name, set, v, t: t || 0 }));
const base = Object.fromEntries([...P].filter(([k]) => L[k]));
const n = items.length, cols = Math.ceil(Math.sqrt(n * innerWidth / innerHeight * 1.7)), rows = Math.ceil(n / cols);
const W = innerWidth / cols, H = innerHeight / rows, cam = new THREE.OrthographicCamera();
const l = document.getElementById('l');
(async () => {
  for (const it of items) { it.c = await loadCharacter(r === 'cult' ? 'secte' : 'exorciste'); applyLook(it.c, { [r]: { ...DEFAULT_LOOK[r], ...base, ...it.look } }); it.c.root.visible = false; S.add(it.c.root); it.c.update(1, 0, 0);
    if (it.set) { it.c.set(it.set); let t = 1; for (; t < 2.6 + it.t; t += 1 / 60) it.c.update(t, 1 / 60, it.v); if (it.set.act) { it.c.play(it.set.act); for (let k = 0; k < 11; k++) it.c.update(t += 1 / 60, 1 / 60, 0); } } }
  const draw = () => {
    R.setScissorTest(true); l.innerHTML = '';
    items.forEach((it, i) => { const x = (i % cols) * W, y = Math.floor(i / cols) * H, h = 1.12 / Z, w = h * W / H, cy = Z > 1 ? +(P.get('y') || 1.5) : 0.95;
      cam.left = -w; cam.right = w; cam.top = h; cam.bottom = -h; cam.near = 0.1; cam.far = 20; cam.position.set(Math.sin(A) * 6, cy, Math.cos(A) * 6); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix();
      it.c.root.visible = true; R.setViewport(x, innerHeight - y - H, W, H); R.setScissor(x, innerHeight - y - H, W, H); R.render(S, cam); it.c.root.visible = false;
      l.insertAdjacentHTML('beforeend', `<span style="position:fixed;left:${x + 4}px;top:${y + 4}px">${it.name}</span>`); });
  };
  draw(); setTimeout(draw, 800); setTimeout(() => { draw(); window.ready = true; }, 2000);
})();
