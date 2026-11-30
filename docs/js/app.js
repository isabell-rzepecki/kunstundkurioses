import { unb64, aesSchluessel, entschluesseln, bytes2text, teilOeffnen, xorAlle } from './kern.js?v=739e88a1';
import { baueMedien, baueAntwort, el } from './aufgaben.js?v=739e88a1';

// ------------------------------------------------------------ Saalplan
// Bewusst gemischte Reihenfolge; g = Format (b = breit, h = hoch, g = groß)
const SAALPLAN = [
  [13, 'h'], [4, ''], [21, 'b'], [9, ''], [1, 'g'], [17, ''], [6, ''], [11, 'h'],
  [24, 'g'], [2, ''], [15, 'b'], [19, ''], [8, 'h'], [22, ''], [5, ''], [14, 'b'],
  [10, ''], [3, 'h'], [18, ''], [7, 'b'], [20, ''], [12, ''], [23, 'h'], [16, 'b'],
];
const FARBEN = ['rot', 'tanne', 'pink', 'kobalt', 'limette', 'chrom', 'tinte', 'creme'];
const SPEICHER = 'kuk.fortschritt.v1';
const SCHLOSS_SVG = '<svg viewBox="0 0 32 40" width="100%" height="100%">'
  + '<path d="M9 19V12a7 7 0 0 1 14 0v7" fill="none" stroke="#141414" stroke-width="7" stroke-linecap="round"/>'
  + '<path d="M9 19V12a7 7 0 0 1 14 0v7" fill="none" stroke="#c9ccd2" stroke-width="3.4" stroke-linecap="round"/>'
  + '<rect x="2.5" y="17.5" width="27" height="20" rx="4" fill="#dfe1e5" stroke="#141414" stroke-width="2.6"/>'
  + '<rect x="6" y="20.5" width="20" height="4" rx="2" fill="#fff" opacity=".8"/>'
  + '<circle cx="16" cy="27" r="3" fill="#141414"/><path d="M14.6 28.5h2.8l.8 5.2h-4.4z" fill="#141414"/>'
  + '</svg>';

const $ = (s) => document.querySelector(s);
const raster = $('#raster');
const fenster = $('#fenster');
const inhalt = $('#fenster-inhalt');
const istLokal = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);
const params = new URLSearchParams(location.search);

let INDEX = { jahr: 2026, tueren: {} };
const loesungCache = new Map();

// ------------------------------------------------------------ Datum (Europe/Berlin)
function heuteBerlin() {
  if (istLokal && /^\d{4}-\d{2}-\d{2}$/.test(params.get('datum') || '')) {
    const [y, m, d] = params.get('datum').split('-').map(Number);
    return { y, m, d, test: true };
  }
  const teile = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date());
  const w = (t) => Number(teile.find((p) => p.type === t).value);
  return { y: w('year'), m: w('month'), d: w('day'), test: false };
}
const tagNr = ({ y, m, d }) => Date.UTC(y, m - 1, d) / 86400000;
function tageBis(n) {
  return tagNr({ y: INDEX.jahr, m: 12, d: n }) - tagNr(heuteBerlin());
}
const istFreigeschaltet = (n) => tageBis(n) <= 0;

// ------------------------------------------------------------ Fortschritt
function ladeFortschritt() {
  try { return JSON.parse(localStorage.getItem(SPEICHER)) || {}; } catch { return {}; }
}
function speichereFortschritt(f) {
  try { localStorage.setItem(SPEICHER, JSON.stringify(f)); } catch { /* privat-Modus o. Ä. */ }
}
let FORTSCHRITT = ladeFortschritt();

// ------------------------------------------------------------ Laden
const nn = (n) => String(n).padStart(2, '0');
async function holeJson(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url);
  return r.json();
}
async function holeBin(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url);
  return new Uint8Array(await r.arrayBuffer());
}
const ver = (n) => `?v=${INDEX.tueren[n] || ''}`;
async function ladeMeta(n) { return holeJson(`data/tuer-${nn(n)}.json${ver(n)}`); }
async function ladeAufgabe(n, meta) {
  const blob = await holeBin(`data/tuer-${nn(n)}.aufgabe.bin${ver(n)}`);
  return JSON.parse(bytes2text(await entschluesseln(await aesSchluessel(unb64(meta.aufgabe)), blob)));
}

/** Versucht mit Antworten (je Teil ein String) die Lösung zu öffnen. */
async function versucheLoesung(n, meta, antworten) {
  const schluessel = [];
  let richtig = 0;
  for (const [i, teil] of meta.teile.entries()) {
    const k = antworten[i] != null ? await teilOeffnen(teil, antworten[i]) : null;
    schluessel.push(k);
    if (k) richtig++;
  }
  if (richtig < meta.teile.length) return { ok: false, richtig, gesamt: meta.teile.length };
  const blob = await holeBin(`data/tuer-${nn(n)}.loesung.bin${ver(n)}`);
  const loesung = JSON.parse(bytes2text(await entschluesseln(await aesSchluessel(xorAlle(schluessel)), blob)));
  loesungCache.set(n, loesung);
  return { ok: true, loesung };
}

// ------------------------------------------------------------ Raster
function zustand(n) {
  if (!istFreigeschaltet(n)) return 'zu';
  if (!INDEX.tueren[n]) return 'klemmt';
  if (FORTSCHRITT[n]) return 'erworben';
  return 'offen';
}

function baueRaster() {
  raster.textContent = '';
  SAALPLAN.forEach(([n, format], i) => {
    const z = zustand(n);
    const b = el('button', { class: `tuer f-${format || 'n'} farbe-${FARBEN[(n * 5 + i) % FARBEN.length]} ist-${z}`, 'data-n': n, type: 'button' });
    b.setAttribute('aria-label', `Türchen ${n}` + (z === 'zu' ? ', noch geschlossen' : z === 'erworben' ? ', gelöst' : ''));
    if (z === 'zu' || z === 'klemmt') b.setAttribute('aria-disabled', 'true');
    b.append(el('span', { class: 'tuer-foto' }), el('span', { class: 'tuer-nr' }, String(n)));
    const schild = z === 'zu' ? `ab ${n}.12.` : z === 'klemmt' ? null : z === 'erworben' ? 'erworben' : tageBis(n) === 0 ? 'heute neu' : 'offen';
    if (schild) b.append(el('span', { class: 'tuer-schild' }, schild));
    if (z === 'zu' || z === 'klemmt') {
      const schloss = el('span', { class: 'schloss', 'aria-hidden': 'true' });
      schloss.innerHTML = SCHLOSS_SVG;
      b.append(schloss);
    }
    if (z === 'erworben') b.append(el('span', { class: 'punkt', 'aria-hidden': 'true' }));
    if (tageBis(n) === 0) b.classList.add('ist-heute');
    b.addEventListener('click', () => klickTuer(n));
    raster.append(b);
  });
  $('#geloest').textContent = Object.keys(FORTSCHRITT).length;
  fotosNachladen();
}

let nachladenLaeuft = false;
async function fotosNachladen() {
  if (nachladenLaeuft) return;
  nachladenLaeuft = true;
  for (const n of Object.keys(FORTSCHRITT).map(Number)) {
    const tile = raster.querySelector(`[data-n="${n}"] .tuer-foto`);
    if (!tile || tile.style.backgroundImage || !INDEX.tueren[n]) continue;
    try {
      let l = loesungCache.get(n);
      if (!l) {
        const meta = await ladeMeta(n);
        const r = await versucheLoesung(n, meta, FORTSCHRITT[n].a);
        l = r.ok ? r.loesung : null;
      }
      const bild = l?.foto || l?.geschenk?.bild;
      if (bild) tile.style.backgroundImage = `url("${bild}")`;
    } catch { /* egal – nur Deko */ }
  }
  nachladenLaeuft = false;
}

// ------------------------------------------------------------ Toast
let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('zeigen');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('zeigen'), 2600);
}

function klickTuer(n) {
  const z = zustand(n);
  if (z === 'zu') {
    const t = tageBis(n);
    toast(t === 1 ? 'Noch 1 Tag Geduld – morgen geht’s auf!' : `Noch ${t} Tage Geduld. Exponat ${n} wird gerade noch gerahmt.`);
    return;
  }
  if (z === 'klemmt') { toast('Dieses Türchen klemmt noch ein bisschen. Schau später nochmal vorbei!'); return; }
  oeffneTuer(n);
}

// ------------------------------------------------------------ Türchen öffnen
const FALSCH = [
  'Knapp daneben ist auch daneben. Nochmal?',
  'Hmm, das Kunstwerk schweigt. Versuch’s nochmal!',
  'Die Kuratorin schüttelt sanft den Kopf …',
  'Leider nein – aber Kunst braucht Zeit.',
  'Das war’s noch nicht. Ein zweiter Blick lohnt sich!',
];

async function oeffneTuer(n) {
  $('#fenster-name').textContent = `exponat_${nn(n)}.exe`;
  inhalt.textContent = '';
  inhalt.append(el('p', { class: 'laedt' }, 'Exponat wird ausgepackt …'));
  fenster.dataset.n = n;
  if (!fenster.open) fenster.showModal();
  fenster.scrollTop = 0;

  let meta, aufgabe;
  try {
    meta = await ladeMeta(n);
    aufgabe = await ladeAufgabe(n, meta);
  } catch (e) {
    inhalt.textContent = '';
    inhalt.append(el('p', { class: 'meldung falsch' }, 'Hoppla, das Exponat konnte nicht geladen werden. Bitte prüfe die Internetverbindung und versuch es nochmal.'));
    return;
  }
  inhalt.textContent = '';

  const kopf = el('header', { class: 'exponat-kopf' },
    el('p', { class: 'exponat-nr' }, `Exponat Nr. ${nn(n)}`),
    el('h2', { id: 'fenster-titel' }, aufgabe.titel),
  );
  if (aufgabe.untertitel) kopf.append(el('p', { class: 'exponat-unter' }, aufgabe.untertitel));
  const aufgabeBox = el('section', { class: 'aufgabe' }, kopf);
  if (aufgabe.text) aufgabeBox.append(el('p', { class: 'aufgabe-text' }, aufgabe.text));
  aufgabeBox.append(baueMedien(aufgabe.medien || [], zeigeGross));
  inhalt.append(aufgabeBox);

  const loesungsBox = el('section', { class: 'loesung' });

  // Bereits gelöst? Mit gespeicherten Antworten direkt entschlüsseln.
  if (FORTSCHRITT[n]) {
    const r = await versucheLoesung(n, meta, FORTSCHRITT[n].a).catch(() => ({ ok: false }));
    if (r.ok) {
      aufgabeBox.classList.add('eingeklappt');
      inhalt.append(loesungsBox);
      zeigeLoesung(n, r.loesung, loesungsBox, false);
      return;
    }
    aufgabeBox.append(el('p', { class: 'meldung' }, 'Dieses Exponat wurde inzwischen überarbeitet. Gib deine Antwort bitte noch einmal ein.'));
  }

  const meldung = el('p', { class: 'meldung', role: 'status', 'aria-live': 'polite' });
  const antwort = baueAntwort(aufgabe.antwort, {
    teilPruefen: (i, s) => teilOeffnen(meta.teile[i], s),
    zeigeGross,
    absenden: async (antworten) => {
      meldung.className = 'meldung pruefe';
      meldung.textContent = 'Prüfe …';
      antwort.sperren(true);
      const r = await versucheLoesung(n, meta, antworten).catch(() => ({ ok: false, richtig: 0, gesamt: meta.teile.length }));
      antwort.sperren(false);
      if (r.ok) {
        FORTSCHRITT[n] = { a: antworten, t: Date.now() };
        speichereFortschritt(FORTSCHRITT);
        meldung.textContent = '';
        antwort.el.remove();
        meldung.remove();
        aufgabeBox.classList.add('eingeklappt');
        inhalt.append(loesungsBox);
        zeigeLoesung(n, r.loesung, loesungsBox, true);
        baueRaster();
      } else {
        meldung.className = 'meldung falsch wackeln';
        const saetze = aufgabe.falsch?.length ? aufgabe.falsch : FALSCH;
        const satz = saetze[Math.floor(Math.random() * saetze.length)];
        meldung.textContent = r.gesamt > 1 ? `${r.richtig} von ${r.gesamt} richtig. ${satz}` : satz;
      }
    },
  });
  inhalt.append(antwort.el, meldung);
}

function zeigeLoesung(n, l, box, frisch) {
  box.textContent = '';
  if (frisch) box.classList.add('frisch');
  if (l.geschenk) {
    const g = el('div', { class: 'geschenk' },
      el('p', { class: 'geschenk-band' }, 'Vorhang auf'),
      el('h3', {}, l.geschenk.titel || 'Dein Geschenk'),
    );
    if (l.geschenk.bild) {
      const img = el('img', { src: l.geschenk.bild, alt: 'Geschenk', class: 'geschenk-bild' });
      img.addEventListener('click', () => zeigeGross(l.geschenk.bild));
      g.append(img);
    }
    if (l.geschenk.text) g.append(el('p', { class: 'geschenk-text' }, l.geschenk.text));
    box.append(g);
  }
  if (l.foto) {
    const fig = el('figure', { class: 'polaroid' },
      el('img', { src: l.foto, alt: `Mayla – Foto zu Türchen ${n}` }),
      el('figcaption', {}, `Mayla, Exponat ${nn(n)} · antippen zum Vergrößern`),
    );
    fig.addEventListener('click', () => zeigeGross(l.foto));
    box.append(el('p', { class: 'richtig-stempel' }, frisch ? 'Richtig!' : 'Erworben'), fig);
  }
  if (l.text) box.append(el('p', { class: 'loesung-text' }, l.text));
  if (l.audio) box.append(el('audio', { controls: '', src: l.audio, preload: 'none' }));
  if (l.youtube) box.append(baueMedien([{ typ: 'youtube', id: l.youtube }], zeigeGross));
  if (l.link?.url && /^https?:\/\//.test(l.link.url)) {
    box.append(el('a', { class: 'knopf knopf-link', href: l.link.url, target: '_blank', rel: 'noopener noreferrer' }, `${l.link.text || 'Zum Nachlesen'} ↗`));
  }
  if (frisch) setTimeout(() => box.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
}

// ------------------------------------------------------------ Leuchtkasten
const leuchtkasten = $('#leuchtkasten');
function zeigeGross(src) {
  $('#leuchtkasten-bild').src = src;
  leuchtkasten.showModal();
}
leuchtkasten.addEventListener('click', () => leuchtkasten.close());

$('#fenster-zu').addEventListener('click', () => fenster.close());
fenster.addEventListener('click', (e) => { if (e.target === fenster) fenster.close(); });
fenster.addEventListener('close', () => {
  inhalt.querySelectorAll('audio, video').forEach((m) => m.pause());
  inhalt.textContent = '';
});

// ------------------------------------------------------------ Start
async function start() {
  if (istLokal && params.has('reset')) {
    try { localStorage.removeItem(SPEICHER); } catch {}
    FORTSCHRITT = {};
  }
  try { INDEX = await holeJson('data/index.json'); } catch { /* noch nichts gebaut */ }
  $('#jahrzeile').textContent = `Dezember ${INDEX.jahr}`;
  if (INDEX.widmung) { const w = $('#widmung'); w.textContent = INDEX.widmung; w.hidden = false; }
  const heute = heuteBerlin();
  if (heute.test) {
    document.body.prepend(el('div', { class: 'testmodus' }, `TESTMODUS · simuliertes Datum ${nn(heute.d)}.${nn(heute.m)}.${heute.y} · nur auf diesem Rechner sichtbar`));
  }
  baueRaster();
  // Um Mitternacht (oder wenn die Seite lange offen ist) neu prüfen
  let tag = tagNr(heuteBerlin());
  const neuerTag = () => {
    if (fenster.open || tagNr(heuteBerlin()) === tag) return;
    tag = tagNr(heuteBerlin());
    baueRaster();
  };
  setInterval(neuerTag, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) neuerTag(); });
}
start();
