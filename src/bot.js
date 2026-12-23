// Corps d'un personnage IA : même physique que le joueur (collisions, marches, escaliers),
// un modèle animé (characters.js) et un suiveur de chemin (nav.js).
import * as THREE from 'three';
import { Player } from './player.js';
import { loadCharacter } from './characters.js';
import { applyLook } from './cosmetics.js';

export class Bot {
  constructor({ world, nav, grid, scene, kind, look = null, pos, yaw = 0 }) {
    this.world = world; this.nav = nav; this.scene = scene; this.kind = kind;
    this.keys = new Set();
    this.input = { down: (c) => this.keys.has(c) };
    this.body = new Player(new THREE.PerspectiveCamera(), world, { grid });
    this.body.teleport(pos, yaw);
    this.path = null; this.wp = 0; this.goal = null; this.run = false;
    this.stuckT = 0; this.lastPos = this.body.pos.clone(); this.repaths = 0;
    this.model = null; this.visible = true; this.frozen = 0;
    this.lookAt = null;    // point que le personnage regarde quand il est arrêté
    loadCharacter(kind).then((c) => {
      if (!c) return;
      this.model = c;
      if (look) applyLook(c, look);
      c.root.visible = this.visible;
      scene.add(c.root);
    }).catch(() => {});
  }

  get pos() { return this.body.pos; }
  get yaw() { return this.body.yaw; }
  eye(out = new THREE.Vector3()) { return out.set(this.body.pos.x, this.body.pos.y + 1.6, this.body.pos.z); }
  forward(out = new THREE.Vector3()) { return out.set(-Math.sin(this.body.yaw), 0, -Math.cos(this.body.yaw)); }

  setVisible(v) { this.visible = v; if (this.model) this.model.root.visible = v; }
  teleport(p, yaw = this.body.yaw) { this.body.teleport(p, yaw); this.path = null; }

  // aller vers un point (renvoie false si aucun chemin)
  goTo(target, run = false) {
    const p = this.nav.path(this.body.pos, target);
    this.run = run; this.goal = target.clone();
    if (!p || p.length < 2) { this.path = null; return false; }
    this.path = p; this.wp = 1; this.stuckT = 0; this.repaths = 0;
    return true;
  }
  stop() { this.path = null; this.goal = null; }
  get arrived() { return !this.path; }
  distTo(p) { return Math.hypot(p.x - this.body.pos.x, p.z - this.body.pos.z) + Math.abs(p.y - this.body.pos.y) * 0.5; }

  // dt, t : temps ; speedMul : multiplicateur de vitesse (marche ou course)
  update(dt, t, speedMul = 1) {
    const b = this.body;
    this.keys.clear();
    if (this.frozen > 0) this.frozen -= dt;
    else if (this.path) {
      const w = this.path[this.wp];
      // raccourci : si le point suivant est en vue et au même niveau, on y va directement
      const nx = this.path[this.wp + 1];
      if (nx && Math.abs(nx.y - b.pos.y) < 0.3 && Math.abs(w.y - b.pos.y) < 0.3 && (this.skipT = (this.skipT || 0) - dt) <= 0) {
        this.skipT = 0.25;
        const e = new THREE.Vector3(b.pos.x, b.pos.y + 0.9, b.pos.z), f = new THREE.Vector3(nx.x, nx.y + 0.9, nx.z);
        if (this.nav.los(e, f) && this.nav.los(e.setY(b.pos.y + 0.4), f.setY(nx.y + 0.4))) this.wp++;
      }
      const tw = this.path[this.wp];
      const dx = tw.x - b.pos.x, dz = tw.z - b.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.4 && Math.abs(tw.y - b.pos.y) < 0.8) {
        this.wp++;
        if (this.wp >= this.path.length) this.path = null;
      } else {
        const want = Math.atan2(-dx, -dz);
        let dy = want - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        b.yaw += dy * Math.min(1, dt * 9);
        if (Math.abs(dy) < 1.2) { this.keys.add('KeyW'); if (this.run) this.keys.add('ShiftLeft'); }
        // coincé contre un obstacle : on recalcule le chemin, puis on force le passage
        this.stuckT += dt;
        if (this.stuckT > 0.8) {
          if (b.pos.distanceTo(this.lastPos) < 0.25) {
            this.repaths++;
            if (this.repaths > 3) { b.teleport(new THREE.Vector3(tw.x, tw.y + 0.05, tw.z)); this.repaths = 0; }
            else if (this.goal) { const n = this.repaths, g = this.goal, r = this.run; this.goTo(g, r); this.repaths = n; this.keys.add(Math.random() < 0.5 ? 'KeyA' : 'KeyD'); }
          }
          this.stuckT = 0; this.lastPos.copy(b.pos);
        }
      }
    } else if (this.lookAt) {
      const want = Math.atan2(-(this.lookAt.x - b.pos.x), -(this.lookAt.z - b.pos.z));
      let dy = want - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      b.yaw += dy * Math.min(1, dt * 5);
    }
    b.speedMul = speedMul;
    b.update(dt, this.input);
    if (this.model) {
      this.model.root.position.copy(b.pos);
      this.model.root.rotation.y = b.yaw + Math.PI;
      this.model.set({ mode: this.pose || 'stand', crouch: !!b.crouching, limp: !!this.injuries?.leg });
      this.model.update(t, dt, b.speed);
    }
  }

  dispose() { if (this.model) this.scene.remove(this.model.root); }
}
