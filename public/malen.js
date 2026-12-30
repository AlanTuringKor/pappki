// Malfenster für gezeichnete Antworten: die einfache Ansicht auf der Seite und der Profi-Modus im Vollbild. Beide zeigen denselben Bogen.
import { h, ikon } from "./dom.js";
import { merk, weiss } from "./speicher.js";
import { leinwand, WERKZEUGE } from "./leinwand.js";
import { MEHRZEIT } from "./einstellungen.js";

const FARBEN = [["#231f1c", "Schwarz"], ["#8b8580", "Grau"], ["#ffffff", "Weiß"], ["#d6402f", "Rot"], ["#f08a24", "Orange"], ["#f7ce3e", "Gelb"], ["#4b9b4f", "Grün"], ["#2f74c4", "Blau"], ["#8250b4", "Lila"], ["#f3a6b8", "Rosa"], ["#8a5a30", "Braun"], ["#f1c9a0", "Beige"]];
const DICKEN = [10, 24, 52, 120], D0 = 3, D1 = 420, EBENEN_MAX = 4;
const TASTEN = { p: "bleistift", s: "stift", b: "pinsel", m: "marker", e: "radierer", g: "fuellen", i: "pipette" };
const grenze = (x) => Math.max(0, Math.min(1, x));
const halte = (el, id) => { try { el.setPointerCapture(id); } catch {} };

const hsv = (hex) => { const n = parseInt(hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((x) => x / 255), x = Math.max(r, g, b), d = x - Math.min(r, g, b); let t = 0; if (d) t = x === r ? ((g - b) / d + 6) % 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4; return [t * 60, x ? d / x : 0, x]; };
const hex = (t, s, v) => "#" + [5, 3, 1].map((n) => { const k = (n + t / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, "0"); }).join("");

// Schieber, der hochkant und quer funktioniert. lies() liefert 0 bis 1 oder null, wenn er gerade nichts zu tun hat.
function regler(name, i, lies, setz, text, danach) {
  const g = h("i"), b = h("b"), e = h("div", { class: "regler", role: "slider", tabindex: 0, "aria-label": name, "aria-valuemin": 0, "aria-valuemax": 100 }, ikon(i), g, b);
  const hoch = () => e.clientHeight > e.clientWidth, spanne = () => (hoch() ? [36, e.clientHeight - 15] : [38, e.clientWidth - 14]);
  e.stelle = () => {
    const w = lies(), [a, z] = spanne(), t = w ?? 0, p = hoch() ? z - t * (z - a) : a + t * (z - a); e.classList.toggle("aus", w === null);
    if (hoch()) { g.style.left = "50%"; g.style.top = p + "px"; b.style.top = `${p - 14}px`; b.style.left = ""; } else { g.style.top = "50%"; g.style.left = p + "px"; b.style.left = `clamp(0px, ${p - 24}px, calc(100% - 60px))`; b.style.top = ""; }
    b.textContent = text(); e.setAttribute("aria-valuenow", Math.round(t * 100)); e.setAttribute("aria-valuetext", text());
  };
  const nimm = (t) => { setz(grenze(t)); e.stelle(); danach?.(); };
  const zieh = (ev) => { const r = e.getBoundingClientRect(), [a, z] = spanne(); nimm(hoch() ? (z - (ev.clientY - r.top)) / (z - a) : (ev.clientX - r.left - a) / (z - a)); };
  e.addEventListener("pointerdown", (ev) => { ev.preventDefault(); halte(e, ev.pointerId); e.classList.add("zieht"); zieh(ev); });
  e.addEventListener("pointermove", (ev) => e.classList.contains("zieht") && zieh(ev)); for (const n of ["pointerup", "pointercancel"]) e.addEventListener(n, () => e.classList.remove("zieht"));
  e.addEventListener("keydown", (ev) => { const d = { ArrowUp: 0.03, ArrowRight: 0.03, ArrowDown: -0.03, ArrowLeft: -0.03 }[ev.key]; if (d && lies() !== null) { ev.preventDefault(); nimm(lies() + d); } });
  new ResizeObserver(() => e.stelle()).observe(e); return e;
}

// frage: der Wunsch. geaendert(ok): ob etwas auf dem Bogen ist. schicken(): Senden im Profi-Modus. mehrzeit(): bittet den Server um mehr Zeit, fehlt bei Nachfragen ohne Uhr.
export function brett({ frage, geaendert, schicken, mehrzeit }) {
  const ende = new AbortController(), hoere = (ziel, n, f, o = {}) => ziel.addEventListener(n, f, { ...o, signal: ende.signal });
  const mein = { glatt: 0.35, druck: true, tipps: false, ...weiss("malen", {}) }, sichere = () => merk("malen", { ...mein, glatt: m.glatt, druck: m.mitDruck });
  let bereit = false, profi = false, letzte = [], klappe = null, zuvor = "stift", sendet = false;
  const zoomstand = h("button", { type: "button", class: "zoomstand", hidden: true, onclick: () => m.einpassen(true) });
  const m = leinwand({
    geaendert: () => { if (bereit) { zeige(); geaendert(!m.leer()); } },
    sichtNeu: (s) => { zoomstand.hidden = s.passt; zoomstand.textContent = `${Math.round(s.zoom * 100)} %${s.grad % 360 ? `, ${s.grad}°` : ""}, einpassen`; },
    farbeGenommen: () => { if (m.werkzeug === "pipette") m.werkzeug = zuvor; zeige(); },
    gemalt: () => { if (m.werkzeug !== "radierer") letzte = [m.farbe, ...letzte.filter((f) => f !== m.farbe)].slice(0, 6); },
  });
  m.wahl.stift.d = DICKEN[1]; m.glatt = mein.glatt; m.mitDruck = mein.druck; m.el.setAttribute("role", "img"); m.el.setAttribute("aria-label", "Zeichenfläche");
  const w = () => m.wahl[m.werkzeug];

  // ---------- Knöpfe ----------
  const knopf = (i, t, f, mehr) => h("button", { type: "button", class: "ikon", title: t, "aria-label": t, onclick: f, ...mehr }, ikon(i));
  const farbknopf = ([f, n]) => h("button", { type: "button", class: "farbe", style: `--f:${f}`, "data-f": f, title: n, "aria-label": n, onclick: () => nimmFarbe(f) }, h("i"));
  function nimmFarbe(f) { m.farbe = f; if (["radierer", "pipette"].includes(m.werkzeug)) m.werkzeug = zuvor; zeige(); }
  function nimmWerkzeug(k, von) { if (von && m.werkzeug === k && w().d) return stiftKlappe(von); if (!["pipette", "radierer"].includes(m.werkzeug)) zuvor = m.werkzeug; m.werkzeug = k; zu(); zeige(); }
  const zurueck = () => m.zurueck(), vor = () => m.vor(), zKnoepfe = [], vKnoepfe = [], paar = () => { const a = knopf("zurueck", "Rückgängig", zurueck), b = knopf("vor", "Wiederholen", vor); zKnoepfe.push(a); vKnoepfe.push(b); return [a, b]; };

  // Einfache Ansicht
  const dk = DICKEN.map((d, i) => h("button", { type: "button", class: "ikon", title: `Stiftbreite ${i + 1}`, "aria-label": `Stiftbreite ${i + 1}`, onclick: () => { if (m.werkzeug !== "radierer") m.werkzeug = "stift"; w().d = d; m.zeigGroesse(); zeige(); } }, h("i", { style: `width:${5 + i * 6}px;height:${5 + i * 6}px` })));
  const rad = knopf("radierer", "Radierer", () => { if (m.werkzeug === "radierer") m.werkzeug = "stift"; else { zuvor = "stift"; m.werkzeug = "radierer"; } zeige(); });
  const platz = h("div", { class: "malplatz" }), zuProfi = h("button", { type: "button", class: "knopf zuprofi", title: "Profi-Modus", onclick: () => oeffne() }, ikon("gross"), h("span", {}, "Profi-Modus"));
  const el = h("div", { class: "brett" }, platz, h("div", { class: "malkasten" }, h("div", { class: "farben" }, FARBEN.map(farbknopf)), h("div", { class: "stifte" }, dk, rad, paar(), knopf("muell", "Alles löschen", () => { if (m.ebenen.some((e) => e.voll)) m.leereAlles(); })), zuProfi));

  // Profi-Modus
  const wk = Object.entries(WERKZEUGE).map(([k, x]) => knopf(k === "stift" ? "feder" : k, x.name, (e) => nimmWerkzeug(k, e.currentTarget), { "data-w": k }));
  const rG = regler("Größe", "groesse", () => (w().d ? Math.log(w().d / D0) / Math.log(D1 / D0) : null), (t) => (w().d = Math.round(D0 * (D1 / D0) ** t)), () => `Größe ${w().d ?? ""}`, () => m.zeigGroesse());
  const rD = regler("Deckkraft", "deckkraft", () => (w().a && m.werkzeug !== "radierer" ? w().a : null), (t) => (w().a = Math.max(0.05, Math.round(t * 20) / 20)), () => `${Math.round((w().a ?? 1) * 100)} %`);
  const fk = h("button", { type: "button", class: "ikon farbfeld", title: "Farbe", "aria-label": "Farbe wählen", onclick: (e) => farbKlappe(e.currentTarget) }, h("i"));
  const uhrBalken = h("i"), uhrZeit = h("b"), uhr = h("button", { type: "button", class: "uhrknopf", hidden: !mehrzeit, disabled: !MEHRZEIT, onclick: () => { uhr.disabled = true; mehrzeit(); } }, uhrBalken, uhrZeit, MEHRZEIT > 0 && h("span", {}, `+ ${Math.round(MEHRZEIT / 60)} Minuten`));
  const sb = h("button", { type: "button", class: "knopf voll", onclick: () => schicken() }, "Senden"), mappe = h("nav", { class: "mappe", "aria-label": "Werkzeuge" }, wk), buehne = h("div", { class: "profibuehne" }), tipps = h("div", { class: "tipps", hidden: true });
  const oben = h("header", { class: "oben" }, h("button", { type: "button", class: "flach", "aria-label": "Zurück zur einfachen Ansicht", onclick: () => schliesse() }, ikon("links"), h("span", {}, "Einfach")), h("span", { class: "wunsch", title: frage }, frage), uhr, paar(), sb);
  const p = h("section", { class: "profi", "aria-label": "Profi-Modus", tabindex: -1 }, buehne, oben, mappe, h("div", { class: "regal" }, fk, rG, rD, knopf("ebenen", "Ebenen", (e) => ebenenKlappe(e.currentTarget))), zoomstand, tipps);

  function zeige() {
    for (const o of [el, p]) o.querySelectorAll("[data-f]").forEach((b) => b.setAttribute("aria-pressed", m.werkzeug !== "radierer" && b.dataset.f === m.farbe));
    wk.forEach((b) => b.setAttribute("aria-pressed", b.dataset.w === m.werkzeug)); dk.forEach((b, i) => b.setAttribute("aria-pressed", w().d === DICKEN[i])); rad.setAttribute("aria-pressed", m.werkzeug === "radierer");
    zKnoepfe.forEach((b) => (b.disabled = !m.kannZurueck())); vKnoepfe.forEach((b) => (b.disabled = !m.kannVor()));
    sb.disabled = sendet || m.leer(); sb.textContent = sendet ? "Sendet …" : "Senden"; fk.style.setProperty("--f", m.farbe); rG.stelle(); rD.stelle(); klappe?.neu?.();
  }

  // ---------- Kleine Fenster im Profi-Modus ----------
  function zu() { klappe?.remove(); klappe = null; }
  function klapp(name, von, inhalt, neu) {
    if (klappe?.name === name) return zu(); zu();
    klappe = h("div", { class: "klappe", role: "dialog", "aria-label": name }, inhalt); klappe.name = name; klappe.neu = neu; p.append(klappe); neu();
    const r = von.getBoundingClientRect(), g = klappe.getBoundingClientRect(), hochkant = innerHeight > innerWidth;
    klappe.style.left = Math.max(8, Math.min(innerWidth - g.width - 8, hochkant ? r.left + r.width / 2 - g.width / 2 : r.left > innerWidth / 2 ? r.left - g.width - 16 : r.right + 16)) + "px";
    klappe.style.top = Math.max(8, Math.min(innerHeight - g.height - 8, hochkant ? mappe.getBoundingClientRect().top - g.height - 10 : Math.max(64, r.top - 6))) + "px";
  }
  function farbKlappe(von) {
    let c = hsv(m.farbe), selbst = false; const p1 = h("i"), p2 = h("i"), sv = h("div", { class: "sv" }, p1), ton = h("div", { class: "ton" }, p2), reihe = h("div", { class: "farben" });
    const setz = () => { sv.style.setProperty("--t", c[0]); p1.style.left = c[1] * 100 + "%"; p1.style.top = (1 - c[2]) * 100 + "%"; p1.style.background = m.farbe; p2.style.left = 13 + (c[0] / 360) * (ton.clientWidth - 26) + "px"; p2.style.background = `hsl(${c[0]} 100% 50%)`; };
    const nimm = (n) => { c = n; selbst = true; nimmFarbe(hex(...c)); selbst = false; setz(); };
    const ziehbar = (e, f) => { let an = false; const los = (ev) => { const r = e.getBoundingClientRect(); f(grenze((ev.clientX - r.left) / r.width), grenze((ev.clientY - r.top) / r.height)); }; e.addEventListener("pointerdown", (ev) => { ev.preventDefault(); halte(e, ev.pointerId); an = true; los(ev); }); e.addEventListener("pointermove", (ev) => an && los(ev)); for (const n of ["pointerup", "pointercancel"]) e.addEventListener(n, () => (an = false)); };
    ziehbar(sv, (x, y) => nimm([c[0], x, 1 - y])); ziehbar(ton, (x) => nimm([x * 359.9, c[1] || 0.7, c[2] || 0.9]));
    klapp("Farbe", von, [sv, ton, reihe], () => { if (selbst) return; c = hsv(m.farbe); setz(); reihe.replaceChildren(...FARBEN.map(farbknopf), ...letzte.filter((f) => !FARBEN.some(([x]) => x === f)).map((f) => farbknopf([f, "Zuletzt benutzt"]))); reihe.querySelectorAll("[data-f]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.f === m.farbe)); });
  }
  function ebenenKlappe(von) {
    const l = h("div"), fuss = h("div", { class: "zeile" });
    klapp("Ebenen", von, [l, fuss], () => {
      l.replaceChildren(...[...m.ebenen].reverse().map((e) => { const c = h("canvas", { width: 88, height: 88 }); m.klein(e, c); return h("div", { class: "zeile" }, h("button", { type: "button", class: "ebene", "aria-pressed": e === m.aktiv, onclick: () => m.waehle(e) }, c, h("span", {}, e.name)), knopf(e.an ? "auge" : "augezu", e.an ? "Ausblenden" : "Einblenden", () => m.zeige(e, !e.an))); }));
      const n = m.ebenen.indexOf(m.aktiv);
      fuss.replaceChildren(h("button", { type: "button", class: "knopf", disabled: m.ebenen.length >= EBENEN_MAX, onclick: () => m.neueEbene() }, ikon("neu"), "Neu"), knopf("hoch", "Nach oben", () => m.schiebeEbene(m.aktiv, 1), { disabled: n === m.ebenen.length - 1 }), knopf("runter", "Nach unten", () => m.schiebeEbene(m.aktiv, -1), { disabled: n === 0 }), knopf("muell", "Ebene löschen", () => m.loescheEbene(m.aktiv)));
    });
  }
  function stiftKlappe(von) {
    const zeile = (t, e) => h("label", { class: "zeile" }, h("span", {}, t), e), haken = (an, f) => h("input", { type: "checkbox", checked: an, onchange: (e) => { f(e.target.checked); sichere(); } });
    klapp("Stift", von, [h("strong", {}, WERKZEUGE[m.werkzeug].name), zeile("Ruhige Hand", h("input", { type: "range", min: 0, max: 0.95, step: 0.05, value: m.glatt, oninput: (e) => { m.glatt = +e.target.value; sichere(); } })), zeile("Druck und Tempo beachten", haken(m.mitDruck, (v) => (m.mitDruck = v))), zeile("Mit dem Finger malen", haken(m.fingerMalt, (v) => (m.fingerMalt = v)))], () => {});
  }
  function zeigTipps() {
    const l = matchMedia("(pointer:coarse)").matches ? [["Zwei Finger", "zoomen, schieben, drehen"], ["Zwei Finger tippen", "rückgängig, mit drei Fingern wiederholen"], ["Strich kurz halten", "wird zur geraden Linie"], ["Werkzeug nochmal tippen", "ruhige Hand, Druck, Finger"]] : [["Mausrad", "zoomen, mit Leertaste schieben"], ["Strg Z", "rückgängig, mit Umschalt wiederholen"], ["Strich kurz halten", "wird zur geraden Linie"], ["Alt und Klick", "Farbe aus dem Bild nehmen"]];
    tipps.replaceChildren(h("h2", {}, "So geht es schneller"), h("dl", {}, l.map(([a, b]) => [h("dt", {}, a), h("dd", {}, b)])), h("button", { type: "button", class: "knopf voll", onclick: () => (tipps.hidden = true) }, "Losmalen")); tipps.hidden = false; mein.tipps = true; sichere();
  }

  // ---------- Umschalten ----------
  function oeffne() {
    if (profi) return; profi = true; document.body.append(p); document.querySelector("#app").inert = true; buehne.append(m.el); m.radZoomt = true;
    m.rand = () => { const o = oben.getBoundingClientRect().bottom + 11; return innerWidth > innerHeight ? { l: 78, r: 78, o, u: 12 } : { l: 8, r: 8, o, u: innerHeight - mappe.getBoundingClientRect().top + 10 }; };
    history.pushState({ malen: true }, ""); // Der Wisch vom Rand oder die Zurück-Taste schließt so nur den Profi-Modus
    m.einpassen(); zeige(); p.focus({ preventScroll: true }); if (!mein.tipps) zeigTipps();
  }
  function schliesse(schonZurueck) {
    if (!profi) return; profi = false; zu(); tipps.hidden = true; p.remove(); document.querySelector("#app").inert = false; platz.append(m.el); m.radZoomt = false; m.taste(false); m.rand = () => ({ l: 0, r: 0, o: 0, u: 0 });
    if (!["stift", "radierer"].includes(m.werkzeug)) m.werkzeug = "stift"; m.einpassen(); zeige(); if (el.isConnected) zuProfi.focus({ preventScroll: true }); if (!schonZurueck && history.state?.malen) history.back();
  }
  hoere(window, "popstate", () => schliesse(true)); hoere(window, "hashchange", () => schliesse(true)); hoere(window, "resize", zu);
  p.addEventListener("pointerdown", (e) => { if (e.target.closest(".malbuehne,.regler")) { zu(); tipps.hidden = true; } }, true);
  p.addEventListener("wheel", (e) => e.ctrlKey && e.preventDefault(), { passive: false }); p.addEventListener("gesturestart", (e) => e.preventDefault());
  hoere(window, "keydown", (e) => {
    if (profi && e.key === "Escape" && !document.querySelector("dialog[open]:not(.fliegt)")) return klappe ? zu() : schliesse();
    if ((!profi && !el.isConnected) || e.target.matches?.("input,textarea,select") || document.querySelector("dialog[open]:not(.fliegt)")) return;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) { if (k === "z") { e.preventDefault(); e.shiftKey ? vor() : zurueck(); } else if (k === "y") { e.preventDefault(); vor(); } else if (k === "enter" && profi && !sb.disabled) schicken(); return; }
    if (!profi || e.altKey) return;
    if (e.code === "Space" && !e.target.closest("button")) { e.preventDefault(); return m.taste(true); }
    if ((k === "[" || k === "]") && w().d) { w().d = Math.max(D0, Math.min(D1, Math.round(w().d * (k === "]" ? 1.15 : 0.87)))); m.zeigGroesse(); return zeige(); }
    if (k === "0") return m.einpassen(true);
    if (TASTEN[k] && TASTEN[k] !== m.werkzeug) nimmWerkzeug(TASTEN[k]);
  });
  hoere(window, "keyup", (e) => e.code === "Space" && m.taste(false));

  platz.append(m.el); bereit = true; zeige();
  el.leer = () => m.leer();
  el.datei = async () => { m.abschliessen(); return m.bild(); };
  el.abschliessen = () => m.abschliessen();
  el.sendet = (an) => { sendet = an; zeige(); };
  el.takt = (rest, j) => { const n = Math.ceil(rest); uhrZeit.textContent = `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`; uhrBalken.style.width = `${(rest / j.sek) * 100}%`; uhr.disabled = !MEHRZEIT || !!j.mehr; uhr.classList.toggle("knapp", rest <= 20); };
  el.abbau = () => { schliesse(); ende.abort(); m.frei(); };
  return el;
}
