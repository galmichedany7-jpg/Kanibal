// Retours de test (v0.9) : à la fin de chaque partie, une petite fenêtre « Axes d'amélioration ».
// Chaque retour est gardé sur cet ordinateur (Profil → Exporter les retours : un fichier .md) et, si
// rules.js → FEEDBACK.url est rempli, envoyé tout de suite à cette adresse : avec un webhook Discord,
// les retours de tous les joueurs d'un test multijoueur arrivent dans le même salon.
import * as R from './rules.js';

const KEY = 'kanibal.feedback.v1';

export const feedback = {
  list() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } },
  // entry : { text, role, difficulty, result, portions, target, time, seed, player, version }
  async add(entry) {
    const e = { at: new Date().toISOString(), ...entry };
    const all = feedback.list(); all.push(e);
    try { localStorage.setItem(KEY, JSON.stringify(all.slice(-300))); } catch { /* stockage plein */ }
    return send(e);
  },
  clear() { localStorage.removeItem(KEY); },
  // tous les retours en texte (Markdown), du plus ancien au plus récent
  markdown(list = feedback.list()) {
    return `# Kanibal — retours de test\n\n${list.map((e) => `## ${new Date(e.at).toLocaleString('fr-FR')} · ${line(e)}\n\n${e.text}\n`).join('\n')}`;
  },
  download() {
    const blob = new Blob([feedback.markdown()], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `kanibal-retours-${new Date().toISOString().slice(0, 10)}.md`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
};

function line(e) {
  const role = e.role === 'exo' ? 'Exorciste' : 'Secte';
  const m = Math.floor((e.time || 0) / 60), s = String(Math.floor((e.time || 0) % 60)).padStart(2, '0');
  return `${e.player || 'Anonyme'} · ${role} · ${e.difficulty || ''} · ${e.result || ''} · ${e.portions ?? '?'}/${e.target ?? '?'} portions · ${m}:${s} · graine ${e.seed ?? '?'} · v${e.version || '?'}`;
}

async function send(e) {
  const url = R.FEEDBACK.url;
  if (!url) return 'local';
  try {
    const discord = /discord(app)?\.com\/api\/webhooks\//.test(url);
    const body = discord ? { username: 'Kanibal — retours', content: `**${line(e)}**\n${e.text}`.slice(0, 1990) } : e;
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return res.ok ? 'sent' : 'local';
  } catch { return 'local'; }
}
