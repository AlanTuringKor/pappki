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

- Offene Fragen stehen in `this.fragen` und in der Tabelle `frage`. Sie warten bis zu 24 Stunden (`WARTEN_MAX`), auch wenn der Fragende die Seite schließt, und überstehen einen Neustart (`ladeFragen()`). Reservierte Credits rechnet `belegt()` daraus aus. Übungsfragen gibt es nur im Arbeitsspeicher.
- Eine fertige Antwort bleibt in `frage`, bis der Browser sie mit `erhalten` bestätigt, höchstens 7 Tage (`ABHOLEN_MAX`). Nicht auf offene WebSockets verlassen: Ein gesperrtes Handy wirkt noch verbunden.
- Ist nichts los, schläft das Objekt ein, obwohl die WebSockets offen bleiben. Beim Aufwachen baut der Konstruktor `this.verb` aus den Attachments neu auf. Was eine Verbindung sich über den Schlaf hinweg merken soll, muss in `merke()` ins Attachment. Pings („ping“/„pong“) wecken das Objekt nicht.
- In SQLite stehen Konten, offene Fragen, noch nicht abgeholte Antworten, Punkte, Nachfragen, Mitteilungen, Meldungen, geteilte Seiten und Tageszahlen.
- `weiter()` startet den Sekundentakt `tick()` nur, wenn es etwas zu tun gibt, damit das Objekt schlafen kann. Wartende Fragen allein dürfen es nicht wach halten, sonst reicht der Gratis-Tarif nicht. `alarm()` lässt Fragen ablaufen und räumt mindestens täglich alte Daten auf. Die Fristen dort müssen zur Datenschutzerklärung in `src/seiten.js` passen.
- `tabellen()` legt Tabellen nur mit `CREATE TABLE IF NOT EXISTS` an. Neue Spalten in bestehenden Tabellen brauchen ein eigenes `ALTER TABLE`.

**Antworten werden nicht dauerhaft gespeichert,** nur bis sie angekommen sind. Danach bekommen beide Seiten einen verschlüsselten Beleg (`beleg()`, `oeffne()`) mit Prüfwert des Inhalts (`abdruck()`). Bewerten, Super-Like, Blockieren, Melden, Teilen und Löschen laufen über diesen Beleg. Wer Frage oder Antwort beim Client verändert, macht den Beleg für Melden und Teilen ungültig. Der Verlauf liegt nur im Browser (`public/speicher.js`, IndexedDB).

**WebSocket-Protokoll (`/ws`).** Nachrichten sind JSON mit dem Typ in `t`.

- Server: `eingang()` ruft für angemeldete Nutzer `this["m_" + t]` auf. Jede Methode mit `m_` ist damit von außen aufrufbar und muss ihre Eingaben selbst prüfen.
- Nach jedem Verbinden schickt der Server zuletzt `offen` mit den offenen Fragen. Erst dann setzt der Client `bereit` und schickt, was sich in `wartend` angesammelt hat, auch den Dienst. `cid` findet Fragen wieder, deren Bestätigung verloren ging.
- Client: Das Objekt `EMPFANG` in `public/app.js` hat je Nachrichtentyp eine Funktion.
- Dateien: Byte `1`, dann die Kopflänge als uint32, der JSON-Kopf und die Daten (`sendeDatei()` und `empfangDatei()`). Ton ist µ-law mit 16 kHz.

**Oberfläche.** `public/app.js` baut die Ansichten mit `h()` aus `dom.js`. `zeige()` zeichnet die aktuelle Ansicht komplett neu, die Navigation läuft über den Hash.

**Gestaltung.** Die Seite soll ruhig wirken, wie ein gewöhnlicher KI-Dienst. Karton gibt es nur an wenigen Stellen: die Wellpappe unten am Eingabefeld, die kleinen Gesichter neben den Antworten und das Paket. Schrift ist Chivo. Shantell Sans (`.hand`) steht nur im Schriftzug und auf dem Paket.

**Nummern.** `nummer()` in `src/lobby.js` leitet aus der Kennung die Nummer ab, die neben Antworten und in der Rangliste steht („Nr. 1566“). `gesicht()` in `dom.js` macht daraus die Farbe des Klebebands. Alte Antworten haben keine Nummer, `nr` ist dann 0 oder fehlt.

**Paket.** Kommt eine Antwort an, während ihr Chat nicht offen ist, zeigt `melde()` in `app.js` das Paket aus `public/paket.js`. `stand(t)` rechnet die Winkel als CSS-Variablen aus, Maße und Aussehen stehen in `app.css` unter „Paket“. Läuft gerade eine Aufgabe oder tippt jemand, gibt es stattdessen einen kurzen Hinweis. Wer weniger Bewegung eingestellt hat, sieht das Paket gleich offen.

**Malen.** `public/leinwand.js` ist die Zeichenfläche: Striche, Zoom, Gesten, Stiftdruck, Ebenen und Verlauf, ohne Knöpfe. `public/malen.js` baut darum die einfache Ansicht und den Profi-Modus (`.profi`, im Vollbild am `body`). Beide zeigen dasselbe Element `m.el`, es wandert beim Umschalten nur hin und her.

- Der Profi-Modus legt einen Eintrag in den Browser-Verlauf, damit der Zurück-Wisch nur ihn schließt und nicht die Zeichnung verwirft.
- Wer das Malfenster entfernt, muss `abbau()` aufrufen. Sonst bleibt der Profi-Modus stehen und der Speicher der Canvas belegt, was iPads schnell übel nehmen.
- „+ 3 Minuten“ gibt es einmal pro Zeichnung (`MEHRZEIT`, `m_mehrzeit()`), der Fragende sieht es. Ist die Zeit um, schickt `zeitUm()` in `app.js` die Zeichnung von selbst ab oder meldet mit `zeitum` ein leeres Blatt. `q.frist` ist bei Zeichnungen deshalb 20 Sekunden länger als die Uhr.
- `--h` ist die sichtbare Höhe mal Zoomstufe. Ohne den Faktor schrumpft das Malfenster, sobald jemand die Seite mit zwei Fingern vergrößert.

**Teilen.** `public/teilbild.js` zeichnet Frage und Antwort im Browser auf ein Bild. Eine öffentliche Seite (`/s/…`) entsteht nur, wenn jemand ausdrücklich den Link wählt.

**Gemeinsame Dateien.** `einstellungen.js`, `fragen.js` und `krise.js` in `public/` nutzen Server und Browser. Sie dürfen weder DOM noch Worker-APIs verwenden und sind öffentlich abrufbar.

**Verwaltung.** `/verwaltung` ist absichtlich nirgends verlinkt und steht auch nicht in der `robots.txt`. `public/verwaltung.js` fragt alle drei Sekunden `/verwaltung?live` ab. Was dort als Beantworter, Fragensteller und Besucher zählt, legt `live()` in `src/lobby.js` fest.

## Beim Ändern beachten

- Neue Datei in `public/`: auch in `public/_routes.json` unter `exclude` eintragen.
- Neue Antwortart: `MODI`, `AB18` und `AN` stehen in `src/lobby.js` und in `public/app.js`, dazu kommen `PREISE`, `FUNKTIONEN` und `STARTCREDITS` (soll für alles einmal reichen) in `einstellungen.js`, `FRAGEN` in `fragen.js` und der Knopf in `index.html`.
- Funktion entfernt oder geändert: Startseite (`index.html`), Datenschutz und Nutzungsbedingungen (`src/seiten.js`) und README nachziehen.
- Den Anruf gibt es nicht mehr. Die übrigen Stellen mit `"call"` zeigen nur noch alte Einträge und Meldungen an.
