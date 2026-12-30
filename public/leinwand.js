// Zeichenfläche mit Zoom, Stiftdruck, Handballenschutz, Ebenen und Verlauf. Kennt keine Knöpfe, die baut malen.js.
// Ein Browser-Zoom würde die ganze Seite vergrößern. Deshalb zoomt hier nur der Bogen, und zwar per CSS-Transform.
export const GROESSE = 2000;
const kl = (a, b, x) => Math.max(a, Math.min(b, x)), neu = (g = GROESSE) => { const c = document.createElement("canvas"); c.width = c.height = g; return c; };
const SPEICHER = 140e6; // So viele Bytes darf "Rückgängig" höchstens belegen

export const WERKZEUGE = {
  bleistift: { name: "Bleistift", d: 14, a: 0.9, druck: [0.55, 1.35], korn: true },
  stift: { name: "Stift", d: 18, a: 1, druck: [0.6, 1.3] },
  pinsel: { name: "Pinsel", d: 54, a: 1, druck: [0.08, 1.7], tempo: true },
  marker: { name: "Marker", d: 110, a: 0.45, druck: [1, 1], misch: "multiply" },
  radierer: { name: "Radierer", d: 90, a: 1, druck: [0.5, 1.4], weg: true },
  fuellen: { name: "Füllen", a: 1 },
  pipette: { name: "Pipette" },
};

export function leinwand({ geaendert = () => {}, sichtNeu = () => {}, farbeGenommen = () => {}, gemalt = () => {} }) {
  const el = document.createElement("div"), blatt = document.createElement("div"), ring = document.createElement("div"), lupe = document.createElement("div");
  el.className = "malbuehne"; blatt.className = "bogen"; ring.className = "ring"; lupe.className = "lupe"; el.append(blatt, ring, lupe);
  const strichC = neu(), sx = strichC.getContext("2d"), kopie = neu(), kx = kopie.getContext("2d");
  strichC.className = "strich"; blatt.style.width = blatt.style.height = GROESSE + "px";
  const o = { el, werkzeug: "stift", farbe: "#231f1c", glatt: 0.35, mitDruck: true, fingerMalt: true, stiftDa: false, ebenen: [], aktiv: null, radZoomt: false, rand: () => ({ l: 0, r: 0, o: 0, u: 0 }), wahl: Object.fromEntries(Object.entries(WERKZEUGE).map(([k, w]) => [k, { d: w.d, a: w.a }])) };

  // ---------- Ebenen ----------
  let zaehler = 0;
  const macheEbene = () => { const c = neu(); return { id: ++zaehler, name: "Ebene " + zaehler, c, x: c.getContext("2d"), an: true, voll: false }; }; // voll: Es steht etwas drauf
  function ordne() { blatt.replaceChildren(...o.ebenen.flatMap((e) => (e === o.aktiv ? [e.c, strichC] : [e.c]))); o.ebenen.forEach((e) => (e.c.style.visibility = e.an ? "visible" : "hidden")); geaendert(); }
  o.waehle = (e) => { o.aktiv = e; ordne(); };
  o.zeige = (e, an) => { e.an = an; ordne(); };
  o.neueEbene = () => { const e = macheEbene(), i = o.ebenen.indexOf(o.aktiv) + 1, alt = o.aktiv; const rein = () => { o.ebenen.splice(i, 0, e); o.aktiv = e; ordne(); }, raus = () => { o.ebenen.splice(o.ebenen.indexOf(e), 1); o.aktiv = alt; ordne(); }; rein(); schritt({ zurueck: raus, vor: rein, b: 0 }); };
  o.loescheEbene = (e) => {
    if (o.ebenen.length < 2) return o.leere(e);
    const i = o.ebenen.indexOf(e), raus = () => { o.ebenen.splice(o.ebenen.indexOf(e), 1); if (o.aktiv === e) o.aktiv = o.ebenen[Math.max(0, i - 1)]; ordne(); };
    raus(); schritt({ zurueck: () => { o.ebenen.splice(i, 0, e); o.aktiv = e; ordne(); }, vor: raus, b: GROESSE * GROESSE * 4 });
  };
  o.schiebeEbene = (e, um) => { const i = o.ebenen.indexOf(e), z = i + um; if (z < 0 || z >= o.ebenen.length) return; const t = () => { const a = o.ebenen.indexOf(e), b = a === i ? z : i; o.ebenen.splice(a, 1); o.ebenen.splice(b, 0, e); ordne(); }; t(); schritt({ zurueck: t, vor: t, b: 0 }); };
  o.leere = (e = o.aktiv) => aendere(e, [0, 0, GROESSE, GROESSE], () => e.x.clearRect(0, 0, GROESSE, GROESSE), null, false);
  o.leereAlles = () => { if (o.ebenen.length < 2) return o.leere(); const alt = o.ebenen, aktiv = o.aktiv, e = macheEbene(), weg = () => { o.ebenen = [e]; o.aktiv = e; ordne(); }; weg(); schritt({ zurueck: () => { o.ebenen = alt; o.aktiv = aktiv; ordne(); }, vor: weg, b: alt.length * GROESSE * GROESSE * 4 }); };
  const zusammen = (x) => { x.fillStyle = "#fff"; x.fillRect(0, 0, GROESSE, GROESSE); o.ebenen.forEach((e) => e.an && x.drawImage(e.c, 0, 0)); };

  // ---------- Verlauf: gemerkt wird nur das veränderte Rechteck, deshalb bleibt es auch nach vielen Strichen schnell ----------
  let zurueck = [], vor = [];
  function schritt(s) { zurueck.push(s); vor = []; let b = zurueck.reduce((n, x) => n + x.b, 0); while (b > SPEICHER && zurueck.length > 1) b -= zurueck.shift().b; geaendert(); }
  function aendere(e, [x, y, b, h], tu, vorher, voll = true) {
    x = Math.floor(kl(0, GROESSE - 1, x)); y = Math.floor(kl(0, GROESSE - 1, y)); b = Math.ceil(kl(1, GROESSE - x, b)); h = Math.ceil(kl(1, GROESSE - y, h));
    let alt = (vorher || e.x).getImageData(x, y, b, h), altVoll = e.voll; tu(); e.voll = voll;
    const tausch = () => { const jetzt = e.x.getImageData(x, y, b, h); e.x.putImageData(alt, x, y); alt = jetzt; [e.voll, altVoll] = [altVoll, e.voll]; if (o.ebenen.includes(e) && o.aktiv !== e) o.waehle(e); else geaendert(); };
    schritt({ zurueck: tausch, vor: tausch, b: b * h * 4 });
  }
  o.kannZurueck = () => zurueck.length > 0; o.kannVor = () => vor.length > 0;
  o.zurueck = () => { const s = zurueck.pop(); if (s) { s.zurueck(); vor.push(s); geaendert(); } };
  o.vor = () => { const s = vor.pop(); if (s) { s.vor(); zurueck.push(s); geaendert(); } };
  o.neu = () => { zaehler = 0; zurueck = []; vor = []; o.ebenen = [macheEbene()]; o.aktiv = o.ebenen[0]; ordne(); };
  o.leer = () => !o.ebenen.some((e) => e.an && e.voll);

  // ---------- Sicht: verschieben, zoomen, drehen. Der Browser selbst zoomt nicht mit ----------
  const s = { x: 0, y: 0, s: 1, r: 0 }; let passt = true, passS = 1;
  const setze = () => { blatt.style.transform = `translate(${s.x}px,${s.y}px) rotate(${s.r}rad) scale(${s.s})`; sichtNeu({ zoom: s.s / passS, grad: Math.round((s.r * 180) / Math.PI), passt }); };
  o.einpassen = (sanft) => {
    const b = el.clientWidth, h = el.clientHeight, r = o.rand(); if (!b || !h) return;
    passS = Math.max(0.05, Math.min((b - r.l - r.r) / GROESSE, (h - r.o - r.u) / GROESSE));
    s.s = passS; s.r = 0; s.x = r.l + (b - r.l - r.r - GROESSE * passS) / 2; s.y = r.o + (h - r.o - r.u - GROESSE * passS) / 2; passt = true;
    if (sanft) { blatt.classList.add("sanft"); setTimeout(() => blatt.classList.remove("sanft"), 220); } setze();
  };
  const lage = new ResizeObserver(() => { if (passt) o.einpassen(); else setze(); }); lage.observe(el);
  function zoome(px, py, f, w = 0, dx = 0, dy = 0) { // um den Punkt (px, py) der Bühne
    const z = kl(passS * 0.6, passS * 16, s.s * f), g = z / s.s, c = Math.cos(w) * g, n = Math.sin(w) * g, ax = s.x - px, ay = s.y - py;
    s.x = px + dx + ax * c - ay * n; s.y = py + dy + ax * n + ay * c; s.s = z; s.r += w; passt = false; setze();
  }
  const beruhige = () => { if (s.s < passS * 1.03) return o.einpassen(true); const v = Math.PI / 2, n = Math.round(s.r / v) * v; if (s.r !== n && Math.abs(s.r - n) < 0.1) zoome(el.clientWidth / 2, el.clientHeight / 2, 1, n - s.r); };
  const ort = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const aufBlatt = (e) => { const [a, b] = ort(e), dx = a - s.x, dy = b - s.y, c = Math.cos(-s.r), n = Math.sin(-s.r); return [(dx * c - dy * n) / s.s, (dx * n + dy * c) / s.s]; };

  // ---------- Striche ----------
  const korn = (() => { const c = neu(256), x = c.getContext("2d"), d = x.createImageData(256, 256); let z = 7; for (let i = 3; i < d.data.length; i += 4) { z = (z * 16807) % 2147483647; const q = (i >> 2) % 256, y = (i >> 2) >> 8; d.data[i] = z / 2147483647 + 0.16 * Math.sin(q * 0.9) * Math.sin(y * 0.8) > 0.34 ? 255 : 40; } x.putImageData(d, 0, 0); return c; })();
  const muster = (f) => { const c = neu(256), x = c.getContext("2d"); x.drawImage(korn, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = f; x.fillRect(0, 0, 256, 256); return x.createPattern(c, "repeat"); };
  let st = null;
  const breite = (e, w, p) => {
    const [a, b] = w.druck; if (!o.mitDruck) return 1;
    if (e.pointerType === "pen" && e.pressure > 0) return a + (b - a) * Math.pow(e.pressure, 0.8);
    if (!w.tempo || !st?.p.length) return 1;
    const q = st.p.at(-1), v = (Math.hypot(p[0] - q[0], p[1] - q[1]) * s.s) / Math.max(1, e.timeStamp - st.t); return kl(0.35, 1.25, 1.25 - v * 0.42); // Ohne Druckstift macht das Tempo den Strich dünner
  };
  function stueck(x, a, b, c) { // Kurve von der Mitte a–b zur Mitte b–c, die Breite wandert mit
    const v = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], n = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, (b[2] + c[2]) / 2], l = Math.hypot(n[0] - v[0], n[1] - v[1]);
    if (Math.abs(v[2] - n[2]) < 0.6) { x.lineWidth = b[2]; x.beginPath(); x.moveTo(v[0], v[1]); x.quadraticCurveTo(b[0], b[1], n[0], n[1]); x.stroke(); return; }
    const k = kl(2, 40, Math.ceil(l / 5)); let px = v[0], py = v[1];
    for (let i = 1; i <= k; i++) { const t = i / k, u = 1 - t, qx = u * u * v[0] + 2 * u * t * b[0] + t * t * n[0], qy = u * u * v[1] + 2 * u * t * b[1] + t * t * n[1]; x.lineWidth = v[2] + (n[2] - v[2]) * t; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy; }
  }
  const punkt = (x, p) => { x.beginPath(); x.arc(p[0], p[1], p[2] / 2, 0, 7); x.fill(); };
  const weite = (p) => { const r = p[2] / 2 + 3, k = st.box; k[0] = Math.min(k[0], p[0] - r); k[1] = Math.min(k[1], p[1] - r); k[2] = Math.max(k[2], p[0] + r); k[3] = Math.max(k[3], p[1] + r); };
  function beginne(e) {
    const w = WERKZEUGE[o.werkzeug], a = o.wahl[o.werkzeug], p = aufBlatt(e);
    st = { id: e.pointerId, art: e.pointerType, w, d: a.d, a: a.a, p: [], box: [1e9, 1e9, -1e9, -1e9], t: e.timeStamp, x: w.weg ? o.aktiv.x : sx, start: p };
    if (w.weg) { kx.clearRect(0, 0, GROESSE, GROESSE); kx.drawImage(o.aktiv.c, 0, 0); st.x.globalCompositeOperation = "destination-out"; }
    strichC.style.opacity = w.weg ? 1 : a.a; strichC.style.mixBlendMode = w.misch || "normal";
    st.x.strokeStyle = st.x.fillStyle = w.weg ? "#000" : w.korn ? muster(o.farbe) : o.farbe; st.x.lineCap = st.x.lineJoin = "round";
    const q = [...p, a.d * breite(e, w, p)]; st.p.push(q); weite(q); punkt(st.x, q); st.roh = p; warte(e);
  }
  function weiter(e) {
    const roh = aufBlatt(e); st.roh = roh;
    if (st.gerade) return linie(roh);
    const q = st.p.at(-1), g = o.glatt * 0.9, p = [q[0] + (roh[0] - q[0]) * (1 - g), q[1] + (roh[1] - q[1]) * (1 - g)];
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) * s.s < 0.7) return;
    fuege(p, q[2] + (st.d * breite(e, st.w, p) - q[2]) * 0.35); st.t = e.timeStamp;
  }
  function fuege(p, b) { const q = [p[0], p[1], b]; st.p.push(q); weite(q); const n = st.p.length; stueck(st.x, st.p[Math.max(0, n - 3)], st.p[n - 2], q); if (n === 2) stueck(st.x, st.p[0], st.p[0], q); }
  function linie(p) { // Am Ende stillhalten macht aus dem Strich eine gerade Linie
    sx.clearRect(0, 0, GROESSE, GROESSE); const a = st.start, b = [p[0], p[1], st.d]; sx.lineWidth = st.d; sx.beginPath(); sx.moveTo(a[0], a[1]); sx.lineTo(b[0], b[1]); sx.stroke(); st.box = [1e9, 1e9, -1e9, -1e9]; weite([a[0], a[1], st.d]); weite(b);
  }
  function warte(e) { // wird bei jeder Bewegung neu gestellt
    clearTimeout(st.halt); const x = e.clientX, y = e.clientY; if (st.ruhe && Math.hypot(x - st.ruhe[0], y - st.ruhe[1]) > 5) st.ruhe = null; st.ruhe ??= [x, y];
    const dort = st; st.halt = setTimeout(() => { if (st === dort && !st.w.weg && !st.gerade && st.p.length > 6 && Math.hypot(st.roh[0] - st.start[0], st.roh[1] - st.start[1]) * s.s > 40) { st.gerade = true; linie(st.roh); navigator.vibrate?.(8); } }, 520);
  }
  function verwirf() {
    if (!st) return; clearTimeout(st.halt); if (st.w.weg) { st.x.globalCompositeOperation = "copy"; st.x.drawImage(kopie, 0, 0); st.x.globalCompositeOperation = "source-over"; } sx.clearRect(0, 0, GROESSE, GROESSE); st = null;
  }
  function fertig() {
    clearTimeout(st.halt); if (!st.gerade) { const l = st.p.at(-1); if (st.p.length > 1) { fuege(st.roh, l[2]); const n = st.p.at(-1); st.x.lineWidth = n[2]; st.x.beginPath(); st.x.moveTo((l[0] + n[0]) / 2, (l[1] + n[1]) / 2); st.x.lineTo(n[0], n[1]); st.x.stroke(); } }
    const { w, a, box: k } = st, e = o.aktiv, r = [k[0], k[1], k[2] - Math.max(0, Math.floor(k[0])), k[3] - Math.max(0, Math.floor(k[1]))]; st.x.globalCompositeOperation = "source-over"; st = null;
    if (k[2] < 0 || k[3] < 0 || k[0] > GROESSE || k[1] > GROESSE) { sx.clearRect(0, 0, GROESSE, GROESSE); return; }
    if (w.weg) aendere(e, r, () => {}, kx, e.voll);
    else aendere(e, r, () => { e.x.globalAlpha = a; e.x.globalCompositeOperation = w.misch || "source-over"; e.x.drawImage(strichC, 0, 0); e.x.globalAlpha = 1; e.x.globalCompositeOperation = "source-over"; sx.clearRect(0, 0, GROESSE, GROESSE); });
    gemalt();
  }

  // ---------- Füllen und Pipette ----------
  function fuelle(e) {
    const p = aufBlatt(e).map(Math.floor), G = GROESSE; if (p[0] < 0 || p[1] < 0 || p[0] >= G || p[1] >= G) return;
    zusammen(kx); const d = kx.getImageData(0, 0, G, G).data, m = new Uint8Array(G * G), i0 = (p[1] * G + p[0]) * 4, [r, g, b] = [d[i0], d[i0 + 1], d[i0 + 2]];
    const gl = (i) => !m[i] && Math.abs(d[i * 4] - r) + Math.abs(d[i * 4 + 1] - g) + Math.abs(d[i * 4 + 2] - b) < 110, los = [p[1] * G + p[0]]; let x0 = G, y0 = G, x1 = 0, y1 = 0;
    while (los.length) {
      const i = los.pop(); if (!gl(i)) continue; const y = (i / G) | 0, z = y * G; let a = i, c = i; while (a > z && gl(a - 1)) a--; while (c < z + G - 1 && gl(c + 1)) c++;
      let ob = false, un = false; for (let k = a; k <= c; k++) { m[k] = 1; if (y > 0) { const f = gl(k - G); if (f && !ob) los.push(k - G); ob = f; } if (y < G - 1) { const f = gl(k + G); if (f && !un) los.push(k + G); un = f; } }
      x0 = Math.min(x0, a - z); x1 = Math.max(x1, c - z); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const R = 3; x0 = Math.max(0, x0 - R); y0 = Math.max(0, y0 - R); x1 = Math.min(G - 1, x1 + R); y1 = Math.min(G - 1, y1 + R); const w = x1 - x0 + 1, h = y1 - y0 + 1, bild = new ImageData(w, h), f = parseInt(o.farbe.slice(1), 16), a2 = new Uint8Array(w * h);
    // Die Füllung reicht ein paar Punkte unter die Linien, sonst bleibt ein heller Saum stehen.
    for (let y = 0; y < h; y++) for (let x = 0, nah = -99; x < w + R; x++) { if (x < w && m[(y + y0) * G + x + x0]) nah = x; if (x >= R && x - R < w && (x - nah <= 2 * R)) a2[y * w + x - R] = 1; }
    for (let x = 0; x < w; x++) for (let y = 0, nah = -99; y < h + R; y++) { if (y < h && a2[y * w + x]) nah = y; if (y >= R && y - nah <= 2 * R) { const i = ((y - R) * w + x) * 4; bild.data[i] = f >> 16; bild.data[i + 1] = (f >> 8) & 255; bild.data[i + 2] = f & 255; bild.data[i + 3] = 255; } }
    kx.clearRect(0, 0, G, G); kx.putImageData(bild, x0, y0); const eb = o.aktiv, a = o.wahl.fuellen.a;
    aendere(eb, [x0, y0, w, h], () => { eb.x.globalAlpha = a; eb.x.drawImage(kopie, 0, 0); eb.x.globalAlpha = 1; }); gemalt();
  }
  const probe = neu(1), px = probe.getContext("2d", { willReadFrequently: true }); let nimmt = null;
  function nimm(e) {
    const p = aufBlatt(e).map(Math.floor), [a, b] = ort(e); if (p[0] < 0 || p[1] < 0 || p[0] >= GROESSE || p[1] >= GROESSE) return;
    px.fillStyle = "#fff"; px.fillRect(0, 0, 1, 1); o.ebenen.forEach((k) => k.an && px.drawImage(k.c, -p[0], -p[1])); const d = px.getImageData(0, 0, 1, 1).data; nimmt = "#" + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, "0")).join("");
    lupe.style.cssText = `display:block;left:${a}px;top:${b}px;background:${nimmt}`;
  }

  // ---------- Finger, Stift und Maus ----------
  const finger = new Map(); let geste = null, tipp = null, leertaste = false, zieht = null, holt = null;
  const lageF = () => { const f = [...finger.values()].slice(0, 2); if (f.length < 2) return { x: f[0].x, y: f[0].y, d: 1, w: 0 }; const [a, b] = f; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, w: Math.atan2(b.y - a.y, b.x - a.x) }; };
  const los = (e) => { if (e.altKey && e.pointerType === "mouse") { holt = e.pointerId; return nimm(e); } if (o.werkzeug === "pipette") { holt = e.pointerId; return nimm(e); } if (o.werkzeug === "fuellen") return void (st = { id: e.pointerId, art: e.pointerType, w: {}, fuell: e }); beginne(e); };
  el.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {}
    if (e.pointerType === "mouse") { if (e.button === 1 || leertaste) { zieht = [e.clientX, e.clientY]; return; } if (e.button || !o.aktiv.an) return; return los(e); }
    if (e.pointerType === "pen") { // Der Stift hat Vorrang. Was die Hand vorher ausgelöst hat, verschwindet.
      if (!o.stiftDa) { o.stiftDa = true; o.fingerMalt = false; geaendert(); } if (st && st.art !== "pen") st.fuell ? (st = null) : verwirf(); finger.clear(); geste = tipp = null; return los(e);
    }
    if (st?.art === "pen" || holt !== null) return; // Handballen
    const [x, y] = ort(e); finger.set(e.pointerId, { x, y, x0: x, y0: y }); if (finger.size === 1) tipp = { n: 1, t: e.timeStamp, ruhig: true }; else if (tipp) tipp.n = Math.max(tipp.n, finger.size);
    if (finger.size === 1 && o.fingerMalt) return los(e);
    if (st) st.fuell ? (st = null) : verwirf(); geste = { ...lageF(), w0: 0 };
  });
  el.addEventListener("pointermove", (e) => {
    zeigRing(e);
    if (zieht) { zoome(0, 0, 1, 0, e.clientX - zieht[0], e.clientY - zieht[1]); zieht = [e.clientX, e.clientY]; return; }
    if (holt === e.pointerId) return nimm(e);
    if (st && st.id === e.pointerId) { if (st.fuell) return; for (const k of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) weiter(k); warte(e); }
    const f = finger.get(e.pointerId); if (!f) return; [f.x, f.y] = ort(e); if (tipp && Math.hypot(f.x - f.x0, f.y - f.y0) > 12) tipp.ruhig = false;
    if (!geste || (tipp?.ruhig && e.timeStamp - tipp.t < 260)) return;
    const n = lageF(), zwei = finger.size > 1; let w = zwei ? n.w - geste.w : 0; if (w > Math.PI) w -= 2 * Math.PI; if (w < -Math.PI) w += 2 * Math.PI;
    if (!geste.dreht) { geste.w0 += w; if (Math.abs(geste.w0) > 0.16) geste.dreht = true; w = 0; } // Erst ab einer deutlichen Drehung, sonst wackelt das Blatt beim Zoomen
    zoome(geste.x, geste.y, zwei ? n.d / geste.d : 1, w, n.x - geste.x, n.y - geste.y); geste = { ...n, w0: geste.w0, dreht: geste.dreht };
  });
  const auf = (e, ab) => {
    if (zieht) { zieht = null; return; }
    if (holt === e.pointerId) { holt = null; lupe.style.display = "none"; if (nimmt && !ab) { o.farbe = nimmt; farbeGenommen(nimmt); } nimmt = null; }
    if (st && st.id === e.pointerId) { if (st.fuell) { const f = st.fuell; st = null; if (!ab) fuelle(f); } else if (ab) verwirf(); else fertig(); }
    if (!finger.delete(e.pointerId)) return;
    if (finger.size) { geste = geste && { ...lageF(), w0: 0 }; return; }
    if (geste) { const t = tipp; geste = null; if (!ab && t?.ruhig && e.timeStamp - t.t < 400 && t.n > 1) return t.n === 2 ? o.zurueck() : o.vor(); beruhige(); }
  };
  el.addEventListener("pointerup", (e) => auf(e)); el.addEventListener("pointercancel", (e) => auf(e, true));
  el.addEventListener("wheel", (e) => { if (!e.ctrlKey && !o.radZoomt) return; e.preventDefault(); const [x, y] = ort(e); if (e.ctrlKey || !e.shiftKey) zoome(x, y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); else zoome(0, 0, 1, 0, -e.deltaY, 0); clearTimeout(o.ruht); o.ruht = setTimeout(beruhige, 180); }, { passive: false });
  for (const n of ["gesturestart", "gesturechange", "contextmenu", "touchstart"]) el.addEventListener(n, (e) => e.cancelable && !e.target.closest?.("button") && e.preventDefault(), { passive: false }); // Safari würde sonst die ganze Seite zoomen
  el.addEventListener("pointerleave", () => (ring.style.display = "none"));
  function zeigRing(e) { const d = o.wahl[o.werkzeug].d; if (e.pointerType === "touch" || !d) { ring.style.display = "none"; return; } const [x, y] = ort(e), g = Math.max(4, d * s.s); ring.style.cssText = `display:block;left:${x}px;top:${y}px;width:${g}px;height:${g}px`; }
  o.zeigGroesse = () => { const g = Math.max(3, o.wahl[o.werkzeug].d * s.s); ring.style.cssText = `display:block;left:50%;top:50%;width:${g}px;height:${g}px`; clearTimeout(o.ringZeit); o.ringZeit = setTimeout(() => (ring.style.display = "none"), 700); };
  o.taste = (an) => { leertaste = an; el.classList.toggle("greift", an); };

  // ---------- Ergebnis ----------
  o.bild = async () => {
    zusammen(kx); let c = kopie, b = await new Promise((r) => c.toBlob(r, "image/png")); // Der Server nimmt höchstens 1 MB
    for (let g = GROESSE, q = 0.92; b.size > 900e3; g *= 0.85, q -= 0.03) { c = neu(Math.round(g)); const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(kopie, 0, 0, c.width, c.height); b = await new Promise((r) => c.toBlob(r, "image/jpeg", q)); }
    return { d: new Uint8Array(await b.arrayBuffer()), jpg: b.type === "image/jpeg" };
  };
  o.klein = (e, c) => { const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(e.c, 0, 0, c.width, c.height); };
  o.abschliessen = () => { if (st && !st.fuell) fertig(); }; // Zeit um, während noch gemalt wird
  o.frei = () => { lage.disconnect(); clearTimeout(st?.halt); st = null; for (const c of [strichC, kopie, ...o.ebenen.map((e) => e.c)]) c.width = c.height = 0; zurueck = []; vor = []; }; // iPads geben den Speicher sonst erst spät zurück
  o.neu(); return o;
}
