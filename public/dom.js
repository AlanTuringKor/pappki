export function h(tag, props = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith("aria-") && typeof v === "boolean") { e.setAttribute(k, String(v)); continue; }
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else if (k === "wert") e.value = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kinder.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const P = {
  bleistift: "M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.500l3.5 3.5", feder: "M12 3l5 9-3 6h-4l-3-6zM12 3v8.500M12 13.500v.01M9.5 21h5", pinsel: "M20.5 3.500C15 5.5 11.5 9 9.5 13l2 2c4-2 7.5-6 9-11.500zM8 14.500c-2.300 0-3.5 1.700-3.5 3.5 0 1-.5 1.700-1.5 2.200 3.800.9 7.300-.4 7.300-3.700", marker: "M8 13.500l6-9.5 6 4-6 9.500zM8 13.500L7 17l3 2 4-1.500M7 17l-3 3.500h4L10 19", fuellen: "M10.5 4.500l8 8-6.300 6.300a2 2 0 0 1-2.800 0L4.200 13.600a2 2 0 0 1 0-2.800zM8 2.500l2.5 2.500M4 12.500h14M20.300 15.500c1 1.5 1.5 2.300 1.5 3.100a1.5 1.5 0 0 1-3 0c0-.8.5-1.600 1.5-3.100z", pipette: "M13 7l4 4M14.5 8.500L6 17l-2.5 3.500L7 18l8.5-8.500M14.5 5.500l1.800-1.800a2.100 2.100 0 0 1 3 0l1 1a2.100 2.100 0 0 1 0 3L18.5 9.500z", ebenen: "M12 4l9 5-9 5-9-5zM3.5 14l8.5 5 8.5-5", auge: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.500a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z", augezu: "M4 9c2 3 4.800 4.5 8 4.500S18 12 20 9M6.5 12L5 14.500M12 13.500v3M17.5 12l1.5 2.5", runter: "M12 5v13M6 12.500l6 6 6-6", gross: "M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5", links: "M15 5l-7 7 7 7", groesse: "M3 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M11 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0", deckkraft: "M12 3.500S5.5 10.5 5.5 15a6.5 6.5 0 0 0 13 0C18.5 10.5 12 3.5 12 3.500z",
  menue: "M4 7h16M4 12h16M4 17h16", neu: "M12 5v14M5 12h14", arbeit: "M4 8h16v11H4zM9 8V5h6v3M4 13h16", rang: "M6 20v-7M12 20V5M18 20v-10", post: "M6 17V11a6 6 0 0 1 12 0v6l1.500 1.500h-15zM10 21h4",
  einst: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5", uhr: "M12 21a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM12 8v4.500l3 2", wuerfel: "M7 4.500h10A2.500 2.500 0 0 1 19.500 7v10a2.500 2.500 0 0 1-2.500 2.500H7A2.500 2.500 0 0 1 4.500 17V7A2.500 2.500 0 0 1 7 4.500z|M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01",
  bild: "M4 5h16v14H4zM4 16l5-5 4 4 2.500-2.500L20 17M15.500 9h.01", stift: "M4 20l1-4.500L16.500 4 20 7.500 8.500 19zM14 6.500l3.500 3.500", welle: "M4 10v4M8 7v10M12 4v16M16 8v8M20 10.500v3",
  hoch: "M12 19V6M6 11.500 12 5.500l6 6",
  stern: "M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700L12 17l-5.100 2.700 1-5.700-4.100-4 5.700-.8z", herz: "M12 20C5 15.500 3.500 12 3.500 9A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8.500 2c0 3-1.500 6.500-8.500 11z", wieder: "M4 12a8 8 0 0 1 13.700-5.700L20 8.500M20 4v4.500h-4.500M20 12a8 8 0 0 1-13.700 5.700L4 15.500M4 20v-4.500h4.500",
  teilen: "M12 15V4M8 7.500 12 3.500l4 4M5 12v8h14v-8", flagge: "M6 21V4h11l-2 4 2 4H6", sperre: "M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM6 6l12 12", muell: "M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13", kopie: "M9 9h11v11H9zM5 15H4V4h11v1",
  radierer: "M8 19 3.500 14.500 13 5l6.500 6.500L12 19zM8 10l6.500 6.500M8 19h12", zurueck: "M4 10h11a5 5 0 0 1 0 10h-4M8 6l-4 4 4 4", vor: "M20 10H9a5 5 0 0 0 0 10h4M16 6l4 4-4 4", text: "M5 6h14M12 6v13", mehr: "|M6 12h.01M12 12h.01M18 12h.01", mikro: "M12 15a3 3 0 0 0 3-3V7a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zM6 12a6 6 0 0 0 12 0M12 18v3", stopp: "M7 7h10v10H7z",
};
export function ikon(n) {
  const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "i"); s.setAttribute("aria-hidden", "true");
  (P[n] || "").split("|").forEach((d, i) => { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); if (i) p.setAttribute("stroke-width", "2.7"); s.append(p); });
  return s;
}
// Der Absender einer Antwort: ein kleiner Karton mit Griffloch, dahinter zwei Augen. Die Farbe des Klebebands kommt aus der Nummer, so erkennt man dieselbe Person wieder.
const BAND = ["#4c7286", "#a8433a", "#5d7a4f", "#8a5a9a", "#2f6f6a", "#b0702a", "#5f6470", "#3f4a8a"];
export function gesicht(g, nr, schaut) {
  const s = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 30" width="${g}" height="${g}" class="gesicht${schaut ? " schaut" : ""}" aria-hidden="true"><rect x="1" y="2" width="28" height="26" rx="4.500" fill="#d6ab74"/><rect x="12.200" y="2" width="5.600" height="7.200" fill="${nr ? BAND[nr % BAND.length] : "#9a6a35"}"/><rect x="5" y="12" width="20" height="10" rx="5" fill="#33210f"/><g fill="#fff"><circle cx="11" cy="17" r="3.900"/><circle cx="19" cy="17" r="3.900"/></g><g class="blick" fill="#211d19"><circle cx="11.900" cy="17" r="1.900"/><circle cx="19.900" cy="17" r="1.900"/></g></svg>`, "image/svg+xml").documentElement;
  return document.importNode(s, true);
}
// Kleines Auswahlmenü an einem Knopf. eintraege: { t, i, zusatz, an, f }
export function auswahl(knopf, name, eintraege) {
  if (document.querySelector(".menue")) return;
  const zu = (ev) => { if (ev?.type === "keydown" && ev.key !== "Escape") return; if (ev?.type === "pointerdown" && m.contains(ev.target)) return; m.remove(); knopf.setAttribute("aria-expanded", "false"); removeEventListener("pointerdown", zu, true); removeEventListener("keydown", zu); };
  const wahl = eintraege.some((x) => x.an !== undefined);
  const m = h("div", { class: "menue", role: "menu", "aria-label": name }, eintraege.map((x) => h("button", { type: "button", role: wahl ? "menuitemradio" : "menuitem", "aria-checked": wahl ? !!x.an : undefined, onclick: () => { zu(); knopf.focus(); x.f(); } }, x.i && ikon(x.i), x.t, x.zusatz && h("span", {}, x.zusatz))));
  document.body.append(m); const r = knopf.getBoundingClientRect(), g = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - g.width - 8)) + "px"; m.style.top = (r.bottom + g.height + 8 < innerHeight ? r.bottom + 4 : Math.max(8, r.top - g.height - 8)) + "px";
  knopf.setAttribute("aria-expanded", "true"); m.children[Math.max(0, eintraege.findIndex((x) => x.an))].focus();
  setTimeout(() => { addEventListener("pointerdown", zu, true); addEventListener("keydown", zu); });
}
export function frage(o) {
  return new Promise((ok) => {
    const d = h("dialog", { "aria-labelledby": "dt" }), form = h("form", { method: "dialog" });
    const zu = (w) => { d.close(); d.remove(); ok(w); };
    form.append(h("h2", { id: "dt" }, o.titel), ...(o.inhalt || []).flat().filter(Boolean));
    form.append(h("div", { class: "unten" }, o.knoepfe.map((k) => h("button", { type: "button", class: "knopf" + (k.voll ? " voll" : "") + (k.rot ? " rot" : ""), onclick: () => { if (k.pruefe && !k.pruefe()) return; zu(k.w); } }, k.t))));
    form.addEventListener("submit", (e) => { e.preventDefault(); form.querySelector(".knopf.voll")?.click(); });
    d.addEventListener("cancel", (e) => { e.preventDefault(); zu(null); });
    d.append(form); document.body.append(d); d.showModal();
    if (!o.fokus) form.querySelector(".knopf.voll")?.focus();
  });
}
export function toast(t, knopf, bei, dauer = 4200) {
  const box = document.getElementById("toasts"), e = h("div", { class: "toast" }, h("span", {}, t), knopf && h("button", { onclick: () => { e.remove(); bei(); } }, knopf));
  while (box.children.length > 2) box.firstChild.remove();
  box.append(e); if (dauer) setTimeout(() => e.remove(), dauer);
  return e;
}
export const wann = (ts) => {
  const s = (Date.now() - ts) / 1000;
  if (s < 90) return "gerade eben"; if (s < 3600) return `vor ${Math.round(s / 60)} Minuten`; if (s < 7200) return "vor einer Stunde"; if (s < 86400) return `vor ${Math.round(s / 3600)} Stunden`;
  return new Date(ts).toLocaleDateString("de-DE", { day: "numeric", month: "long" });
};
