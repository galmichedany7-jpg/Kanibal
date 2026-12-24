// Ce que le serveur garde sur disque (DATA_DIR, par défaut ./data) :
//  · results.jsonl  : une ligne par partie terminée (qui a joué quel rôle, résultat, durée, portions…)
//  · feedback.jsonl : les retours « axes d'amélioration » écrits à la fin des parties
//  · profiles/<compte>.json : la sauvegarde du profil Kanibal (niveau, apparence, stats) de chaque compte KSV
// Les salons et les parties en cours ne vivent qu'en mémoire : un redémarrage les ferme.
// Si KSV_RESULTS_URL / KSV_FEEDBACK_URL sont définis, chaque ligne est aussi envoyée au site KSV.
import fs from 'node:fs';
import path from 'node:path';

const env = process.env;
const dir = path.resolve(env.DATA_DIR || './data');
fs.mkdirSync(path.join(dir, 'profiles'), { recursive: true });

function append(file, obj) {
  fs.appendFile(path.join(dir, file), JSON.stringify(obj) + '\n', (e) => { if (e) console.error('[store]', file, e.message); });
}
async function forward(url, obj) {
  if (!url) return;
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(env.KSV_API_KEY ? { Authorization: `Bearer ${env.KSV_API_KEY}` } : {}) }, body: JSON.stringify(obj) });
    if (!r.ok) console.warn('[store] le site KSV a répondu', r.status, 'pour', url);
  } catch (e) { console.warn('[store] envoi impossible vers', url, e.message); }
}

export function saveResult(r) { append('results.jsonl', r); forward(env.KSV_RESULTS_URL, r); }
export function saveFeedback(f) { append('feedback.jsonl', f); forward(env.KSV_FEEDBACK_URL, f); discord(f); }
// Playtests : un hébergement gratuit efface son disque à chaque redémarrage. DISCORD_FEEDBACK_URL (webhook d'un salon Discord)
// garde les avis : un message par avis, sans mention possible.
async function discord(f) {
  if (!env.DISCORD_FEEDBACK_URL) return;
  const who = f.role === 'exo' ? 'exorciste' : 'secte', cut = (s, n) => String(s ?? '').slice(0, n);
  const content = `**${cut(f.name, 40) || 'Invité'}** (${who}, ${cut(f.result, 20)}, ${cut(f.portions, 6)}/${cut(f.target, 6)} portions, domaine ${cut(f.seed, 12)})\n${cut(f.text, 1700)}`;
  try {
    const r = await fetch(env.DISCORD_FEEDBACK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content, allowed_mentions: { parse: [] } }) });
    if (!r.ok) console.warn('[store] Discord a répondu', r.status);
  } catch { console.warn('[store] envoi impossible vers Discord'); }
}

const profileFile = (accountId) => path.join(dir, 'profiles', `${String(accountId).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}.json`);
export function loadProfile(accountId) {
  if (!accountId) return null;
  try { return JSON.parse(fs.readFileSync(profileFile(accountId), 'utf8')); } catch { return null; }
}
export function saveProfile(accountId, profile) {
  if (!accountId || !profile || typeof profile !== 'object') return false;
  const s = JSON.stringify({ ...profile, savedAt: Date.now() });
  if (s.length > 64 * 1024) return false;
  fs.writeFile(profileFile(accountId), s, (e) => { if (e) console.error('[store] profil', e.message); });
  return true;
}
export const dataDir = dir;
