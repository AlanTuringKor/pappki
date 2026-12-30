// Macht aus Frage und Antwort ein Bild zum Teilen, 4:5 bis höchstens 9:16. Entsteht nur im Browser, nichts davon geht an den Server.
// Die Farben sind fest die hellen aus app.css, damit das Bild überall gleich aussieht.
const B = 1080, H_MIN = 1350, H_MAX = 1920, RAND = 60, INNEN = 52, GESICHT = 66, EIN = GESICHT + 28, BREIT = B - 2 * RAND - 2 * INNEN, TEXT = BREIT - EIN, KANTE = 27;
const F = { grund: "#f2f0ed", papier: "#fefefd", blase: "#f2f0ed", tinte: "#211d19", leise: "#69635b", linie: "#e4e1dc", karton: "#c1935a" };
const SCHRIFT = "Chivo, system-ui, sans-serif", HAND = '"Shantell Sans", cursive';

function lade(quelle) {
  return new Promise((ok, nein) => { const b = new Image(); b.onload = () => ok(b); b.onerror = () => nein(new Error("Bild nicht lesbar")); b.src = quelle; });
}
async function ausBlob(blob) {
  const u = URL.createObjectURL(blob);
  try { return await lade(u); } finally { URL.revokeObjectURL(u); }
}
// Manche Browser zeichnen ein SVG nur mit fester Größe.
async function svg(pfad, g) {
  const t = await (await fetch(pfad)).text();
  return ausBlob(new Blob([t.replace("<svg ", `<svg width="${g}" height="${g}" `)], { type: "image/svg+xml" }));
}
// Bricht Text auf die Breite um. Absätze bleiben, überlange Wörter werden getrennt. Was nicht passt, endet mit "…".
function zeilen(x, text, breite, max = Infinity) {
  const l = [];
  for (const absatz of text.replace(/\n{3,}/g, "\n\n").split("\n")) {
    let z = "";
    for (let wort of absatz.split(/\s+/).filter(Boolean)) {
      if (z && x.measureText(z + " " + wort).width > breite) { l.push(z); z = ""; }
      if (z) { z += " " + wort; continue; }
      while (x.measureText(wort).width > breite) {
        const c = [...wort]; let n = c.length - 1; while (n > 1 && x.measureText(c.slice(0, n).join("")).width > breite) n--;
        l.push(c.slice(0, n).join("")); wort = c.slice(n).join("");
      }
      z = wort;
    }
    l.push(z);
  }
  if (l.length <= max) return l;
  const k = l.slice(0, Math.max(1, max)); let e = k.pop();
  while (e && x.measureText(e + " …").width > breite) e = [...e].slice(0, -1).join("");
  k.push(e.trimEnd() + " …"); return k;
}
const flaeche = (x, a, b, c, d, r) => { x.beginPath(); x.roundRect ? x.roundRect(a, b, c, d, r) : x.rect(a, b, c, d); };
// Die Schnittkante einer Wellpappe, wie unten am Eingabefeld
function kante(x, a, b, c) {
  x.strokeStyle = F.karton; x.lineWidth = 3.3;
  for (const y of [b + 3, b + 24]) { x.beginPath(); x.moveTo(a, y); x.lineTo(a + c, y); x.stroke(); }
  x.beginPath(); for (let i = 0; i <= c; i += 2) { const y = b + 13.5 + Math.cos((i / 36) * 2 * Math.PI) * 7.5; i ? x.lineTo(a + i, y) : x.moveTo(a, y); } x.stroke();
}
// „PappKI“ wie oben links auf der Seite: gedruckt, nur das „KI“ von Hand
function schriftzug(x, marke, name, y) {
  const ki = name.endsWith("KI"), vorn = ki ? name.slice(0, -2) : name;
  x.textAlign = "left"; x.fillStyle = F.tinte; x.font = `800 50px ${SCHRIFT}`; const v = x.measureText(vorn).width;
  x.font = `800 55px ${HAND}`; const k = ki ? x.measureText("KI").width + 3 : 0; let a = (B - 70 - 18 - v - k) / 2;
  x.drawImage(marke, a, y - 54, 70, 70); a += 88;
  x.font = `800 50px ${SCHRIFT}`; x.fillText(vorn, a, y);
  if (ki) { x.save(); x.translate(a + v + 3, y); x.rotate(-0.07); x.font = `800 55px ${HAND}`; x.fillText("KI", 0, 0); x.restore(); }
}

export async function teilbild({ frage, antwort, datei, mime, name, adresse }) {
  await Promise.all([document.fonts.load(`400 48px ${SCHRIFT}`), document.fonts.load(`800 48px ${SCHRIFT}`), document.fonts.load(`800 48px ${HAND}`)]).catch(() => {});
  const [gesicht, marke, werk] = await Promise.all([svg("/icons/klein.svg", 132), svg("/icons/marke.svg", 140), datei ? ausBlob(new Blob([datei], { type: mime || "image/png" })) : null]);
  const c = document.createElement("canvas"), x = c.getContext("2d");

  // Erst messen, dann zeichnen: Die Schrift wird kleiner, bis alles in das höchste erlaubte Bild passt.
  const KOPF = 84, FUSS = 252, platz = H_MAX - KOPF - FUSS - 2 * INNEN - KANTE;
  const fs = frage.length > 240 ? 32 : 38, fz = fs * 1.36;
  x.font = `400 ${fs}px ${SCHRIFT}`;
  const fl = zeilen(x, frage, BREIT - 80 - 72, 7), fb = Math.max(...fl.map((z) => x.measureText(z).width)) + 72, fh = fl.length * fz + 48;
  let as = 50, al = [], ah = 0, wh = 0;
  if (werk) wh = Math.min(TEXT * (werk.naturalHeight / werk.naturalWidth), platz - fh - 56);
  if (antwort) {
    const frei = platz - fh - 56 - (wh ? wh + 36 : 0);
    for (; ; as -= 2) { x.font = `400 ${as}px ${SCHRIFT}`; al = zeilen(x, antwort, TEXT); if (al.length * as * 1.46 <= frei || as <= 30) break; }
    al = zeilen(x, antwort, TEXT, Math.floor(frei / (as * 1.46))); ah = Math.max(GESICHT, al.length * as * 1.46);
  }
  const karte = 2 * INNEN + fh + 56 + ah + (ah && wh ? 36 : 0) + wh + KANTE, hoch = Math.round(Math.min(H_MAX, Math.max(H_MIN, KOPF + karte + FUSS)));
  c.width = B; c.height = hoch;

  x.fillStyle = F.grund; x.fillRect(0, 0, B, hoch);
  const oben = Math.round(KOPF + (hoch - KOPF - FUSS - karte) / 2), weit = B - 2 * RAND;
  x.save(); x.shadowColor = "rgb(33 29 25 / .1)"; x.shadowBlur = 48; x.shadowOffsetY = 16; x.fillStyle = F.papier; flaeche(x, RAND, oben, weit, karte, 44); x.fill(); x.restore();
  x.save(); flaeche(x, RAND, oben, weit, karte, 44); x.clip(); kante(x, RAND, oben + karte - KANTE, weit); x.restore();

  const li = RAND + INNEN, re = B - li; let y = oben + INNEN;
  x.fillStyle = F.blase; flaeche(x, re - fb, y, fb, fh, 40); x.fill();
  x.textBaseline = "alphabetic"; x.fillStyle = F.tinte; x.font = `400 ${fs}px ${SCHRIFT}`;
  fl.forEach((z, i) => x.fillText(z, re - fb + 36, y + 24 + fz * i + fs * 1.02));
  y += fh + 56;
  x.drawImage(gesicht, li, y, GESICHT, GESICHT);
  // Die erste Zeile steht auf der Höhe des Kartons daneben.
  if (ah) { const ab = y + Math.max(0, (GESICHT - as * 1.46) / 2); x.font = `400 ${as}px ${SCHRIFT}`; al.forEach((z, i) => x.fillText(z, li + EIN, ab + as * 1.46 * i + as * 1.07)); y += ah + (wh ? 36 : 0); }
  if (wh) {
    const wb = wh * (werk.naturalWidth / werk.naturalHeight), wx = li + EIN;
    x.save(); flaeche(x, wx, y, wb, wh, 28); x.fillStyle = "#fff"; x.fill(); x.clip(); x.drawImage(werk, wx, y, wb, wh); x.restore();
    x.strokeStyle = F.linie; x.lineWidth = 2; flaeche(x, wx, y, wb, wh, 28); x.stroke();
  }

  const u = hoch - FUSS;
  x.textAlign = "center"; x.fillStyle = F.leise; x.font = `400 28px ${SCHRIFT}`;
  x.fillText(`${werk ? "Gezeichnet" : "Geschrieben"} von einem Menschen, der eine KI spielt.`, B / 2, u + 74); x.fillText(adresse, B / 2, u + 204);
  schriftzug(x, marke, name, u + 152);
  return new Promise((ok, nein) => c.toBlob((b) => (b ? ok(b) : nein(new Error("Bild leer"))), "image/png"));
}
