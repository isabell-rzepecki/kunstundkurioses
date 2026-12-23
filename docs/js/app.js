import { b64, unb64, text2bytes, aesSchluessel, entschluesseln, bytes2text, teilOeffnen, xorAlle } from './kern.js?v=a7e16805';
import { baueMedien, baueAntwort, el, tonEntsperren, hintergrundMusik } from './aufgaben.js?v=a7e16805';

// ------------------------------------------------------------ Saalplan
// Bewusst gemischte Reihenfolge; g = Format (b = breit, h = hoch, g = groß)
const SAALPLAN = [
  [13, 'h'], [4, ''], [21, 'b'], [9, ''], [1, 'g'], [17, ''], [6, ''], [11, 'h'],
  [24, 'g'], [2, ''], [15, 'b'], [19, ''], [8, 'h'], [22, ''], [5, ''], [14, 'b'],
  [10, ''], [3, 'h'], [18, ''], [7, 'b'], [20, ''], [12, ''], [23, 'h'], [16, 'b'],
];
const FARBEN = ['rot', 'tanne', 'pink', 'kobalt', 'limette', 'chrom', 'tinte', 'creme'];
const SPEICHER = 'kuk.fortschritt.v1';

const $ = (s) => document.querySelector(s);

// Immer nur ein Audio/Video gleichzeitig: Startet eins, pausieren alle anderen auf der Seite.
document.addEventListener('play', (e) => {
  for (const m of document.querySelectorAll('audio, video')) if (m !== e.target && !m.paused) m.pause();
}, true);
const raster = $('#raster');
const fenster = $('#fenster');
const inhalt = $('#fenster-inhalt');
// Testmodus nur auf dem eigenen Rechner bzw. im eigenen WLAN (Vorschau), nie auf github.io
const istLokal = ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname) || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d+\.\d+$/.test(location.hostname);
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
  if (meta.offen) {
    // Ohne Richtig/Falsch: jede vollständige Eingabe öffnet die Auflösung.
    if (!Array.isArray(antworten) || !antworten.length || antworten.some((x) => typeof x !== 'string' || !x.trim())) return { ok: false, richtig: 0, gesamt: 1 };
    const blob = await holeBin(`data/tuer-${nn(n)}.loesung.bin${ver(n)}`);
    const loesung = JSON.parse(bytes2text(await entschluesseln(await aesSchluessel(unb64(meta.offen)), blob)));
    loesungCache.set(n, loesung);
    return { ok: true, loesung };
  }
  const schluessel = [];
  let richtig = 0;
  for (const [i, teil] of meta.teile.entries()) {
    const k = antworten[i] != null ? await teilOeffnen(teil, antworten[i]) : null;
    schluessel.push(k);
    if (k) richtig++;
  }
  if (richtig < meta.teile.length) return { ok: false, richtig, gesamt: meta.teile.length, treffer: schluessel.map(Boolean) };
  const blob = await holeBin(`data/tuer-${nn(n)}.loesung.bin${ver(n)}`);
  const loesung = JSON.parse(bytes2text(await entschluesseln(await aesSchluessel(xorAlle(schluessel)), blob)));
  loesungCache.set(n, loesung);
  return { ok: true, loesung };
}

/** Felder in beliebiger Reihenfolge: jede Eingabe dem Teil zuordnen, den sie öffnet (Teil 1 = erster Song usw.). */
async function sortiereAntworten(meta, antworten) {
  const rest = antworten.map((a, j) => j).filter((j) => antworten[j] != null);
  const out = meta.teile.map(() => null);
  for (const [i, teil] of meta.teile.entries()) {
    for (const j of rest) {
      if (await teilOeffnen(teil, antworten[j])) { out[i] = antworten[j]; rest.splice(rest.indexOf(j), 1); break; }
    }
  }
  // Nicht passende Eingaben auf die freien Plätze legen (für „Beinahe“-Prüfungen)
  for (const [i] of out.entries()) if (out[i] == null && rest.length) out[i] = antworten[rest.shift()];
  return out;
}

/** Eigene Rückmeldungen bei Feldern: „Beinahe“-Antwort (per Hash) oder genau ein Feld richtig. */
async function besondereMeldung(def, antworten, r) {
  if (def.typ !== 'freitext' || !Array.isArray(def.felder) || !r.treffer) return '';
  for (const b of def.beinahe || []) {
    const a = antworten[b.feld];
    if (a == null || r.treffer[b.feld]) continue;
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', text2bytes(b.salz + a)));
    if (Array.from(h, (x) => x.toString(16).padStart(2, '0')).join('') === b.hash) return b.meldung;
  }
  if (r.richtig === 1) return def.teilRichtig?.[r.treffer.indexOf(true)] || '';
  return '';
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
    b.setAttribute('aria-label', `Türchen ${n}` + (z === 'zu' || z === 'klemmt' ? ', noch geschlossen' : z === 'erworben' ? ', gelöst' : ''));
    if (z === 'zu' || z === 'klemmt') b.setAttribute('aria-disabled', 'true');
    b.append(el('span', { class: 'tuer-foto' }), el('span', { class: 'tuer-nr' }, String(n)));
    const schild = z === 'zu' || z === 'klemmt' ? null : z === 'erworben' ? 'erworben' : 'offen';
    if (schild) b.append(el('span', { class: 'tuer-schild' }, schild));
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
  tonEntsperren(); // iPhone: Ton nur direkt beim Antippen freischaltbar – so darf das Türchen gleich Musik spielen
  oeffneTuer(n);
}

// ------------------------------------------------------------ Türchen öffnen
const FALSCH = [
  'Knapp daneben ist auch daneben. Nochmal?',
  'Hmm, das Kunstwerk schweigt. Versuch’s nochmal!',
  'Die Kuratorin schüttelt sanft den Kopf …',
  'Leider nein – aber Kunst braucht Zeit.',
  'Das war’s noch nicht. Versuch’s noch einmal!',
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
  if (aufgabe.text) aufgabeBox.append(absaetze('aufgabe-text', aufgabe.text));
  aufgabeBox.append(baueMedien(aufgabe.medien || [], zeigeGross));
  if (aufgabe.hintergrundmusik) { const m = hintergrundMusik(aufgabe.hintergrundmusik); if (m) { if (m.ecke) kopf.classList.add('mit-ecke'); kopf.append(m.knopf); } }
  // Schiebepuzzle: das fertige Cover bleibt nach dem Lösen über der Auflösung stehen
  const fertigBild = () => (aufgabe.antwort?.typ === 'schiebe' ? el('img', { class: 'schiebe-fertigbild', src: aufgabe.antwort.bild, alt: 'Das fertige Puzzle', draggable: 'false' }) : null);
  inhalt.append(aufgabeBox);

  const loesungsBox = el('section', { class: 'loesung' });

  // Bereits gelöst? Mit gespeicherten Antworten direkt entschlüsseln.
  if (FORTSCHRITT[n]) {
    const r = await versucheLoesung(n, meta, FORTSCHRITT[n].a).catch(() => ({ ok: false }));
    if (r.ok) {
      aufgabeBox.classList.add('eingeklappt');
      const fb = fertigBild(); if (fb) inhalt.append(fb);
      // Wimmelbild: bleibt auf Mayla gezoomt über der Auflösung
      if (['wimmel', 'buchstaben'].includes(aufgabe.antwort?.typ)) {
        const w = baueAntwort(aufgabe.antwort, { geloest: String(FORTSCHRITT[n].a?.[0] || ''), teilPruefen: async () => null, teilExtra: async () => null, absenden: () => {}, zeigeGross });
        w.el.classList.add('ergebnis'); inhalt.append(w.el);
      }
      inhalt.append(loesungsBox);
      zeigeLoesung(n, r.loesung, loesungsBox, false, FORTSCHRITT[n].a);
      return;
    }
    aufgabeBox.append(el('p', { class: 'meldung' }, 'Dieses Exponat wurde inzwischen überarbeitet. Gib deine Antwort bitte noch einmal ein.'));
  }

  const meldung = el('p', { class: 'meldung', role: 'status', 'aria-live': 'polite' });
  const antwort = baueAntwort(aufgabe.antwort, {
    teilPruefen: (i, s) => teilOeffnen(meta.teile[i], s),
    teilExtra: async (i, k) => (meta.teile[i]?.extra && k ? bytes2text(await entschluesseln(await aesSchluessel(k), unb64(meta.teile[i].extra))) : null),
    zeigeGross,
    absenden: async (antworten) => {
      meldung.className = 'meldung pruefe';
      meldung.textContent = 'Prüfe …';
      antwort.sperren(true);
      if (aufgabe.antwort.reihenfolgeEgal) antworten = await sortiereAntworten(meta, antworten);
      const r = await versucheLoesung(n, meta, antworten).catch(() => ({ ok: false, richtig: 0, gesamt: meta.teile.length }));
      antwort.sperren(false);
      if (r.ok) {
        FORTSCHRITT[n] = { a: antworten, t: Date.now() };
        speichereFortschritt(FORTSCHRITT);
        meldung.textContent = '';
        const fb = fertigBild(); if (fb) antwort.el.replaceWith(fb); else if (['wimmel', 'buchstaben'].includes(aufgabe.antwort.typ)) antwort.el.classList.add('ergebnis'); else antwort.el.remove();
        meldung.remove();
        aufgabeBox.classList.add('eingeklappt');
        inhalt.append(loesungsBox);
        zeigeLoesung(n, r.loesung, loesungsBox, true, antworten);
        baueRaster();
      } else {
        meldung.className = 'meldung falsch wackeln';
        const besonders = await besondereMeldung(aufgabe.antwort, antworten, r);
        await antwort.rueckmeldung(r, antworten);
        aufgabeBox.querySelectorAll('.hinweise-bei-falsch').forEach((h) => h.naechsterHinweis?.());
        // Sätze mit „nurVorGanzemBild“ nur, solange beim Zoom noch nicht das ganze Bild zu sehen ist
        const zoomOffen = !!aufgabeBox.querySelector('.zoom:not([data-ganz])');
        let saetze = (aufgabe.falsch?.length ? aufgabe.falsch : FALSCH).filter((x) => typeof x === 'string' || zoomOffen);
        if (!saetze.length) saetze = FALSCH;
        const gewaehlt = saetze[Math.floor(Math.random() * saetze.length)];
        const satz = typeof gewaehlt === 'string' ? gewaehlt : gewaehlt.text;
        // {x} = Anzahl richtig, {y} = Anzahl gesamt – sonst wird „X von Y richtig.“ vorangestellt
        meldung.textContent = besonders || (/\{x\}/.test(satz) ? satz.replace(/\{x\}/g, r.richtig).replace(/\{y\}/g, r.gesamt)
          : r.gesamt > 1 && !aufgabe.antwort.felder && aufgabe.antwort.typ !== 'regler' ? `${r.richtig} von ${r.gesamt} richtig. ${satz}` : satz);
      }
    },
  });
  inhalt.append(antwort.el, meldung);
}

/** Text mit Leerzeilen in echte Absätze aufteilen. */
function absaetze(klasse, text) {
  const box = el('div', { class: `text ${klasse}` });
  for (const a of String(text).split(/\n\s*\n/)) if (a.trim()) box.append(zeile(a.trim()));
  return box;
}
/** Ein Absatz: einzelne Zeilenumbrüche bleiben erhalten, [Text](https://…) wird zum Link. */
function zeile(text) {
  const p = el('p');
  text.split('\n').forEach((z, i) => {
    if (i) p.append(el('br'));
    let rest = z;
    // [Text](https://…) wird zum Link, **Text** wird fett
    const muster = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*/;
    let m;
    while ((m = rest.match(muster))) {
      p.append(rest.slice(0, m.index), m[3] ? el('strong', {}, m[3]) : el('a', { href: m[2], target: '_blank', rel: 'noopener noreferrer' }, m[1]));
      rest = rest.slice(m.index + m[0].length);
    }
    p.append(rest);
  });
  return p;
}

function zeigeLoesung(n, l, box, frisch, antworten = []) {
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
    if (l.geschenk.text) g.append(absaetze('geschenk-text', l.geschenk.text));
    box.append(g);
  }
  if (l.foto) {
    const fig = el('figure', { class: 'polaroid' },
      el('img', { src: l.foto, alt: `Mayla – Foto zu Türchen ${n}` }),
      el('figcaption', {}, `Mayla, Exponat ${nn(n)} · antippen zum Vergrößern`),
    );
    fig.addEventListener('click', () => zeigeGross(l.foto));
    box.append(el('p', { class: 'richtig-stempel' }, !frisch ? 'Erworben' : l.vergleich ? 'Abgegeben!' : 'Richtig!'));
    if (l.titel) box.append(el('h3', { class: 'loesung-titel' }, l.titel));
    // Optional: Auflösungstext vor dem Foto
    if (l.textZuerst && l.text) box.append(absaetze('loesung-text loesung-text-zuerst', l.text));
    box.append(fig);
  }
  if (l.vergleich) {
    const liste = el('div', { class: 'vergleich' });
    l.vergleich.forEach((v, i) => {
      liste.append(el('div', { class: 'vergleich-karte' },
        el('h3', {}, v.name),
        el('div', { class: 'vergleich-zeile vergleich-du' }, el('span', {}, 'Dein Titel'), el('p', {}, antworten[i] || '–')),
        el('div', { class: 'vergleich-zeile vergleich-ich' }, el('span', {}, 'Meine Deutung'), el('p', {}, v.meins)),
      ));
    });
    box.append(liste);
  }
  if (l.text && !(l.textZuerst && l.foto)) box.append(absaetze('loesung-text', l.text));
  // [[youtube]] als eigener Absatz im Auflösungstext: Video genau dort einbetten
  let ytPlatz = false;
  if (l.youtube) for (const p of box.querySelectorAll('.loesung-text > p')) {
    if (p.textContent.trim() !== '[[youtube]]') continue;
    p.replaceWith(baueMedien([{ typ: 'youtube', id: l.youtube }], zeigeGross)); ytPlatz = true; break;
  }
  // abschnitte (Ziehen-Türchen): je Werk ein Abschnitt mit kleinem Bild – an der Stelle [[abschnitte]], sonst am Ende
  if (l.abschnitte?.length) {
    const liste = el('div', { class: 'loesung-abschnitte' });
    for (const x of l.abschnitte) {
      const img = el('img', { src: x.bild, alt: x.titel, loading: 'lazy' });
      img.addEventListener('click', () => zeigeGross(x.bild));
      liste.append(el('section', { class: 'loesung-abschnitt' }, img, el('div', {}, el('h4', {}, x.titel), absaetze('abschnitt-text', x.text))));
    }
    const platz = [...box.querySelectorAll('.loesung-text > p')].find((p) => p.textContent.trim() === '[[abschnitte]]');
    if (platz) platz.replaceWith(liste); else box.append(liste);
  }
  // galerie: Lösungsbilder als kleine Galerie – an der Stelle [[bilder]] im Text, sonst am Ende
  let galerieGesetzt = false;
  if (l.galerie && l.bilder?.length) {
    const g = el('div', { class: 'loesung-galerie' });
    for (const b of l.bilder) {
      const img = el('img', { src: b.src, alt: b.unterschrift || '', loading: 'lazy' });
      img.addEventListener('click', () => zeigeGross(b.src));
      g.append(el('figure', {}, img, b.unterschrift ? el('figcaption', {}, zeile(b.unterschrift)) : ''));
    }
    const platz = [...box.querySelectorAll('.loesung-text > p')].find((p) => p.textContent.trim() === '[[bilder]]');
    if (platz) platz.replaceWith(g); else box.append(g);
    galerieGesetzt = true;
  }
  for (const b of galerieGesetzt ? [] : l.bilder || []) {
    const fig = el('figure', { class: 'loesung-bild' }, el('img', { src: b.src, alt: b.unterschrift || 'Bild zur Auflösung' }));
    if (b.unterschrift) fig.append(el('figcaption', {}, b.unterschrift));
    fig.addEventListener('click', () => zeigeGross(b.src));
    box.append(fig);
  }
  if (l.wahl) box.append(finaleWahl(l.wahl));
  if (l.audio) box.append(el('audio', { controls: '', src: l.audio, preload: 'none' }));
  if (l.youtube && !ytPlatz) box.append(baueMedien([{ typ: 'youtube', id: l.youtube }], zeigeGross));
  if (l.link?.url && /^https?:\/\//.test(l.link.url)) {
    box.append(el('a', { class: 'knopf knopf-link', href: l.link.url, target: '_blank', rel: 'noopener noreferrer' }, `${l.link.text || 'Zum Nachlesen'} ↗`));
  }
  // Die Aufgabe ist jetzt eingeklappt (nur noch der Titel): ganz nach oben, damit Titel und Auflösungsbeginn zu sehen sind
  if (frisch) setTimeout(() => fenster.scrollTo({ top: 0, behavior: 'smooth' }), 60);
}

/** Grand Finale: „Sofort auspacken“ oder „Lieber, wenn wir uns sehen“ – die Wahl bleibt gespeichert. */
function finaleWahl(w) {
  const SPEICHER = 'kuk.finale.wahl';
  const box = el('div', { class: 'finale-wahl' });
  const zeige = (wahl, frisch) => {
    try { if (wahl) localStorage.setItem(SPEICHER, wahl); } catch { /* egal */ }
    box.textContent = '';
    if (!wahl) {
      const k1 = el('button', { type: 'button', class: 'knopf knopf-haupt finale-wahl-knopf' }, w.sofort.knopf);
      const k2 = el('button', { type: 'button', class: 'knopf finale-wahl-knopf' }, w.spaeter.knopf);
      k1.addEventListener('click', () => zeige('sofort', true));
      k2.addEventListener('click', () => zeige('spaeter', true));
      box.append(el('div', { class: 'finale-wahl-knoepfe' }, k1, k2));
      return;
    }
    const d = w[wahl];
    const karte = el('div', { class: `finale-wahl-karte finale-wahl-${wahl}${frisch ? ' frisch' : ''}` }, el('p', { class: 'finale-wahl-gewaehlt' }, `Deine Wahl: ${d.knopf}`), absaetze('finale-wahl-text', d.text));
    if (wahl === 'spaeter' && d.link) {
      const link = el('button', { type: 'button', class: 'finale-wahl-link' }, d.link);
      link.addEventListener('click', () => zeige('sofort', true));
      karte.append(link);
    }
    box.append(karte);
    if (frisch) karte.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  let alt = null;
  try { alt = localStorage.getItem(SPEICHER); } catch { /* egal */ }
  zeige(alt === 'sofort' || alt === 'spaeter' ? alt : null, false);
  return box;
}

// ------------------------------------------------------------ Leuchtkasten
const leuchtkasten = $('#leuchtkasten');
function zeigeGross(src) {
  $('#leuchtkasten-bild').src = src;
  leuchtkasten.showModal();
}
leuchtkasten.addEventListener('click', () => leuchtkasten.close());
// Wischen (hoch oder runter) schließt die Großansicht ebenfalls
{
  let y0 = null;
  leuchtkasten.addEventListener('touchstart', (e) => { y0 = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
  leuchtkasten.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0;
    $('#leuchtkasten-bild').style.transform = `translateY(${dy}px)`; $('#leuchtkasten-bild').style.opacity = String(Math.max(0.3, 1 - Math.abs(dy) / 400));
  }, { passive: true });
  leuchtkasten.addEventListener('touchend', (e) => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0; y0 = null;
    $('#leuchtkasten-bild').style.transform = ''; $('#leuchtkasten-bild').style.opacity = '';
    if (Math.abs(dy) > 70) leuchtkasten.close();
  });
}

$('#fenster-zu').addEventListener('click', () => fenster.close());
fenster.addEventListener('click', (e) => { if (e.target === fenster) fenster.close(); });
fenster.addEventListener('close', () => {
  inhalt.querySelectorAll('audio, video').forEach((m) => m.pause());
  inhalt.textContent = '';
});

// ------------------------------------------------------------ Fortschritt sichern / übertragen
// Der Link enthält die gelösten Türchen samt Antworten im #-Teil der Adresse.
// Der #-Teil wird nie an einen Server geschickt, bleibt also zwischen Browser und Person.
const SICHERUNG = '#sicherung=';

function sicherungsLink() {
  const daten = {};
  for (const [n, f] of Object.entries(FORTSCHRITT)) if (Array.isArray(f?.a)) daten[n] = f.a;
  const code = b64(text2bytes(JSON.stringify(daten))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return location.origin + location.pathname + SICHERUNG + code;
}

function sicherungEinlesen() {
  if (!location.hash.startsWith(SICHERUNG)) return null;
  const code = location.hash.slice(SICHERUNG.length);
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const roh = code.replace(/-/g, '+').replace(/_/g, '/');
    const daten = JSON.parse(bytes2text(unb64(roh + '='.repeat((4 - (roh.length % 4)) % 4))));
    let neu = 0;
    for (const [n, a] of Object.entries(daten)) {
      const nr = Number(n);
      if (!(nr >= 1 && nr <= 24) || !Array.isArray(a) || !a.every((x) => x === null || typeof x === 'string')) continue;
      if (!FORTSCHRITT[nr]) neu++;
      FORTSCHRITT[nr] = { a, t: Date.now() };
    }
    speichereFortschritt(FORTSCHRITT);
    return neu;
  } catch {
    return -1;
  }
}

function zeigeSicherung() {
  $('#fenster-name').textContent = 'sicherung.exe';
  fenster.dataset.n = '';
  inhalt.textContent = '';
  const anzahl = Object.keys(FORTSCHRITT).length;
  inhalt.append(el('header', { class: 'exponat-kopf' },
    el('p', { class: 'exponat-nr' }, 'Sicherungskopie'),
    el('h2', { id: 'fenster-titel' }, 'Fortschritt sichern'),
  ));
  if (!anzahl) {
    inhalt.append(el('p', { class: 'aufgabe-text' }, 'Noch gibt es nichts zu sichern. Sobald du dein erstes Türchen gelöst hast, kannst du hier deinen persönlichen Sicherungslink erstellen.'));
  } else {
    const link = sicherungsLink();
    inhalt.append(
      absaetze('aufgabe-text', `Hier ist dein persönlicher Link mit ${anzahl === 1 ? 'deinem gelösten Türchen' : `deinen ${anzahl} gelösten Türchen`}.\n\nÖffne ihn auf einem anderen Gerät, um dort weiterzuspielen – oder bewahre ihn auf, falls dein Browser den Fortschritt mal vergisst. Am einfachsten schickst du ihn dir selbst, z. B. per Nachricht oder Mail.`),
    );
    const feld = el('input', { class: 'eingabe sicherung-link', type: 'text', readonly: true, value: link, 'aria-label': 'Sicherungslink' });
    feld.addEventListener('focus', () => feld.select());
    const meldung = el('p', { class: 'meldung', role: 'status', 'aria-live': 'polite' });
    const kopieren = el('button', { class: 'knopf knopf-haupt', type: 'button' }, 'Link kopieren');
    kopieren.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(link); }
      catch { feld.focus(); feld.select(); try { document.execCommand('copy'); } catch {} }
      meldung.textContent = 'Kopiert! Jetzt z. B. in eine Nachricht an dich selbst einfügen.';
    });
    const knoepfe = el('div', { class: 'sicherung-knoepfe' }, kopieren);
    if (navigator.share) {
      const teilen = el('button', { class: 'knopf knopf-link', type: 'button' }, 'An mich schicken …');
      teilen.addEventListener('click', () => navigator.share({ title: 'Kunst & Kurioses – mein Fortschritt', url: link }).catch(() => {}));
      knoepfe.append(teilen);
    }
    inhalt.append(feld, knoepfe, meldung);
  }
  if (!fenster.open) fenster.showModal();
  fenster.scrollTop = 0;
}
$('#sichern').addEventListener('click', zeigeSicherung);

// ------------------------------------------------------------ Start
/** Nur Testmodus: gelöste Türchen, Hinweise, Zoom-Stufen und Quiz-Fortschritt auf diesem Gerät löschen. */
function allesZuruecksetzen() {
  try { localStorage.removeItem(SPEICHER); Object.keys(localStorage).filter((k) => (k.startsWith('kuk.hinweise.') || k.startsWith('kuk.zoom.') || k.startsWith('kuk.quiz.'))).forEach((k) => localStorage.removeItem(k)); } catch {}
  FORTSCHRITT = {};
}
async function start() {
  if (istLokal && params.has('reset')) {
    allesZuruecksetzen();
    // „reset“ aus der Adresse nehmen, damit Neuladen nicht erneut zurücksetzt
    params.delete('reset');
    history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params.toString() : '') + location.hash);
  }
  const uebernommen = sicherungEinlesen();
  try { INDEX = await holeJson('data/index.json'); } catch { /* noch nichts gebaut */ }
  $('#jahrzeile').textContent = `Dezember ${INDEX.jahr}`;
  if (INDEX.widmung) { const w = $('#widmung'); w.textContent = INDEX.widmung; w.hidden = false; }
  const heute = heuteBerlin();
  if (heute.test) {
    const knopf = el('button', { type: 'button', class: 'testmodus-reset' }, 'Alles zurücksetzen');
    knopf.addEventListener('click', () => {
      if (!confirm('Alle gelösten Türchen, Hinweise und Fortschritte auf diesem Gerät zurücksetzen?')) return;
      allesZuruecksetzen();
      if (fenster.open) fenster.close();
      baueRaster();
      toast('Zurückgesetzt – alles wieder wie neu.');
    });
    document.body.prepend(el('div', { class: 'testmodus' }, `TESTMODUS · simuliertes Datum ${nn(heute.d)}.${nn(heute.m)}.${heute.y} · nur im Test sichtbar `, knopf));
  }
  baueRaster();
  if (uebernommen === -1) toast('Dieser Sicherungslink ist leider unvollständig. Bitte kopiere ihn nochmal komplett.');
  else if (uebernommen !== null) toast(uebernommen ? `Fortschritt übernommen: ${uebernommen} ${uebernommen === 1 ? 'Türchen' : 'Türchen'} wiederhergestellt.` : 'Fortschritt ist schon aktuell – alles da!');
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
