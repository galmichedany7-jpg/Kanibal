// Navigation des personnages non joueurs (exorciste IA, secte IA).
// On sonde le monde avec ses boîtes de collision : chaque colonne de 50 cm reçoit un « nœud » par sol praticable
// (terrain, planchers, marches d'escalier). Deux nœuds voisins sont reliés si la marche est franchissable.
// Recherche de chemin : A* sur ce graphe. Construit une fois au lancement (≈ 1 s).
import * as THREE from 'three';
import { FENCE } from './layout.js';

const CELL = 0.5;
const CLEAR = 0.22;     // demi-largeur testée autour du nœud
const HEAD = 1.55;      // hauteur libre demandée
const STEP = 0.36;      // marche franchissable (comme le joueur)

export function buildNav(world) {
  const t0 = performance.now();
  const boxes = world.colliders;
  // grille de recherche des boîtes (2 m)
  const GS = 2, gridMap = new Map();
  boxes.forEach((b, i) => {
    for (let x = Math.floor(b.min.x / GS); x <= Math.floor(b.max.x / GS); x++)
      for (let z = Math.floor(b.min.z / GS); z <= Math.floor(b.max.z / GS); z++) {
        const k = x * 4099 + z; let l = gridMap.get(k); if (!l) gridMap.set(k, l = []); l.push(i);
      }
  });
  const near = (x, z, r) => {
    const out = new Set();
    for (let gx = Math.floor((x - r) / GS); gx <= Math.floor((x + r) / GS); gx++)
      for (let gz = Math.floor((z - r) / GS); gz <= Math.floor((z + r) / GS); gz++) {
        const l = gridMap.get(gx * 4099 + gz); if (l) for (const i of l) out.add(i);
      }
    return out;
  };
  const water = world.activities.filter((a) => a.kind === 'water');
  const wet = (x, z) => water.some((w) => Math.hypot(x - w.pos.x, z - w.pos.z) < w.r + 0.3);

  // place libre pour un corps debout à (x, h, z) ?
  const clear = (x, h, z, ids, r = CLEAR) => {
    for (const i of ids) {
      const b = boxes[i];
      if (b.max.x <= x - r || b.min.x >= x + r || b.max.z <= z - r || b.min.z >= z + r) continue;
      if (b.max.y <= h + STEP || b.min.y >= h + HEAD) continue;   // une marche voisine n'est pas un obstacle
      return false;
    }
    return true;
  };

  // une marche intermédiaire sous le point (x, z), à portée des deux hauteurs ?
  const stepBetween = (x, z, a, b) => {
    for (const i of near(x, z, 0.1)) {
      const bx = boxes[i];
      if (bx.min.x > x || bx.max.x < x || bx.min.z > z || bx.max.z < z) continue;
      const t = bx.max.y;
      if (Math.abs(t - a) <= STEP && Math.abs(t - b) <= STEP) return true;
    }
    return false;
  };

  const N = Math.ceil((FENCE * 2) / CELL);
  const half = FENCE;
  const colStart = new Int32Array(N * N + 1);
  const xs = [], ys = [], zs = [];
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      colStart[iz * N + ix] = xs.length;
      const x = -half + (ix + 0.5) * CELL, z = -half + (iz + 0.5) * CELL;
      if (wet(x, z)) continue;
      const ids = near(x, z, CLEAR + 0.1);
      const tops = [];
      for (const i of ids) {
        const b = boxes[i];
        if (b.min.x > x || b.max.x < x || b.min.z > z || b.max.z < z) continue;   // le centre de la colonne doit être dessus
        if (b.max.y > 9) continue;
        tops.push(b.max.y);
      }
      tops.sort((a, b) => a - b);
      let last = -99;
      for (const h of tops) {
        if (h - last < 0.05) continue;
        if (clear(x, h, z, ids)) { xs.push(x); ys.push(h); zs.push(z); last = h; }
      }
    }
  }
  colStart[N * N] = xs.length;
  const count = xs.length;
  const X = new Float32Array(xs), Y = new Float32Array(ys), Z = new Float32Array(zs);

  // voisins (8 directions), marche franchissable et passage libre au milieu
  const adj = [];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const colOf = new Int32Array(count);
  for (let c = 0; c < N * N; c++) for (let n = colStart[c]; n < colStart[c + 1]; n++) colOf[n] = c;
  for (let n = 0; n < count; n++) {
    const c = colOf[n], ix = c % N, iz = (c / N) | 0;
    const list = [];
    for (const [dx, dz] of DIRS) {
      const jx = ix + dx, jz = iz + dz;
      if (jx < 0 || jz < 0 || jx >= N || jz >= N) continue;
      const cj = jz * N + jx;
      for (let m = colStart[cj]; m < colStart[cj + 1]; m++) {
        const dy = Math.abs(Y[m] - Y[n]);
        if (dy > 0.75) continue;
        const mx = (X[n] + X[m]) / 2, mz = (Z[n] + Z[m]) / 2, mh = Math.max(Y[n], Y[m]);
        if (dy > STEP && !stepBetween(mx, mz, Y[n], Y[m])) continue;   // escalier plus fin que la maille : il faut une marche au milieu
        if (!clear(mx, mh, mz, near(mx, mz, 0.4), 0.18)) continue;
        if (dx && dz) {   // diagonale : les deux côtés doivent être praticables
          const a = colStart[iz * N + jx], b = colStart[jz * N + ix];
          let okA = false, okB = false;
          for (let k = a; k < colStart[iz * N + jx + 1]; k++) if (Math.abs(Y[k] - Y[n]) <= STEP) okA = true;
          for (let k = b; k < colStart[jz * N + ix + 1]; k++) if (Math.abs(Y[k] - Y[n]) <= STEP) okB = true;
          if (!okA || !okB) continue;
        }
        list.push(m);
      }
    }
    adj.push(list);
  }

  // composantes connexes : on ne garde que les chemins qui mènent quelque part
  const comp = new Int32Array(count).fill(-1);
  let nComp = 0;
  const sizes = [];
  for (let s = 0; s < count; s++) {
    if (comp[s] >= 0) continue;
    const stack = [s]; comp[s] = nComp; let size = 0;
    while (stack.length) { const n = stack.pop(); size++; for (const m of adj[n]) if (comp[m] < 0) { comp[m] = nComp; stack.push(m); } }
    sizes.push(size); nComp++;
  }
  let main = 0; sizes.forEach((s, i) => { if (s > sizes[main]) main = i; });

  // ---------------------------------------------------------------- requêtes
  function nearest(p, maxDy = 1.4, onlyMain = true) {
    const ix0 = Math.floor((p.x + half) / CELL), iz0 = Math.floor((p.z + half) / CELL);
    let best = -1, bd = 1e9;
    for (let r = 0; r <= 4 && best < 0; r++) {
      for (let iz = iz0 - r; iz <= iz0 + r; iz++) for (let ix = ix0 - r; ix <= ix0 + r; ix++) {
        if (ix < 0 || iz < 0 || ix >= N || iz >= N) continue;
        if (Math.max(Math.abs(ix - ix0), Math.abs(iz - iz0)) !== r) continue;
        const c = iz * N + ix;
        for (let n = colStart[c]; n < colStart[c + 1]; n++) {
          if (onlyMain && comp[n] !== main) continue;
          const dy = Math.abs(Y[n] - p.y);
          if (dy > maxDy) continue;
          const d = Math.hypot(X[n] - p.x, Z[n] - p.z) + dy * 2;
          if (d < bd) { bd = d; best = n; }
        }
      }
    }
    return best;
  }

  // A* (tas binaire)
  const g = new Float32Array(count), came = new Int32Array(count), seen = new Uint32Array(count);
  let stamp = 0;
  function path(from, to, maxNodes = 250000) {
    const a = nearest(from), b = nearest(to);
    if (a < 0 || b < 0) return null;
    stamp++;
    const heap = [], hf = [];
    const push = (n, f) => { heap.push(n); hf.push(f); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= hf[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [hf[p], hf[i]] = [hf[i], hf[p]]; i = p; } };
    const pop = () => {
      const top = heap[0], lastN = heap.pop(), lastF = hf.pop();
      if (heap.length) {
        heap[0] = lastN; hf[0] = lastF; let i = 0;
        for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && hf[l] < hf[m]) m = l; if (r < heap.length && hf[r] < hf[m]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; [hf[m], hf[i]] = [hf[i], hf[m]]; i = m; }
      }
      return top;
    };
    const h = (n) => (Math.hypot(X[n] - X[b], Z[n] - Z[b]) + Math.abs(Y[n] - Y[b]) * 1.5) * 1.25;   // un peu glouton : plus rapide
    g[a] = 0; came[a] = -1; seen[a] = stamp; push(a, h(a));
    let expanded = 0;
    while (heap.length) {
      const n = pop();
      if (n === b) break;
      if (++expanded > maxNodes) return null;
      for (const m of adj[n]) {
        const cost = g[n] + Math.hypot(X[m] - X[n], Z[m] - Z[n], (Y[m] - Y[n]) * 1.5);
        if (seen[m] === stamp && cost >= g[m]) continue;
        seen[m] = stamp; g[m] = cost; came[m] = n; push(m, cost + h(m));
      }
    }
    if (seen[b] !== stamp) return null;
    const out = [];
    for (let n = b; n >= 0; n = came[n]) out.push(new THREE.Vector3(X[n], Y[n], Z[n]));
    out.reverse();
    return simplify(out);
  }
  // on retire les points alignés (même direction, même hauteur)
  function simplify(pts) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = out[out.length - 1], b = pts[i], c = pts[i + 1];
      const d1x = Math.sign(b.x - a.x), d1z = Math.sign(b.z - a.z), d2x = Math.sign(c.x - b.x), d2z = Math.sign(c.z - b.z);
      if (d1x === d2x && d1z === d2z && Math.abs(b.y - a.y) < 0.05 && Math.abs(c.y - b.y) < 0.05 && out.length > 0 && b.distanceTo(a) < 3) continue;
      out.push(b);
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  // un point praticable au hasard (option : autour de p dans un rayon)
  function randomPoint(rnd = Math.random, around = null, radius = 20) {
    for (let k = 0; k < 400; k++) {
      const n = Math.floor(rnd() * count);
      if (comp[n] !== main) continue;
      if (around && (Math.hypot(X[n] - around.x, Z[n] - around.z) > radius || Math.abs(Y[n] - around.y) > 4)) continue;
      return new THREE.Vector3(X[n], Y[n], Z[n]);
    }
    return null;
  }
  const reachable = (p) => nearest(p) >= 0;
  // ligne de vue entre deux points (murs, meubles)
  const ray = new THREE.Ray(), hit = new THREE.Vector3(), seenBox = new Set();
  function los(a, b) {
    ray.origin.copy(a); ray.direction.subVectors(b, a);
    const len = ray.direction.length(); if (len < 0.01) return true;
    ray.direction.multiplyScalar(1 / len);
    seenBox.clear();
    const steps = Math.ceil(len / (GS * 0.5));
    for (let k = 0; k <= steps; k++) {
      const x = a.x + (b.x - a.x) * (k / steps), z = a.z + (b.z - a.z) * (k / steps);
      const l = gridMap.get(Math.floor(x / GS) * 4099 + Math.floor(z / GS));
      if (!l) continue;
      for (const i of l) {
        if (seenBox.has(i)) continue; seenBox.add(i);
        const bx = boxes[i];
        if (bx.max.y < Math.min(a.y, b.y) - 0.05 || bx.min.y > Math.max(a.y, b.y) + 0.05) continue;
        if (ray.intersectBox(bx, hit) && hit.distanceTo(a) < len - 0.2) return false;
      }
    }
    return true;
  }

  const info = { nodes: count, ms: Math.round(performance.now() - t0), components: nComp, main: sizes[main] };
  return { path, nearest, randomPoint, reachable, los, info, point: (n) => new THREE.Vector3(X[n], Y[n], Z[n]), _debug: { comp, adj, main } };
}
