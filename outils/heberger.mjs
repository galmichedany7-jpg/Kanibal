// Héberger un playtest depuis ce PC, sans compte KSV (tout le monde joue en invité).
//   npm run heberger             même réseau (Wi-Fi, câble) : le jeu et le serveur sur le port 8080
//   npm run heberger -- --lien   en plus, un lien https public temporaire (demande « cloudflared »), pour jouer par internet avec les micros
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), port = process.env.PORT || '8080';
const win = process.platform === 'win32';
const npm = (args, cwd) => { const r = spawnSync(`npm ${args}`, { cwd, stdio: 'inherit', shell: true }); if (r.status) process.exit(r.status || 1); };

if (!fs.existsSync(path.join(root, 'server/node_modules/ws'))) npm('install', path.join(root, 'server'));
if (!process.argv.includes('--sans-build')) npm('run build', root);

// variables KSV vides : le serveur reste en mode invité même si un .env existe
const env = { ...process.env, PORT: port, STATIC_DIR: '../dist', ALLOWED_ORIGINS: '', ALLOW_GUESTS: 'true', KSV_JWT_SECRET: '', KSV_AUTH_URL: '', KSV_RESULTS_URL: '', KSV_FEEDBACK_URL: '' };
const server = spawn(process.execPath, ['index.js'], { cwd: path.join(root, 'server'), env, stdio: 'inherit' });
const kids = [server];
const stop = () => { for (const k of kids) k.kill(); process.exit(); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
server.on('exit', (c) => { if (c) console.error(`\nLe serveur s'est arrêté (code ${c}). Le port ${port} est peut-être déjà pris.`); stop(); });

setTimeout(() => {
  const lan = Object.values(os.networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254')).map((a) => a.address);
  console.log(`\n================ KANIBAL : PLAYTEST ================
  Sur ce PC          http://localhost:${port}
${lan.map((a) => `  Même réseau        http://${a}:${port}`).join('\n')}

  En ligne > Créer un salon, puis donnez le code à 5 lettres.
  Sans https, les navigateurs bloquent le micro des autres PC : pas de voix par le réseau local.
  Pour la voix et pour jouer par internet :  npm run heberger -- --lien
  Ctrl + C pour arrêter.
====================================================\n`);
  if (!process.argv.includes('--lien')) return;
  const cf = spawn('cloudflared', ['tunnel', '--url', `http://localhost:${port}`], { windowsHide: true });
  kids.push(cf);
  cf.on('error', () => console.log(`« cloudflared » n'est pas installé.${win ? ' Dans PowerShell :  winget install Cloudflare.cloudflared  puis relancez.' : ''}`));
  let done = false;
  cf.stderr.on('data', (d) => { const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(d); if (m && !done) { done = true; console.log(`\n  LIEN À ENVOYER :  ${m[0]}\n  Toute personne qui a ce lien peut jouer, tant que cette fenêtre est ouverte.\n`); } });
}, 1200);
