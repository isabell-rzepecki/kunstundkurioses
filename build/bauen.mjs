#!/usr/bin/env node
// Build-Skript für „Kunst & Kurioses“.
// Liest Klartext-Inhalte aus private/ (nie im Repo!), verschlüsselt sie und
// schreibt nur verschlüsselte Dateien nach docs/data/ (das liefert GitHub Pages aus).
//
// Aufruf:  npm run bauen            (normal)
//          npm run bauen -- --neu   (alle Türchen neu verschlüsseln, ignoriert Cache)

import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  normalisiere, antwortString, b64, zufall, aesSchluessel, schluesselAusAntwort,
  verschluesseln, entschluesseln, text2bytes, bytes2text, xorAlle,
} from '../docs/js/kern.js';

const BUILD_VERSION = '3';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PRIV = path.join(ROOT, 'private');
const VORL = path.join(ROOT, 'vorlagen');
const OUT = path.join(ROOT, 'docs', 'data');
const CACHE_DATEI = path.join(PRIV, '.build-cache.json');
const NEU = process.argv.includes('--neu');

const ITER_TEXT = 150000;   // Freitext: teuer, damit Raten per Skript mühsam ist
const ITER_CODE = 300000;   // Finalcode
const ITER_WAHL = 2000;     // Auswahl/Zuordnung/Memory: Antwortraum ist ohnehin klein

const nn = (n) => String(n).padStart(2, '0');
const farbe = (c, s) => (process.stdout.isTTY ? `\x1b[${c}m${s}\x1b[0m` : s);
const gruen = (s) => farbe(32, s), rot = (s) => farbe(31, s), gelb = (s) => farbe(33, s), grau = (s) => farbe(90, s);

// ---------------------------------------------------------------- Einrichten
function einrichten() {
  let neu = false;
  for (const d of ['', 'mayla', 'medien']) fs.mkdirSync(path.join(PRIV, d), { recursive: true });
  for (let n = 1; n <= 24; n++) {
    fs.mkdirSync(path.join(PRIV, 'medien', `tuer-${nn(n)}`), { recursive: true });
    const ziel = path.join(PRIV, `tuer-${nn(n)}.json`);
    if (!fs.existsSync(ziel)) {
      fs.copyFileSync(path.join(VORL, `tuer-${nn(n)}.json`), ziel);
      neu = true;
    }
  }
  const einst = path.join(PRIV, 'einstellungen.json');
  if (!fs.existsSync(einst)) { fs.copyFileSync(path.join(VORL, 'einstellungen.json'), einst); neu = true; }
  const bsp = path.join(PRIV, 'beispiele');
  if (!fs.existsSync(bsp)) {
    fs.mkdirSync(bsp);
    for (const f of fs.readdirSync(path.join(VORL, 'beispiele'))) fs.copyFileSync(path.join(VORL, 'beispiele', f), path.join(bsp, f));
  }
  return neu;
}

// ---------------------------------------------------------------- Prüfen
function todoStellen(obj, pfad = '') {
  const out = [];
  if (typeof obj === 'string') {
    if (/TODO/.test(obj)) out.push(pfad || '(Text)');
  } else if (Array.isArray(obj)) {
    obj.forEach((v, i) => out.push(...todoStellen(v, `${pfad}[${i}]`)));
  } else if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith('_')) continue; // Kommentarfelder
      if (k === 'unterschrift' || k === 'frage' || k === 'einheit' || k === 'hinweis' || k === 'anleitung') {
        if (typeof v === 'string' && /TODO/.test(v)) out.push(`${pfad}.${k}`);
        continue; // optionale Felder dürfen leer sein
      }
      if (k === 'link') {
        if (v && typeof v === 'object' && v.url && /TODO/.test(v.url + (v.text || ''))) out.push(`${pfad}.link`);
        continue; // Link optional
      }
      out.push(...todoStellen(v, pfad ? `${pfad}.${k}` : k));
    }
  }
  return out;
}

const maylaGewarnt = new Set();
function maylaDatei(n) {
  // Tür 24: Finale-Foto darf auch mayla-finale.jpg heißen und auch im Medienordner der Tür liegen
  const ordner = [path.join(PRIV, 'mayla'), ...(n === 24 ? [path.join(PRIV, 'medien', 'tuer-24')] : [])].filter((d) => fs.existsSync(d));
  if (!ordner.length) return null;
  // Liegen mehrere Dateien da (z. B. alte .jpg und neue .png), gewinnt die zuletzt geänderte
  const alle = ordner.flatMap((dir) => fs.readdirSync(dir).filter((x) => new RegExp(`^mayla[-_ ]?(${nn(n)}${n === 24 ? '|finale' : ''})\\.(jpe?g|png|webp|heic)$`, 'i').test(x)).map((x) => path.join(dir, x))).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  if (alle.length > 1 && !maylaGewarnt.has(n)) { maylaGewarnt.add(n); warnungen.push(`Tür ${n}: mehrere Mayla-Fotos gefunden (${alle.map((x) => path.basename(x)).join(', ')}) – verwendet wird das neueste: ${path.basename(alle[0])}`); }
  return alle[0] || null;
}

function ordnerInhalt(dir) {
  try { return fs.readdirSync(dir).filter((x) => !x.startsWith('.')); } catch { return []; }
}

function medienPfad(n, datei) {
  const genau = path.join(PRIV, 'medien', `tuer-${nn(n)}`, datei);
  if (fs.existsSync(genau)) return genau;
  // Nachsichtig suchen: Groß-/Kleinschreibung, doppelte Endung (bild.jpg.jpg), andere Bild-Endung (.jpeg/.png/…),
  // Ordner „tuer-9“, „tuer09“ oder „tür-09“
  const bildEndung = /\.(jpe?g|png|webp|jfif|heic|avif)$/i;
  const kern = (x) => {
    let k = x.toLowerCase().normalize('NFC').trim();
    while (/\.[a-z0-9]{2,4}\.[a-z0-9]{2,4}$/.test(k) && bildEndung.test(k.replace(/\.[a-z0-9]{2,4}$/, ''))) k = k.replace(/\.[a-z0-9]{2,4}$/, '');
    return bildEndung.test(k) ? k.replace(bildEndung, '.bild') : k;
  };
  const ziel = kern(datei);
  const ordner = ordnerInhalt(path.join(PRIV, 'medien')).filter((o) => new RegExp(`^(tuer|tür|tuer )[-_ ]?0?${n}$`, 'i').test(o.normalize('NFC')));
  for (const o of [`tuer-${nn(n)}`, ...ordner]) {
    const treffer = ordnerInhalt(path.join(PRIV, 'medien', o)).find((x) => kern(x) === ziel);
    if (treffer) return path.join(PRIV, 'medien', o, treffer);
  }
  return genau;
}

/** Linien-Zuordnung: Porträt anhand des Namens im Dateinamen finden (z. B. „Salvador_Dali.jpg“). */
const ohneAkzent = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss');
function portraetDatei(n, name) {
  const woerter = ohneAkzent(name).split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
  const ordner = [`tuer-${nn(n)}`, ...ordnerInhalt(path.join(PRIV, 'medien')).filter((o) => new RegExp(`^(tuer|tür|tuer )[-_ ]?0?${n}$`, 'i').test(o.normalize('NFC')))];
  let best = null, punkte = 0;
  for (const o of ordner) for (const d of ordnerInhalt(path.join(PRIV, 'medien', o))) {
    if (!/\.(jpe?g|png|webp|jfif|heic|avif)$/i.test(d)) continue;
    const k = ohneAkzent(d);
    const p = woerter.filter((w) => k.includes(w)).length;
    if (p > punkte) { punkte = p; best = path.join(PRIV, 'medien', o, d); }
  }
  return best;
}

/** Alle Dateien sammeln, die eine Tür referenziert (für Existenzprüfung & Hash). */
function referenzierteDateien(n, t) {
  const liste = [];
  for (const m of t.medien || []) { if (m.datei) liste.push(m.datei); if (Array.isArray(m.dateien)) liste.push(...m.dateien); }
  const a = t.antwort || {};
  if (a.typ === 'zuordnung') for (const l of a.links || []) { if (l.audio) liste.push(l.audio); if (l.bild) liste.push(l.bild); }
  if (a.typ === 'memory') {
    for (const p of a.paare || []) if (p.bild) liste.push(p.bild);
    for (const k of ['musik', 'hintergrund', 'aufdecken']) if (a[k]) liste.push(a[k]);
  }
  if (a.typ === 'bilder') for (const b of a.bilder || []) if (b.datei) liste.push(b.datei);
  if (a.typ === 'ziehen') for (const w of a.werke || []) if (w.bild) liste.push(w.bild);
  if (a.typ === 'schiebe' && a.bild) liste.push(a.bild);
  if (a.typ === 'wimmel' && a.bild) liste.push(a.bild);
  if (/\.mp3$/i.test(t.hintergrundmusik || '')) liste.push(t.hintergrundmusik);
  if (a.typ === 'auktion') for (const w of Object.values(a.werke || {})) if (w?.bild) liste.push(w.bild);
  if (a.typ === 'linien') for (const p of a.paare || []) { const d = p.bild || portraetDatei(n, p.name || ''); if (d) liste.push(path.basename(d)); }
  if (a.typ === 'quiz') { for (const w of a.werke || []) if (w.bild) liste.push(w.bild); for (const k of ['musik', 'tonRichtig', 'tonFalsch']) if (a[k]) liste.push(a[k]); }
  if (t.loesung?.geschenk?.bild) liste.push(t.loesung.geschenk.bild);
  if (t.loesung?.audio) liste.push(t.loesung.audio);
  for (const b of t.loesung?.bilder || []) if (b?.datei) liste.push(b.datei);
  return liste.filter((d) => typeof d === 'string' && !/TODO/.test(d)).map((d) => medienPfad(n, d));
}

function pruefe(n, t) {
  const fehler = [];
  const todos = todoStellen(t);
  if (todos.length) fehler.push(`noch offen: ${todos.slice(0, 4).join(', ')}${todos.length > 4 ? ` (+${todos.length - 4})` : ''}`);
  for (const k of ['titel', 'aufgabe']) if (!String(t[k] ?? '').trim()) fehler.push(`${k} ist leer`);
  const a = t.antwort || {};
  if (n !== 24 && a.typ !== 'deutung' && !String(t.loesung?.text ?? '').trim()) fehler.push('loesung.text ist leer');
  const typen = ['freitext', 'auswahl', 'schaetzung', 'zuordnung', 'memory', 'bilder', 'finalcode', 'deutung', 'quiz', 'regler', 'linien', 'wahrfalsch', 'ziehen', 'auktion', 'schiebe', 'wimmel', 'buchstaben'];
  if (!typen.includes(a.typ)) fehler.push(`antwort.typ muss einer von ${typen.join('/')} sein`);
  const liste = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  if (a.typ === 'freitext' && Array.isArray(a.felder)) {
    for (const [i, f] of a.felder.entries()) {
      if (!String(f?.name ?? '').trim()) fehler.push(`antwort.felder[${i}].name ist leer`);
      if (!liste(f?.richtig).length) fehler.push(`antwort.felder[${i}].richtig fehlt`);
    }
    for (const [i, b] of (a.beinahe || []).entries())
      if (!(Number.isInteger(b?.feld) && b.feld >= 1 && b.feld <= a.felder.length) || !String(b?.antwort ?? '').trim() || !String(b?.meldung ?? '').trim()) fehler.push(`antwort.beinahe[${i}] braucht feld (Nummer), antwort und meldung`);
  } else if (['freitext', 'finalcode'].includes(a.typ) && !liste(a.richtig).length) fehler.push('antwort.richtig fehlt');
  if (a.typ === 'auswahl' && !(a.optionen || []).includes(a.richtig)) fehler.push('antwort.richtig muss genau einer der Optionen entsprechen');
  if (a.typ === 'schaetzung' && !(a.bereiche || []).includes(a.richtig)) fehler.push('antwort.richtig muss genau einem der Bereiche entsprechen');
  if (a.typ === 'zuordnung' && !(a.links || []).length) fehler.push('antwort.links fehlt');
  if (a.typ === 'zuordnung' && Array.isArray(a.beschreibungen)) {
    for (const [i, l] of (a.links || []).entries())
      if (!(Number.isInteger(l.richtig) && l.richtig >= 1 && l.richtig <= a.beschreibungen.length)) fehler.push(`antwort.links[${i}].richtig muss eine Nummer von 1 bis ${a.beschreibungen.length} sein`);
  }
  if (a.typ === 'regler') {
    if (!(a.fragen || []).length) fehler.push('antwort.fragen fehlt');
    for (const [i, f] of (a.fragen || []).entries()) {
      const zahlen = [f?.min, f?.max, f?.richtigVon, f?.richtigBis];
      if (!String(f?.frage ?? '').trim()) fehler.push(`antwort.fragen[${i}].frage ist leer`);
      if (!zahlen.every(Number.isInteger)) fehler.push(`antwort.fragen[${i}]: min, max, richtigVon, richtigBis müssen ganze Zahlen sein`);
      else if (!(f.min <= f.richtigVon && f.richtigVon <= f.richtigBis && f.richtigBis <= f.max)) fehler.push(`antwort.fragen[${i}]: es muss gelten min ≤ richtigVon ≤ richtigBis ≤ max`);
    }
  }
  if (a.typ === 'quiz') {
    if (!(a.werke || []).length) fehler.push('antwort.werke fehlt');
    for (const [i, w] of (a.werke || []).entries()) {
      if (!w?.bild) fehler.push(`antwort.werke[${i}].bild fehlt`);
      if (!(w?.optionen || []).includes(w?.richtig)) fehler.push(`antwort.werke[${i}].richtig muss genau einer der Optionen entsprechen`);
    }
  }
  if (a.typ === 'linien') {
    if ((a.paare || []).length < 3) fehler.push('Linien-Zuordnung braucht mindestens 3 Paare');
    for (const [i, p] of (a.paare || []).entries()) {
      if (!String(p?.name ?? '').trim() || !String(p?.marotte ?? '').trim()) fehler.push(`antwort.paare[${i}] braucht name und marotte`);
      else if (!p.bild && !portraetDatei(n, p.name)) fehler.push(`Porträt für „${p.name}“ fehlt: eine Bilddatei mit dem Namen im Dateinamen in private/medien/tuer-${nn(n)}/ ablegen`);
    }
  }
  if (a.typ === 'auktion') {
    const w = a.werke || {};
    for (const [k, x] of Object.entries(w)) if (!x?.bild || !x?.kuenstler || !x?.titel || typeof x?.usd !== 'number' || !x?.preis) fehler.push(`antwort.werke.${k} braucht bild, kuenstler, titel, usd (Zahl in Mio.) und preis (Text)`);
    if (!(a.saetze || []).length) fehler.push('antwort.saetze fehlt');
    for (const [s, satz] of (a.saetze || []).entries()) for (const [r, p] of (satz || []).entries()) {
      if (!Array.isArray(p) || p.length !== 2 || !w[p[0]] || !w[p[1]]) fehler.push(`antwort.saetze[${s}][${r}] muss zwei Werk-Kürzel enthalten`);
      else if (!(w[p[0]].usd > w[p[1]].usd)) fehler.push(`antwort.saetze[${s}][${r}]: „${p[0]}“ steht vorn, ist aber nicht teurer als „${p[1]}“`);
    }
    for (const [i, x] of (t.loesung?.abschnitte || []).entries()) if (!w[x?.werk]) fehler.push(`loesung.abschnitte[${i}].werk muss ein Werk-Kürzel sein`);
  }
  if (a.typ === 'bilder' && a.einzeln) {
    for (const [i, b] of (a.bilder || []).entries()) if (!b?.datei || !liste(b.richtig).length) fehler.push(`antwort.bilder[${i}] braucht datei und richtig`);
    for (const [i, x] of (t.loesung?.abschnitte || []).entries()) if (!(Number.isInteger(x?.werk) && x.werk >= 1 && x.werk <= (a.bilder || []).length)) fehler.push(`loesung.abschnitte[${i}].werk muss eine Bild-Nummer sein`);
  }
  if (a.typ === 'wimmel') {
    if (!a.bild) fehler.push('antwort.bild fehlt (das Wimmelbild)');
    const b = a.bereich || {};
    if (![b.x, b.y, b.breite, b.hoehe].every((v) => Number.isFinite(v) && v >= 0) || !(b.breite > 0 && b.hoehe > 0)) fehler.push('antwort.bereich braucht x, y, breite, hoehe (Trefferbereich in Pixeln im Original)');
  }
  if (a.typ === 'schiebe') {
    if (!a.bild) fehler.push('antwort.bild fehlt (das Cover fürs Puzzle)');
    if (!liste(a.richtig).length) fehler.push('antwort.richtig braucht mindestens eine Antwort');
  }
  if (a.typ === 'ziehen') {
    if ((a.werke || []).length < 2) fehler.push('antwort.werke braucht mindestens 2 Einträge');
    for (const [i, w] of (a.werke || []).entries()) if (!w?.bild || !String(w?.stil ?? '').trim()) fehler.push(`antwort.werke[${i}] braucht bild und stil`);
    const stile = (a.werke || []).map((w) => w?.stil);
    if (new Set(stile).size !== stile.length) fehler.push('Jeder Stil darf nur einmal vorkommen');
    for (const [i, x] of (t.loesung?.abschnitte || []).entries()) if (!(Number.isInteger(x?.werk) && x.werk >= 1 && x.werk <= (a.werke || []).length)) fehler.push(`loesung.abschnitte[${i}].werk muss eine Werk-Nummer sein`);
  }
  if (a.typ === 'wahrfalsch') {
    if ((a.aussagen || []).length < 2) fehler.push('antwort.aussagen braucht mindestens 2 Einträge');
    for (const [i, x] of (a.aussagen || []).entries())
      if (!String(x?.text ?? '').trim() || typeof x?.wahr !== 'boolean') fehler.push(`antwort.aussagen[${i}] braucht text und "wahr": true oder false`);
  }
  if (a.typ === 'memory' && (a.paare || []).length < 2) fehler.push('Memory braucht mindestens 2 Paare');
  if (a.typ === 'bilder') {
    for (const [i, b] of (a.bilder || []).entries())
      for (const f of a.felder || []) if (!liste(b.antworten?.[f]).length) fehler.push(`bilder[${i}]: Antwort für „${f}“ fehlt`);
  }
  if (a.typ === 'deutung') {
    if (!(a.felder || []).length) fehler.push('antwort.felder fehlt');
    for (const [i, f] of (a.felder || []).entries()) {
      if (!String(f?.name ?? '').trim()) fehler.push(`antwort.felder[${i}].name ist leer`);
      if (!String(f?.meins ?? '').trim()) fehler.push(`antwort.felder[${i}].meins ist leer`);
    }
  }
  if (n === 24 && !['finalcode', 'buchstaben'].includes(a.typ)) fehler.push('Tür 24 muss den Typ „buchstaben“ (oder „finalcode“) haben');
  if (n === 24 && a.typ === 'finalcode' && !t.loesung?.geschenk) fehler.push('loesung.geschenk fehlt');
  if (a.typ === 'buchstaben') {
    const w = String(a.satz || '').trim().split(/\s+/).filter(Boolean);
    if (!w.length) fehler.push('antwort.satz fehlt (der Lösungssatz)');
    for (const x of w) if (!/^[a-z]+$/.test(normalisiere(x)) || normalisiere(x).length !== x.length) fehler.push(`antwort.satz: „${x}“ – bitte nur A–Z (Umlaute ausschreiben: UE statt Ü)`);
    const l = t.loesung?.wahl;
    if (l && !(l.sofort?.knopf && l.sofort?.text && l.spaeter?.knopf && l.spaeter?.text)) fehler.push('loesung.wahl braucht sofort {knopf, text} und spaeter {knopf, text, link}');
  }
  if (n === 24 && a.typ === 'buchstaben' && !maylaDatei(n)) warnungen.push('Tür 24: kein Finale-Foto gefunden (erwartet private/mayla/mayla-finale.jpg oder private/medien/tuer-24/mayla-finale.jpg) – das Finale erscheint ohne Foto.');
  if (n !== 24 && !maylaDatei(n)) {
    const da = ordnerInhalt(path.join(PRIV, 'mayla')).filter((x) => x.toLowerCase().includes(`mayla-${nn(n)}`) || x.toLowerCase().includes(`mayla-${n}.`) || x.toLowerCase().includes(`mayla ${n}`));
    fehler.push(`Mayla-Foto fehlt: erwartet private/mayla/mayla-${nn(n)}.jpg (oder .jpeg/.png/.webp)` + (da.length ? ` – gefunden wurde aber: ${da.join(', ')}` : ''));
  }
  for (const f of referenzierteDateien(n, t)) {
    if (fs.existsSync(f)) continue;
    const da = ordnerInhalt(path.dirname(f));
    fehler.push(`Datei fehlt: ${path.relative(ROOT, f)}` + (da.length ? ` – im Ordner liegen: ${da.join(', ')}` : ' – der Ordner ist leer'));
  }
  return fehler;
}

// ---------------------------------------------------------------- Medien
let sharp = null;
async function ladeSharp() {
  try { sharp = (await import('sharp')).default; } catch {
    console.error(rot('\n„sharp“ (Bildverkleinerung) ist nicht installiert. Bitte einmal  npm install  ausführen.\n'));
    process.exit(1);
  }
}

async function bildDataUrl(datei, maxKante, qualitaet = 80) {
  // .rotate() dreht nach EXIF; sharp entfernt dabei alle Metadaten (GPS, Kamera, Dateiname …)
  const buf = await sharp(datei).rotate()
    .resize({ width: maxKante, height: maxKante, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: qualitaet }).toBuffer();
  return 'data:image/webp;base64,' + buf.toString('base64');
}

async function zoomStufen(datei, fokus = [0.5, 0.5], stufen = [8, 4, 2, 1]) {
  const img = sharp(datei).rotate();
  const { data, info } = await img.toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const out = [];
  for (const f of stufen) {
    const w = Math.max(16, Math.round(W / f)), h = Math.max(16, Math.round(H / f));
    const left = Math.min(W - w, Math.max(0, Math.round(fokus[0] * W - w / 2)));
    const top = Math.min(H - h, Math.max(0, Math.round(fokus[1] * H - h / 2)));
    const buf = await sharp(data).extract({ left, top, width: w, height: h })
      .resize({ width: 1200, height: 1200, fit: 'inside' }).webp({ quality: 80 }).toBuffer();
    out.push('data:image/webp;base64,' + buf.toString('base64'));
  }
  return out;
}

/** ID3-Tags (Titel, Interpret …) aus MP3 entfernen, damit sie nichts verraten. */
function mp3OhneTags(buf) {
  let start = 0, ende = buf.length;
  while (buf.length - start > 10 && buf.toString('latin1', start, start + 3) === 'ID3') {
    const size = ((buf[start + 6] & 0x7f) << 21) | ((buf[start + 7] & 0x7f) << 14) | ((buf[start + 8] & 0x7f) << 7) | (buf[start + 9] & 0x7f);
    const footer = buf[start + 5] & 0x10 ? 10 : 0;
    start += 10 + size + footer;
  }
  if (ende - start > 128 && buf.toString('latin1', ende - 128, ende - 125) === 'TAG') ende -= 128;
  // APEv2-Tag am Ende (manche Programme schreiben Titel dort hinein)
  if (ende - start > 32 && buf.toString('latin1', ende - 32, ende - 24) === 'APETAGEX') {
    const groesse = buf.readUInt32LE(ende - 20), mitKopf = buf.readUInt32LE(ende - 12) & 0x80000000;
    ende -= groesse + (mitKopf ? 32 : 0);
  }
  return buf.subarray(start, Math.max(start, ende));
}

const MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' };
const warnungen = [];
function dateiDataUrl(n, datei) {
  const ext = path.extname(datei).slice(1).toLowerCase();
  let buf = fs.readFileSync(datei);
  if (ext === 'mp3') buf = mp3OhneTags(buf);
  else if (['m4a', 'aac', 'ogg', 'wav', 'mp4', 'mov', 'webm'].includes(ext))
    warnungen.push(`Tür ${n}: ${path.basename(datei)} – Metadaten (z. B. Songtitel) können nur bei MP3 automatisch entfernt werden. Am besten MP3 verwenden.`);
  if (buf.length > 3 * 1024 * 1024) warnungen.push(`Tür ${n}: ${path.basename(datei)} ist ${(buf.length / 1048576).toFixed(1)} MB groß – kürzer/kleiner wäre handyfreundlicher.`);
  return `data:${MIME[ext] || 'application/octet-stream'};base64,` + buf.toString('base64');
}

// ---------------------------------------------------------------- Mischen
function mische(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = zufall(4).reduce((x, y) => x * 256 + y, 0) % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------- Eine Tür bauen
async function baueTuer(n, t) {
  const a = t.antwort;
  const liste = (x) => (Array.isArray(x) ? x : [x]);
  const teile = []; // { varianten: [antwortString...], iter }
  let oeffentlich;
  const M = (d) => medienPfad(n, d);

  let offen = false; // Typ „deutung“: kein Richtig/Falsch – jede vollständige Eingabe öffnet die Auflösung
  switch (a.typ) {
    case 'deutung':
      oeffentlich = { typ: 'deutung', frage: a.frage || '', felder: a.felder.map((f) => ({ name: f.name, hinweis: f.hinweis || '' })) };
      offen = true;
      break;
    case 'freitext':
      if (Array.isArray(a.felder)) {
        // Mehrere Felder (z. B. Künstler + Titel): jedes Feld ist ein eigener Teil
        for (const f of a.felder) teile.push({ varianten: liste(f.richtig).map(antwortString.text), iter: ITER_TEXT });
        // „Beinahe“-Antworten: nur als gesalzener Hash, damit sie nicht im Klartext stehen
        const beinahe = (a.beinahe || []).map((b) => {
          const salz = b64(zufall(16));
          return { feld: b.feld - 1, salz, hash: createHash('sha256').update(salz + antwortString.text(b.antwort)).digest('hex'), meldung: b.meldung };
        });
        const teilRichtig = a.felder.map((f) => f.nurDiesesRichtig || '');
        oeffentlich = { typ: 'freitext', frage: a.frage || '', felder: a.felder.map((f) => f.name), teilRichtig, beinahe: beinahe.length ? beinahe : undefined, reihenfolgeEgal: a.reihenfolgeEgal ? true : undefined };
      } else {
        oeffentlich = { typ: 'freitext', frage: a.frage || '' };
        teile.push({ varianten: liste(a.richtig).map(antwortString.text), iter: ITER_TEXT });
      }
      break;
    case 'buchstaben': {
      // Grand Finale: Buchstaben einzeln aufdecken. Pro Buchstabe A–Z eine verschlüsselte Positionsliste
      // (Schlüssel per PBKDF2 aus dem Buchstaben), Reihenfolge je Buchstabe fest zufällig gemischt.
      // Der Inhalt öffnet sich nur mit dem ganzen Satz.
      const woerter = String(a.satz).trim().split(/\s+/).map((w) => normalisiere(w).toUpperCase());
      const zeichen = woerter.join('');
      const pos = {};
      [...zeichen].forEach((z, i) => (pos[z] ||= []).push(i));
      const laenge = JSON.stringify([...Array(zeichen.length).keys()]).length; // gleich lange Klartexte → keine Längen-Hinweise
      const buchstaben = {};
      for (const z of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
        const salz = zufall(16);
        const k = await schluesselAusAntwort(antwortString.wahl('b' + z), salz, ITER_WAHL);
        const roh = JSON.stringify(mische(pos[z] || [])).padEnd(laenge, ' ');
        buchstaben[z] = { s: b64(salz), d: b64(await verschluesseln(k, text2bytes(roh))) };
      }
      teile.push({ varianten: [zeichen, ...liste(a.richtig)].map(antwortString.text), iter: ITER_CODE });
      oeffentlich = { typ: 'buchstaben', gruppen: woerter.map((w) => w.length), iter: ITER_WAHL, buchstaben,
        falschBuchstabe: liste(a.falschBuchstabe).map(String), falschSatz: (t.falschMeldungen || []).filter((x) => typeof x === 'string'), knopfWissen: a.knopfWissen || 'Ich weiß es!' };
      break;
    }
    case 'finalcode':
      oeffentlich = { typ: 'finalcode', frage: a.frage || '', hinweis: a.hinweis || '' };
      teile.push({ varianten: liste(a.richtig).map(antwortString.text), iter: ITER_CODE });
      break;
    case 'auswahl':
      oeffentlich = { typ: 'auswahl', frage: a.frage || '', optionen: a.mischen ? mische(a.optionen) : a.optionen, sofort: !!a.sofort };
      teile.push({ varianten: [antwortString.wahl(a.richtig)], iter: ITER_WAHL });
      break;
    case 'schaetzung':
      oeffentlich = { typ: 'schaetzung', frage: a.frage || '', einheit: a.einheit || '', optionen: a.bereiche };
      teile.push({ varianten: [antwortString.wahl(a.richtig)], iter: ITER_WAHL });
      break;
    case 'zuordnung': {
      // Variante „Beschreibungen“: richtig = Nummer der Beschreibung; Schnipsel werden fest gemischt
      const besch = Array.isArray(a.beschreibungen) ? a.beschreibungen : null;
      const richtigText = (l) => (besch ? besch[l.richtig - 1] : l.richtig);
      let quelle = a.links;
      if (besch || a.linksMischen) {
        const schluessel = (l) => createHash('sha256').update(`${n}|`).update(l.audio ? fs.readFileSync(M(l.audio)) : Buffer.from(String(l.bild || l.text))).digest('hex');
        quelle = [...a.links].map((l) => [schluessel(l), l]).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map((x) => x[1]);
      }
      const rechts = mische([...new Set([...quelle.map(richtigText), ...(a.koeder || [])])]);
      const links = [];
      for (const l of quelle) {
        links.push({
          text: l.text || '',
          audio: l.audio ? dateiDataUrl(n, M(l.audio)) : undefined,
          bild: l.bild ? await bildDataUrl(M(l.bild), 900) : undefined,
        });
        teile.push({ varianten: [antwortString.wahl(richtigText(l))], iter: ITER_WAHL });
      }
      oeffentlich = { typ: 'zuordnung', frage: a.frage || '', anleitung: a.anleitung || '', links, rechts, darstellung: besch ? 'beschreibungen' : undefined };
      break;
    }
    case 'memory': {
      // Feste Kennungen (aus Tür + Inhalt abgeleitet): Neu-Bauen erhält den gespeicherten Fortschritt.
      const festId = (s) => Array.from(createHash('sha256').update(s).digest().subarray(0, 6), (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
      const paare = a.paare.map((p, i) => ({ ...p, bildId: festId(`bild|${n}|${i}|${p.bild}`), textId: festId(`text|${n}|${p.text}`) }));
      const bilder = [...paare].sort((x, y) => (x.bildId < y.bildId ? -1 : 1));
      for (const p of bilder) teile.push({ varianten: [antwortString.paar(p.textId)], iter: ITER_WAHL });
      const karten = [];
      for (const p of bilder) karten.push({ id: p.bildId, art: 'bild', src: await bildDataUrl(M(p.bild), 1100) });
      for (const p of paare) karten.push({ id: p.textId, art: 'text', text: p.text });
      // bildReihenfolge = Reihenfolge der Teile (Teil i gehört zu Bildkarte i)
      const ton = {};
      for (const k of ['musik', 'hintergrund', 'aufdecken']) if (a[k]) ton[k] = dateiDataUrl(n, M(a[k]));
      oeffentlich = { typ: 'memory', frage: a.frage || '', bildReihenfolge: bilder.map((p) => p.bildId), karten: mische(karten), ton };
      break;
    }
    case 'regler': {
      // Jede Frage ist ein Teil; richtig ist jeder Wert im Zielbereich.
      // Wärme-Stufen nur als gesalzene, gemischte Kurz-Hashes – die Zahlen selbst stehen nirgends.
      const fragen = [];
      for (const f of a.fragen) {
        // „exakt“ wird mit dem Schlüssel dieses Teils verschlüsselt: lesbar erst, wenn der Wert im Zielbereich liegt
        teile.push({ varianten: Array.from({ length: f.richtigBis - f.richtigVon + 1 }, (_, k) => antwortString.wahl(String(f.richtigVon + k))), iter: ITER_TEXT, geheim: f.exakt != null ? String(f.exakt) : undefined });
        const mitte = (f.richtigVon + f.richtigBis) / 2, tol = Math.max((f.richtigBis - f.richtigVon) / 2, 0.5);
        const salz = b64(zufall(16));
        const h = (v) => createHash('sha256').update(salz + antwortString.wahl(String(v))).digest('hex').slice(0, 10);
        const heiss = [], lauwarm = [];
        for (let v = f.min; v <= f.max; v++) {
          if (v >= f.richtigVon && v <= f.richtigBis) continue;
          const d = Math.abs(v - mitte);
          if (d <= 2 * tol) heiss.push(h(v)); else if (d <= 4 * tol) lauwarm.push(h(v));
        }
        fragen.push({ frage: f.frage, min: f.min, max: f.max, start: Number.isInteger(f.start) ? f.start : Math.round((f.min + f.max) / 2), schritt: f.schritt || 1, einheit: f.einheit || '', salz, heiss: mische(heiss), lauwarm: mische(lauwarm) });
      }
      oeffentlich = { typ: 'regler', frage: a.frage || '', fragen };
      break;
    }
    case 'quiz': {
      // Ein Werk nach dem anderen; jedes Werk ist ein eigener Teil, Optionen gemischt
      const werke = [];
      for (const w of a.werke) {
        // optionenFest: Knöpfe immer in derselben Reihenfolge (z. B. „Kunst“ | „Kann weg“)
        werke.push({ src: await bildDataUrl(M(w.bild), a.bildGroesse || 1400), optionen: a.optionenFest ? [...w.optionen] : mische(w.optionen) });
        teile.push({ varianten: [antwortString.wahl(w.richtig)], iter: ITER_WAHL });
      }
      const nurText = (x) => (Array.isArray(x) ? x.filter((s) => typeof s === 'string' && s.trim()) : []);
      const ton = {};
      for (const k of ['musik', 'tonRichtig', 'tonFalsch']) if (a[k]) ton[k] = dateiDataUrl(n, M(a[k]));
      if (a.ohneMusik) ton.ohneMusik = true;
      oeffentlich = { typ: 'quiz', frage: a.frage || '', werke, bestaetigung: nurText(a.bestaetigung), falsch: nurText(t.falschMeldungen), ton,
        wort: a.wort || undefined, ohneKommentar: a.ohneKommentar ? true : undefined, optionenFest: a.optionenFest ? true : undefined };
      break;
    }
    case 'ziehen': {
      // Stile bekommen feste, neutrale Kennungen s1…sN und eine feste, gemischte Anzeigereihenfolge
      const N = a.werke.length;
      const h = (s) => createHash('sha256').update(s).digest('hex');
      let salz = 0, ids, anzeige;
      for (;;) {
        const nachId = a.werke.map((w, i) => [h(`sid|${n}|${salz}|${w.stil}`), i]).sort((x, y) => (x[0] < y[0] ? -1 : 1));
        ids = new Array(N); nachId.forEach(([, i], k) => { ids[i] = `s${k + 1}`; });
        anzeige = a.werke.map((w, i) => [h(`sord|${n}|${salz}|${w.stil}`), i]).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map((x) => x[1]);
        const fest = (arr) => arr.filter((v, i) => v === i).length;
        if (fest(ids.map((x) => Number(x.slice(1)) - 1)) <= 1 && fest(anzeige) <= 1) break;
        salz++;
      }
      const werke = [];
      for (const w of a.werke) werke.push({ klein: await bildDataUrl(M(w.bild), 260, 76), gross: await bildDataUrl(M(w.bild), 1600, 82) });
      // Ein Teil pro Werk: Ablegen wird sofort geprüft, der Schlüssel entsteht aus allen Teilen zusammen
      for (const id of ids) teile.push({ varianten: [antwortString.wahl(id)], iter: ITER_WAHL });
      oeffentlich = { typ: 'ziehen', frage: a.frage || '', werke, stile: anzeige.map((i) => ({ id: ids[i], name: a.werke[i].stil })) };
      break;
    }
    case 'auktion': {
      // Neutrale Kennungen w1…wN, je Satz feste, zufällige Runden-Reihenfolge und Seiten.
      // Ein Teil mit einer Schlüsselhülle je bestandener Antwortkette („Satz|LRRLR“, mind. `mindestens` richtig).
      const h = (s) => createHash('sha256').update(s).digest('hex');
      const keys = Object.keys(a.werke);
      const idVon = {};
      keys.map((k) => [h(`aid|${n}|${a.werke[k].bild}`), k]).sort((x, y) => (x[0] < y[0] ? -1 : 1)).forEach(([, k], i) => { idVon[k] = `w${i + 1}`; });
      const mindestens = a.mindestens || 3;
      const saetze = [], varianten = [], gewinner = [];
      for (const [s, satz] of a.saetze.entries()) {
        let salz = 0, runden;
        for (;;) {
          runden = satz.map((p, r) => ({ p, r, o: h(`ord|${n}|${s}|${salz}|${r}`), links: parseInt(h(`seite|${n}|${s}|${salz}|${r}`).slice(0, 2), 16) % 2 === 0 }))
            .sort((x, y) => (x.o < y.o ? -1 : 1));
          const L = runden.filter((x) => x.links).length;
          if (L >= 2 && L <= runden.length - 2) break;
          salz++;
        }
        const kette = runden.map((x) => (x.links ? 'L' : 'R')).join('');
        saetze.push(runden.map((x) => (x.links ? [idVon[x.p[0]], idVon[x.p[1]]] : [idVon[x.p[1]], idVon[x.p[0]]])));
        gewinner.push(kette);
        for (let m = 0; m < 2 ** kette.length; m++) {
          const k = [...kette].map((c, i) => ((m >> i) & 1 ? (c === 'L' ? 'R' : 'L') : c)).join('');
          if ([...k].filter((c, i) => c === kette[i]).length >= mindestens) varianten.push(antwortString.wahl(`${s + 1}|${k}`));
        }
      }
      const werke = [];
      for (const k of keys.sort((x, y) => (idVon[x] < idVon[y] ? -1 : 1)))
        werke.push({ id: idVon[k], kuenstler: a.werke[k].kuenstler, titel: a.werke[k].titel, klein: await bildDataUrl(M(a.werke[k].bild), 400, 78), gross: await bildDataUrl(M(a.werke[k].bild), 1600, 82) });
      // Sofort-Rückmeldung je Runde: eine kleine Prüfung, die nur mit der richtigen Seite („Satz|Runde|L/R“) aufgeht.
      // Darin (verschlüsselt) die beiden Preise fürs Preisschild. Gewinner und Preise stehen nirgends im Klartext.
      const pruefungen = [];
      for (const [s, satz] of saetze.entries()) {
        const liste = [];
        for (const [r, paar] of satz.entries()) {
          const seite = gewinner[s][r];
          const roh = zufall(32), salz = zufall(16);
          const k = await schluesselAusAntwort(antwortString.wahl(`${s + 1}|${r + 1}|${seite}`), salz, ITER_WAHL);
          const preis = (id) => { const w = a.werke[keys.find((x) => idVon[x] === id)]; return { usd: w.usd, text: w.preis }; };
          liste.push({ salz: b64(salz), iter: ITER_WAHL, huellen: [b64(await verschluesseln(k, roh))],
            extra: b64(await verschluesseln(await aesSchluessel(roh), text2bytes(JSON.stringify(paar.map(preis))))) });
        }
        pruefungen.push(liste);
      }
      teile.push({ varianten, iter: ITER_CODE });
      oeffentlich = { typ: 'auktion', frage: a.frage || '', werke, saetze, pruefungen, mindestens, falsch: (t.falschMeldungen || []).filter((x) => typeof x === 'string') };
      break;
    }
    case 'wimmel': {
      // Wimmelbild: nicht hochskalieren, höchstens 5000 px breit; Trefferbereich mitskalieren.
      // Unsichtbares Raster (Zellen von `raster` px): jede Zelle, die den Bereich berührt, wrappt den Inhaltsschlüssel.
      const meta0 = await sharp(M(a.bild)).rotate().metadata();
      const hoch = (meta0.orientation || 1) >= 5;
      const W0 = hoch ? meta0.height : meta0.width, H0 = hoch ? meta0.width : meta0.height;
      const f = W0 > 5000 ? 5000 / W0 : 1;
      const W = Math.round(W0 * f), H = Math.round(H0 * f), R = a.raster || 15;
      const gross = await sharp(M(a.bild)).rotate().resize({ width: W, height: H, fit: 'fill' }).jpeg({ quality: 80, progressive: true, mozjpeg: true }).toBuffer();
      const klein = await sharp(M(a.bild)).rotate().resize({ width: Math.min(1600, W), withoutEnlargement: true }).jpeg({ quality: 75, progressive: true, mozjpeg: true }).toBuffer();
      const b = a.bereich, x0 = b.x * f, y0 = b.y * f, x1 = (b.x + b.breite) * f, y1 = (b.y + b.hoehe) * f;
      const varianten = [];
      for (let c = Math.floor(x0 / R); c <= Math.floor(x1 / R); c++) for (let r = Math.floor(y0 / R); r <= Math.floor(y1 / R); r++) varianten.push(antwortString.wahl(`c${c}r${r}`));
      teile.push({ varianten, iter: ITER_TEXT });
      oeffentlich = { typ: 'wimmel', bild: 'data:image/jpeg;base64,' + gross.toString('base64'), vorschau: 'data:image/jpeg;base64,' + klein.toString('base64'), breite: W, hoehe: H, raster: R, maxZoom: a.maxZoom || 8,
        hinweise: (a.hinweise || []).map(String), hinweisKnopf: a.hinweisKnopf || 'Tipp', falsch: (t.falschMeldungen || []).filter((x) => typeof x === 'string') };
      break;
    }
    case 'schiebe': {
      // Schiebepuzzle 3 × 3 (das Bild ist kein Geheimnis), danach Freitext; die Antwort öffnet den Inhalt
      const buf = await sharp(M(a.bild)).rotate().resize({ width: 900, height: 900, fit: 'cover', position: 'centre' }).webp({ quality: 82 }).toBuffer();
      teile.push({ varianten: liste(a.richtig).map(antwortString.text), iter: ITER_TEXT });
      oeffentlich = { typ: 'schiebe', bild: 'data:image/webp;base64,' + buf.toString('base64'), platzhalter: a.platzhalter || 'Deine Antwort', frage: '', frageNachher: a.frage || '', hinweis: a.hinweis || '', hinweisKnopf: a.hinweisKnopf || 'Tipp' };
      break;
    }
    case 'wahrfalsch': {
      // Ein Teil pro Aussage: so kann die Seite nach dem Prüfen sagen, wie viele stimmen (aber nicht welche)
      const optionen = a.optionen || ['Wahr', 'Erfunden'];
      for (const x of a.aussagen) teile.push({ varianten: [antwortString.wahl(x.wahr ? 'W' : 'E')], iter: ITER_WAHL });
      oeffentlich = { typ: 'wahrfalsch', frage: a.frage || '', optionen, aussagen: a.aussagen.map((x) => x.text) };
      break;
    }
    case 'linien': {
      // Feste, neutrale Kennungen m1…mN und feste Anzeigereihenfolge (aus Tür + Text abgeleitet, damit Neu-Bauen
      // den gespeicherten Fortschritt erhält). Weder Kennung noch Reihenfolge entsprechen der Lösungsreihenfolge.
      const N = a.paare.length;
      const h = (s) => createHash('sha256').update(s).digest('hex');
      let salz = 0, ids, anzeige;
      for (;;) {
        const nachId = a.paare.map((p, i) => [h(`id|${n}|${salz}|${p.marotte}`), i]).sort((x, y) => (x[0] < y[0] ? -1 : 1));
        ids = new Array(N); nachId.forEach(([, i], k) => { ids[i] = `m${k + 1}`; });
        anzeige = a.paare.map((p, i) => [h(`ord|${n}|${salz}|${p.marotte}`), i]).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map((x) => x[1]);
        const fest = (arr) => arr.filter((v, i) => v === i).length;
        if (fest(ids.map((x) => Number(x.slice(1)) - 1)) <= 1 && fest(anzeige) <= 1) break;
        salz++;
      }
      const personen = [];
      for (const p of a.paare) personen.push({ name: p.name, bild: await bildDataUrl(p.bild ? M(p.bild) : portraetDatei(n, p.name), 900, 80) });
      // Ein Teil pro Person: so kann die Seite richtige Linien einzeln erkennen und festhalten
      for (const id of ids) teile.push({ varianten: [antwortString.wahl(id)], iter: ITER_WAHL });
      oeffentlich = { typ: 'linien', frage: a.frage || '', personen, marotten: anzeige.map((i) => ({ id: ids[i], text: a.paare[i].marotte })) };
      break;
    }
    case 'bilder': {
      const bilder = [];
      for (const b of a.bilder) {
        if (a.einzeln) {
          // Ein Feld je Bild, einzeln prüfbar: Teilgeheimnis je Bild, gewrappt mit jeder akzeptierten Antwort
          bilder.push({ src: await bildDataUrl(M(b.datei), 1600, 82), unterschrift: '' });
          teile.push({ varianten: liste(b.richtig).map(antwortString.text), iter: ITER_TEXT });
          continue;
        }
        bilder.push({ src: await bildDataUrl(M(b.datei), 1200), unterschrift: b.unterschrift || '' });
        for (const f of a.felder) teile.push({ varianten: liste(b.antworten[f]).map(antwortString.text), iter: ITER_TEXT });
      }
      oeffentlich = a.einzeln
        ? { typ: 'bilder', einzeln: true, frage: a.frage || '', platzhalter: a.platzhalter || 'Künstler:in oder Titel', bilder, falsch: (t.falschMeldungen || []).filter((x) => typeof x === 'string') }
        : { typ: 'bilder', frage: a.frage || '', felder: a.felder, bilder };
      break;
    }
  }

  // Medien der Aufgabe
  const medien = [];
  for (const m of t.medien || []) {
    const vorher = medien.length;
    if (m.typ === 'bild') medien.push({ typ: 'bild', src: await bildDataUrl(M(m.datei), 1400), unterschrift: m.unterschrift || '' });
    else if (m.typ === 'audio') medien.push({ typ: 'audio', src: dateiDataUrl(n, M(m.datei)), unterschrift: m.unterschrift || '' });
    else if (m.typ === 'video') medien.push({ typ: 'video', src: dateiDataUrl(n, M(m.datei)), unterschrift: m.unterschrift || '' });
    else if (m.typ === 'youtube') medien.push({ typ: 'youtube', id: m.id, start: m.start || 0, unterschrift: m.unterschrift || '' });
    else if (m.typ === 'zoom' && Array.isArray(m.dateien)) {
      // Eigene Ausschnitte (stärkster Zoom zuerst); nie hochskaliert, Metadaten entfernt
      const stufen = [];
      for (const d of m.dateien) stufen.push(await bildDataUrl(M(d), 1800, 88));
      medien.push({ typ: 'zoom', stufen, eigene: true, unterschrift: m.unterschrift || '' });
    }
    else if (m.typ === 'zoom') medien.push({ typ: 'zoom', stufen: await zoomStufen(M(m.datei), m.fokus, m.stufen), unterschrift: m.unterschrift || '' });
    else if (m.typ === 'hinweise') medien.push({ typ: 'hinweise', liste: m.liste, start: m.start === 0 || m.beiFalsch ? 0 : 1, knopf: m.knopf || undefined, beiFalsch: m.beiFalsch ? true : undefined, unterschrift: m.unterschrift || '' });
    else if (m.typ === 'steckbriefe') medien.push({ typ: 'steckbriefe', liste: (m.liste || []).map((x) => ({ name: String(x.name || ''), text: String(x.text || '') })), unterschrift: m.unterschrift || '' });
    else warnungen.push(`Tür ${n}: unbekannter Medientyp „${m.typ}“ wird ignoriert`);
    if (m.ueberschrift && medien.length > vorher) medien[medien.length - 1].ueberschrift = String(m.ueberschrift);
  }

  const falsch = (Array.isArray(t.falschMeldungen) ? t.falschMeldungen : [])
    .map((x) => (typeof x === 'string' ? x : x && typeof x.text === 'string' ? (x.nurVorGanzemBild ? { text: x.text, vorGanz: true } : x.text) : ''))
    .filter((x) => (typeof x === 'string' ? x.trim() : x.text.trim()));
  const HINTERGRUND = ['orgel'];
  if (t.hintergrundmusik && !HINTERGRUND.includes(t.hintergrundmusik) && !/\.mp3$/i.test(t.hintergrundmusik)) warnungen.push(`Tür ${n}: hintergrundmusik „${t.hintergrundmusik}“ gibt es nicht (möglich: ${HINTERGRUND.join(', ')})`);
  // Hintergrundmusik: eingebaute Orgel oder eigene MP3 (ohne Tags, ohne Dateinamen mitverschlüsselt)
  const eigeneMusik = /\.mp3$/i.test(t.hintergrundmusik || '') ? { datei: dateiDataUrl(n, M(t.hintergrundmusik)), lautstaerke: t.musikLautstaerke ?? 0.4 } : null;
  const aufgabe = { titel: t.titel, untertitel: t.untertitel || '', text: t.aufgabe, medien, antwort: oeffentlich, falsch: falsch.length ? falsch : undefined, hintergrundmusik: eigeneMusik || (HINTERGRUND.includes(t.hintergrundmusik) ? t.hintergrundmusik : undefined) };

  // Lösung
  const l = t.loesung || {};
  const loesungBilder = [];
  for (const b of Array.isArray(l.bilder) ? l.bilder : []) {
    if (b?.datei) loesungBilder.push({ src: await bildDataUrl(M(b.datei), l.galerie ? 1600 : 1400, l.galerie ? 82 : 80), unterschrift: b.unterschrift || '' });
  }
  const loesung = {
    text: l.text || '',
    titel: l.titel || undefined,
    link: l.link?.url ? { url: l.link.url, text: l.link.text || 'Zum Nachlesen' } : null,
    youtube: l.youtube || null,
    audio: l.audio ? dateiDataUrl(n, M(l.audio)) : null,
    bilder: loesungBilder.length ? loesungBilder : undefined,
    textZuerst: l.textZuerst === true ? true : undefined,
    galerie: l.galerie === true ? true : undefined,
    abschnitte: Array.isArray(l.abschnitte) && ['ziehen', 'auktion', 'bilder'].includes(a.typ) ? await Promise.all(l.abschnitte.map(async (x) => ({
      titel: String(x.titel || ''), text: String(x.text || ''), bild: await bildDataUrl(M(a.typ === 'auktion' ? a.werke[x.werk].bild : a.typ === 'bilder' ? a.bilder[x.werk - 1].datei : a.werke[x.werk - 1].bild), 1200, 80),
    }))) : undefined,
    vergleich: a.typ === 'deutung' ? a.felder.map((f) => ({ name: f.name, meins: f.meins })) : undefined,
    foto: maylaDatei(n) ? await bildDataUrl(maylaDatei(n), 2000, 85) : null,
    wahl: a.typ === 'buchstaben' && l.wahl ? { sofort: { knopf: String(l.wahl.sofort.knopf), text: String(l.wahl.sofort.text) },
      spaeter: { knopf: String(l.wahl.spaeter.knopf), text: String(l.wahl.spaeter.text), link: String(l.wahl.spaeter.link || '') } } : undefined,
    geschenk: l.geschenk ? {
      titel: l.geschenk.titel || '', text: l.geschenk.text || '',
      bild: l.geschenk.bild ? await bildDataUrl(M(l.geschenk.bild), 1600, 85) : null,
    } : null,
  };

  // Verschlüsseln
  const aufgabeRoh = zufall(32);
  const aufgabeBlob = await verschluesseln(await aesSchluessel(aufgabeRoh), text2bytes(JSON.stringify(aufgabe)));
  const teilSchluessel = teile.map(() => zufall(32));
  const inhaltRoh = offen ? zufall(32) : xorAlle(teilSchluessel);
  const inhaltSchluessel = await aesSchluessel(inhaltRoh);
  const loesungBlob = await verschluesseln(inhaltSchluessel, text2bytes(JSON.stringify(loesung)));
  const meta = { tag: n, v: BUILD_VERSION, aufgabe: b64(aufgabeRoh), teile: [] };
  if (offen) meta.offen = b64(inhaltRoh);
  for (const [i, teil] of teile.entries()) {
    const salz = zufall(16);
    const huellen = [];
    for (const v of [...new Set(teil.varianten)]) {
      const k = await schluesselAusAntwort(v, salz, teil.iter);
      huellen.push(b64(await verschluesseln(k, teilSchluessel[i])));
    }
    meta.teile.push({ salz: b64(salz), iter: teil.iter, huellen: mische(huellen) });
    if (teil.geheim) meta.teile[i].extra = b64(await verschluesseln(await aesSchluessel(teilSchluessel[i]), text2bytes(teil.geheim)));
  }

  // Selbsttest: richtige Antwort (erste Variante je Teil) muss entschlüsseln
  const pruefTeile = [];
  for (const [i, teil] of teile.entries()) {
    const k = await schluesselAusAntwort(teil.varianten[0], Uint8Array.from(Buffer.from(meta.teile[i].salz, 'base64')), teil.iter);
    let ok = null;
    for (const h of meta.teile[i].huellen) { try { ok = await entschluesseln(k, Buffer.from(h, 'base64')); break; } catch {} }
    if (!ok) throw new Error(`Selbsttest Tür ${n} fehlgeschlagen`);
    pruefTeile.push(ok);
  }
  const test = JSON.parse(bytes2text(await entschluesseln(await aesSchluessel(offen ? inhaltRoh : xorAlle(pruefTeile)), loesungBlob)));
  if (test.text !== loesung.text) throw new Error(`Selbsttest Tür ${n} fehlgeschlagen`);

  fs.writeFileSync(path.join(OUT, `tuer-${nn(n)}.json`), JSON.stringify(meta));
  fs.writeFileSync(path.join(OUT, `tuer-${nn(n)}.aufgabe.bin`), aufgabeBlob);
  fs.writeFileSync(path.join(OUT, `tuer-${nn(n)}.loesung.bin`), loesungBlob);
  return { aufgabe };
}

// ---------------------------------------------------------------- Leck-Prüfung
function geheimnisse(n, t) {
  // Nur Dinge, die NICHT absichtlich in der Aufgabe stehen (Auswahl-Optionen stehen dort ja zwangsläufig).
  const g = [];
  const a = t.antwort || {};
  const liste = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  if (['freitext', 'finalcode'].includes(a.typ)) g.push(...liste(a.richtig));
  // Viele kurze Varianten (z. B. „schrei“) stecken auch in harmlosen Wörtern – nur die längeren prüfen
  const lang = (x) => liste(x).filter((v) => String(v).replace(/\s+/g, ' ').trim().length >= 9);
  if (a.typ === 'schiebe') g.push(...lang(a.richtig));
  if (a.typ === 'bilder' && a.einzeln) for (const b of a.bilder || []) g.push(...lang(b.richtig));
  if (a.typ === 'freitext' && Array.isArray(a.felder)) for (const f of a.felder) g.push(...liste(f?.richtig));
  if (a.typ === 'bilder') for (const b of a.bilder || []) for (const f of a.felder || []) g.push(...liste(b.antworten?.[f]));
  const l = t.loesung || {};
  if (l.text) g.push(l.text.slice(0, 40));
  if (l.titel) g.push(l.titel);
  if (a.typ === 'auktion') for (const w of Object.values(a.werke || {})) if (w?.preis) g.push(String(w.preis));
  if (['ziehen', 'auktion', 'bilder'].includes(a.typ)) for (const x of l.abschnitte || []) if (x?.titel) g.push(String(x.titel).slice(0, 40));
  if (l.link?.url) g.push(l.link.url);
  if (a.typ === 'deutung') for (const f of a.felder || []) if (f?.meins) g.push(String(f.meins).slice(0, 40));
  if (a.typ === 'buchstaben') g.push(String(a.satz || ''), normalisiere(a.satz), ...liste(a.richtig));
  for (const w of [l.wahl?.sofort?.text, l.wahl?.spaeter?.text]) if (w) g.push(String(w).slice(0, 40));
  if (l.geschenk?.text) g.push(l.geschenk.text.slice(0, 40));
  if (l.geschenk?.titel) g.push(l.geschenk.titel);
  return g.filter((s) => typeof s === 'string' && !/TODO/.test(s) && normalisiere(s).length >= 4);
}

function alleDateien(dir, ausnahmen) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (ausnahmen.some((x) => p === path.join(ROOT, x))) continue;
    if (e.isDirectory()) out.push(...alleDateien(p, ausnahmen)); else out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------- Hauptprogramm
async function main() {
  console.log(farbe(1, '\n  KUNST & KURIOSES – Build\n'));
  if (einrichten()) console.log(gelb('  private/ wurde (ergänzt und) mit Vorlagen befüllt. Bitte dort die Inhalte eintragen.\n'));
  await ladeSharp();
  fs.mkdirSync(OUT, { recursive: true });

  const einst = JSON.parse(fs.readFileSync(path.join(PRIV, 'einstellungen.json'), 'utf8'));
  const cache = fs.existsSync(CACHE_DATEI) ? JSON.parse(fs.readFileSync(CACHE_DATEI, 'utf8')) : {};
  const zeilen = [];
  const alleGeheimnisse = [];
  const aufgabenTexte = {};

  for (let n = 1; n <= 24; n++) {
    const datei = path.join(PRIV, `tuer-${nn(n)}.json`);
    const roh = fs.readFileSync(datei, 'utf8');
    let t;
    try { t = JSON.parse(roh); } catch (e) {
      zeilen.push([n, 'fehler', [`JSON-Fehler: ${e.message} (Komma vergessen? Anführungszeichen?)`]]);
      continue;
    }
    alleGeheimnisse.push(...geheimnisse(n, t).map((s) => [n, s]));
    const fehler = pruefe(n, t);
    const veroeffentlicht = fs.existsSync(path.join(OUT, `tuer-${nn(n)}.json`));
    if (fehler.length) {
      zeilen.push([n, veroeffentlicht ? 'alt' : 'offen', fehler]);
      continue;
    }
    const h = createHash('sha256').update(BUILD_VERSION).update(roh);
    // Türen mit Funktionen, die ältere Bauprogramme ignoriert haben, sicher neu bauen
    if (t.antwort?.typ === 'zuordnung' && Array.isArray(t.antwort.beschreibungen)) h.update('beschreibungen-v1');
    if (t.antwort?.typ === 'linien') h.update('linien-v3');
    if (t.antwort?.typ === 'wahrfalsch') h.update('wahrfalsch-v2');
    if (t.antwort?.typ === 'auktion') h.update('auktion-v2');
    if (t.antwort?.typ === 'schiebe') h.update('schiebe-v2');
    if (t.antwort?.typ === 'wimmel') h.update('wimmel-v1');
    if (t.antwort?.typ === 'buchstaben') h.update('buchstaben-v1');
    if (t.antwort?.typ === 'bilder' && t.antwort.einzeln) h.update('bilder-einzeln-v1');
    if (t.antwort?.typ === 'auswahl' && t.antwort.sofort) h.update('auswahl-sofort-v1');
    if (t.antwort?.typ === 'quiz' && (t.antwort.optionenFest || t.loesung?.galerie)) h.update('quiz-fest-v1'); // größere Porträts
    for (const f of [...referenzierteDateien(n, t), maylaDatei(n)].filter(Boolean)) h.update(f).update(fs.readFileSync(f));
    const hash = h.digest('hex').slice(0, 12);
    if (!NEU && cache[n] === hash && veroeffentlicht) { zeilen.push([n, 'gleich', []]); continue; }
    try {
      const { aufgabe } = await baueTuer(n, t);
      aufgabenTexte[n] = JSON.stringify(aufgabe);
      cache[n] = hash;
      zeilen.push([n, 'neu', []]);
    } catch (e) {
      zeilen.push([n, 'fehler', [e.message]]);
    }
  }
  fs.writeFileSync(CACHE_DATEI, JSON.stringify(cache, null, 2));

  // Index: welche Türen sind veröffentlicht (+ Versionskennung gegen Browser-Cache)
  const tueren = {};
  for (let n = 1; n <= 24; n++) {
    const f = path.join(OUT, `tuer-${nn(n)}.json`);
    if (fs.existsSync(f)) tueren[n] = createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
  }
  const index = { jahr: einst.jahr || 2026, widmung: einst.widmung || '', tueren };
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 2));

  // Bericht
  const sym = { neu: gruen('✔ neu verschlüsselt'), gleich: gruen('✔ unverändert'), alt: gelb('◐ unvollständig – alte Version bleibt online'), offen: rot('✘ unvollständig – nicht online'), fehler: rot('✘ FEHLER') };
  console.log('  Tür  Status');
  console.log('  ───  ─────────────────────────────────────────');
  for (const [n, s, fehler] of zeilen) {
    console.log(`  ${String(n).padStart(3)}  ${sym[s]}`);
    for (const f of fehler) console.log(grau(`         · ${f}`));
  }
  const fertig = zeilen.filter(([, s]) => s === 'neu' || s === 'gleich').length;
  console.log(`\n  ${fertig} von 24 Türchen vollständig. Online sind: ${Object.keys(tueren).join(', ') || '–'}`);
  for (const w of warnungen) console.log(gelb(`  ⚠ ${w}`));

  // Leck-Prüfung: alles, was hochgeladen werden könnte, nach Lösungen durchsuchen
  const dateien = alleDateien(ROOT, ['.git', 'private', 'node_modules']);
  const funde = [];
  const muster = alleGeheimnisse.map(([n, s]) => [n, s, s.toLowerCase(), normalisiere(s)]);
  for (const f of dateien) {
    const inhalt = fs.readFileSync(f).toString('latin1').toLowerCase();
    const inhaltUtf = fs.readFileSync(f, 'utf8').toLowerCase();
    for (const [n, s, klein] of muster) if (klein.length >= 4 && (inhalt.includes(klein) || inhaltUtf.includes(klein))) funde.push(`${path.relative(ROOT, f)} enthält Lösung/Text von Tür ${n}: „${s}“`);
    if (/\.(jpe?g|png|heic|gif|webp|mp3|m4a|wav|mp4|mov)$/i.test(f)) funde.push(`Unverschlüsselte Mediendatei außerhalb von private/: ${path.relative(ROOT, f)}`);
    if (/adventskalender-inhalte/i.test(path.basename(f))) funde.push(`Klartext-Datei außerhalb von private/: ${path.relative(ROOT, f)}`);
  }
  // Steht die Lösung versehentlich im Aufgabentext?
  for (const [n, s, , norm] of muster) {
    const auf = aufgabenTexte[n];
    if (auf && normalisiere(auf).includes(norm) && norm.length >= 5) funde.push(`Tür ${n}: Die Lösung „${s}“ steht (fast) wörtlich in der Aufgabe – Absicht?`);
  }
  if (funde.length) {
    console.log(rot('\n  ✘ LECK-PRÜFUNG: Bitte NICHT hochladen, bevor das behoben ist:'));
    for (const f of [...new Set(funde)]) console.log(rot(`    · ${f}`));
    process.exitCode = 2;
  } else {
    console.log(gruen('\n  ✔ Leck-Prüfung: keine Lösungen, Klartexte oder Original-Fotos in den hochladbaren Dateien gefunden.'));
  }
  console.log('');
}

main().catch((e) => { console.error(rot(e.stack || e)); process.exit(1); });
