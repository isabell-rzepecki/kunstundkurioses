#!/usr/bin/env node
// Lokale Vorschau von docs/ unter http://localhost:8080 (oder einem Ausweich-Port)
// Testmodus:  http://localhost:8080/?datum=2026-12-24   (Datum simulieren)
//             http://localhost:8080/?reset              (lokalen Fortschritt löschen)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
// Windows reserviert manche Ports (z. B. 8080) – dann automatisch den nächsten probieren.
const PORTS = [Number(process.env.PORT) || 8080, 5173, 4321, 3000, 8765, 0];
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };

const antworte = (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const datei = path.join(DOCS, path.normalize(p));
  if (!datei.startsWith(DOCS) || !fs.existsSync(datei) || fs.statSync(datei).isDirectory()) {
    res.writeHead(404); res.end('Nicht gefunden'); return;
  }
  res.writeHead(200, { 'Content-Type': TYPEN[path.extname(datei)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(datei).pipe(res);
};

function starte(i) {
  const server = http.createServer(antworte);
  server.once('error', (e) => {
    if ((e.code === 'EACCES' || e.code === 'EADDRINUSE') && i < PORTS.length - 1) return starte(i + 1);
    console.error(`\n  Vorschau konnte nicht starten (${e.code}).\n`);
    process.exit(1);
  });
  server.listen(PORTS[i], '127.0.0.1', () => {
    const port = server.address().port;
    const jahr = (() => { try { return JSON.parse(fs.readFileSync(path.join(DOCS, 'data', 'index.json'))).jahr; } catch { return 2026; } })();
    console.log(`\n  Vorschau läuft:  http://localhost:${port}/`);
    console.log(`  Alle Türchen testen:  http://localhost:${port}/?datum=${jahr}-12-24`);
    console.log(`  Fortschritt zurücksetzen:  http://localhost:${port}/?reset&datum=${jahr}-12-24`);
    console.log('  Beenden mit Strg+C\n');
  });
}
starte(0);
