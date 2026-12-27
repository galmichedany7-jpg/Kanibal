// Multijoueur, côté jeu : connexion au serveur Kanibal (dossier server/), salon, horloge commune,
// reprise de la place après un rechargement de page (on recharge pour entrer en partie : nouvelle carte).
// Adresse du serveur : Paramètres du salon en ligne, sinon VITE_KANIBAL_SERVER (au build), sinon le même site.
// Compte KSV : jeton passé par le site / le launcher du studio (voir MULTIJOUEUR.md → « Compte KSV »).
import { VERSION, PLAYTEST_SERVER } from './rules.js';

export const PROTOCOL = 1;          // doit être le même que server/index.js
const SESSION = 'kanibal.net';      // sessionStorage : { url, key, name, code }

export function defaultServer() {
  const saved = localStorage.getItem('kanibal.server');
  if (saved) return saved;
  if (import.meta.env.VITE_KANIBAL_SERVER) return import.meta.env.VITE_KANIBAL_SERVER;
  if (import.meta.env.DEV) return `ws://${location.hostname || 'localhost'}:8080/ws`;
  if (location.protocol === 'http:' || location.protocol === 'https:') return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  return `${PLAYTEST_SERVER.replace(/^http/, 'ws')}/ws`;   // application installée (file://)
}
// Adresse web du jeu servi par ce serveur, pour les liens d'invitation ('' pour un serveur sur ce PC)
export function webAddress(url) {
  if (/^https?:/.test(location.protocol)) return location.origin + location.pathname;
  return /^wss:/.test(url || '') ? `${url.replace(/^wss/, 'https').replace(/\/ws$/, '')}/` : '';
}
// Un hébergement gratuit s'endort quand personne ne joue : on le réveille dès l'ouverture du jeu, et on patiente à la connexion.
const REMOTE = (url) => /^wss:/.test(url);
export function wakeServer() {
  const url = defaultServer();
  if (REMOTE(url) && location.protocol === 'file:') fetch(`${url.replace(/^wss/, 'https').replace(/\/ws$/, '')}/health`, { mode: 'no-cors' }).catch(() => {});
}

// Jeton du compte KSV : ?ksv_token=… dans l'adresse (retiré aussitôt), window.KSV_TOKEN, ou ksv.token en stockage local
export function ksvToken() {
  const u = new URLSearchParams(location.search);
  const t = u.get('ksv_token');
  if (t) {
    sessionStorage.setItem('ksv.token', t);
    u.delete('ksv_token');
    history.replaceState(null, '', location.pathname + (u.toString() ? `?${u.toString().replace(/=(&|$)/g, '$1')}` : '') + location.hash);
  }
  return window.KSV_TOKEN || sessionStorage.getItem('ksv.token') || localStorage.getItem('ksv.token') || null;
}

export class Net {
  constructor() {
    this.ws = null; this.url = null; this.ready = false;
    this.handlers = new Map();
    this.me = null;          // { id, name, guest, account }
    this.room = null;        // dernier état du salon
    this.match = null;       // { seed, target, duration, difficulty, roster, startAt, portions, hatch }
    this.status = new Map(); // id → { state, captures }
    this.offset = 0; this.rtt = 999;
    this.lastError = null;
    ksvToken();
  }
  on(t, fn) { if (!this.handlers.has(t)) this.handlers.set(t, new Set()); this.handlers.get(t).add(fn); return () => this.handlers.get(t)?.delete(fn); }
  emit(t, m) { for (const f of [...(this.handlers.get(t) || [])]) { try { f(m); } catch (e) { console.error('[net]', t, e); } } }
  get connected() { return this.ws?.readyState === 1 && this.ready; }
  get inRoom() { return !!this.room; }
  get isHost() { return this.room?.host === this.me?.id; }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  event(k, data = {}, to = null) { this.send({ t: 'e', k, ...data, ...(to ? { to } : {}) }); }

  static session() { try { return JSON.parse(sessionStorage.getItem(SESSION) || 'null'); } catch { return null; } }
  saveSession(extra = {}) {
    const s = { ...(Net.session() || {}), url: this.url, key: this.me?.key, name: this.me?.name, code: this.room?.code || null, ...extra };
    sessionStorage.setItem(SESSION, JSON.stringify(s));
  }
  forget() { sessionStorage.removeItem(SESSION); }

  // ---------------------------------------------------------------- connexion
  // patient : on insiste jusqu'à 90 s, le temps que le serveur se réveille
  async connect(url, opts = {}) {
    const until = Date.now() + (opts.patient && REMOTE(url) ? 90000 : 0);
    for (;;) {
      try { return await this.connectOnce(url, opts, Math.max(8000, until - Date.now())); }
      catch (e) { if (e.final || Date.now() > until) throw e; await new Promise((r) => setTimeout(r, 2500)); }
    }
  }
  connectOnce(url, { name = '', resume = null } = {}, wait = 8000) {
    this.close();
    this.url = url;
    return new Promise((resolve, reject) => {
      let done = false;
      let ws;
      try { ws = new WebSocket(url); } catch (e) { reject(Object.assign(new Error(`Adresse invalide : ${url}`), { final: true })); return; }
      this.ws = ws;
      const timer = setTimeout(() => { if (!done) { done = true; ws.close(); reject(new Error('Le serveur ne répond pas.')); } }, wait);
      ws.onopen = () => this.send({ t: 'hello', p: PROTOCOL, v: VERSION, name, token: ksvToken(), resume });
      ws.onmessage = (ev) => {
        let m; try { m = JSON.parse(ev.data); } catch { return; }
        this.handle(m);
        if (!done && m.t === 'welcome') { done = true; clearTimeout(timer); resolve(m); }
        if (!done && m.t === 'error' && m.code !== 'noseat') { done = true; clearTimeout(timer); reject(Object.assign(new Error(m.msg), { final: true })); }
      };
      ws.onclose = (ev) => {
        clearTimeout(timer); clearInterval(this.pingT);
        if (this.ws === ws) { const was = this.ready; this.ws = null; this.ready = false; if (was) this.emit('close', ev); }   // « me » reste connu : la partie continue pendant qu'on se reconnecte
        if (!done) { done = true; reject(new Error('Connexion impossible au serveur.')); }
      };
      ws.onerror = () => {};
    });
  }
  close() { clearInterval(this.pingT); if (this.ws) { const w = this.ws; this.ws = null; w.onclose = null; w.close(); } this.ready = false; }

  handle(m) {
    switch (m.t) {
      case 'welcome':
        this.me = { id: m.id, key: m.key, name: m.name, guest: m.guest, account: m.account };
        this.ready = true; this.profile = m.profile || null; this.resumed = !!m.resumed;
        this.iceServers = m.iceServers;
        this.saveSession();
        this.startClock();
        break;
      case 'room':
        this.room = m;
        this.saveSession();
        break;
      case 'left':
        if (this.room) this.room.players = this.room.players.filter((p) => p.id !== m.id);
        break;
      case 'start':
        this.match = { ...m, startAt: null, portions: 0, hatch: 'hidden' };
        this.status.clear();
        for (const p of m.roster) if (p.role === 'cult') this.status.set(p.id, { state: 'free', captures: 0 });
        break;
      case 'go': if (this.match) this.match.startAt = m.startAt; break;
      case 'state':
        if (this.match) { this.match.portions = m.portions; this.match.hatch = m.hatch; }
        for (const s of m.status || []) this.status.set(s.id, s);
        break;
      case 'portions': if (this.match) this.match.portions = m.total; break;
      case 'status': this.status.set(m.id, { state: m.state, captures: m.captures }); break;
      case 'clock': if (this.match) { this.match.duration = m.duration; this.match.watches = m.watches; } break;   // montre à gousset
      case 'hatch': if (this.match) this.match.hatch = m.state; break;
      case 'end': if (this.match) this.match.ended = m; break;
      case 'pong': {
        const now = Date.now(), rtt = now - m.c;
        if (rtt < this.rtt * 1.5 || rtt < 80) { this.offset = m.s + rtt / 2 - now; }
        this.rtt = this.rtt === 999 ? rtt : this.rtt * 0.8 + rtt * 0.2;
        break;
      }
      case 'error': this.lastError = m; break;
    }
    this.emit(m.t, m);
  }
  startClock() {
    clearInterval(this.pingT);
    const ping = () => this.send({ t: 'ping', c: Date.now() });
    ping(); setTimeout(ping, 300); setTimeout(ping, 700);
    this.pingT = setInterval(ping, 2000);
  }
  now() { return Date.now() + this.offset; }
  // temps restant (s) d'après l'horloge du serveur
  timeLeft() {
    const m = this.match; if (!m) return 0;
    if (!m.startAt) return m.duration;
    return Math.max(0, m.duration - (this.now() - m.startAt) / 1000);
  }
  get started() { return !!this.match?.startAt && this.now() >= this.match.startAt; }

  get role() { return this.match?.roster.find((p) => p.id === this.me?.id)?.role || null; }

  // ---------------------------------------------------------------- salon
  create(look) { this.send({ t: 'create', look }); }
  join(code, look) { this.send({ t: 'join', code, look }); }
  leave() { this.send({ t: 'leave' }); this.room = null; this.match = null; this.saveSession({ code: null }); }
  setRole(role) { this.send({ t: 'role', role }); }
  setReady(ready) { this.send({ t: 'ready', ready }); }
  setLook(look) { this.send({ t: 'look', look }); }
  setSettings(settings) { this.send({ t: 'settings', settings }); }
  start() { this.send({ t: 'start' }); }
  kick(id) { this.send({ t: 'kick', id }); }
  // sauvegarde du profil sur le compte KSV (ignoré pour les invités)
  saveProfile(data) { if (this.me && !this.me.guest) this.send({ t: 'profile', data }); }
  feedback(entry) { this.send({ t: 'feedback', entry }); }
}

export const net = new Net();
