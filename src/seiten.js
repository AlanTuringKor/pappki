import { SEITE, BETREIBER as B, MINDESTALTER } from "../public/einstellungen.js";

const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const N = SEITE.name;
// Der Name als Schriftzug: „Papp“ gedruckt, „KI“ von Hand dazugeschrieben
export const schriftzug = e(N).replace(/KI$/, '<span class="hand">KI</span>');
const da = B.name && B.strasse && B.ort && B.email;
const anschrift = da ? `${e(B.name)}<br>${e(B.strasse)}<br>${e(B.ort)}<br>${e(B.land)}` : `<strong>Die Angaben zum Betreiber fehlen noch.</strong>`;
const mail = B.email ? `<a href="mailto:${e(B.email)}">${e(B.email)}</a>` : "<strong>E-Mail-Adresse fehlt noch</strong>";

const rahmen = (titel, inhalt, kopf = "", klasse = "") => `<!doctype html><html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${e(titel)}</title>${kopf}
<link rel="icon" href="/icons/klein.svg" type="image/svg+xml"><link rel="stylesheet" href="/app.css"></head>
<body class="seite ${klasse}"><header class="seitenkopf"><a href="/" class="marke" aria-label="${N}">${schriftzug}</a></header>
<main class="text">${inhalt}</main>
<footer class="seitenfuss"><a href="/impressum">Impressum</a><a href="/datenschutz">Datenschutz</a><a href="/nutzungsbedingungen">Nutzungsbedingungen</a></footer></body></html>`;

export const fehlt = () => rahmen("Nicht gefunden", `<h1>Diese Seite gibt es nicht</h1><p>Vielleicht wurde sie gelöscht. <a href="/">Zu ${N}</a></p>`);

export const impressum = () => rahmen(`Impressum – ${N}`, `<h1>Impressum</h1>
<h2>Angaben nach § 5 DDG</h2><p>${anschrift}</p>
<h2>Kontakt</h2><p>E-Mail: ${mail}</p>
<h2>Kontaktstelle nach Art. 11 und 12 DSA</h2><p>Behörden und Nutzer erreichen uns unter ${mail}, auf Deutsch oder Englisch.</p>
<h2>Rechtswidrige Inhalte melden</h2><p>In der App kannst du jede Frage und jede Antwort melden, bei Antworten im Chat unter „Mehr“. Geteilte Seiten haben den Knopf unten. Du kannst uns auch per E-Mail schreiben. Nenne dann bitte den Link und den Grund.</p>`);

export const datenschutz = () => rahmen(`Datenschutz – ${N}`, `<h1>Datenschutzerklärung</h1>
<h2>Verantwortlich</h2><p>${anschrift}<br>E-Mail: ${mail}</p>
<h2>Das Wichtigste zuerst</h2>
<p>Bei ${N} antworten andere Nutzer, die eine KI spielen. <strong>Was du schreibst, zeichnest oder aufnimmst, bekommt eine fremde Person.</strong> Gib deshalb nichts über dich preis. Wir fragen weder nach deinem Namen noch nach deiner E-Mail-Adresse, setzen keine Werbung ein und verfolgen dich nicht.</p>
<h2>Welche Daten wir verarbeiten</h2>
<ul>
<li><strong>Konto:</strong> eine zufällige Kennung, ein Prüfwert deines Übertragungscodes, dein freiwilliger Name, eine Nummer, die neben deinen Antworten und ohne Namen auch in der Rangliste steht, die Angabe „mindestens 18“, Credits, Punkte in der Rangliste, dein letzter Besuchstag und Einstellungen. Konten, die ein Jahr lang nicht genutzt werden, löschen wir.</li>
<li><strong>Fragen und Antworten:</strong> Wir speichern deine Frage, bis jemand sie beantwortet, höchstens 24 Stunden. In einem laufenden Chat gehören die letzte Frage und Antwort davor dazu, damit die nächste Person den Zusammenhang kennt. Die Antwort speichern wir, bis sie in deinem Browser angekommen ist, höchstens 7 Tage. Danach löschen wir beides. Bilder zum Teilen entstehen nur auf deinem Gerät.</li>
<li><strong>Nachfragen an dieselbe PappKI:</strong> Damit sie auch ankommen, wenn jemand gerade nicht da ist, speichern wir sie. Unbeantwortete löschen wir nach 7 Tagen, beantwortete nach 30 Tagen.</li>
<li><strong>Geteilte Seiten:</strong> Teilst du einen Austausch, speichern wir ihn. Jeder mit dem Link kann ihn sehen, bis du den Chat oder alle deine Daten löschst.</li>
<li><strong>Meldungen:</strong> Meldest du etwas, speichern wir den gemeldeten Inhalt, den Grund und die Kennungen der Beteiligten. Nach der Entscheidung löschen wir Bilder und Ton sofort, den Rest nach 180 Tagen.</li>
<li><strong>Technische Daten:</strong> Deine IP-Adresse wird für die Verbindung gebraucht. Gegen massenhaft neue Konten nutzen wir einen täglich wechselnden, gekürzten Prüfwert davon.</li>
<li><strong>Statistik:</strong> Wir zählen Besuche, Fragen und Antworten pro Tag, ohne Bezug zu Personen.</li>
</ul>
<h2>Was in deinem Browser liegt</h2>
<p>Dein Verlauf, deine Kennung und deine Einstellungen liegen im Speicher deines Browsers. Das ist für den Dienst unbedingt nötig (§ 25 Abs. 2 Nr. 2 TDDDG). Cookies zu Werbe- oder Analysezwecken gibt es nicht.</p>
<h2>Rechtsgrundlagen</h2>
<p>Konto, Vermittlung, Nachfragen und Teilen: Art. 6 Abs. 1 lit. b DSGVO. Meldungen, Sperren und Schutz vor Missbrauch: Art. 6 Abs. 1 lit. f DSGVO, unser Interesse ist ein sicherer Dienst, sowie lit. c, soweit uns das Gesetz dazu verpflichtet.</p>
<h2>Hosting</h2>
<p>Die Seite läuft bei Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, USA, als Auftragsverarbeiter. Datenbank und Vermittlung sind auf den Rechtsraum EU festgelegt. Weil Cloudflare ein weltweites Netz betreibt, können Verbindungsdaten auch in den USA verarbeitet werden. Grundlage dafür sind der Angemessenheitsbeschluss zum EU-US Data Privacy Framework und Standardvertragsklauseln.</p>
<h2>Deine Rechte</h2>
<p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. Unter „Einstellungen“ löschst du mit „Alle Daten löschen“ dein Konto sofort selbst. Für alles andere schreib uns. Weil wir deinen Namen nicht kennen, brauchen wir dafür deinen Übertragungscode. Du kannst dich außerdem bei einer Datenschutzbehörde beschweren.</p>
<h2>Alter</h2><p>Du musst mindestens ${MINDESTALTER} Jahre alt sein.</p>`);

export const bedingungen = () => rahmen(`Nutzungsbedingungen – ${N}`, `<h1>Nutzungsbedingungen</h1>
<h2>Was ${N} ist</h2>
<p>${N} ist eine Fake KI: Es sieht aus wie ein KI-Chat, aber die Antworten kommen von anderen Nutzern, die eine KI spielen. Das ist Unterhaltung. Verlass dich nicht auf Antworten, vor allem nicht bei Gesundheit, Recht oder Geld. Eine echte KI antwortet hier nicht. Fragen, die als „Übungsfrage“ gekennzeichnet sind, kommen von uns.</p>
<h2>Alter</h2>
<p>Du musst mindestens ${MINDESTALTER} Jahre alt sein. Bilder, Sprachnachrichten und Nachfragen an dieselbe PappKI sind ab 18. Wer beim Alter falsche Angaben macht, kann gesperrt werden.</p>
<h2>Verhaltensregeln</h2>
<ol>
<li>Keine Namen, Adressen, Schulen, Kontaktdaten oder Profile in sozialen Netzwerken nennen oder erfragen.</li>
<li>Keine Treffen verabreden und keine Kontakte austauschen.</li>
<li>Keine Beleidigungen, keine Diskriminierung, keine Drohungen, keine sexuellen Inhalte, keine Gewaltverherrlichung und nichts Strafbares.</li>
<li>Keine Bilder oder Aufnahmen von anderen Menschen.</li>
<li>Keine Texte oder Bilder einer echten KI als Antwort einfügen.</li>
<li>Nicht immer wieder dieselbe Antwort schicken.</li>
<li>Antworten nicht als Aussagen einer echten KI verbreiten.</li>
</ol>
<p>Verboten sind außerdem Programme, die automatisch antworten, das Manipulieren von Punkten oder Credits und alles, was den Dienst stört.</p>
<h2>Credits</h2>
<p>Credits sind Punkte innerhalb von ${N}. Sie haben keinen Geldwert und lassen sich nicht kaufen, auszahlen oder übertragen. Wir können ändern, wie viele man bekommt und braucht.</p>
<h2>Melden, sperren, widersprechen</h2>
<p>Gemeldete Inhalte sieht sich der Betreiber an und entscheidet selbst, nicht automatisch. Eine Ausnahme: Melden dich drei verschiedene Personen innerhalb von 24 Stunden, pausiert dein Konto automatisch für höchstens 24 Stunden, bis der Betreiber entschieden hat. Bei Verstößen können wir verwarnen, Inhalte löschen und Konten zeitweise oder dauerhaft sperren. Du erfährst den Grund unter „Mitteilungen“ und kannst dort Einspruch einlegen. Den prüft der Betreiber kostenlos.</p>
<h2>Deine Inhalte</h2>
<p>Deine Fragen, Antworten und Zeichnungen gehören dir. Du erlaubst uns, sie so weit zu speichern, weiterzugeben und anzuzeigen, wie es für den Dienst nötig ist. Teilt der Fragende einen Austausch, wird auch deine Antwort öffentlich, ohne deinen Namen und ohne deine Nummer.</p>
<h2>Verfügbarkeit</h2>
<p>${N} ist kostenlos. Wir versprechen nicht, dass der Dienst jederzeit läuft, und können Funktionen ändern oder einstellen.</p>
<h2>Recht</h2>
<p>Es gilt deutsches Recht. Wohnst du in einem anderen Land der EU oder in der Schweiz, behältst du den Schutz der zwingenden Verbrauchervorschriften dort.</p>`);

export function teilseite(d, basis) {
  const bild = d.modus === "draw", titel = d.frage.length > 90 ? d.frage.slice(0, 88) + "…" : d.frage;
  const og = `<meta name="description" content="Beantwortet von ${N}. Kann Fehler machen."><meta name="robots" content="noindex">
<meta property="og:title" content="${e(titel)}"><meta property="og:description" content="${e(bild ? `Gezeichnet von ${N}` : d.antwort.slice(0, 180))}">
<meta property="og:image" content="${e(basis)}${bild ? `/s/${d.id}/bild` : "/og.png"}"><meta property="og:type" content="article"><meta name="twitter:card" content="${bild ? "summary" : "summary_large_image"}">`;
  return rahmen(`${titel} – ${N}`, `<div class="geteilt"><div class="rahmen"><div class="blase">${e(d.frage)}</div>
<div class="antwort"><img class="gesicht" src="/icons/klein.svg" alt="" width="30" height="30"><div>${d.antwort ? `<p class="ki">${e(d.antwort)}</p>` : ""}${bild ? `<figure class="blatt"><img class="werk" src="/s/${d.id}/bild" alt="Zeichnung als Antwort auf die Frage"></figure>` : ""}</div></div></div>
<p class="klein">Diese Antwort ${bild ? "hat ein Mensch gezeichnet" : "hat ein Mensch geschrieben"}, der eine KI spielt. Sie stammt nicht von einer echten KI.</p>
<div class="einladung"><h2>Und was willst du wissen?</h2><a class="knopf voll gross" href="/">${N} fragen</a></div>
<details class="melden"><summary>Diese Seite melden</summary><form id="tm" data-id="${d.id}"><label>Grund<select name="grund"><option value="beleidigung">Beleidigung oder Belästigung</option><option value="hass">Hass oder Diskriminierung</option><option value="sexuell">Sexueller Inhalt</option><option value="gewalt">Gewalt oder Straftat</option><option value="daten">Persönliche Daten</option><option value="anderes">Etwas anderes</option></select></label>
<label>Beschreibung<textarea name="notiz" rows="3" maxlength="500"></textarea></label><button class="knopf">Melden</button><p role="status"></p></form></details></div><script src="/teilen.js" type="module"></script>`, og, "teil");
}

export const verwaltung = (bereit) => rahmen(`Verwaltung – ${N}`, bereit
  ? `<h1>Verwaltung</h1><form id="an"><label>Passwort<input type="password" name="k" autocomplete="current-password" required></label><button class="knopf voll">Öffnen</button><p role="status"></p></form><div id="v" hidden></div><script src="/verwaltung.js" type="module"></script>`
  : `<h1>Verwaltung</h1><p>Lege in Cloudflare zuerst das Passwort an: Worker „pappki“, „Settings“, „Variables and Secrets“, Typ „Secret“, Name <code>ADMIN_KEY</code>. Lade danach diese Seite neu.</p>`, "", "verw");
