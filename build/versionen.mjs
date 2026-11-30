#!/usr/bin/env node
// Hängt an CSS/JS-Verweise eine Versionskennung (?v=…) an, die sich aus dem Inhalt ergibt.
// So lädt der Browser nach jeder Änderung garantiert die neuen Dateien statt alter aus dem Zwischenspeicher.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const DATEIEN = ['index.html', 'css/stil.css', 'js/app.js', 'js/aufgaben.js', 'js/kern.js'];
const MUSTER = /((?:css\/stil\.css|js\/app\.js|\.\/kern\.js|\.\/aufgaben\.js))(\?v=[a-z0-9]*)?(?=["'])/g;

export function versionenSetzen() {
  const ohneVersion = (s) => s.replace(MUSTER, '$1');
  const h = createHash('sha256');
  for (const f of DATEIEN) h.update(ohneVersion(fs.readFileSync(path.join(DOCS, f), 'utf8')));
  const v = h.digest('hex').slice(0, 8);
  let geaendert = false;
  for (const f of ['index.html', 'js/app.js', 'js/aufgaben.js']) {
    const p = path.join(DOCS, f);
    const alt = fs.readFileSync(p, 'utf8');
    const neu = alt.replace(MUSTER, `$1?v=${v}`);
    if (neu !== alt) { fs.writeFileSync(p, neu); geaendert = true; }
  }
  return { v, geaendert };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { v, geaendert } = versionenSetzen();
  console.log(`Version ${v}${geaendert ? ' gesetzt' : ' (unverändert)'}`);
}
