# Anleitung – Kunst & Kurioses

> **Die goldene Regel:** Alles mit Lösungen, Klartexten und Original-Fotos liegt **nur** im Ordner `private/` auf deinem Rechner. Dieser Ordner wird **nie** hochgeladen (dafür sorgt die `.gitignore`). Lade also **keine Fotos, MP3s oder die `adventskalender-inhalte.md` direkt über die GitHub-Webseite hoch** – sie wären sonst für alle sichtbar.

---

## A. Einmalig einrichten (ca. 15 Minuten)

1. **Node.js installieren:** <https://nodejs.org> → Version „LTS“ herunterladen und installieren.
2. **GitHub Desktop installieren:** <https://desktop.github.com> → mit deinem GitHub-Konto anmelden.
3. **Repo auf den Rechner holen:** In GitHub Desktop *File → Clone repository* → `kunstundkurioses` wählen → Speicherort merken (z. B. `Dokumente/kunstundkurioses`).
4. **Terminal im Ordner öffnen:** In GitHub Desktop *Repository → Open in Terminal* (Mac) bzw. *Open in Command Prompt* (Windows).
5. Einmal eintippen und mit Enter bestätigen:
   ```bash
   npm install
   ```
   (installiert das Werkzeug zum Verkleinern der Bilder)
6. Dann:
   ```bash
   npm run bauen
   ```
   Beim ersten Mal wird der Ordner `private/` mit allen Vorlagen angelegt. Alle Türchen stehen noch auf „unvollständig“ – das ist richtig so.
7. Lege deine `adventskalender-inhalte.md` in den Ordner `private/` (dort ist sie sicher).

## B. GitHub Pages einschalten (einmalig)

1. Auf github.com im Repo: **Settings → Pages**.
2. Bei *Source*: **Deploy from a branch**.
3. Bei *Branch*: den Branch mit dem Kalender wählen (z. B. `main`) und als Ordner **`/docs`** → **Save**.
4. Nach 1–2 Minuten steht oben die Adresse, z. B. `https://isabell-rzepecki.github.io/kunstundkurioses/`. Das ist der Link für die beschenkte Person.

---

## C. Ein Türchen ergänzen – jedes Mal diese 5 Schritte

### 1. Text, Frage und Lösung eintragen
Öffne `private/tuer-NN.json` (z. B. `tuer-07.json`) mit einem Texteditor (TextEdit/Editor oder besser [VS Code](https://code.visualstudio.com)).
Ersetze alles, wo **`TODO`** steht. Solange irgendwo noch `TODO` steht, bleibt das Türchen geschlossen.

- Mehrere richtige Schreibweisen einfach als Liste: `"richtig": ["Erika Muster", "Muster"]`
- Groß-/Kleinschreibung, Leerzeichen, Satzzeichen, Umlaute/ß sind egal (`Muenchen` = `München`). Ein *anders geschriebenes Wort* (z. B. „Mayer“ statt „Meyer“) ist aber eine andere Antwort – lieber eine Variante mehr eintragen.
- Kein Link? Feld `"url"` einfach leer lassen: `"url": ""`.
- Anderer Aufgabentyp gewünscht? Passende Vorlage aus `private/beispiele/` kopieren (siehe Abschnitt E).

### 2. Fotos & Dateien ablegen

| Was | Wohin | Dateiname |
|---|---|---|
| Mayla-Foto hinter Tür 7 | `private/mayla/` | `mayla-07.jpg` (oder `.png`/`.webp`) |
| Bilder/Audios **in der Aufgabe** von Tür 7 (z. B. nachgestellte Cover, Hörschnipsel) | `private/medien/tuer-07/` | frei wählbar, muss **genau** so in der JSON stehen |
| Bilder unter dem Auflösungstext (optional) | `private/medien/tuer-NN/` | frei wählbar, in `loesung.bilder` eintragen |
| Geschenk-Bild für Tür 24 (optional) | `private/medien/tuer-24/` | frei wählbar, in `loesung.geschenk.bild` eintragen |

- Immer zweistellig: `mayla-01.jpg`, … `mayla-24.jpg`.
- Fotos in Originalgröße reinlegen – das Skript verkleinert/komprimiert sie automatisch und entfernt Metadaten (z. B. GPS).
- Dateinamen dürfen ruhig verräterisch sein („bandname-album.jpg“) – sie landen nie online.
- Audio am besten als **MP3** (dann werden Songtitel-Infos automatisch entfernt). iPhone-Fotos im HEIC-Format vorher als JPG exportieren.

### 3. Bauen
Im Terminal (wie in A.4 geöffnet):
```bash
npm run bauen
```
Du siehst eine Liste aller 24 Türchen:

- `✔ neu verschlüsselt` / `✔ unverändert` → fertig und online, sobald hochgeladen
- `✘ unvollständig – nicht online` → darunter steht, was noch fehlt
- `◐ unvollständig – alte Version bleibt online` → du arbeitest gerade an einem schon veröffentlichten Türchen; online bleibt die alte Fassung, bis es wieder vollständig ist
- Ganz unten die **Leck-Prüfung**. Steht dort etwas in Rot: **nicht hochladen** und erst beheben.

### 4. Lokal testen (empfohlen)
```bash
npm run vorschau
```
Im Terminal steht dann die Adresse (meist `http://localhost:8080/`, unter Windows manchmal ein anderer Port wie `5173` – einfach die angezeigte nehmen). Im Browser öffnen:
- `http://localhost:8080/?datum=2026-12-24` → tut so, als wäre der 24.12.; alle fertigen Türchen sind klickbar
- `http://localhost:8080/?reset&datum=2026-12-24` → setzt deinen lokalen Test-Fortschritt zurück

Der Testmodus funktioniert **nur** auf deinem Rechner, nie auf der echten Seite. Beenden mit `Strg + C`.

### 5. Hochladen
In GitHub Desktop:
1. Links siehst du die geänderten Dateien. Es dürfen **nur** Dateien unter `docs/` sein (z. B. `docs/data/tuer-07.json`, `…aufgabe.bin`, `…loesung.bin`, `docs/data/index.json`). Taucht etwas aus `private/` oder ein Foto auf → **Stopp**, nicht hochladen.
2. Unten bei *Summary* z. B. „Tür 7 ergänzt“ eintippen → **Commit to main**.
3. Oben **Push origin**.
4. Nach 1–2 Minuten ist das Türchen online.

**Bereits gelöste Türchen bleiben gelöst**, auch wenn du andere Türchen ergänzt. Änderst du nachträglich die *Lösung* eines schon gelösten Türchens, muss die Person dort ggf. die Antwort noch einmal eingeben (die Seite sagt ihr das freundlich).

---

### Auf dem Handy testen (optional)

1. Rechner und Handy müssen im **selben WLAN** sein.
2. Im Terminal: `npm run vorschau-handy`
3. Im Terminal erscheint eine Adresse wie `https://192.168.178.23:8080/?datum=2026-12-24`. Tippe sie auf dem Handy genau so in den Browser.
4. Das Handy warnt vor einer „nicht sicheren“ oder „nicht privaten“ Verbindung. Das ist hier normal, weil die Vorschau ein eigenes Test-Zertifikat benutzt.
   - iPhone (Safari): „Details einblenden“ → „diese Website besuchen“ → bestätigen
   - Android (Chrome): „Erweitert“ → „Weiter zu … (unsicher)“
5. Fragt Windows beim Start nach der Firewall: „Private Netzwerke“ erlauben.

Der Testmodus (`?datum=…`, `?reset`) funktioniert hier genauso wie am Rechner. Auf der echten Seite (github.io) bleibt er gesperrt.

## D. So funktioniert der Schutz (kurz)

- Die richtige Antwort **ist** der Schlüssel. Mayla-Foto, Auflösungstext und Link werden damit verschlüsselt (PBKDF2 + AES-GCM). Ohne richtige Antwort kann niemand sie öffnen – auch nicht mit Blick in den Quelltext.
- Die Aufgaben selbst sind nur verschleiert (damit man sie nicht vorab im Repo lesen kann); sie sind ja ohnehin keine Lösung.
- Bei Multiple Choice, Zuordnung, Memory und Schätzfragen kann man natürlich alle Möglichkeiten durchprobieren – das geht aber auch auf der Seite selbst, ist also kein Leck.
- Tür 24: Das Geschenk ist mit dem Finalcode verschlüsselt. Tipp: Ein Code mit mindestens 6 Zeichen (Buchstaben + Zahlen) ist praktisch nicht zu erraten.
- Datumssperre läuft im Browser (Zeitzone Berlin) – wer die Systemuhr verstellt, kann früher klicken. Wie besprochen ok.

---

## E. Aufgabentypen (Vorlagen in `private/beispiele/`)

| Vorlage | Typ | Gut für |
|---|---|---|
| `freitext.json` | Freitext | „Wer hat’s gemalt?“ |
| `auswahl.json` | Multiple Choice | 3–4 Antwortmöglichkeiten |
| `schaetzung.json` | Schätzfrage | Zahlenbereiche zur Auswahl |
| `zuordnung.json` | Zuordnung mit Audio | Hörschnipsel ↔ Genre, inkl. Köder |
| `zuordnung_werke.json` | Zuordnung mit Bildern | Werk ↔ Stil, inkl. Köder |
| (siehe Tür 8) | Zuordnung mit Beschreibungen | Hörschnipsel A–G ↔ lange Beschreibungen 1–7: `"beschreibungen": [ … ]` und je Schnipsel `"richtig": <Nummer der Beschreibung>`. Beides wird gemischt angezeigt. |
| `memory.json` | Memory | Bildkarte ↔ Textkarte; optional mit Tönen (siehe unten) |
| `bilder.json` | Mehrere Bilder | z. B. Tür 3: je Album + Band |
| `zoom.json` | Zoom-Stufen | Bild Stück für Stück aufdecken |
| `hinweise.json` | Hinweise nacheinander | „Wer bin ich?“ – mit `"start": 0` ist anfangs noch kein Hinweis sichtbar |
| `medien.json` | Audio/Video/YouTube | eigene MP3/MP4 oder YouTube-ID |
| `deutung.json` | Ohne Richtig/Falsch | eigene Titel/Deutungen, danach Vergleich mit deinen (z. B. Tür 4) |
| `finalcode.json` | Finalcode | nur Tür 24 |

**Memory mit Tönen:** Beim Aufdecken macht jede Karte ein Klack-Geräusch, und im Hintergrund schnurrt eine Katze. Beides erzeugt der Browser selbst, dafür brauchst du keine Datei. Optional kannst du unter `"antwort"` eigene MP3-Dateien aus `private/medien/tuer-NN/` eintragen: `"musik": "jazz.mp3"` (Hintergrundmusik in Schleife), `"hintergrund": "schnurren.mp3"` (ersetzt das erzeugte Schnurren), `"aufdecken": "karte.mp3"` (ersetzt das Klack). Der Ton startet beim ersten Antippen einer Karte und lässt sich mit dem Knopf „Ton an/aus“ abschalten.

Kombinieren geht: Unter `"medien"` kannst du bei **jedem** Typ Bilder, Audio, Video, YouTube, Zoom oder Hinweise einbauen. Ein YouTube-Video (oder Audio) kann auch erst in der Auflösung erscheinen: `"loesung": { …, "youtube": "VIDEO_ID" }`. **Links im Text:** `[Name](https://…)` wird zu einem anklickbaren Link. Ein einfacher Zeilenumbruch bleibt als neue Zeile erhalten, eine Leerzeile beginnt einen neuen Absatz. **Falsch-Sätze mit Zahl:** `{x}` wird durch die Anzahl richtiger Teile ersetzt (z. B. `"{x} von 7 richtig. Nochmal!"`). Soll der Auflösungstext vor dem Mayla-Foto stehen statt darunter: `"loesung": { …, "textZuerst": true }`. **Zoom mit eigenen Ausschnitten:** `{ "typ": "zoom", "dateien": ["zoom1.jpg", "zoom2.jpg", "zoom3.jpg", "zoom4.jpg"] }` – erste Datei = stärkster Zoom, letzte = ganzes Bild; Bilder werden nie hochskaliert. **Mehrere Felder (z. B. Künstler + Titel):** `"antwort": { "typ": "freitext", "felder": [ { "name": "Künstler", "richtig": ["…"], "nurDiesesRichtig": "Meldung, wenn nur dieses Feld stimmt" }, … ], "beinahe": [ { "feld": 2, "antwort": "…", "meldung": "Fast! …" } ] }`. **Falsch-Satz nur, solange beim Zoom noch nicht das ganze Bild zu sehen ist:** `{ "text": "…", "nurVorGanzemBild": true }` statt eines einfachen Satzes. **Felder in beliebiger Reihenfolge:** `"reihenfolgeEgal": true` im Antwortteil (z. B. Song 1/Song 2). **Quiz (ein Werk nach dem anderen):** `"antwort": { "typ": "quiz", "werke": [ { "bild": "…png", "optionen": ["…", "…"], "richtig": "…" } ], "bestaetigung": ["Richtig! …"] }` – Optionen werden beim Bauen gemischt, Falsch-Sätze kommen aus `falschMeldungen`. Quiz-Töne: Richtig-/Falsch-Klang und leise Museumsmusik werden im Browser erzeugt; eigene Dateien gehen mit `"musik"`, `"tonRichtig"`, `"tonFalsch"` im Antwortteil (Dateien in `private/medien/tuer-NN/`). **Quiz mit zwei festen Knöpfen (z. B. „Kunst“ | „Kann weg“):** im Antwortteil `"optionenFest": true` (Knöpfe nicht mischen), `"ohneKommentar": true` (bei richtig ohne Satz gleich weiter), `"ohneMusik": true` (nur Richtig-/Falsch-Töne), `"wort": "Bild"` („Bild 3 von 8“ statt „Werk …“). **Kleine Galerie in der Auflösung:** `"loesung": { …, "galerie": true, "bilder": [ { "datei": "…", "unterschrift": "**Kunst:** …" } ] }` – erscheint an der Zeile `[[bilder]]` im Text, sonst am Ende. **Wahr oder erfunden (alle auf einmal; nach dem Prüfen steht da, wie viele stimmen, aber nicht welche):** `"antwort": { "typ": "wahrfalsch", "aussagen": [ { "text": "…", "wahr": true }, { "text": "…", "wahr": false } ] }` – Knopf-Beschriftung mit `"optionen": ["Wahr", "Erfunden"]`. **Bilder auf Begriffe ziehen (Sofort-Prüfung, Feenstaub):** `"antwort": { "typ": "ziehen", "werke": [ { "bild": "werk-01.jpg", "stil": "…" }, … ] }` – jeder Begriff nur einmal; antippen + Feld antippen geht auch. Auflösung je Werk mit kleinem Bild: `"loesung": { …, "abschnitte": [ { "werk": 1, "titel": "…", "text": "…" } ] }`, erscheint an der Zeile `[[abschnitte]]` im Text. **Auktion „Welches Werk war teurer?“ (Runden mit je zwei Werken, Mindestpunktzahl):** `"antwort": { "typ": "auktion", "mindestens": 3, "werke": { "a": { "bild": "werk-a.jpg", "kuenstler": "…", "titel": "…", "usd": 12.5, "preis": "12,5 Mio. $" }, … }, "saetze": [ [ ["a", "b"], … ], … ] }` – je Paar steht der **Gewinner zuerst** (höherer `usd`-Wert in Mio.); Seiten und Rundenfolge werden beim Bauen fest gemischt. Es erscheint immer nur ein Paar: antippen = bieten, sofort richtig/falsch mit Ton und Preisschildern, dann das nächste Paar. Unter der Mindestzahl kommt ein Falsch-Satz und der nächste Satz (1→2→3→4→2→…); Preise und Gewinner stehen nur verschlüsselt im Kalender. Auflösung je Werk mit `"abschnitte": [ { "werk": "a", "titel": "…", "text": "…" } ]`. **Multiple Choice mit Sofort-Prüfung:** `"antwort": { "typ": "auswahl", "sofort": true, "optionen": ["…", "…"], "richtig": "…" }` – große Knöpfe untereinander, Antippen prüft direkt; falsche Knöpfe wackeln und bleiben ausgegraut. **Bilder einzeln erkennen (je Bild ein Feld + „Prüfen“):** `"antwort": { "typ": "bilder", "einzeln": true, "platzhalter": "Künstler:in oder Titel", "bilder": [ { "datei": "bild-1.jpg", "richtig": ["…", "…"] }, … ] }` – richtig erkannte Bilder werden grün und bleiben gespeichert; sind alle erkannt, öffnet sich die Auflösung. Auflösung je Bild mit kleinem Bild: `"abschnitte": [ { "werk": 1, "titel": "…", "text": "…" } ]`. **Schiebepuzzle 3 × 3, danach raten:** `"antwort": { "typ": "schiebe", "bild": "cover.jpg", "frage": "…", "platzhalter": "…", "richtig": ["…"], "hinweis": "…" }` – das Bild wird mittig quadratisch zugeschnitten (900 px, ohne Metadaten), das Teil unten rechts ist das leere Feld; Eingabe, Prüfen und Tipp erscheinen erst, wenn das Puzzle gelöst ist; Stand und Züge bleiben gespeichert. **Eigene Hintergrundmusik:** `"hintergrundmusik": "musik.mp3"` (Datei in `private/medien/tuer-NN/`, ganz oben in der Tür-Datei) – läuft leise in Schleife (Lautstärke mit `"musikLautstaerke": 0.4`), Lautsprecher-Knopf oben rechts; Titel, Interpret und Cover werden aus der MP3 entfernt. **Grand Finale (Buchstaben aufdecken, Tür 24):** `"antwort": { "typ": "buchstaben", "satz": "WORT ZWEITESWORT", "falschBuchstabe": ["…"] }` – Satz nur mit A–Z (UE statt Ü), Wörter durch Leerzeichen getrennt. Jeder Buchstabe deckt genau eine Stelle auf (Reihenfolge je Buchstabe zufällig, verschlüsselt); „Ich weiß es!“ prüft den ganzen Satz (`falschMeldungen` = Sätze bei falschem ganzen Satz). Mayla-Foto: `private/mayla/mayla-finale.jpg`. Unter `loesung.wahl` zwei Knöpfe: `{ "sofort": { "knopf": "…", "text": "…" }, "spaeter": { "knopf": "…", "text": "…", "link": "…" } }`. **Wimmelbild (Figur finden):** `"antwort": { "typ": "wimmel", "bild": "bild.jpg", "bereich": { "x": 100, "y": 200, "breite": 50, "hoehe": 40 }, "hinweise": ["…", "…"] }` – Bereich in Pixeln im Originalbild (Puffer schon eingerechnet); Zoom per Pinch, Mausrad, Doppeltipp und +/−, ein einzelner Tipp ist die Antwort. Geprüft wird über ein unsichtbares Raster (Standard 15 px, `"raster"`), die Position steht nirgends im Klartext. Bilder über 5000 px Breite werden verkleinert (Bereich wird mitgerechnet), höchster Zoom mit `"maxZoom"` (Standard 8). **Schätzfragen mit Schieberegler:** `"antwort": { "typ": "regler", "fragen": [ { "frage": "…", "min": 0, "max": 100, "richtigVon": 40, "richtigBis": 50 } ] }` – Startwert mit `"start"` (sonst Mitte), `"exakt"` = genaue Zahl; jede Frage hat einen eigenen Prüfen-Knopf (Volltreffer bei der exakten Zahl, „Gut geschätzt“ im Zielbereich, sonst Heiß/Lauwarm/Eiskalt), sind alle gelöst, geht es automatisch zur Auflösung. **Hintergrundmusik fürs ganze Türchen:** `"hintergrundmusik": "orgel"` (ganz oben in der Tür-Datei) – langsame, im Browser erzeugte Orgelklänge mit An/Aus-Knopf. **Fett:** `**Text**`. **Steckbriefe:** `{ "typ": "steckbriefe", "liste": [ { "name": "…", "text": "…" } ] }`. **Überschrift über einem Medium:** `"ueberschrift": "Die Indizien"`. **Eigener Text für den Hinweis-Knopf:** `"knopf": "Nächstes Indiz"`. **Hinweise automatisch nach jeder falschen Antwort:** `"beiFalsch": true` beim Hinweise-Medium – dann gibt es keinen Knopf, aufgedeckte Hinweise bleiben sichtbar. **Zuordnung mit Linien (Namen links mit Porträt, Texte rechts):** `"antwort": { "typ": "linien", "paare": [ { "name": "Anna Beispiel", "marotte": "…" }, … ] }` – Reihenfolge links wie angegeben, rechts fest gemischt; die Porträts (antippen = groß ansehen) liegen in `private/medien/tuer-NN/` und werden am Namen im Dateinamen erkannt (oder `"bild": "datei.jpg"` angeben). Nach dem Prüfen werden richtige Linien mit 🔒 eingeloggt, falsche gestrichelt. Überschrift über der Auflösung: `"loesung": { …, "titel": "…" }`. **Video mitten im Auflösungstext:** eine eigene Zeile `[[youtube]]` im Text (mit Leerzeilen davor und danach) – dort erscheint das Video aus `"youtube"`, sonst steht es am Ende. Bilder unter dem Auflösungstext: `"loesung": { …, "bilder": [ { "datei": "bild.jpg", "unterschrift": "" } ] }` – die Bilder liegen in `private/medien/tuer-NN/` und werden mitverschlüsselt.

**YouTube-ID finden:** In `https://www.youtube.com/watch?v=dQw4w9WgXcQ` ist die ID `dQw4w9WgXcQ`.

**Felder, die überall gehen:**
```json
{
  "titel": "Überschrift des Exponats",
  "untertitel": "optional",
  "aufgabe": "Aufgabentext. Zeilenumbruch mit \n",
  "medien": [ { "typ": "bild", "datei": "foto.jpg", "unterschrift": "optional" } ],
  "antwort": { "typ": "…" },
  "loesung": { "text": "Auflösung", "link": { "url": "https://…", "text": "Zum Nachlesen" } }
}
```
Felder, die mit `_` beginnen (z. B. `_anleitung`), sind nur Notizen für dich.

**Eigene Sätze bei falscher Antwort (optional):** Ohne Angabe wird zufällig einer von fünf allgemeinen Sätzen gezeigt. Für ein Türchen eigene Sätze festlegen:
```json
"falschMeldungen": ["Knapp daneben ist auch daneben. Nochmal reinhören?", "Ohren waschen könnte helfen. Versuch’s nochmal!"]
```
Bei teilweise richtigen Antworten steht automatisch „2 von 6 richtig.“ davor.

---

## F. Wenn etwas hakt

| Meldung | Lösung |
|---|---|
| `JSON-Fehler …` | Meist ein fehlendes Komma oder Anführungszeichen. Tipp: Inhalt auf <https://jsonlint.com> prüfen (nur ohne Lösungen einfügen!) oder VS Code zeigt Fehler rot an. |
| `Datei fehlt: private/medien/…` | Dateiname in der JSON und im Ordner exakt gleich schreiben (inkl. `.jpg`/`.jpeg`). |
| `Mayla-Foto fehlt` | `private/mayla/mayla-NN.jpg` anlegen (zweistellig!). |
| `„sharp“ … nicht installiert` | Einmal `npm install` ausführen. |
| Türchen ist online nicht klickbar | Ist heute schon sein Tag? Wurde nach dem Bauen hochgeladen (Push)? 1–2 Minuten warten, Seite neu laden. |
| Alles neu verschlüsseln | `npm run neu-bauen` (nur nötig, wenn etwas komisch ist; gelöste Türchen bleiben trotzdem gelöst). |
