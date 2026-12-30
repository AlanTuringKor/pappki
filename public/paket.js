// Eine neue Antwort kommt als Paket an: Es fällt herein, guckt sich um und klappt beim Antippen flach auf. Der aufgefaltete Karton ist das Fenster.
// Maße und Aussehen stehen in app.css unter "Paket". Hier laufen nur die Winkel, als CSS-Variablen am Dialog.
import { h } from "./dom.js";

const BILDER = ["pappe.jpg", "papier.jpg", "kante.png", "wach.webp", "links.webp", "rechts.webp", "zu.webp"].map((n) => "/paket/" + n);
let geladen = null;
export const vorladen = () => (geladen ??= Promise.all(BILDER.map((u) => { const b = new Image(); b.src = u; return b.decode(); })).then(() => true, () => { geladen = null; return false; }));

const kl = (a, b, t) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const weich = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const huepf = (x) => { const n = 7.5625, d = 2.75; if (x < 1 / d) return n * x * x; if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75; if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375; return n * (x -= 2.625 / d) * x + 0.984375; };
const feder = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2);

// Zeiten in Sekunden: bis LIEGT fallen und gucken, ab AUF aufreißen, bei ENDE liegt alles flach.
const GELANDET = 1.05, LIEGT = 2.33, AUF = 2.35, ENDE = 4.3;
function stand(t) {
  const ruettel = kl(1.85, 2.3, t);
  return {
    f: 1100 * (1 - huepf(kl(0, 1, t))), d: weich(kl(0, 0.5, t)), r: ruettel > 0 && ruettel < 1 ? Math.sin(ruettel * 26) * 3.4 * (1 - ruettel) : 0,
    b: weich(kl(2.35, 2.7, t)), kv: weich(kl(2.62, 3.25, t)), kh: weich(kl(2.7, 3.33, t)), ks: weich(kl(2.85, 3.4, t)),
    wv: huepf(kl(3.15, 3.95, t)), wh: huepf(kl(3.22, 4.02, t)), wl: huepf(kl(3.28, 4.08, t)), wr: huepf(kl(3.34, 4.14, t)),
    c: weich(kl(2.9, 3.95, t)), z: feder(kl(3.8, 4.25, t)), m: 0.66 + 0.34 * weich(kl(2.75, 3.75, t)), x: 0, y: 0,
    auge: t < 1.35 && t >= GELANDET ? "links" : t >= 1.35 && t < 1.65 ? "rechts" : (t >= 1.65 && t < 1.74) || (t >= 1.85 && t < 1.92) ? "zu" : "wach",
  };
}
// Zusammenfalten und an die Stelle fliegen, an der die Antwort später liegt. p läuft von 0 bis 1.
function heim(p, x, y) {
  const s = stand(ENDE - (ENDE - 2.3) * weich(kl(0, 0.62, p))), q = weich(kl(0.58, 1, p));
  s.r = 0; s.x = x * q; s.y = y * q - Math.sin(q * Math.PI) * 90; s.m = q < 1 ? s.m * (1 - 0.9 * q) : 0; s.d = 1 - q; return s;
}
const setze = (el, s) => { for (const k in s) if (k === "auge") el.dataset.auge = s.auge; else el.style.setProperty("--" + k, String(Math.round(s[k] * 1e4) / 1e4)); };

let offen = null;
// Räumt ein liegendes Paket sofort beiseite, zum Beispiel wenn eine Frage mit laufender Uhr kommt.
export const paketWeg = () => offen?.();

// Liefert true, wenn die Antwort gelesen werden soll, und false für "Später". ziel() nennt das Element, zu dem das Paket dann fliegt.
export function paket({ von, frage, text, deckel, ziel }) {
  offen?.();
  return new Promise((ok) => {
    const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
    const seite = (kl2, ...x) => h("div", { class: "pseite " + kl2 }, ...x), innen = (...x) => h("div", { class: "pi" }, h("i", { class: "pfalz" }), ...x), aussen = (...x) => h("div", { class: "pa" }, ...x);
    const lesen = h("button", { type: "button", class: "knopf voll plesen", onclick: () => zu(true) }, "Antwort lesen"), spaeter = h("button", { type: "button", class: "pspaeter", onclick: () => zu(false) }, "Später");
    const netz = h("div", { class: "pnetz", inert: true }, h("div", { class: "pschatten zu" }), h("div", { class: "pschatten quer" }), h("div", { class: "pschatten hoch" }),
      seite("hinten", innen(h("p", { class: "phand" }, deckel)), aussen(), h("div", { class: "plasche" }, h("div", { class: "pi" }), aussen())),
      seite("links", innen(), aussen(), h("div", { class: "plasche" }, h("div", { class: "pi" }), aussen())),
      seite("rechts", innen(spaeter), aussen(h("i", { class: "pband" })), h("div", { class: "plasche" }, h("div", { class: "pi" }), aussen())),
      seite("vorn", innen(lesen, h("i", { class: "pkante" })), aussen(h("span", { class: "paugen" }, ["wach", "links", "rechts", "zu"].map((a) => h("img", { class: a, src: `/paket/${a}.webp`, alt: "" })))),
        h("div", { class: "plasche" }, h("div", { class: "pi" }), aussen(h("span", { class: "phand" }, "Für dich!"), h("i", { class: "pband" })))),
      h("div", { class: "pi pboden" }, h("div", { class: "petikett" }, h("p", { class: "pvon" }, h("span", {}, "Von ", h("b", {}, von)), h("span", {}, "An ", h("b", {}, "dich"))), h("p", { class: "pfrage" }, frage), h("p", { class: "ptext" + (text.length <= 60 ? " kurz" : "") }, text))));
    const tippen = h("button", { type: "button", class: "ptippen", "aria-label": "Paket auspacken", onclick: () => auf() });
    const szene = h("div", { class: "pszene" }, netz, tippen), d = h("dialog", { class: "paket", "aria-label": "Eine Antwort für dich" }, h("div", { class: "ptuch", onclick: () => zu(false) }), szene);

    let lauf = 0, fertig = false;
    const spiele = (von2, bis, f, dann) => {
      cancelAnimationFrame(lauf); if (ruhig) { setze(d, f(bis)); return dann?.(); }
      const ab = performance.now(), n = () => { const t = Math.min(bis, von2 + (performance.now() - ab) / 1000); setze(d, f(t)); if (t < bis) lauf = requestAnimationFrame(n); else dann?.(); }; n();
    };
    const warte = () => spiele(GELANDET, LIEGT, stand, warte);
    const frei = () => { tippen.remove(); netz.inert = false; };
    function auf() { if (!tippen.isConnected) return; frei(); spiele(AUF, ENDE, stand); lesen.focus({ preventScroll: true }); }
    const ende = (w) => { cancelAnimationFrame(lauf); d.remove(); if (offen === abbruch) offen = null; ok(w); };
    const abbruch = () => { if (!fertig) { fertig = true; d.close(); } ende(false); };
    function zu(w) {
      if (fertig) return; fertig = true; const zugeklappt = tippen.isConnected; d.close();
      if (w || ruhig) return ende(w);
      // Ab hier ist es kein Fenster mehr, nur noch ein Bild, das wegfliegt. Die Seite darunter ist schon wieder bedienbar.
      tippen.remove(); d.setAttribute("open", ""); d.inert = true; d.classList.add("fliegt");
      const s = szene.getBoundingClientRect(), z = ziel()?.getBoundingClientRect(), x = z ? z.left + Math.min(z.width / 2, 60) - s.left - s.width / 2 : 0, y = z ? z.top + z.height / 2 - s.top - s.height / 2 : -innerHeight;
      spiele(zugeklappt ? 0.58 : 0, 1, (p) => heim(p, x, y), () => ende(false));
    }
    d.addEventListener("cancel", (e) => { e.preventDefault(); zu(false); });
    offen = abbruch; setze(d, stand(0)); document.body.append(d); d.showModal(); tippen.focus({ preventScroll: true });
    if (ruhig) { setze(d, stand(ENDE)); frei(); lesen.focus({ preventScroll: true }); } else spiele(0, LIEGT, stand, warte);
  });
}
