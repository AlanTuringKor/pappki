import { h, wann } from "./dom.js";
import { wav } from "./ton.js";
const G = { beleidigung: "Beleidigung", hass: "Hass", sexuell: "Sexueller Inhalt", gewalt: "Gewalt oder Straftat", daten: "Persönliche Daten", echteki: "Echte KI kopiert", spam: "Spam", anderes: "Etwas anderes" };
const z = (k) => (t) => t[k] || 0, dauer = (s) => (s < 120 ? `${Math.round(s)} s` : s < 7200 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`), mittel = (k) => (t) => (t.antworten ? dauer((t[k] || 0) / t.antworten) : "–");
const SP = [["Besuche", z("besuche")], ["Neue Nutzer", z("neue")], ["Wieder da", z("wiederkehrer")], ["Fragen", z("fragen")], ["Beantwortet", (t) => (t.fragen ? Math.round(((t.antworten || 0) / Math.max(1, t.fragen - (t.fragen_call || 0))) * 100) + " %" : "–")], ["Wartezeit", mittel("wartezeit")], ["Antwortzeit", mittel("antwortzeit")], ["Schichten", z("schichten")], ["Geteilt", z("geteilt")], ["Meldungen", z("meldungen")]];
let k = sessionStorage.getItem("pk_admin") || "";
const v = document.getElementById("v"), f = document.getElementById("an"), hol = (p, o = {}) => fetch(p, { ...o, headers: { Authorization: "Bearer " + k, "content-type": "application/json" } });
f.addEventListener("submit", (e) => { e.preventDefault(); k = f.k.value; lade(); });

// Live-Anzeige: fragt alle drei Sekunden nur die Zahlen ab, solange die Seite sichtbar ist. Der Rest der Seite bleibt dabei stehen.
const TAKT = 3000;
let uhr = 0, stand = 0;
const feld = {}, zahl = (n, t, u) => h("div", {}, (feld[n] = h("b", {}, "–")), t, u && (feld[u] = h("small", {})));
const funk = h("p", { class: "funk", role: "status" });
const live = h("section", { class: "live", "aria-label": "Live" }, funk,
  h("div", { class: "kacheln rollen" }, zahl("beantworter", "Beantworter", "schreibt"), zahl("fragesteller", "Fragensteller", "fragt")),
  h("div", { class: "kacheln" }, zahl("besucher", "Besucher ohne Konto"), zahl("wartend", "Fragen warten")));
function zeigeLive(d) {
  stand = Date.now(); if (funk.textContent !== "Live") { funk.className = "funk an"; funk.textContent = "Live"; }
  for (const n of ["beantworter", "fragesteller", "besucher", "wartend"]) feld[n].textContent = String(d[n]);
  feld.schreibt.textContent = d.schreibt ? `${d.schreibt} davon ${d.schreibt === 1 ? "antwortet" : "antworten"} gerade` : "Gerade antwortet niemand";
  feld.fragt.textContent = d.fragt ? `${d.fragt} davon mit offener Frage` : "Keine offene Frage";
}
async function puls() {
  clearTimeout(uhr); if (document.hidden || v.hidden) return;
  try {
    const r = await hol("/verwaltung?live", { signal: AbortSignal.timeout(8000) });
    if (r.status === 401) { v.hidden = true; f.hidden = false; f.querySelector("[role=status]").textContent = "Bitte melde dich neu an."; return; }
    if (!r.ok) throw new Error(r.status);
    zeigeLive(await r.json());
  } catch { funk.className = "funk"; funk.textContent = `Keine Verbindung. Stand von ${new Date(stand).toLocaleTimeString("de-DE")}`; }
  clearTimeout(uhr); uhr = setTimeout(puls, TAKT);
}
document.addEventListener("visibilitychange", puls);

async function lade() {
  const r = await hol("/verwaltung?daten"); if (!r.ok) { f.querySelector("[role=status]").textContent = r.status === 401 ? "Das Passwort stimmt nicht." : "Fehler beim Laden."; f.hidden = false; return; }
  sessionStorage.setItem("pk_admin", k); f.hidden = true; v.hidden = false; const d = await r.json(), tage = {};
  for (const x of d.tage) (tage[x.tag] ??= {})[x.k] = x.n;
  zeigeLive(d.live);
  v.replaceChildren(live,
    h("h2", {}, "Letzte 14 Tage"), h("p", {}, `Konten insgesamt: ${d.nutzer}`), h("div", { class: "tab" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "Tag"), SP.map(([t]) => h("th", {}, t)))),
      h("tbody", {}, Object.entries(tage).map(([t, x]) => h("tr", {}, h("td", {}, new Date(t + "T12:00").toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" })), SP.map(([, w]) => h("td", {}, String(w(x))))))))),
    h("h2", {}, `Offene Meldungen (${d.meldungen.length})`), ...(d.meldungen.length ? d.meldungen.map(fall) : [h("p", {}, "Nichts zu tun.")]), h("button", { class: "knopf", onclick: lade }, "Aktualisieren"));
  clearTimeout(uhr); uhr = setTimeout(puls, TAKT);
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
