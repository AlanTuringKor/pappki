// Zeichenbrett für gezeichnete Antworten.
import { h, ikon } from "./dom.js";
const FARBEN = [["#231f1c", "Schwarz"], ["#8b8580", "Grau"], ["#ffffff", "Weiß"], ["#d6402f", "Rot"], ["#f08a24", "Orange"], ["#f7ce3e", "Gelb"], ["#4b9b4f", "Grün"], ["#2f74c4", "Blau"], ["#8250b4", "Lila"], ["#f3a6b8", "Rosa"], ["#8a5a30", "Braun"], ["#f1c9a0", "Beige"]];
const G = 1000;

export function brett() {
  const c = h("canvas", { width: G, height: G, "aria-label": "Zeichenfläche", role: "img" }), x = c.getContext("2d", { willReadFrequently: false });
  let striche = [], weg = [], farbe = FARBEN[0][0], dick = 12, radier = false, akt = null;
  const zeige = (s) => {
    x.strokeStyle = x.fillStyle = s.f; x.lineWidth = s.d; x.lineCap = x.lineJoin = "round";
    const p = s.p;
    if (p.length < 2) { x.beginPath(); x.arc(p[0][0], p[0][1], s.d / 2, 0, 7); x.fill(); return; }
    x.beginPath(); x.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
    x.lineTo(p.at(-1)[0], p.at(-1)[1]); x.stroke();
  };
  const alles = () => { x.fillStyle = "#fff"; x.fillRect(0, 0, G, G); striche.forEach((s) => (s.leer ? (x.fillStyle = "#fff", x.fillRect(0, 0, G, G)) : zeige(s))); knoepfe(); };
  const ort = (e) => { const r = c.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * G, ((e.clientY - r.top) / r.height) * G]; };
  c.addEventListener("pointerdown", (e) => {
    if (e.button || akt) return;
    e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch {}
    akt = { id: e.pointerId, f: radier ? "#fff" : farbe, d: radier ? dick * 2.2 : dick, p: [ort(e)] }; weg = []; zeige(akt);
  });
  c.addEventListener("pointermove", (e) => {
    if (!akt || e.pointerId !== akt.id) return;
    for (const k of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const p = ort(k), q = akt.p.at(-1);
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 2.5) continue;
      akt.p.push(p); zeige({ ...akt, p: akt.p.slice(-3) });
    }
  });
  const ende = (e) => { if (akt && e.pointerId === akt.id) { striche.push(akt); akt = null; alles(); } };
  c.addEventListener("pointerup", ende); c.addEventListener("pointercancel", ende);

  const fb = FARBEN.map(([f, n]) => h("button", { type: "button", style: `background:${f}`, title: n, "aria-label": n, onclick: () => { farbe = f; radier = false; knoepfe(); } }));
  const db = [5, 12, 26, 60].map((d, i) => h("button", { type: "button", title: `Stiftbreite ${i + 1}`, "aria-label": `Stiftbreite ${i + 1}`, onclick: () => { dick = d; knoepfe(); } }, h("i", { style: `width:${5 + i * 6}px;height:${5 + i * 6}px` })));
  const rad = h("button", { type: "button", title: "Radierer", "aria-label": "Radierer", onclick: () => { radier = !radier; knoepfe(); } }, ikon("radierer"));
  const zur = h("button", { type: "button", title: "Rückgängig", "aria-label": "Rückgängig", onclick: () => { if (striche.length) { weg.push(striche.pop()); alles(); } } }, ikon("zurueck"));
  const vor = h("button", { type: "button", title: "Wiederholen", "aria-label": "Wiederholen", onclick: () => { if (weg.length) { striche.push(weg.pop()); alles(); } } }, ikon("vor"));
  const lee = h("button", { type: "button", title: "Alles löschen", "aria-label": "Alles löschen", onclick: () => { if (striche.length) { striche.push({ leer: true }); weg = []; alles(); } } }, ikon("muell"));
  function knoepfe() {
    fb.forEach((b, i) => b.setAttribute("aria-pressed", !radier && FARBEN[i][0] === farbe));
    db.forEach((b, i) => b.setAttribute("aria-pressed", [5, 12, 26, 60][i] === dick));
    rad.setAttribute("aria-pressed", radier); zur.disabled = !striche.length; vor.disabled = !weg.length;
  }
  alles();
  const el = h("div", { class: "brett" }, c, h("div", { class: "farben" }, fb), h("div", { class: "stifte" }, db, h("span", { class: "trenn" }), rad, zur, vor, lee));
  el.leer = () => !striche.length || !!striche.at(-1).leer;
  el.datei = async () => {
    let b = await new Promise((r) => c.toBlob(r, "image/png")), jpg = false;
    if (b.size > 900000) { b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85)); jpg = true; }
    return { d: new Uint8Array(await b.arrayBuffer()), jpg };
  };
  return el;
}
