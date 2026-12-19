import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Mode dev seulement : kanibal.shot('nom') dans la console enregistre une capture HD du jeu dans presse/captures/
// (pour la présentation : de vraies images du jeu, rendues par le moteur avec son filtre).
const captures = {
  name: 'kanibal-captures',
  apply: 'serve',
  configureServer(server) {
    // écrans de l'interface sérialisés en HTML autonome (pour les importer dans Figma) → presse/figma/<nom>.html
    server.middlewares.use('/__uihtml', (req, res) => {
      if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        try {
          const { name, html } = JSON.parse(body);
          const safe = String(name).replace(/[^a-z0-9_-]/gi, '_').slice(0, 60) || 'ecran';
          const dir = path.resolve('presse/figma'); fs.mkdirSync(dir, { recursive: true });
          const file = path.join(dir, `${safe}.html`);
          fs.writeFileSync(file, String(html));
          res.end(JSON.stringify({ ok: true, file, kb: Math.round(html.length / 1024) }));
        } catch (e) { res.statusCode = 400; res.end(JSON.stringify({ ok: false, error: String(e) })); }
      });
    });
    server.middlewares.use('/__capture', (req, res) => {
      if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        try {
          const { name, data } = JSON.parse(body);
          const safe = String(name).replace(/[^a-z0-9_-]/gi, '_').slice(0, 60) || 'capture';
          const dir = path.resolve('presse/captures'); fs.mkdirSync(dir, { recursive: true });
          const file = path.join(dir, `${safe}.png`);
          fs.writeFileSync(file, Buffer.from(String(data).split(',')[1], 'base64'));
          res.end(JSON.stringify({ ok: true, file }));
        } catch (e) { res.statusCode = 400; res.end(JSON.stringify({ ok: false, error: String(e) })); }
      });
    });
  },
};

export default defineConfig({
  plugins: [captures],
  base: './',
  server: { port: 5173, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 2000 },
});
