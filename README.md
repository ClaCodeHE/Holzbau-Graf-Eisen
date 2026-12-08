# Baustellen-App – Holzbau Grafeisen

Web-App (PWA) fürs iPhone und den PC: Kunde und Auftrag wählen, Foto machen oder Datei wählen, und die Datei landet im richtigen OneDrive-Ordner.

**Stand: Schritt 1 – Oberfläche mit Testdaten.** Es gibt noch keine Verbindung zu Microsoft. Alle Kunden sind frei erfunden. Beim Neuladen der Seite ist alles wieder wie am Anfang.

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
| `src/data/mockSource.ts` | Testdaten für Schritt 1 |
| `src/screens/` | Startseite, Kunde, Auftrag, Kategorie |
| `src/components/UploadFlow.tsx` | Plus-Knopf: Foto/Galerie/Datei → Auftrag & Kategorie → Hochladen |

## Sicherheitsregeln

- Die App löscht und verschiebt nie Dateien. Es gibt dafür keine Funktion.
- Gleiche Dateinamen werden umbenannt, nie überschrieben.
- Keine echten Kundendaten im Code oder im Repository. Die `.env` wird nicht hochgeladen (siehe `.env.example`).
