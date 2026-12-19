// L'exorciste joué par l'ordinateur (quand on joue la secte). GDD §6.
// Il patrouille, entend (pas, voix, bruits), voit (lampe torche allumée = repéré de plus loin), poursuit,
// frappe (crucifix → jambe, eau bénite → œil, sceau de silence → bouche), met à terre et enferme dans une cage.
// Il prie pour sentir la secte, bénit la baignoire quand on est loin, tombe dans les pièges, suit la boîte à musique.
import * as THREE from 'three';
import * as R from './rules.js';
import { Bot } from './bot.js';

export function createHunter({ world, nav, grid, scene, player, sound, difficulty = 'normal', look, hooks }) {
  const D = R.HUNTER.levels[difficulty] || R.HUNTER.levels.normal;
  const H = R.HUNTER;
  const gate = world.spawn.pos.clone();   // devant la maison
  const bot = new Bot({ world, nav, grid, scene, kind: 'exorciste', look, pos: gate, yaw: Math.PI });
  bot.setVisible(false);

  // petite lanterne qu'il porte : on le repère de loin dans le noir
  const lamp = new THREE.PointLight(0xffb070, 0, 7, 1.8);
  scene.add(lamp);

  const s = {
    mode: 'dormant', t: H.arrive[difficulty] ?? 45, think: 0,
    detect: 0, lastSeen: null, lastSeenT: 99, chaseT: 0,
    attackCd: 0, waterCd: 6, sealCd: 10, windup: 0, windKind: null,
    prayCd: D.prayer, blessCd: D.bless * 0.6, blessT: 0,
    lookT: 0, searchLeft: 0, stunned: 0, carry: 0,
    hitsGiven: 0,
  };
  const eye = new THREE.Vector3(), pEye = new THREE.Vector3(), fwd = new THREE.Vector3();
  const tub = world.ritual?.pos.clone();
  let projectiles = [];

  // ---------------------------------------------------------------- perception
  function canSee() {
    if (hooks.hidden() || player.mode !== 'normal') return 0;
    bot.eye(eye);
    pEye.set(player.pos.x, player.pos.y + (player.crouching ? 0.8 : 1.3), player.pos.z);
    const d = eye.distanceTo(pEye);
    let range = D.view * (hooks.torchOn() ? 1.5 : 0.75) * (player.crouching ? 0.6 : 1);
    if (hooks.inSmoke()) range *= 0.15;
    if (d > range) return 0;
    bot.forward(fwd);
    const dir = pEye.clone().sub(eye).setY(0).normalize();
    const close = d < 2.2;   // tout près : il vous sent même dans le dos
    if (!close && dir.dot(fwd) < Math.cos(THREE.MathUtils.degToRad(D.fov / 2))) return 0;
    if (!nav.los(eye, pEye)) return 0;
    return 1 - d / range;
  }

  function hear(pos, radius, what = 'bruit') {
    if (s.mode === 'dormant' || s.stunned > 0) return;
    const d = bot.pos.distanceTo(pos);
    if (d > radius * D.hear) return;
    if (s.mode === 'chase') return;
    s.mode = 'investigate'; s.goal = pos.clone(); s.lookT = 0;
    bot.goTo(pos, d < 15);
    hooks.debug?.(`entend : ${what}`);
  }

  // ---------------------------------------------------------------- choix de patrouille
  function patrol() {
    s.mode = 'patrol';
    let p = null;
    const r = Math.random();
    if (r < 0.35 && tub) p = nav.randomPoint(Math.random, tub, 18);
    else if (r < 0.65) p = nav.randomPoint(Math.random, player.pos, 30);   // il a une idée d'où vous êtes
    if (!p) p = nav.randomPoint();
    if (p) bot.goTo(p, false);
  }

  // ---------------------------------------------------------------- attaques
  function startWindup(kind) {
    s.windup = kind === 'cross' ? 0.45 : kind === 'water' ? 0.6 : 0.9;
    s.windKind = kind;
    if (kind === 'cross') sound.stomp(bot.pos, 0.6);
    else if (kind === 'seal') sound.whisper(bot.eye(new THREE.Vector3()), 0.9);
    bot.stop(); bot.lookAt = player.pos.clone();
  }
  function release() {
    const kind = s.windKind; s.windKind = null;
    const d = bot.pos.distanceTo(player.pos);
    if (kind === 'cross') {
      s.attackCd = H.crossCd;
      if (d < 2.1 && canSee() > 0) hooks.hit('leg', 'Le crucifix vous frappe !');
      else sound.creak(bot.pos, 0.5);
    } else if (kind === 'water') {
      s.waterCd = H.waterCd * D.cool;
      const from = bot.eye(new THREE.Vector3());
      const to = new THREE.Vector3(player.pos.x, player.pos.y + 1.4, player.pos.z);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0x9ad0ff, transparent: true, opacity: 0.8 }));
      m.position.copy(from); scene.add(m);
      projectiles.push({ m, v: to.sub(from).normalize().multiplyScalar(13), life: 1.2 });
      sound.splash(from);
    } else if (kind === 'seal') {
      s.sealCd = H.sealCd * D.cool;
      if (d < 4.5 && canSee() > 0) hooks.hit('mouth', 'Un sceau de silence vous frappe !');
    }
  }

  // ---------------------------------------------------------------- boucle
  function update(dt, t) {
    // projectiles d'eau bénite
    for (const p of projectiles) {
      p.m.position.addScaledVector(p.v, dt); p.life -= dt;
      const c = new THREE.Vector3(player.pos.x, player.pos.y + 1.3, player.pos.z);
      if (p.m.position.distanceTo(c) < 0.55 && !hooks.hidden()) { p.life = 0; hooks.hit('eye', "L'eau bénite vous brûle !"); }
    }
    projectiles = projectiles.filter((p) => { if (p.life > 0) return true; scene.remove(p.m); return false; });

    if (s.mode === 'dormant') {
      if ((s.t -= dt) <= 0) {
        s.mode = 'patrol'; bot.setVisible(true); lamp.intensity = 2.2;
        hooks.arrive();
        patrol();
      }
      return;
    }
    if (s.mode === 'away') {     // il emporte un prisonnier ou se replie : invisible un moment
      if ((s.t -= dt) <= 0) { bot.setVisible(true); const p = nav.randomPoint(Math.random, tub || bot.pos, 30) || bot.pos; bot.teleport(p); patrol(); }
      return;
    }

    // piège à loup
    for (const tr of world.traps || []) {
      if (!tr.armed || tr.armT > 0 || bot.pos.distanceTo(tr.pos) > 0.6) continue;
      tr.armed = false; s.stunned = H.trapStun; bot.stop();
      sound.screech(bot.pos, 1); sound.slam(bot.pos, 0.8);
      hooks.toast("L'exorciste hurle : il est pris dans votre piège !");
      if (tr.mesh) tr.mesh.rotation.x = 0.3;
    }
    if (s.stunned > 0) { s.stunned -= dt; bot.update(dt, t, 0); placeLamp(t); return; }

    // il porte un membre de la secte sur l'épaule jusqu'à la cage (rules.js → CARRY)
    if (s.mode === 'carry') {
      s.carryT += dt;
      const there = bot.pos.distanceTo(s.cage.outside) < 1.4;
      if (there || (bot.arrived && s.carryT > 1) || s.carryT > 75) {
        if (!there) bot.teleport(s.cage.outside.clone());
        const cb = s.onArrive; s.onArrive = null; s.mode = 'search'; s.searchLeft = 1; s.lookT = 1;
        cb?.();
      } else { bot.update(dt, t, R.CARRY.carrySpeed); placeLamp(t); }
      if (bot.body.speed > 0.5 && (s.step = (s.step || 0) + bot.body.speed * dt) > 0.85) { s.step = 0; sound.stomp(bot.pos, 0.55); }
      return;
    }

    s.attackCd -= dt; s.waterCd -= dt; s.sealCd -= dt; s.prayCd -= dt; s.blessCd -= dt;

    // vision (pas à chaque image)
    if ((s.think -= dt) <= 0) {
      s.think = 0.12;
      const seen = canSee();
      if (seen > 0) {
        s.detect = Math.min(1.5, s.detect + (0.25 + seen * 2.2) * 0.12 * D.react);
        if (s.detect >= 1) {
          if (s.mode !== 'chase') { s.mode = 'chase'; hooks.spotted(); s.blessT = 0; }
          s.lastSeen = player.pos.clone(); s.lastSeenT = 0;
        }
      } else s.detect = Math.max(0, s.detect - 0.12 * 0.35);
    }
    s.lastSeenT += dt;

    // boîte à musique : il y va
    if (s.mode === 'patrol' || s.mode === 'look') {
      const now = performance.now() / 1000;
      const lure = (world.lures || []).find((l) => l.until > now && bot.pos.distanceTo(l.pos) < 35);
      if (lure && !lure.taken) { lure.taken = true; hear(lure.pos, 99, 'boîte à musique'); }
    }

    // prière : il sent où vous êtes
    if (s.prayCd <= 0 && s.mode !== 'chase') {
      s.prayCd = D.prayer;
      sound.whisper(bot.eye(new THREE.Vector3()), 0.8);
      hooks.prayer();
      hear(player.pos.clone(), 999, 'prière');
    }

    // bénir la baignoire quand la secte est loin
    if (tub && s.blessCd <= 0 && s.mode === 'patrol' && hooks.progress() > 0.2 && player.pos.distanceTo(tub) > 20) {
      s.mode = 'bless'; s.blessT = 0; bot.goTo(tub.clone(), false);
    }

    switch (s.mode) {
      case 'patrol':
        if (bot.arrived) { s.mode = 'look'; s.lookT = 1.5 + Math.random() * 2.5; }
        break;
      case 'look':
        bot.body.yaw += Math.sin(t * 1.3) * dt * 1.2;
        if ((s.lookT -= dt) <= 0) patrol();
        break;
      case 'investigate':
        if (bot.arrived) { s.mode = 'search'; s.searchLeft = 2; s.lookT = 1.5; }
        break;
      case 'search':
        // v0.8 : il vérifie les cachettes proches (armoire, cercueil, buisson, tronc, meule)
        if (s.checkSpot) {
          if (bot.arrived || bot.pos.distanceTo(s.checkSpot.pos) < 1.4) {
            const sp = s.checkSpot; s.checkSpot = null; bot.stop(); bot.lookAt = sp.pos.clone(); s.lookT = 1.2;
            if (!hooks.checkHide?.(sp)) sound.creak(sp.pos, 0.6); else s.attackCd = 2;
          }
          break;
        }
        if (bot.arrived && (s.lookT -= dt) <= 0) {
          const sp = Math.random() < R.HIDE.check ? hooks.hideNear?.(bot.pos, R.HIDE.near) : null;
          if (sp) { s.checkSpot = sp; bot.goTo(sp.pos, false); break; }
          if (s.searchLeft-- <= 0) patrol();
          else { const p = nav.randomPoint(Math.random, bot.pos, 7); if (p) bot.goTo(p, false); s.lookT = 1.2; }
        }
        break;
      case 'bless': {
        if (bot.arrived || bot.pos.distanceTo(tub) < 2.2) {
          bot.stop(); bot.lookAt = tub;
          if (s.blessT === 0) { hooks.blessStart(); sound.whisper(tub, 1); }
          s.blessT += dt;
          if (s.blessT >= H.blessTime) { s.blessCd = D.bless; hooks.bless(); patrol(); }
        }
        break;
      }
      case 'chase': {
        const d = bot.pos.distanceTo(player.pos);
        if (s.lastSeenT > H.loseSight) { s.mode = 'search'; s.searchLeft = 3; s.lookT = 0.5; bot.goTo(s.lastSeen, true); hooks.lost(); break; }
        if (s.windKind) { if ((s.windup -= dt) <= 0) release(); break; }
        if (hooks.hidden() && d < 2.5 && s.lastSeenT < 1.5) { hooks.pullOut(); s.attackCd = 2; break; }
        if (d < 1.8 && s.attackCd <= 0) startWindup('cross');
        else if (d < 1.3) { bot.stop(); bot.lookAt = player.pos.clone(); }   // tout près : il ne vous pousse pas, il frappe
        else if ((s.repath = (s.repath || 0) - dt) <= 0) { s.repath = 0.4; bot.goTo(s.lastSeen || player.pos, true); }
        break;
      }
    }
    // multiplicateurs de la marche (2,4 m/s) et de la course (4,2 m/s) du joueur
    const speed = bot.run ? (s.mode === 'chase' ? D.run : D.run * 0.85) : D.walk;
    bot.update(dt, t, speed);
    if (s.mode !== 'chase' && s.mode !== 'bless' && bot.arrived) bot.lookAt = null;
    placeLamp(t);
    // pas lourds de l'exorciste
    if (bot.body.speed > 0.5 && (s.step = (s.step || 0) + bot.body.speed * dt) > 0.85) { s.step = 0; sound.stomp(bot.pos, s.mode === 'chase' ? 0.7 : 0.45); }
    if (Math.random() < dt * 0.05 && s.mode !== 'chase') sound.whisper(bot.eye(new THREE.Vector3()), 0.45);   // il prie à voix basse
  }
  function placeLamp(t) {
    const f = bot.forward(fwd);
    lamp.position.set(bot.pos.x + f.x * 0.3 + f.z * 0.25, bot.pos.y + 1.0, bot.pos.z + f.z * 0.3 - f.x * 0.25);
    lamp.intensity = bot.visible ? 2.0 + Math.sin(t * 9) * 0.25 + Math.sin(t * 23) * 0.15 : 0;
  }

  return {
    bot, state: s, update, hear,
    alert(pos) { hear(pos, 999, 'alerte'); },
    // mini-jeu raté : il sait exactement où vous êtes et y court (même s'il était loin)
    reveal(pos) {
      if (s.mode === 'dormant') return false;
      if (s.mode !== 'chase') { s.mode = 'investigate'; s.goal = pos.clone(); s.lookT = 0; bot.goTo(pos, true); }
      s.detect = Math.max(s.detect, 0.75); s.lastSeen = pos.clone();
      hooks.debug?.('révélé par un mini-jeu raté');
      return true;
    },
    get active() { return s.mode !== 'dormant' && s.mode !== 'away'; },
    get chasing() { return s.mode === 'chase'; },
    get detect() { return s.detect; },
    get blessing() { return s.mode === 'bless' && s.blessT > 0; },
    interruptBless() { if (s.mode === 'bless') { s.blessCd = D.bless * 0.5; patrol(); } },
    distance: () => (bot.visible ? bot.pos.distanceTo(player.pos) : 999),
    // après une capture : il disparaît (il « range » le prisonnier) puis revient ailleurs
    retreat(sec = 12) { s.mode = 'away'; s.t = sec; s.detect = 0; bot.setVisible(false); bot.stop(); lamp.intensity = 0; },
    arriveNow() { s.t = 0.01; },
    teleportNear(p) { const q = nav.randomPoint(Math.random, p, 8) || p; bot.teleport(q); if (s.mode === 'dormant') s.t = 0.01; },
    stun(sec) { s.stunned = sec; },
    // porter : il marche jusqu'à la cage, puis onArrive() ; drop(sec) : on lui a échappé, il est sonné
    carry(cage, onArrive) {
      if (s.mode === 'dormant' || s.mode === 'away') { s.mode = 'patrol'; bot.setVisible(true); lamp.intensity = 2.2; }
      s.mode = 'carry'; s.cage = cage; s.onArrive = onArrive; s.carryT = 0; s.windKind = null; s.stunned = 0; s.detect = 0;
      bot.goTo(cage.outside.clone(), true);
    },
    drop(sec) { if (s.mode !== 'carry') return; s.onArrive = null; s.mode = 'search'; s.searchLeft = 2; s.lookT = 1; s.stunned = sec; s.attackCd = 2; },
    get carrying() { return s.mode === 'carry'; },
    get pos() { return bot.pos; },
    get yaw() { return bot.body.yaw; },
    dispose() { bot.dispose(); scene.remove(lamp); for (const p of projectiles) scene.remove(p.m); },
  };
}
