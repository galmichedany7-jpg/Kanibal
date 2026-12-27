// Un salon : jusqu'à 6 joueurs (1 exorciste + 1 à 5 membres de la secte), un code à 5 lettres, un hôte.
// Le serveur fait autorité sur ce qui décide de la partie : l'horloge, les portions du rituel,
// l'état de chaque joueur (libre, à terre, en cage, mort, évadé), la trappe et la fin de partie.
// Le reste (positions, coups, cages, viande, volets…) est relayé tel quel entre les joueurs.
import { saveResult } from './store.js';

export const ROLES = ['cult', 'exo'];
// ce qui change le domaine pour de bon : gardé pendant la partie et renvoyé à un joueur qui revient
const LASTING = new Set(['take', 'drop', 'box', 'act', 'prop', 'trapGone', 'pallet', 'palletBreak', 'window', 'mouths', 'trapArm']);
const OUT = new Set(['dead', 'escaped', 'left']);   // n'est plus dans la partie

export class Room {
  constructor(code, rules, onEmpty) {
    this.code = code;
    this.rules = rules;
    this.onEmpty = onEmpty;
    this.players = new Map();   // id → client
    this.hostId = null;
    this.phase = 'lobby';       // lobby → loading → play → end → lobby
    this.settings = { difficulty: 'normal' };
    this.match = null;
    this.createdAt = Date.now();
  }

  // ---------------------------------------------------------------- envoi
  send(c, msg) { if (c.ws.readyState === 1) c.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); }
  broadcast(msg, except = null) {
    const s = JSON.stringify(msg);
    for (const c of this.players.values()) if (c !== except) this.send(c, s);
  }
  info() {
    return {
      t: 'room', code: this.code, host: this.hostId, phase: this.phase, settings: this.settings,
      players: [...this.players.values()].map((c) => ({ id: c.id, name: c.name, role: c.role, ready: c.ready, look: c.look, guest: c.guest, num: c.num })),
    };
  }
  sync() { this.broadcast(this.info()); }
  // un joueur revient (page rechargée) : on lui renvoie tout ce qu'il faut pour reprendre
  resend(c) {
    this.send(c, this.info());
    const m = this.match;
    if (!m || this.phase === 'lobby') return;
    this.send(c, this.startMsg());
    if (m.startAt) this.send(c, { t: 'go', startAt: m.startAt });
    this.send(c, { t: 'state', portions: m.portions, hatch: m.hatch, status: [...m.status.entries()].map(([id, s]) => ({ id, ...s })) });
    if (this.phase === 'end' && m.endMsg) this.send(c, m.endMsg);
  }
  startMsg() {
    const m = this.match;
    return {
      t: 'start', seed: m.seed, target: m.target, duration: m.duration, difficulty: this.settings.difficulty,
      roster: m.roster,
    };
  }

  // ---------------------------------------------------------------- arrivée / départ
  add(c) {
    if (this.phase !== 'lobby') throw new Error('partie déjà commencée');
    if (this.players.size >= this.rules.maxPlayers) throw new Error('salon plein');
    const used = new Set([...this.players.values()].map((p) => p.num));
    c.num = [1, 2, 3, 4, 5, 6, 7, 8].find((n) => !used.has(n));
    c.room = this; c.ready = false;
    // rôle par défaut : exorciste s'il n'y en a pas encore, sinon secte
    c.role = [...this.players.values()].some((p) => p.role === 'exo') ? 'cult' : (this.players.size === 0 ? 'cult' : 'exo');
    this.players.set(c.id, c);
    if (!this.hostId) this.hostId = c.id;
    this.sync();
  }
  remove(c) {
    if (!this.players.has(c.id)) return;
    this.players.delete(c.id);
    c.room = null;
    this.broadcast({ t: 'left', id: c.id });
    if (this.match && this.phase !== 'lobby' && this.phase !== 'end') {
      const st = this.match.status.get(c.id);
      if (st) st.state = 'left';
      this.checkEnd();
    }
    if (this.hostId === c.id) this.hostId = this.players.keys().next().value || null;
    if (!this.players.size) { this.onEmpty(this); return; }
    this.sync();
  }

  // ---------------------------------------------------------------- salon
  setRole(c, role) {
    if (this.phase !== 'lobby' || !ROLES.includes(role)) return;
    if (role === 'exo' && [...this.players.values()].some((p) => p !== c && p.role === 'exo')) throw new Error("il y a déjà un exorciste");
    c.role = role; c.ready = false; this.sync();
  }
  setReady(c, v) { if (this.phase === 'lobby') { c.ready = !!v; this.sync(); } }
  setLook(c, look) { if (look && typeof look === 'object' && JSON.stringify(look).length < 4000) { c.look = look; this.sync(); } }
  setSettings(c, s) {
    if (c.id !== this.hostId || this.phase !== 'lobby') return;
    if (s?.difficulty && this.rules.difficulties.includes(s.difficulty)) this.settings.difficulty = s.difficulty;
    this.sync();
  }

  start(c) {
    if (c.id !== this.hostId) throw new Error("seul l'hôte peut lancer la partie");
    if (this.phase !== 'lobby') throw new Error('partie déjà lancée');
    const list = [...this.players.values()];
    const exo = list.filter((p) => p.role === 'exo'), cult = list.filter((p) => p.role === 'cult');
    if (exo.length !== 1) throw new Error('il faut exactement un exorciste');
    if (cult.length < 1 || cult.length > 5) throw new Error('il faut de 1 à 5 membres de la secte');
    const notReady = list.filter((p) => p.id !== this.hostId && !p.ready);
    if (notReady.length) throw new Error(`pas encore prêt : ${notReady.map((p) => p.name).join(', ')}`);
    const R = this.rules;
    this.phase = 'loading';
    this.match = {
      seed: Math.floor(Math.random() * 999999) + 1,
      target: R.target(cult.length),
      duration: R.duration,
      portions: 0,
      startAt: null,
      startedAt: Date.now(),
      hatch: 'hidden',
      ended: false,
      journal: [],
      loaded: new Set(),
      status: new Map(cult.map((p) => [p.id, { state: 'free', captures: 0, fed: 0 }])),
      exo: exo[0].id,
      stats: { blessings: 0 },
    };
    this.match.roster = list.map((p) => ({ id: p.id, name: p.name, role: p.role, look: p.look, num: p.num }));
    this.broadcast(this.startMsg());
    this.sync();
    // si un joueur met trop de temps à charger, on part sans l'attendre
    this.match.loadTimer = setTimeout(() => this.go(), R.loadTimeout);
  }
  record(msg) { const j = this.match?.journal; if (j && LASTING.has(msg.k) && !msg.to && j.length < 5000) j.push({ ...msg, r: 1 }); }
  loaded(c) {
    if (this.phase === 'play') { for (const e of this.match.journal) this.send(c, e); return; }   // retour en cours de partie
    if (this.phase !== 'loading') return;
    this.match.loaded.add(c.id);
    if ([...this.players.keys()].every((id) => this.match.loaded.has(id))) this.go();
  }
  go() {
    if (this.phase !== 'loading') return;
    clearTimeout(this.match.loadTimer);
    this.phase = 'play';
    this.match.startAt = Date.now() + 1500;
    this.broadcast({ t: 'go', startAt: this.match.startAt });
    this.sync();
    this.checkEnd();   // quelqu'un est parti pendant le chargement
  }

  // ---------------------------------------------------------------- partie : ce que le serveur arbitre
  get running() { return this.phase === 'play' && this.match && !this.match.ended; }
  feed(c, n) {
    if (!this.running || c.role !== 'cult') return;
    n = Math.round(Number(n));
    if (!(n >= 1 && n <= this.rules.maxFeed)) return;
    const m = this.match;
    m.portions = Math.min(m.target, m.portions + n);
    const st = m.status.get(c.id); if (st) st.fed += n;
    m.fedSinceBell = (m.fedSinceBell || 0) + n;
    let bell = false;
    if (m.fedSinceBell >= this.rules.bell) { m.fedSinceBell -= this.rules.bell; bell = true; }
    this.broadcast({ t: 'portions', total: m.portions, delta: n, by: c.id, bell });
    if (m.portions >= m.target) this.end('cult', 'ritual');
  }
  // montre à gousset : un membre de la secte rallonge la partie pour tout le monde
  watch(c) {
    if (!this.running || c.role !== 'cult') return;
    const m = this.match;
    if ((m.watches || 0) >= this.rules.watchMax) return;
    m.watches = (m.watches || 0) + 1; m.duration += this.rules.watch;
    this.broadcast({ t: 'clock', duration: m.duration, watches: m.watches, by: c.id });
  }
  bless(c, n) {
    if (!this.running || c.role !== 'exo') return;
    n = Math.round(Number(n));
    if (!(n >= 1 && n <= 10)) return;
    const m = this.match;
    m.portions = Math.max(0, m.portions - n); m.stats.blessings++;
    this.broadcast({ t: 'portions', total: m.portions, delta: -n, by: c.id });
  }
  status(c, s) {
    if (!this.match || this.phase === 'lobby' || this.phase === 'end') return;
    const st = this.match.status.get(c.id); if (!st || OUT.has(st.state)) return;
    const allowed = ['free', 'down', 'carried', 'caged', 'hidden', 'dead', 'escaped'];
    if (!allowed.includes(s?.state)) return;
    if (s.state === 'escaped' && this.match.hatch !== 'open') return;   // pas de trappe ouverte : refusé
    if (s.state === 'caged' && st.state !== 'caged') st.captures++;
    st.state = s.state;
    this.broadcast({ t: 'status', id: c.id, state: st.state, captures: st.captures });
    this.checkEnd();
  }
  hatchClose(c) {
    if (!this.running || c.role !== 'exo' || this.match.hatch !== 'open') return;
    this.match.hatch = 'closed';
    this.broadcast({ t: 'hatch', state: 'closed' });
  }
  timeLeft() { const m = this.match; return m.startAt ? m.duration - (Date.now() - m.startAt) / 1000 : m.duration; }

  tick() {
    if (!this.running || !this.match.startAt) return;
    const m = this.match, R = this.rules, left = this.timeLeft();
    if (left <= 0) {
      const cult = [...m.status.values()];
      const got = cult.filter((s) => s.captures > 0 || s.state === 'dead').length;
      if (got >= Math.ceil(cult.length * R.captureShare)) this.end('exo', 'dawn'); else this.end('draw', 'time');
      return;
    }
    if (m.hatch === 'hidden') {
      const cult = [...m.status.values()];
      const inPlay = cult.filter((s) => !OUT.has(s.state));
      const lastOne = cult.length > 1 && inPlay.length === 1;
      const late = left < R.hatch.lastMinutes && m.portions < m.target * R.hatch.ritualBelow;
      if (lastOne || late) { m.hatch = 'open'; this.broadcast({ t: 'hatch', state: 'open', why: lastOne ? 'last' : 'late' }); }
    }
  }
  checkEnd() {
    if (!this.running) return;
    const m = this.match;
    if (!this.players.has(m.exo)) return this.end('cult', 'forfeit');
    const cult = [...m.status.entries()];
    const present = cult.filter(([id, s]) => s.state !== 'left' && this.players.has(id));
    if (!present.length) return this.end('exo', 'forfeit');
    const inPlay = present.filter(([, s]) => !OUT.has(s.state));
    const escaped = cult.some(([, s]) => s.state === 'escaped');
    if (!inPlay.length) return this.end(escaped ? 'draw' : 'exo', escaped ? 'escape' : 'purge');
    // toute la secte encore en jeu est en cage au même moment (un membre seul garde sa chance : la serrure, ou la purification)
    if (cult.length > 1 && inPlay.every(([, s]) => s.state === 'caged')) return this.end(escaped ? 'draw' : 'exo', escaped ? 'escape' : 'caged');
  }
  end(winner, reason) {
    const m = this.match;
    if (!m || m.ended) return;
    m.ended = true; this.phase = 'end';
    const result = {
      t: 'end', winner, reason, portions: m.portions, target: m.target,
      time: m.startAt ? Math.max(0, Math.round((Date.now() - m.startAt) / 1000)) : 0,
      players: [...this.players.values()].map((c) => ({ id: c.id, name: c.name, role: c.role, ...(m.status.get(c.id) || {}) })),
    };
    m.endMsg = result;
    this.broadcast(result);
    saveResult({
      at: new Date().toISOString(), room: this.code, seed: m.seed, difficulty: this.settings.difficulty,
      winner, reason, portions: m.portions, target: m.target, seconds: result.time, blessings: m.stats.blessings,
      players: [...this.players.values()].map((c) => ({ accountId: c.accountId, name: c.name, guest: c.guest, role: c.role, ...(m.status.get(c.id) || {}) })),
    });
    // retour au salon après l'écran de fin
    setTimeout(() => {
      if (this.phase !== 'end') return;
      this.phase = 'lobby'; this.match = null;
      for (const c of this.players.values()) c.ready = false;
      this.sync();
    }, 8000);
  }
}
