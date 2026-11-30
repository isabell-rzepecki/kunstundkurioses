#!/usr/bin/env node
// Lokale Vorschau von docs/ unter http://localhost:8080
// Testmodus:  http://localhost:8080/?datum=2026-12-24   (Datum simulieren)
//             http://localhost:8080/?reset              (lokalen Fortschritt löschen)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const PORT = Number(process.env.PORT) || 8080;
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8' };

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const datei = path.join(DOCS, path.normalize(p));
  if (!datei.startsWith(DOCS) || !fs.existsSync(datei) || fs.statSync(datei).isDirectory()) {
    res.writeHead(404); res.end('Nicht gefunden'); return;
  }
  res.writeHead(200, { 'Content-Type': TYPEN[path.extname(datei)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(datei).pipe(res);
}).listen(PORT, '127.0.0.1', () => {
  const jahr = (() => { try { return JSON.parse(fs.readFileSync(path.join(DOCS, 'data', 'index.json'))).jahr; } catch { return 2026; } })();
  console.log(`\n  Vorschau läuft:  http://localhost:${PORT}/`);
  console.log(`  Alle Türchen testen:  http://localhost:${PORT}/?datum=${jahr}-12-24`);
  console.log(`  Fortschritt zurücksetzen:  http://localhost:${PORT}/?reset&datum=${jahr}-12-24`);
  console.log('  Beenden mit Strg+C\n');
});
