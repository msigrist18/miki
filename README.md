# Miki

Deine App für jeden Tag: Morgenroutine, Tagesplan, Training, Gewicht und Wochenrückblick. Sie läuft komplett im Browser.

**Deine Daten bleiben auf deinem Gerät.** Kein Server, kein Konto, keine Datenbank im Internet. GitHub Pages liefert nur den Code aus.

## Regeln der App

- **Mini zählt.** Jede Gewohnheit kann eine Mini-Version haben. An schlechten Tagen klein, aber nie null.
- **Nie zweimal hintereinander.** Hast du gestern etwas ausgelassen, zeigt die App es dir heute.
- **70 % ist eine gute Woche.** Keine Streaks, die auf 0 fallen.
- **Sabbat (Standard: Sonntag).** An dem Tag will die App nichts und der Tag zählt nicht.

## Tabs

- **Heute:** Morgenroutine abhaken, Tagesplan (Termine + höchstens 3 Aufgaben, eine ist die wichtigste), Training und Wochenziele, Abend und «Tag abschliessen» (Erledigt-Check: Offenes erledigen, verschieben oder streichen).
- **Training:** Eigene Einheiten mit Übungen, Sätzen und Wiederholungen. Die App schlägt die Einheit vor, die am längsten her ist, und zeigt die Werte vom letzten Mal. Ein angefangenes Training bleibt gespeichert, auch wenn die App zugeht.
- **Gewicht:** Täglich eintragen, Graph mit 7-Tage-Schnitt.
- **Woche:** Wochen-Quote, Rückblick pro Gewohnheit, Wochenbericht zum Kopieren für Claude, Einstellungen, Kalender-Erinnerungen, verschlüsseltes Backup.

## Installation (einmalig)

1. Neues Repository auf GitHub (z.B. `miki`), Inhalt dieses Ordners hochladen.
2. **Settings → Pages**: Branch **main**, Ordner **/ (root)**, **Save**.
3. Nach 1–2 Minuten läuft die App unter `https://<benutzername>.github.io/miki/`.
4. Auf dem iPhone in **Safari** öffnen → **Teilen** → **Zum Home-Bildschirm**. Ab dann nur noch vom Home-Bildschirm öffnen.

## Technik

- Reines HTML, CSS und JavaScript (ES-Module), ohne Build-Schritt und ohne fremde Bibliotheken
- Daten: IndexedDB (`miki-db`)
- Offline: Service Worker (`sw.js`)
- Backup: AES-GCM 256, Schlüssel per PBKDF2 aus dem Passwort

**Bei jeder neuen Version:** `VERSION` in `sw.js` **und** in `js/views/woche.js` erhöhen, neue Dateien in `ASSETS` in `sw.js` eintragen.

```
index.html            Einstieg
css/app.css           Aussehen
js/app.js             Start, Tabs, Ereignisse
js/state.js           Zustand und Speichern
js/model.js           Logik: Quote, Nie-zweimal, Training, Gewicht, Wochenbericht (ohne DOM, testbar)
js/format.js          Datum und Zahlen
js/ui.js              Sheets, Toast, Wochenleiste, Icons
js/chart.js           Gewichts-Graph (SVG)
js/views/heute.js     Tab Heute
js/views/training.js  Tab Training
js/views/gewicht.js   Tab Gewicht
js/views/woche.js     Tab Woche, Einstellungen, Backup
js/db.js              IndexedDB
js/backup.js          Verschlüsseltes Backup
js/ics.js             Kalender-Erinnerungen
```
