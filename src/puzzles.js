// Petits casse-têtes des lieux (activities.js) : un peu de réflexion, jamais de calcul.
// Chaque casse-tête : { title, help, key(code) → 'ok' | 'fail' | undefined, update(dt), draw(g, W, H, t) }.
// Toutes les commandes sont au clavier : flèches ou Z Q S D, E, Espace.
// Une erreur = 'fail' : activities.js révèle alors le joueur à l'exorciste.

const DIR = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
const isE = (c) => c === 'KeyE';
const isSpace = (c) => c === 'Space' || c === 'Enter' || c === 'NumpadEnter';
const COL = { ink: '#e8e8e0', dim: 'rgba(232,232,224,0.35)', faint: 'rgba(232,232,224,0.12)', red: '#d63a24', blood: '#7a0a08', sel: '#ffcf70', wood: '#6a4a2c', dark: '#0c0909' };
const FONT = '"Courier New", monospace';

const de = (n) => (/^[AEIOUÉÈHaeiouéè]/.test(n) ? `d'${n}` : `de ${n}`);
function shuffle(rnd, a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
function text(g, s, x, y, size = 14, color = COL.ink, align = 'center') { g.font = `${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); }
function frame(g, x, y, w, h, color = COL.dim, lw = 1) { g.strokeStyle = color; g.lineWidth = lw; g.strokeRect(x + 0.5, y + 0.5, w, h); }
const move = (c, sel, n, wrap = true) => { const d = DIR[c]; if (!d) return sel; const v = sel + (d[0] || d[1]); return wrap ? (v + n) % n : Math.max(0, Math.min(n - 1, v)); };

// ================================================================= 1. les épitaphes (tombe fraîche) : déduction
function logic(rnd) {
  const names = shuffle(rnd, ['Agnès', 'Basile', 'Clément', 'Delphine', 'Eugène', 'Félicie', 'Gaston', 'Hortense']).slice(0, 4);
  let pos, clues;
  const perms = [];
  (function gen(p, rest) { if (!rest.length) { perms.push(p); return; } rest.forEach((r, i) => gen([...p, r], rest.filter((_, j) => j !== i))); })([], [0, 1, 2, 3]);
  const kinds = [
    (p, a, b) => p[a] < p[b] && { t: `${names[a]} repose quelque part à gauche ${de(names[b])}.`, f: (q) => q[a] < q[b] },
    (p, a, b) => Math.abs(p[a] - p[b]) === 1 && { t: `${names[a]} et ${names[b]} reposent côte à côte.`, f: (q) => Math.abs(q[a] - q[b]) === 1 },
    (p, a, b) => Math.abs(p[a] - p[b]) > 1 && { t: `${names[a]} et ${names[b]} ne sont pas voisins.`, f: (q) => Math.abs(q[a] - q[b]) > 1 },
    (p, a) => (p[a] === 0 || p[a] === 3) && { t: `${names[a]} est au bout de la rangée.`, f: (q) => q[a] === 0 || q[a] === 3 },
    (p, a) => p[a] > 0 && p[a] < 3 && { t: `${names[a]} n'est pas au bout de la rangée.`, f: (q) => q[a] > 0 && q[a] < 3 },
    (p, a) => a !== 0 && { t: `La tombe n° ${p[a] + 1} est celle ${de(names[a])}.`, f: (q) => q[a] === p[a] },
  ];
  for (let tries = 0; tries < 60; tries++) {
    pos = shuffle(rnd, [0, 1, 2, 3]);   // pos[nom] = place (0 = à gauche)
    clues = [];
    let cand = perms;
    for (let k = 0; k < 80 && new Set(cand.map((q) => q[0])).size > 1; k++) {
      const a = Math.floor(rnd() * 4), b = (a + 1 + Math.floor(rnd() * 3)) % 4;
      const c = pick(rnd, kinds)(pos, a, b);
      if (!c || clues.some((x) => x.t === c.t)) continue;
      const next = cand.filter(c.f);
      if (next.length < cand.length) { clues.push(c); cand = next; }
    }
    if (new Set(cand.map((q) => q[0])).size === 1 && clues.length >= 2 && clues.length <= 4) break;
  }
  let sel = 0;
  const unique = new Set(perms.filter((q) => clues.every((c) => c.f(q))).map((q) => q[0])).size === 1;
  return {
    _test: { unique, answer: pos[0] },
    title: 'LES ÉPITAPHES', help: `Le corps frais est celui ${de(names[0])}. Lisez les indices, choisissez la tombe (← →) et creusez (E). Une erreur : la pelle sonne contre la pierre.`,
    key(c) { if (DIR[c]) sel = move(c, sel, 4); if (isE(c) || isSpace(c)) return sel === pos[0] ? 'ok' : 'fail'; },
    update() {},
    draw(g, W, H) {
      clues.forEach((c, i) => text(g, `« ${c.t} »`, W / 2, 26 + i * 22, 14, COL.ink));
      for (let k = 0; k < 4; k++) {
        const x = W / 2 - 180 + k * 120, y = H - 140;
        g.fillStyle = k === sel ? '#4a4640' : '#2e2b27';
        g.beginPath(); g.moveTo(x - 32, y + 80); g.lineTo(x - 32, y + 10); g.arc(x, y + 10, 32, Math.PI, 0); g.lineTo(x + 32, y + 80); g.fill();
        frame(g, x - 32, y + 80, 64, 0);
        text(g, `n° ${k + 1}`, x, y + 22, 13, COL.dim);
        text(g, '?', x, y + 52, 26, k === sel ? COL.sel : COL.dim);
        g.fillStyle = '#2a1c10'; g.fillRect(x - 36, y + 82, 72, 10);
        if (k === sel) text(g, '▲', x, y + 108, 16, COL.sel);
      }
    },
  };
}

// ================================================================= 2. le cadenas à symboles (coffre de voiture) : déduction par essais
function mastermind(rnd) {
  const SYM = ['☩', '☽', '✶', '⚶', '♆'];
  const code = shuffle(rnd, [0, 1, 2, 3, 4]).slice(0, 3);
  const cur = [0, 0, 0], hist = [], MAX = 6;
  let sel = 0;
  return {
    title: 'LE CADENAS DU COFFRE', help: 'Trois roues, cinq symboles (chacun au plus une fois). ← → : roue · ↑ ↓ : symbole · E : essayer. ● bon symbole bien placé · ○ bon symbole mal placé. 6 essais avant que l’alarme se déclenche.',
    key(c) {
      if (c === 'ArrowLeft' || c === 'KeyA') sel = (sel + 2) % 3;
      if (c === 'ArrowRight' || c === 'KeyD') sel = (sel + 1) % 3;
      if (c === 'ArrowUp' || c === 'KeyW') cur[sel] = (cur[sel] + 1) % 5;
      if (c === 'ArrowDown' || c === 'KeyS') cur[sel] = (cur[sel] + 4) % 5;
      if (isE(c) || isSpace(c)) {
        const black = cur.filter((v, i) => v === code[i]).length;
        const common = cur.filter((v, i) => code.includes(v) && cur.indexOf(v) === i).length;
        hist.push({ g: cur.slice(), b: black, w: common - black });
        if (black === 3) return 'ok';
        if (hist.length >= MAX) return 'fail';
      }
    },
    update() {},
    draw(g, W) {
      for (let k = 0; k < 3; k++) {
        const x = W / 2 - 90 + k * 90, y = 70;
        frame(g, x - 32, y - 40, 64, 80, k === sel ? COL.sel : COL.dim, k === sel ? 2 : 1);
        text(g, SYM[(cur[k] + 4) % 5], x, y - 26, 14, COL.faint);
        text(g, SYM[cur[k]], x, y, 34, k === sel ? COL.sel : COL.ink);
        text(g, SYM[(cur[k] + 1) % 5], x, y + 26, 14, COL.faint);
      }
      hist.forEach((h, i) => {
        const y = 140 + i * 24;
        text(g, h.g.map((v) => SYM[v]).join('  '), W / 2 - 40, y, 18, COL.ink);
        text(g, '●'.repeat(h.b) + '○'.repeat(h.w) + '·'.repeat(3 - h.b - h.w), W / 2 + 70, y, 16, h.b ? COL.red : COL.ink);
      });
      text(g, `essais : ${'▮'.repeat(MAX - hist.length)}${'▯'.repeat(hist.length)}`, W / 2, 128 + MAX * 24, 13, COL.dim);
    },
  };
}

// ================================================================= 3. le ressort du piège (cabane) : tuyaux à tourner
const N = 1, E = 2, S = 4, Wd = 8;
const rot = (m) => ((m << 1) | (m >> 3)) & 15;
const OPP = { 1: 4, 2: 8, 4: 1, 8: 2 };
function pipes(rnd) {
  const GW = 5, GH = 3, start = 1;
  const sol = new Array(GW * GH).fill(0);
  let r = start, inDir = Wd;
  const path = [];
  for (let x = 0; x < GW; x++) {
    const r2 = Math.floor(rnd() * GH), step = r2 > r ? 1 : -1;
    while (true) {
      const out = r === r2 ? E : step > 0 ? S : N;
      sol[r * GW + x] = inDir | out; path.push(r * GW + x);
      if (r === r2) break;
      inDir = step > 0 ? N : S; r += step;
    }
    inDir = Wd;
  }
  const tiles = sol.map((m) => m || pick(rnd, [5, 10, 3, 6, 12, 9, 7, 11]));
  let need = 0;
  const cur = tiles.map((m, i) => {
    let v = m; const k = Math.floor(rnd() * 4);
    for (let j = 0; j < k; j++) v = rot(v);
    if (path.includes(i)) { let t = v, n = 0; while (t !== sol[i] && n < 4) { t = rot(t); n++; } need += n; }
    return v;
  });
  if (need < 3) { cur[path[0]] = rot(rot(cur[path[0]])); need += 2; }
  let left = need + 5, sel = 0;
  const flow = () => {
    const seen = new Set(), q = [];
    if (cur[start * GW] & Wd) { q.push(start * GW); seen.add(start * GW); }
    let done = false;
    while (q.length) {
      const i = q.shift(), x = i % GW, y = Math.floor(i / GW), m = cur[i];
      if (x === GW - 1 && (m & E)) done = true;
      for (const [d, dx, dy] of [[N, 0, -1], [E, 1, 0], [S, 0, 1], [Wd, -1, 0]]) {
        const nx = x + dx, ny = y + dy, j = ny * GW + nx;
        if (!(m & d) || nx < 0 || ny < 0 || nx >= GW || ny >= GH || seen.has(j) || !(cur[j] & OPP[d])) continue;
        seen.add(j); q.push(j);
      }
    }
    return { seen, done };
  };
  return {
    _test: { solvedAtStart: flow().done },
    title: 'LE RESSORT DU PIÈGE', help: 'Reliez le ressort (à gauche) au loquet (à droite) pour désarmer le piège. Flèches : choisir une pièce · E : la tourner. Trop de tours et le piège claque.',
    key(c) {
      if (DIR[c]) { const [dx, dy] = DIR[c]; const x = (sel % GW + dx + GW) % GW, y = (Math.floor(sel / GW) + dy + GH) % GH; sel = y * GW + x; }
      if (isE(c) || isSpace(c)) {
        cur[sel] = rot(cur[sel]); left--;
        if (flow().done) return 'ok';
        if (left <= 0) return 'fail';
      }
    },
    update() {},
    draw(g, W, H) {
      const T = 62, ox = W / 2 - (GW * T) / 2, oy = 40;
      const { seen } = flow();
      text(g, '⟿', ox - 24, oy + start * T + T / 2, 26, COL.red);
      text(g, '🔒', ox + GW * T + 22, oy + T * 1.5, 22, COL.ink);
      for (let i = 0; i < GW * GH; i++) {
        const x = ox + (i % GW) * T, y = oy + Math.floor(i / GW) * T, m = cur[i], cx = x + T / 2, cy = y + T / 2;
        g.fillStyle = '#16120f'; g.fillRect(x + 2, y + 2, T - 4, T - 4);
        g.strokeStyle = seen.has(i) ? COL.red : '#8a8478'; g.lineWidth = 9; g.lineCap = 'butt';
        g.beginPath();
        if (m & N) { g.moveTo(cx, cy); g.lineTo(cx, y + 2); }
        if (m & S) { g.moveTo(cx, cy); g.lineTo(cx, y + T - 2); }
        if (m & E) { g.moveTo(cx, cy); g.lineTo(x + T - 2, cy); }
        if (m & Wd) { g.moveTo(cx, cy); g.lineTo(x + 2, cy); }
        g.stroke();
        if (i === sel) frame(g, x + 1, y + 1, T - 3, T - 3, COL.sel, 2);
      }
      text(g, `tours restants : ${left}`, W / 2, H - 24, 14, left <= 2 ? COL.red : COL.dim);
    },
  };
}

// ================================================================= 4. les photos du campement : paires (mémoire)
function memory(rnd) {
  const SYM = ['☠', '✝', '☽', '⚶', '♆', '✶'];
  const cards = shuffle(rnd, [...SYM, ...SYM]).map((s) => ({ s, up: false, done: false }));
  let sel = 0, open = [], wait = 0, peek = 4.5, errors = 0;
  const MAX = 10;   // v0.9 : 4,5 s pour regarder (2,6 avant), 10 erreurs (7 avant)
  return {
    title: 'LES PHOTOS DU CAMPEMENT', help: 'Un éclair de lampe montre les photos, puis elles se retournent. Retrouvez les paires : flèches puis E. 10 erreurs et quelqu’un vous entend fouiller.',
    key(c) {
      if (peek > 0 || wait > 0) return;
      if (DIR[c]) { const [dx, dy] = DIR[c]; sel = ((Math.floor(sel / 4) + dy + 3) % 3) * 4 + ((sel % 4) + dx + 4) % 4; }
      if ((isE(c) || isSpace(c)) && !cards[sel].up && !cards[sel].done) {
        cards[sel].up = true; open.push(sel);
        if (open.length === 2) {
          const [a, b] = open;
          if (cards[a].s === cards[b].s) { cards[a].done = cards[b].done = true; open = []; if (cards.every((k) => k.done)) return 'ok'; }
          else { errors++; wait = 0.9; if (errors >= MAX) return 'fail'; }
        }
      }
    },
    update(dt) {
      if (peek > 0) peek -= dt;
      if (wait > 0 && (wait -= dt) <= 0) { for (const i of open) cards[i].up = false; open = []; }
    },
    draw(g, W, H) {
      for (let i = 0; i < 12; i++) {
        const x = W / 2 - 170 + (i % 4) * 88, y = 30 + Math.floor(i / 4) * 80, k = cards[i], show = k.up || k.done || peek > 0;
        g.fillStyle = show ? '#d8d0bc' : '#2a2420'; g.fillRect(x, y, 70, 66);
        if (show) text(g, k.s, x + 35, y + 34, 32, k.done ? '#6a6458' : '#2a0a06');
        if (i === sel && peek <= 0) frame(g, x - 2, y - 2, 73, 69, COL.sel, 2);
      }
      text(g, peek > 0 ? 'retenez…' : `erreurs : ${'✖'.repeat(errors)}${'·'.repeat(MAX - errors)}`, W / 2, H - 22, 14, errors >= MAX - 1 ? COL.red : COL.dim);
    },
  };
}

// ================================================================= 5. les cordes emmêlées (pendus) : suivre une corde des yeux
function ropes(rnd) {
  const n = 4, L = 7;
  const order = [[0, 1, 2, 3]];   // order[l][place] = n° de corde
  for (let l = 0; l < L; l++) {
    const o = order[l].slice();
    const i = Math.floor(rnd() * (n - 1));
    [o[i], o[i + 1]] = [o[i + 1], o[i]];
    if (rnd() < 0.4) { const j = (i + 2) % (n - 1); if (Math.abs(j - i) > 1) [o[j], o[j + 1]] = [o[j + 1], o[j]]; }
    order.push(o);
  }
  const bottom = order[L];
  const marked = Math.floor(rnd() * n);   // place du corps plein de viande (en bas)
  const answer = bottom[marked];          // n° de corde = nœud de départ (en haut)
  let sel = 0;
  return {
    title: 'LES CORDES EMMÊLÉES', help: 'Un seul corps est plein de viande (taché de sang). Suivez sa corde jusqu’au nœud du haut, choisissez le nœud (← →) et coupez (E). Le mauvais corps tombe avec fracas.',
    key(c) { if (DIR[c]) sel = move(c, sel, n); if (isE(c) || isSpace(c)) return sel === answer ? 'ok' : 'fail'; },
    update() {},
    draw(g, W, H) {
      const x0 = W / 2 - 150, dx = 100, y0 = 40, y1 = H - 80, dy = (y1 - y0) / L;
      g.strokeStyle = '#4a3a28'; g.lineWidth = 8; g.beginPath(); g.moveTo(x0 - 30, y0 - 12); g.lineTo(x0 + 3 * dx + 30, y0 - 12); g.stroke();
      g.strokeStyle = '#b8a888'; g.lineWidth = 3;
      for (let r = 0; r < n; r++) {
        g.beginPath();
        for (let l = 0; l < L; l++) {
          const a = order[l].indexOf(r), b = order[l + 1].indexOf(r);
          const xa = x0 + a * dx, xb = x0 + b * dx, ya = y0 + l * dy, yb = ya + dy;
          if (l === 0) g.moveTo(xa, ya);
          g.bezierCurveTo(xa, ya + dy * 0.5, xb, yb - dy * 0.5, xb, yb);
        }
        g.stroke();
      }
      for (let k = 0; k < n; k++) {
        const x = x0 + k * dx;
        text(g, '✕', x, y0 - 2, 16, k === sel ? COL.sel : COL.ink);
        if (k === sel) text(g, '▼', x, y0 - 28, 14, COL.sel);
        g.fillStyle = k === marked ? '#5a1a14' : '#9a9282'; g.fillRect(x - 12, y1 + 4, 24, 46);
        g.beginPath(); g.arc(x, y1 + 2, 9, 0, Math.PI * 2); g.fill();
        if (k === marked) { g.fillStyle = COL.blood; g.fillRect(x - 8, y1 + 50, 16, 6); }
      }
    },
  };
}

// ================================================================= 6. le tas de grumes (scierie) : dégager la caisse en faisant glisser les grumes
function rushhour(rnd) {
  const G = 6, EXIT = 2;
  const occ = (pcs, st) => { const o = new Int8Array(G * G).fill(-1); pcs.forEach((p, i) => { for (let k = 0; k < p.len; k++) { const x = p.h ? st[i] + k : p.c, y = p.h ? p.c : st[i] + k; o[y * G + x] = i; } }); return o; };
  const solve = (pcs, st0) => {
    const key = (s) => s.join(','), seen = new Map([[key(st0), 0]]), q = [st0];
    for (let qi = 0; qi < q.length && qi < 30000; qi++) {
      const st = q[qi], d = seen.get(key(st));
      if (st[0] === G - 2) return d;
      const o = occ(pcs, st);
      pcs.forEach((p, i) => {
        for (const s of [-1, 1]) {
          const v = st[i] + s, end = s > 0 ? v + p.len - 1 : v;
          if (v < 0 || v + p.len > G) continue;
          const cell = p.h ? o[p.c * G + end] : o[end * G + p.c];
          if (cell !== -1 && cell !== i) continue;
          const nx = st.slice(); nx[i] = v; const k = key(nx);
          if (!seen.has(k)) { seen.set(k, d + 1); q.push(nx); }
        }
      });
    }
    return -1;
  };
  let pcs, st, best = -1;
  for (let tries = 0; tries < 300 && !(best >= 6 && best <= 16); tries++) {
    pcs = [{ h: true, len: 2, c: EXIT }]; st = [Math.floor(rnd() * 2)];
    for (let k = 0; k < 40 && pcs.length < 9; k++) {
      const h = rnd() < 0.45, len = rnd() < 0.7 ? 2 : 3, c = Math.floor(rnd() * G), v = Math.floor(rnd() * (G - len + 1));
      if (h && c === EXIT) continue;
      const trial = [...pcs, { h, len, c }], tst = [...st, v];
      const o = new Int8Array(G * G).fill(-1); let ok = true;
      trial.forEach((p, i) => { for (let q = 0; q < p.len; q++) { const x = p.h ? tst[i] + q : p.c, y = p.h ? p.c : tst[i] + q; if (o[y * G + x] !== -1) ok = false; o[y * G + x] = i; } });
      if (ok) { pcs = trial; st = tst; }
    }
    best = solve(pcs, st);
  }
  let left = Math.max(best, 4) + 10, cx = 0, cy = EXIT, grab = -1;
  return {
    _test: { best },
    title: 'LE TAS DE GRUMES', help: 'Faites sortir la caisse de viande par la droite. Flèches : se déplacer · E : saisir / lâcher une grume, puis flèches pour la faire glisser. Trop de déplacements et le tas s’écroule.',
    key(c) {
      const d = DIR[c];
      if (isE(c) || isSpace(c)) { const o = occ(pcs, st); grab = grab >= 0 ? -1 : o[cy * G + cx]; return; }
      if (!d) return;
      if (grab < 0) { cx = Math.max(0, Math.min(G - 1, cx + d[0])); cy = Math.max(0, Math.min(G - 1, cy + d[1])); return; }
      const p = pcs[grab], s = p.h ? d[0] : d[1];
      if (!s) return;
      const v = st[grab] + s, end = s > 0 ? v + p.len - 1 : v;
      if (v < 0 || v + p.len > G) { if (grab === 0 && s > 0 && st[0] === G - 2) return 'ok'; return; }
      const o = occ(pcs, st), cell = p.h ? o[p.c * G + end] : o[end * G + p.c];
      if (cell !== -1 && cell !== grab) return;
      st[grab] = v; left--;
      if (p.h) cx += s; else cy += s;
      if (grab === 0 && st[0] === G - 2) return 'ok';
      if (left <= 0) return 'fail';
    },
    update() {},
    draw(g, W, H) {
      const T = 40, ox = W / 2 - (G * T) / 2, oy = 18;
      g.fillStyle = '#14100c'; g.fillRect(ox, oy, G * T, G * T);
      for (let i = 0; i <= G; i++) { g.fillStyle = COL.faint; g.fillRect(ox + i * T, oy, 1, G * T); g.fillRect(ox, oy + i * T, G * T, 1); }
      text(g, '➜', ox + G * T + 18, oy + EXIT * T + T / 2, 22, COL.red);
      pcs.forEach((p, i) => {
        const x = ox + (p.h ? st[i] : p.c) * T, y = oy + (p.h ? p.c : st[i]) * T, w = (p.h ? p.len : 1) * T, h = (p.h ? 1 : p.len) * T;
        g.fillStyle = i === 0 ? '#7a1a12' : '#5a4028'; g.fillRect(x + 3, y + 3, w - 6, h - 6);
        g.strokeStyle = i === 0 ? '#c84a30' : '#3a2814'; g.lineWidth = 2;
        for (let k = 1; k < 3; k++) { g.beginPath(); if (p.h) { g.moveTo(x + 6, y + (h * k) / 3); g.lineTo(x + w - 6, y + (h * k) / 3); } else { g.moveTo(x + (w * k) / 3, y + 6); g.lineTo(x + (w * k) / 3, y + h - 6); } g.stroke(); }
        if (i === 0) text(g, 'VIANDE', x + w / 2, y + h / 2, 11, COL.ink);
        if (i === grab) frame(g, x + 1, y + 1, w - 3, h - 3, COL.sel, 3);
      });
      frame(g, ox + cx * T + 1, oy + cy * T + 1, T - 3, T - 3, grab >= 0 ? COL.sel : COL.ink, 1);
      text(g, `déplacements restants : ${left}`, W / 2, H - 14, 13, left <= 3 ? COL.red : COL.dim);
    },
  };
}

// ================================================================= 7. le bonneteau (roulotte) : suivre des yeux la carte de viande
// Trois cartes : la viande est montrée, puis tout est retourné et mélangé. Trois manches, de plus en plus rapides.
function monte(rnd) {
  const ROUNDS = [{ swaps: 4, dur: 0.62 }, { swaps: 6, dur: 0.48 }, { swaps: 8, dur: 0.38 }], LIVES = 2;
  let round = 0, lives = LIVES, sel = 1, phase = 'show', T = 0, slot, meat, left, sw = null, last = '', chosen = -1, msg = '', out = null;
  const flip = [0, 0, 0];     // 1 = face visible
  const deal = () => { slot = [0, 1, 2]; meat = Math.floor(rnd() * 3); left = ROUNDS[round].swaps; phase = 'show'; T = 0; sw = null; chosen = -1; last = ''; msg = 'Repérez la carte de viande'; };
  deal();
  const nextSwap = () => {
    let pair; do pair = pick(rnd, ['01', '12', '02']); while (pair === last && rnd() < 0.7);
    last = pair; const [x, y] = [+pair[0], +pair[1]];
    sw = { a: slot.indexOf(x), b: slot.indexOf(y), k: 0 }; left--;
  };
  const choose = (place) => {
    if (phase !== 'pick') return;
    sel = place; chosen = slot.indexOf(place); phase = 'reveal'; T = 0;
    if (chosen === meat) msg = round + 1 >= ROUNDS.length ? 'Gagné : la porte s’ouvre' : 'Bien vu !';
    else { lives--; msg = lives > 0 ? 'Perdu ! Encore un essai' : 'Perdu'; }
  };
  const X = (p, W) => W / 2 + (p - 1) * 150;
  const ez = (k) => k * k * (3 - 2 * k);
  const card = (g, x, y, face, isMeat, on, t) => {
    const w = 96 * Math.max(0.04, Math.abs(Math.cos(face * Math.PI))), h = 136, front = face > 0.5;
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(-w / 2 + 5, -h / 2 + 8, w, h);
    g.fillStyle = front ? '#cfc4a6' : '#4a0d0b'; g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = on ? COL.sel : front ? '#7a6a48' : '#8a2a20'; g.lineWidth = on ? 4 : 2; g.strokeRect(-w / 2, -h / 2, w, h);
    g.scale(w / 96, 1);
    if (!front) {            // dos : un œil dans un losange
      g.strokeStyle = '#a8402e'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -48); g.lineTo(32, 0); g.lineTo(0, 48); g.lineTo(-32, 0); g.closePath(); g.stroke();
      g.beginPath(); g.ellipse(0, 0, 18, 9, 0, 0, Math.PI * 2); g.stroke(); g.fillStyle = '#a8402e'; g.beginPath(); g.arc(0, 0, 5, 0, Math.PI * 2); g.fill();
    } else if (isMeat) {     // la viande : un gigot qui palpite
      const k = 1 + Math.sin(t * 6) * 0.04; g.scale(k, k);
      g.fillStyle = '#e8e0cc'; g.fillRect(-5, 16, 10, 30); g.beginPath(); g.arc(-6, 47, 7, 0, 7); g.arc(6, 47, 7, 0, 7); g.fill();
      g.fillStyle = '#9a1c14'; g.beginPath(); g.ellipse(0, -10, 28, 34, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d05a48'; g.beginPath(); g.ellipse(-7, -18, 12, 16, 0.4, 0, Math.PI * 2); g.fill();
    } else {                 // une carte vide : une croix
      g.strokeStyle = '#3a3024'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, -36); g.lineTo(0, 36); g.moveTo(-20, -12); g.lineTo(20, -12); g.stroke();
    }
    g.restore();
  };
  return {
    title: 'LE BONNETEAU', help: 'Suivez la carte de viande des yeux. Quand tout s’arrête, choisissez-la : ← → puis [E], ou [1] [2] [3]. Deux erreurs et vous êtes repéré.',
    key(c) {
      if (phase !== 'pick') return;
      const n = /^(?:Digit|Numpad)([1-3])$/.exec(c);
      if (n) { choose(+n[1] - 1); return; }
      if (DIR[c]) sel = move(c, sel, 3);
      if (isE(c) || isSpace(c)) choose(sel);
    },
    update(dt) {
      T += dt;
      const up = (i) => (phase === 'show' && T > 0.25 && T < 1.75) || (phase === 'reveal' && (i === chosen || T > 0.55));
      for (let i = 0; i < 3; i++) flip[i] += Math.max(-dt * 5, Math.min(dt * 5, (up(i) ? 1 : 0) - flip[i]));
      if (phase === 'show' && T > 2.1) { phase = 'mix'; msg = 'Suivez-la…'; nextSwap(); }
      else if (phase === 'mix') {
        sw.k += dt / ROUNDS[round].dur;
        if (sw.k >= 1) {
          [slot[sw.a], slot[sw.b]] = [slot[sw.b], slot[sw.a]]; sw = null;
          if (left > 0) nextSwap(); else { phase = 'pick'; sel = 1; msg = 'Où est la viande ?'; }
        }
      } else if (phase === 'reveal' && T > 1.7) {
        if (chosen === meat) { if (++round >= ROUNDS.length) out = 'ok'; else deal(); }
        else if (lives <= 0) out = 'fail'; else deal();
      }
      return out;
    },
    draw(g, W, H, t) {
      g.fillStyle = '#17231a'; g.fillRect(20, 44, W - 40, 200); frame(g, 20, 44, W - 40, 200, '#3a4a34', 2);
      text(g, msg, W / 2, 22, 19, phase === 'reveal' && chosen !== meat ? COL.red : phase === 'pick' || phase === 'reveal' ? COL.sel : COL.ink);
      const order = [0, 1, 2]; if (sw) order.sort((p, q) => (p === sw.a ? 1 : p === sw.b ? -1 : 0) - (q === sw.a ? 1 : q === sw.b ? -1 : 0));
      for (const i of order) {
        let x = X(slot[i], W), y = 144;
        if (sw && (i === sw.a || i === sw.b)) {   // l'une passe devant, l'autre derrière
          const to = X(slot[i === sw.a ? sw.b : sw.a], W), k = ez(sw.k); x += (to - x) * k; y += Math.sin(k * Math.PI) * (i === sw.a ? 26 : -26);
        }
        const on = phase === 'pick' && slot[i] === sel;
        card(g, x, y - (on ? 8 + Math.sin(t * 5) * 2 : 0), flip[i], i === meat, on, t);
      }
      if (phase === 'pick') for (let p = 0; p < 3; p++) text(g, String(p + 1), X(p, W), 230, 15, p === sel ? COL.sel : COL.dim);
      text(g, `Manche ${Math.min(round + 1, ROUNDS.length)} / ${ROUNDS.length}`, 90, H - 26, 16, COL.ink);
      text(g, `Erreurs permises : ${Math.max(0, lives - 1)}`, W - 130, H - 26, 16, lives <= 1 ? COL.red : COL.ink);
    },
    get state() { return { phase, round, lives, good: slot[meat] }; },   // pour les tests (console)
  };
}

// ================================================================= 8. les crânes (charnier) : trouver l'intrus
function skulls(rnd) {
  const FEATS = ['eyes', 'crack', 'nose', 'tooth'];
  const VALS = { eyes: [0, 1, 2], crack: [0, 1, 2], nose: [0, 1], tooth: [0, 1, 2, 3] };
  const rounds = ['eyes', 'crack', 'tooth'].map((f) => {
    const base = Object.fromEntries(FEATS.map((k) => [k, pick(rnd, VALS[k])]));
    const odd = { ...base, [f]: pick(rnd, VALS[f].filter((v) => v !== base[f])) };
    return { base, odd, at: Math.floor(rnd() * 9) };
  });
  let r = 0, sel = 4;
  const skull = (g, x, y, s) => {
    g.fillStyle = '#cfc6b0';
    g.beginPath(); g.ellipse(x, y - 6, 26, 24, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(x - 16, y + 10, 32, 14);
    g.fillStyle = '#1a1410';
    for (const sx of [-10, 10]) {
      g.beginPath();
      if (s.eyes === 0) g.arc(x + sx, y - 6, 6, 0, Math.PI * 2);
      else if (s.eyes === 1) { g.moveTo(x + sx - 7, y - 10); g.lineTo(x + sx + 7, y - 10); g.lineTo(x + sx, y); }
      else g.ellipse(x + sx, y - 6, 8, 3, sx > 0 ? 0.3 : -0.3, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    if (s.nose === 0) { g.moveTo(x, y + 1); g.lineTo(x - 3, y + 7); g.lineTo(x + 3, y + 7); } else g.arc(x, y + 5, 3, 0, Math.PI * 2);
    g.fill();
    for (let k = 0; k < 4; k++) if (k !== s.tooth) g.fillRect(x - 13 + k * 7, y + 14, 4, 8);
    if (s.crack) { g.strokeStyle = '#1a1410'; g.lineWidth = 1.5; const d = s.crack === 1 ? -1 : 1; g.beginPath(); g.moveTo(x + d * 4, y - 29); g.lineTo(x + d * 10, y - 20); g.lineTo(x + d * 6, y - 15); g.lineTo(x + d * 14, y - 9); g.stroke(); }
  };
  return {
    title: 'LES CRÂNES DU CHARNIER', help: 'Un crâne n’est pas comme les autres : c’est sous lui qu’est la viande. Flèches puis E. Trois fois de suite. Une erreur et les os s’effondrent.',
    key(c) {
      if (DIR[c]) { const [dx, dy] = DIR[c]; sel = ((Math.floor(sel / 3) + dy + 3) % 3) * 3 + ((sel % 3) + dx + 3) % 3; }
      if (isE(c) || isSpace(c)) { if (sel !== rounds[r].at) return 'fail'; r++; sel = 4; if (r >= 3) return 'ok'; }
    },
    update() {},
    draw(g, W, H) {
      const R2 = rounds[r];
      for (let i = 0; i < 9; i++) {
        const x = W / 2 - 110 + (i % 3) * 110, y = 50 + Math.floor(i / 3) * 78;
        skull(g, x, y, i === R2.at ? R2.odd : R2.base);
        if (i === sel) frame(g, x - 40, y - 36, 80, 70, COL.sel, 2);
      }
      text(g, `crâne ${r + 1} / 3`, W / 2, H - 16, 13, COL.dim);
    },
  };
}

// ================================================================= 9. le miroir de l'autel (bougies) : reproduire un reflet
function mirror(rnd) {
  const C2 = 4;
  let target;
  do { target = Array.from({ length: 8 }, () => rnd() < 0.45); } while (target.filter(Boolean).length < 3 || target.every((v, i) => v === target[Math.floor(i / C2) * C2 + (C2 - 1 - (i % C2))]));
  const cur = new Array(8).fill(false);
  let sel = 0;
  const candles = (g, ox, oy, arr, s, label) => {
    text(g, label, ox + 1.5 * 46, oy - 22, 12, COL.dim);
    for (let i = 0; i < 8; i++) {
      const x = ox + (i % C2) * 46, y = oy + Math.floor(i / C2) * 70;
      g.fillStyle = '#d8ccb0'; g.fillRect(x - 6, y + 10, 12, 36);
      if (arr[i]) { g.fillStyle = '#ffb040'; g.beginPath(); g.ellipse(x, y + 2, 5, 9, 0, 0, Math.PI * 2); g.fill(); }
      if (i === s) frame(g, x - 16, y - 12, 32, 64, COL.sel, 2);
    }
  };
  return {
    title: "LE MIROIR DE L'AUTEL", help: "Le miroir montre les bougies que l'autel réclame… mais un miroir inverse la gauche et la droite. Allumez/éteignez (flèches, E) puis offrez (ESPACE). Une mauvaise offrande éteint tout dans un hurlement.",
    key(c) {
      if (DIR[c]) { const [dx, dy] = DIR[c]; sel = ((Math.floor(sel / C2) + dy + 2) % 2) * C2 + ((sel % C2) + dx + C2) % C2; }
      if (isE(c)) cur[sel] = !cur[sel];
      if (isSpace(c)) return cur.every((v, i) => v === target[i]) ? 'ok' : 'fail';
    },
    update() {},
    draw(g, W) {
      const mirrored = target.map((_, i) => target[Math.floor(i / C2) * C2 + (C2 - 1 - (i % C2))]);
      g.fillStyle = '#1a2026'; g.fillRect(W / 2 + 30, 26, 200, 170); frame(g, W / 2 + 30, 26, 200, 170, '#8a7a50', 3);
      candles(g, W / 2 + 62, 60, mirrored, -1, 'LE MIROIR');
      candles(g, W / 2 - 220, 60, cur, sel, "L'AUTEL (vous)");
    },
  };
}

// ================================================================= 10. le portrait (cimetière des bêtes) : taquin
function sliding(rnd) {
  const tiles = [0, 1, 2, 3, 4, 5, 6, 7, 8];   // 8 = case vide
  let blank = 8, last = -1;
  const nb = (b) => [b - 3, b + 3, b % 3 ? b - 1 : -1, b % 3 < 2 ? b + 1 : -1].filter((v) => v >= 0 && v < 9);
  for (let k = 0; k < 18 || tiles.every((v, i) => v === i); k++) {
    const opts = nb(blank).filter((v) => v !== last);
    const j = pick(rnd, opts);
    [tiles[blank], tiles[j]] = [tiles[j], tiles[blank]]; last = blank; blank = j;
  }
  let left = 50;
  const img = document.createElement('canvas'); img.width = img.height = 210;
  {
    const q = img.getContext('2d');
    const gr = q.createLinearGradient(0, 0, 0, 210); gr.addColorStop(0, '#5a2018'); gr.addColorStop(1, '#141820');
    q.fillStyle = gr; q.fillRect(0, 0, 210, 210);
    q.fillStyle = '#cfc6b0'; q.beginPath(); q.ellipse(105, 110, 46, 40, 0, 0, Math.PI * 2); q.fill();
    q.beginPath(); q.ellipse(66, 70, 16, 30, -0.5, 0, Math.PI * 2); q.ellipse(144, 70, 16, 30, 0.5, 0, Math.PI * 2); q.fill();
    q.fillStyle = '#1a1410'; q.beginPath(); q.arc(88, 102, 8, 0, Math.PI * 2); q.arc(122, 102, 8, 0, Math.PI * 2); q.fill();
    q.beginPath(); q.ellipse(105, 130, 12, 8, 0, 0, Math.PI * 2); q.fill();
    q.fillStyle = '#e8e0c8'; q.font = '20px serif'; q.textAlign = 'center'; q.fillText('✝ FIDÈLE ✝', 105, 190);
    q.fillStyle = '#ffcf70'; q.beginPath(); q.arc(178, 32, 14, 0, Math.PI * 2); q.fill(); q.fillStyle = '#5a2018'; q.beginPath(); q.arc(184, 28, 12, 0, Math.PI * 2); q.fill();
  }
  return {
    title: 'LE PORTRAIT SUR LE CERCUEIL', help: 'Remettez le portrait du chien dans l’ordre pour faire céder le couvercle. Les flèches font glisser une pièce dans le trou. Trop de glissements et les clous grincent.',
    key(c) {
      const d = DIR[c]; if (!d) return;
      const bx = blank % 3, by = Math.floor(blank / 3), sx = bx - d[0], sy = by - d[1];   // la pièce qui glisse vers le trou
      if (sx < 0 || sy < 0 || sx > 2 || sy > 2) return;
      const j = sy * 3 + sx;
      [tiles[blank], tiles[j]] = [tiles[j], tiles[blank]]; blank = j; left--;
      if (tiles.every((v, i) => v === i)) return 'ok';
      if (left <= 0) return 'fail';
    },
    update() {},
    draw(g, W, H) {
      const T = 70, ox = W / 2 - 230, oy = 22;
      for (let i = 0; i < 9; i++) {
        const v = tiles[i], x = ox + (i % 3) * T, y = oy + Math.floor(i / 3) * T;
        if (v === 8) { g.fillStyle = '#060404'; g.fillRect(x, y, T - 2, T - 2); continue; }
        g.drawImage(img, (v % 3) * 70, Math.floor(v / 3) * 70, 70, 70, x, y, T - 2, T - 2);
      }
      text(g, 'MODÈLE', W / 2 + 130, oy + 4, 12, COL.dim);
      g.globalAlpha = 0.85; g.drawImage(img, W / 2 + 60, oy + 16, 140, 140); g.globalAlpha = 1;
      text(g, `glissements restants : ${left}`, W / 2, H - 18, 13, left <= 5 ? COL.red : COL.dim);
    },
  };
}

// ================================================================= 11. les barreaux pourris (mirador) : mémoire
function ladder(rnd) {
  const n = 7, rotten = Array.from({ length: n }, () => (rnd() < 0.5 ? 0 : 1));
  let step = 0, peek = 5;   // v0.9 : 5 s pour retenir (3,2 avant)
  return {
    title: 'LES BARREAUX POURRIS', help: 'Retenez les moitiés de barreaux pourries (en rouge), puis montez : [Q] pied gauche, [D] pied droit, barreau après barreau. Un mauvais pied et le bois casse.',
    key(c) {
      if (peek > 0) return;
      const side = c === 'KeyA' || c === 'ArrowLeft' ? 0 : c === 'KeyD' || c === 'ArrowRight' ? 1 : -1;
      if (side < 0) return;
      if (side === rotten[step]) return 'fail';
      step++; if (step >= n) return 'ok';
    },
    update(dt) { if (peek > 0) peek -= dt; },
    draw(g, W, H) {
      const x = W / 2, yb = H - 40, dy = 30;
      g.fillStyle = '#4a3a28'; g.fillRect(x - 64, 20, 8, yb - 10); g.fillRect(x + 56, 20, 8, yb - 10);
      for (let i = 0; i < n; i++) {
        const y = yb - i * dy;
        for (const s of [0, 1]) {
          const bad = peek > 0 && rotten[i] === s, passed = i < step;
          g.fillStyle = bad ? '#8a1a10' : passed ? '#3a2c1c' : '#7a6248';
          g.fillRect(s ? x : x - 56, y - 4, 56, 8);
        }
        if (i === step && peek <= 0) text(g, '◆', x - 80, y, 12, COL.sel);
      }
      text(g, peek > 0 ? `retenez… ${peek.toFixed(1)} s` : `barreau ${step + 1} / ${n}`, W / 2 + 160, 40, 14, COL.dim);
    },
  };
}

// ================================================================= 12. le vitrail brisé (chapelle en ruine) : remettre les morceaux à l'endroit
function stained(rnd) {
  const rotq = Array.from({ length: 9 }, () => Math.floor(rnd() * 4));
  while (rotq.filter(Boolean).length < 5) rotq[Math.floor(rnd() * 9)] = 1 + Math.floor(rnd() * 3);
  const img = document.createElement('canvas'); img.width = img.height = 210;
  {
    const q = img.getContext('2d');
    const gr = q.createLinearGradient(0, 0, 0, 210); gr.addColorStop(0, '#8a1a14'); gr.addColorStop(0.55, '#3a2050'); gr.addColorStop(1, '#14304a');
    q.fillStyle = gr; q.fillRect(0, 0, 210, 210);
    q.fillStyle = '#e8d890'; q.fillRect(98, 20, 14, 150); q.fillRect(60, 120, 90, 14);   // croix renversée
    q.beginPath(); q.arc(60, 50, 26, 0, Math.PI * 2); q.fill(); q.fillStyle = '#8a1a14'; q.beginPath(); q.arc(70, 44, 24, 0, Math.PI * 2); q.fill();
    q.strokeStyle = '#0a0808'; q.lineWidth = 3; for (let k = 0; k <= 3; k++) { q.beginPath(); q.moveTo(k * 70, 0); q.lineTo(k * 70, 210); q.moveTo(0, k * 70); q.lineTo(210, k * 70); q.stroke(); }
    q.fillStyle = '#e8d890'; q.beginPath(); q.moveTo(150, 190); q.lineTo(195, 160); q.lineTo(195, 195); q.fill();
    // v0.9 : chaque morceau a un repère (un petit vitrail en ogive, pointe en haut) : aucun morceau n'est ambigu
    q.fillStyle = 'rgba(255, 230, 150, 0.75)';
    for (let k = 0; k < 9; k++) { const cx = (k % 3) * 70 + 12, cy = Math.floor(k / 3) * 70 + 8; q.beginPath(); q.moveTo(cx, cy); q.lineTo(cx + 6, cy + 9); q.lineTo(cx + 6, cy + 16); q.lineTo(cx - 6, cy + 16); q.lineTo(cx - 6, cy + 9); q.closePath(); q.fill(); }
  }
  let sel = 4;
  return {
    title: 'LE VITRAIL BRISÉ', help: 'Remettez chaque morceau du vitrail à l’endroit (flèches, E pour tourner), puis récitez la prière (ESPACE). Une prière sur un vitrail faux fait sonner la cloche.',
    key(c) {
      if (DIR[c]) { const [dx, dy] = DIR[c]; sel = ((Math.floor(sel / 3) + dy + 3) % 3) * 3 + ((sel % 3) + dx + 3) % 3; }
      if (isE(c)) rotq[sel] = (rotq[sel] + 1) % 4;
      if (isSpace(c)) return rotq.every((v) => v === 0) ? 'ok' : 'fail';
    },
    update() {},
    draw(g, W) {
      const T = 72, ox = W / 2 - (3 * T) / 2, oy = 20;
      for (let i = 0; i < 9; i++) {
        const x = ox + (i % 3) * T, y = oy + Math.floor(i / 3) * T;
        g.save(); g.translate(x + T / 2, y + T / 2); g.rotate((rotq[i] * Math.PI) / 2);
        g.drawImage(img, (i % 3) * 70, Math.floor(i / 3) * 70, 70, 70, -T / 2 + 1, -T / 2 + 1, T - 2, T - 2);
        g.restore();
        if (i === sel) frame(g, x, y, T - 1, T - 1, COL.sel, 2);
      }
    },
  };
}

export const PUZZLES = { logic, mastermind, pipes, memory, ropes, rushhour, monte, skulls, mirror, sliding, ladder, stained };
export function createPuzzle(kind, rnd) { return (PUZZLES[kind] || logic)(rnd); }
