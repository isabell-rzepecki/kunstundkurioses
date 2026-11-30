# Kunst & Kurioses

Ein digitaler Adventskalender in 24 Exponaten – statisch, ohne Server, ausgeliefert über GitHub Pages aus dem Ordner `docs/`.

- **Bedienung & Pflege:** siehe [ANLEITUNG.md](ANLEITUNG.md)
- `docs/` – die Website (HTML, CSS, Vanilla-JS) und nur **verschlüsselte** Inhalte in `docs/data/`
- `build/bauen.mjs` – liest die Klartext-Inhalte aus `private/` (nicht im Repo), verschlüsselt sie und prüft auf Lecks
- `build/vorschau.mjs` – lokale Vorschau mit Testmodus (`?datum=2026-12-24`, nur auf `localhost`)
- `vorlagen/` – leere Vorlagen für die 24 Türchen und je ein Beispiel pro Aufgabentyp (ohne Lösungen)

Schriften: Unbounded, Space Grotesk, Space Mono (SIL Open Font License, siehe `docs/fonts/OFL-LICENSE.txt`).
