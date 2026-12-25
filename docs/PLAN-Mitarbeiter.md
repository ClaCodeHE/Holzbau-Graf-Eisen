# Plan: Mitarbeiter-Bereich (Fotos senden + Zeiterfassung)

Stand: 20.12.2026 – beschlossen, Umsetzung nach Abschluss der Baustellen-App (Schritt 2).

## Funktionen

**Mitarbeiter** (kein Microsoft-Konto: beim ersten Mal E-Mail + Einladungscode vom Chef + eigenes Passwort,
danach dauerhaft angemeldet; Passwort im iPhone-Schlüsselbund. Keine E-Mails nötig.)
- Stunden eintragen: Tag, Baustelle, Beginn, Ende, Pause, Notiz; eigene Woche/Monat ansehen
- Fotos senden: Baustelle wählen, Foto (mit Editor), Senden
- „Andere Baustelle“ mit Notiz, wenn sie nicht in der Liste steht
- Sieht nur eigene Einträge und freigegebene Baustellen-Namen, nie OneDrive

**Chef** (Microsoft-Anmeldung wie bisher + Chef-Zugang zur Datenbank)
- Mitarbeiter einladen / sperren
- Aufträge „für Mitarbeiter sichtbar“ schalten, „abgeschlossen“ blendet aus
- Foto-Briefkasten: beim Öffnen der App automatisch in OneDrive einsortieren
  (Kunde/Auftrag/Bilder, richtige Namen, nie überschreiben), danach aus dem Briefkasten löschen
- „Bitte zuordnen“ für Einträge ohne Baustelle
- Zeiterfassung: Übersicht je Mitarbeiter, Woche/Monat, Baustelle
- Monats-Export als Excel („2026-12 Stunden.xlsx“) über das Teilen-Menü: in OneDrive/Dateien speichern
  oder an den Steuerberater schicken

## Technik
- Eine App, zwei Rollen. Gemeinsame Mitte: Supabase (EU-Region), Datenbank + Speicher.
- Rechte per Row Level Security: Mitarbeiter nur eigene Zeilen, Chef alles.
- In die Datenbank kommen von OneDrive nur Auftragsname, Kurzname Kunde und Ordnerpfad.
- Kein Generalschlüssel zum OneDrive auf einem Server; ins OneDrive schreibt nur die Chef-App.
- Änderungen an Stunden werden protokolliert (wer, wann, was).
- Öffentliche Einstellungen bei Vercel: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY.
  Der geheime "service_role"-Schlüssel kommt nie in die App.

## Reihenfolge
0. Baustellen-App mit Test-OneDrive fertig testen; Bruder testet mit eigenem Konto.
1. Supabase-Projekt anlegen, Datenbank-Tabellen und Rechte einrichten.
2. Rollen + Anmeldung (Chef, Mitarbeiter), Mitarbeiter einladen/sperren, Baustellen freigeben. ✔ gebaut 21.12.2026
3. Briefkasten (senden + automatisch einsortieren). ✔ gebaut 21.12.2026 – Mitarbeiter senden Fotos, Notizen und Dateien
   in alle Kategorien freigegebener Baustellen (wie der Chef, aber ohne Lesen). Namen in OneDrive:
   Fotos „2026-12-21 Max 1.jpg“, andere „Name (Max).pdf“.
4. Zeiterfassung + Übersicht + Excel-Export. ✔ gebaut 21.12.2026
   - Mitarbeiter: Beginn, Ende, variable Pause, Baustelle (oder „Andere“), Notiz; Urlaub/Krank als ganze Tage
     (halbe Tage = halbe Stunden als Arbeit eintragen). Eigene Woche ansehen, bis 14 Tage zurück ändern, eigene Einträge jederzeit löschen (auch wartende).
     Hinweis bei zu kurzer Pause (ArbZG), Überschneidungen werden verhindert.
   - Chef: Startseite → „Stunden“: Monat auf einen Blick je Mitarbeiter, „Mehr“ = Kalender mit allen Tagen,
     Einträge korrigieren (protokolliert), Excel-Export.
   - Ohne Internet: Die App startet trotzdem (Service Worker, `public/sw.js`). Stunden, Fotos, Notizen und
     Dateien werden auf dem Handy gespeichert (`src/lib/outbox.ts`) und automatisch gesendet, sobald wieder
     Internet da ist und die App offen ist. Ändern/Löschen alter Einträge geht nur mit Internet.
5. Test mit 1 Mitarbeiter (parallel weiter auf Papier), dann alle.

## Datenbank einrichten (Supabase SQL Editor, der Reihe nach)
1. `supabase/schema.sql` – Tabellen und Zugriffsregeln
2. Chef eintragen: `insert into public.staff (email, name, role) values ('…', '…', 'chef');`
3. `supabase/002_einladungscode.sql` – Anmeldung mit Einladungscode (zeigt den ersten Code für den Chef)
4. `supabase/003_team_uebersicht.sql` – Team-Übersicht, Zugang zurücksetzen, Schutz vor Selbst-Aussperren
5. `supabase/004_briefkasten.sql` – Briefkasten für alle Dateiarten und Kategorien
6. `supabase/005_zeiterfassung.sql` – Urlaub/Krank, Mitarbeiter dürfen eigene Einträge (14 Tage) löschen
7. `supabase/006_loeschen.sql` – Mitarbeiter dürfen eigene Einträge jederzeit löschen (protokolliert)

Einstellungen in Supabase: Authentication → Sign In / Providers → „Confirm email“ aus,
„Allow new users to sign up“ an. URL Configuration → Site URL = Adresse der App.

Zum Ausprobieren ohne Supabase: `VITE_SUPABASE_URL=mock` (Testdaten, Passwort `test1234`,
z. B. chef@test.de, max@test.de; eva@test.de mit Code TEST-2345).
