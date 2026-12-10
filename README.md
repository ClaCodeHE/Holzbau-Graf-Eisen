# Baustellen-App – Holzbau Graf-Eisen

Web-App (PWA) fürs iPhone und den PC: Kunde und Auftrag wählen, Foto machen oder Datei wählen, und die Datei landet im richtigen OneDrive-Ordner.

**Stand: Schritt 1 – Oberfläche mit Testdaten, plus Bearbeiten, Löschen und Notizen.** Es gibt noch keine Verbindung zu Microsoft. Alle Kunden sind frei erfunden, Testdateien gibt es keine (man legt beim Ausprobieren selbst welche an). Beim Neuladen der Seite ist alles wieder wie am Anfang.

## Was die App kann

- **Hochladen:** Plus → Kunde und Auftrag → Foto, Galerie, Datei oder Notiz → Kategorie wählen → richtiger Ordner, richtiger Name.
- **Fotos und PDFs bearbeiten:** Bei jeder Datei auf den Stift-Knopf **Bearbeiten** tippen → **Bearbeiten**, **Neue Version hochladen** oder **Löschen**. Beim Speichern fragt die App: **Original ersetzen** oder **zusätzlich speichern** (dann mit `_bearbeitet` im Namen).
- **Notizen** (neue Kategorie pro Auftrag): schreiben, zeichnen, markieren, Bilder einfügen, mehrere Seiten, Papier blanko/liniert/kariert/Punkte. Gespeichert wird als PDF, das man jederzeit wieder öffnen und weiterbearbeiten kann.
- **Zeichenwerkzeuge** (für Fotos, PDFs und Notizen):
  - Stift, Marker und Radierer, jeweils mit Farbe und Dicke.
  - Formen: Linie, Pfeil, Rechteck, Kreis und Dreieck.
  - **Maß** zum Einzeichnen von Abständen mit Zahl, z. B. „2,40 m“.
  - Auswahl zum Verschieben, Vergrößern, Kopieren und Löschen.
  - Text mit Größe, Farbe, Fett/Kursiv/Unterstrichen, Markieren, Ausrichtung und Listen.
- **Strich ziehen und halten** → wird automatisch gerade. Eine gemalte Form wird zu einem sauberen Kreis, Rechteck oder Dreieck.
- Zwei Finger zum Zoomen und Verschieben, Rückgängig/Wiederholen.

## Starten (am eigenen Rechner)

Voraussetzung: [Node.js](https://nodejs.org) (LTS-Version) ist installiert.

```bash
npm install      # einmalig: lädt die Bausteine herunter
npm run dev      # startet die App unter http://localhost:5173
```

Am iPhone im selben WLAN: Die Adresse bei `Network:` im Terminal in Safari öffnen (z. B. `http://192.168.178.20:5173`).

## Wo ist was?

| Datei | Inhalt |
|---|---|
| `src/config.ts` | **Kategorien** (Name, Ordnername, Symbol, Farbe) – hier ändern |
| `src/lib/naming.ts` | Regeln für Dateinamen (`2026-12-08_Musterstraße-5_001.jpg`) |
| `src/data/source.ts` | Schnittstelle zu den Daten (ab Schritt 2: OneDrive) |
| `src/data/mockSource.ts` | Testkunden und -aufträge für Schritt 1 (ohne Dateien) |
| `src/screens/` | Startseite, Kunde, Auftrag, Kategorie |
| `src/components/UploadFlow.tsx` | Plus-Knopf: Kunde & Auftrag → Foto/Galerie/Datei/Notiz → Kategorie → Hochladen |
| `src/components/FileActions.tsx` | Menü „Bearbeiten“: Bearbeiten, neue Version hochladen oder Löschen (mit Rückfrage) |
| `src/components/NewVersionDialog.tsx` | Frage „Original ersetzen“ oder „Zusätzlich speichern“ |
| `src/editor/Editor.tsx` | Zeichen- und Notiz-Editor (Werkzeuge, Gesten, Text) |
| `src/editor/EditorUI.tsx` | Werkzeugleisten, Farben, Dicken, Dialoge im Editor |
| `src/editor/tools.ts` | **Farben, Stiftdicken, Schriftgrößen** – hier ändern |
| `src/editor/recognize.ts` | „Halten → gerade“: erkennt Linie, Kreis, Rechteck, Dreieck |
| `src/editor/io.ts` | Öffnen und Speichern von Fotos, PDFs und Notizen |
| `src/editor/EditorHost.tsx` | Ablauf: Datei laden → Editor → ersetzen oder zusätzlich speichern / Notiz speichern |

## Sicherheitsregeln

- Die App verschiebt nie Dateien.
- Löschen geht nur einzeln, nach einer Rückfrage. In OneDrive landet die Datei dann im Papierkorb und kann wiederhergestellt werden (ab Schritt 2).
- Nach dem Bearbeiten eines Fotos oder einer PDF fragt die App: **Original ersetzen** oder **zusätzlich speichern**. Dasselbe bei „Neue Version hochladen“ und wenn beim Hochladen der Dateiname schon existiert.
- Beim Ersetzen hebt OneDrive die alte Fassung im Versionsverlauf auf; sie lässt sich dort wiederherstellen.
- Notizen der App werden beim Speichern aktualisiert (ebenfalls mit Versionsverlauf).
- Ohne ausdrückliche Wahl werden gleiche Dateinamen umbenannt, nie überschrieben.
- Keine echten Kundendaten im Code oder im Repository. Die `.env` wird nicht hochgeladen (siehe `.env.example`).
