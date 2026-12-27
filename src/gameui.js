// Interface de la partie : barre d'inventaire (5 cases), fenêtre de fouille (Ctrl+clic ou glisser-déposer),
// fenêtre du sacrifice, grand texte des paliers, effets d'écran (œil perdu, flash rouge).
import * as THREE from 'three';
import * as R from './rules.js';
import { icon, html, keys } from './hudkit.js';

// ------------------------------------------------------------------ vignettes des objets (rendues une fois en 3D)
const ICON = 96;
let iconRenderer = null;
const iconScene = new THREE.Scene();
iconScene.add(new THREE.HemisphereLight(0xfff2e0, 0x302020, 2.2));
const key = new THREE.DirectionalLight(0xffffff, 2.5); key.position.set(1, 2, 2); iconScene.add(key);
const iconCam = new THREE.PerspectiveCamera(30, 1, 0.01, 20);

export function renderIcon(obj) {
  try {
    if (!iconRenderer) {
      iconRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true });
      iconRenderer.setSize(ICON, ICON, false);
      iconRenderer.setPixelRatio(1);
    }
    const o = obj.clone(true);
    o.position.set(0, 0, 0); o.rotation.set(0.35, 0.7, 0); o.scale.setScalar(1);
    iconScene.add(o);
    o.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(o), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).length() || 1;
    iconCam.position.set(c.x, c.y + s * 0.15, c.z + s * 1.9);
    iconCam.lookAt(c);
    iconRenderer.render(iconScene, iconCam);
    iconScene.remove(o);
    return iconRenderer.domElement.toDataURL();
  } catch { return null; }
}

export function createGameUI({ onClose, onSacrifice, onBag = () => {}, onPick = () => {}, itemName, itemIcon }) {
  const hud = document.getElementById('hud');
  const mk = (tag, id, parent = document.body, cls) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; parent.appendChild(e); return e; };

  // effets d'écran
  const eyeLoss = mk('div', 'eyeloss', hud); eyeLoss.hidden = true; hud.prepend(eyeLoss);   // en premier : les textes du HUD restent lisibles par-dessus
  const flash = mk('div', 'flash', hud);
  const tier = mk('div', 'tier', hud); tier.innerHTML = '<h2></h2><p></p>';
  const fx = mk('div', 'fx', hud);           // effets en cours (adrénaline, œil…)
  const body = mk('div', 'body', hud);       // parties du corps perdues

  // barre d'inventaire
  const bar = mk('div', 'inv', hud);
  const panel = mk('div', 'panel', document.body, 'screen-ui'); panel.hidden = true;
  panel.innerHTML = '<h3></h3><div class="grid"></div><p class="desc"></p><p class="hint"></p>';
  const sac = mk('div', 'sacrifice', document.body, 'screen-ui'); sac.hidden = true;
  const ghost = mk('div', 'drag-ghost'); ghost.hidden = true;

  let inv = null, cont = null, sel = 0, mode = null;   // mode : null | 'search' | 'sacrifice'

  const desc = (it) => (it ? keys(R.ITEMS[it.id].desc || '') : '');
  const bagEl = mk('div', 'bag', document.body, 'screen-ui'); bagEl.hidden = true;
  function drawBag() {
    const it = inv[sel], D = it && R.ITEMS[it.id], pic = it && itemIcon(it);
    const total = inv.reduce((n, x) => n + (x ? R.ITEMS[x.id].portions || 0 : 0), 0);
    bagEl.innerHTML = `<h3>Votre sac</h3><div class="bagrow"><div class="pic">${pic ? `<img src="${pic}" draggable="false">` : ''}</div><div class="txt">`
      + (it ? `<b>${itemName(it)}</b><p>${desc(it)}</p><div class="acts">${D.use ? '<button data-a="use">Utiliser</button>' : ''}<button data-a="drop">Lâcher</button></div>` : '<b>Case vide</b><p>Cliquez sur un objet pour savoir à quoi il sert.</p>')
      + `</div></div><p class="hint">${total ? `Viande portée : ${total} portion${total > 1 ? 's' : ''} · ` : ''}Glisser : ranger · double clic : utiliser · Tab ou Échap : fermer</p>`;
  }
  bagEl.addEventListener('click', (e) => { const a = e.target.closest('button')?.dataset.a; if (a) onBag(a); });
  const slotHTML = (it, i, where, selected) => {
    const img = it ? itemIcon(it) : null;
    return `<div class="slot${selected ? ' sel' : ''}${it ? ' full' : ''}" data-w="${where}" data-i="${i}" title="${it ? itemName(it) : ''}">`
      + (where === 'inv' ? `<b>${i + 1}</b>` : '')
      + (it ? (img ? `<img src="${img}" draggable="false">` : '') + (R.ITEMS[it.id].portions ? `<em>${R.ITEMS[it.id].portions}</em>` : '') + `<span>${itemName(it)}</span>` : '')
      + '</div>';
  };
  function draw() {
    if (!inv) return;
    bar.innerHTML = inv.map((it, i) => slotHTML(it, i, 'inv', i === sel)).join('')
      + `<div class="label">${inv[sel] ? keys(itemName(inv[sel])) + (R.ITEMS[inv[sel].id].use ? ' <kbd>Clic</kbd> utiliser' : ' <kbd>G</kbd> lâcher') + `<small>${desc(inv[sel])}</small>` : ''}</div>`;
    bar.classList.toggle('open', mode === 'search' || mode === 'bag');
    if (mode === 'bag') drawBag();
    if (mode === 'search' && cont) panel.querySelector('.grid').innerHTML = cont.items.map((it, i) => slotHTML(it, i, 'cont')).join('');
  }

  // ------------------------------------------------------------------ déplacer les objets
  const listFor = (w) => (w === 'inv' ? inv : cont?.items || []);
  function move(fw, fi, tw, ti) {
    const a = listFor(fw), b = listFor(tw);
    if (a === b && fi === ti) return;
    [a[fi], b[ti]] = [b[ti], a[fi]];
    draw();
  }
  function quick(fw, fi) {
    const to = fw === 'inv' ? 'cont' : 'inv';
    if (to === 'cont' && !cont) return;
    const b = listFor(to), j = b.indexOf(null);
    if (j < 0) { toastInline(to === 'inv' ? 'Inventaire plein' : 'Le meuble est plein'); return; }
    move(fw, fi, to, j);
  }
  let hintTimer = null;
  function toastInline(t) {
    const h = panel.querySelector('.hint'); const old = h.dataset.base || h.textContent; h.dataset.base = old;
    h.textContent = t; h.classList.add('warn'); clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { h.textContent = old; h.classList.remove('warn'); }, 1200);
  }

  let drag = null;
  const slotAt = (x, y) => document.elementFromPoint(x, y)?.closest?.('.slot');
  document.addEventListener('pointerdown', (e) => {
    if (mode !== 'search' && mode !== 'bag') return;
    const s = e.target.closest?.('.slot');
    if (!s) return;
    if (mode === 'bag') onPick(+s.dataset.i);
    const w = s.dataset.w, i = +s.dataset.i, it = listFor(w)[i];
    if (!it) return;
    e.preventDefault();
    if ((e.ctrlKey || e.metaKey) && mode === 'search') { quick(w, i); return; }
    drag = { w, i };
    ghost.innerHTML = s.innerHTML; ghost.hidden = false;
    ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    s.classList.add('lifted');
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    document.querySelectorAll('.slot.over').forEach((s) => s.classList.remove('over'));
    slotAt(e.clientX, e.clientY)?.classList.add('over');
  });
  document.addEventListener('pointerup', (e) => {
    if (!drag) return;
    ghost.hidden = true;
    const s = slotAt(e.clientX, e.clientY);
    if (s) { move(drag.w, drag.i, s.dataset.w, +s.dataset.i); if (mode === 'bag') onPick(+s.dataset.i); }
    drag = null; draw();
  });
  document.addEventListener('dblclick', (e) => { if (mode === 'bag' && e.target.closest?.('.slot.full')) onBag('use'); });
  // fouille : le descriptif de l'objet survolé
  document.addEventListener('pointerover', (e) => {
    if (mode !== 'search') return;
    const s = e.target.closest?.('.slot'), it = s && listFor(s.dataset.w)[+s.dataset.i], d = panel.querySelector('.desc');
    d.innerHTML = it ? `<b>${itemName(it)}</b> ${desc(it)}` : '';
  });
  panel.addEventListener('contextmenu', (e) => e.preventDefault());

  // ------------------------------------------------------------------ fenêtre du sacrifice
  sac.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.part) onSacrifice(b.dataset.part);
    else onClose();
  });

  let tierTimer = null;
  return {
    setInventory(list) { inv = list; draw(); },
    select(i) { sel = i; draw(); },
    get selected() { return sel; },
    redraw: draw,
    get mode() { return mode; },
    openSearch(c, title) {
      cont = c; mode = 'search';
      panel.querySelector('h3').textContent = title;
      const h = panel.querySelector('.hint');
      h.textContent = h.dataset.base = 'Ctrl + clic : prendre ou reposer · glisser : choisir la case · E ou Échap : fermer';
      panel.querySelector('.desc').innerHTML = '';
      panel.hidden = false; draw();
    },
    openBag() { mode = 'bag'; bagEl.hidden = false; draw(); },
    openSacrifice(parts) {
      mode = 'sacrifice';
      sac.innerHTML = '<h3>Donner une partie de soi</h3><p class="hint">Une partie donnée ne se récupère jamais.</p>'
        + parts.map((p) => `<button data-part="${p.key}">${icon(p.key === 'last' ? 'dead' : p.key)}<span><b>${p.name}</b><small>${p.desc}</small></span><em>+${p.portions}</em></button>`).join('')
        + '<button class="cancel">Renoncer (Échap)</button>';
      sac.hidden = false;
    },
    close() { mode = null; cont = null; panel.hidden = true; bagEl.hidden = true; sac.hidden = true; ghost.hidden = true; drag = null; draw(); },
    banner(title, sub, dur = 6) {
      tier.querySelector('h2').textContent = title;
      tier.querySelector('p').textContent = sub;
      tier.classList.remove('on'); void tier.offsetWidth; tier.classList.add('on');
      clearTimeout(tierTimer); tierTimer = setTimeout(() => tier.classList.remove('on'), dur * 1000);
    },
    flash(color = 'rgba(160,0,0,0.75)') { flash.style.background = color; flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on'); },
    setBody(lost) {
      if (lost.eye && eyeLoss.hidden) eyeLoss.className = Math.random() < 0.5 ? 'left' : 'right';   // quelle moitié s'éteint : au hasard
      eyeLoss.hidden = !lost.eye;
      html(body, ['leg', 'eye', 'mouth'].filter((k) => lost[k]).map((k) => `<span>${icon(k)}${{ leg: 'Jambe', eye: 'Œil', mouth: 'Bouche' }[k]}</span>`).join(''));
    },
    setEffects(list) { html(fx, list.map(([ic, n, s]) => `<span>${icon(ic)}${n}<b>${s}</b></span>`).join('')); },
  };
}
