// Prépare une version pour les joueurs, dans paquet/ (GitHub le fait tout seul à chaque envoi : .github/workflows/playtest.yml).
//   Kanibal-Launcher.exe  le seul fichier que les joueurs téléchargent
//   kanibal.zip           le jeu (le lanceur le pose dans l'application Electron, prise sur le GitHub d'Electron)
//   version.json          ce que le lanceur lit : versions, tailles et empreintes SHA-256
//   npm run paquet
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p);
if (process.platform !== 'win32') { console.error('À lancer sous Windows (le lanceur est compilé avec .NET Framework).'); process.exit(1); }
const windir = process.env.WINDIR || 'C:\\Windows';
const version = process.env.KANIBAL_BUILD || JSON.parse(fs.readFileSync(at('package.json'), 'utf8')).version;
const out = at('paquet'), tmp = at('paquet', 'app');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });

// le jeu
const r = spawnSync('npx vite build', { cwd: root, stdio: 'inherit', shell: true, env: { ...process.env, VITE_KANIBAL_BUILD: version } });
if (r.status) process.exit(r.status);
fs.cpSync(at('dist'), path.join(tmp, 'dist'), { recursive: true });
fs.cpSync(at('electron'), path.join(tmp, 'electron'), { recursive: true });
fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ name: 'kanibal', productName: 'Kanibal', version, main: 'electron/main.cjs' }));
const zip = path.join(out, 'kanibal.zip');
execFileSync(path.join(windir, 'System32', 'tar.exe'), ['-a', '-c', '-f', zip, '-C', tmp, 'dist', 'electron', 'package.json']);
fs.rmSync(tmp, { recursive: true });

// le lanceur, compilé par le compilateur C# livré avec Windows
const csc = ['Framework64', 'Framework'].map((f) => path.join(windir, 'Microsoft.NET', f, 'v4.0.30319', 'csc.exe')).find((f) => fs.existsSync(f));
if (!csc) { console.error('csc.exe (.NET Framework 4) introuvable'); process.exit(1); }
const L = (f) => at('outils', 'lanceur', f);
execFileSync(csc, ['/nologo', '/codepage:65001', '/optimize+', '/target:winexe', '/platform:anycpu', `/out:${path.join(out, 'Kanibal-Launcher.exe')}`, `/win32icon:${at('electron', 'icone.ico')}`,
  '/reference:System.Web.Extensions.dll', '/reference:System.IO.Compression.dll',
  ...['fond.jpg', 'Anton-Regular.ttf', 'BarlowCondensed-SemiBold.ttf'].map((f) => `/resource:${L(f)},${f}`), L('Launcher.cs')], { stdio: 'inherit' });

// la version : l'empreinte d'Electron vient du paquet npm, dont package-lock.json fixe le contenu
const electron = JSON.parse(fs.readFileSync(at('node_modules/electron/package.json'), 'utf8')).version, ezip = `electron-v${electron}-win32-x64.zip`;
const esha = JSON.parse(fs.readFileSync(at('node_modules/electron/checksums.json'), 'utf8'))[ezip];
if (!esha) { console.error(`Empreinte de ${ezip} introuvable`); process.exit(1); }
const data = fs.readFileSync(zip);
fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({
  version, tag: `v${version}`, size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex'),
  electron, electronUrl: `https://github.com/electron/electron/releases/download/v${electron}/${ezip}`, electronSha256: esha,
}, null, 2));
console.log(`\nVersion ${version} prête dans paquet/ (jeu : ${(data.length / 1e6).toFixed(0)} Mo)`);
