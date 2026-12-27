// Serveur multijoueur de Kanibal.
//  · HTTP : /health (surveillance), /config (réglages pour le jeu), et le jeu web lui-même si STATIC_DIR est défini.
//  · WebSocket (même port, chemin /ws) : comptes, salons, relais de la partie, signalisation du chat vocal.
// Démarrer : `npm install` puis `npm start` (Node 18 ou plus). Réglages : variables d'environnement (voir .env.example).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { authenticate, authMode, guestsAllowed, cleanName } from './lib/auth.js';
import { saveFeedback, loadProfile, saveProfile, dataDir } from './lib/store.js';
import { Room } from './lib/room.js';

const here = path.dirname(fileURLToPath(import.meta.url));
// petit lecteur de .env (pas de dépendance)
try {
  for (const line of fs.readFileSync(path.join(here, '.env'), 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* pas de .env : on garde l'environnement */ }

const env = process.env;
export const PROTOCOL = 1;   // à changer quand les messages changent : un vieux client est refusé proprement
const PORT = +env.PORT || 8080;
const MAX_ROOMS = +env.MAX_ROOMS || 200;
const ORIGINS = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
let ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
try { if (env.ICE_SERVERS) ICE = JSON.parse(env.ICE_SERVERS); } catch { console.warn('ICE_SERVERS : JSON invalide, STUN Google utilisé'); }

// ---------------------------------------------------------------- règles du jeu (lues dans src/rules.js du jeu)
let G = {};
try { G = await import(pathToFileURL(path.resolve(here, env.RULES_PATH || '../src/rules.js')).href); }
catch { console.warn('src/rules.js introuvable : valeurs par défaut utilisées'); }
const rules = {
  version: G.VERSION || '?',
  duration: G.DURATION ?? 900,
  target: (n) => (G.MEAT_TARGET || { 1: 20, 2: 28, 3: 38, 4: 48, 5: 58 })[n] ?? 38,
  captureShare: G.ENDGAME?.captureShare ?? 0.5,
  hatch: { lastMinutes: G.HATCH?.lastMinutes ?? 150, ritualBelow: G.HATCH?.ritualBelow ?? 0.75 },
  bell: G.MOUTHS?.bell ?? 5,
  watch: G.EFFECTS?.watch ?? 90, watchMax: G.EFFECTS?.watchMax ?? 4,
  difficulties: Object.keys(G.DIFFICULTIES || { facile: 1, normal: 1, cauchemar: 1 }).filter((d) => d !== 'paisible'),   // paisible = sans exorciste : solo seulement
  maxPlayers: Math.min(6, +env.MAX_PLAYERS_PER_ROOM || 6),
  maxFeed: 40,
  loadTimeout: 30000,
};

// ---------------------------------------------------------------- HTTP
const STATIC = env.STATIC_DIR ? path.resolve(here, env.STATIC_DIR) : null;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
const rooms = new Map();
const clients = new Set();

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
const server = http.createServer((req, res) => {
  // une adresse mal formée (« /% ») ne doit jamais arrêter le serveur
  try { route(req, res); } catch { try { json(res, 400, { error: 'requête invalide' }); } catch { res.end(); } }
});
function route(req, res) {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/health') return json(res, 200, { ok: true, version: rules.version, protocol: PROTOCOL, rooms: rooms.size, players: clients.size, uptime: Math.round(process.uptime()) });
  if (url.pathname === '/config') return json(res, 200, { protocol: PROTOCOL, version: rules.version, iceServers: ICE, guests: guestsAllowed(), auth: authMode() });
  if (STATIC && req.method === 'GET') {
    let p = path.normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    let file = path.join(STATIC, p);
    if (file !== STATIC && !file.startsWith(STATIC + path.sep)) { res.writeHead(403); return res.end(); }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(STATIC, 'index.html');
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=86400' });
    return fs.createReadStream(file).pipe(res);
  }
  json(res, 404, { error: 'introuvable' });
}

// ---------------------------------------------------------------- WebSocket
const wss = new WebSocketServer({
  server, path: '/ws', maxPayload: 64 * 1024,
  verifyClient: ({ origin }) => !ORIGINS.length || !origin || ORIGINS.includes(origin) || origin === 'file://',
});
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() {
  for (;;) { let s = ''; for (let i = 0; i < 5; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]; if (!rooms.has(s)) return s; }
}
const send = (c, msg) => { if (c.ws.readyState === 1) c.ws.send(JSON.stringify(msg)); };
const fail = (c, msg, code = 'error', ref) => send(c, { t: 'error', code, msg, ref });

// Reprise : le jeu recharge sa page pour entrer en partie (nouvelle carte) et pour revenir au salon.
// Le joueur garde sa place SEAT_GRACE ms après une déconnexion ; il la reprend avec sa clé (hello.resume).
const SEAT_GRACE = 30000;
const byKey = new Map();   // clé secrète → client
wss.on('connection', (ws, req) => {
  const ref = { c: { ws, id: crypto.randomUUID().slice(0, 8), key: crypto.randomBytes(16).toString('hex'), name: 'Invité', accountId: null, guest: true, room: null, role: null, ready: false, look: null, authed: false, budget: 60, ip: req.socket.remoteAddress } };
  ws.ref = ref;
  clients.add(ref.c);
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', async (raw) => {
    const c = ref.c;
    // limite : 60 messages par seconde en moyenne (les positions partent 15 fois par seconde)
    if (--c.budget < 0) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    try { await handle(c, m, ws); } catch (e) { fail(c, e.message || String(e), 'error', m.t); }
  });
  ws.on('close', () => {
    const c = ref.c;
    if (c.ws !== ws) return;   // le joueur a déjà repris sa place sur une autre connexion
    clients.delete(c);
    if (!c.room) { byKey.delete(c.key); return; }
    c.detachedAt = Date.now();
    c.seatTimer = setTimeout(() => { if (c.ws === ws) { byKey.delete(c.key); c.room?.remove(c); } }, SEAT_GRACE);
  });
});
function resume(c, key, ws) {
  const old = byKey.get(key);
  if (!old || old === c) return null;
  clearTimeout(old.seatTimer); old.detachedAt = null;
  const prev = old.ws;
  old.ws = ws; ws.ref.c = old;
  clients.delete(c); clients.add(old);
  if (prev && prev !== ws && prev.readyState === 1) prev.close(4000, 'reprise ailleurs');
  return old;
}
setInterval(() => { for (const c of clients) c.budget = Math.min(90, c.budget + 60); }, 1000);
setInterval(() => { for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 20000);
setInterval(() => { for (const r of rooms.values()) r.tick(); }, 500);

async function handle(c, m, ws) {
  if (m.t === 'ping') return send(c, { t: 'pong', c: m.c, s: Date.now() });
  if (m.t === 'hello') {
    if (m.p !== PROTOCOL) return fail(c, `Version du jeu incompatible avec le serveur (jeu : ${m.v || '?'}, serveur : ${rules.version}). Mettez le jeu à jour.`, 'version');
    const back = m.resume ? resume(c, String(m.resume), ws) : null;
    if (back) {
      send(back, { t: 'welcome', id: back.id, key: back.key, name: back.name, guest: back.guest, account: back.accountId, iceServers: ICE, profile: loadProfile(back.accountId), server: rules.version, resumed: true });
      if (back.room) back.room.resend(back);
      return;
    }
    if (m.resume) send(c, { t: 'error', code: 'noseat', msg: 'Votre place dans le salon a expiré.' });
    const who = await authenticate(m.token, m.name);
    Object.assign(c, who, { authed: true });
    byKey.set(c.key, c);
    return send(c, { t: 'welcome', id: c.id, key: c.key, name: c.name, guest: c.guest, account: c.accountId, iceServers: ICE, profile: loadProfile(c.accountId), server: rules.version });
  }
  if (!c.authed) return fail(c, 'dites bonjour d’abord (hello)', 'auth');
  const r = c.room;
  switch (m.t) {
    // ------------------------------------------------ salons
    case 'create': {
      if (r) r.remove(c);
      if (rooms.size >= MAX_ROOMS) throw new Error('le serveur est plein, réessayez plus tard');
      const room = new Room(newCode(), rules, (x) => rooms.delete(x.code));
      rooms.set(room.code, room);
      if (m.look) c.look = m.look;
      room.add(c);
      return;
    }
    case 'join': {
      const room = rooms.get(String(m.code || '').toUpperCase().trim());
      if (!room) throw new Error('aucun salon avec ce code');
      if (r && r !== room) r.remove(c);
      if (m.look) c.look = m.look;
      if (r !== room) room.add(c);
      return;
    }
    case 'leave': return r?.remove(c);
    case 'kick': if (r && r.hostId === c.id && r.phase === 'lobby') { const k = r.players.get(m.id); if (k && k !== c) { r.remove(k); send(k, { t: 'error', code: 'kicked', msg: "L'hôte vous a retiré du salon." }); } } return;
    case 'profile': if (!c.guest) saveProfile(c.accountId, m.data); return;
    case 'feedback': return saveFeedback({ ...(m.entry || {}), text: String(m.entry?.text || '').slice(0, 4000), accountId: c.accountId, name: c.name, at: new Date().toISOString(), room: r?.code || null });
  }
  if (!r) return fail(c, 'vous n’êtes dans aucun salon', 'noroom', m.t);
  switch (m.t) {
    case 'role': return r.setRole(c, m.role);
    case 'ready': return r.setReady(c, m.ready);
    case 'look': return r.setLook(c, m.look);
    case 'name': c.name = cleanName(m.name) || c.name; return r.sync();
    case 'settings': return r.setSettings(c, m.settings);
    case 'start': return r.start(c);
    case 'loaded': return r.loaded(c);
    // ------------------------------------------------ partie : arbitré par le serveur
    case 'feed': return r.feed(c, m.n);
    case 'bless': return r.bless(c, m.n);
    case 'watch': return r.watch(c);
    case 'status': return r.status(c, m);
    case 'hatchClose': return r.hatchClose(c);
    // ------------------------------------------------ partie : relayé
    case 's': {   // position et état du joueur (15 fois par seconde) → aux autres
      if (r.phase !== 'play' && r.phase !== 'loading') return;
      m.id = c.id;
      return r.broadcast(m, c);
    }
    case 'e': {   // événement de jeu → à un joueur (m.to) ou à tous les autres
      if (r.phase === 'lobby') return;
      m.from = c.id; delete m.r;
      r.record(m);
      if (m.to) { const to = r.players.get(m.to); if (to) r.send(to, m); return; }
      return r.broadcast(m, c);
    }
    case 'rtc': {  // signalisation WebRTC (offre, réponse, candidats ICE) → au joueur visé
      const to = r.players.get(m.to); if (to) r.send(to, { t: 'rtc', from: c.id, data: m.data });
      return;
    }
  }
}

server.listen(PORT, () => {
  console.log(`Kanibal ${rules.version} · serveur multijoueur (protocole ${PROTOCOL}) sur le port ${PORT}`);
  console.log(`  comptes : ${authMode()}${guestsAllowed() ? ' + invités' : ''} · données : ${dataDir}${STATIC ? ` · jeu servi depuis ${STATIC}` : ''}`);
});
