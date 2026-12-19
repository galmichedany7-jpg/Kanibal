// Textures dessinées par code (aucun fichier image) : 128 px, filtrage net, esprit PS2.
import * as THREE from 'three';
import { makeRng } from './rng.js';
import { settings } from './settings.js';

const S = 128;

function col(hex, k = 1, add = 0) {
  const c = new THREE.Color(hex);
  const f = (v) => Math.max(0, Math.min(1, v * k + add));
  return `rgb(${Math.round(f(c.r) * 255)},${Math.round(f(c.g) * 255)},${Math.round(f(c.b) * 255)})`;
}

// Bruit, taches et crasse pour vieillir une texture
function age(g, s, r, { noise = 20, stains = 6, dark = 0.3, streaks = 0 } = {}) {
  for (let k = 0; k < stains; k++) {
    const x = r() * s, y = r() * s, rad = 6 + r() * s * 0.3;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(12,9,5,${0.1 + r() * dark})`);
    gr.addColorStop(1, 'rgba(12,9,5,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
  for (let k = 0; k < streaks; k++) {
    const x = r() * s, w = 1 + r() * 3, len = s * (0.2 + r() * 0.8);
    g.fillStyle = `rgba(20,14,8,${0.08 + r() * 0.15})`; g.fillRect(x, r() * s * 0.3, w, len);
  }
  const img = g.getImageData(0, 0, s, s), d = img.data;
  for (let p = 0; p < d.length; p += 4) {
    const n = (r() - 0.5) * noise;
    d[p] += n; d[p + 1] += n; d[p + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

function canvasTex(seed, draw, size = S, filter = THREE.NearestFilter) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size, makeRng(seed).next);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = filter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------------ motifs
const damask = (base, stripe, motif) => (g, s, r) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let x = 0; x < s; x += 32) { g.fillStyle = stripe; g.fillRect(x, 0, 3, s); g.fillRect(x + 6, 0, 1, s); }
  g.fillStyle = motif;
  for (let y = 0; y < s; y += 32) for (let x = 0; x < s; x += 32) {
    const cx = x + 19 + ((y / 32) % 2) * 0, cy = y + 16;
    g.beginPath(); g.ellipse(cx, cy, 4, 7, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(cx - 7, cy - 1, 14, 2);
    g.beginPath(); g.ellipse(cx - 6, cy - 6, 2, 3, -0.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + 6, cy - 6, 2, 3, 0.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx - 6, cy + 6, 2, 3, 0.6, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(cx + 6, cy + 6, 2, 3, -0.6, 0, Math.PI * 2); g.fill();
  }
  age(g, s, r, { noise: 18, stains: 10, dark: 0.35, streaks: 6 });
};

const floral = (base, a, b) => (g, s, r) => {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 26; k++) {
    const x = r() * s, y = r() * s;
    g.fillStyle = k % 2 ? a : b;
    for (let p = 0; p < 5; p++) {
      const an = (p / 5) * Math.PI * 2;
      g.beginPath(); g.arc(x + Math.cos(an) * 3, y + Math.sin(an) * 3, 2.2, 0, Math.PI * 2); g.fill();
    }
  }
  age(g, s, r, { noise: 16, stains: 8, dark: 0.3, streaks: 5 });
};

const planks = (base, plankW = 16, grain = 0.25) => (g, s, r) => {
  for (let y = 0; y < s; y += plankW) {
    let x = -Math.floor(r() * 60);
    while (x < s) {
      const len = 50 + Math.floor(r() * 70);
      g.fillStyle = col(base, 0.78 + r() * 0.42);
      g.fillRect(x, y, len, plankW - 1);
      for (let k = 0; k < 5; k++) {
        g.fillStyle = `rgba(0,0,0,${grain * (0.4 + r() * 0.6)})`;
        g.fillRect(x, y + 1 + Math.floor(r() * (plankW - 3)), len, 1);
      }
      if (r() < 0.3) { g.fillStyle = 'rgba(20,10,4,0.6)'; g.beginPath(); g.ellipse(x + r() * len, y + plankW / 2, 3, 1.5, 0, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#0c0603'; g.fillRect(x + len - 1, y, 1, plankW);
      x += len;
    }
    g.fillStyle = '#0a0502'; g.fillRect(0, y + plankW - 1, s, 1);
  }
  age(g, s, r, { noise: 14, stains: 6, dark: 0.3 });
};

const vplanks = (base) => (g, s, r) => {
  for (let x = 0; x < s; x += 21) {
    g.fillStyle = col(base, 0.7 + r() * 0.5); g.fillRect(x, 0, 20, s);
    for (let k = 0; k < 6; k++) { g.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.2})`; g.fillRect(x + 1 + Math.floor(r() * 18), 0, 1, s); }
    g.fillStyle = '#080503'; g.fillRect(x + 20, 0, 1, s);
  }
  age(g, s, r, { noise: 22, stains: 10, dark: 0.4, streaks: 8 });
};

const blocks = (base, mortar, bw, bh, jitter, rough = 20) => (g, s, r) => {
  g.fillStyle = mortar; g.fillRect(0, 0, s, s);
  for (let y = 0, row = 0; y < s; y += bh, row++) {
    const off = row % 2 ? bw / 2 : 0;
    for (let x = -off; x < s; x += bw) {
      g.fillStyle = col(base, 1 - jitter + r() * jitter * 2);
      g.fillRect(x + 1, y + 1, bw - 2, bh - 2);
      g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x + 1, y + 1, bw - 2, 1);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + 1, y + bh - 2, bw - 2, 1);
    }
  }
  age(g, s, r, { noise: rough, stains: 8, dark: 0.35, streaks: 4 });
};

const flags = (base, mortar) => (g, s, r) => {
  g.fillStyle = mortar; g.fillRect(0, 0, s, s);
  const sizes = [32, 32, 64];
  for (let y = 0; y < s; y += 32) {
    let x = 0;
    while (x < s) {
      const w = Math.min(sizes[Math.floor(r() * 3)], s - x);
      g.fillStyle = col(base, 0.8 + r() * 0.35); g.fillRect(x + 1, y + 1, w - 2, 30);
      x += w;
    }
  }
  age(g, s, r, { noise: 26, stains: 10, dark: 0.4 });
};

const tiles = (a, b, grout, size, checker) => (g, s, r) => {
  g.fillStyle = grout; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += size) for (let x = 0; x < s; x += size) {
    const odd = ((x + y) / size) % 2 === 1;
    g.fillStyle = col(checker && odd ? b : a, 0.9 + r() * 0.18);
    g.fillRect(x + 1, y + 1, size - 2, size - 2);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x + 1, y + 1, size - 2, 2);
    if (r() < 0.08) { g.strokeStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.moveTo(x + r() * size, y); g.lineTo(x + r() * size, y + size); g.stroke(); }
  }
  age(g, s, r, { noise: 12, stains: 12, dark: 0.35, streaks: 3 });
};

const flat = (base, opts) => (g, s, r) => { g.fillStyle = base; g.fillRect(0, 0, s, s); age(g, s, r, opts); };

const wainscot = (base) => (g, s, r) => {
  g.fillStyle = col(base, 0.8); g.fillRect(0, 0, s, s);
  for (let x = 0; x < s; x += 64) {
    g.fillStyle = col(base, 1.05); g.fillRect(x + 8, 10, 48, s - 20);
    g.fillStyle = col(base, 0.6); g.fillRect(x + 8, s - 12, 48, 2); g.fillRect(x + 54, 10, 2, s - 20);
    g.fillStyle = col(base, 1.3); g.fillRect(x + 8, 10, 48, 2); g.fillRect(x + 8, 10, 2, s - 20);
  }
  age(g, s, r, { noise: 12, stains: 4, dark: 0.25 });
};

const grass = (g, s, r) => {
  g.fillStyle = '#1e2414'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 900; k++) {
    g.fillStyle = col(r() < 0.5 ? '#2e3a1c' : '#3a3a22', 0.6 + r() * 0.7);
    g.fillRect(r() * s, r() * s, 1, 2 + r() * 4);
  }
  age(g, s, r, { noise: 18, stains: 10, dark: 0.35 });
};

const gravel = (g, s, r) => {
  g.fillStyle = '#3a3630'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 700; k++) {
    g.fillStyle = col('#6a645a', 0.5 + r() * 0.8);
    g.fillRect(r() * s, r() * s, 1 + r() * 3, 1 + r() * 2);
  }
  age(g, s, r, { noise: 20, stains: 6, dark: 0.3 });
};

const hay = (g, s, r) => {
  g.fillStyle = '#5a4a22'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 500; k++) {
    g.strokeStyle = col('#a8903e', 0.5 + r() * 0.7);
    const x = r() * s, y = r() * s, a = r() * Math.PI;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9); g.stroke();
  }
  age(g, s, r, { noise: 14, stains: 6, dark: 0.3 });
};

const slate = (g, s, r) => {
  g.fillStyle = '#141618'; g.fillRect(0, 0, s, s);
  for (let y = 0, row = 0; y < s; y += 16, row++) {
    for (let x = (row % 2) * 12 - 12; x < s; x += 24) {
      g.fillStyle = col('#30363a', 0.7 + r() * 0.5); g.fillRect(x + 1, y + 1, 22, 15);
    }
  }
  age(g, s, r, { noise: 14, stains: 8, dark: 0.4, streaks: 6 });
};

const bark = (g, s, r) => {
  g.fillStyle = '#231a12'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 60; k++) {
    g.fillStyle = col('#3a2e22', 0.6 + r() * 0.6);
    g.fillRect(r() * s, 0, 2 + r() * 5, s);
  }
  age(g, s, r, { noise: 22, stains: 4 });
};

const leaves = (g, s, r) => {
  g.fillStyle = '#0e140c'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 600; k++) { g.fillStyle = col('#1e2c18', 0.5 + r() * 0.9); g.fillRect(r() * s, r() * s, 2, 3); }
  age(g, s, r, { noise: 14 });
};

const books = (g, s, r) => {
  g.fillStyle = '#120a06'; g.fillRect(0, 0, s, s);
  const colors = ['#4a1a14', '#1e3020', '#2a2440', '#5a4a2a', '#3a2a1a', '#202020', '#5a2a1a', '#2a3a3a'];
  for (let y = 0; y < s; y += 32) {
    let x = 0;
    while (x < s) {
      const w = 3 + Math.floor(r() * 5), h = 20 + Math.floor(r() * 9);
      if (r() < 0.08) { x += 6; continue; }
      g.fillStyle = colors[Math.floor(r() * colors.length)];
      g.fillRect(x, y + 30 - h, w, h);
      g.fillStyle = 'rgba(200,170,90,0.5)'; g.fillRect(x, y + 30 - h + 4, w, 1); g.fillRect(x, y + 27, w, 1);
      x += w + 1;
    }
    g.fillStyle = '#2a1a10'; g.fillRect(0, y + 30, s, 2);
  }
  age(g, s, r, { noise: 14, stains: 3 });
};

const goods = (g, s, r) => {
  g.fillStyle = '#16100a'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 32) {
    let x = 2;
    while (x < s - 8) {
      const w = 8 + Math.floor(r() * 8), h = 12 + Math.floor(r() * 14);
      const kind = r();
      g.fillStyle = kind < 0.4 ? col('#4a5a3a', 0.6 + r() * 0.5) : kind < 0.7 ? col('#6a4a2a', 0.6 + r() * 0.5) : col('#8a2a1a', 0.5 + r() * 0.4);
      g.fillRect(x, y + 30 - h, w, h);
      g.fillStyle = 'rgba(220,210,180,0.5)'; g.fillRect(x + 1, y + 30 - h * 0.6, w - 2, 4);
      g.fillStyle = '#2a2a2a'; g.fillRect(x + 1, y + 30 - h - 2, w - 2, 2);
      x += w + 2 + Math.floor(r() * 4);
    }
    g.fillStyle = '#2a1a10'; g.fillRect(0, y + 30, s, 2);
  }
  age(g, s, r, { noise: 14, stains: 4 });
};

const bottles = (g, s, r) => {
  g.fillStyle = '#100a06'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 16) for (let x = 0; x < s; x += 16) {
    g.fillStyle = '#3a2a1a'; g.fillRect(x, y, 16, 1); g.fillRect(x, y, 1, 16);
    if (r() < 0.85) {
      g.fillStyle = col(r() < 0.5 ? '#1a2a14' : '#2a1010', 0.8 + r() * 0.5);
      g.beginPath(); g.arc(x + 8, y + 8, 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x + 6, y + 6, 2, 2);
    }
  }
  age(g, s, r, { noise: 12, stains: 4 });
};

const persianRug = (base, border, accent) => (g, s, r) => {
  g.fillStyle = border; g.fillRect(0, 0, s, s);
  g.fillStyle = accent; g.fillRect(6, 6, s - 12, s - 12);
  g.fillStyle = base; g.fillRect(12, 12, s - 24, s - 24);
  g.fillStyle = accent;
  for (let k = 14; k < s - 14; k += 8) { g.fillRect(k, 8, 3, 2); g.fillRect(k, s - 10, 3, 2); g.fillRect(8, k, 2, 3); g.fillRect(s - 10, k, 2, 3); }
  g.save(); g.translate(s / 2, s / 2); g.rotate(Math.PI / 4);
  g.fillStyle = border; g.fillRect(-22, -22, 44, 44);
  g.fillStyle = accent; g.fillRect(-14, -14, 28, 28);
  g.fillStyle = base; g.fillRect(-7, -7, 14, 14);
  g.restore();
  for (let k = 0; k < 40; k++) { g.fillStyle = accent; g.fillRect(16 + r() * (s - 32), 16 + r() * (s - 32), 2, 2); }
  age(g, s, r, { noise: 18, stains: 6, dark: 0.3 });
};

// Tableaux : 4 toiles dans une texture (portrait, paysage, portrait, nature morte)
const paintings = (g, s, r) => {
  const h = s / 2;
  const portrait = (ox, oy, bg, coat, skin) => {
    const gr = g.createRadialGradient(ox + h / 2, oy + h * 0.35, 4, ox + h / 2, oy + h / 2, h * 0.7);
    gr.addColorStop(0, bg); gr.addColorStop(1, '#080604');
    g.fillStyle = gr; g.fillRect(ox, oy, h, h);
    g.fillStyle = coat; g.beginPath(); g.ellipse(ox + h / 2, oy + h, h * 0.42, h * 0.38, 0, Math.PI, 0); g.fill();
    g.fillStyle = skin; g.beginPath(); g.ellipse(ox + h / 2, oy + h * 0.42, h * 0.14, h * 0.19, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1a120c'; g.beginPath(); g.ellipse(ox + h / 2, oy + h * 0.3, h * 0.16, h * 0.1, 0, Math.PI, 0); g.fill();
    g.fillStyle = '#050302';
    g.fillRect(ox + h / 2 - 7, oy + h * 0.4, 4, 3); g.fillRect(ox + h / 2 + 3, oy + h * 0.4, 4, 3);
  };
  portrait(0, 0, '#3a2a1a', '#141010', '#a08670');
  portrait(h, h, '#2a2a22', '#2a0c0c', '#8a7462');
  // paysage nocturne
  g.fillStyle = '#1a2226'; g.fillRect(h, 0, h, h);
  g.fillStyle = '#2a3430'; g.beginPath(); g.moveTo(h, h * 0.7); g.quadraticCurveTo(h * 1.4, h * 0.45, h * 2, h * 0.65); g.lineTo(h * 2, h); g.lineTo(h, h); g.fill();
  g.fillStyle = '#0a0c0a'; g.fillRect(h * 1.65, h * 0.35, 3, h * 0.4);
  g.beginPath(); g.arc(h * 1.66, h * 0.33, 10, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c8c0a0'; g.beginPath(); g.arc(h * 1.25, h * 0.2, 5, 0, Math.PI * 2); g.fill();
  // nature morte (viande et fruits)
  g.fillStyle = '#1a1008'; g.fillRect(0, h, h, h);
  g.fillStyle = '#3a2a1a'; g.fillRect(0, h * 1.7, h, h * 0.3);
  g.fillStyle = '#6a1a14'; g.beginPath(); g.ellipse(h * 0.4, h * 1.62, 16, 10, 0.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d8c8b0'; g.fillRect(h * 0.4 + 10, h * 1.58, 12, 4);
  g.fillStyle = '#5a6a2a'; g.beginPath(); g.arc(h * 0.72, h * 1.64, 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7a3a1a'; g.beginPath(); g.arc(h * 0.62, h * 1.68, 6, 0, Math.PI * 2); g.fill();
  age(g, s, r, { noise: 16, stains: 8, dark: 0.4 });
  // craquelures
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  for (let k = 0; k < 40; k++) { g.beginPath(); const x = r() * s, y = r() * s; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 12, y + (r() - 0.5) * 12); g.stroke(); }
};

const rugs = (g, s, r) => {
  const h = s / 2, sub = document.createElement('canvas');
  sub.width = sub.height = h;
  const sg = sub.getContext('2d');
  const designs = [
    persianRug('#5a1414', '#1a0a08', '#a07a3a'),
    persianRug('#1a2a3a', '#0a0a10', '#8a7a5a'),
    persianRug('#4a3a1a', '#1a1208', '#6a1a14'),
    persianRug('#2a1a2a', '#100810', '#9a8a6a'),
  ];
  designs.forEach((d, k) => { d(sg, h, r); g.drawImage(sub, (k % 2) * h, Math.floor(k / 2) * h); });
};

const meat = (g, s, r) => {
  g.fillStyle = '#5a1410'; g.fillRect(0, 0, s, s);
  for (let k = 0; k < 40; k++) {
    g.strokeStyle = col('#d8b8a0', 0.6 + r() * 0.4); g.lineWidth = 1 + r() * 2;
    g.beginPath(); const x = r() * s, y = r() * s; g.moveTo(x, y); g.bezierCurveTo(x + 10, y + r() * 10, x + 20, y - 10, x + 30, y + r() * 8); g.stroke();
  }
  age(g, s, r, { noise: 26, stains: 8, dark: 0.4 });
};

const shade = (g, s, r) => {
  g.fillStyle = '#8a7650'; g.fillRect(0, 0, s, s);
  for (let x = 0; x < s; x += 6) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, 0, 2, s); }
  g.fillStyle = '#5a3a1a'; g.fillRect(0, 0, s, 6); g.fillRect(0, s - 6, s, 6);
  age(g, s, r, { noise: 12, stains: 6, dark: 0.35 });
};

// Échelle des textures en mètres : [largeur, hauteur] d'une répétition
const SCALE = {
  brick: [2.2, 2.2], stoneFacade: [2, 2], stoneWall: [1.8, 1.8], stoneFloor: [1.6, 1.6],
  grass: [3, 3], gravel: [2, 2], dirt: [3, 3], hay: [2, 2], roofSlate: [2, 2],
  barnWood: [2.4, 2.4], books: [1, 1], goods: [1, 1], bottles: [1, 1], wainscot: [1.3, 1],
  woodFloor: [1.6, 1.6], parquet: [1.2, 1.2], bark: [1, 2], leaves: [2, 2],
};

export function makeMaterials() {
  const L = (seed, draw, extra = {}) => new THREE.MeshLambertMaterial({ map: canvasTex(seed, draw), ...extra });
  const m = {
    // murs
    wpGreen: L(1, damask('#2c3828', '#253022', '#3a4632')),
    wpRed: L(2, damask('#46201c', '#3a1a16', '#5a2a24')),
    wpBeige: L(3, damask('#5e553f', '#544b36', '#6c6249')),
    wpBlue: L(4, damask('#222a36', '#1c222c', '#2e3846')),
    wpBrown: L(5, damask('#3a2a1c', '#302216', '#4a3624')),
    wpFloral: L(6, floral('#4a4a3a', '#6a3a3a', '#3a4a5a')),
    plasterWall: L(7, flat('#5a554a', { noise: 26, stains: 16, dark: 0.45, streaks: 12 })),
    wainscot: L(8, wainscot('#3a2416')),
    baseboard: L(9, planks('#1e1209', 32, 0.2)),
    trim: L(19, planks('#2a1a0e', 16, 0.15)),
    tileWall: L(10, tiles('#a4aaa2', '#a4aaa2', '#40463f', 16, false)),
    stoneWall: L(11, blocks('#48443c', '#1a1814', 32, 18, 0.22, 26)),
    barnWood: L(12, vplanks('#4a3a2a')),
    // sols et plafonds
    woodFloor: L(13, planks('#4e321c', 16, 0.3)),
    parquet: L(14, planks('#5e3e20', 12, 0.25)),
    carpet: L(15, flat('#3a1414', { noise: 16, stains: 10, dark: 0.35 })),
    tileFloor: L(16, tiles('#9a9a8e', '#9a9a8e', '#2e2e2a', 16, false)),
    tileCheck: L(17, tiles('#8e8a7c', '#1c1a18', '#26241f', 16, true)),
    stoneFloor: L(18, flags('#3a3630', '#121010')),
    plaster: L(19, flat('#5e5a50', { noise: 20, stains: 14, dark: 0.4 })),
    stoneCeil: L(20, flat('#26241f', { noise: 26, stains: 10 })),
    hay: L(21, hay),
    // extérieur
    brick: L(22, blocks('#4a2a20', '#221c18', 24, 10, 0.16)),
    stoneFacade: L(23, blocks('#5a564c', '#26231e', 40, 20, 0.15)),
    roofSlate: L(24, slate),
    grass: L(25, grass),
    gravel: L(26, gravel),
    dirt: L(27, flat('#2a2218', { noise: 34, stains: 14, dark: 0.4 })),
    bark: L(28, bark),
    leaves: L(29, leaves),
    // meubles
    furnWood: L(30, planks('#3a2212', 32, 0.18)),
    furnLight: L(31, planks('#5a3e24', 32, 0.18)),
    furnDark: L(32, planks('#1e120a', 32, 0.15)),
    oldWood: L(33, planks('#4a3e30', 21, 0.3)),
    velvetRed: L(34, flat('#4a1012', { noise: 14, stains: 8, dark: 0.35 })),
    velvetGreen: L(35, flat('#1a2a1c', { noise: 14, stains: 8, dark: 0.35 })),
    leather: L(36, flat('#3a2214', { noise: 16, stains: 10, dark: 0.4 })),
    linen: L(37, flat('#a09a88', { noise: 14, stains: 12, dark: 0.3 })),
    blanket: L(38, damask('#3a2a2a', '#2a1e1e', '#5a4030')),
    sheet: L(39, flat('#b0aca0', { noise: 10, stains: 10, dark: 0.25 })),
    brass: L(40, flat('#7a5a24', { noise: 22, stains: 6, dark: 0.4 })),
    iron: L(41, flat('#1e1e1e', { noise: 16, stains: 6 })),
    rust: L(42, flat('#4a2a18', { noise: 30, stains: 12, dark: 0.4 })),
    metal: L(43, flat('#5a5e60', { noise: 18, stains: 12, dark: 0.35 })),
    porcelain: L(44, flat('#b4b0a4', { noise: 8, stains: 6, dark: 0.25 })),
    marble: L(45, flat('#8e8a80', { noise: 14, stains: 10, dark: 0.3 })),
    books: L(46, books),
    goods: L(47, goods),
    bottles: L(48, bottles),
    paintings: L(49, paintings),
    rugs: L(50, rugs),
    shadeFabric: L(51, shade),
    wax: L(52, flat('#a89a78', { noise: 8, stains: 4 })),
    coal: L(53, flat('#0e0e0e', { noise: 30 })),
    flesh: L(54, flat('#5e4038', { noise: 34, stains: 12, dark: 0.45 })),
    meat: L(55, meat),
    // spéciaux
    porcelainIn: new THREE.MeshLambertMaterial({ map: canvasTex(56, flat('#b4b0a4', { noise: 8, stains: 10, dark: 0.35 })), side: THREE.DoubleSide }),
    blood: new THREE.MeshPhongMaterial({ color: 0x220303, shininess: 110, specular: 0x664444 }),
    mirror: new THREE.MeshPhongMaterial({ color: 0x0c1012, shininess: 120, specular: 0x8899aa }),
    glass: new THREE.MeshBasicMaterial({ color: 0x0c1622, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
    bulbOn: new THREE.MeshBasicMaterial({ color: 0xffe2b0 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xffa040 }),
    bulbOff: new THREE.MeshLambertMaterial({ color: 0x3a3428 }),
    black: new THREE.MeshBasicMaterial({ color: 0x000000 }),
  };
  applyPhotoTextures(m);
  const scale = (name) => SCALE[name] || [1, 1];
  return { materials: m, scale };
}

// ------------------------------------------------------------------ textures Krea (sans couture)
// Images générées par Krea puis rendues raccordables (outils/textures.py). Elles remplacent les motifs
// dessinés dès qu'elles sont chargées ; leur teinte est recalée sur celle du motif d'origine
// (un seul papier peint damassé gris sert ainsi aux cinq couleurs de papier peint).
const PHOTO_FILES = import.meta.glob('./assets/textures/*.png', { eager: true, query: '?url', import: 'default' });
const PHOTO = {
  damask: ['wpGreen', 'wpRed', 'wpBeige', 'wpBlue', 'wpBrown'], floral: ['wpFloral'],
  plaster: ['plasterWall', 'plaster'], planks: ['woodFloor'], parquet: ['parquet'], checker: ['tileCheck'],
  tiles: ['tileFloor', 'tileWall'], flagstone: ['stoneFloor'], stonewall: ['stoneWall'], brick: ['brick'],
  limestone: ['stoneFacade'], barnwood: ['barnWood'], slate: ['roofSlate'], grass: ['grass'], gravel: ['gravel'], carpet: ['carpet'],
};
export let photoTextures = true;
const avgColor = (img) => {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, 16, 16);
  const d = g.getImageData(0, 0, 16, 16).data; let r = 0, gg = 0, b = 0;
  for (let k = 0; k < d.length; k += 4) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; }
  const n = d.length / 4; return [r / n / 255, gg / n / 255, b / n / 255];
};
function applyPhotoTextures(m) {
  if (settings.get().photoTex === false) { photoTextures = false; return; }
  for (const [file, mats] of Object.entries(PHOTO)) {
    const url = PHOTO_FILES[`./assets/textures/${file}.png`];
    if (!url) continue;
    const img = new Image();
    img.onload = () => {
      const src = avgColor(img);
      for (const name of mats) {
        const mat = m[name]; if (!mat?.map) continue;
        const want = avgColor(mat.map.image);   // la teinte du motif dessiné
        const t = new THREE.Texture(img);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter;
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
        // gain par canal (en lumière linéaire), borné pour ne pas brûler les couleurs
        const lin = (v) => Math.pow(v, 2.2);
        mat.color.setRGB(...want.map((w, k) => Math.min(3, lin(w) / Math.max(0.002, lin(src[k])))));
        mat.map = t; mat.needsUpdate = true;
      }
    };
    img.src = url;
  }
}
