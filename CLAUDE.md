# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

PappKI ist eine „Fake KI“: Fragen gehen an andere Nutzer, die so tun, als wären sie eine KI. Cloudflare Worker mit einem Durable Object, Oberfläche in reinem JavaScript. Code, Kommentare, Oberfläche und README sind auf Deutsch, auch Bezeichner und Nachrichtennamen. Das soll so bleiben.

## Befehle

```bash
npm install
npm run dev      # http://localhost:8787
```

- Node.js ab 22.12. Es gibt keinen Build-Schritt, keinen Linter und keine Tests.
- Für `/verwaltung` lokal eine Datei `.dev.vars` mit `ADMIN_KEY="test"` anlegen.
- Es gibt keine `.gitignore`: `node_modules`, `.wrangler` und `.dev.vars` nicht mit einchecken.
- **Jeder Push auf `main` geht über Cloudflare automatisch online.** Der Worker muss `pappki` heißen, wie in `wrangler.jsonc`.

## Aufbau

**Ein Durable Object hält alles zusammen.** `src/index.js` verteilt die Aufrufe und prüft `ADMIN_KEY`. Alles mit Zustand geht an die eine `Lobby`-Instanz `lobby-1` (`src/lobby.js`): Vermittlung, Konten, Credits, Rangliste, Meldungen.

- Offene Fragen (`this.fragen`) und reservierte Credits (`u.belegt`) liegen nur im Arbeitsspeicher und sind nach einem Neustart weg.
- Ist nichts los, schläft das Objekt ein, obwohl die WebSockets offen bleiben. Beim Aufwachen baut der Konstruktor `this.verb` aus den Attachments neu auf. Was eine Verbindung sich über den Schlaf hinweg merken soll, muss in `merke()` ins Attachment. Pings („ping“/„pong“) wecken das Objekt nicht.
- In SQLite stehen Konten, Punkte, Nachfragen, Mitteilungen, Meldungen, geteilte Seiten und Tageszahlen.
- `weiter()` startet den Sekundentakt `tick()` nur, wenn es etwas zu tun gibt, damit das Objekt schlafen kann. `alarm()` räumt täglich alte Daten auf. Die Fristen dort müssen zur Datenschutzerklärung in `src/seiten.js` passen.
- `tabellen()` legt Tabellen nur mit `CREATE TABLE IF NOT EXISTS` an. Neue Spalten in bestehenden Tabellen brauchen ein eigenes `ALTER TABLE`.

**Antworten werden nicht dauerhaft gespeichert.** Stattdessen bekommen beide Seiten einen verschlüsselten Beleg (`beleg()`, `oeffne()`) mit Prüfwert des Inhalts (`abdruck()`). Bewerten, Super-Like, Blockieren, Melden, Teilen und Löschen laufen über diesen Beleg. Wer Frage oder Antwort beim Client verändert, macht den Beleg für Melden und Teilen ungültig. Der Verlauf liegt nur im Browser (`public/speicher.js`, IndexedDB).

**WebSocket-Protokoll (`/ws`).** Nachrichten sind JSON mit dem Typ in `t`.

- Server: `eingang()` ruft für angemeldete Nutzer `this["m_" + t]` auf. Jede Methode mit `m_` ist damit von außen aufrufbar und muss ihre Eingaben selbst prüfen.
- Client: Das Objekt `EMPFANG` in `public/app.js` hat je Nachrichtentyp eine Funktion.
- Dateien: Byte `1`, dann die Kopflänge als uint32, der JSON-Kopf und die Daten (`sendeDatei()` und `empfangDatei()`). Ton ist µ-law mit 16 kHz.

**Oberfläche.** `public/app.js` baut die Ansichten mit `h()` aus `dom.js`. `zeige()` zeichnet die aktuelle Ansicht komplett neu, die Navigation läuft über den Hash.

**Gemeinsame Dateien.** `einstellungen.js`, `fragen.js` und `krise.js` in `public/` nutzen Server und Browser. Sie dürfen weder DOM noch Worker-APIs verwenden und sind öffentlich abrufbar.

**Verwaltung.** `/verwaltung` ist absichtlich nirgends verlinkt und steht auch nicht in der `robots.txt`. `public/verwaltung.js` fragt alle drei Sekunden `/verwaltung?live` ab. Was dort als Beantworter, Fragensteller und Besucher zählt, legt `live()` in `src/lobby.js` fest.

## Beim Ändern beachten

- Neue Datei in `public/`: auch in `public/_routes.json` unter `exclude` eintragen.
- Neue Antwortart: `MODI`, `AB18` und `AN` stehen in `src/lobby.js` und in `public/app.js`, dazu kommen `PREISE` und `FUNKTIONEN` in `einstellungen.js`, `FRAGEN` in `fragen.js` und der Knopf in `index.html`.
- Funktion entfernt oder geändert: Startseite (`index.html`), Datenschutz und Nutzungsbedingungen (`src/seiten.js`) und README nachziehen.
- Den Anruf gibt es nicht mehr. Die übrigen Stellen mit `"call"` zeigen nur noch alte Einträge und Meldungen an.
