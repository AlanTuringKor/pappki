import { SEITE, FUNKTIONEN, PREISE, STARTCREDITS, DENKZEIT, MINDESTALTER } from "./einstellungen.js";
import { FRAGEN } from "./fragen.js";
import { klingtNachKrise } from "./krise.js";
import { h, ikon, gesicht, auswahl, frage, toast, wann } from "./dom.js";
import { alle, lege, nimm, leere, merk, weiss } from "./speicher.js";
import { wav, audio, Mikro, klingel } from "./ton.js";
import { brett } from "./malen.js";
import { teilbild } from "./teilbild.js";
import { paket, paketWeg, vorladen } from "./paket.js";

const $ = (s) => document.querySelector(s), N = SEITE.name;
const MODI = { text: ["Text", "text"], image: ["Bild", "bild"], draw: ["Zeichnung", "stift"], voice: ["Stimme", "welle"] };
const AN = { text: true, image: FUNKTIONEN.bild, draw: FUNKTIONEN.zeichnung, voice: FUNKTIONEN.stimme };
const AB18 = ["image", "voice"];
const GRUENDE = [["beleidigung", "Beleidigung oder Belästigung"], ["hass", "Hass oder Diskriminierung"], ["sexuell", "Sexueller Inhalt"], ["gewalt", "Gewalt oder Straftat"], ["daten", "Persönliche Daten"], ["echteki", "Antwort einer echten KI kopiert"], ["spam", "Spam oder immer dieselbe Antwort"], ["anderes", "Etwas anderes"]];
const grundText = (g) => (GRUENDE.find((x) => x[0] === g) || ["", "Verstoß gegen die Regeln"])[1];
const cr = (n) => `${n} ${n === 1 ? "Credit" : "Credits"}`;
const DENKT = {
  text: ["Denkt nach", "Durchsucht das Gedächtnis", "Blättert im Wörterbuch", "Wiegt Quellen ab", "Formuliert es noch mal höflicher", "Tut sehr beschäftigt"],
  draw: ["Spitzt den Bleistift", "Mischt Farben", "Radiert noch mal", "Tritt einen Schritt zurück", "Setzt die Signatur"],
  image: ["Sucht das richtige Motiv", "Stellt scharf", "Rückt etwas zurecht"], voice: ["Räuspert sich", "Übt die Betonung", "Nimmt noch mal auf"],
};

document.querySelectorAll("[data-i]").forEach((e) => e.prepend(ikon(e.dataset.i)));
document.querySelectorAll("[data-m]").forEach((b) => { if (!AN[b.dataset.m]) b.hidden = true; });

// ---------- Zustand ----------

let ich = null, konto = weiss("konto", null), ws = null, versuch = 0, wartend = [], ersterGruss = true;
let bereit = false; // erst wahr, wenn der Server nach dem Verbinden seinen Stand geschickt hat ("offen")
let chats = [], chat = null, arbeit = [], ansicht = "chat";
let modus = "text", denk = 1, nachfrage = null, nfFeld = null; // nfFeld: Antwort auf eine Nachfrage, die gerade entsteht
let dienst = false, modi = weiss("modi", ["text"]).filter((m) => AN[m]), job = null, jobUhr = null, regelnOk = weiss("regeln", false);
if (!modi.length) modi = ["text"];
let ton = weiss("ton", true), installieren = null, briefe = null, sperren = null, rang = { p: "woche", m: "", d: null };
const unterwegs = new Map(); // cid -> { chat, e }

// ---------- Verbindung ----------

function verbinde() {
  if (ws && ws.readyState < 2) return;
  ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`); ws.binaryType = "arraybuffer";
  const w = ws;
  w.onopen = () => { roh({ t: "hallo", ...(konto || {}), neu: ersterGruss }); ersterGruss = false; $("#funk").hidden = true; };
  w.onmessage = (e) => { if (e.data === "pong") return; typeof e.data === "string" ? empfang(JSON.parse(e.data)) : empfangDatei(new Uint8Array(e.data)); };
  w.onclose = () => {
    if (ws !== w) return;
    bereit = false; if (job) jobEnde(null);
    versuch++; if (versuch > 1) $("#funk").hidden = false;
    setTimeout(verbinde, Math.min(15000, 600 * 2 ** Math.min(versuch, 5)) * (0.7 + Math.random() * 0.6));
  };
}
setInterval(() => { if (ws?.readyState === 1) ws.send("ping"); }, 40000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && (!ws || ws.readyState > 1)) verbinde(); });
const roh = (o) => { if (ws?.readyState === 1) ws.send(JSON.stringify(o)); };
function sende(o, datei) {
  if (!ich || !bereit || ws?.readyState !== 1) { wartend.push([o, datei]); return; }
  if (!datei) return roh(o);
  const k = new TextEncoder().encode(JSON.stringify(o)), b = new Uint8Array(5 + k.length + datei.length);
  b[0] = 1; new DataView(b.buffer).setUint32(1, k.length); b.set(k, 5); b.set(datei, 5 + k.length); ws.send(b);
}
function empfangDatei(b) {
  const n = new DataView(b.buffer).getUint32(1), k = JSON.parse(new TextDecoder().decode(b.subarray(5, 5 + n)));
  k.datei = b.slice(5 + n); empfang(k);
}

const EMPFANG = {
  gast(m) { versuch = 0; if (m.falsch) { konto = null; merk("konto"); offene().forEach(({ c, e }) => ueber(c, e, "weg")); } if (ich) { ich = null; kopf(); zeige(); } },
  konto(m) { konto = { uid: m.uid, key: m.key }; merk("konto", konto); navigator.storage?.persist?.().catch(() => {}); },
  ich(m) {
    versuch = 0; ich = m; kopf();
    if (ansicht === "einstellungen" || ansicht === "arbeit") if (!job && !document.activeElement?.matches?.(".feld")) zeige();
  },
  offen(m) {
    // Kommt nach jedem Verbinden. cid findet Fragen wieder, deren Bestätigung unterwegs verloren ging.
    for (const { c, e } of offene()) {
      if (e.qid?.[0] === "n") continue;
      const q = m.q.find(([id, , cid]) => (e.qid ? id === e.qid : e.cid && cid === e.cid));
      if (q) { if (!e.qid) { e.qid = q[0]; vorher(c, e).text = q[4]; } e.s = q[1]; e.dienst = q[3]; e.nr = q[5]; e.mehr = q[6]; if (e.s === "denkt") e.seit ??= Date.now(); sichere(c); }
      else if (e.qid || !wartend.some(([o]) => o.cid === e.cid)) ueber(c, e, e.qid && Date.now() - e.ab > 23 * 36e5 ? "keiner" : "weg");
    }
    bereit = true; const w = wartend; wartend = []; w.forEach(([o, d]) => sende(o, d));
    if (dienst) sende({ t: "dienst", an: true, modi });
    const nf = offene().filter(({ e }) => e.qid?.[0] === "n").map(({ e }) => e.qid.slice(1)); if (nf.length) sende({ t: "nf_hole", ids: nf });
    verlauf();
  },
  frage_ok(m) {
    const u = unterwegs.get(m.cid); if (!u) return; unterwegs.delete(m.cid);
    u.e.qid = m.qid; u.e.s = m.nachfrage ? "nachfrage" : "wartet"; u.f.text = m.text; u.e.ab = Date.now(); sichere(u.c); verlauf();
  },
  frage_nein(m) {
    const u = unterwegs.get(m.cid); if (!u) return; unterwegs.delete(m.cid);
    u.c.n = u.c.n.filter((x) => x !== u.f && x !== u.e); sichere(u.c);
    if (!$("#eingabe").value) { $("#eingabe").value = u.f.text; hoehe(); } verlauf(); neinSagen(m.c);
  },
  stand(m) {
    const f = finde(m.qid); if (!f) return;
    if (m.s === "wartet" || m.s === "denkt") { f.e.s = m.s; f.e.dienst = m.dienst; f.e.nr = m.nr; f.e.mehr = !!m.mehr; if (m.s !== "wartet" && !m.mehr) { f.e.seit = Date.now(); vorladen(); } }
    else ueber(f.c, f.e, m.s);
    verlauf();
  },
  antwort(m) {
    const f = finde(m.qid) || (m.cid && findeCid(m.cid)); if (!f) return;
    const da = () => m.qid[0] !== "n" && sende({ t: "erhalten", qid: m.qid }); // Erst dann löscht der Server seine Kopie
    if (f.e.s === "fertig") return da();
    f.e.qid = m.qid; Object.assign(f.e, { s: "fertig", text: m.text, sek: m.sek, tok: m.tok, name: m.name, nr: m.nr || f.e.nr, mime: m.mime, modus: m.modus, ts: Date.now() });
    if (m.datei) f.e.datei = m.datei;
    const offen = chat === f.c && ansicht === "chat";
    f.c.ts = Date.now(); if (!offen) f.c.neu = true; sichere(f.c).then(da); seite();
    if (offen) { if (!m.datei) f.e.tippt = true; verlauf(true); }
    else melde(f.c, f.e);
    if (document.hidden && ton) klingel("gut");
  },
  zurueck(m) { const s = new Set(m.q); for (const a of arbeit) if (s.has(a.id)) nimm("arbeit", a.id); arbeit = arbeit.filter((a) => !s.has(a.id)); if (ansicht === "arbeit" && !job) zeige(); },

  dienst(m) {
    if (m.an && !dienst && !(heute(schicht?.ab) && !schicht.bis && Date.now() - (schicht.da || 0) < 120000)) { schicht = { ab: Date.now(), n: heute(schicht?.ab) ? schicht.n : 0 }; frisch = "ab"; }
    if (!m.an && dienst && schicht) { schicht.bis = Date.now(); frisch = "bis"; }
    if (schicht) { schicht.da = Date.now(); merk("schicht", schicht); }
    dienst = m.an; kopf(); if (!dienst) { jobEnde(null); if (m.g === "schlaf") toast("Du hast zweimal nicht geantwortet. Deine Schicht ist beendet.", null, null, 8000); }
    if (ansicht === "arbeit") zeige();
  },
  job(m) {
    jobEnde(null); paketWeg(); job = { ...m, bis: Date.now() + m.sek * 1000 };
    if (ton) klingel();
    if (document.hidden) document.title = "Neue Frage!";
    if (ansicht === "arbeit") { zeige(); $("#v-seite").scrollTop = 0; } else {
      job.toast = toast("Neue Frage für dich.", "Öffnen", () => (location.hash = "#/arbeit"), m.sek * 1000);
      jobUhr = setInterval(() => job && Date.now() > job.bis && zeitUm(job), 1000); // jobSeite() stellt später ihre eigene Uhr
    }
  },
  mehrzeit(m) { if (job?.qid !== m.qid) return; job.bis += m.sek * 1000; job.sek += m.sek; job.mehr = true; toast(`${Math.round(m.sek / 60)} Minuten mehr.${job.uebung ? "" : " Die andere Person sieht, dass du dir Zeit nimmst."}`); },
  job_ende(m) {
    if (!job || job.qid !== m.qid) return;
    const T = { zeit: "Die Zeit ist um.", abgebrochen: "Die Frage wurde zurückgezogen.", echt: "Eine echte Frage ist da.", weg: "Der Fragende ist nicht mehr da.", keiner: null, gesperrt: null, gemeldet: null, pause: null };
    jobEnde(T[m.g]); if (ansicht === "arbeit") zeige();
  },
  bezahlt(m) {
    const j = job && job.qid === m.qid ? job : null;
    if (j && !m.uebung) { const a = { id: m.qid, ts: Date.now(), modus: j.modus, frage: j.text, text: m.text || "", tok: m.tok, datei: j.datei }; arbeit.unshift(a); lege("arbeit", a); arbeit.splice(100).forEach((x) => nimm("arbeit", x.id)); if (schicht) { schicht.n++; schicht.da = Date.now(); merk("schicht", schicht); } }
    if (!m.nachfrage) { jobEnde(null); if (ansicht === "arbeit") zeige(); }
    toast(m.uebung ? "Übung beendet." : "Gesendet. Du bekommst 1 Credit.");
    if (m.gratis) frage({ titel: "Eine Textfrage ist gratis", inhalt: [h("p", {}, "Zur Belohnung kannst du einmal ohne Credits fragen.")], knoepfe: [{ t: "Weiter antworten", w: 0 }, { t: "Gratis fragen", w: 1, voll: true }] }).then((w) => { if (w) { sende({ t: "dienst", an: false }); location.hash = "#/neu"; } });
  },
  bewertet(m) { const a = arbeit.find((x) => x.id === m.qid); if (a) { a.sterne = m.n; lege("arbeit", a); } toast(`Deine Antwort hat ${m.n} ${m.n === 1 ? "Stern" : "Sterne"} bekommen.`); if (ansicht === "arbeit" && !job) zeige(); },
  super_ok(m) { const f = finde(m.qid) || findeAlt(m.qid); if (f) { f.e.super = (f.e.super || 0) + 1; sichere(f.c); verlauf(); } toast("Super-Like geschickt."); },
  gemeldet() { toast("Danke. Der Betreiber sieht sich das an."); },
  gesperrt() { toast("Blockiert. Ihr begegnet euch nicht mehr."); },
  sperren(m) { sperren = m.l; if (ansicht === "einstellungen") zeige(); },
  geteilt(m) { teilDialog(location.origin + m.pfad, m.qid); },
  neu(m) {
    if (m.art === "nachfrage") { if (ton) klingel(); toast("Jemand hat eine Nachfrage an dich.", "Ansehen", () => (location.hash = "#/mitteilungen"), 8000); }
    if (m.art === "super") toast("Jemand schickt dir einen Super-Like.");
    if (m.art === "nachfrage_fertig") sende({ t: "nf_hole", ids: offene().filter(({ e }) => e.qid?.[0] === "n").map(({ e }) => e.qid.slice(1)) });
    if (ansicht === "mitteilungen") sende({ t: "post" });
  },
  post(m) { briefe = m.l; if (ansicht === "mitteilungen" && !document.querySelector(".nf-offen")) zeige(); },
  rang(m) { rang.d = m; if (ansicht === "rangliste") zeige(); },
  einspruch_ok() { toast("Dein Einspruch ist beim Betreiber."); sende({ t: "post" }); },
  geloescht() { konto = null; merk("konto"); ich = null; dienst = false; jobEnde(null); briefe = sperren = null; zeige(); },
  fehler(m) { neinSagen(m.c); if (job?.sendet) { job.sendet = false; job.feld?.sendet?.(false); zeige(); } if (nfFeld?.weg) nfFeld.wieder(); },
};
function empfang(m) { try { EMPFANG[m.t]?.(m); } catch (e) { console.error(m.t, e); } }

function neinSagen(c) {
  if (c === "credits") return keinGeld();
  if (c === "krise") return krise();
  if (c === "alter") return ab18();
  const T = {
    pause: "Dein Konto ist gerade pausiert. Mehr dazu steht unter Mitteilungen.", offen: "Du hast schon mehrere offene Fragen. Warte auf eine Antwort.", keinerr: "Diese PappKI nimmt keine Nachfragen an.", fort: "Diese Person ist nicht mehr dabei.",
    zuschnell: "Das ging zu schnell. Warte einen Moment.", zugross: "Die Datei ist zu groß.", datei: "Die Datei ließ sich nicht lesen. Versuch es mit einer anderen.", nick: "Dieser Name ist nicht erlaubt.", zuviele: "Von deinem Anschluss kamen zu viele neue Konten. Versuch es in einer Stunde noch mal.",
    beleg: "Dieser Austausch lässt sich nicht mehr zuordnen. Schreib dem Betreiber über das Impressum.", teilen: "Dieser Austausch lässt sich nicht teilen.", modus: "Diese Antwortart ist gerade ausgeschaltet.", intern: "Das hat nicht geklappt. Versuch es noch mal.", leer: "Schreib zuerst eine Frage.",
  };
  if (T[c]) toast(T[c].replace("PappKI", N), null, null, 6000);
}

// ---------- Dialoge ----------

async function willkommen() {
  if (ich) return true;
  const ok = h("input", { type: "checkbox", id: "alt" });
  const w = await frage({
    titel: `Willkommen bei ${N}`, inhalt: [
      h("p", {}, "Hier antwortet keine KI. Deine Frage geht an eine fremde Person, die so tut, als wäre sie eine. Genauso kannst du selbst die KI spielen."),
      STARTCREDITS > 0 && h("p", {}, `Zum Start bekommst du ${cr(STARTCREDITS)}, um alles einmal auszuprobieren.`),
      h("p", {}, "Schreib nichts Persönliches: keine Namen, Adressen oder Kontakte."),
      h("label", { class: "haken" }, ok, h("span", {}, `Ich bin mindestens ${MINDESTALTER} Jahre alt.`)),
      h("p", { class: "klein" }, "Mit „Starten“ stimmst du den ", h("a", { href: "/nutzungsbedingungen", target: "_blank" }, "Nutzungsbedingungen"), " zu. Wie wir mit Daten umgehen, steht in der ", h("a", { href: "/datenschutz", target: "_blank" }, "Datenschutzerklärung"), "."),
    ], knoepfe: [{ t: "Nicht jetzt", w: false }, { t: "Starten", w: true, voll: true, pruefe: () => { if (!ok.checked) { ok.focus(); toast("Bestätige zuerst dein Alter."); } return ok.checked; } }],
  });
  if (!w) return false;
  audio(); if (ws?.readyState !== 1) { toast("Keine Verbindung. Versuch es gleich noch mal."); return false; }
  roh({ t: "start" });
  for (let i = 0; i < 80 && !ich; i++) await new Promise((r) => setTimeout(r, 50));
  return !!ich;
}
async function ab18() {
  if (ich?.adult) return true;
  const w = await frage({ titel: "Bist du mindestens 18?", inhalt: [h("p", {}, "Bilder, Sprachnachrichten und Nachfragen an dieselbe Person sind nur für Erwachsene.")], knoepfe: [{ t: "Nein", w: false }, { t: "Ja, ich bin 18 oder älter", w: true, voll: true }] });
  if (w) { sende({ t: "setze", adult: true }); ich.adult = true; }
  return !!w;
}
async function keinGeld() {
  const w = await frage({ titel: "Jetzt bist du die KI", inhalt: [h("p", {}, "Dafür reichen deine Credits nicht. Beantworte Fragen von anderen, dann bekommst du für jede Antwort einen Credit.")], knoepfe: [{ t: "Später", w: false }, { t: "Fragen beantworten", w: true, voll: true }] });
  if (w) location.hash = "#/arbeit";
}
const krise = () => frage({
  titel: "Trägst du gerade etwas Schweres mit dir?", inhalt: [
    h("p", {}, "Deine Frage ist nicht rausgegangen. Hier würde eine fremde Person antworten, die nur eine KI spielt, und dafür ist das zu wichtig. Diese Menschen hören dir wirklich zu, kostenlos und anonym:"),
    h("ul", { class: "hilfe" },
      h("li", {}, "Deutschland: ", h("a", { href: "tel:116123" }, "116 123"), " TelefonSeelsorge, rund um die Uhr"),
      h("li", {}, "Deutschland, für Kinder und Jugendliche: ", h("a", { href: "tel:116111" }, "116 111"), " Nummer gegen Kummer, Mo bis Sa 14 bis 20 Uhr"),
      h("li", {}, "Österreich: ", h("a", { href: "tel:142" }, "142"), " Telefonseelsorge, ", h("a", { href: "tel:147" }, "147"), " Rat auf Draht"),
      h("li", {}, "Schweiz: ", h("a", { href: "tel:143" }, "143"), " Die Dargebotene Hand, ", h("a", { href: "tel:147" }, "147"), " Pro Juventute")),
    h("p", {}, "Wenn du oder jemand anderes in Gefahr ist, ruf ", h("a", { href: "tel:112" }, "112"), "."),
  ], knoepfe: [{ t: "Schließen", w: 1, voll: true }],
});
const REGELN = ["Nenne und erfrage keine Namen, Adressen, Schulen, Kontakte oder Profile.", "Verabrede keine Treffen und tausche keine Kontakte aus.", "Keine Beleidigungen, keine Diskriminierung, nichts Sexuelles, keine Gewalt.", "Schick keine Bilder oder Aufnahmen von anderen Menschen.", "Kopiere keine Antworten einer echten KI.", "Schick nicht immer wieder dieselbe Antwort.", "Gib Antworten von hier nicht als Aussagen einer echten KI aus."];
const regeln = (zustimmen) => frage({ titel: "Verhaltensregeln", inhalt: [h("ol", {}, REGELN.map((r) => h("li", {}, r)))], knoepfe: zustimmen ? [{ t: "Abbrechen", w: false }, { t: "Verstanden", w: true, voll: true }] : [{ t: "Schließen", w: true, voll: true }] });

async function melden(ziel) {
  let g = null; const notiz = h("textarea", { class: "feld", rows: 2, maxlength: 500, placeholder: "Was ist passiert? (freiwillig)" }), sp = h("input", { type: "checkbox", checked: true });
  const w = await frage({
    titel: "Warum meldest du das?", fokus: true, inhalt: [
      ...GRUENDE.filter(([k]) => ziel.seite !== "frage" || k !== "echteki").map(([k, t]) => h("label", { class: "haken" }, h("input", { type: "radio", name: "g", onchange: () => (g = k) }), h("span", {}, t))),
      notiz, h("label", { class: "haken" }, sp, h("span", {}, "Diese Person auch blockieren")),
      h("p", { class: "klein" }, "Der Betreiber sieht dafür die Frage und die Antwort."),
    ], knoepfe: [{ t: "Abbrechen", w: false }, { t: "Melden", w: true, voll: true, pruefe: () => { if (!g) toast("Wähle einen Grund."); return !!g; } }],
  });
  if (!w) return false;
  if (sp.checked && ziel.tok) sende({ t: "sperre", tok: ziel.tok });
  if (sp.checked && ziel.nf) sende({ t: "sperre", nf: ziel.nf });
  sende({ t: "melde", grund: g, notiz: notiz.value, tok: ziel.tok, qid: ziel.qid, nf: ziel.nf, frage: ziel.frage, antwort: ziel.antwort }, ziel.datei);
  if (sp.checked && !ziel.tok && !ziel.nf) sende({ t: "sperre", qid: ziel.qid });
  return true;
}
// Das Bild entsteht hier im Browser. Eine öffentliche Seite gibt es nur, wenn jemand ausdrücklich den Link will.
async function teilen(e, knopf) {
  const f = vorher(chat, e), hat = (o) => { try { return !!navigator.canShare?.(o); } catch { return false; } };
  knopf.disabled = true; let bild = null;
  try { bild = await teilbild({ frage: f.text, antwort: e.text || "", datei: e.datei, mime: e.mime, name: N, adresse: location.host }); } catch (x) { console.error("teilbild", x); }
  knopf.disabled = false;
  const link = () => sende({ t: "teile", tok: e.tok, frage: f.text, antwort: e.text }, e.datei);
  if (!bild) return toast("Das Bild ließ sich nicht erstellen.", "Link teilen", link, 8000);
  const datei = new File([bild], `${N.toLowerCase()}-antwort.png`, { type: "image/png" }), u = URL.createObjectURL(bild), kann = hat({ files: [datei] });
  const sichern = () => { h("a", { href: u, download: datei.name }).click(); };
  const schicken = () => { navigator.share({ files: [datei] }).catch((x) => { if (x.name !== "AbortError") toast("Das hat nicht geklappt. Speichere das Bild und schick es selbst."); }); };
  const w = await frage({
    titel: "Als Bild teilen", inhalt: [
      h("img", { class: "teilbild", src: u, alt: `Bild mit deiner Frage und der Antwort von ${N}` }),
      h("div", { class: "reihe" }, kann && h("button", { type: "button", class: "knopf", onclick: sichern }, "Bild speichern"), h("button", { type: "button", class: "knopf", onclick: (ev) => { ev.currentTarget.closest("dialog").dispatchEvent(new Event("cancel")); link(); } }, "Lieber einen Link")),
    ], knoepfe: [{ t: "Schließen", w: 0 }, { t: kann ? "Teilen" : "Bild speichern", w: 1, voll: true, pruefe: () => { kann ? schicken() : sichern(); return false; } }],
  });
  setTimeout(() => URL.revokeObjectURL(u), 60000); return w;
}
function teilDialog(url, qid) {
  const f = finde(qid) || findeAlt(qid), text = f ? vorher(f.c, f.e)?.text || "" : "", t = `„${text.slice(0, 120)}“ – ${N} hat geantwortet:`;
  frage({
    titel: "Link teilen", inhalt: [h("p", {}, "Jeder mit diesem Link sieht die Frage und die Antwort. Löschst du den Chat, verschwindet auch die Seite."), h("p", { class: "code" }, url),
      h("div", { class: "reihe" }, h("a", { class: "knopf", target: "_blank", rel: "noopener", href: `https://wa.me/?text=${encodeURIComponent(t + " " + url)}` }, "WhatsApp"), h("a", { class: "knopf", target: "_blank", rel: "noopener", href: `https://x.com/intent/post?text=${encodeURIComponent(t)}&url=${encodeURIComponent(url)}` }, "X"),
        h("button", { type: "button", class: "knopf", onclick: (e) => kopiere(url, e.currentTarget) }, ikon("kopie"), "Link kopieren"))],
    knoepfe: [{ t: "Schließen", w: 1, voll: true }],
  });
}
async function kopiere(t, k) { try { await navigator.clipboard.writeText(t); toast("Kopiert."); } catch { toast("Kopieren ging nicht. Markiere den Text und kopiere ihn selbst."); } }

// ---------- Neue Antwort, während man woanders ist ----------

let neue = [], sammelt = 0;
const sichtbar = () => new Promise((ok) => { if (!document.hidden) return ok(); const f = () => { if (document.hidden) return; document.removeEventListener("visibilitychange", f); ok(); }; document.addEventListener("visibilitychange", f); });
// Nicht dazwischenfunken, wenn die Uhr läuft, ein Dialog offen ist oder jemand gerade schreibt. Dann reicht ein kleiner Hinweis.
const beschaeftigt = () => !!job || !!document.querySelector(".profi") || !!document.querySelector("dialog[open]:not(.fliegt)") || !!(document.activeElement?.matches("textarea,input:not([type=checkbox])") && document.activeElement.value);
function melde(c, e) {
  neue.push({ c, e }); clearTimeout(sammelt);
  sammelt = setTimeout(async () => { // Nach dem Verbinden können mehrere auf einmal kommen. Es gibt trotzdem nur ein Paket.
    await sichtbar(); const da = await vorladen(), l = neue.filter((x) => x.c.neu && chats.includes(x.c)); neue = []; if (!l.length) return;
    const { c, e } = l.at(-1), wer = e.nr ? `Nr. ${e.nr}` : N;
    if (!da || beschaeftigt()) return toast(`${wer} hat geantwortet.`, "Ansehen", () => oeffne(c));
    const inhalt = { image: "Ein Bild ist für dich angekommen.", draw: "Jemand hat dir etwas gezeichnet.", voice: "Eine Sprachnachricht ist für dich angekommen." }[e.modus] || e.text;
    const deckel = l.length > 1 ? `Und noch ${l.length - 1} ${l.length === 2 ? "Antwort" : "Antworten"}.` : !e.sek ? "Wie gewünscht." : e.sek <= 10 ? "Ging ganz schnell." : e.sek <= 45 ? "War gar nicht so leicht." : "Hat etwas gedauert.";
    const da2 = (s) => [...document.querySelectorAll(s)].find((x) => { const r = x.getBoundingClientRect(); return r.width && r.right > 0 && r.left < innerWidth && getComputedStyle(x).visibility === "visible"; });
    if (await paket({ von: wer, frage: vorher(c, e)?.text || "", text: inhalt, deckel, ziel: () => da2(`#chats a[href="#/chat/${c.id}"]`) || da2(`#eingang a[href="#/chat/${c.id}"]`) || da2("#menue") })) oeffne(c);
  }, 250);
}

// ---------- Chats ----------

const sichere = (c) => { const k = { ...c, n: c.n.map(({ tippt, dienst, ...e }) => e) }; return lege("chats", k); };
const finde = (qid) => { for (const c of chats) for (const e of c.n) if (e.r === "k" && e.qid === qid) return { c, e }; return null; };
const findeCid = (cid) => { for (const c of chats) for (const e of c.n) if (e.r === "k" && e.cid === cid) return { c, e }; return null; };
const findeAlt = (qid) => finde(qid) || finde("n" + qid);
const offene = () => chats.flatMap((c) => c.n.filter((e) => e.r === "k" && ["neu", "wartet", "denkt", "nachfrage"].includes(e.s)).map((e) => ({ c, e })));
const vorher = (c, e) => c.n[c.n.indexOf(e) - 1];
function ueber(c, e, s) { e.s = s; sichere(c); }

// Auf der Startseite: neue Antworten und Fragen, die noch warten. Am Handy ist die Leiste mit den Chats ja zu.
function eingang() {
  const box = $("#eingang"), neu = chats.filter((c) => c.neu), warten = offene().filter(({ e }) => e.s !== "neu");
  const zeile = (c, kl, ...x) => h("a", { class: kl, href: "#/chat/" + c.id }, ...x);
  box.replaceChildren(...neu.slice(0, 3).map((c) => zeile(c, "neu", gesicht(30, c.n.findLast((e) => e.nr)?.nr), h("span", {}, h("strong", {}, "Neue Antwort"), h("span", {}, c.titel)), h("span", { class: "knopf voll" }, "Ansehen"))),
    ...(warten.length ? [zeile(warten.at(-1).c, "wartet", warten.length === 1 ? "Eine Frage wartet noch auf eine Antwort" : `${warten.length} Fragen warten noch auf eine Antwort`)] : []));
  box.hidden = !box.childNodes.length; $("#menue").classList.toggle("neu", neu.length > 0);
}
function seite() {
  eingang();
  const box = $("#chats"); box.replaceChildren();
  if (!chats.length) return;
  chats.sort((a, b) => b.ts - a.ts);
  box.append(h("h2", {}, "Chats"));
  for (const c of chats.slice(0, 200)) box.append(h("div", { class: "chat" + (c === chat && ansicht === "chat" ? " an" : "") },
    h("a", { href: "#/chat/" + c.id }, c.titel), c.neu && h("span", { class: "punkt", role: "img", "aria-label": "Neue Antwort" }), h("button", { "aria-label": `Chat „${c.titel}“ löschen`, title: "Löschen", onclick: () => loescheChat(c) }, ikon("muell"))));
}
function oeffne(c) { location.hash = "#/chat/" + c.id; if (ansicht === "chat" && chat === c) verlauf(true); }
async function loescheChat(c) {
  if (!(await frage({ titel: "Chat löschen?", inhalt: [h("p", {}, "Geteilte Seiten daraus verschwinden auch. Antworten der letzten 24 Stunden werden außerdem bei der anderen Person gelöscht.")], knoepfe: [{ t: "Behalten", w: false }, { t: "Löschen", w: true, voll: true }] }))) return;
  c.n.forEach((e) => { if (e.r === "k" && ["neu", "wartet", "denkt"].includes(e.s) && e.qid) sende({ t: "abbruch", qid: e.qid }); });
  const tok = c.n.map((e) => e.tok).filter(Boolean); if (tok.length) sende({ t: "loesche", tok });
  chats = chats.filter((x) => x !== c); nimm("chats", c.id); if (chat === c) { chat = null; location.hash = "#/neu"; zeige(); } else seite();
}

// ---------- Eingabe ----------

const ein = $("#eingabe");
const preis = () => PREISE[modus] + (nachfrage ? 0 : DENKZEIT[denk].plus);
const gratis = () => modus === "text" && !nachfrage && !DENKZEIT[denk].plus && (!ich || ich.gratis);
function hoehe() { ein.style.height = "auto"; ein.style.height = Math.min(ein.scrollHeight, innerHeight * 0.38) + "px"; $("#senden").disabled = !ein.value.trim(); }
function werkzeuge() {
  document.querySelectorAll("[data-m]").forEach((b) => {
    const m = b.dataset.m, an = m === modus; b.classList.toggle("an", an); b.setAttribute("aria-pressed", an); b.querySelector("span")?.remove(); if (an) b.append(h("span", {}, MODI[m][0]));
    b.hidden = !AN[m];
  });
  $("#w-denk span").textContent = DENKZEIT[denk].name; $("#w-denk").classList.toggle("an", denk !== 1); $("#w-denk").hidden = !!nachfrage; $("#w-zufall").hidden = !!nachfrage;
  ein.placeholder = nachfrage ? "Deine Nachfrage" : { text: "Frag irgendwas", image: "Was soll auf dem Bild sein?", draw: "Was soll gezeichnet werden?", voice: "Was willst du hören?" }[modus];
  const z = $("#hinweiszeile"); z.replaceChildren();
  const kosten = gratis() ? "" : preis() > 1 ? cr(preis()) : "";
  if (nachfrage) z.append(h("span", {}, `Nachfrage an dieselbe ${N}, ${cr(preis())}`), h("button", { type: "button", onclick: () => { nachfrage = null; modus = "text"; werkzeuge(); } }, "Abbrechen"));
  else if (kosten) z.append(h("span", {}, modus === "text" ? `Kostet ${kosten}` : `${MODI[modus][0]} für ${kosten}`));
  z.hidden = !z.childNodes.length; $("#eingabe-form").classList.toggle("anderswo", modus !== "text"); hoehe();
}
document.querySelectorAll("[data-m]").forEach((b) => b.addEventListener("click", () => { modus = modus === b.dataset.m ? "text" : b.dataset.m; werkzeuge(); ein.focus(); }));
ein.addEventListener("input", hoehe);
ein.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer:fine)").matches) { e.preventDefault(); $("#eingabe-form").requestSubmit(); } });
$("#eingabe-form").addEventListener("submit", (e) => { e.preventDefault(); stelle(ein.value); });
// Der Würfel füllt nur das Feld. Abschicken entscheidet man selbst, sonst wäre die Gratisfrage aus Versehen weg.
let wurf = "";
$("#w-zufall").addEventListener("click", () => {
  const vorhin = ein.value, eigen = vorhin.trim() && vorhin !== wurf, l = FRAGEN[modus].filter((t) => t !== vorhin);
  ein.value = wurf = l[Math.floor(Math.random() * l.length)]; ein.dispatchEvent(new Event("input"));
  if (matchMedia("(pointer:fine)").matches) ein.focus();
  if (eigen) toast("Dein Text wurde ersetzt.", "Rückgängig", () => { ein.value = vorhin; ein.dispatchEvent(new Event("input")); }, 8000);
});
$("#w-denk").addEventListener("click", (e) => auswahl(e.currentTarget, "Denkzeit", DENKZEIT.map((d, i) => ({ t: d.name, an: i === denk, zusatz: `${modus === "draw" ? d.zeichnen : d.sek} Sekunden${d.plus ? `, +${cr(d.plus)}` : ""}`, f: () => { denk = i; werkzeuge(); } }))));

async function stelle(text) {
  text = (text || "").trim();
  if (!text) return;
  if (klingtNachKrise(text)) return krise();
  if (!(await willkommen())) return;
  if (ich.pause) return neinSagen("pause");
  if ((AB18.includes(modus) || nachfrage) && !(await ab18())) return;
  if (!(gratis() && ich.gratis) && ich.credits < preis()) { if (ein.value.trim() !== text) { ein.value = text; hoehe(); } return keinGeld(); }
  if (!chat) { chat = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), titel: text.slice(0, 60), ts: Date.now(), n: [] }; chats.push(chat); history.replaceState(null, "", "#/chat/" + chat.id); }
  const letzte = [...chat.n].reverse().find((e) => e.r === "k" && e.s === "fertig" && MODI[e.modus]), lf = letzte && vorher(chat, letzte);
  const vor = nachfrage ? { f: nachfrage.f, a: nachfrage.a } : letzte ? { f: lf?.text || "", a: letzte.modus === "text" ? letzte.text : `(${MODI[letzte.modus][0]})` } : null;
  const cid = Math.random().toString(36).slice(2), f = { r: "u", text, modus, nf: !!nachfrage }, e = { r: "k", modus, s: "neu", ab: Date.now(), cid };
  if (nachfrage?.nr) e.nr = nachfrage.nr;
  chat.n.push(f, e); chat.ts = Date.now(); sichere(chat); unterwegs.set(cid, { c: chat, f, e });
  sende(nachfrage ? { t: "nachfrage", cid, tok: nachfrage.tok, modus, text, vor } : { t: "frage", cid, modus, denk, text, vor });
  if (ein.value.trim() === text || nachfrage) ein.value = "";
  nachfrage = null; if (modus !== "text") modus = "text"; werkzeuge(); zeige(); verlauf(true);
}

// Drei Fragen zum Antippen. Auch sie füllen nur das Feld.
function vorschlaege() {
  const l = FRAGEN.text.filter((t) => t.length <= 44).sort(() => Math.random() - 0.5).slice(0, 3);
  $("#vorschlaege").replaceChildren(...l.map((t) => h("button", { type: "button", onclick: () => { modus = "text"; werkzeuge(); ein.value = wurf = t; ein.dispatchEvent(new Event("input")); ein.focus(); } }, t)));
}
$("#mehr").addEventListener("click", () => $("#ueber").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }));

// ---------- Gespräch zeigen ----------
// Den Anruf gibt es nicht mehr. Alte Einträge mit modus "call" bleiben im Verlauf lesbar und lassen sich weiter melden.

const urls = new WeakMap();
const url = (e) => { if (!urls.has(e)) urls.set(e, URL.createObjectURL(e.modus === "voice" ? wav(e.datei) : new Blob([e.datei], { type: e.mime || "image/png" }))); return urls.get(e); };
const VORBEI = { keiner: "Leider hatte niemand Zeit. Es hat dich nichts gekostet.", abgebrochen: "Abgebrochen. Es hat dich nichts gekostet.", weg: "Die Verbindung war weg, und die Frage ging dabei verloren. Es hat dich nichts gekostet.", abgelehnt: "Die Nachfrage wurde nicht beantwortet. Du hast deine Credits zurück." };

function medium(e) {
  if (e.modus === "image" && !e.offen) return h("div", { class: "verdeckt" }, h("span", {}, "Eine fremde Person hat dir ein Bild geschickt."), h("button", { class: "knopf", onclick: () => { e.offen = true; chat ? verlauf() : 0; if (ansicht !== "chat") zeige(); } }, "Bild anzeigen"));
  if (e.modus === "voice") return h("audio", { controls: true, src: url(e), preload: "metadata" });
  return h("figure", { class: "blatt" }, h("img", { class: "werk", width: e.modus === "draw" ? 1000 : null, height: e.modus === "draw" ? 1000 : null, src: url(e), alt: e.modus === "draw" ? "Zeichnung als Antwort" : "Bild als Antwort" }));
}
function blase(f) {
  const w = f.nf ? "Nachfrage" : f.modus !== "text" ? { image: "Bild", draw: "Zeichnung", voice: "Sprachnachricht", call: "Anruf" }[f.modus] : null;
  return h("div", { class: "blase" }, w && h("div", { class: "wunsch" }, f.nf ? ikon("wieder") : MODI[f.modus] && ikon(MODI[f.modus][1]), w), f.text || "Einfach so");
}
function aktionen(e) {
  const teilbar = ["text", "draw"].includes(e.modus), letzte = chat.n.findLast((x) => x.s === "fertig") === e; // Unter der neuesten Antwort steht "Teilen" ausgeschrieben
  const f = vorher(chat, e), st = h("div", { class: "sterne", role: "group", "aria-label": "Bewerten" }, [1, 2, 3, 4, 5].map((n) => h("button", { class: e.sterne >= n ? "voll" : "", disabled: !!e.sterne, "aria-label": `${n} ${n === 1 ? "Stern" : "Sterne"}`, title: e.sterne ? "" : `${n} von 5`, onclick: () => { e.sterne = n; sende({ t: "sterne", tok: e.tok, n }); sichere(chat); verlauf(); } }, ikon("stern"))));
  const k = (i, t, on, c = "") => h("button", { class: "ikon " + c, title: t, "aria-label": t, onclick: on }, ikon(i));
  const mehr = [
    e.modus !== "call" && { i: "wieder", t: "Dieselbe Person noch mal fragen", f: async () => { if (!(await ab18())) return; nachfrage = { tok: e.tok, nr: e.nr, f: f.text, a: e.modus === "text" ? e.text : `(${MODI[e.modus][0]})` }; modus = e.modus; werkzeuge(); ein.focus(); } },
    { i: "flagge", t: "Melden", f: () => melden({ tok: e.tok, seite: "antwort", frage: f.text, antwort: e.text || "", datei: e.datei }) },
    { i: "sperre", t: "Blockieren", f: async () => { if (await frage({ titel: "Diese Person blockieren?", inhalt: [h("p", {}, "Ihr bekommt dann keine Fragen und Antworten mehr voneinander. In den Einstellungen kannst du das zurücknehmen.")], knoepfe: [{ t: "Abbrechen", w: false }, { t: "Blockieren", w: true, voll: true }] })) sende({ t: "sperre", tok: e.tok }); } },
  ].filter(Boolean);
  return h("div", { class: "aktionen" }, st, k("herz", "Super-Like", () => superLike(e), e.super ? "hat" : ""),
    teilbar && h("button", { class: "ikon teilen" + (letzte ? " lang" : ""), title: "Als Bild teilen", "aria-label": "Als Bild teilen", onclick: (ev) => teilen(e, ev.currentTarget) }, ikon("teilen"), letzte && "Teilen"),
    h("button", { class: "ikon", title: "Mehr", "aria-label": "Mehr", "aria-haspopup": "menu", "aria-expanded": false, onclick: (ev) => auswahl(ev.currentTarget, "Mehr", mehr) }, ikon("mehr")));
}
async function superLike(e) {
  if (ich.credits < 1) return keinGeld();
  if (await frage({ titel: "Super-Like schicken?", inhalt: [h("p", {}, "Das kostet dich 1 Credit und bringt der anderen Person 3 Punkte in der Rangliste.")], knoepfe: [{ t: "Abbrechen", w: false }, { t: "Schicken", w: true, voll: true }] })) sende({ t: "super", tok: e.tok });
}
function karte(e) {
  const arbeitet = ["neu", "wartet", "denkt"].includes(e.s), k = h("div"), wer = (...x) => k.append(h("p", { class: "wer" }, e.nr ? h("b", {}, `Nr. ${e.nr}`) : null, ...x));
  if (arbeitet) {
    wer(h("span", { "data-lauf": e.qid || "" }, laufText(e)));
    if (e.s === "wartet" && e.dienst !== undefined) k.append(h("p", { class: "klein" }, (e.dienst ? "" : "Gerade ist niemand im Dienst. ") + "Deine Frage bleibt 24 Stunden offen. Du kannst die Seite schließen, die Antwort findest du später hier."));
    if (e.s === "wartet" && e.dienst === 0) k.append(h("button", { class: "leicht", onclick: () => (location.hash = "#/arbeit") }, "Solange selbst die KI sein"));
    if (e.qid) k.append(h("button", { class: "leicht", onclick: () => sende({ t: "abbruch", qid: e.qid }) }, "Abbrechen"));
  } else if (e.s === "nachfrage") wer(e.nr ? "hat deine Nachfrage bekommen. Die Antwort erscheint hier, sobald die Person Zeit hat." : "Die Nachfrage liegt bereit. Die Antwort erscheint hier, sobald die Person Zeit hat.");
  else if (e.s === "fertig") {
    if (e.modus === "call") wer(`Gespräch beendet nach ${Math.floor(e.sek / 60)}:${String(e.sek % 60).padStart(2, "0")} Minuten`);
    else {
      const sek = e.sek && `${e.sek} ${e.sek === 1 ? "Sekunde" : "Sekunden"} nachgedacht`;
      wer(sek ? (e.nr ? "hat " : "") + sek : e.nr ? "hat geantwortet" : "Antwort");
      if (e.datei) k.append(medium(e));
      if (e.text) { const p = h("p", { class: "ki" }); k.append(p); e.tippt ? tippe(p, e) : (p.textContent = e.text); }
    }
    if (e.tok && !e.tippt) k.append(aktionen(e));
  } else wer(e.grund || VORBEI[e.s] || "Keine Antwort.");
  return h("div", { class: "antwort" }, gesicht(30, e.nr, arbeitet), k);
}
function laufText(e) {
  if (e.s !== "denkt") return e.dienst === 0 ? `Wartet auf eine freie ${N}` : `Sucht eine freie ${N}`;
  const s = Math.max(0, Math.round((Date.now() - (e.seit || e.ab)) / 1000)), l = DENKT[e.modus] || DENKT.text, t = l[Math.floor(s / 7) % l.length];
  if (e.mehr && e.nr) return `nimmt sich mehr Zeit für deine Zeichnung … ${s} s`;
  return `${e.nr ? t[0].toLowerCase() + t.slice(1) : t} … ${s} s`;
}
setInterval(() => { document.querySelectorAll("[data-lauf]").forEach((p) => { const f = finde(p.dataset.lauf); if (f) p.textContent = laufText(f.e); }); }, 1000);
function tippe(p, e) {
  const w = e.text.split(/(\s+)/), ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches; let i = 0; const takt = Math.max(16, Math.min(55, 2600 / w.length));
  const t = setInterval(() => { p.textContent = w.slice(0, (i += 2)).join(""); if (untenDran()) runter(); if (ruhig || i >= w.length || !p.isConnected) { clearInterval(t); e.tippt = false; p.textContent = e.text; verlauf(); } }, takt);
}
const rolle = $("#rolle"), untenDran = () => rolle.scrollHeight - rolle.scrollTop - rolle.clientHeight < 140, runter = () => (rolle.scrollTop = rolle.scrollHeight);
function verlauf(ganz) {
  if (ansicht !== "chat") return;
  if (!chat) eingang();
  if (!ganz && chat?.n.some((e) => e.tippt) && document.querySelector(".ki")) return;
  const dran = ganz || untenDran();
  $("#verlauf").replaceChildren(...(chat ? chat.n.map((e) => (e.r === "u" ? blase(e) : karte(e))) : []));
  if (chat && dran) runter();
}

// ---------- Dienst ----------

function jobEnde(t) {
  clearInterval(jobUhr); if (!job) return;
  job.toast?.remove(); job.abbau?.();
  job = null; document.title = TITEL; if (t) toast(t);
}
// Antwortfeld je nach Modus. Liefert { el, hole(), abbau() }. zumMalen: Wunsch, Senden und Uhr für das Malfenster
function antwortfeld(m, bereitCb, zumMalen) {
  if (m === "text") { const t = h("textarea", { class: "antwortfeld", maxlength: 2000, placeholder: "Antworte wie eine KI", "aria-label": "Deine Antwort" }); t.addEventListener("input", () => bereitCb(!!t.value.trim())); return { el: t, fokus: () => t.focus(), hole: async () => ({ o: { text: t.value.trim() } }) }; }
  if (m === "draw") { const b = brett({ ...zumMalen, geaendert: bereitCb }); return { el: b, takt: b.takt, sendet: b.sendet, abschliessen: b.abschliessen, abbau: b.abbau, hole: async () => { const { d, jpg } = await b.datei(); return { o: { text: "", jpg }, d }; } }; }
  if (m === "image") {
    let d = null; const v = h("div"), i = h("input", { type: "file", accept: "image/*", hidden: true });
    i.addEventListener("change", async () => { if (!i.files[0]) return; try { d = await kleiner(i.files[0]); v.replaceChildren(h("img", { class: "vorschau", alt: "Vorschau", src: URL.createObjectURL(new Blob([d], { type: "image/jpeg" })) })); bereitCb(true); } catch { neinSagen("datei"); } i.value = ""; });
    return { el: h("div", { class: "brett" }, v, h("div", { class: "reihe" }, h("button", { type: "button", class: "knopf", onclick: () => i.click() }, ikon("bild"), "Bild auswählen")), h("p", { class: "klein", style: "margin:0" }, "Keine Bilder, auf denen andere Menschen zu sehen sind. Standortdaten entfernen wir automatisch."), i), hole: async () => ({ o: { text: "" }, d }) };
  }
  let mk = null, teile = [], d = null, uhr = 0; const st = h("span", { class: "klein" }, "Höchstens 30 Sekunden"), v = h("div"), b = h("button", { type: "button", class: "knopf" }, ikon("mikro"), "Aufnehmen");
  const halt = () => { if (!mk) return; mk.aus(); mk = null; clearInterval(uhr); b.replaceChildren(ikon("mikro"), "Neu aufnehmen"); st.textContent = ""; const n = teile.reduce((s, x) => s + x.length, 0); if (n < 4000) { st.textContent = "Das war zu kurz."; return; } d = new Uint8Array(n); let o = 0; teile.forEach((x) => { d.set(x, o); o += x.length; }); v.replaceChildren(h("audio", { controls: true, src: URL.createObjectURL(wav(d)) })); bereitCb(true); };
  b.addEventListener("click", async () => {
    if (mk) return halt();
    teile = []; d = null; v.replaceChildren(); bereitCb(false); const k = new Mikro();
    try { await k.an((x) => { teile.push(x); if (teile.length >= 150) halt(); }); } catch { return toast("Das Mikrofon ist nicht freigegeben. Erlaube es in den Einstellungen deines Browsers.", null, null, 7000); }
    mk = k; const ab = Date.now(); b.replaceChildren(ikon("stopp"), "Fertig"); uhr = setInterval(() => { st.textContent = `Nimmt auf, ${Math.max(0, 30 - Math.floor((Date.now() - ab) / 1000))} Sekunden übrig`; }, 250);
  });
  return { el: h("div", { class: "brett" }, v, h("div", { class: "reihe" }, b, st)), hole: async () => ({ o: { text: "" }, d }), abbau: () => { mk?.aus(); clearInterval(uhr); } };
}
async function kleiner(datei) {
  const b = await createImageBitmap(datei); let g = 1400, q = 0.85;
  for (let i = 0; i < 7; i++) {
    const f = Math.min(1, g / Math.max(b.width, b.height)), c = h("canvas", { width: Math.round(b.width * f), height: Math.round(b.height * f) }); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    const o = await new Promise((r) => c.toBlob(r, "image/jpeg", q)); if (o.size < 700000) return new Uint8Array(await o.arrayBuffer()); g *= 0.8; q -= 0.06;
  }
  throw new Error("zu groß");
}
const vorigesBild = (v) => v && (v.f || v.a) && h("div", { class: "vorher", title: "Ganz anzeigen", onclick: (e) => e.currentTarget.classList.toggle("ganz") }, v.f && h("div", {}, "Davor gefragt: " + v.f), v.a && h("div", {}, "Davor geantwortet: " + v.a));

function jobSeite() {
  const j = job, kurz = j.modus === "text", s = h("div", { class: "spalte auftrag" + (j.modus === "draw" ? " malt" : "") });
  const sb = h("button", { class: kurz ? "rund" : "knopf voll", id: "jobsenden", "aria-label": kurz ? "Antwort senden" : null }, kurz ? ikon("hoch") : j.sendet ? "Sendet …" : "Senden");
  j.schicke ??= async () => { if (j.sendet || !j.kann) return; j.sendet = true; const b = $("#jobsenden"); if (b) { b.disabled = true; if (!kurz) b.textContent = "Sendet …"; } j.feld.sendet?.(true); const r = await j.feld.hole().catch(() => null); if (job !== j) return; if (!r) { j.sendet = false; j.feld.sendet?.(false); neinSagen("datei"); return zeige(); } j.datei = r.d; sende({ t: "antwort", qid: j.qid, ...r.o }, r.d); };
  j.feld ??= antwortfeld(j.modus, (ok) => { j.kann = ok; const b = $("#jobsenden"); if (b) b.disabled = !ok || j.sendet; }, { frage: j.text, schicken: () => j.schicke(), mehrzeit: () => { j.bittet = Date.now(); sende({ t: "mehrzeit", qid: j.qid }); } }); j.abbau = j.feld.abbau; sb.disabled = !j.kann || j.sendet;
  sb.addEventListener("click", () => j.schicke());
  const knoepfe = [h("button", { class: "wz", onclick: () => { sende({ t: "skip", qid: j.qid }); jobEnde(null); zeige(); } }, "Überspringen"), !j.uebung && h("button", { class: "wz", onclick: async () => { const q = j.qid; if (await melden({ qid: q, seite: "frage" })) { jobEnde(null); zeige(); } } }, "Melden"), sb];
  const kopf = [h("p", { class: "anweisung" }, j.uebung ? "Übungsfrage von uns, gerade fragt niemand. Unter 3 Credits gibt es trotzdem einen." : { text: "Jemand fragt dich", draw: "Jemand wünscht sich eine Zeichnung", image: "Jemand wünscht sich ein Bild", voice: "Jemand wünscht sich eine Sprachnachricht" }[j.modus]),
    vorigesBild(j.vor) || "", h("h1", { class: "frage" }, j.text), uhr(j)];
  s.append(...(j.modus === "draw" ? [h("div", { class: "malkopf" }, kopf)] : kopf),
    ...(kurz ? [h("div", { class: "kasten" }, j.feld.el, h("div", { class: "werkzeuge" }, knoepfe))] : [j.feld.el, h("div", { class: "unten" }, knoepfe)]),
    h("p", { class: "klein feierabend" }, j.uebung ? "" : "Für diese Antwort bekommst du 1 Credit. ", h("button", { class: "leicht", onclick: () => sende({ t: "dienst", an: false }) }, "Feierabend machen")));
  s.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) sb.click(); });
  setTimeout(() => j.feld.fokus?.(), 30);
  return s;
}
function uhr(j) {
  const b = h("b", {}), i = h("i", {}), u = h("div", { class: "uhr", role: "timer", "aria-label": "Verbleibende Zeit" }, h("div", { class: "balken" }, i), b);
  const t = () => { const r = Math.max(0, (j.bis - Date.now()) / 1000), n = Math.ceil(r); b.textContent = `Noch ${n} ${n === 1 ? "Sekunde" : "Sekunden"}`; i.style.width = `${(r / j.sek) * 100}%`; u.classList.toggle("knapp", r <= 10); j.feld?.takt?.(r, j); if (!r) zeitUm(j); };
  clearInterval(jobUhr); t(); jobUhr = setInterval(t, 200); return u;
}
// Eine angefangene Zeichnung geht nicht verloren, wenn die Zeit um ist: Sie wird so abgeschickt, wie sie ist.
function zeitUm(j) {
  if (j.modus !== "draw" || j.um || j.sendet || Date.now() - j.bittet < 3000) return; j.um = true; j.feld?.abschliessen(); // bittet: Mehr Zeit ist gerade unterwegs
  if (!j.kann) return sende({ t: "zeitum", qid: j.qid });
  toast("Die Zeit ist um. Deine Zeichnung wird abgeschickt."); j.schicke();
}
function pauseKasten() {
  if (!ich?.pause) return null;
  const s = ich.sperrgrund, lang = ich.pause - Date.now() > 400 * 864e5;
  return h("div", { class: "warnung" }, h("p", {}, h("strong", {}, lang ? "Dein Konto ist dauerhaft gesperrt." : `Dein Konto ist pausiert bis ${new Date(ich.pause).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}.`)), s && h("p", {}, "Grund: " + grundText(s.grund)), s && (s.einspruch ? h("p", {}, "Dein Einspruch wird geprüft.") : h("div", {}, h("button", { class: "knopf", onclick: () => einspruch(s.id) }, "Einspruch einlegen"))));
}
async function einspruch(id) {
  const t = h("textarea", { class: "feld", rows: 4, maxlength: 1000, "aria-label": "Begründung" });
  if (await frage({ titel: "Einspruch einlegen", fokus: true, inhalt: [h("p", {}, "Der Betreiber sieht sich den Fall noch einmal an. War die Meldung unberechtigt, nimmt er sie zurück."), t], knoepfe: [{ t: "Abbrechen", w: false }, { t: "Senden", w: true, voll: true, pruefe: () => { if (!t.value.trim()) toast("Schreib kurz, warum."); return !!t.value.trim(); } }] })) sende({ t: "einspruch", id, text: t.value });
}
async function einstempeln() {
  if (!(await willkommen())) return zeige();
  if (ich.pause) return neinSagen("pause");
  if (!regelnOk) { if (!(await regeln(true))) return; regelnOk = true; merk("regeln", true); }
  modi = modi.filter((m) => AN[m] && (ich.adult || !AB18.includes(m))); if (!modi.length) modi = ["text"];
  audio(); sende({ t: "dienst", an: true, modi });
}
function modusWahl() {
  return h("div", { class: "wahl" }, Object.entries(MODI).filter(([m]) => AN[m]).map(([m, [t, i]]) => h("button", { "aria-pressed": modi.includes(m), onclick: async () => {
    if (modi.includes(m)) { if (modi.length === 1) return toast("Eine Antwortart muss ausgewählt sein."); modi = modi.filter((x) => x !== m); }
    else { if (AB18.includes(m)) { if (!(await willkommen()) || !(await ab18())) return; } modi = [...modi, m]; }
    merk("modi", modi); if (dienst) sende({ t: "dienst", an: true, modi }); zeige();
  } }, ikon(i), t)));
}
let schicht = weiss("schicht", null), frisch = false;
const heute = (t) => t && new Date(t).toDateString() === new Date().toDateString(), uhrzeit = (t) => new Date(t).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
function stempelkarte() {
  const k = heute(schicht?.ab) ? schicht : null, z = (t, w) => h("div", {}, h("dt", {}, t), h("dd", {}, w));
  const el = h("div", { class: "karte" }, h("div", {}, h("h2", {}, "Stempelkarte"), h("dl", {}, z("Name", ich?.nick || N), z("Datum", new Date().toLocaleDateString("de-DE", { day: "numeric", month: "long" })),
    z("Kommt", k ? h("span", { class: "stempel" + (frisch === "ab" ? " frisch" : "") }, uhrzeit(k.ab)) : ""), z("Geht", k?.bis ? h("span", { class: "stempel geht" + (frisch === "bis" ? " frisch" : "") }, uhrzeit(k.bis)) : ""), z("Antworten", String(k?.n || 0)))));
  frisch = false; return el;
}
function arbeitSeite() {
  if (job) return jobSeite();
  const s = h("div", { class: "spalte" });
  if (dienst) s.append(h("div", { class: "imdienst" }, gesicht(56, 0, true), h("div", {}, h("h1", {}, "Du bist im Dienst"), h("p", {}, "Sobald jemand fragt, erscheint die Frage hier. Lass diese Seite offen.")), stempelkarte(), h("button", { class: "knopf", onclick: () => sende({ t: "dienst", an: false }) }, "Feierabend machen")), h("p", { class: "unter" }, "Das kann ich gut"), modusWahl());
  else s.append(h("h1", {}, "Sei selbst die KI"), h("p", { class: "vorspann" }, "Beantworte Fragen von anderen so, wie eine KI es tun würde. Für jede Antwort bekommst du 1 Credit."), pauseKasten() || "",
    h("div", { class: "dienstplan" }, h("div", {}, h("p", { class: "unter" }, "Das kann ich gut"), modusWahl(), h("div", { class: "reihe" }, h("button", { class: "knopf voll gross", onclick: einstempeln }, "Einstempeln"), h("a", { class: "knopf", href: "#/rangliste" }, "Rangliste"))), stempelkarte()));
  if (arbeit.length) s.append(h("h2", { style: "margin:44px 0 4px;font-size:20px" }, "Deine letzten Antworten"), h("ul", { class: "liste" }, arbeit.slice(0, 30).map((a) => h("li", {}, h("p", {}, a.frage || "Anruf"), a.datei ? medium(Object.assign(a, { offen: true })) : h("p", { class: "zitat" }, a.text), h("span", { class: "wann" }, wann(a.ts) + (a.sterne ? `, ${a.sterne} von 5 Sternen` : "")), " ", h("button", { class: "leicht", style: "margin-left:10px;font-size:13px", onclick: () => melden({ tok: a.tok, seite: "frage", frage: a.frage, antwort: a.modus === "call" ? "" : a.text, datei: a.datei }) }, "Frage melden")))));
  return s;
}

// ---------- Rangliste, Mitteilungen, Einstellungen ----------

const hole = () => { rang.d = null; roh({ t: "rang", p: rang.p, m: rang.m }); };
function rangSeite() {
  const d = rang.d, w = (l, a, f, c) => h("div", { class: "wahl eng", role: "group", "aria-label": c }, l.map(([k, t]) => h("button", { "aria-pressed": a === k, onclick: () => { f(k); hole(); zeige(); } }, t)));
  return h("div", { class: "spalte" }, h("h1", {}, "Rangliste"), h("p", { class: "vorspann" }, "1 Punkt pro Antwort, dazu 1 bis 2 Punkte für vier oder fünf Sterne und 3 für jeden Super-Like. Die Woche beginnt am Montag."),
    w([["woche", "Diese Woche"], ["alle", "Insgesamt"]], rang.p, (k) => (rang.p = k), "Zeitraum"), w([["", "Alles"], ...Object.entries(MODI).filter(([m]) => AN[m]).map(([m, [t]]) => [m, t])], rang.m, (k) => (rang.m = k), "Antwortart"),
    !d ? h("p", { class: "leer" }, "Lädt …") : !d.l.length ? h("p", { class: "leer" }, "Hier steht noch niemand. Stempel dich ein und beantworte eine Frage, dann bist du auf Platz 1.") :
      h("table", { class: "rang" }, h("tbody", {}, d.l.map((x, i) => h("tr", { class: x.ich ? "ich" : "" }, h("td", {}, String(i + 1)), h("td", {}, x.nick || `${N} Nr. ${x.nr}`, x.ich ? " (du)" : ""), h("td", {}, `${x.n} ${x.n === 1 ? "Punkt" : "Punkte"}`))))),
    d?.ich && d.ich.platz > 50 && h("p", {}, `Du bist auf Platz ${d.ich.platz} mit ${d.ich.n} Punkten.`));
}
function postSeite() {
  const s = h("div", { class: "spalte" }, h("h1", {}, "Mitteilungen"));
  if (!ich) { s.append(h("p", { class: "leer" }, "Hier siehst du Nachfragen, Super-Likes und Nachrichten vom Betreiber, sobald du mitmachst.")); return s; }
  const p = pauseKasten(); if (p) s.append(h("div", { style: "height:12px" }), p);
  if (!briefe) { s.append(h("p", { class: "leer" }, "Lädt …")); return s; }
  if (!briefe.length) { s.append(h("p", { class: "leer" }, "Noch nichts da. Hier landen Nachfragen an dich, Super-Likes und Nachrichten vom Betreiber.")); return s; }
  s.append(h("ul", { class: "liste" }, briefe.map((b) => { const li = h("li"), d = b.daten; brief(li, b, d); li.append(h("span", { class: "wann" }, wann(b.ts))); return li; })));
  return s;
}
function brief(li, b, d) {
  const t = (...x) => li.append(h("p", {}, ...x));
  if (b.art === "super") t(`Super-Like für ${{ text: "deine Antwort", image: "dein Bild", draw: "deine Zeichnung", voice: "deine Sprachnachricht", call: "deinen Anruf" }[d.modus]}. Das sind 3 Punkte.`);
  if (b.art === "nachfrage_fertig") t("Deine Nachfrage „", d.frage, "“ ist beantwortet. Du findest sie im Chat.");
  if (b.art === "nachfrage_nein") t("Deine Nachfrage „", d.frage, d.s === "abgelaufen" ? "“ blieb sieben Tage offen. Du hast deine Credits zurück." : "“ wurde abgelehnt. Du hast deine Credits zurück.");
  if (b.art === "warnung") { t(h("strong", {}, "Verwarnung vom Betreiber.")); t("Grund: " + grundText(d.grund)); if (d.id) li.append(h("p", {}, h("button", { class: "knopf", onclick: () => einspruch(d.id) }, "Einspruch einlegen"))); }
  if (b.art === "pause") { t(h("strong", {}, "Dein Konto wurde pausiert.")); t("Grund: " + grundText(d.grund) + (d.vorlaeufig ? ". Mehrere Personen haben dich gemeldet. Der Betreiber prüft das." : "")); }
  if (b.art === "einspruch_ja") t("Dein Fall wurde geprüft. Die Meldung war unberechtigt, dein Konto ist wieder frei.");
  if (b.art === "einspruch_nein") t("Dein Einspruch wurde geprüft. Die Entscheidung bleibt bestehen. Grund: " + grundText(d.grund));
  if (b.art === "nachfrage") {
    if (d.status !== "offen") return t(d.status === "fertig" ? "Du hast diese Nachfrage beantwortet: " : "Diese Nachfrage gibt es nicht mehr.", d.frage || "");
    t(h("strong", {}, `Nachfrage an dich (${MODI[d.modus][0]})`)); li.append(vorigesBild({ f: d.vorfrage, a: d.vorantwort }) || "", h("p", { class: "zitat" }, d.frage));
    const k = h("div", { class: "reihe", style: "margin-bottom:8px" }, h("button", { class: "knopf voll", onclick: () => {
      const sb = h("button", { class: "knopf voll", disabled: true }, "Senden"), f = antwortfeld(d.modus, (ok) => (sb.disabled = !ok), { frage: d.frage, schicken: () => sb.click() });
      const box = h("div", { class: "nf-offen", style: "margin-bottom:10px" }, f.el, h("div", { class: "unten" }, h("button", { class: "knopf", onclick: () => { f.abbau?.(); nfFeld = null; box.remove(); k.hidden = false; } }, "Abbrechen"), sb));
      const mein = nfFeld = { box, ende: () => f.abbau?.(), weg: false, wieder: () => { mein.weg = false; sb.disabled = false; f.sendet?.(false); box.classList.add("nf-offen"); } };
      sb.onclick = async () => { sb.disabled = true; f.sendet?.(true); const r = await f.hole().catch(() => null); if (!box.isConnected) return; if (!r) { mein.wieder(); return neinSagen("datei"); } mein.weg = true; box.classList.remove("nf-offen"); sende({ t: "nf_antwort", id: d.id, ...r.o }, r.d); }; k.hidden = true; k.after(box); f.fokus?.();
    } }, "Antworten"), h("button", { class: "knopf", onclick: () => sende({ t: "nf_antwort", id: d.id, nein: true }) }, "Ablehnen"),
      h("button", { class: "leicht", onclick: async () => { if (await melden({ nf: d.id, seite: "frage" })) sende({ t: "post" }); } }, "Melden"));
    li.append(k);
  }
}
function einstSeite() {
  const s = h("div", { class: "spalte" }, h("h1", {}, "Einstellungen"));
  const schalter = (t, p, an, f) => h("div", { class: "einst" }, h("label", { class: "schalter" }, h("span", {}, h("h2", {}, t), p && h("p", {}, p)), h("input", { type: "checkbox", role: "switch", checked: an, onchange: (e) => f(e.target.checked, e.target) })));
  const mit = (f) => async (v, el) => { if (!(await willkommen())) { el.checked = !v; return; } f(v); };
  const name = h("input", { class: "feld", maxlength: 12, wert: ich?.nick || "", placeholder: "Ohne Namen", "aria-label": "Name", autocomplete: "off" });
  s.append(h("div", { class: "einst" }, h("h2", {}, "Name (freiwillig)"), h("p", {}, "Steht in der Rangliste. Höchstens 12 Zeichen, bitte nicht dein echter Name."), h("form", { class: "feldreihe", onsubmit: async (e) => { e.preventDefault(); const n = name.value; if (!(await willkommen())) return; name.blur(); sende({ t: "setze", nick: n }); toast("Name gespeichert."); } }, name, h("button", { class: "knopf" }, "Speichern"))),
    schalter("Ich bin mindestens 18", "Nötig für Bilder, Sprachnachrichten und Nachfragen.", !!ich?.adult, mit((v) => { sende({ t: "setze", adult: v }); if (!v) { modi = modi.filter((m) => !AB18.includes(m)); if (!modi.length) modi = ["text"]; merk("modi", modi); } })),
    schalter("Nachfragen annehmen", "Wer von dir eine Antwort bekommen hat, darf dich noch einmal fragen. Schaltest du das aus, kommen keine neuen.", ich ? ich.rr : true, mit((v) => sende({ t: "setze", rr: v }))),
    schalter("Ton und Vibration bei neuen Fragen", null, ton, (v) => { ton = v; merk("ton", v); if (v) klingel(); }));
  const code = h("input", { class: "feld", placeholder: "Code von deinem anderen Gerät", "aria-label": "Übertragungscode", autocomplete: "off", spellcheck: "false" }), feld = h("div");
  s.append(h("div", { class: "einst" }, h("h2", {}, "Übertragungscode"), h("p", {}, "Damit nutzt du Name, Credits und Punkte auch in einem anderen Browser. Der Chatverlauf zieht nicht mit um. Gib den Code niemandem."), feld,
    h("div", { class: "reihe" }, h("button", { class: "knopf", onclick: async () => { if (await willkommen()) feld.replaceChildren(h("div", { class: "code" }, (konto.uid + konto.key).toUpperCase().match(/.{1,5}/g).join("-")), h("button", { class: "leicht", onclick: () => kopiere((konto.uid + konto.key).toUpperCase().match(/.{1,5}/g).join("-")) }, "Code kopieren")); } }, "Code anzeigen")),
    h("form", { class: "feldreihe", onsubmit: async (e) => {
      e.preventDefault(); const c = code.value.toLowerCase().replace(/[^0-9a-f]/g, ""); if (c.length !== 40) return toast("Der Code ist unvollständig. Er hat 40 Zeichen.");
      if (ich && !(await frage({ titel: "Konto wechseln?", inhalt: [h("p", {}, "Credits und Punkte in diesem Browser werden durch die des anderen Geräts ersetzt.")], knoepfe: [{ t: "Abbrechen", w: false }, { t: "Wechseln", w: true, voll: true }] }))) return;
      const alt = konto; konto = { uid: c.slice(0, 16), key: c.slice(16) }; const probe = new WebSocket(ws.url);
      probe.onopen = () => probe.send(JSON.stringify({ t: "hallo", ...konto })); probe.onmessage = (m) => { const o = JSON.parse(m.data); if (o.t === "gast") { konto = alt; toast("Diesen Code gibt es nicht."); probe.close(); } if (o.t === "ich") { merk("konto", konto); merk("gewechselt", 1); probe.close(); location.reload(); } };
    } }, code, h("button", { class: "knopf" }, "Anmelden"))));
  s.append(h("div", { class: "einst" }, h("h2", {}, "Zum Startbildschirm"), h("p", {}, `Dann öffnet sich ${N} wie eine App.`), h("div", {}, h("button", { class: "knopf", onclick: async () => {
    if (installieren) { installieren.prompt(); installieren = null; return; }
    const ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    frage({ titel: "Zum Startbildschirm hinzufügen", inhalt: [h("p", {}, ios ? "Tippe in Safari auf das Teilen-Symbol und wähle „Zum Home-Bildschirm“." : "Öffne das Menü deines Browsers und wähle „Zum Startbildschirm hinzufügen“ oder „App installieren“.")], knoepfe: [{ t: "OK", w: 1, voll: true }] });
  } }, "Hinzufügen"))));
  s.append(h("div", { class: "einst" }, h("h2", {}, "Blockierte Personen"), !sperren?.length ? h("p", {}, "Du hast niemanden blockiert.") : h("ul", { class: "liste" }, sperren.map((x) => h("li", { class: "reihe", style: "justify-content:space-between" }, h("span", {}, x.nick || "Ohne Namen", h("span", { class: "wann" }, ", " + wann(x.ts))), h("button", { class: "knopf", onclick: () => sende({ t: "entsperre", id: x.id }) }, "Freigeben"))))));
  s.append(h("div", { class: "einst" }, h("h2", {}, "Regeln und Rechtliches"), h("div", { class: "reihe" }, h("button", { class: "knopf", onclick: () => regeln(false) }, "Verhaltensregeln"), h("a", { href: "/nutzungsbedingungen" }, "Nutzungsbedingungen"), h("a", { href: "/datenschutz" }, "Datenschutz"), h("a", { href: "/impressum" }, "Impressum"))));
  s.append(h("div", { class: "einst" }, h("h2", {}, "Alle Daten löschen"), h("p", {}, "Löscht dein Konto, Credits, Punkte, geteilte Seiten und den Verlauf in diesem Browser. Das lässt sich nicht rückgängig machen."), h("div", {}, h("button", { class: "knopf rot", onclick: async () => {
    if (!(await frage({ titel: "Wirklich alles löschen?", inhalt: [h("p", {}, "Dein Konto und dein Verlauf sind danach weg.")], knoepfe: [{ t: "Abbrechen", w: false }, { t: "Alles löschen", w: true, voll: true }] }))) return;
    if (ich) { if (ws?.readyState !== 1) return toast("Keine Verbindung. Versuch es gleich noch mal."); roh({ t: "weg" }); await new Promise((r) => { const ab = Date.now(), i = setInterval(() => { if (!ich || Date.now() - ab > 5000) { clearInterval(i); r(); } }, 50); }); if (ich) return toast("Das hat nicht geklappt. Versuch es noch mal."); }
    await leere("chats"); await leere("arbeit"); ["konto", "modi", "regeln", "ton", "gewechselt", "schicht"].forEach((k) => merk(k)); location.hash = "#/neu"; location.reload();
  } }, "Alle Daten löschen"))));
  return s;
}
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installieren = e; });

// ---------- Rahmen ----------

const TITEL = document.title;
function kopf() {
  const c = $("#credits"), gast = !ich && !konto && STARTCREDITS > 0; c.hidden = !ich && !gast; // Wer neu ist, sieht schon vor der ersten Frage, was es zum Start gibt
  c.textContent = gast ? cr(STARTCREDITS) : !ich ? "" : ich.gratis && ich.credits < 1 ? "1 gratis" : cr(ich.credits);
  $("#dienstpunkt").hidden = !dienst; const z = $("#postzahl"); z.hidden = !ich?.neu; z.textContent = ich?.neu || ""; werkzeuge();
}
$("#credits").addEventListener("click", () => frage({ titel: cr(ich ? ich.credits : STARTCREDITS), inhalt: [!ich && h("p", {}, "Die bekommst du zum Start, um alles einmal auszuprobieren."), (!ich || ich.gratis) && h("p", {}, "Dazu ist eine Textfrage gratis."), h("p", {}, "Mit Credits stellst du Fragen. Für jede Antwort, die du als KI gibst, bekommst du einen. Kaufen kann man sie nicht."), h("p", {}, `Text ${PREISE.text}, Bild ${PREISE.image}, Stimme ${PREISE.voice}, Zeichnung ${PREISE.draw}.`)], knoepfe: [{ t: "Schließen", w: 0 }, { t: "Fragen beantworten", w: 1, voll: true }] }).then((w) => { if (w) location.hash = "#/arbeit"; }));

function zeige() {
  const c = ansicht === "chat", leer = c && !chat?.n.length;
  $("#v-chat").hidden = !c; $("#v-seite").hidden = c; $("#start").hidden = !leer;
  const ziel = leer ? $("#platz-start") : $("#platz-unten"), form = $("#eingabe-form");
  if (form.parentElement !== ziel) { const f = document.activeElement === ein; ziel.append(form, $("#fehlbar")); if (f) ein.focus(); }
  document.querySelectorAll("[data-v]").forEach((a) => { a.classList.toggle("an", a.dataset.v === ansicht); a.dataset.v === ansicht ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
  const t = c && chat?.n.length ? chat.titel : ""; $("#titel").textContent = t;
  kopf(); seite();
  if (c) { $("#u-fragen").href = chat ? "#/chat/" + chat.id : "#/"; verlauf(); return; } // Der Umschalter führt zurück in das Gespräch, aus dem man kam
  const v = $("#v-seite"), y = v.scrollTop; v.replaceChildren({ arbeit: arbeitSeite, rangliste: rangSeite, mitteilungen: postSeite, einstellungen: einstSeite }[ansicht]()); v.scrollTop = y;
  if (nfFeld && !nfFeld.box.isConnected) { nfFeld.ende(); nfFeld = null; }
}
function weg() {
  const [, a, id] = (location.hash || "#/").split("/"), alt = ansicht + (chat?.id || "");
  document.body.classList.remove("offen"); $("#menue").setAttribute("aria-expanded", "false");
  if (["arbeit", "rangliste", "mitteilungen", "einstellungen"].includes(a)) ansicht = a;
  else { ansicht = "chat"; chat = a === "chat" ? chats.find((x) => x.id === id) || null : null; if (alt !== "chat" + (chat?.id || "")) nachfrage = null; if (chat?.neu) { delete chat.neu; sichere(chat); } }
  if (a === "rangliste") hole(); if (ich && a === "mitteilungen") { briefe = null; sende({ t: "post" }); } if (ich && a === "einstellungen") sende({ t: "sperren" });
  if (a === "arbeit") { document.title = TITEL; job?.toast?.remove(); }
  zeige(); if (alt !== ansicht + (chat?.id || "")) { $("#v-seite").scrollTop = 0; ansicht === "chat" && chat ? runter() : (rolle.scrollTop = 0); if (ansicht === "chat" && matchMedia("(pointer:fine)").matches) ein.focus({ preventScroll: true }); }
}
addEventListener("hashchange", weg);

// Bildschirmhöhe über der Tastatur, damit Eingabe und Senden-Knopf auf dem Handy sichtbar bleiben
const vv = window.visualViewport;
if (vv) {
  let ist = 0; const hoch = () => Math.round(vv.height * vv.scale); // mal scale, sonst schrumpft beim Reinzoomen die ganze Seite
  const f = () => { const n = hoch(); if (Math.abs(n - ist) > 2) document.documentElement.style.setProperty("--h", (ist = n) + "px"); if (vv.scale === 1 && scrollY) scrollTo(0, 0); };
  let alt = hoch(); vv.addEventListener("resize", () => { const dran = untenDran(), n = hoch(); f(); if (n < alt - 80 && dran && chat) runter(); alt = n; }); vv.addEventListener("scroll", f); f();
}
$("#menue").addEventListener("click", () => { const o = document.body.classList.toggle("offen"); $("#menue").setAttribute("aria-expanded", o); if (o) $("#leiste a").focus(); });
$("#schleier").addEventListener("click", () => document.body.classList.remove("offen"));
addEventListener("keydown", (e) => { if (e.key === "Escape") document.body.classList.remove("offen"); });
document.addEventListener("visibilitychange", () => { if (!document.hidden) document.title = TITEL; });

(async () => {
  [chats, arbeit] = await Promise.all([alle("chats"), alle("arbeit")]); arbeit.sort((a, b) => b.ts - a.ts);
  for (const c of chats) for (const e of c.n) if (e.r === "k" && e.modus === "call" && !["fertig", "abgebrochen"].includes(e.s)) e.s = "abgebrochen"; else if (e.s === "neu" && !e.cid) e.s = "weg";
  if (weiss("gewechselt")) { merk("gewechselt"); toast("Angemeldet. Deine Credits und Punkte sind da."); }
  vorschlaege(); weg(); verbinde();
})();
