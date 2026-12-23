// Wiederverwendbare Bausteine: Medien (Bild, Audio, Video, YouTube, Zoom, Hinweise)
// und Antwort-Typen (Freitext, Auswahl, Schätzung, Zuordnung, Memory, Bilder, Finalcode).
import { antwortString, teilOeffnen, aesSchluessel, entschluesseln, unb64, bytes2text, schluesselAusAntwort } from './kern.js?v=a7e16805';

export function el(tag, attrs = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kinder) if (k !== null && k !== undefined) e.append(k);
  return e;
}

// ------------------------------------------------------------------ Medien
export function baueMedien(medien, zeigeGross) {
  const box = el('div', { class: 'medien' });
  for (const m of medien) {
    const fig = el('figure', { class: `medium medium-${m.typ}` });
    if (m.ueberschrift) fig.append(el('h3', { class: 'medium-ueberschrift' }, m.ueberschrift));
    if (m.typ === 'bild') {
      const img = el('img', { src: m.src, alt: m.unterschrift || 'Bild zur Aufgabe', loading: 'lazy' });
      img.addEventListener('click', () => zeigeGross(m.src));
      fig.append(img);
    } else if (m.typ === 'audio') {
      fig.append(el('audio', { controls: true, src: m.src, preload: 'metadata' }));
    } else if (m.typ === 'video') {
      fig.append(el('video', { controls: true, src: m.src, playsinline: true, preload: 'metadata' }));
    } else if (m.typ === 'youtube') {
      fig.append(youtube(m.id, m.start));
    } else if (m.typ === 'zoom') {
      fig.append(zoom(m.stufen, zeigeGross, m.eigene));
    } else if (m.typ === 'hinweise') {
      fig.append(hinweise(m.liste, m.start ?? 1, m.knopf, m.beiFalsch));
    } else if (m.typ === 'steckbriefe') {
      fig.append(el('div', { class: 'steckbriefe' }, ...m.liste.map((s) => el('div', { class: 'steckbrief' }, el('p', { class: 'steckbrief-name' }, s.name), el('p', { class: 'steckbrief-text' }, s.text)))));
    }
    if (m.unterschrift) fig.append(el('figcaption', {}, m.unterschrift));
    box.append(fig);
  }
  return box;
}

function youtube(id, start = 0) {
  const huelle = el('div', { class: 'yt' });
  const knopf = el('button', { class: 'yt-start', type: 'button' }, el('span', { class: 'yt-play', 'aria-hidden': 'true' }, '▶'), el('span', {}, 'Video abspielen'), el('small', {}, 'lädt von YouTube'));
  knopf.addEventListener('click', () => {
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1${start ? `&start=${Number(start)}` : ''}`;
    huelle.replaceChildren(el('iframe', { src, title: 'Video', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }));
  });
  huelle.append(knopf);
  const extern = el('a', { class: 'yt-extern', href: `https://www.youtube.com/watch?v=${encodeURIComponent(id)}${start ? `&t=${Number(start)}s` : ''}`, target: '_blank', rel: 'noopener noreferrer' }, 'Startet nicht? Auf YouTube ansehen ↗');
  return el('div', { class: 'yt-block' }, huelle, extern);
}

function zoom(stufen, zeigeGross, eigene = false) {
  // Erreichte Stufe bleibt auf diesem Gerät gespeichert; schon gesehene Stufen bleiben als Vorschau antippbar.
  const schluessel = 'kuk.zoom.' + Array.from(stufen[0].slice(-400)).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
  let erreicht = 0;
  try { erreicht = Math.min(Math.max(Number(localStorage.getItem(schluessel)) || 0, 0), stufen.length - 1); } catch { /* egal */ }
  let i = erreicht;
  const box = el('div', { class: `zoom${eigene ? ' zoom-eigen' : ''}` });
  const img = el('img', { src: stufen[i], alt: 'Ausschnitt' });
  const zaehler = el('span', { class: 'zoom-zaehler' });
  const leiste = el('div', { class: 'zoom-leiste' });
  const knopf = el('button', { class: 'knopf knopf-klein', type: 'button' }, 'Weiter rauszoomen');
  const auf = (animieren) => {
    img.src = stufen[i];
    zaehler.textContent = i === stufen.length - 1 ? 'Ganzes Bild' : `Ausschnitt ${i + 1}/${stufen.length}`;
    knopf.hidden = erreicht >= stufen.length - 1;
    if (erreicht >= stufen.length - 1) box.dataset.ganz = 'ja';
    leiste.replaceChildren(...(erreicht > 0 ? stufen.slice(0, erreicht + 1).map((src, j) => {
      const v = el('button', { type: 'button', class: `zoom-vorschau${j === i ? ' aktiv' : ''}`, 'aria-label': j === stufen.length - 1 ? 'Ganzes Bild zeigen' : `Ausschnitt ${j + 1} zeigen` }, el('img', { src, alt: '' }), el('span', {}, String(j + 1)));
      v.addEventListener('click', () => { i = j; auf(true); });
      return v;
    }) : []));
    if (animieren) { img.classList.remove('rein'); void img.offsetWidth; img.classList.add('rein'); }
  };
  knopf.addEventListener('click', () => {
    if (erreicht < stufen.length - 1) erreicht++;
    i = erreicht;
    try { localStorage.setItem(schluessel, String(erreicht)); } catch { /* egal */ }
    auf(true);
  });
  img.addEventListener('click', () => zeigeGross(stufen[i]));
  box.append(el('div', { class: 'zoom-rahmen' }, img, zaehler), leiste, knopf);
  auf(false);
  return box;
}

function hinweise(liste, start = 1, knopfText = '', beiFalsch = false) {
  // Wie viele Hinweise schon aufgedeckt sind, bleibt auf diesem Gerät gespeichert.
  const schluessel = 'kuk.hinweise.' + Array.from(liste.join('|')).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
  let i = start;
  try { const g = localStorage.getItem(schluessel); if (g !== null) i = Math.min(Math.max(Number(g) || 0, start), liste.length); } catch { /* egal */ }
  const box = el('div', { class: 'hinweise' });
  const ol = el('ol');
  const knopf = el('button', { class: 'knopf knopf-klein', type: 'button' });
  const auf = () => {
    ol.replaceChildren(...liste.slice(0, i).map((h, j) => el('li', { class: j === i - 1 ? 'neu' : '' }, h)));
    knopf.textContent = knopfText ? `${knopfText} (${Math.min(i + 1, liste.length)}/${liste.length})`
      : i === 0 ? `Hinweis anzeigen (1/${liste.length})` : `Nächster Hinweis (${Math.min(i + 1, liste.length)}/${liste.length})`;
    ol.hidden = i === 0;
    knopf.hidden = beiFalsch || i >= liste.length;
  };
  const weiter = () => { if (i >= liste.length) return; i++; try { localStorage.setItem(schluessel, String(i)); } catch { /* egal */ } auf(); };
  knopf.addEventListener('click', weiter);
  // „beiFalsch“: kein Knopf – nach jeder falschen Antwort deckt die Seite den nächsten Hinweis auf
  if (beiFalsch) { box.classList.add('hinweise-bei-falsch'); box.naechsterHinweis = weiter; }
  box.append(ol, knopf);
  auf();
  return box;
}

// ------------------------------------------------------------------ Antworten
export function baueAntwort(def, { teilPruefen, teilExtra, absenden, zeigeGross, geloest = null }) {
  const form = el('form', { class: `antwort antwort-${def.typ}`, autocomplete: 'off' });
  if (def.frage) form.append(el('p', { class: 'antwort-frage' }, def.frage));
  const knopf = el('button', { class: 'knopf knopf-haupt', type: 'submit' }, def.typ === 'finalcode' ? 'Code einlösen' : def.typ === 'deutung' ? 'Abschicken & vergleichen' : 'Prüfen');
  let sammeln = () => [];
  let rueckmeldung = null; // optional: eigene Rückmeldung pro Teil nach falscher Abgabe
  let hinweisLeer = 'Bitte gib zuerst eine Antwort ein.';
  let zeigeGeloest = null; // optional: gelöste Antwort wieder anzeigen (z. B. Linien)
  let nachSperren = null;
  const hinweis = el('p', { class: 'antwort-hinweis', role: 'status' });

  switch (def.typ) {
    case 'freitext':
      if (Array.isArray(def.felder)) {
        const felder = def.felder.map((f) => el('input', { type: 'text', class: 'eingabe', placeholder: f, 'aria-label': f, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next' }));
        if (def.hinweis) form.append(el('p', { class: 'antwort-klein' }, def.hinweis));
        felder.forEach((input, i) => form.append(el('label', { class: 'feld' }, el('span', {}, def.felder[i]), input)));
        hinweisLeer = 'Bitte fülle mindestens ein Feld aus.';
        sammeln = () => (felder.every((f) => !f.value.trim()) ? null : felder.map((f) => (f.value.trim() ? antwortString.text(f.value) : null)));
        break;
      }
      // falls through
    case 'finalcode': {
      const input = el('input', {
        type: 'text', class: def.typ === 'finalcode' ? 'eingabe eingabe-code' : 'eingabe', 'aria-label': def.frage || 'Antwort',
        autocapitalize: def.typ === 'finalcode' ? 'characters' : 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done',
        placeholder: def.typ === 'finalcode' ? '· · · · · ·' : 'Deine Antwort',
      });
      if (def.hinweis) form.append(el('p', { class: 'antwort-klein' }, def.hinweis));
      form.append(input);
      sammeln = () => (input.value.trim() ? [antwortString.text(input.value)] : null);
      break;
    }
    case 'auswahl':
    case 'schaetzung': {
      let gewaehlt = null;
      const liste = el('div', { class: `optionen ${def.typ === 'schaetzung' ? 'optionen-skala' : ''}`, role: 'radiogroup' });
      def.optionen.forEach((o, i) => {
        const b = el('button', { type: 'button', class: 'option', role: 'radio', 'aria-checked': 'false' },
          el('span', { class: 'option-buchstabe' }, def.typ === 'schaetzung' ? '≈' : String.fromCharCode(65 + i)), el('span', {}, o));
        b.addEventListener('click', () => {
          if (b.classList.contains('ausgegraut')) return;
          gewaehlt = o;
          liste.querySelectorAll('.option').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
          // sofort: Antippen prüft direkt (kein Prüfen-Knopf)
          if (def.sofort) { zuletzt = b; tonEntsperren(); absenden([antwortString.wahl(o)]); }
        });
        liste.append(b);
      });
      let zuletzt = null;
      if (def.sofort) {
        knopf.hidden = true;
        liste.classList.add('optionen-sofort');
        // Falsch: Knopf wackelt kurz und bleibt dezent ausgegraut
        rueckmeldung = async () => {
          if (!zuletzt) return;
          zuletzt.setAttribute('aria-checked', 'false');
          zuletzt.classList.add('ausgegraut'); zuletzt.disabled = true;
          zuletzt.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 340 });
          navigator.vibrate?.(60);
        };
        nachSperren = () => liste.querySelectorAll('.option.ausgegraut').forEach((x) => { x.disabled = true; });
      }
      if (def.einheit) form.append(el('p', { class: 'antwort-klein' }, `Angabe in ${def.einheit}`));
      form.append(liste);
      hinweisLeer = 'Bitte wähle zuerst eine Antwort aus.';
      sammeln = () => (gewaehlt == null ? null : [antwortString.wahl(gewaehlt)]);
      break;
    }
    case 'zuordnung': {
      if (def.darstellung === 'beschreibungen') {
        // Beschreibungen 1–n als Liste, Hörschnipsel A, B, C … mit Auswahl „Beschreibung x“
        if (def.anleitung) form.append(el('p', { class: 'antwort-klein' }, def.anleitung));
        const ol = el('ol', { class: 'beschreibungen' });
        def.rechts.forEach((r, i) => ol.append(el('li', {}, el('span', { class: 'beschreibung-nr' }, String(i + 1)), el('p', {}, r))));
        const selects = [];
        const liste = el('ol', { class: 'zuordnung zuordnung-schnipsel' });
        const beschriften = () => {
          for (const sel of selects) {
            for (const o of sel.options) {
              if (!o.value) continue;
              const nr = def.rechts.indexOf(o.value) + 1;
              const vergeben = selects.some((x) => x !== sel && x.value === o.value);
              o.textContent = `Beschreibung ${nr}${vergeben ? ' (schon vergeben)' : ''}`;
            }
            const auszug = sel.closest('li').querySelector('.zuordnung-auszug');
            auszug.textContent = sel.value ? `„${sel.value.split(/(?<=[.!?])\s/)[0]}“` : '';
          }
        };
        def.links.forEach((l, i) => {
          const buchstabe = String.fromCharCode(65 + i);
          const sel = el('select', { 'aria-label': `Beschreibung für Hörschnipsel ${buchstabe}` },
            el('option', { value: '' }, '– bitte wählen –'), ...def.rechts.map((r) => el('option', { value: r }, '')));
          selects.push(sel);
          const li = el('li', { class: 'zuordnung-zeile' },
            el('div', { class: 'zuordnung-links' }, el('span', { class: 'zuordnung-nr zuordnung-buchstabe' }, buchstabe), el('span', { class: 'zuordnung-text' }, `Hörschnipsel ${buchstabe}`)));
          if (l.audio) li.append(el('audio', { controls: true, src: l.audio, preload: 'metadata' }));
          li.append(el('label', { class: 'zuordnung-wahl' }, el('span', {}, '→'), sel), el('p', { class: 'zuordnung-auszug' }));
          sel.addEventListener('change', () => { li.classList.toggle('gesetzt', !!sel.value); beschriften(); });
          liste.append(li);
        });
        beschriften();
        form.append(el('h3', { class: 'antwort-zwischen' }, 'Die Beschreibungen'), ol, el('h3', { class: 'antwort-zwischen' }, 'Die Hörschnipsel'), liste);
        hinweisLeer = 'Bitte ordne zuerst jedem Hörschnipsel eine Beschreibung zu.';
        sammeln = () => (selects.some((x) => !x.value) ? null : selects.map((x) => antwortString.wahl(x.value)));
        break;
      }
      if (def.anleitung) form.append(el('p', { class: 'antwort-klein' }, def.anleitung));
      const selects = [];
      const liste = el('ol', { class: 'zuordnung' });
      def.links.forEach((l, i) => {
        const sel = el('select', { 'aria-label': `Zuordnung für ${l.text || `Nr. ${i + 1}`}` },
          el('option', { value: '' }, '– bitte wählen –'), ...def.rechts.map((r) => el('option', { value: r }, r)));
        sel.addEventListener('change', () => li.classList.toggle('gesetzt', !!sel.value));
        selects.push(sel);
        const li = el('li', { class: 'zuordnung-zeile' });
        const links = el('div', { class: 'zuordnung-links' }, el('span', { class: 'zuordnung-nr' }, String(i + 1)));
        if (l.bild) {
          const img = el('img', { src: l.bild, alt: l.text || '' });
          img.addEventListener('click', () => zeigeGross(l.bild));
          links.append(img);
        }
        if (l.text) links.append(el('span', { class: 'zuordnung-text' }, l.text));
        li.append(links);
        if (l.audio) li.append(el('audio', { controls: true, src: l.audio, preload: 'metadata' }));
        li.append(el('label', { class: 'zuordnung-wahl' }, el('span', {}, '→'), sel));
        liste.append(li);
      });
      form.append(liste);
      hinweisLeer = 'Bitte ordne zuerst alles zu.';
      sammeln = () => (selects.some((s) => !s.value) ? null : selects.map((s) => antwortString.wahl(s.value)));
      break;
    }
    case 'ziehen': {
      // Werke oben, Stilfelder unten. Ziehen per Pointer Events (kein HTML5-Drag&Drop, iOS-tauglich)
      // oder antippen + Feld antippen. Jedes Ablegen wird sofort geprüft.
      knopf.hidden = true;
      const N = def.werke.length;
      const antworten = new Array(N).fill(null);
      const speicher = 'kuk.ziehen.' + Array.from(def.stile.map((x) => x.name).join('|')).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
      const ton = ziehenTon();
      let gewaehlt = null, fertig = false, beschaeftigt = false;
      const status = el('p', { class: 'antwort-klein ziehen-status', role: 'status' });
      const oben = el('div', { class: 'ziehen-werke' });
      const unten = el('div', { class: 'ziehen-stile' });
      const brett = el('div', { class: 'ziehen-brett' }, oben, unten);
      // Langes Drücken: kein „Bild speichern“-Menü (Android/iOS), das das Ziehen unterbricht
      brett.addEventListener('contextmenu', (e) => e.preventDefault());
      brett.addEventListener('dragstart', (e) => e.preventDefault());
      const kacheln = def.werke.map((w, i) => {
        const lupe = el('button', { type: 'button', class: 'ziehen-lupe', 'aria-label': `Werk ${i + 1} groß ansehen` }, '🔍');
        // Lupe: Antippen ohne Bewegung = groß ansehen; wer auf der Lupe losdrückt und zieht, zieht das Bild
        lupe.addEventListener('click', (e) => { e.stopPropagation(); if (e.detail === 0) zeigeGross(w.gross); });
        const k = el('div', { class: 'ziehen-werk', 'data-i': String(i), role: 'button', tabindex: '0', 'aria-label': `Werk ${i + 1}` },
          el('img', { src: w.klein, alt: `Werk ${i + 1}`, draggable: 'false' }), el('span', { class: 'ziehen-nr' }, `Werk ${i + 1}`), lupe);
        const platz = el('div', { class: 'ziehen-platz' }, k);
        oben.append(platz);
        return k;
      });
      const felder = new Map();
      for (const s of def.stile) {
        const f = el('div', { class: 'ziehen-feld', 'data-id': s.id, role: 'button', tabindex: '0' }, el('span', { class: 'ziehen-stilname' }, s.name), el('span', { class: 'ziehen-ablage' }));
        f.addEventListener('click', () => { if (gewaehlt != null) ablegen(gewaehlt, s.id, null); });
        f.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && gewaehlt != null) { e.preventDefault(); ablegen(gewaehlt, s.id, null); } });
        unten.append(f);
        felder.set(s.id, f);
      }
      const aktualisieren = () => {
        const z = antworten.filter(Boolean).length;
        status.textContent = z === N ? 'Alles richtig einsortiert!' : `${z} von ${N} Werken richtig einsortiert`;
      };
      const waehle = (i) => {
        gewaehlt = gewaehlt === i ? null : i;
        kacheln.forEach((k, j) => k.classList.toggle('gewaehlt', j === gewaehlt));
      };
      const einrasten = (i, id, animiert) => {
        antworten[i] = antwortString.wahl(id);
        const f = felder.get(id);
        const k = kacheln[i];
        k.classList.remove('gewaehlt'); k.classList.add('fest'); k.removeAttribute('tabindex');
        f.classList.add('richtig');
        const mini = el('img', { src: def.werke[i].klein, alt: `Werk ${i + 1}`, draggable: 'false' });
        mini.addEventListener('click', (e) => { e.stopPropagation(); zeigeGross(def.werke[i].gross); });
        f.querySelector('.ziehen-ablage').replaceChildren(mini);
        if (animiert) { feenstaub(f, 22); f.animate([{ transform: 'scale(1.06)' }, { transform: 'none' }], { duration: 300, easing: 'ease-out' }); }
      };
      const ablegen = async (i, id, flieger) => {
        if (fertig || beschaeftigt || antworten[i]) return;
        const f = felder.get(id);
        beschaeftigt = true;
        const ok = !f.classList.contains('richtig') && await teilPruefen(i, antwortString.wahl(id)).catch(() => null);
        beschaeftigt = false;
        gewaehlt = null; kacheln.forEach((k) => k.classList.remove('gewaehlt'));
        if (ok) {
          flieger?.remove();
          einrasten(i, id, true);
          ton.richtig();
          try { localStorage.setItem(speicher, JSON.stringify(antworten.map((a) => a && a.replace(/^wahl:/, '')))); } catch { /* egal */ }
          aktualisieren();
          if (antworten.every(Boolean)) {
            fertig = true;
            feenstaub(brett, 90, true);
            ton.fertig();
            setTimeout(() => absenden([...antworten]), 1500);
          }
        } else {
          ton.falsch();
          try { navigator.vibrate?.(80); } catch { /* iOS: gibt es nicht */ }
          f.classList.remove('falsch'); void f.offsetWidth; f.classList.add('falsch');
          setTimeout(() => f.classList.remove('falsch'), 600);
          const wackler = flieger || kacheln[i];
          await wackler.animate([{ translate: '0 0' }, { translate: '-8px 0' }, { translate: '8px 0' }, { translate: '-6px 0' }, { translate: '6px 0' }, { translate: '0 0' }], { duration: 400, easing: 'ease-in-out' }).finished.catch(() => {});
          if (flieger) await zurueck(flieger, kacheln[i]);
        }
      };
      const zurueck = async (flieger, k) => {
        const z = k.getBoundingClientRect();
        await flieger.animate([{ transform: flieger.style.transform }, { transform: `translate(${z.left}px, ${z.top}px) scale(1)` }],
          { duration: 280, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' }).finished.catch(() => {});
        flieger.remove();
        k.classList.remove('unterwegs');
      };
      // Ziehen mit Pointer Events
      kacheln.forEach((k, i) => {
        let start = null, flieger = null, ueber = null, versatz = null, aufLupe = false;
        const unterFinger = (x, y) => document.elementFromPoint(x, y)?.closest?.('.ziehen-feld') || null;
        k.addEventListener('pointerdown', (e) => {
          aufLupe = !!e.target.closest?.('.ziehen-lupe');
          if (aufLupe && (fertig || antworten[i])) return;
          if (fertig || antworten[i] || e.button > 0) return;
          start = { x: e.clientX, y: e.clientY, id: e.pointerId };
          k.setPointerCapture(e.pointerId);
        });
        k.addEventListener('pointermove', (e) => {
          if (!start || e.pointerId !== start.id) return;
          if (!flieger) {
            if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 8) return;
            const r = k.getBoundingClientRect();
            versatz = { x: start.x - r.left, y: start.y - r.top };
            flieger = k.cloneNode(true);
            flieger.classList.add('ziehen-flieger'); flieger.classList.remove('gewaehlt');
            Object.assign(flieger.style, { width: `${r.width}px`, height: `${r.height}px`, left: '0px', top: '0px' });
            (k.closest('dialog[open]') || document.body).append(flieger);
            k.classList.add('unterwegs');
            gewaehlt = null; kacheln.forEach((x) => x.classList.remove('gewaehlt'));
          }
          flieger.style.transform = `translate(${e.clientX - versatz.x}px, ${e.clientY - versatz.y}px) scale(1.12)`;
          const f = unterFinger(e.clientX, e.clientY);
          if (f !== ueber) { ueber?.classList.remove('ueber'); ueber = f; ueber?.classList.add('ueber'); }
        });
        const ende = async (e, abbruch) => {
          if (!start || e.pointerId !== start.id) return;
          start = null;
          ueber?.classList.remove('ueber');
          const f = ueber; ueber = null;
          if (!flieger) { if (!abbruch) { if (aufLupe) zeigeGross(def.werke[i].gross); else waehle(i); } return; }
          const fl = flieger; flieger = null;
          if (f && !abbruch) await ablegen(i, f.dataset.id, fl); else await zurueck(fl, k);
          if (antworten[i]) k.classList.remove('unterwegs');
        };
        k.addEventListener('pointerup', (e) => ende(e, false));
        k.addEventListener('pointercancel', (e) => ende(e, true));
        k.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!antworten[i]) waehle(i); } });
      });
      form.append(status, brett);
      // Gespeicherten Fortschritt wiederherstellen (nur, was wirklich stimmt)
      (async () => {
        let alt = [];
        try { alt = JSON.parse(localStorage.getItem(speicher) || '[]'); } catch { /* egal */ }
        if (Array.isArray(alt)) for (const [i, id] of alt.entries()) {
          if (i < N && id && felder.has(id) && !felder.get(id).classList.contains('richtig') && await teilPruefen(i, antwortString.wahl(id)).catch(() => null)) einrasten(i, id, false);
        }
        aktualisieren();
      })();
      aktualisieren();
      break;
    }
    case 'auktion': {
      // Immer nur ein Paar: antippen = bieten, sofort richtig/falsch mit Ton und Preisschildern, dann das nächste Paar.
      // Nach fünf Runden: mit mind. `mindestens` Treffern öffnet die Antwortkette („Satz|LRRLR“) die Auflösung, sonst neuer Satz.
      knopf.hidden = true;
      if (!Array.isArray(def.pruefungen)) { form.append(el('p', { class: 'auktion-meldung' }, 'Das Auktionshaus Miautheby’s öffnet gleich seine Türen … bitte später noch einmal vorbeischauen.')); break; }
      const werk = Object.fromEntries(def.werke.map((w) => [w.id, w]));
      const S = def.saetze.length, R = def.saetze[0].length, mindestens = def.mindestens || 3;
      const speicher = 'kuk.auktion.' + Array.from(def.werke.map((w) => w.titel).join('|')).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
      let satz = 0, wahl = '', treffer = [], beschaeftigt = false;
      const lies = () => { try { const x = JSON.parse(localStorage.getItem(speicher) || '{}'); if (Number.isInteger(x.s) && x.s >= 0 && x.s < S) { satz = x.s; if (typeof x.w === 'string' && /^[LR]*$/.test(x.w) && x.w.length < R) wahl = x.w; } } catch { /* egal */ } };
      const merke = () => { try { localStorage.setItem(speicher, JSON.stringify({ s: satz, w: wahl })); } catch { /* egal */ } };
      const ton = ziehenTon();
      const kopfzeile = el('div', { class: 'auktion-kopf' });
      const rundeText = el('span', { class: 'auktion-rundennr' });
      const punkte = el('span', { class: 'auktion-punkte', 'aria-label': 'Ergebnis der Runden' });
      kopfzeile.append(rundeText, punkte);
      const buehne = el('div', { class: 'auktion-buehne' });
      const meldung = el('p', { class: 'auktion-meldung', role: 'status', 'aria-live': 'polite' });
      form.append(kopfzeile, buehne, meldung);
      const zahl = (x) => x.toLocaleString('de-DE', { minimumFractionDigits: x < 10 ? 2 : 1, maximumFractionDigits: x < 10 ? 2 : 1 });
      const hochzaehlen = (feld, ziel, text) => {
        const t0 = performance.now(), dauer = 900;
        const schritt = (t) => { const f = Math.min(1, (t - t0) / dauer), e = 1 - (1 - f) ** 3; feld.textContent = f < 1 ? `${zahl(ziel * e)} Mio. $` : text; if (f < 1) requestAnimationFrame(schritt); };
        requestAnimationFrame(schritt);
      };
      const pruefe = (r, seite) => teilOeffnen(def.pruefungen[satz][r], antwortString.wahl(`${satz + 1}|${r + 1}|${seite}`)).catch(() => null);
      const preiseVon = async (k, r) => { try { return JSON.parse(bytes2text(await entschluesseln(await aesSchluessel(k), unb64(def.pruefungen[satz][r].extra)))); } catch { return null; } };
      const zeigePunkte = (aktuell = wahl.length) => {
        rundeText.textContent = `Runde ${Math.min(aktuell + 1, R)} von ${R}`;
        punkte.replaceChildren(...Array.from({ length: R }, (_, i) => el('span', { class: `auktion-punkt${treffer[i] === true ? ' ja' : treffer[i] === false ? ' nein' : ''}${i === aktuell ? ' jetzt' : ''}` }, treffer[i] === true ? '✓' : treffer[i] === false ? '✗' : '')));
      };
      const zeigeRunde = (rein = true) => {
        const r = wahl.length, paar = def.saetze[satz][r];
        zeigePunkte();
        const karte = el('div', { class: 'auktion-runde', role: 'radiogroup', 'aria-label': `Runde ${r + 1}: Welches Werk wurde teurer versteigert?` });
        const zeile = el('div', { class: 'auktion-paar' });
        paar.forEach((id, i) => {
          const w = werk[id], seite = i ? 'R' : 'L';
          const lupe = el('button', { type: 'button', class: 'ziehen-lupe auktion-lupe', 'aria-label': `${w.kuenstler}, ${w.titel} groß ansehen` }, '🔍');
          lupe.addEventListener('click', (e) => { e.stopPropagation(); zeigeGross(w.gross); });
          const b = el('div', { class: 'auktion-werk', role: 'radio', tabindex: '0', 'aria-checked': 'false', 'data-seite': seite },
            el('div', { class: 'auktion-bild' }, el('img', { src: w.klein, alt: `${w.kuenstler}, ${w.titel}`, draggable: 'false' }), lupe, el('span', { class: 'auktion-hammer', 'aria-hidden': 'true' }, '🔨')),
            el('p', { class: 'auktion-kuenstler' }, w.kuenstler), el('p', { class: 'auktion-titel' }, w.titel), el('p', { class: 'auktion-preis' }));
          const bieten = () => gebot(r, seite, karte);
          b.addEventListener('click', bieten);
          b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bieten(); } });
          zeile.append(b);
        });
        karte.append(zeile);
        buehne.replaceChildren(karte);
        if (rein) karte.animate([{ opacity: 0, transform: 'translateX(48px) rotate(1.5deg)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2, .8, .3, 1.15)' });
      };
      const gebot = async (r, seite, karte) => {
        if (beschaeftigt || r !== wahl.length) return;
        beschaeftigt = true;
        tonEntsperren();
        const werkeEl = [...karte.querySelectorAll('.auktion-werk')];
        werkeEl.forEach((x) => { const ich = x.dataset.seite === seite; x.setAttribute('aria-checked', String(ich)); x.classList.toggle('abgedunkelt', !ich); });
        karte.classList.add('geboten');
        hammerSchlag(karte); ton.tock();
        const [k] = await Promise.all([pruefe(r, seite), new Promise((ok) => setTimeout(ok, 650))]);
        const richtig = !!k;
        const gewinnerSeite = richtig ? seite : seite === 'L' ? 'R' : 'L';
        const k2 = k || await pruefe(r, gewinnerSeite);
        wahl += seite; treffer[r] = richtig; merke();
        karte.classList.add(richtig ? 'auktion-richtig' : 'auktion-falsch');
        if (richtig) { ton.kasse(); feenstaub(werkeEl.find((x) => x.dataset.seite === seite), 18, false); } else { ton.daneben(); navigator.vibrate?.(80); karte.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 320 }); }
        meldung.className = `auktion-meldung ${richtig ? 'richtig' : 'falsch'}`;
        meldung.textContent = richtig ? 'Richtig geboten!' : 'Daneben – das andere Werk war teurer.';
        const preise = k2 ? await preiseVon(k2, r) : null;
        werkeEl.forEach((x, j) => {
          if (x.dataset.seite === gewinnerSeite) x.classList.add('auktion-gewinner');
          const p = preise?.[j]; if (!p) return;
          const feld = x.querySelector('.auktion-preis'); feld.classList.add('sichtbar'); hochzaehlen(feld, p.usd, p.text);
        });
        zeigePunkte(r);
        await new Promise((ok) => setTimeout(ok, 2600));
        if (wahl.length < R) {
          await karte.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-48px) rotate(-1.5deg)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {});
          meldung.textContent = ''; meldung.className = 'auktion-meldung';
          beschaeftigt = false; zeigeRunde();
          return;
        }
        const anzahl = treffer.filter(Boolean).length;
        if (anzahl >= mindestens) {
          meldung.className = 'auktion-meldung richtig';
          meldung.textContent = `${anzahl} von ${R} richtig – zum Dritten: verkauft!`;
          hammerSchlag(buehne); ton.tock(); setTimeout(() => ton.fertig(), 500); feenstaub(buehne, 40, true);
          const antwortKette = [antwortString.wahl(`${satz + 1}|${wahl}`)];
          try { localStorage.removeItem(speicher); } catch { /* egal */ }
          setTimeout(() => absenden(antwortKette), 1800);
          return;
        }
        ton.falsch();
        meldung.className = 'auktion-meldung falsch'; void meldung.offsetWidth; meldung.classList.add('wackeln');
        meldung.textContent = `${anzahl} von ${R} richtig. ${def.falsch?.length ? def.falsch[Math.floor(Math.random() * def.falsch.length)] : 'Kein Zuschlag. Nochmal bieten!'} Gleich startet eine neue Auktion …`;
        satz = satz + 1 < S ? satz + 1 : Math.min(1, S - 1); wahl = ''; treffer = []; merke();
        await new Promise((ok) => setTimeout(ok, 3200));
        await buehne.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.95) rotate(-2deg)' }], { duration: 280, fill: 'forwards' }).finished.catch(() => {});
        buehne.getAnimations().forEach((x) => x.cancel());
        meldung.textContent = ''; meldung.className = 'auktion-meldung';
        beschaeftigt = false; zeigeRunde();
      };
      // Start: gespeicherten Stand wiederherstellen (Treffer der bereits gespielten Runden neu prüfen)
      lies();
      (async () => {
        if (wahl) { beschaeftigt = true; for (const [r, c] of [...wahl].entries()) treffer[r] = !!(await pruefe(r, c)); beschaeftigt = false; }
        zeigeRunde(false);
      })();
      sammeln = () => (wahl.length === R ? [antwortString.wahl(`${satz + 1}|${wahl}`)] : null);
      hinweisLeer = 'Bitte biete zuerst in allen Runden.';
      break;
    }
    case 'buchstaben': {
      // Grand Finale: jeder Buchstabe deckt genau eine Stelle auf (Positionen je Buchstabe verschlüsselt).
      // „Ich weiß es!“ prüft den ganzen Satz; sind alle Stellen offen, wird automatisch gelöst.
      knopf.hidden = true;
      const SPEICHER = 'kuk.finale.v1';
      const gesamt = def.gruppen.reduce((x, y) => x + y, 0);
      let st = { auf: {}, ein: [] };
      try { const x = JSON.parse(localStorage.getItem(SPEICHER) || 'null'); if (x && typeof x.auf === 'object' && Array.isArray(x.ein)) st = x; } catch { /* neu */ }
      const speichern = () => { try { localStorage.setItem(SPEICHER, JSON.stringify(st)); } catch { /* egal */ } };
      const feld = el('div', { class: 'finale-feld', role: 'group', 'aria-label': `Lösungssatz mit ${gesamt} Buchstaben` });
      const kaesten = [];
      let i0 = 0;
      for (const g of def.gruppen) {
        const wort = el('div', { class: 'finale-wort' });
        for (let k = 0; k < g; k++) { const b = el('span', { class: 'finale-kasten' }, el('span', { class: 'finale-zeichen' })); kaesten.push(b); wort.append(b); }
        feld.append(wort); i0 += g;
      }
      feld.style.setProperty('--max', Math.max(...def.gruppen));
      const setze = (i, z, animiert) => {
        const b = kaesten[i]; b.querySelector('.finale-zeichen').textContent = z; b.classList.add('offen');
        if (animiert) { b.classList.remove('dreht'); void b.offsetWidth; b.classList.add('dreht'); }
      };
      for (const [i, z] of Object.entries(st.auf)) if (kaesten[i]) setze(Number(i), z, false);

      const leiste = el('p', { class: 'finale-leiste', 'aria-label': 'Bisher eingegeben' });
      const zeigeLeiste = () => {
        leiste.textContent = '';
        if (!st.ein.length) { leiste.append(el('span', { class: 'finale-leer' }, 'Noch keine Buchstaben eingegeben.')); return; }
        leiste.append(el('span', { class: 'finale-leiste-titel' }, 'Eingegeben: '));
        st.ein.forEach((x) => leiste.append(el('span', { class: `finale-chip${x.ok ? '' : ' nix'}` }, x.z)));
      };
      zeigeLeiste();

      const eingabe = el('input', { type: 'text', class: 'eingabe finale-eingabe', maxlength: '1', inputmode: 'text', autocapitalize: 'characters', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'go', 'aria-label': 'Ein Buchstabe', placeholder: '?' });
      const aufdecken = el('button', { type: 'button', class: 'knopf knopf-haupt finale-aufdecken' }, 'Aufdecken');
      const zeile1 = el('div', { class: 'finale-eingabezeile' }, eingabe, aufdecken);
      const status = el('p', { class: 'finale-status', role: 'status', 'aria-live': 'polite' });
      const wissen = el('button', { type: 'button', class: 'knopf finale-wissen' }, def.knopfWissen || 'Ich weiß es!');
      const satzFeld = el('input', { type: 'text', class: 'eingabe', placeholder: 'Der ganze Satz', 'aria-label': 'Der ganze Lösungssatz', autocapitalize: 'characters', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' });
      const loesen = el('button', { type: 'button', class: 'knopf knopf-haupt' }, 'Lösen');
      const satzBox = el('div', { class: 'finale-satz', hidden: '' }, satzFeld, loesen);
      const satzStatus = el('p', { class: 'finale-status', role: 'status', 'aria-live': 'polite' });
      const steuerung = el('div', { class: 'finale-steuerung' }, zeile1, status, leiste, wissen, satzBox, satzStatus);
      form.append(feld, steuerung);

      const ton = ziehenTon();
      const zufallsSatz = (liste, alt, vorher) => { const f = liste?.length ? liste : [alt]; let x = f[Math.floor(Math.random() * f.length)]; if (f.length > 1) while (x === vorher) x = f[Math.floor(Math.random() * f.length)]; return x; };
      const wackeln = (x) => { x.classList.remove('wackeln'); void x.offsetWidth; x.classList.add('wackeln'); };
      let fertig = false, beschaeftigt = false;
      const positionen = new Map();
      const liesPositionen = async (z) => {
        if (positionen.has(z)) return positionen.get(z);
        const e = def.buchstaben[z];
        const k = await schluesselAusAntwort(antwortString.wahl('b' + z), unb64(e.s), def.iter);
        const p = JSON.parse(bytes2text(await entschluesseln(k, unb64(e.d))).trim());
        positionen.set(z, p); return p;
      };

      const finale = async (antwort, zeichen) => {
        fertig = true; steuerung.classList.add('weg');
        // Alle Kästchen füllen und nacheinander aufleuchten lassen
        [...zeichen].forEach((z, i) => { if (kaesten[i] && !kaesten[i].classList.contains('offen')) setze(i, z, false); });
        kaesten.forEach((b, i) => setTimeout(() => { b.classList.add('leuchtet'); if (i % 4 === 0) ton.richtig(); }, i * 70));
        const ende = kaesten.length * 70;
        const fenster = form.closest('dialog') || document.body;
        setTimeout(() => {
          ton.fertig(); feld.classList.add('geschafft');
          for (let w = 0; w < 7; w++) setTimeout(() => feenstaub(fenster, 70, true), w * 430);
        }, ende + 150);
        setTimeout(() => absenden([antwort]), ende + 3300);
      };
      const pruefeSatz = async (zeichen, ausEingabe) => {
        const antwort = antwortString.text(zeichen);
        const ok = await teilPruefen(0, antwort).catch(() => null);
        if (ok) { finale(antwort, antwort.slice(5).toUpperCase()); return true; }
        if (ausEingabe) { satzStatus.className = 'finale-status falsch'; satzStatus.textContent = zufallsSatz(def.falschSatz, 'Leider nicht.', satzStatus.textContent); wackeln(satzFeld); ton.falsch(); }
        return false;
      };

      const buchstabeAufdecken = async () => {
        if (fertig || beschaeftigt) return;
        const roh = eingabe.value.trim();
        if (!roh) { eingabe.focus(); return; }
        const z = roh.toUpperCase();
        eingabe.value = '';
        beschaeftigt = true; tonEntsperren();
        let stelle = null;
        if (/^[A-Z]$/.test(z)) {
          const p = await liesPositionen(z).catch(() => []);
          stelle = p.find((i) => !(i in st.auf)) ?? null;
        }
        st.ein.push({ z: z.slice(0, 1), ok: stelle != null });
        if (stelle != null) {
          st.auf[stelle] = z; speichern(); zeigeLeiste();
          setze(stelle, z, true); ton.richtig();
          status.className = 'finale-status'; status.textContent = '';
          if (Object.keys(st.auf).length >= gesamt) {
            const satz = kaesten.map((_, i) => st.auf[i]).join('');
            beschaeftigt = false; await pruefeSatz(satz, false); return;
          }
        } else {
          speichern(); zeigeLeiste();
          status.className = 'finale-status falsch';
          status.textContent = zufallsSatz(def.falschBuchstabe, 'Passt nicht.', status.textContent);
          wackeln(zeile1); ton.falsch(); navigator.vibrate?.(50);
        }
        beschaeftigt = false;
        eingabe.focus({ preventScroll: true });
      };
      eingabe.addEventListener('input', () => { eingabe.value = eingabe.value.slice(-1).toUpperCase(); });
      eingabe.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); buchstabeAufdecken(); } });
      aufdecken.addEventListener('click', buchstabeAufdecken);
      wissen.addEventListener('click', () => { satzBox.hidden = false; wissen.hidden = true; satzFeld.focus(); });
      const satzLoesen = async () => {
        if (fertig || beschaeftigt) return;
        if (!satzFeld.value.trim()) { satzFeld.focus(); return; }
        beschaeftigt = true; tonEntsperren(); loesen.disabled = true;
        satzStatus.className = 'finale-status'; satzStatus.textContent = 'Prüfe …';
        const ok = await pruefeSatz(satzFeld.value, true);
        if (ok) satzStatus.textContent = '';
        loesen.disabled = false; beschaeftigt = false;
      };
      satzFeld.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); satzLoesen(); } });
      loesen.addEventListener('click', satzLoesen);

      // Schon gelöst (erneut geöffnet): ganzer Satz steht im Feld
      if (geloest && /^text:/.test(geloest)) {
        fertig = true; steuerung.classList.add('weg'); feld.classList.add('geschafft');
        [...geloest.slice(5).toUpperCase()].forEach((z, i) => kaesten[i] && setze(i, z, false));
        kaesten.forEach((b) => b.classList.add('leuchtet'));
      }
      sammeln = () => null;
      hinweisLeer = '';
      break;
    }
    case 'wimmel': {
      // Wimmelbild mit eigenem Zoom (Pinch, Mausrad, Ziehen, Doppeltipp, +/−). Ein einzelner Tipp ohne Ziehen = „Hier ist Mayla“.
      // Geprüft wird die Rasterzelle im Originalbild – die Position steht nirgends im Klartext.
      knopf.hidden = true;
      const W = def.breite, H = def.hoehe, R = def.raster, MAX = def.maxZoom || 8;
      const rahmen = el('div', { class: 'wimmel-rahmen', role: 'application', 'aria-label': 'Wimmelbild: zoomen, verschieben und auf Mayla tippen' });
      rahmen.style.aspectRatio = `${W} / ${H}`;
      rahmen.style.width = `min(100%, calc(78vh * ${W / H}))`;
      const ebene = el('div', { class: 'wimmel-ebene' });
      const bild = el('img', { src: def.vorschau, alt: 'Wimmelbild', draggable: 'false' });
      const marken = el('div', { class: 'wimmel-marken' });
      ebene.append(bild, marken); rahmen.append(ebene);
      // Große Version nachladen
      const gross = new Image(); gross.onload = () => { bild.src = def.bild; }; gross.src = def.bild;
      const steuer = el('div', { class: 'wimmel-steuer' });
      const kn = (text, label) => el('button', { type: 'button', class: 'knopf knopf-klein wimmel-knopf', 'aria-label': label }, text);
      const plus = kn('+', 'Hineinzoomen'), minus = kn('−', 'Herauszoomen'), zurueck = kn('Zurücksetzen', 'Ansicht zurücksetzen');
      steuer.append(minus, plus, zurueck);
      const status = el('p', { class: 'wimmel-status', role: 'status', 'aria-live': 'polite' });
      const quer = W > H ? el('p', { class: 'wimmel-quer' }, 'Tipp: Dreh dein Handy quer.') : null;
      const tipps = el('div', { class: 'wimmel-tipps' });
      if (def.hinweise?.length) {
        const liste = el('ol', { class: 'wimmel-tipp-liste' });
        let n = 0;
        const tk = el('button', { type: 'button', class: 'schiebe-tipp wimmel-tipp-knopf' }, `💡 ${def.hinweisKnopf}`);
        tk.addEventListener('click', () => {
          liste.append(el('li', {}, def.hinweise[n++]));
          if (n >= def.hinweise.length) tk.remove(); else tk.textContent = `💡 Noch ein ${def.hinweisKnopf} (${n + 1}/${def.hinweise.length})`;
        });
        tipps.append(tk, liste);
      }
      form.append(rahmen, steuer);
      if (quer) form.append(quer);
      form.append(status, tipps);

      let s = 1, tx = 0, ty = 0, fertig = false, beschaeftigt = false;
      const bw = () => rahmen.clientWidth, bh = () => rahmen.clientHeight;
      const anwenden = (weich) => {
        s = Math.min(MAX, Math.max(1, s));
        tx = Math.min(0, Math.max(bw() - bw() * s, tx)); ty = Math.min(0, Math.max(bh() - bh() * s, ty));
        ebene.style.transition = weich ? 'transform .55s cubic-bezier(.2, .7, .2, 1)' : 'none';
        ebene.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
        rahmen.style.setProperty('--s', s);
        minus.disabled = s <= 1.001; plus.disabled = s >= MAX - 0.001;
      };
      const zoomUm = (faktor, px, py, weich) => { const ns = Math.min(MAX, Math.max(1, s * faktor)), f = ns / s; tx = px - (px - tx) * f; ty = py - (py - ty) * f; s = ns; anwenden(weich); };
      const zentriere = (ox, oy, ns, weich) => { s = ns; tx = bw() / 2 - (ox / W) * bw() * ns; ty = bh() / 2 - (oy / H) * bh() * ns; anwenden(weich); };
      plus.addEventListener('click', () => zoomUm(1.6, bw() / 2, bh() / 2, true));
      minus.addEventListener('click', () => zoomUm(1 / 1.6, bw() / 2, bh() / 2, true));
      zurueck.addEventListener('click', () => { s = 1; tx = ty = 0; anwenden(true); });
      rahmen.addEventListener('wheel', (e) => { e.preventDefault(); const r = rahmen.getBoundingClientRect(); zoomUm(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX - r.left, e.clientY - r.top, false); }, { passive: false });
      window.addEventListener('resize', () => anwenden(false));

      const kreis = (ox, oy, klasse) => {
        const k = el('span', { class: `wimmel-kreis ${klasse || ''}`, 'aria-hidden': 'true' });
        k.style.left = `${(ox / W) * 100}%`; k.style.top = `${(oy / H) * 100}%`;
        marken.append(k); return k;
      };
      const ton = ziehenTon();
      const antworten = async (cx, cy) => {
        if (fertig || beschaeftigt) return;
        const r = rahmen.getBoundingClientRect();
        const ox = ((cx - r.left - tx) / s / bw()) * W, oy = ((cy - r.top - ty) / s / bh()) * H;
        if (ox < 0 || oy < 0 || ox >= W || oy >= H) return;
        beschaeftigt = true; tonEntsperren();
        const k = kreis(ox, oy, 'pruefe');
        const antwort = antwortString.wahl(`c${Math.floor(ox / R)}r${Math.floor(oy / R)}`);
        const ok = await teilPruefen(0, antwort).catch(() => null);
        k.classList.remove('pruefe');
        if (!ok) {
          k.classList.add('falsch'); ton.falsch(); navigator.vibrate?.(60);
          const f = def.falsch?.length ? def.falsch : ['Leider nicht. Such weiter!'];
          let satz = f[Math.floor(Math.random() * f.length)];
          if (f.length > 1) while (satz === status.textContent) satz = f[Math.floor(Math.random() * f.length)];
          status.className = 'wimmel-status falsch'; void status.offsetWidth; status.classList.add('wackeln'); status.textContent = satz;
          setTimeout(() => k.remove(), 1100);
          beschaeftigt = false; return;
        }
        fertig = true; rahmen.classList.add('gefunden');
        k.classList.add('richtig'); ton.fertig();
        status.className = 'wimmel-status richtig'; status.textContent = 'Da ist sie!';
        zentriere(ox, oy, Math.min(MAX, 4), true);
        setTimeout(() => feenstaub(k, 30, true), 550);
        setTimeout(() => absenden([antwort]), 1900);
      };

      // Zeiger: ein Finger/Maus = verschieben oder tippen, zwei Finger = zoomen
      const zeiger = new Map();
      let geste = null, letzterTipp = null, tippUhr = null;
      const tipp = (cx, cy) => {
        const jetzt = Date.now();
        if (letzterTipp && jetzt - letzterTipp.t < 320 && Math.hypot(cx - letzterTipp.x, cy - letzterTipp.y) < 40) {
          // Doppeltipp: hineinzoomen, keine Antwort
          clearTimeout(tippUhr); tippUhr = null; letzterTipp = null;
          const r = rahmen.getBoundingClientRect(); zoomUm(2.5, cx - r.left, cy - r.top, true);
          return;
        }
        letzterTipp = { t: jetzt, x: cx, y: cy };
        clearTimeout(tippUhr);
        tippUhr = setTimeout(() => { tippUhr = null; letzterTipp = null; antworten(cx, cy); }, 320);
      };
      rahmen.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        try { rahmen.setPointerCapture(e.pointerId); } catch { /* egal */ }
        zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (zeiger.size === 1) geste = { art: 'pan', sx: e.clientX, sy: e.clientY, tx, ty, t: Date.now(), bewegt: false };
        else if (zeiger.size === 2) {
          const [a, b] = [...zeiger.values()], r = rahmen.getBoundingClientRect();
          geste = { art: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s, tx, ty, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top, bewegt: true };
          clearTimeout(tippUhr); tippUhr = null; letzterTipp = null;
        }
      });
      rahmen.addEventListener('pointermove', (e) => {
        if (!zeiger.has(e.pointerId) || !geste) return;
        zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (geste.art === 'pan') {
          const dx = e.clientX - geste.sx, dy = e.clientY - geste.sy;
          if (!geste.bewegt && Math.hypot(dx, dy) > 8) geste.bewegt = true;
          if (geste.bewegt) { tx = geste.tx + dx; ty = geste.ty + dy; anwenden(false); }
        } else if (zeiger.size >= 2) {
          const [a, b] = [...zeiger.values()], r = rahmen.getBoundingClientRect();
          const ns = Math.min(MAX, Math.max(1, geste.s * Math.hypot(a.x - b.x, a.y - b.y) / geste.d));
          const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
          const ix = (geste.mx - geste.tx) / geste.s, iy = (geste.my - geste.ty) / geste.s;
          s = ns; tx = mx - ix * ns; ty = my - iy * ns; anwenden(false);
        }
      });
      const loslassen = (e) => {
        if (!zeiger.has(e.pointerId)) return;
        zeiger.delete(e.pointerId);
        if (geste?.art === 'pan' && e.type === 'pointerup' && !geste.bewegt && Date.now() - geste.t < 600) tipp(e.clientX, e.clientY);
        if (zeiger.size === 1) { const [p] = [...zeiger.values()]; geste = { art: 'pan', sx: p.x, sy: p.y, tx, ty, t: 0, bewegt: true }; }
        else if (!zeiger.size) geste = null;
      };
      rahmen.addEventListener('pointerup', loslassen);
      rahmen.addEventListener('pointercancel', loslassen);
      rahmen.addEventListener('contextmenu', (e) => e.preventDefault());
      rahmen.addEventListener('dragstart', (e) => e.preventDefault());
      requestAnimationFrame(() => anwenden(false));

      // Schon gelöst (erneut geöffnet): direkt auf Mayla gezoomt, grüner Kreis
      const m = /c(\d+)r(\d+)/.exec(geloest || '');
      if (m) {
        fertig = true; rahmen.classList.add('gefunden');
        const ox = (Number(m[1]) + 0.5) * R, oy = (Number(m[2]) + 0.5) * R;
        kreis(ox, oy, 'richtig');
        const hin = () => { if (bw()) zentriere(ox, oy, Math.min(MAX, 4), false); else requestAnimationFrame(hin); };
        requestAnimationFrame(hin);
      }
      sammeln = () => null;
      hinweisLeer = 'Tipp auf die Stelle, an der du Mayla siehst.';
      break;
    }
    case 'schiebe': {
      // 3 × 3-Schiebepuzzle; Feld 8 (unten rechts) ist leer. Erst wenn das Bild komplett ist, entstehen Eingabe, Prüfen und Tipp.
      knopf.hidden = true;
      const N = 3, LEER = N * N - 1;
      const speicher = 'kuk.schiebe.' + Array.from(def.bild.slice(-60)).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
      const nachbarn = (p) => { const r = Math.floor(p / N), c = p % N, x = []; if (r > 0) x.push(p - N); if (r < N - 1) x.push(p + N); if (c > 0) x.push(p - 1); if (c < N - 1) x.push(p + 1); return x; };
      const geloestStand = () => Array.from({ length: N * N }, (_, i) => i); // stand[feld] = kachel
      const falschLiegend = (st) => st.filter((k, f) => k !== LEER && k !== f).length;
      const abstand = (st) => st.reduce((sum, k, f) => (k === LEER ? sum : sum + Math.abs(Math.floor(k / N) - Math.floor(f / N)) + Math.abs((k % N) - (f % N))), 0);
      const mischen = () => {
        for (;;) {
          const st = geloestStand(); let leer = LEER, vorher = -1;
          const zuege = 80 + Math.floor(Math.random() * 41);
          for (let z = 0; z < zuege; z++) {
            const moeglich = nachbarn(leer).filter((x) => x !== vorher);
            const w = moeglich[Math.floor(Math.random() * moeglich.length)];
            st[leer] = st[w]; st[w] = LEER; vorher = leer; leer = w;
          }
          if (falschLiegend(st) >= 6 && abstand(st) >= 10) return st;
        }
      };
      let zustand = null;
      try { zustand = JSON.parse(localStorage.getItem(speicher) || 'null'); } catch { zustand = null; }
      const gueltig = (z) => z && Array.isArray(z.st) && z.st.length === N * N && new Set(z.st).size === N * N && z.st.every((k) => Number.isInteger(k) && k >= 0 && k < N * N);
      if (!gueltig(zustand)) zustand = { st: mischen(), zuege: 0, fertig: false };
      const merke = () => { try { localStorage.setItem(speicher, JSON.stringify(zustand)); } catch { /* egal */ } };
      merke();

      const brett = el('div', { class: 'schiebe-brett', role: 'grid', 'aria-label': 'Schiebepuzzle, 3 mal 3 Felder' });
      const kacheln = [];
      for (let k = 0; k < N * N; k++) {
        const kachel = el('div', { class: `schiebe-kachel${k === LEER ? ' schiebe-letzte' : ''}`, 'data-k': String(k), role: 'gridcell', 'aria-label': `Teil ${k + 1}` });
        kachel.style.backgroundImage = `url("${def.bild}")`;
        kachel.style.backgroundPosition = `${(k % N) * 50}% ${Math.floor(k / N) * 50}%`;
        kacheln.push(kachel); brett.append(kachel);
      }
      const glanz = el('div', { class: 'schiebe-glanz', 'aria-hidden': 'true' });
      const vorlage = el('img', { class: 'schiebe-vorlage', src: def.bild, alt: '', draggable: 'false' });
      brett.append(vorlage, glanz);
      const zaehler = el('span', { class: 'schiebe-zaehler', 'aria-live': 'polite' });
      const neuKnopf = el('button', { type: 'button', class: 'knopf knopf-klein schiebe-neu' }, 'Neu mischen');
      const leiste = el('div', { class: 'schiebe-leiste' }, zaehler, el('span', { class: 'schiebe-knoepfe' }, neuKnopf));
      const erklaerung = el('p', { class: 'schiebe-erklaerung' }, 'Das Teil unten rechts fehlt absichtlich: Es taucht auf, sobald alle anderen Teile richtig liegen.');
      const unten = el('div', { class: 'schiebe-unten' });
      form.append(leiste, brett, erklaerung, unten);

      const zeichne = () => {
        zustand.st.forEach((k, f) => { kacheln[k].style.transform = `translate(${(f % N) * 100}%, ${Math.floor(f / N) * 100}%)`; });
        zaehler.textContent = `${zustand.zuege} ${zustand.zuege === 1 ? 'Zug' : 'Züge'}`;
      };
      const leerFeld = () => zustand.st.indexOf(LEER);
      let eingabeDa = false;
      const zeigeEingabe = () => {
        if (eingabeDa) return; eingabeDa = true;
        leiste.classList.add('versteckt'); erklaerung.remove();
        const input = el('input', { type: 'text', class: 'eingabe schiebe-eingabe', placeholder: def.platzhalter, 'aria-label': def.platzhalter, autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' });
        const pruef = el('button', { type: 'button', class: 'knopf schiebe-pruefen' }, 'Prüfen');
        const tippText = el('p', { class: 'schiebe-tipp-text', hidden: '' }, def.hinweis);
        const tipp = el('button', { type: 'button', class: 'schiebe-tipp' }, `💡 ${def.hinweisKnopf}`);
        tipp.addEventListener('click', () => { tippText.hidden = false; tipp.remove(); });
        const senden = () => { if (!input.value.trim()) { input.focus(); return; } absenden([antwortString.text(input.value)]); };
        pruef.addEventListener('click', senden);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); senden(); } });
        if (def.frageNachher) unten.append(el('p', { class: 'schiebe-frage' }, def.frageNachher));
        unten.append(el('div', { class: 'bild-zeile' }, input, pruef));
        if (def.hinweis) unten.append(tipp, tippText);
        unten.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 400, easing: 'ease-out' });
      };
      const fertigMachen = (frisch) => {
        brett.classList.add('komplett');
        if (frisch) {
          glanz.animate([{ transform: 'translateX(-120%) skewX(-20deg)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'translateX(220%) skewX(-20deg)', opacity: 0 }], { duration: 1100, delay: 350, easing: 'ease-in-out' });
          feenstaub(brett, 30, true); ziehenTon().fertig();
          setTimeout(zeigeEingabe, 1300);
        } else zeigeEingabe();
      };
      const ziehe = (k) => {
        if (zustand.fertig) return false;
        const f = zustand.st.indexOf(k), leer = leerFeld();
        if (!nachbarn(leer).includes(f)) return false;
        tonEntsperren();
        zustand.st[leer] = k; zustand.st[f] = LEER; zustand.zuege++;
        zeichne();
        if (zustand.st.every((x, i) => x === i)) { zustand.fertig = true; merke(); fertigMachen(true); } else merke();
        return true;
      };
      // Tippen oder Wischen in Richtung des leeren Felds
      let start = null;
      brett.addEventListener('pointerdown', (e) => {
        const kachel = e.target.closest('.schiebe-kachel'); if (!kachel || zustand.fertig) return;
        e.preventDefault();
        start = { k: Number(kachel.dataset.k), x: e.clientX, y: e.clientY, id: e.pointerId };
        try { brett.setPointerCapture(e.pointerId); } catch { /* egal */ }
      });
      brett.addEventListener('pointerup', (e) => {
        if (!start || e.pointerId !== start.id) return;
        const { k, x, y } = start; start = null;
        const dx = e.clientX - x, dy = e.clientY - y, weit = Math.hypot(dx, dy) > 18;
        if (weit) {
          const f = zustand.st.indexOf(k), leer = leerFeld();
          const richtung = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : -1) : (dy > 0 ? N : -N);
          if (leer - f !== richtung || (Math.abs(richtung) === 1 && Math.floor(leer / N) !== Math.floor(f / N))) { wackle(kacheln[k]); return; }
        }
        if (!ziehe(k)) wackle(kacheln[k]);
      });
      brett.addEventListener('pointercancel', () => { start = null; });
      brett.addEventListener('contextmenu', (e) => e.preventDefault());
      brett.addEventListener('dragstart', (e) => e.preventDefault());
      // Tastatur: Pfeiltasten schieben die passende Kachel ins leere Feld
      brett.tabIndex = 0;
      brett.addEventListener('keydown', (e) => {
        const leer = leerFeld(), r = Math.floor(leer / N), c = leer % N;
        const quelle = { ArrowUp: r < N - 1 ? leer + N : -1, ArrowDown: r > 0 ? leer - N : -1, ArrowLeft: c < N - 1 ? leer + 1 : -1, ArrowRight: c > 0 ? leer - 1 : -1 }[e.key];
        if (quelle == null) return; e.preventDefault(); if (quelle >= 0) ziehe(zustand.st[quelle]);
      });
      const wackle = (kachel) => { const t = kachel.style.transform; kachel.animate([{ transform: t }, { transform: `${t} translateX(-3%)` }, { transform: `${t} translateX(3%)` }, { transform: t }], { duration: 220 }); };
      neuKnopf.addEventListener('click', () => { if (zustand.fertig) return; zustand = { st: mischen(), zuege: 0, fertig: false }; merke(); brett.classList.add('mischt'); zeichne(); setTimeout(() => brett.classList.remove('mischt'), 450); });
      brett.classList.add('ohne-animation'); zeichne(); requestAnimationFrame(() => requestAnimationFrame(() => brett.classList.remove('ohne-animation')));
      if (zustand.fertig) fertigMachen(false);
      hinweisLeer = 'Bitte gib zuerst eine Antwort ein.';
      sammeln = () => { const i = unten.querySelector('input'); return i?.value.trim() ? [antwortString.text(i.value)] : null; };
      break;
    }
    case 'wahrfalsch': {
      // Alle Aussagen auf einmal markieren; geprüft wird nur die Gesamtlösung
      const N = def.aussagen.length;
      const speicher = 'kuk.wahr.' + Array.from(def.aussagen.join('|')).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
      let wahl = [];
      try { wahl = JSON.parse(localStorage.getItem(speicher) || '[]'); } catch { /* egal */ }
      if (!Array.isArray(wahl)) wahl = [];
      wahl = def.aussagen.map((_, i) => (wahl[i] === 'W' || wahl[i] === 'E' ? wahl[i] : null));
      const status = el('p', { class: 'antwort-klein wahr-status', role: 'status' });
      const liste = el('ol', { class: 'wahr-liste' });
      const aktualisieren = () => {
        const zahl = wahl.filter(Boolean).length;
        status.textContent = zahl === N ? 'Alles markiert – jetzt prüfen!' : `${zahl} von ${N} Geschichten markiert`;
        knopf.disabled = zahl < N;
        try { localStorage.setItem(speicher, JSON.stringify(wahl)); } catch { /* egal */ }
      };
      def.aussagen.forEach((text, i) => {
        const knoepfe = el('div', { class: 'wahr-knoepfe', role: 'radiogroup', 'aria-label': `Geschichte ${i + 1}` });
        const karte = el('li', { class: 'wahr-karte' }, el('span', { class: 'wahr-nr' }, String(i + 1)), el('p', { class: 'wahr-text' }, text), knoepfe);
        ['W', 'E'].forEach((code, j) => {
          const b = el('button', { type: 'button', class: `wahr-knopf wahr-knopf-${code}`, role: 'radio', 'aria-checked': String(wahl[i] === code) }, def.optionen[j]);
          b.addEventListener('click', () => {
            wahl[i] = code;
            knoepfe.querySelectorAll('.wahr-knopf').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
            karte.dataset.wahl = code;
            aktualisieren();
          });
          knoepfe.append(b);
        });
        if (wahl[i]) karte.dataset.wahl = wahl[i];
        liste.append(karte);
      });
      form.append(liste, status);
      hinweisLeer = 'Bitte markiere zuerst alle Geschichten.';
      sammeln = () => (wahl.some((x) => !x) ? null : wahl.map((x) => antwortString.wahl(x)));
      nachSperren = () => { knopf.disabled = wahl.some((x) => !x); };
      aktualisieren();
      break;
    }
    case 'linien': {
      // Zwei Spalten, Verbindungen per Antippen, Linien als SVG-Overlay
      const NS = 'http://www.w3.org/2000/svg';
      const FARBEN = ['#e4572e', '#2e86ab', '#7a9e1f', '#a23b72', '#f2a541', '#3c6e71', '#c1121f', '#6a4c93', '#1b998b'];
      const N = def.personen.length;
      const verb = new Array(N).fill(null); // Person i → Marotten-ID
      const fest = new Array(N).fill(false);
      let pruefStand = []; // Person i: Linie als richtig bestätigt → eingeloggt
      const speicher = 'kuk.linien.' + Array.from(def.marotten.map((m) => m.text).join('|')).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
      let aktiv = null; // { seite: 'p' | 'm', id }
      let fertig = false;
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'linien-svg'); svg.setAttribute('aria-hidden', 'true');
      const links = el('div', { class: 'linien-spalte linien-links' });
      const rechts = el('div', { class: 'linien-spalte linien-rechts' });
      const feld = el('div', { class: 'linien-feld' }, links, rechts);
      feld.prepend(svg);
      const status = el('p', { class: 'antwort-klein linien-status', role: 'status' });
      const pKnoepfe = def.personen.map((p, i) => {
        // Porträt antippen = groß ansehen, Rest des Kastens antippen = auswählen
        const bild = el('span', { class: 'linien-bild', role: 'button', tabindex: '0', 'aria-label': `Porträt von ${p.name} vergrößern` },
          el('img', { src: p.bild, alt: `Porträt von ${p.name}` }), el('span', { class: 'linien-lupe', 'aria-hidden': 'true' }, '🔍'));
        const gross = (e) => { e.stopPropagation(); e.preventDefault(); zeigeGross(p.bild); };
        bild.addEventListener('click', gross);
        bild.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') gross(e); });
        const b = el('div', { class: 'linien-person', role: 'button', tabindex: '0', 'data-i': String(i) }, bild, el('span', { class: 'linien-name' }, p.name));
        b.addEventListener('click', () => tippe('p', i));
        b.addEventListener('keydown', (e) => { if (e.target === b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tippe('p', i); } });
        links.append(b);
        return b;
      });
      const mKnoepfe = new Map();
      for (const m of def.marotten) {
        const b = el('button', { type: 'button', class: 'linien-marotte', 'data-id': m.id }, m.text);
        b.addEventListener('click', () => tippe('m', m.id));
        rechts.append(b);
        mKnoepfe.set(m.id, b);
      }
      const tippe = (seite, id) => {
        if (fertig || form.classList.contains('gesperrt')) return;
        // Eingeloggte (richtige) Linien bleiben fest
        if (seite === 'p' ? fest[id] : fest.some((f, k) => f && verb[k] === id)) return;
        if (aktiv && aktiv.seite !== seite) {
          const p = seite === 'p' ? id : aktiv.id;
          const m = seite === 'm' ? id : aktiv.id;
          for (let k = 0; k < N; k++) if (verb[k] === m) verb[k] = null;
          verb[p] = m; aktiv = null;
        } else if (aktiv && aktiv.id === id) {
          aktiv = null;
        } else {
          // Ein schon verbundenes Element antippen: alte Verbindung lösen und es neu auswählen
          if (seite === 'p') verb[id] = null; else for (let k = 0; k < N; k++) if (verb[k] === id) verb[k] = null;
          aktiv = { seite, id };
        }
        zeichne();
      };
      const zeichne = () => {
        pKnoepfe.forEach((b, i) => {
          const f = verb[i] ? FARBEN[i % FARBEN.length] : '';
          b.style.setProperty('--farbe', f || 'transparent');
          b.classList.toggle('verbunden', !!verb[i]);
          b.classList.toggle('aktiv', aktiv?.seite === 'p' && aktiv.id === i);
          b.classList.toggle('fest', fest[i]);
        });
        for (const [id, b] of mKnoepfe) {
          const i = verb.indexOf(id);
          b.style.setProperty('--farbe', i >= 0 ? FARBEN[i % FARBEN.length] : 'transparent');
          b.classList.toggle('verbunden', i >= 0);
          b.classList.toggle('aktiv', aktiv?.seite === 'm' && aktiv.id === id);
          b.classList.toggle('fest', i >= 0 && fest[i]);
        }
        const box = feld.getBoundingClientRect();
        svg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
        svg.setAttribute('width', box.width); svg.setAttribute('height', box.height);
        svg.textContent = '';
        verb.forEach((id, i) => {
          if (!id) return;
          const a = pKnoepfe[i].getBoundingClientRect(), z = mKnoepfe.get(id).getBoundingClientRect();
          const x1 = a.right - box.left, y1 = a.top + a.height / 2 - box.top;
          const x2 = z.left - box.left, y2 = z.top + z.height / 2 - box.top;
          const farbe = FARBEN[i % FARBEN.length];
          for (const [x, y] of [[x1, y1], [x2, y2]]) {
            const c = document.createElementNS(NS, 'circle');
            c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 4); c.setAttribute('fill', farbe);
            svg.append(c);
          }
          const l = document.createElementNS(NS, 'line');
          l.setAttribute('x1', x1); l.setAttribute('y1', y1); l.setAttribute('x2', x2); l.setAttribute('y2', y2);
          l.setAttribute('stroke', farbe); l.setAttribute('stroke-width', fest[i] && !fertig ? '4' : '3'); l.setAttribute('stroke-linecap', 'round');
          if (!fest[i] && !fertig && id === pruefStand[i]) l.setAttribute('stroke-dasharray', '6 6');
          svg.append(l);
        });
        const zahl = verb.filter(Boolean).length;
        if (!fertig) {
          const ok = fest.filter(Boolean).length;
          status.textContent = ok && zahl === N && form.classList.contains('geprueft') && verb.some((id, k) => !fest[k] && id === pruefStand[k])
            ? `🔒 ${ok} von ${N} sitzen. Die gestrichelten Linien stimmen noch nicht – tipp sie an und verbinde neu.`
            : (zahl === N ? 'Alle Linien gezogen – jetzt prüfen!' : `${zahl} von ${N} Linien gezogen`) + (ok ? ` · ${ok} sitzen schon 🔒` : '');
          knopf.disabled = zahl < N;
        }
      };
      new ResizeObserver(() => zeichne()).observe(feld);
      window.addEventListener('orientationchange', () => setTimeout(zeichne, 300));
      feld.querySelectorAll('img').forEach((img) => img.addEventListener('load', zeichne));
      form.append(el('p', { class: 'antwort-klein' }, 'Tipp auf ein Porträt, um es groß anzusehen.'), status, feld);
      hinweisLeer = 'Bitte verbinde zuerst alle Namen mit einem Spleen.';
      sammeln = () => (verb.some((x) => !x) ? null : verb.map((id) => antwortString.wahl(id)));
      // Nach dem Prüfen: richtige Linien einloggen (gespeichert), falsche bleiben zum Umsortieren stehen
      rueckmeldung = async (r) => {
        (r.treffer || []).forEach((t, i) => { if (t) fest[i] = true; });
        form.classList.add('geprueft'); pruefStand = [...verb];
        try { localStorage.setItem(speicher, JSON.stringify(verb.map((id, i) => (fest[i] ? id : null)))); } catch { /* egal */ }
        zeichne();
      };
      // Eingeloggte Linien vom letzten Mal wiederherstellen (nur, was wirklich noch stimmt)
      (async () => {
        let alt = null;
        try { alt = JSON.parse(localStorage.getItem(speicher) || 'null'); } catch { /* egal */ }
        if (!Array.isArray(alt)) return;
        for (const [i, id] of alt.entries()) {
          if (i >= N || !id || fertig || !mKnoepfe.has(id)) continue;
          if (await teilPruefen(i, antwortString.wahl(id))) { for (let k = 0; k < N; k++) if (verb[k] === id) verb[k] = null; verb[i] = id; fest[i] = true; }
        }
        if (fest.some(Boolean)) form.classList.add('geprueft');
        zeichne();
      })();
      nachSperren = () => { if (!fertig) knopf.disabled = verb.some((x) => !x); };
      zeigeGeloest = (antworten) => {
        const ids = (antworten || []).join(' ').match(/m\d+/g) || [];
        ids.forEach((id, i) => { if (i < N) verb[i] = id; });
        fertig = true; aktiv = null; fest.fill(true);
        form.classList.add('linien-fertig');
        knopf.remove(); hinweis.remove(); status.remove();
        zeichne();
      };
      requestAnimationFrame(zeichne);
      break;
    }
    case 'bilder': {
      if (def.einzeln) {
        // Jedes Bild einzeln prüfen; gelöste Bilder bleiben gespeichert. Sind alle richtig, öffnet sich die Auflösung.
        knopf.hidden = true;
        const speicher = 'kuk.bilder.' + Array.from(def.bilder.map((b) => b.src.slice(-40)).join('|')).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
        let stand = {};
        try { stand = JSON.parse(localStorage.getItem(speicher) || '{}') || {}; } catch { stand = {}; }
        const geloest = def.bilder.map(() => null);
        const liste = el('div', { class: 'bilderliste bilderliste-einzeln' });
        const fertig = () => { if (geloest.every(Boolean)) setTimeout(() => absenden(geloest), 700); };
        const karten = def.bilder.map((b, i) => {
          const img = el('img', { src: b.src, alt: `Werk ${i + 1}`, loading: 'lazy' });
          img.addEventListener('click', () => zeigeGross(b.src));
          const input = el('input', { type: 'text', class: 'eingabe', placeholder: def.platzhalter, 'aria-label': `${def.platzhalter} zu Werk ${i + 1}`, autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' });
          const pruef = el('button', { type: 'button', class: 'knopf knopf-klein bild-pruefen' }, 'Prüfen');
          const status = el('p', { class: 'bild-status', role: 'status', 'aria-live': 'polite' });
          const karte = el('div', { class: 'bildkarte' }, el('span', { class: 'bildkarte-nr' }, `Werk ${i + 1}`), img, el('div', { class: 'bild-zeile' }, input, pruef), status);
          const loesen = (wert, frisch) => {
            geloest[i] = antwortString.text(wert);
            karte.classList.add('geloest'); input.value = wert; input.disabled = true; pruef.disabled = true; pruef.textContent = '✓';
            status.className = 'bild-status richtig'; status.textContent = 'Richtig erkannt!';
            if (frisch) { stand[i] = wert; try { localStorage.setItem(speicher, JSON.stringify(stand)); } catch { /* egal */ } feenstaub(karte, 16, false); ziehenTon().richtig(); }
          };
          const pruefen = async () => {
            if (geloest[i] || pruef.disabled) return;
            const wert = input.value.trim();
            if (!wert) { status.className = 'bild-status'; status.textContent = 'Bitte gib zuerst etwas ein.'; return; }
            tonEntsperren();
            pruef.disabled = true; pruef.textContent = 'Prüfe …';
            const k = await teilPruefen(i, antwortString.text(wert)).catch(() => null);
            if (k) { loesen(wert, true); input.blur(); fertig(); return; }
            pruef.disabled = false; pruef.textContent = 'Prüfen';
            ziehenTon().falsch();
            status.className = 'bild-status falsch'; void status.offsetWidth; status.classList.add('wackeln');
            const f = def.falsch?.length ? def.falsch : ['Leider falsch. Schau nochmal genau hin!'];
            let satz = f[Math.floor(Math.random() * f.length)];
            if (f.length > 1) while (satz === status.textContent) satz = f[Math.floor(Math.random() * f.length)];
            status.textContent = satz;
          };
          pruef.addEventListener('click', pruefen);
          input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pruefen(); } });
          input.addEventListener('input', () => { if (status.classList.contains('falsch')) { status.textContent = ''; status.className = 'bild-status'; } });
          liste.append(karte);
          return { loesen, i };
        });
        form.append(liste);
        // Gespeicherte Einzel-Lösungen wiederherstellen (nur, wenn sie den Teil wirklich öffnen)
        (async () => {
          for (const { loesen, i } of karten) {
            if (typeof stand[i] !== 'string') continue;
            if (await teilPruefen(i, antwortString.text(stand[i])).catch(() => null)) loesen(stand[i], false);
          }
          fertig();
        })();
        hinweisLeer = 'Bitte erkenne zuerst alle Werke.';
        sammeln = () => (geloest.every(Boolean) ? geloest : null);
        break;
      }
      const felder = [];
      const liste = el('div', { class: 'bilderliste' });
      def.bilder.forEach((b, i) => {
        const img = el('img', { src: b.src, alt: `Bild ${i + 1}`, loading: 'lazy' });
        img.addEventListener('click', () => zeigeGross(b.src));
        const karte = el('div', { class: 'bildkarte' }, el('span', { class: 'bildkarte-nr' }, `Nr. ${i + 1}`), img);
        if (b.unterschrift) karte.append(el('p', { class: 'antwort-klein' }, b.unterschrift));
        for (const f of def.felder) {
          const input = el('input', { type: 'text', class: 'eingabe', placeholder: f, 'aria-label': `${f} zu Bild ${i + 1}`, autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
          felder.push(input);
          karte.append(el('label', { class: 'feld' }, el('span', {}, f), input));
        }
        liste.append(karte);
      });
      form.append(liste);
      hinweisLeer = 'Bitte fülle mindestens ein Feld aus.';
      sammeln = () => (felder.every((f) => !f.value.trim()) ? null : felder.map((f) => antwortString.text(f.value)));
      break;
    }
    case 'deutung': {
      const felder = [];
      const liste = el('div', { class: 'deutung' });
      def.felder.forEach((f, i) => {
        const ta = el('textarea', { class: 'eingabe', rows: '2', placeholder: 'Dein Titel', 'aria-label': `Dein Titel für ${f.name}` });
        felder.push(ta);
        const kopf = el('span', { class: 'deutung-name' }, el('b', {}, `${i + 1}`), ` ${f.name}`);
        const label = el('label', { class: 'feld deutung-feld' }, kopf);
        if (f.hinweis) label.append(el('small', {}, f.hinweis));
        label.append(ta);
        liste.append(label);
      });
      form.append(liste);
      hinweisLeer = 'Bitte gib allen Feldern einen Titel.';
      sammeln = () => (felder.some((f) => !f.value.trim()) ? null : felder.map((f) => f.value.trim()));
      break;
    }
    case 'regler': {
      // Schätzfragen mit Schieberegler und Plus/Minus; jede Frage hat ihren eigenen Prüfen-Knopf.
      // Im Zielbereich: „Gut geschätzt!“ bzw. „Volltreffer!“ bei der exakten Zahl – die exakte Zahl steht dann in Klammern.
      // Sind alle Fragen gelöst, geht es automatisch zur Auflösung.
      knopf.hidden = true;
      const kurzHash = async (salz, s) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salz + s))), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 10);
      const zahl = (v) => Number(v).toLocaleString('de-DE');
      let abgegeben = false;
      const zeilen = def.fragen.map((f, i) => {
        const wert = el('output', { class: 'regler-wert' });
        const regler = el('input', { type: 'range', class: 'regler', min: f.min, max: f.max, step: f.schritt, value: f.start, 'aria-label': f.frage });
        const waerme = el('p', { class: 'regler-waerme', role: 'status', 'aria-live': 'polite' });
        const pruefKnopf = el('button', { type: 'button', class: 'knopf knopf-klein regler-pruefen' }, 'Prüfen');
        const z = { f, regler, waerme, geloest: false };
        const zeigen = () => { wert.textContent = zahl(regler.value) + (f.einheit ? ` ${f.einheit}` : ''); };
        const aendern = () => { if (z.geloest) return; zeigen(); waerme.textContent = ''; waerme.className = 'regler-waerme'; };
        regler.addEventListener('input', aendern);
        const schritte = [];
        const schrittKnopf = (richtung, zeichen, name) => {
          const b = el('button', { type: 'button', class: 'regler-schritt', 'aria-label': name }, zeichen);
          let timer = null, wdh = null;
          const tick = () => { if (z.geloest) return; regler.value = String(Math.min(f.max, Math.max(f.min, Number(regler.value) + richtung * f.schritt))); aendern(); };
          const stopp = () => { clearTimeout(timer); clearInterval(wdh); timer = wdh = null; };
          // Gedrückt halten = schnell weiterzählen
          b.addEventListener('pointerdown', (e) => { e.preventDefault(); tick(); timer = setTimeout(() => { wdh = setInterval(tick, 70); }, 400); });
          for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stopp);
          b.addEventListener('click', (e) => { if (e.detail === 0) tick(); }); // Tastatur
          schritte.push(b);
          return b;
        };
        pruefKnopf.addEventListener('click', async () => {
          if (z.geloest) return;
          pruefKnopf.disabled = true; pruefKnopf.textContent = 'Prüfe …';
          const v = Number(regler.value);
          const s = antwortString.wahl(String(v));
          const k = await teilPruefen(i, s).catch(() => null);
          let stufe, text;
          if (k) {
            const exakt = await teilExtra?.(i, k).catch(() => null);
            const genau = exakt != null && Number(exakt) === v;
            stufe = genau ? 'treffer' : 'gut';
            text = genau ? `Volltreffer! (exakt: ${zahl(exakt)})` : `Gut geschätzt, das zählt! (exakt: ${exakt != null ? zahl(exakt) : '?'})`;
            z.geloest = true; z.antwort = s;
            regler.disabled = true; schritte.forEach((x) => { x.disabled = true; });
            pruefKnopf.hidden = true;
            z.karte.classList.add('regler-geloest');
          } else {
            const h = await kurzHash(f.salz, s);
            stufe = f.heiss.includes(h) ? 'heiss' : f.lauwarm.includes(h) ? 'lauwarm' : 'eiskalt';
            text = { heiss: 'Heiß, aber noch nicht ganz.', lauwarm: 'Lauwarm.', eiskalt: 'Eiskalt.' }[stufe];
            pruefKnopf.disabled = false; pruefKnopf.textContent = 'Prüfen';
          }
          waerme.className = `regler-waerme waerme-${stufe}`;
          void waerme.offsetWidth; waerme.classList.add('regler-neu');
          waerme.textContent = text;
          if (!abgegeben && zeilen.every((x) => x.geloest)) {
            abgegeben = true;
            setTimeout(() => absenden(zeilen.map((x) => x.antwort)), 1400);
          }
        });
        zeigen();
        z.karte = el('div', { class: 'regler-karte' },
          el('p', { class: 'regler-frage' }, el('span', { class: 'regler-nr' }, String(i + 1)), f.frage),
          wert,
          el('div', { class: 'regler-zeile' }, schrittKnopf(-1, '−', 'kleiner'), regler, schrittKnopf(1, '+', 'größer')),
          el('div', { class: 'regler-skala' }, el('span', {}, zahl(f.min)), el('span', {}, zahl(f.max))),
          pruefKnopf,
          waerme);
        return z;
      });
      form.append(...zeilen.map((z) => z.karte));
      rueckmeldung = async () => { abgegeben = false; };
      break;
    }
    case 'quiz': {
      // Ein Werk nach dem anderen: Antippen prüft sofort; Fortschritt bleibt auf dem Gerät gespeichert.
      knopf.hidden = true;
      const n = def.werke.length;
      const schluessel = 'kuk.quiz.' + Array.from(def.werke.map((w) => w.optionen.join('|')).join('#')).reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
      let gespeichert = [];
      try { gespeichert = JSON.parse(localStorage.getItem(schluessel) || '[]'); } catch { /* egal */ }
      const antworten = def.werke.map((_, i) => (typeof gespeichert[i] === 'string' ? gespeichert[i] : null));
      const zufall = (l) => l[Math.floor(Math.random() * l.length)];
      const stand = el('p', { class: 'quiz-stand' });
      const balken = el('div', { class: 'quiz-balken' }, el('span'));
      const buehne = el('div', { class: 'quiz-werk' });
      const meldung = el('p', { class: 'quiz-meldung', role: 'status', 'aria-live': 'polite' });
      const ton = quizTon(def.ton || {}, form);
      // iPhone: Ton darf nur direkt in einem Antipp-Ereignis starten (nicht bei pointerdown, nicht nach await)
      form.addEventListener('click', () => ton.starten(), true);
      form.addEventListener('touchend', () => ton.starten(), { passive: true });
      form.append(el('div', { class: 'quiz-kopf' }, el('div', { class: 'quiz-zeile' }, stand, ton.knopf), balken), buehne, meldung);
      // Wurde der Ton beim Antippen des Türchens schon entsperrt, startet die Musik gleich beim Öffnen
      if (tonBereit()) setTimeout(() => ton.starten(), 300);
      let pruefe = false;
      const zeige = async (i) => {
        if (i >= n) { ton.beenden(); absenden(antworten); return; }
        const wort = def.wort || 'Werk';
        stand.textContent = `${wort} ${i + 1} von ${n}`;
        balken.firstChild.style.width = `${(i / n) * 100}%`;
        const w = def.werke[i];
        const img = el('img', { src: w.src, alt: `${wort} ${i + 1} von ${n}` });
        img.addEventListener('click', () => zeigeGross(w.src));
        const liste = el('div', { class: `optionen quiz-optionen${def.optionenFest && w.optionen.length === 2 ? ' quiz-zwei' : ''}` });
        w.optionen.forEach((o, j) => {
          const b = def.optionenFest && w.optionen.length === 2
            ? el('button', { type: 'button', class: `option quiz-gross quiz-gross-${j}` }, el('span', {}, o))
            : el('button', { type: 'button', class: 'option' }, el('span', { class: 'option-buchstabe' }, String.fromCharCode(65 + j)), el('span', {}, o));
          b.addEventListener('click', async () => {
            if (pruefe || b.classList.contains('quiz-falsch')) return;
            pruefe = true;
            ton.starten();
            const s = antwortString.wahl(o);
            const ok = await teilPruefen(i, s).catch(() => null);
            if (ok) {
              antworten[i] = s;
              try { localStorage.setItem(schluessel, JSON.stringify(antworten)); } catch { /* egal */ }
              b.classList.add('quiz-richtig');
              ton.richtig();
              liste.querySelectorAll('.option').forEach((x) => { x.disabled = true; });
              balken.firstChild.style.width = `${((i + 1) / n) * 100}%`;
              meldung.className = 'quiz-meldung richtig';
              // ohneKommentar: kein Bestätigungssatz, gleich weiter zum nächsten Bild
              meldung.textContent = def.ohneKommentar ? '' : i < n - 1 ? zufall(def.bestaetigung?.length ? def.bestaetigung : ['Richtig!']) : 'Richtig!';
              if (!def.ohneKommentar) meldung.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
              setTimeout(() => { pruefe = false; meldung.textContent = ''; meldung.className = 'quiz-meldung'; zeige(i + 1); }, def.ohneKommentar ? 650 : i < n - 1 ? 1600 : 900);
            } else {
              b.classList.add('quiz-falsch');
              ton.falsch();
              b.disabled = true;
              meldung.className = 'quiz-meldung falsch';
              void meldung.offsetWidth; meldung.classList.add('wackeln');
              meldung.textContent = zufall(def.falsch?.length ? def.falsch : ['Leider falsch. Nochmal!']);
              meldung.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
              pruefe = false;
            }
          });
          liste.append(b);
        });
        buehne.replaceChildren(el('figure', { class: 'quiz-bild' }, img), liste);
        buehne.classList.remove('rein'); void buehne.offsetWidth; buehne.classList.add('rein');
        if (i > 0 && antworten[i - 1]) stand.scrollIntoView({ block: 'start', behavior: 'smooth' });
      };
      // Mit gespeichertem Fortschritt beim ersten noch offenen Werk weitermachen
      (async () => {
        let i = 0;
        while (i < n && antworten[i] && await teilPruefen(i, antworten[i]).catch(() => null)) i++;
        for (let j = i; j < n; j++) antworten[j] = null;
        zeige(i);
      })();
      break;
    }
    case 'memory': {
      knopf.hidden = true;
      const antworten = def.bildReihenfolge.map(() => null);
      const brett = el('div', { class: 'memory' });
      const status = el('p', { class: 'antwort-klein memory-status' }, `0 von ${antworten.length} Paaren gefunden`);
      let offen = [];        // aufgedeckte, (noch) nicht passende Karten – höchstens 2
      let gesperrt = false;  // während die Großansicht läuft
      let fertig = false;
      const ton = memoryTon(def.ton || {}, form);

      // Großansicht: Karte wächst aus ihrem Platz in die Mitte und springt danach zurück.
      const gross = (karte, k, { treffer = null } = {}) => new Promise((fertigGezeigt) => {
        const ebene = el('div', { class: 'memory-ebene' });
        const inhalt = k.art === 'bild' ? el('img', { src: k.src, alt: '' }) : karte.querySelector('.karte-vorne > span').cloneNode(true);
        const box = el('div', { class: `memory-gross memory-gross-${k.art}` }, inhalt);
        ebene.append(box, el('p', { class: 'memory-ebene-hinweis' }, 'Antippen, um die Karte zurückzulegen'));
        form.append(ebene);
        const ziel = box.getBoundingClientRect();
        const versatz = () => {
          const r = karte.getBoundingClientRect();
          return `translate(${r.left + r.width / 2 - (ziel.left + ziel.width / 2)}px, ${r.top + r.height / 2 - (ziel.top + ziel.height / 2)}px) scale(${r.width / ziel.width}, ${r.height / ziel.height})`;
        };
        box.animate([{ transform: versatz(), opacity: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: 'cubic-bezier(.3, 1.3, .5, 1)' });
        ebene.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
        let zu = false;
        const schliessen = () => {
          if (zu) return; zu = true;
          const anim = box.animate([{ transform: 'none' }, { transform: versatz() }], { duration: 300, easing: 'cubic-bezier(.5, 0, .7, .4)', fill: 'forwards' });
          ebene.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
          anim.onfinish = () => {
            ebene.remove();
            karte.animate([{ transform: 'scale(1.08)' }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.3, 1.6, .5, 1)' });
            fertigGezeigt();
          };
        };
        ebene.addEventListener('click', schliessen);
        // Treffer-Anzeige, sobald die Prüfung fertig ist (Promise oder fester Wert)
        Promise.resolve(treffer).then((t) => { if (t && !zu) box.append(el('span', { class: 'memory-treffer' }, '✓ Paar gefunden!')); });
      });

      const zudecken = (karte) => {
        karte.classList.remove('auf');
        karte.setAttribute('aria-label', 'Verdeckte Karte');
      };

      for (const k of def.karten) {
        const teileText = k.art === 'text' ? String(k.text).split(/\s+[–—-]\s+/) : [];
        const lang = k.art === 'text' && k.text.length > 45 ? ' lang' : '';
        const vorne = k.art === 'bild' ? el('img', { src: k.src, alt: '' })
          : teileText.length === 2 ? el('span', { class: `karte-text-innen${lang}` }, el('b', {}, teileText[0]), el('small', {}, teileText[1]))
          : el('span', { class: `karte-text-innen${lang}` }, k.text);
        const karte = el('button', { type: 'button', class: `karte karte-${k.art}`, 'aria-label': 'Verdeckte Karte' },
          el('span', { class: 'karte-innen' }, el('span', { class: 'karte-rueck' }, '&'), el('span', { class: 'karte-vorne' }, vorne)));
        karte.dataset.id = k.id; karte.dataset.art = k.art;
        karte.addEventListener('click', async () => {
          if (gesperrt || fertig) return;
          // Schon offen oder gefunden: nur nochmal groß ansehen, kein Spielzug.
          if (karte.classList.contains('auf') || karte.classList.contains('gefunden')) {
            gesperrt = true; await gross(karte, k); gesperrt = false;
            return;
          }
          gesperrt = true;
          ton.starten();
          // Zwei nicht passende Karten liegen noch offen: erst jetzt umdrehen.
          if (offen.length === 2) { offen.forEach(zudecken); offen = []; ton.zudecken(); setTimeout(ton.aufdecken, 150); } else ton.aufdecken();
          karte.classList.add('auf');
          karte.setAttribute('aria-label', k.art === 'text' ? k.text : 'Bildkarte');
          offen.push(karte);

          let pruefung = null;
          if (offen.length === 2) {
            const [a, b] = offen;
            pruefung = (async () => {
              if (a.dataset.art === b.dataset.art) return false;
              const bild = a.dataset.art === 'bild' ? a : b;
              const text = bild === a ? b : a;
              const i = def.bildReihenfolge.indexOf(bild.dataset.id);
              const s = antwortString.paar(text.dataset.id);
              if (await teilPruefen(i, s)) { antworten[i] = s; return true; }
              return false;
            })();
            pruefung.then((t) => {
              if (!t) return;
              for (const x of [a, b]) { x.classList.remove('auf'); x.classList.add('gefunden', 'treffer'); setTimeout(() => x.classList.remove('treffer'), 1400); }
              offen = [];
              const anzahl = antworten.filter(Boolean).length;
              status.textContent = `${anzahl} von ${antworten.length} Paaren gefunden`;
            });
          }
          await gross(karte, k, { treffer: pruefung });
          if (pruefung) await pruefung;
          gesperrt = false;
          if (antworten.every(Boolean)) { fertig = true; ton.beenden(); absenden(antworten); }
        });
        brett.append(karte);
      }
      const leiste = el('div', { class: 'memory-leiste' }, status);
      if (ton.knopf) leiste.append(ton.knopf);
      const feld = el('div', { class: 'memory-feld' }, brett, leiste);
      form.append(el('p', { class: 'antwort-klein' }, 'Finde die Paare: immer ein Kunstwerk und der passende Titel. Aufgedeckte Karten kannst du jederzeit antippen, um sie dir nochmal groß anzusehen.'), feld);

      // Kartengröße so wählen, dass alle Karten gleichzeitig auf den Bildschirm passen.
      const LUECKE = 6;
      const groesseAnpassen = () => {
        const breite = brett.clientWidth;
        if (!breite) return;
        const leisteOben = document.querySelector('.fenster-leiste')?.offsetHeight || 44;
        const hoehe = window.innerHeight - leisteOben - 24 - leiste.offsetHeight - 34;
        const anzahl = def.karten.length;
        let beste = { sp: 4, kw: 0 };
        for (let sp = 2; sp <= 8; sp++) {
          const reihen = Math.ceil(anzahl / sp);
          const nachBreite = (breite - (sp - 1) * LUECKE) / sp;
          const nachHoehe = ((hoehe - (reihen - 1) * LUECKE) / reihen) * 0.75;
          const kw = Math.floor(Math.min(nachBreite, nachHoehe));
          if (kw > beste.kw) beste = { sp, kw };
        }
        brett.style.setProperty('--sp', beste.sp);
        brett.style.setProperty('--kw', `${Math.max(beste.kw, 40)}px`);
      };
      new ResizeObserver(groesseAnpassen).observe(brett);
      window.addEventListener('resize', groesseAnpassen);
      // Beim Spielen das ganze Brett in Sicht holen
      brett.addEventListener('click', () => {
        const r = feld.getBoundingClientRect();
        const oben = (document.querySelector('.fenster-leiste')?.getBoundingClientRect().bottom || 0) + 4;
        if (r.top < oben || r.bottom > window.innerHeight) feld.scrollIntoView({ block: 'center', behavior: 'instant' });
      }, true);
      break;
    }
  }

  form.append(knopf, hinweis);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const a = sammeln();
    if (!a) { hinweis.textContent = hinweisLeer; return; }
    hinweis.textContent = '';
    absenden(a);
  });
  return {
    el: form,
    rueckmeldung: (...x) => rueckmeldung?.(...x),
    sperren(an) { form.querySelectorAll('button, input, select, textarea').forEach((x) => { x.disabled = an; }); form.classList.toggle('gesperrt', an); if (!an) nachSperren?.(); },
    zeigeGeloest: zeigeGeloest ? (a) => zeigeGeloest(a) : null,
  };
}

// ------------------------------------------------------------ Gemeinsamer Audio-Kontext
// iPhone: Ton auch bei Stummschalter (Safari ab 16.4) und „Entsperren“ mit einem stillen Klang beim ersten Antippen.
// Ein gemeinsamer Kontext für die ganze Seite: Er wird schon beim Antippen des Türchens entsperrt,
// damit Musik sofort beim Öffnen starten darf.
let geteilterKontext = null;
export function tonEntsperren() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* egal */ }
  if (!geteilterKontext) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    geteilterKontext = new AC();
    try { const s = geteilterKontext.createBufferSource(); s.buffer = geteilterKontext.createBuffer(1, 1, 22050); s.connect(geteilterKontext.destination); s.start(0); } catch { /* egal */ }
  }
  if (geteilterKontext.state === 'suspended' || geteilterKontext.state === 'interrupted') geteilterKontext.resume().catch(() => {});
  return geteilterKontext;
}
const tonBereit = () => geteilterKontext?.state === 'running';
function tonKontext(ctx, setze) {
  const c = tonEntsperren();
  if (c && ctx !== c) setze(c);
  return c;
}

// ------------------------------------------------------------ Memory-Töne
// Aufdeck-Geräusch und Schnurren werden im Browser erzeugt (keine Datei nötig);
// eigene Dateien (musik / hintergrund / aufdecken) ersetzen bzw. ergänzen sie.
const TON_SPEICHER = 'kuk.ton';
function memoryTon(dateien, wurzel) {
  let an = true;
  try { an = localStorage.getItem(TON_SPEICHER) !== 'aus'; } catch { /* egal */ }
  let ctx = null, gestartet = false, schnurrer = null, beendet = false;
  const kontext = () => tonKontext(ctx, (c) => { ctx = c; });
  const datei = (src, lautst) => {
    if (!src) return null;
    const a = el('audio', { src, loop: '', preload: 'auto' });
    a.volume = lautst; a.hidden = true;
    wurzel.append(a);
    return a;
  };
  const musik = datei(dateien.musik, 0.32);
  const hintergrund = datei(dateien.hintergrund, 0.5);

  function rauschen(c, dauer) {
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * dauer), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  // „Klack“ einer Karte: kurzes, gefiltertes Rascheln + weicher Tisch-Tap
  function klack(staerke = 1) {
    if (!an) return;
    if (dateien.aufdecken) { const a = new Audio(dateien.aufdecken); a.volume = 0.7 * staerke; a.play().catch(() => {}); return; }
    const c = kontext(); if (!c) return;
    const t = c.currentTime;
    const q = c.createBufferSource(); q.buffer = rauschen(c, 0.12);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(3200, t); bp.frequency.exponentialRampToValueAtTime(1400, t + 0.08); bp.Q.value = 0.9;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * staerke, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    q.connect(bp).connect(g).connect(c.destination); q.start(t); q.stop(t + 0.12);
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(190, t + 0.03); o.frequency.exponentialRampToValueAtTime(80, t + 0.1);
    const og = c.createGain(); og.gain.setValueAtTime(0.0001, t + 0.03); og.gain.exponentialRampToValueAtTime(0.35 * staerke, t + 0.035); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(og).connect(c.destination); o.start(t + 0.03); o.stop(t + 0.14);
  }
  // Schnurren: tiefes Brummen mit ~25 Hz Pulsen, das im Atemrhythmus an- und abschwillt
  function schnurrenStart() {
    const c = kontext(); if (!c || schnurrer) return;
    const q = c.createBufferSource(); q.buffer = rauschen(c, 2); q.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 480; lp.Q.value = 2;
    const puls = c.createGain(); puls.gain.value = 0.5;
    const lfo = c.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = 24;
    const lfoTiefe = c.createGain(); lfoTiefe.gain.value = 0.5; lfo.connect(lfoTiefe).connect(puls.gain);
    const atem = c.createGain(); atem.gain.value = 0.6;
    const atemLfo = c.createOscillator(); atemLfo.frequency.value = 0.38;
    const atemTiefe = c.createGain(); atemTiefe.gain.value = 0.4; atemLfo.connect(atemTiefe).connect(atem.gain);
    const gesamt = c.createGain(); gesamt.gain.setValueAtTime(0.0001, c.currentTime); gesamt.gain.exponentialRampToValueAtTime(1.6, c.currentTime + 2);
    q.connect(lp).connect(puls).connect(atem).connect(gesamt).connect(c.destination);
    q.start(); lfo.start(); atemLfo.start();
    schnurrer = { gesamt, stop: () => { try { q.stop(); lfo.stop(); atemLfo.stop(); } catch { /* schon gestoppt */ } } };
  }
  function schnurrenStopp(sanft = false) {
    if (!schnurrer || !ctx) return;
    const s = schnurrer; schnurrer = null;
    const t = ctx.currentTime;
    s.gesamt.gain.cancelScheduledValues(t); s.gesamt.gain.setValueAtTime(Math.max(s.gesamt.gain.value, 0.0001), t);
    s.gesamt.gain.exponentialRampToValueAtTime(0.0001, t + (sanft ? 1.5 : 0.15));
    setTimeout(s.stop, sanft ? 1600 : 200);
  }
  function hintergrundAn() {
    if (!an || beendet) return;
    musik?.play().catch(() => {});
    if (hintergrund) hintergrund.play().catch(() => {}); else schnurrenStart();
  }
  function hintergrundAus(sanft = false) {
    for (const a of [musik, hintergrund]) {
      if (!a) continue;
      if (!sanft) { a.pause(); continue; }
      const start = a.volume, t0 = performance.now();
      const schritt = () => { const f = 1 - (performance.now() - t0) / 1500; if (f <= 0) { a.pause(); a.volume = start; } else { a.volume = start * f; requestAnimationFrame(schritt); } };
      requestAnimationFrame(schritt);
    }
    schnurrenStopp(sanft);
  }

  const knopf = el('button', { type: 'button', class: 'ton-knopf', 'aria-pressed': String(an) });
  const beschriften = () => { knopf.textContent = an ? '🔊 Ton an' : '🔇 Ton aus'; knopf.setAttribute('aria-pressed', String(an)); };
  beschriften();
  knopf.addEventListener('click', () => {
    an = !an;
    try { localStorage.setItem(TON_SPEICHER, an ? 'an' : 'aus'); } catch { /* egal */ }
    beschriften();
    if (an && gestartet) hintergrundAn(); else hintergrundAus();
  });
  // Fenster zu → alles verstummt
  document.getElementById('fenster')?.addEventListener('close', () => { beendet = true; hintergrundAus(); }, { once: true });

  return {
    knopf,
    starten() { if (gestartet) return; gestartet = true; kontext(); hintergrundAn(); },
    aufdecken: () => klack(1),
    zudecken: () => klack(0.45),
    beenden() { beendet = true; setTimeout(() => hintergrundAus(true), 1200); },
  };
}

// ------------------------------------------------------------ Quiz-Töne
// Richtig-Gong, Falsch-Summer und leise, geheimnisvolle Museumsmusik – alles im Browser erzeugt.
// Eigene Dateien (musik / tonRichtig / tonFalsch) ersetzen die erzeugten Klänge.
function quizTon(dateien, wurzel) {
  let an = true;
  try { an = localStorage.getItem(TON_SPEICHER) !== 'aus'; } catch { /* egal */ }
  let ctx = null, gestartet = false, beendet = false, musikSynth = null;
  const kontext = () => tonKontext(ctx, (c) => { ctx = c; });
  const musikDatei = dateien.musik ? el('audio', { src: dateien.musik, loop: '', preload: 'auto', hidden: true }) : null;
  if (musikDatei) { musikDatei.volume = 0.35; wurzel.append(musikDatei); }
  const spieleDatei = (src, v) => { const a = new Audio(src); a.volume = v; a.play().catch(() => {}); };

  function note(c, ziel, f, t, dauer, typ = 'sine', laut = 0.2, attack = 0.01) {
    const o = c.createOscillator(); o.type = typ; o.frequency.setValueAtTime(f, t);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    o.connect(g).connect(ziel); o.start(t); o.stop(t + dauer + 0.05);
  }
  function richtig() {
    if (!an) return;
    if (dateien.tonRichtig) return spieleDatei(dateien.tonRichtig, 0.8);
    const c = kontext(); if (!c) return;
    const t = c.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { note(c, c.destination, f, t + i * 0.09, 0.9 - i * 0.1, 'triangle', 0.22); note(c, c.destination, f * 2, t + i * 0.09, 0.5, 'sine', 0.05); });
  }
  function falsch() {
    if (!an) return;
    if (dateien.tonFalsch) return spieleDatei(dateien.tonFalsch, 0.8);
    const c = kontext(); if (!c) return;
    const t = c.currentTime;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(c.destination);
    [[233, 0], [185, 0.22]].forEach(([f, d]) => { note(c, lp, f, t + d, 0.32, 'sawtooth', 0.22, 0.015); note(c, lp, f * 1.01, t + d, 0.32, 'square', 0.08, 0.015); });
  }
  // Geheimnisvolle Museumsmusik: langsame Moll-Flächen mit Hall, dazu vereinzelte Glockentöne
  function musikStart() {
    const c = kontext(); if (!c || musikSynth) return;
    const gesamt = c.createGain(); gesamt.gain.setValueAtTime(0.0001, c.currentTime); gesamt.gain.exponentialRampToValueAtTime(0.5, c.currentTime + 3);
    const hall = c.createDelay(1.5); hall.delayTime.value = 0.43;
    const rueck = c.createGain(); rueck.gain.value = 0.45;
    const hallFilter = c.createBiquadFilter(); hallFilter.type = 'lowpass'; hallFilter.frequency.value = 1800;
    hall.connect(hallFilter).connect(rueck).connect(hall); hallFilter.connect(gesamt);
    const trocken = c.createGain(); trocken.gain.value = 0.7; trocken.connect(gesamt); trocken.connect(hall);
    gesamt.connect(c.destination);
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);
    const akkorde = [[50, 57, 60, 65], [46, 53, 57, 62], [43, 50, 53, 58], [45, 52, 55, 61]]; // Dm, B♭, Gm, A
    const glocken = [74, 77, 79, 81, 84, 86];
    let schritt = 0, naechste = c.currentTime + 0.1;
    const takt = 6.4;
    const planen = () => {
      if (!musikSynth) return;
      while (naechste < c.currentTime + 2 * takt) {
        const ak = akkorde[schritt % akkorde.length];
        for (const m of ak) {
          for (const verstimmt of [-4, 4]) {
            const o = c.createOscillator(); o.type = m < 48 ? 'triangle' : 'sine'; o.frequency.value = hz(m); o.detune.value = verstimmt;
            const g = c.createGain(); g.gain.setValueAtTime(0.0001, naechste); g.gain.exponentialRampToValueAtTime(0.035, naechste + 2.2); g.gain.setValueAtTime(0.035, naechste + takt - 1.6); g.gain.exponentialRampToValueAtTime(0.0001, naechste + takt + 0.8);
            o.connect(g).connect(trocken); o.start(naechste); o.stop(naechste + takt + 1);
          }
        }
        for (let k = 0; k < 2; k++) if (Math.random() < 0.75) note(c, trocken, hz(glocken[Math.floor(Math.random() * glocken.length)]), naechste + 0.8 + k * 2.6 + Math.random() * 1.2, 2.4, 'sine', 0.05, 0.005);
        naechste += takt; schritt++;
      }
    };
    musikSynth = { gesamt, uhr: setInterval(planen, 1000) };
    planen();
  }
  function musikStopp(sanft) {
    if (musikDatei) {
      if (!sanft) musikDatei.pause();
      else { const v0 = musikDatei.volume, t0 = performance.now(); const s = () => { const f = 1 - (performance.now() - t0) / 1500; if (f <= 0) { musikDatei.pause(); musikDatei.volume = v0; } else { musikDatei.volume = v0 * f; requestAnimationFrame(s); } }; requestAnimationFrame(s); }
    }
    if (!musikSynth || !ctx) return;
    const m = musikSynth; musikSynth = null; clearInterval(m.uhr);
    const t = ctx.currentTime; m.gesamt.gain.cancelScheduledValues(t); m.gesamt.gain.setValueAtTime(Math.max(m.gesamt.gain.value, 0.0001), t); m.gesamt.gain.exponentialRampToValueAtTime(0.0001, t + (sanft ? 1.5 : 0.2));
    setTimeout(() => m.gesamt.disconnect(), sanft ? 1700 : 300);
  }
  const musikAn = () => { if (!an || beendet || dateien.ohneMusik) return; if (musikDatei) musikDatei.play().catch(() => {}); else musikStart(); };

  const knopf = el('button', { type: 'button', class: 'ton-knopf', 'aria-pressed': String(an) });
  const beschriften = () => { knopf.textContent = an ? '🔊 Ton an' : '🔇 Ton aus'; knopf.setAttribute('aria-pressed', String(an)); };
  beschriften();
  knopf.addEventListener('click', () => {
    an = !an;
    try { localStorage.setItem(TON_SPEICHER, an ? 'an' : 'aus'); } catch { /* egal */ }
    beschriften();
    if (an) { gestartet = true; musikAn(); } else musikStopp(false);
  });
  document.getElementById('fenster')?.addEventListener('close', () => { beendet = true; musikStopp(false); }, { once: true });
  return {
    knopf,
    starten() { if (gestartet) return; gestartet = true; kontext(); musikAn(); },
    richtig, falsch,
    beenden() { beendet = true; setTimeout(() => musikStopp(true), 1000); },
  };
}

// ------------------------------------------------------------ Hintergrundmusik für ein ganzes Türchen
// „orgel“: ruhige, warme Orgelakkorde, die langsam ineinander übergehen – im Browser erzeugt.
export function hintergrundMusik(art) {
  if (art && typeof art === 'object' && art.datei) return dateiMusik(art);
  if (art !== 'orgel') return null;
  let an = true;
  try { an = localStorage.getItem(TON_SPEICHER) !== 'aus'; } catch { /* egal */ }
  let laeuft = null, beendet = false;
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  // Weiches Register (Flöte/Gedackt): kaum hohe Obertöne
  const register = [[1, 1], [2, 0.35], [3, 0.12], [4, 0.05]];
  // Eigene, ruhige Akkordfolge in F-Dur (Bass + drei Töne in der Mittellage, nie höher als a')
  const folge = [
    [41, [57, 60, 65]], // F
    [38, [57, 62, 65]], // d-Moll
    [46, [58, 62, 65]], // B
    [48, [55, 60, 64]], // C
    [45, [57, 60, 64]], // a-Moll
    [43, [55, 58, 62]], // g-Moll
    [46, [58, 62, 65]], // B
    [48, [55, 60, 64]], // C
  ];
  const DAUER = 5.5, UEBERGANG = 2.2;
  function orgelStart() {
    const c = tonEntsperren(); if (!c || laeuft) return;
    const gesamt = c.createGain(); gesamt.gain.setValueAtTime(0.0001, c.currentTime); gesamt.gain.exponentialRampToValueAtTime(0.28, c.currentTime + 4);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; lp.Q.value = 0.3;
    const nass = c.createGain(); nass.gain.value = 0.35;
    for (const [zeit, rueck] of [[0.29, 0.38], [0.47, 0.32]]) {
      const d = c.createDelay(2); d.delayTime.value = zeit;
      const g = c.createGain(); g.gain.value = rueck;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      lp.connect(d); d.connect(f).connect(g).connect(d); f.connect(nass);
    }
    lp.connect(gesamt); nass.connect(gesamt); gesamt.connect(c.destination);
    const ton = (m, start, ende, lautst) => {
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, start); g.gain.linearRampToValueAtTime(lautst, start + UEBERGANG);
      g.gain.setValueAtTime(lautst, ende - UEBERGANG); g.gain.linearRampToValueAtTime(0.0001, ende);
      g.connect(lp);
      for (const [h, v] of register) {
        const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m) * h; o.detune.value = (Math.random() - 0.5) * 3;
        const og = c.createGain(); og.gain.value = v; o.connect(og).connect(g); o.start(start); o.stop(ende + 0.1);
      }
    };
    let schritt = 0, naechste = c.currentTime + 0.05;
    const planen = () => {
      if (!laeuft) return;
      while (naechste < c.currentTime + 3 * DAUER) {
        const [bass, oben] = folge[schritt % folge.length];
        const ende = naechste + DAUER + UEBERGANG;
        ton(bass, naechste, ende, 0.07);
        oben.forEach((m) => ton(m, naechste, ende, 0.04));
        naechste += DAUER; schritt++;
      }
    };
    laeuft = { gesamt, uhr: setInterval(planen, 1000) };
    planen();
  }
  function orgelStopp() {
    if (!laeuft) return;
    const l = laeuft; laeuft = null; clearInterval(l.uhr);
    const c = tonEntsperren(); const t = c.currentTime;
    l.gesamt.gain.cancelScheduledValues(t); l.gesamt.gain.setValueAtTime(Math.max(l.gesamt.gain.value, 0.0001), t); l.gesamt.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    setTimeout(() => l.gesamt.disconnect(), 800);
  }
  const knopf = el('button', { type: 'button', class: 'ton-knopf ton-knopf-kopf', 'aria-pressed': String(an) });
  const beschriften = () => { knopf.textContent = an ? '🔊 Orgel an' : '🔇 Orgel aus'; knopf.setAttribute('aria-pressed', String(an)); };
  beschriften();
  knopf.addEventListener('click', () => {
    an = !an;
    try { localStorage.setItem(TON_SPEICHER, an ? 'an' : 'aus'); } catch { /* egal */ }
    beschriften();
    if (an) orgelStart(); else orgelStopp();
  });
  document.getElementById('fenster')?.addEventListener('close', () => { beendet = true; orgelStopp(); }, { once: true });
  // Ton wurde beim Antippen des Türchens freigeschaltet → sofort leise beginnen
  if (an) setTimeout(() => { if (!beendet && tonBereit()) orgelStart(); }, 200);
  return { knopf };
}


// ------------------------------------------------------------ Feenstaub & Ziehen-Töne
/** Goldene/weiße Glitzerpartikel, die aus einem Element aufsteigen und verblassen. */
export function feenstaub(ziel, anzahl = 20, gross = false) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const r = ziel.getBoundingClientRect();
  const ebene = el('div', { class: 'feenstaub', 'aria-hidden': 'true' });
  (ziel.closest('dialog[open]') || document.body).append(ebene);
  const farben = ['#ffd700', '#fff6c2', '#ffffff', '#ffe066', '#f5c542'];
  for (let k = 0; k < anzahl; k++) {
    const p = el('span');
    const groesse = 3 + Math.random() * (gross ? 7 : 5);
    const x = r.left + Math.random() * r.width, y = r.top + (gross ? Math.random() : 0.4 + Math.random() * 0.6) * r.height;
    Object.assign(p.style, { left: `${x}px`, top: `${y}px`, width: `${groesse}px`, height: `${groesse}px`, background: farben[k % farben.length] });
    if (k % 3 === 0) p.classList.add('stern');
    ebene.append(p);
    const dx = (Math.random() - 0.5) * (gross ? 160 : 60), dy = -(40 + Math.random() * (gross ? 220 : 90));
    p.animate([
      { transform: 'translate(0, 0) scale(.4)', opacity: 0 },
      { transform: `translate(${dx * 0.3}px, ${dy * 0.3}px) scale(1.1)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${dx}px, ${dy}px) scale(.3)`, opacity: 0 },
    ], { duration: (gross ? 1300 : 900) + Math.random() * 500, delay: Math.random() * (gross ? 500 : 150), easing: 'cubic-bezier(.2, .6, .4, 1)', fill: 'both' });
  }
  setTimeout(() => ebene.remove(), gross ? 2600 : 1700);
}

function ziehenTon() {
  const an = () => { try { return localStorage.getItem(TON_SPEICHER) !== 'aus'; } catch { return true; } };
  const note = (c, f, t, dauer, typ, laut) => {
    const o = c.createOscillator(); o.type = typ; o.frequency.setValueAtTime(f, t);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(laut, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dauer);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dauer + 0.05);
    return o;
  };
  const glitzer = (stufen) => {
    if (!an()) return; const c = tonEntsperren(); if (!c) return; const t = c.currentTime;
    stufen.forEach((f, i) => note(c, f, t + i * 0.06, 0.35, 'sine', 0.07));
  };
  return {
    richtig: () => glitzer([1567.98, 2093, 2637, 3135.96]),
    fertig: () => glitzer([1046.5, 1318.5, 1568, 2093, 2637, 3136, 4186]),
    falsch: () => {
      if (!an()) return; const c = tonEntsperren(); if (!c) return; const t = c.currentTime;
      const o = note(c, 220, t, 0.18, 'sine', 0.22); o.frequency.exponentialRampToValueAtTime(70, t + 0.16);
    },
    kasse: () => {
      // Richtig: helles „Ka-tsching“
      if (!an()) return; const c = tonEntsperren(); if (!c) return; const t = c.currentTime;
      note(c, 1318.5, t, 0.12, 'triangle', 0.16); note(c, 1975.5, t + 0.09, 0.5, 'triangle', 0.16); note(c, 2637, t + 0.09, 0.45, 'sine', 0.06);
    },
    daneben: () => {
      // Falsch: zwei tiefe, absteigende Töne („wa-waa“)
      if (!an()) return; const c = tonEntsperren(); if (!c) return; const t = c.currentTime;
      note(c, 311, t, 0.22, 'sawtooth', 0.07); const o = note(c, 233, t + 0.22, 0.45, 'sawtooth', 0.07); o.frequency.exponentialRampToValueAtTime(190, t + 0.62);
    },
    tock: () => {
      // Dumpfer Hammerschlag auf Holz
      if (!an()) return; const c = tonEntsperren(); if (!c) return; const t = c.currentTime + 0.32;
      const o = note(c, 180, t, 0.22, 'sine', 0.5); o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
      note(c, 900, t, 0.04, 'square', 0.05);
    },
  };
}


/** Auktionshammer schlägt einmal auf (über dem Element). */
function hammerSchlag(ziel) {
  const r = ziel.getBoundingClientRect();
  const ebene = el('div', { class: 'hammer-ebene', 'aria-hidden': 'true' }, el('span', {}, '🔨'));
  (ziel.closest('dialog[open]') || document.body).append(ebene);
  const hammer = ebene.firstChild;
  Object.assign(hammer.style, { left: `${r.left + r.width / 2}px`, top: `${Math.max(90, Math.min(window.innerHeight - 120, r.top + 80))}px` });
  hammer.animate([
    { transform: 'translate(-50%, -50%) rotate(-55deg) scale(.6)', opacity: 0 },
    { transform: 'translate(-50%, -50%) rotate(-55deg) scale(1)', opacity: 1, offset: 0.35 },
    { transform: 'translate(-50%, -50%) rotate(18deg) scale(1.05)', opacity: 1, offset: 0.5 },
    { transform: 'translate(-50%, -50%) rotate(8deg) scale(1)', opacity: 1, offset: 0.62 },
    { transform: 'translate(-50%, -50%) rotate(8deg) scale(1)', opacity: 1, offset: 0.85 },
    { transform: 'translate(-50%, -50%) rotate(8deg) scale(.9)', opacity: 0 },
  ], { duration: 1500, easing: 'ease-out' });
  setTimeout(() => ziel.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(4px)' }, { transform: 'translateY(0)' }], { duration: 180 }), 720);
  setTimeout(() => ebene.remove(), 1600);
}


/** Eigene Hintergrundmusik (MP3, ohne Tags) in Dauerschleife, leise eingeblendet; Lautsprecher-Knopf oben rechts. */
function dateiMusik({ datei, lautstaerke = 0.4 }) {
  // Audio-Element statt komplett dekodiertem Puffer: braucht auf dem Handy kaum Speicher.
  // Lautstärke und Einblenden über Web Audio (auf dem iPhone lässt sich audio.volume nicht setzen).
  let an = true;
  try { an = localStorage.getItem(TON_SPEICHER) !== 'aus'; } catch { /* egal */ }
  let audio = null, g = null, beendet = false, quelleUrl = null;
  const vorbereiten = async () => {
    if (audio) return;
    const c = tonEntsperren(); if (!c) return;
    audio = new Audio(); audio.loop = true; audio.preload = 'auto'; audio.setAttribute('playsinline', '');
    try { quelleUrl = URL.createObjectURL(await (await fetch(datei)).blob()); audio.src = quelleUrl; } catch { audio.src = datei; }
    g = c.createGain(); g.gain.value = 0.0001;
    try { c.createMediaElementSource(audio).connect(g).connect(c.destination); } catch { g = null; audio.volume = lautstaerke; }
  };
  async function start() {
    if (beendet || !an) return;
    await vorbereiten(); if (!audio || beendet || !an || !audio.paused) return;
    const c = tonEntsperren(); if (c?.state === 'suspended') { try { await c.resume(); } catch { /* egal */ } }
    try { await audio.play(); } catch { return; }
    if (g) { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), t); g.gain.exponentialRampToValueAtTime(lautstaerke, t + 2.5); }
  }
  function stopp(endgueltig = false) {
    if (!audio) return;
    const a = audio, c = tonEntsperren();
    if (g && c) { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); }
    setTimeout(() => { if (!an || endgueltig) a.pause(); if (endgueltig) { a.removeAttribute('src'); a.load(); if (quelleUrl) URL.revokeObjectURL(quelleUrl); } }, 550);
  }
  const knopf = el('button', { type: 'button', class: 'ton-knopf ton-knopf-ecke' });
  const beschriften = () => { knopf.textContent = an ? '🔊' : '🔇'; knopf.setAttribute('aria-pressed', String(an)); knopf.setAttribute('aria-label', an ? 'Musik ausschalten' : 'Musik einschalten'); knopf.title = knopf.getAttribute('aria-label'); };
  beschriften();
  knopf.addEventListener('click', () => {
    an = !an;
    try { localStorage.setItem(TON_SPEICHER, an ? 'an' : 'aus'); } catch { /* egal */ }
    beschriften();
    if (an) start(); else stopp();
  });
  const fenster = document.getElementById('fenster');
  // Start bei der ersten Berührung im Türchen (iOS/Android geben Ton erst nach einer Interaktion frei)
  const ersteBeruehrung = () => { if (!beendet && an) start(); };
  fenster?.addEventListener('pointerdown', ersteBeruehrung, { capture: true });
  fenster?.addEventListener('close', () => { beendet = true; stopp(true); fenster.removeEventListener('pointerdown', ersteBeruehrung, { capture: true }); }, { once: true });
  if (an) setTimeout(() => { if (!beendet && tonBereit()) start(); }, 200);
  return { knopf, ecke: true };
}
