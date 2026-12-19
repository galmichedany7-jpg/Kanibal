// Comptes : on relie chaque joueur au compte global KSV.
// Le jeu envoie le jeton KSV du joueur dans son premier message (hello.token). Ce module le vérifie :
//  1) KSV_JWT_SECRET : jeton JWT signé HS256 par le site KSV (vérifié ici, sans appel réseau) ;
//  2) KSV_AUTH_URL   : on demande au site KSV « à qui est ce jeton ? » (GET, Authorization: Bearer) ;
//  3) sinon, ou sans jeton : invité (si ALLOW_GUESTS n'est pas à false).
// Résultat : { accountId, name, guest } — accountId est l'identifiant du compte KSV (null pour un invité).
import crypto from 'node:crypto';

const env = process.env;
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const fromB64url = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

export function cleanName(n) {
  return String(n || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20);
}

function verifyJwt(token, secret) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('jeton mal formé');
  const [h, p, sig] = parts;
  const head = JSON.parse(fromB64url(h).toString('utf8'));
  if (head.alg !== 'HS256') throw new Error('algorithme refusé');
  const want = b64url(crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest());
  const a = Buffer.from(want), b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('signature invalide');
  const claims = JSON.parse(fromB64url(p).toString('utf8'));
  const now = Date.now() / 1000;
  if (claims.exp && now > claims.exp) throw new Error('jeton expiré');
  if (claims.nbf && now < claims.nbf) throw new Error('jeton pas encore valable');
  if (env.KSV_JWT_ISSUER && claims.iss !== env.KSV_JWT_ISSUER) throw new Error('émetteur inconnu');
  return claims;
}

const pick = (o, keys) => { for (const k of keys) if (o?.[k] != null && o[k] !== '') return o[k]; return null; };

async function askKsv(token) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(env.KSV_AUTH_URL, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: ctl.signal });
    if (!r.ok) throw new Error(`le site KSV refuse le jeton (${r.status})`);
    const j = await r.json();
    const u = j.user || j.data || j;
    return u;
  } finally { clearTimeout(timer); }
}

export const authMode = () => (env.KSV_JWT_SECRET ? 'jwt' : env.KSV_AUTH_URL ? 'url' : 'guests-only');
export const guestsAllowed = () => env.ALLOW_GUESTS !== 'false';

export async function authenticate(token, wantedName) {
  if (token) {
    let u = null;
    if (env.KSV_JWT_SECRET) u = verifyJwt(token, env.KSV_JWT_SECRET);
    else if (env.KSV_AUTH_URL) u = await askKsv(token);
    if (u) {
      const id = pick(u, ['sub', 'id', 'userId', 'user_id', 'uid']);
      if (!id) throw new Error('compte KSV sans identifiant');
      const name = cleanName(pick(u, ['name', 'username', 'displayName', 'display_name', 'pseudo', 'nickname'])) || cleanName(wantedName) || 'Joueur';
      return { accountId: String(id), name, guest: false };
    }
  }
  if (!guestsAllowed()) throw new Error('compte KSV obligatoire');
  return { accountId: null, name: cleanName(wantedName) || 'Invité', guest: true };
}
