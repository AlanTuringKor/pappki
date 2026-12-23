import { h, wann } from "./dom.js";
import { wav } from "./ton.js";
const G = { beleidigung: "Beleidigung", hass: "Hass", sexuell: "Sexueller Inhalt", gewalt: "Gewalt oder Straftat", daten: "Persönliche Daten", echteki: "Echte KI kopiert", spam: "Spam", anderes: "Etwas anderes" };
const z = (k) => (t) => t[k] || 0, mittel = (k) => (t) => (t.antworten ? Math.round((t[k] || 0) / t.antworten) + " s" : "–");
const SP = [["Besuche", z("besuche")], ["Neue Nutzer", z("neue")], ["Wieder da", z("wiederkehrer")], ["Fragen", z("fragen")], ["Beantwortet", (t) => (t.fragen ? Math.round(((t.antworten || 0) / Math.max(1, t.fragen - (t.fragen_call || 0))) * 100) + " %" : "–")], ["Wartezeit", mittel("wartezeit")], ["Antwortzeit", mittel("antwortzeit")], ["Schichten", z("schichten")], ["Anrufe", z("anrufe")], ["Geteilt", z("geteilt")], ["Meldungen", z("meldungen")]];
let k = sessionStorage.getItem("pk_admin") || "";
const v = document.getElementById("v"), f = document.getElementById("an"), hol = (p, o = {}) => fetch(p, { ...o, headers: { Authorization: "Bearer " + k, "content-type": "application/json" } });
f.addEventListener("submit", (e) => { e.preventDefault(); k = f.k.value; lade(); });
async function lade() {
  const r = await hol("/verwaltung?daten"); if (!r.ok) { f.querySelector("[role=status]").textContent = r.status === 401 ? "Das Passwort stimmt nicht." : "Fehler beim Laden."; f.hidden = false; return; }
  sessionStorage.setItem("pk_admin", k); f.hidden = true; v.hidden = false; const d = await r.json(), tage = {};
  for (const x of d.tage) (tage[x.tag] ??= {})[x.k] = x.n;
  v.replaceChildren(h("div", { class: "kacheln" }, [["Gerade online", d.online], ["Im Dienst", d.dienst], ["Fragen warten", d.wartend], ["Konten", d.nutzer]].map(([t, n]) => h("div", {}, h("b", {}, String(n)), t))),
    h("h2", {}, "Letzte 14 Tage"), h("div", { class: "tab" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Tag"), SP.map(([t]) => h("th", {}, t)))),
      h("tbody", {}, Object.entries(tage).map(([t, x]) => h("tr", {}, h("td", {}, new Date(t + "T12:00").toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" })), SP.map(([, w]) => h("td", {}, String(w(x))))))))),
    h("h2", {}, `Offene Meldungen (${d.meldungen.length})`), ...(d.meldungen.length ? d.meldungen.map(fall) : [h("p", {}, "Nichts zu tun.")]), h("button", { class: "knopf", onclick: lade }, "Aktualisieren"));
}
function fall(m) {
  const wer = { frage: "Gemeldet wurde die Frage", antwort: "Gemeldet wurde die Antwort", geteilt: "Gemeldet wurde eine geteilte Seite" }[m.seite], box = h("div");
  const tu = (was) => async () => { await hol("/verwaltung", { method: "POST", body: JSON.stringify({ id: m.id, was }) }); lade(); };
  if (m.mime) box.append(h("button", { class: "knopf", onclick: async (e) => { const b = new Uint8Array(await (await hol(`/verwaltung/datei/${m.id}`)).arrayBuffer()); e.target.replaceWith(m.modus === "voice" ? h("audio", { controls: true, src: URL.createObjectURL(wav(b)) }) : h("img", { class: "werk", alt: "Gemeldete Datei", src: URL.createObjectURL(new Blob([b], { type: m.mime })) })); } }, "Datei ansehen"));
  return h("div", { class: "fall" }, h("p", {}, h("strong", {}, G[m.grund] || m.grund), `, ${wann(m.ts)}. ${wer}.`), h("p", {}, "Frage: " + (m.frage || "keine")), m.antwort && h("p", {}, "Antwort: " + m.antwort), m.modus === "call" && h("p", {}, "Es war ein Anruf. Davon gibt es keine Aufnahme."), m.notiz && h("p", {}, "Hinweis: " + m.notiz), box,
    h("p", {}, `Gemeldete Person: ${m.nick || "ohne Namen"}, bisher ${m.verwarnt || 0} Verwarnungen${m.pause > Date.now() ? ", gerade pausiert" : ""}`), m.einspruch && h("p", {}, h("strong", {}, "Einspruch: "), m.einspruch),
    h("div", { class: "reihe" }, h("button", { class: "knopf", onclick: tu("unbegruendet") }, m.einspruch ? "Einspruch stattgeben" : "Unbegründet"), h("button", { class: "knopf", onclick: tu("warnung") }, m.einspruch ? "Nur Verwarnung" : "Verwarnen"), h("button", { class: "knopf", onclick: tu("tag") }, "1 Tag sperren"), h("button", { class: "knopf", onclick: tu("woche") }, "7 Tage sperren"), h("button", { class: "knopf rot", onclick: tu("immer") }, "Dauerhaft sperren"), m.nick && h("button", { class: "knopf", onclick: tu("name") }, "Namen löschen")));
}
if (k) lade();
