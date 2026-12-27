// Déplacement à la première personne : marche, course, accroupi, marches d'escalier, collisions.
import * as THREE from 'three';

const R = 0.28;            // rayon du joueur
const STEP = 0.36;         // hauteur de marche franchissable
const STAND_H = 1.7, CROUCH_H = 1.05;
const STAND_EYE = 1.58, CROUCH_EYE = 0.95;
export const SPEED = { walk: 2.4, run: 4.2, crouch: 1.2 };
const GRAVITY = 20;
export const JUMP = 5.8;    // vitesse de saut (≈ 0,84 m)
const CLIMB = { min: 0.45, max: 1.55 };   // hauteur des obstacles qu'on escalade (Espace face à une caisse, un muret, une table…)
const EPS = 1e-4;

// Grille de recherche : on ne teste que les obstacles proches du joueur
class CollisionGrid {
  constructor(boxes, size = 4) {
    this.size = size; this.cells = new Map(); this.boxes = boxes;
    this.stamp = new Uint32Array(boxes.length); this.tick = 0;
    boxes.forEach((b, i) => {
      for (let x = Math.floor(b.min.x / size); x <= Math.floor(b.max.x / size); x++) {
        for (let z = Math.floor(b.min.z / size); z <= Math.floor(b.max.z / size); z++) {
          const k = x * 100003 + z;
          let list = this.cells.get(k);
          if (!list) { list = []; this.cells.set(k, list); }
          list.push(i);
        }
      }
    });
    this.out = [];
    this.dyn = new Set();   // obstacles qui apparaissent en jeu (volets tombés : pallets.js)
  }
  query(box) {
    const s = this.size, out = this.out;
    out.length = 0; this.tick++;
    for (let x = Math.floor((box.min.x - 0.5) / s); x <= Math.floor((box.max.x + 0.5) / s); x++) {
      for (let z = Math.floor((box.min.z - 0.5) / s); z <= Math.floor((box.max.z + 0.5) / s); z++) {
        const list = this.cells.get(x * 100003 + z);
        if (!list) continue;
        for (const i of list) if (this.stamp[i] !== this.tick) { this.stamp[i] = this.tick; if (!this.boxes[i].off) out.push(this.boxes[i]); }   // off : vitre brisée
      }
    }
    for (const b of this.dyn) if (b.max.x > box.min.x - 0.5 && b.min.x < box.max.x + 0.5 && b.max.z > box.min.z - 0.5 && b.min.z < box.max.z + 0.5) out.push(b);
    return out;
  }
}

export class Player {
  // opts.grid : grille de collisions partagée (personnages IA)
  constructor(camera, world, opts = {}) {
    this.camera = camera;
    this.grid = opts.grid || new CollisionGrid(world.colliders);
    this.pos = world.spawn.pos.clone();
    this.spawnPos = world.spawn.pos.clone();
    this.yaw = world.spawn.yaw;
    this.pitch = 0;
    this.vel = new THREE.Vector2();
    this.vy = 0;
    this.grounded = true;
    this.crouching = false;
    this.height = STAND_H;
    this.eye = STAND_EYE;
    this.camY = this.pos.y + this.eye;
    this.bob = 0;
    this.stride = 0;
    this.speed = 0;
    this.speedMul = 1;      // ralenti quand on porte un gros morceau
    this.canRun = true;     // plus de sprint après le sacrifice d'une jambe
    this.prone = false;     // à terre (multijoueur) : caméra au ras du sol
    this.canJump = true;    // l'exorciste ne saute pas avec un corps sur l'épaule
    this.slim = true;       // passe accroupi au-dessus d'un obstacle (pas l'exorciste : les fenêtres lui restent fermées)
    this.move = null;       // geste en cours : escalade, passage de fenêtre (startMove)
    this.air = 0;           // temps passé en l'air
    this.wade = 0;          // profondeur d'eau sous les pieds (étang : activities.js)
    this.sink = 0;          // enfoncement lissé dans l'eau
    this.kick = 0;          // secousse de caméra (saut, réception)
    this.onJump = null; this.onClimb = null;
    this.running = false;
    this.stamina = 1;       // endurance (rules.js → STAMINA) : seulement quand staminaCfg est donné (la secte)
    this.staminaCfg = null;
    this.staminaFree = false;   // adrénaline : la course ne fatigue pas
    this.tired = false; this.restT = 0;
    this.onStep = null;     // callback(bruit de pas)
    this.onLand = null;     // callback(atterrissage, force)
    this.mode = 'normal';   // normal | fly (vol avec collisions) | noclip (traverse tout)
    this.flySpeed = 8;
    this.fallStart = this.pos.y;
    this.box = new THREE.Box3();
    camera.rotation.order = 'YXZ';
    this.applyCamera(0);
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy));
  }

  setBox(pos, h) {
    this.box.min.set(pos.x - R, pos.y, pos.z - R);
    this.box.max.set(pos.x + R, pos.y + h, pos.z + R);
    return this.box;
  }

  overlaps(c) {
    const b = this.box;
    return b.min.x < c.max.x - EPS && b.max.x > c.min.x + EPS
      && b.min.y < c.max.y - EPS && b.max.y > c.min.y + EPS
      && b.min.z < c.max.z - EPS && b.max.z > c.min.z + EPS;
  }

  freeAt(pos, h) {
    this.setBox(pos, h);
    for (const c of this.grid.query(this.box)) if (this.overlaps(c)) return false;
    return true;
  }

  moveAxis(axis, delta) {
    if (!delta) return;
    this.pos[axis] += delta;
    for (let pass = 0; pass < 4; pass++) {
      this.setBox(this.pos, this.height);
      let hit = null;
      for (const c of this.grid.query(this.box)) if (this.overlaps(c)) { hit = c; break; }
      if (!hit) return;
      // marche d'escalier ou petit rebord : on monte dessus
      const rise = hit.max.y - this.pos.y;
      if (this.grounded && rise > 0 && rise <= STEP) {
        const up = this.pos.clone(); up.y = hit.max.y + EPS;
        if (this.freeAt(up, this.height)) { this.pos.y = up.y; continue; }
      }
      // sinon on est bloqué contre l'obstacle
      this.pos[axis] = delta > 0 ? hit.min[axis] - R - EPS * 2 : hit.max[axis] + R + EPS * 2;
    }
  }

  update(dt, input) {
    if (this.mode !== 'normal') { this.move = null; this.updateFly(dt, input); return; }
    this.sink += (this.wade - this.sink) * Math.min(1, dt * 7);
    if (this.move) { this.updateMove(dt); this.jumpHeld = input.down('Space'); return; }
    // ---- accroupi (il faut de la place pour se relever)
    const wantCrouch = input.down('ControlLeft') || input.down('KeyC');
    if (wantCrouch && !this.crouching) { this.crouching = true; this.height = CROUCH_H; }
    if (!wantCrouch && this.crouching && this.freeAt(this.pos, STAND_H)) {
      this.crouching = false; this.height = STAND_H;
    }

    // ---- direction voulue (touches physiques : ZQSD en AZERTY, WASD en QWERTY)
    let fx = 0, fz = 0;
    if (input.down('KeyW') || input.down('ArrowUp')) fz -= 1;
    if (input.down('KeyS') || input.down('ArrowDown')) fz += 1;
    if (input.down('KeyA') || input.down('ArrowLeft')) fx -= 1;
    if (input.down('KeyD') || input.down('ArrowRight')) fx += 1;
    const len = Math.hypot(fx, fz);
    this.running = this.canRun && !this.tired && !this.crouching && fz < 0 && (input.down('ShiftLeft') || input.down('ShiftRight'));
    const S = this.staminaCfg;
    if (S) {
      if (this.running && len > 0 && !this.staminaFree) { this.stamina = Math.max(0, this.stamina - dt / S.run); this.restT = S.delay; if (this.stamina <= 0) { this.tired = true; this.running = false; } }
      else if ((this.restT -= dt) <= 0) this.stamina = Math.min(1, this.stamina + dt / S.regen);
      if (this.tired && this.stamina >= S.minToRun) this.tired = false;
    }
    const speed = (this.crouching ? SPEED.crouch : this.running ? SPEED.run : SPEED.walk) * this.speedMul * (1 - 0.55 * Math.min(1, this.sink / 0.6));
    let tx = 0, tz = 0;
    if (len > 0) {
      fx /= len; fz /= len;
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      tx = (fx * c + fz * s) * speed;
      tz = (-fx * s + fz * c) * speed;
    }
    const k = Math.min(1, dt * (len > 0 ? 10 : 12));
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.y += (tz - this.vel.y) * k;

    // ---- déplacement horizontal
    const ox = this.pos.x, oz = this.pos.z;
    this.moveAxis('x', this.vel.x * dt);
    this.moveAxis('z', this.vel.y * dt);
    const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz);
    this.speed = moved / Math.max(dt, 1e-5);

    // ---- vertical : on colle au sol (descente des marches) ou on tombe
    if (this.grounded) {
      this.setBox(this.pos, this.height);
      let floor = -Infinity;
      for (const c of this.grid.query(this.box)) {
        if (c.max.x <= this.box.min.x || c.min.x >= this.box.max.x) continue;
        if (c.max.z <= this.box.min.z || c.min.z >= this.box.max.z) continue;
        if (c.max.y <= this.pos.y + 0.01 && c.max.y >= this.pos.y - STEP) floor = Math.max(floor, c.max.y);
      }
      if (floor > -Infinity) { this.pos.y = floor; this.vy = 0; } else { this.grounded = false; this.fallStart = this.pos.y; }
    }
    // ---- saut
    const press = input.down('Space') && !this.jumpHeld;
    this.jumpHeld = input.down('Space');
    if (press && this.canJump && this.speedMul > 0 && !this.prone && this.sink < 0.45) {
      if (this.air < 0.45 && this.tryClimb()) return;
      if (this.grounded && !this.crouching && this.freeAt(this.pos.clone().setY(this.pos.y + 0.3), this.height)) {
        this.vy = JUMP; this.grounded = false; this.fallStart = this.pos.y; this.kick = -0.5; this.onJump?.();
      }
    }
    if (!this.grounded) {
      this.vy -= GRAVITY * dt;
      this.pos.y += this.vy * dt;
      this.setBox(this.pos, this.height);
      for (const c of this.grid.query(this.box)) {
        if (!this.overlaps(c)) continue;
        if (this.vy <= 0) {
          this.pos.y = c.max.y; this.vy = 0; this.grounded = true;
          const drop = this.fallStart - this.pos.y;
          this.kick = Math.max(this.kick, Math.min(1, 0.45 + drop * 0.5));
          if (drop > -0.2) this.onLand?.(Math.min(1, 0.35 + drop * 0.4));
          if (drop > 0.5) this.onFall?.(drop);   // chute (v0.8) : jambe cassée au-delà de rules FALL.leg
        }
        else { this.pos.y = c.min.y - this.height - EPS; this.vy = 0; }
        this.setBox(this.pos, this.height);
      }
      if (this.pos.y < -20) { this.pos.copy(this.spawnPos); this.vy = 0; }
    }

    this.air = this.grounded ? 0 : this.air + dt;

    // ---- pas
    if (this.grounded && this.speed > 0.3) {
      this.stride += moved;
      const strideLen = this.running ? 1.05 : this.crouching ? 0.6 : 0.78;
      if (this.stride >= strideLen) {
        this.stride = 0;
        this.onStep?.(this.running ? 1 : this.crouching ? 0.25 : 0.6);
      }
    }
    this.applyCamera(dt);
  }

  // Ce que les autres voient de nous : saut, escalade, passage de fenêtre
  get anim() { return this.move ? this.move.kind : this.air > 0.06 && this.mode === 'normal' ? 'jump' : null; }

  // Geste imposé d'un point à un autre (les touches sont ignorées jusqu'au bout)
  startMove({ to, dur, kind, arc = 0, eye = STAND_EYE, crouch = false }, onDone) {
    this.move = { from: this.pos.clone(), to: to.clone(), t: 0, dur, kind, arc, eye, crouch, onDone };
    this.vel.set(0, 0); this.vy = 0; this.speed = 0; this.running = false;
  }

  updateMove(dt) {
    const m = this.move;
    m.t += dt;
    const k = Math.min(1, m.t / m.dur), ez = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
    // escalade : on se hisse d'abord, on avance ensuite ; fenêtre : une enjambée
    const f = m.kind === 'climb' ? ez((k - 0.4) / 0.6) : ez(k), h = m.kind === 'climb' ? ez(k / 0.7) : ez(k);
    this.pos.set(m.from.x + (m.to.x - m.from.x) * f, m.from.y + (m.to.y - m.from.y) * h + Math.sin(k * Math.PI) * m.arc, m.from.z + (m.to.z - m.from.z) * f);
    m.k = k;
    if (k >= 1) {
      this.move = null; this.pos.copy(m.to); this.fallStart = this.pos.y; this.grounded = false; this.air = 0; this.kick = 0.4;
      this.crouching = m.crouch; this.height = m.crouch ? CROUCH_H : STAND_H;
      m.onDone?.();
    }
    this.applyCamera(dt);
  }

  // Espace face à un obstacle : le plus haut dessus accessible devant soi, sinon on saute normalement
  tryClimb() {
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), y0 = this.pos.y;
    for (const d of [0.42, 0.55, 0.7]) {
      const px = this.pos.x + fx * d, pz = this.pos.z + fz * d;
      this.box.min.set(px - 0.04, y0 + 0.1, pz - 0.04); this.box.max.set(px + 0.04, y0 + CLIMB.max, pz + 0.04);
      const limit = (this.grounded ? y0 : Math.min(y0, this.fallStart)) + CLIMB.max;   // un saut n'allonge pas les bras
      let top = -Infinity;
      for (const c of this.grid.query(this.box)) if (!c.noClimb && this.overlaps(c)) top = Math.max(top, c.max.y);
      const rise = top - y0;
      if (rise < CLIMB.min || top > limit) continue;
      if (!this.freeAt(this.pos.clone().setY(top + EPS), CROUCH_H)) continue;     // plafond trop bas au-dessus de nous
      for (const e of [0.3, 0.15, 0]) {
        const to = new THREE.Vector3(px + fx * e, top + EPS * 2, pz + fz * e);
        this.box.min.set(to.x - 0.1, top - 0.2, to.z - 0.1); this.box.max.set(to.x + 0.1, top, to.z + 0.1);
        let held = false;
        for (const c of this.grid.query(this.box)) if (this.overlaps(c)) { held = true; break; }
        if (!held) continue;
        const stand = this.freeAt(to, STAND_H);
        if (!stand && !(this.slim && this.freeAt(to, CROUCH_H))) continue;
        this.startMove({ to, dur: 0.5 + rise * 0.3, kind: 'climb', crouch: !stand, eye: stand ? 1.15 : CROUCH_EYE });
        this.onClimb?.(rise);
        return true;
      }
    }
    return false;
  }

  // Mode dieu : vol libre dans la direction du regard (Espace monte, Ctrl descend, Maj accélère)
  updateFly(dt, input) {
    let fx = 0, fz = 0, fy = 0;
    if (input.down('KeyW') || input.down('ArrowUp')) fz -= 1;
    if (input.down('KeyS') || input.down('ArrowDown')) fz += 1;
    if (input.down('KeyA') || input.down('ArrowLeft')) fx -= 1;
    if (input.down('KeyD') || input.down('ArrowRight')) fx += 1;
    if (input.down('Space')) fy += 1;
    if (input.down('ControlLeft') || input.down('KeyC')) fy -= 1;
    const sp = this.flySpeed * (input.down('ShiftLeft') || input.down('ShiftRight') ? 3 : 1);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), cp = Math.cos(this.pitch), sinP = Math.sin(this.pitch);
    const v = new THREE.Vector3(
      (fx * c + fz * s * cp) * sp,
      (fy - fz * sinP) * sp,
      (-fx * s + fz * c * cp) * sp,
    );
    this.crouching = false; this.height = STAND_H;
    if (this.mode === 'noclip') this.pos.addScaledVector(v, dt);
    else {
      this.grounded = false;
      this.moveAxis('x', v.x * dt); this.moveAxis('z', v.z * dt);
      const oy = this.pos.y;
      this.pos.y += v.y * dt;
      this.setBox(this.pos, this.height);
      for (const c2 of this.grid.query(this.box)) if (this.overlaps(c2)) { this.pos.y = oy; break; }
    }
    this.vy = 0; this.vel.set(0, 0); this.speed = 0;
    this.applyCamera(dt);
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'normal') { this.grounded = false; this.vy = 0; this.fallStart = this.pos.y; }
  }

  // Cherche une place libre près d'un point (téléportation)
  findFree(p, radius = 4) {
    for (let r = 0; r <= radius; r += 0.25) {
      for (let a = 0; a < 16; a++) {
        const q = new THREE.Vector3(p.x + Math.cos(a * Math.PI / 8) * r, p.y + 0.02, p.z + Math.sin(a * Math.PI / 8) * r);
        if (this.freeAt(q, STAND_H)) return q;
        if (r === 0) break;
      }
    }
    return p.clone();
  }

  teleport(p, yaw = this.yaw) {
    this.pos.copy(this.mode === 'noclip' ? p : this.findFree(p));
    this.yaw = yaw; this.vy = 0; this.vel.set(0, 0); this.move = null; this.air = 0;
    this.grounded = false; this.fallStart = this.pos.y;
    this.camY = this.pos.y + this.eye;
  }

  applyCamera(dt) {
    const targetEye = this.prone ? 0.35 : this.move ? this.move.eye : this.crouching ? CROUCH_EYE : STAND_EYE;
    this.eye += (targetEye - this.eye) * Math.min(1, dt * 10);
    const want = this.pos.y + this.eye - this.sink;
    // lissage : les marches ne secouent pas la caméra
    this.camY += (want - this.camY) * Math.min(1, dt * 14);
    if (Math.abs(want - this.camY) > 1.2) this.camY = want;

    const moving = Math.min(1, this.speed / SPEED.walk);
    this.bob += dt * (this.running ? 11 : this.crouching ? 5 : 7.5) * (moving > 0.1 ? 1 : 0);
    const amp = (this.running ? 0.055 : 0.03) * moving;
    const bobY = Math.abs(Math.sin(this.bob)) * amp - amp * 0.5;
    const bobX = Math.cos(this.bob) * amp * 0.5;

    // gestes : la tête plonge au saut et à la réception, roule un peu en grimpant
    this.kick *= Math.exp(-dt * 8);
    const mk = this.move ? Math.sin((this.move.k || 0) * Math.PI) : 0;
    const dip = this.kick * 0.09, tilt = this.move?.kind === 'vault' ? 0.13 : 0.06;

    // le corps penche dans les pas de côté et respire à l'arrêt (plus fort une fois essoufflé)
    const lat = (this.vel.x * Math.cos(this.yaw) - this.vel.y * Math.sin(this.yaw)) / SPEED.run;
    this.lean = (this.lean || 0) + ((this.mode === 'normal' ? Math.max(-1, Math.min(1, lat)) * 0.022 : 0) - (this.lean || 0)) * Math.min(1, dt * 7);
    this.breathT = (this.breathT || 0) + dt * (1.5 + (1 - this.stamina) * 3);
    const breath = Math.sin(this.breathT) * (0.0025 + (1 - this.stamina) * 0.007) * (1 - moving * 0.7);

    const cam = this.camera;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    cam.position.set(this.pos.x + c * bobX, this.camY + bobY - dip + breath, this.pos.z - s * bobX);
    cam.rotation.set(this.pitch - dip * 0.5 - mk * 0.1, this.yaw, -bobX * 0.4 + mk * tilt - this.lean);
  }
}
