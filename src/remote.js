// Les autres joueurs (multijoueur) : leur personnage animé, leur lampe, leurs pas, lissés entre deux positions reçues.
// Chaque joueur envoie un « instantané » 15 fois par seconde (voir snapshot()). On l'affiche avec ~120 ms de retard
// pour pouvoir interpoler entre deux instantanés : le mouvement reste fluide même si le réseau hoquette.
import * as THREE from 'three';
import { loadCharacter } from './characters.js';
import { ACTS, WORKS } from './hands.js';
import { applyLook, DEFAULT_LOOK } from './cosmetics.js';

export const SNAP_HZ = 15;
const DELAY = 120;            // ms d'affichage en retard (interpolation)
const STATES = ['free', 'down', 'carried', 'caged', 'hidden', 'dead', 'escaped'];
export const stateCode = (s) => Math.max(0, STATES.indexOf(s));

const ANIMS = { jump: 1, climb: 2, vault: 3 }, ANIM_NAME = [null, 'jump', 'climb', 'vault'];
// instantané du joueur local (ce que les autres reçoivent)
export function snapshot(net, player, extra = {}) {
  const p = player.pos;
  return {
    t: 's', ts: Math.round(net.now()),
    p: [+p.x.toFixed(2), +(p.y - (player.sink || 0)).toFixed(2), +p.z.toFixed(2)],
    y: +player.yaw.toFixed(3), pi: +player.pitch.toFixed(2),
    sp: +(player.speed || 0).toFixed(2), cr: player.crouching ? 1 : 0, ...(ANIMS[player.anim] ? { an: ANIMS[player.anim] } : {}),
    ...(player.hands?.net() || {}),
    vr: player.voice?.range || 0, vl: +(player.voice?.level || 0).toFixed(2),
    ...extra,
  };
}

class Remote {
  constructor({ scene, sound, world, info }) {
    this.scene = scene; this.sound = sound; this.world = world;
    this.id = info.id; this.name = info.name; this.role = info.role; this.num = info.num;
    this.look = info.look || DEFAULT_LOOK;
    this.buf = [];
    this.pos = new THREE.Vector3(0, -100, 0); this.yaw = 0; this.pitch = 0; this.speed = 0;
    this.state = 'free'; this.torch = false; this.crouch = false;
    this.voice = { range: 0, level: 0, mute: false };
    this.injuries = { leg: false, eye: false, mouth: false };
    this.hide = -1; this.cage = -1; this.carry = null; this.blessing = false; this.extra = {};
    this.seen = false; this.stepAcc = 0; this.lastStep = this.pos.clone();
    this.prev = this.pos.clone(); this.prevYaw = 0; this.side = 0; this.fwd = 1; this.turn = 0;
    this.model = null;
    loadCharacter(this.role === 'exo' ? 'exorciste' : 'secte').then((c) => {
      if (!c) return;
      this.model = c; applyLook(c, this.look); c.root.visible = false; scene.add(c.root);
    }).catch(() => {});
    // sa lampe torche (un cône) ; l'exorciste porte aussi une lanterne
    this.spot = new THREE.SpotLight(0xfff0d0, 0, this.role === 'exo' ? 30 : 18, 0.46, 0.55, 1.6);
    scene.add(this.spot, this.spot.target);
    if (this.role === 'exo') { this.lamp = new THREE.PointLight(0xffb070, 0, 7, 1.8); scene.add(this.lamp); }
  }
  push(s) {
    this.buf.push(s);
    if (this.buf.length > 30) this.buf.shift();
    // état discret : pris tout de suite (pas d'interpolation)
    if (s.st != null) this.state = STATES[s.st] || 'free';
    this.torch = !!s.to; this.crouch = !!s.cr;
    this.voice.range = s.vr || 0; this.voice.level = s.vl || 0; this.voice.mute = !!s.mu;
    if (s.inj != null) { this.injuries.leg = !!(s.inj & 1); this.injuries.eye = !!(s.inj & 2); this.injuries.mouth = !!(s.inj & 4); }
    this.hide = s.h ?? -1; this.cage = s.c ?? -1; this.carry = s.cy || null; this.blessing = !!s.bl;
    this.extra = s;
    this.seen = true;
  }
  get head() { return new THREE.Vector3(this.pos.x, this.pos.y + (this.state === 'down' ? 0.4 : this.crouch ? 1.0 : 1.6), this.pos.z); }
  get gone() { return this.state === 'dead' || this.state === 'escaped'; }
  // visible dans le monde ? (caché dans une armoire, porté sur l'épaule, mort : non)
  get shown() { return this.seen && !['hidden', 'carried', 'dead', 'escaped'].includes(this.state); }
  update(dt, t, now) {
    // interpolation à (maintenant - DELAY)
    const at = now - DELAY, b = this.buf;
    if (b.length) {
      let i = b.length - 1;
      while (i > 0 && b[i - 1].ts > at) i--;
      const s1 = b[i], s0 = b[i - 1];
      if (s0 && s1.ts > s0.ts && at <= s1.ts) {
        const k = Math.max(0, Math.min(1, (at - s0.ts) / (s1.ts - s0.ts)));
        const jump = Math.hypot(s1.p[0] - s0.p[0], s1.p[2] - s0.p[2]) > 4;   // téléportation : pas d'interpolation
        this.pos.set(...(jump ? s1.p : [0, 1, 2].map((j) => s0.p[j] + (s1.p[j] - s0.p[j]) * k)));
        let dy = s1.y - s0.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        this.yaw = s0.y + dy * k; this.pitch = s0.pi + (s1.pi - s0.pi) * k; this.speed = s1.sp;
      } else {
        const s = b[b.length - 1];
        this.pos.set(...s.p); this.yaw = s.y; this.pitch = s.pi; this.speed = s.sp;
      }
      while (b.length > 2 && b[1].ts < at - 400) b.shift();
    }
    // vitesse réelle et rotation : le corps avance, recule, se déplace de côté, pivote (characters.js)
    if (dt > 0) {
      const f = 1 - Math.exp(-dt * 10), ry = this.yaw + Math.PI, vx = (this.pos.x - this.prev.x) / dt, vz = (this.pos.z - this.prev.z) / dt, v = Math.hypot(vx, vz) || 1;
      let dyaw = this.yaw - this.prevYaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      if (v > 0.4 && v < 15) { this.side += ((vx * Math.cos(ry) - vz * Math.sin(ry)) / v - this.side) * f; this.fwd += ((vx * Math.sin(ry) + vz * Math.cos(ry)) / v - this.fwd) * f; }
      this.turn += (Math.max(-6, Math.min(6, dyaw / dt)) - this.turn) * f;
      this.prev.copy(this.pos); this.prevYaw = this.yaw;
    }
    const shown = this.shown;
    const m = this.model;
    if (m) {
      m.root.visible = shown;
      m.root.position.copy(this.pos);
      m.root.rotation.set(0, this.yaw + Math.PI, 0);
      if (this.state === 'carried' && this.carrier?.shown) {   // sur l'épaule droite de l'exorciste, tête dans son dos
        const c = this.carrier, sx = Math.cos(c.yaw) * 0.2, sz = -Math.sin(c.yaw) * 0.2;
        m.root.visible = true;
        m.root.position.set(c.pos.x + sx, c.pos.y + 1.5, c.pos.z + sz);
        m.root.rotation.y = c.yaw;
      }
      if (this.hitSeen !== this.extra.hn && this.extra.hn != null) { if (this.hitSeen != null && this.extra.hn > this.hitSeen) m.play('hit'); this.hitSeen = this.extra.hn; }
      if (this.swingSeen !== this.extra.sw && this.extra.sw != null) { if (this.swingSeen != null) m.play('swing'); this.swingSeen = this.extra.sw; }
      m.set({
        mode: ['down', 'caged', 'carried'].includes(this.state) ? this.state : this.blessing ? 'bless' : ANIM_NAME[this.extra.an || 0] || 'stand',
        crouch: this.crouch, pitch: this.pitch, torch: this.torch, carry: !!this.carry, limp: this.injuries.leg,
        fwd: this.fwd, side: this.side, turn: this.turn, work: WORKS[this.extra.wk || 0] || null, talk: this.voice.mute ? 0 : this.voice.level,
      });
      if (this.actSeen !== this.extra.gn && this.extra.gn != null) { if (this.actSeen != null || this.extra.gn === 1) m.play(ACTS[this.extra.gk] || 'grab'); this.actSeen = this.extra.gn; }
      m.update(t, dt, this.speed);
    }
    // lampe : dans le sens du regard
    const on = shown && this.torch && this.state !== 'down';
    this.spot.intensity = on ? (this.role === 'exo' ? 22 : 14) : 0;
    const dir = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    this.spot.position.set(this.pos.x, this.pos.y + 1.45, this.pos.z).addScaledVector(dir, 0.3);
    this.spot.target.position.copy(this.spot.position).addScaledVector(dir, 5);
    if (this.lamp) {
      this.lamp.intensity = shown ? 2.0 + Math.sin(t * 9) * 0.25 + Math.sin(t * 23) * 0.15 : 0;
      this.lamp.position.set(this.pos.x - Math.sin(this.yaw) * 0.3 + Math.cos(this.yaw) * 0.25, this.pos.y + 1.0, this.pos.z - Math.cos(this.yaw) * 0.3 - Math.sin(this.yaw) * 0.25);
    }
    // pas : un son tous les ~0,75 m (plus espacés en courant)
    if (shown && this.state === 'free') {
      const d = Math.hypot(this.pos.x - this.lastStep.x, this.pos.z - this.lastStep.z);
      if (d > 3) this.lastStep.copy(this.pos);
      else if (d > (this.speed > 4 ? 1.05 : 0.75)) {
        this.lastStep.copy(this.pos);
        const loud = this.speed > 4 ? 1 : this.crouch ? 0.25 : 0.6;
        this.sound.footstep?.(this.world.surfaceAt(this.pos), loud * 0.9, false, this.pos.clone());
      }
    } else this.lastStep.copy(this.pos);
  }
  dispose() {
    if (this.model) this.scene.remove(this.model.root);
    this.scene.remove(this.spot, this.spot.target);
    if (this.lamp) this.scene.remove(this.lamp);
  }
}

// Tous les joueurs distants d'une partie
export function createRemotes({ scene, sound, world, net, roster, role }) {
  const map = new Map();
  for (const info of roster) if (info.id !== net.me?.id) map.set(info.id, new Remote({ scene, sound, world, info }));
  const off = [
    net.on('s', (s) => map.get(s.id)?.push(s)),
    net.on('left', (m) => { const r = map.get(m.id); if (r) { r.state = 'dead'; r.left = true; } }),
    // ce qui arrive aux autres s'entend dans le manoir (l'exorciste a déjà ses propres sons)
    net.on('status', (m) => {
      const r = map.get(m.id); if (!r || role === 'exo' || !r.seen) return;
      const at = r.head;
      if (m.state === 'down') sound.screech(at, 0.8); else if (m.state === 'caged') sound.slam(at, 0.9); else if (m.state === 'dead') sound.groan(at, 0.8, 2);
    }),
  ];
  return {
    map,
    get list() { return [...map.values()]; },
    get(id) { return map.get(id); },
    get exo() { for (const r of map.values()) if (r.role === 'exo') return r; return null; },
    get cult() { return [...map.values()].filter((r) => r.role === 'cult'); },
    update(dt, t) {
      const now = net.now();
      const exo = [...map.values()].find((r) => r.role === 'exo');
      if (exo) exo.update(dt, t, now);     // d'abord le porteur, puis celui qu'il porte
      for (const r of map.values()) if (r !== exo) { r.carrier = exo && exo.carry === r.id ? exo : null; r.update(dt, t, now); }
    },
    dispose() { off.forEach((f) => f()); for (const r of map.values()) r.dispose(); map.clear(); },
  };
}
