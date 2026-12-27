// Crochetage de la serrure de la cage : on cherche au toucher l'angle où le crochet soulève les goupilles.
// Q / D, flèches ou souris : pencher le crochet. Maintenir E, Espace ou le clic : forcer le barillet.
// Plus l'angle est bon, plus le barillet tourne avant de bloquer. Forcer contre un blocage : le crochet ripe (bruit entendu par l'exorciste).
// Même interface que puzzles.js ({ title, help, key, update, draw }) + dispose(). Réglages : rules.js → PRISON.lock.
const FONT = '"Courier New", monospace';

export function createLockGame({ held, rnd, stages, zone, strain, title, onMiss, onStage, onTurn }) {
  let a = 0, turn = 0, stress = 0, stage = 0, armed = false, jolt = 0, flash = 0, mouse = false, tick = 0;
  const pick = (from) => { let s; do s = (rnd() * 2 - 1) * 0.92; while (Math.abs(s - from) < 0.3); return s; };
  let sweet = pick(0);
  const move = (e) => { if (!forcing()) a = Math.max(-1, Math.min(1, a + (e.movementX || 0) * 0.0032)); };
  const down = (e) => { if (e.button === 0) mouse = true; }, up = () => { mouse = false; };
  addEventListener('mousemove', move); addEventListener('mousedown', down); addEventListener('mouseup', up); addEventListener('blur', up);
  const pressing = () => mouse || held.has('KeyE') || held.has('Space');
  const forcing = () => armed && pressing();
  const best = () => { const d = Math.abs(a - sweet); return d <= zone ? 1 : Math.max(0.06, 0.88 * (1 - (d - zone) / 0.5)); };
  return {
    title,
    help: '[Q] [D] ou souris : pencher le crochet · maintenir [E] : tourner. S’il bloque, relâchez et cherchez ailleurs',
    get state() { return { a, sweet, turn, stress, stage }; },   // tests
    aim(v) { a = v; },
    key() {},
    dispose() { removeEventListener('mousemove', move); removeEventListener('mousedown', down); removeEventListener('mouseup', up); removeEventListener('blur', up); },
    update(dt) {
      jolt = Math.max(0, jolt - dt * 3); flash = Math.max(0, flash - dt * 1.5);
      if (!pressing()) armed = true;          // la touche qui a ouvert le jeu doit d'abord être relâchée
      if (!forcing()) {
        const dir = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
        a = Math.max(-1, Math.min(1, a + dir * dt * (held.has('ShiftLeft') ? 0.25 : 0.75)));
        turn = Math.max(0, turn - dt * 3); stress = Math.max(0, stress - dt * 2);
        return;
      }
      const max = best();
      if (turn < max) {
        turn = Math.min(max, turn + dt * 1.5);
        if ((tick += dt) > 0.12) { tick = 0; onTurn?.(turn); }
      } else {
        turn = max;
        if ((stress += dt / strain) >= 1) { stress = 0; turn = 0; armed = false; jolt = 1; onMiss?.(); }
      }
      if (turn >= 1) {
        stage++; turn = 0; stress = 0; armed = false; flash = 1;
        if (stage >= stages) return 'ok';
        sweet = pick(sweet); onStage?.(stage);
      }
    },
    draw(g, W, H, t) {
      const cx = W / 2, cy = H / 2 + 34, R = 92, sh = stress > 0 ? Math.sin(t * 70) * 3 * stress : 0;
      const poly = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
      // la boîte de la serrure, rouillée et rivetée
      g.fillStyle = '#1a1310'; g.fillRect(cx - 150, cy - 112, 300, 224);
      g.fillStyle = '#2b1f18'; g.fillRect(cx - 144, cy - 106, 288, 212);
      for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(120,58,26,0.25)' : 'rgba(0,0,0,0.25)'; g.fillRect(cx - 140 + ((i * 83) % 270), cy - 100 + ((i * 47) % 196), 5 + (i * 7) % 16, 3 + (i % 4)); }
      for (const [x, y] of [[-130, -92], [130, -92], [-130, 92], [130, 92]]) { g.fillStyle = '#0c0806'; g.fillRect(cx + x - 7, cy + y - 7, 14, 14); g.fillStyle = '#6b5a48'; g.fillRect(cx + x - 5, cy + y - 6, 9, 9); }
      // le barillet tourne avec l'effort
      g.save(); g.translate(cx, cy);
      g.fillStyle = '#0a0706'; g.beginPath(); g.arc(0, 0, R + 6, 0, 7); g.fill();
      g.fillStyle = flash > 0 ? '#c8963c' : '#7d5f2c'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
      g.fillStyle = '#94743a'; g.beginPath(); g.arc(-4, -5, R - 9, 0, 7); g.fill();
      g.fillStyle = '#6c5226'; g.beginPath(); g.arc(0, 0, R - 20, 0, 7); g.fill();
      g.rotate(turn * Math.PI / 2 + sh * 0.006);
      g.strokeStyle = 'rgba(20,12,4,0.5)'; g.lineWidth = 2;
      for (let k = 0; k < 12; k++) { const q = k * Math.PI / 6; g.beginPath(); g.moveTo(Math.cos(q) * (R - 17), Math.sin(q) * (R - 17)); g.lineTo(Math.cos(q) * (R - 3), Math.sin(q) * (R - 3)); g.stroke(); }
      g.fillStyle = '#050303'; g.beginPath(); g.arc(0, -14, 17, 0, 7); g.fill(); poly([[-9, -8], [9, -8], [15, 44], [-15, 44]], '#050303');
      poly([[-4, 26], [4, 26], [7, 120], [-7, 120]], '#4a4f52');   // la clé de tension
      g.restore();
      // le crochet, tenu du bout des doigts
      g.save(); g.translate(cx + sh, cy - 12); g.rotate(a * 1.35 + jolt * 0.2 * Math.sin(t * 60));
      poly([[-3, 0], [3, 0], [4, -118], [-4, -118]], '#b9c0c2'); poly([[-3, 0], [3, 0], [9, 9], [1, 10]], '#dfe5e6'); poly([[-8, -112], [8, -112], [10, -168], [-10, -168]], '#5a1613');
      g.restore();
      // goupilles faites, effort sur le crochet
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `13px ${FONT}`;
      for (let k = 0; k < stages; k++) { g.fillStyle = k < stage ? '#e0a03c' : 'rgba(232,232,224,0.2)'; g.fillRect(22, cy - 30 + k * 22, 46, 12); }
      g.fillStyle = 'rgba(232,232,224,0.6)'; g.fillText('CRANS', 22, cy - 48);
      const x = W - 46; g.fillText('EFFORT', x - 32, cy - 78);
      g.fillStyle = 'rgba(232,232,224,0.14)'; g.fillRect(x, cy - 62, 12, 130);
      g.fillStyle = stress > 0.6 ? '#ff3a20' : '#d69a3a'; g.fillRect(x, cy + 68 - 130 * stress, 12, 130 * stress);
    },
  };
}
