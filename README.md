# PappKI

Die Fake KI, bei der Menschen antworten. Läuft komplett auf Cloudflare, im Gratis-Tarif.

## 1. Dateien zu GitHub hochladen

**Im Browser, ohne Programme:**

1. ZIP entpacken. Du hast jetzt den Ordner `pappki`.
2. Auf https://github.com anmelden, oben rechts **+** und **New repository** wählen.
3. Name `pappki`, Sichtbarkeit **Private**, sonst nichts ankreuzen, **Create repository**.
4. Auf der leeren Seite den Link **uploading an existing file** anklicken.
5. Den Ordner `pappki` auf deinem Computer öffnen, **alles darin** markieren und ins Browserfenster ziehen. Nicht den Ordner selbst ziehen.
6. Warten, bis alle Dateien da sind, dann **Commit changes**.

Richtig ist es, wenn `package.json`, `wrangler.jsonc`, `public` und `src` direkt auf der ersten Ebene liegen.

**Mit Git im Terminal:**

```bash
cd pappki
git init -b main
git add .
git commit -m "Start"
git remote add origin https://github.com/DEINNAME/pappki.git
git push -u origin main
```

## 2. Deine Angaben eintragen

Auf GitHub `public/einstellungen.js` öffnen, auf den Stift klicken und unter `BETREIBER` Name, Anschrift und E-Mail eintragen. **Commit changes**. Daraus entstehen Impressum und Datenschutzerklärung.

In derselben Datei schaltest du Bild, Zeichnung und Stimme an oder aus und änderst Startguthaben, Preise, Denkzeiten und die Mehrzeit beim Zeichnen.

## 3. Bei Cloudflare starten

1. Auf https://dash.cloudflare.com ein Gratis-Konto anlegen.
2. **Workers & Pages**, **Create application**, **GitHub** wählen und den Zugriff auf `pappki` erlauben.
3. `pappki` auswählen. Der Projektname muss genau `pappki` heißen, so wie in `wrangler.jsonc`.
4. Build command leer lassen. Deploy command ist `npx wrangler deploy`.
5. **Save and Deploy**. Danach ist die Seite unter `https://pappki.DEINNAME.workers.dev` erreichbar.

Jede Änderung auf GitHub geht ab jetzt automatisch online.

## 4. Verwaltung freischalten

1. In Cloudflare den Worker `pappki` öffnen, **Settings**, **Variables and Secrets**, **Add**.
2. Typ **Secret**, Name `ADMIN_KEY`, als Wert ein langes Passwort, **Deploy**.
3. `/verwaltung` an deine Adresse hängen und anmelden. Die Seite ist nirgends verlinkt und für Suchmaschinen gesperrt.

Oben siehst du live, wie viele Beantworter und Fragensteller gerade da sind, darunter Besuche, Fragen, Wartezeiten und Meldungen.

- **Beantworter** sind eingestempelt, warten also auf Fragen oder schreiben gerade eine Antwort.
- **Fragensteller** sind alle anderen mit Konto, die die Seite offen haben.
- **Besucher ohne Konto** haben die Seite offen, aber noch nichts gefragt oder beantwortet.

## 5. Eigene Domain

1. Domain kaufen, zum Beispiel bei netcup oder INWX. Cloudflare verkauft keine .de-Domains.
2. In Cloudflare **Domains**, **Onboard a domain**, Domain eingeben, Tarif **Free**.
3. Cloudflare zeigt zwei Nameserver. Trag sie beim Domain-Anbieter statt der alten ein. DNSSEC muss dort vorher aus sein. Das kann bis zu 24 Stunden dauern.
4. Worker `pappki`, **Settings**, **Domains & Routes**, **Add**, **Custom Domain**, Domain eingeben.
5. In `public/einstellungen.js` bei `adresse` die Domain eintragen, zum Beispiel `"https://pappki.de"`. Die workers.dev-Adresse leitet dann dorthin um.

## 6. Bei Google anmelden

1. https://search.google.com/search-console öffnen, **Domain** wählen, Domain eingeben.
2. Den TXT-Eintrag von Google in Cloudflare unter **DNS**, **Records** anlegen, dann **Verify**.
3. Unter **Sitemaps** `https://DEINE-DOMAIN/sitemap.xml` eintragen.
4. Oben die Startseite eingeben und **Request indexing** wählen.

## Auf dem eigenen Computer ausprobieren

Node.js ab Version 22.12 installieren, dann:

```bash
npm install
npm run dev
```

Die Seite läuft unter http://localhost:8787. Für die Verwaltung eine Datei `.dev.vars` mit `ADMIN_KEY="test"` anlegen.

## Aufbau

| Datei | Aufgabe |
| --- | --- |
| `public/einstellungen.js` | Name, Domain, Impressum, Funktionen, Preise |
| `public/fragen.js` | Zufalls- und Übungsfragen |
| `public/app.js`, `app.css`, `index.html` | Oberfläche |
| `public/malen.js`, `leinwand.js` | Malfenster mit Profi-Modus, Zeichenfläche mit Zoom, Stiftdruck und Ebenen |
| `public/paket.js`, `paket/` | Das Paket, in dem eine neue Antwort ankommt |
| `public/teilbild.js` | Bild zum Teilen für WhatsApp und Instagram |
| `src/lobby.js` | Vermittlung, Credits, Rangliste, Meldungen |
| `src/seiten.js` | Impressum, Datenschutz, Bedingungen, geteilte Seiten |
| `src/index.js` | Verteilt Aufrufe, Sitemap |

Die Texte zu Datenschutz und Bedingungen sind Vorlagen und keine Rechtsberatung. Lass sie vor dem öffentlichen Start prüfen. Schriften: Chivo und Shantell Sans, SIL Open Font License, siehe `public/fonts/LIZENZ.txt`.
