#!/usr/bin/env node
// Lokale Vorschau von docs/ unter http://localhost:8080 (oder einem Ausweich-Port)
// Testmodus:  http://localhost:8080/?datum=2026-12-24   (Datum simulieren)
//             http://localhost:8080/?reset              (lokalen Fortschritt löschen)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import https from 'node:https';
import { erzeugeZertifikat } from './zertifikat.mjs';

// --handy: auch im WLAN erreichbar (zum Testen auf dem Handy, gleiches WLAN wie der Rechner)
const HANDY = process.argv.includes('--handy');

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

// Im WLAN braucht der Browser HTTPS (sonst keine Entschlüsselung) → selbst signiertes Zertifikat.
const wlanIps = () => Object.values(os.networkInterfaces()).flat()
  .filter((x) => x && x.family === 'IPv4' && !x.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address)).map((x) => x.address);
let tls = null;
if (HANDY) {
  const ordner = path.resolve(DOCS, '..', 'private');
  const datei = path.join(ordner, '.vorschau-zertifikat.json');
  const ips = wlanIps();
  try { tls = JSON.parse(fs.readFileSync(datei, 'utf8')); } catch { /* neu erzeugen */ }
  if (!tls || JSON.stringify(tls.ips) !== JSON.stringify(ips)) {
    tls = { ips, ...erzeugeZertifikat(ips) };
    try { fs.mkdirSync(ordner, { recursive: true }); fs.writeFileSync(datei, JSON.stringify(tls)); } catch { /* egal */ }
  }
}

function starte(i) {
  const server = HANDY ? https.createServer({ key: tls.key, cert: tls.cert }, antworte) : http.createServer(antworte);
  server.once('error', (e) => {
    if ((e.code === 'EACCES' || e.code === 'EADDRINUSE') && i < PORTS.length - 1) return starte(i + 1);
    console.error(`\n  Vorschau konnte nicht starten (${e.code}).\n`);
    process.exit(1);
  });
  server.listen(PORTS[i], HANDY ? '0.0.0.0' : '127.0.0.1', () => {
    const port = server.address().port;
    const jahr = (() => { try { return JSON.parse(fs.readFileSync(path.join(DOCS, 'data', 'index.json'))).jahr; } catch { return 2026; } })();
    const schema = HANDY ? 'https' : 'http';
    console.log(`\n  Vorschau läuft:  ${schema}://localhost:${port}/`);
    console.log(`  Alle Türchen testen:  ${schema}://localhost:${port}/?datum=${jahr}-12-24`);
    console.log(`  Fortschritt zurücksetzen:  ${schema}://localhost:${port}/?reset&datum=${jahr}-12-24`);
    if (HANDY) {
      const ips = wlanIps();
      console.log('  AUF DEM HANDY (gleiches WLAN wie der Rechner) diese Adresse öffnen:');
      for (const ip of ips) console.log(`    https://${ip}:${port}/?datum=${jahr}-12-24`);
      console.log('  Das Handy warnt vor einer „nicht sicheren Verbindung“ – das ist hier normal');
      console.log('  (eigenes Test-Zertifikat). iPhone: „Details einblenden“ → „diese Website besuchen“.');
      console.log('  Android/Chrome: „Erweitert“ → „Weiter zu …“.');
      if (!ips.length) console.log('    (keine WLAN-Adresse gefunden – ist der Rechner im WLAN?)');
      console.log('  Fragt Windows nach der Firewall: „Private Netzwerke“ erlauben.\n');
    }
    console.log('  Beenden mit Strg+C\n');
  });
}
starte(0);
