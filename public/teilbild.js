// Macht aus Frage und Antwort ein Bild zum Teilen, 4:5 bis höchstens 9:16. Entsteht nur im Browser, nichts davon geht an den Server.
// Die Farben sind fest die hellen aus app.css, damit das Bild überall gleich aussieht.
const B = 1080, H_MIN = 1350, H_MAX = 1920, RAND = 72, INNEN = 56, BREIT = B - 2 * RAND - 2 * INNEN;
const F = { grund: "#f3ede0", papier: "#fbf8f1", blase: "#eee6d5", tinte: "#2a2420", leise: "#6f6457", linie: "#e3d9c6", karton: "#c08a4a", braun: "#85561f" };
const SERIF = 'Newsreader, Georgia, serif', SANS = '"Instrument Sans", system-ui, sans-serif';

function lade(quelle) {
  return new Promise((ok, nein) => { const b = new Image(); b.onload = () => ok(b); b.onerror = () => nein(new Error("Bild nicht lesbar")); b.src = quelle; });
}
async function ausBlob(blob) {
  const u = URL.createObjectURL(blob);
  try { return await lade(u); } finally { URL.revokeObjectURL(u); }
}
// Manche Browser zeichnen ein SVG nur mit fester Größe.
async function karton(g) {
  const t = await (await fetch("/icons/zeichen.svg")).text();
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
function welle(x, a, b, c) {
  x.strokeStyle = F.karton; x.lineWidth = 3;
  for (const y of [b, b + 24]) { x.beginPath(); x.moveTo(a, y); x.lineTo(a + c, y); x.stroke(); }
  x.beginPath(); for (let i = 0; i <= c; i += 2) { const y = b + 12 - Math.cos((i / 22) * 2 * Math.PI) * 7; i ? x.lineTo(a + i, y) : x.moveTo(a, y); } x.stroke();
}

export async function teilbild({ frage, antwort, datei, mime, name, adresse }) {
  await Promise.all([document.fonts.load(`430 48px ${SERIF}`), document.fonts.load(`600 48px ${SERIF}`), document.fonts.load(`400 36px ${SANS}`)]).catch(() => {});
  const [kopf, werk] = await Promise.all([karton(480), datei ? ausBlob(new Blob([datei], { type: mime || "image/png" })) : null]);
  const c = document.createElement("canvas"), x = c.getContext("2d");

  // Erst messen, dann zeichnen: Die Schrift wird kleiner, bis alles in das höchste erlaubte Bild passt.
  const KOPF = 250, FUSS = 236, platz = H_MAX - KOPF - FUSS - 2 * INNEN;
  const fs = frage.length > 240 ? 32 : 38, fz = fs * 1.36;
  x.font = `400 ${fs}px ${SANS}`;
  const fl = zeilen(x, frage, BREIT - 80 - 72, 7), fb = Math.max(...fl.map((z) => x.measureText(z).width)) + 72, fh = fl.length * fz + 48;
  let as = 56, al = [], ah = 0, wh = 0;
  if (werk) wh = Math.min(BREIT * (werk.naturalHeight / werk.naturalWidth), platz - fh - 48);
  if (antwort) {
    const frei = platz - fh - 48 - (wh ? wh + 36 : 0);
    for (; ; as -= 2) { x.font = `430 ${as}px ${SERIF}`; al = zeilen(x, antwort, BREIT); if (al.length * as * 1.42 <= frei || as <= 32) break; }
    al = zeilen(x, antwort, BREIT, Math.floor(frei / (as * 1.42))); ah = al.length * as * 1.42;
  }
  const karte = 2 * INNEN + fh + 48 + ah + (ah && wh ? 36 : 0) + wh, hoch = Math.round(Math.min(H_MAX, Math.max(H_MIN, KOPF + karte + FUSS)));
  c.width = B; c.height = hoch;

  x.fillStyle = F.grund; x.fillRect(0, 0, B, hoch);
  const oben = Math.round(KOPF + (hoch - KOPF - FUSS - karte) / 2);
  x.save(); x.shadowColor = "rgb(80 55 20 / .16)"; x.shadowBlur = 44; x.shadowOffsetY = 18; x.fillStyle = F.papier; flaeche(x, RAND, oben, B - 2 * RAND, karte, [0, 0, 32, 32]); x.fill(); x.restore();
  x.drawImage(kopf, RAND + 36, oben - 196, 220, 220);
  x.fillStyle = F.papier; x.fillRect(RAND, oben, B - 2 * RAND, 26); welle(x, RAND, oben, B - 2 * RAND);

  const li = RAND + INNEN, re = B - li; let y = oben + INNEN + 12;
  x.fillStyle = F.blase; flaeche(x, re - fb, y, fb, fh, [34, 34, 8, 34]); x.fill();
  x.textBaseline = "alphabetic"; x.fillStyle = F.tinte; x.font = `400 ${fs}px ${SANS}`;
  fl.forEach((z, i) => x.fillText(z, re - fb + 36, y + 24 + fz * i + fs * 1.02));
  y += fh + 40;
  if (ah) { x.font = `430 ${as}px ${SERIF}`; al.forEach((z, i) => x.fillText(z, li, y + as * 1.42 * i + as * 1.04)); y += ah + (wh ? 36 : 0); }
  if (wh) {
    const wb = wh * (werk.naturalWidth / werk.naturalHeight), wx = (B - wb) / 2;
    x.fillStyle = "#fff"; x.fillRect(wx, y, wb, wh); x.drawImage(werk, wx, y, wb, wh); x.strokeStyle = F.linie; x.lineWidth = 2; x.strokeRect(wx, y, wb, wh);
  }

  const u = hoch - FUSS;
  x.textAlign = "center";
  x.fillStyle = F.leise; x.font = `400 27px ${SANS}`; x.fillText(`${werk ? "Gezeichnet" : "Geschrieben"} von einem Menschen, der eine KI spielt.`, B / 2, u + 76);
  x.fillStyle = F.tinte; x.font = `600 52px ${SERIF}`; x.fillText(name, B / 2, u + 142);
  x.fillStyle = F.braun; x.font = `400 31px ${SANS}`; x.fillText(adresse, B / 2, u + 188);
  return new Promise((ok, nein) => c.toBlob((b) => (b ? ok(b) : nein(new Error("Bild leer"))), "image/png"));
}
