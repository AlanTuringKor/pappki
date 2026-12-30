import { DurableObject } from "cloudflare:workers";
import { FUNKTIONEN, PREISE, STARTCREDITS, DENKZEIT, MEHRZEIT, MINDESTALTER } from "../public/einstellungen.js";
import { FRAGEN } from "../public/fragen.js";
import { klingtNachKrise } from "../public/krise.js";

const MODI = ["text", "image", "draw", "voice"];
const AB18 = new Set(["image", "voice"]);
const AN = {
  text: true, image: FUNKTIONEN.bild, draw: FUNKTIONEN.zeichnung, voice: FUNKTIONEN.stimme,
};
const GRUENDE = ["beleidigung", "hass", "sexuell", "gewalt", "daten", "echteki", "spam", "anderes"];
const MIN = 60e3, STD = 60 * MIN, TAG = 24 * STD;
const WARTEN_MAX = TAG;            // so lange wartet eine Frage auf eine freie PappKI
const ABHOLEN_MAX = 7 * TAG;       // so lange liegt eine fertige Antwort bereit, bis sie im Browser angekommen ist
const BLOB_MAX = 1_000_000;        // größte Bild- oder Tondatei in Bytes
const LEBT = 2 * MIN;              // ohne Lebenszeichen seit dieser Zeit zählt eine Verbindung nicht mehr als online
const GESPERRTE_NAMEN = /hitler|nazi|himmler|goebbels|göbbels|heil|admin|operator|betreiber|pappki|fakeki|support|nigg|neger|kanak|fotz|hure|fick|\b88\b|1488/i;

const enc = new TextEncoder(), dec = new TextDecoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const zufall = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sauber = (t, max) => String(t ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, max);

function berlinTag(ts = Date.now()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(ts);
}
export function woche(ts = Date.now()) {
  const d = new Date(berlinTag(ts) + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return "w" + d.toISOString().slice(0, 10);
}

// Die Nummer, unter der jemand für andere zu sehen ist: neben seinen Antworten und ohne Namen auch in der Rangliste.
const nummer = (uid) => parseInt(uid.slice(0, 4), 16) % 9000 + 1000;

export class Lobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.verb = new Map();      // WebSocket -> Zustand
    this.fragen = new Map();    // offene Fragen, dazu in der Tabelle "frage". Übungsfragen stehen nur hier.
    this.nutzer = new Map();    // Zwischenspeicher der Konten
    this.ips = new Map();
    this.zaehler = new Map();
    this.rangCache = new Map();
    ctx.blockConcurrencyWhile(async () => {
      this.tabellen(); this.ladeFragen();
      let k = await ctx.storage.get("siegel");
      if (!k) { k = crypto.getRandomValues(new Uint8Array(32)); await ctx.storage.put("siegel", k); }
      this.salz = hex(k);
      this.siegel = await crypto.subtle.importKey("raw", k, "AES-GCM", false, ["encrypt", "decrypt"]);
      if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now() + 6 * STD);
    });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    for (const ws of ctx.getWebSockets()) {
      const a = ws.deserializeAttachment() || {};
      this.verb.set(ws, { uid: a.uid || null, dienst: a.dienst || null, frei: Date.now(), job: null, fehl: 0, tok: 40, tz: a.t || 0, ip: a.ip }); // tz nicht auf jetzt setzen, sonst wirken tote Verbindungen nach dem Aufwachen lebendig
    }
    this.weiter();
  }

  tabellen() {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS nutzer(id TEXT PRIMARY KEY, schluessel TEXT, nick TEXT DEFAULT '', adult INT DEFAULT 0, rr INT DEFAULT 1,
        credits INT DEFAULT 0, gratis INT DEFAULT 1, verwarnt INT DEFAULT 0, pause INT DEFAULT 0, neu INT, da INT) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS rang(p TEXT, m TEXT, uid TEXT, n INT, PRIMARY KEY(p,m,uid)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS marke(id TEXT PRIMARY KEY, ts INT) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS sperre(uid TEXT, anderer TEXT, ts INT, PRIMARY KEY(uid,anderer)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS post(id INTEGER PRIMARY KEY, uid TEXT, ts INT, art TEXT, daten TEXT, neu INT DEFAULT 1);
      CREATE INDEX IF NOT EXISTS post_uid ON post(uid);
      CREATE TABLE IF NOT EXISTS nachfrage(id TEXT PRIMARY KEY, ts INT, von TEXT, an TEXT, modus TEXT, preis INT, frage TEXT, vorfrage TEXT, vorantwort TEXT,
        status TEXT, antwort TEXT, mime TEXT, datei BLOB, ats INT) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS meldung(id INTEGER PRIMARY KEY, ts INT, von TEXT, gegen TEXT, seite TEXT, modus TEXT, grund TEXT, notiz TEXT,
        frage TEXT, antwort TEXT, mime TEXT, datei BLOB, status TEXT DEFAULT 'offen', einspruch TEXT DEFAULT '');
      CREATE TABLE IF NOT EXISTS geteilt(id TEXT PRIMARY KEY, ts INT, uid TEXT, modus TEXT, frage TEXT, antwort TEXT, mime TEXT, datei BLOB) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS zurueck(uid TEXT, qid TEXT, ts INT, PRIMARY KEY(uid,qid)) WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS frage(id TEXT PRIMARY KEY, cid TEXT, ts INT, von TEXT, modus TEXT, text TEXT, vorfrage TEXT, vorantwort TEXT, sek INT, preis INT, gratis INT,
        status TEXT DEFAULT 'offen', antwort TEXT, mime TEXT, datei BLOB, ats INT, dauer INT, tok TEXT, name TEXT) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS frage_von ON frage(von);
      CREATE TABLE IF NOT EXISTS zahl(tag TEXT, k TEXT, n INT, PRIMARY KEY(tag,k)) WITHOUT ROWID;
    `);
    // Spalten, die später dazugekommen sind
    if (!this.sql.exec("SELECT 1 FROM pragma_table_info('frage') WHERE name='nr'").toArray().length) this.sql.exec("ALTER TABLE frage ADD COLUMN nr INT");
  }

  // Offene Fragen überstehen einen Neustart. Wer gerade daran saß, ist danach nicht mehr bekannt, deshalb warten sie wieder.
  ladeFragen() {
    for (const r of this.sql.exec("SELECT id,cid,ts,von,modus,text,vorfrage,vorantwort,sek,preis,gratis FROM frage WHERE status='offen' ORDER BY ts").toArray())
      this.fragen.set(r.id, {
        id: r.id, cid: r.cid, von: r.von, modus: r.modus, text: r.text, vor: r.vorfrage || r.vorantwort ? { f: r.vorfrage, a: r.vorantwort } : null,
        sek: r.sek, preis: r.preis, gratis: !!r.gratis, neu: r.ts, status: "wartet", nicht: new Map(),
      });
  }

  // ---------- Verbindungen ----------

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/ws") {
      const [client, server] = Object.values(new WebSocketPair());
      // Nur ein gekürzter Prüfwert der IP-Adresse, als Schutz vor massenhaft neuen Konten. Er wird nicht gespeichert.
      let roh = req.headers.get("CF-Connecting-IP") || "";
      if (roh.includes(":")) roh = roh.split(":").slice(0, 4).join(":"); // IPv6: ein Anschluss hat viele Adressen
      const ip = hex(await crypto.subtle.digest("SHA-256", enc.encode(this.salz + berlinTag() + roh))).slice(0, 12);
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({ ip, t: Date.now() });
      this.verb.set(server, {
        uid: null, dienst: null, frei: 0, job: null, fehl: 0, tok: 40, tz: Date.now(),
        ip,
      });
      return new Response(null, { status: 101, webSocket: client });
    }
    return this.http(url, req);
  }

  sende(ws, o) { try { ws.send(JSON.stringify(o)); } catch {} }
  sendeDatei(ws, kopf, daten) {
    const k = enc.encode(JSON.stringify(kopf)), d = new Uint8Array(daten);
    const out = new Uint8Array(5 + k.length + d.length);
    out[0] = 1; new DataView(out.buffer).setUint32(1, k.length); out.set(k, 5); out.set(d, 5 + k.length);
    try { ws.send(out); } catch {}
  }
  *sockets(uid) { for (const [ws, v] of this.verb) if (v.uid === uid) yield ws; }
  anAlle(uid, o) { let n = 0; for (const ws of this.sockets(uid)) { this.sende(ws, o); n++; } return n; }
  merke(ws) { const v = this.verb.get(ws); try { ws.serializeAttachment({ uid: v.uid, dienst: v.dienst, ip: v.ip, t: Date.now() }); } catch {} }

  async webSocketMessage(ws, msg) {
    const v = this.verb.get(ws);
    if (!v) return;
    if (typeof msg !== "string") {
      const b = new Uint8Array(msg);
      if (b.length < 6 || b.length > BLOB_MAX + 20000) return this.sende(ws, { t: "fehler", c: "zugross" });
      const n = new DataView(b.buffer, b.byteOffset).getUint32(1);
      if (n > 20000) return;
      let k; try { k = JSON.parse(dec.decode(b.subarray(5, 5 + n))); } catch { return; }
      k.datei = b.slice(5 + n);
      return this.eingang(ws, v, k);
    }
    if (msg.length > 40000) return;
    let m; try { m = JSON.parse(msg); } catch { return; }
    if (!m || typeof m !== "object") return;
    delete m.datei;
    return this.eingang(ws, v, m);
  }

  async eingang(ws, v, m) {
    const jetzt = Date.now();
    v.tok = Math.min(40, v.tok + (jetzt - v.tz) / 250); v.tz = jetzt;
    if (v.tok < 1) return this.sende(ws, { t: "fehler", c: "zuschnell" });
    v.tok--;
    if (m.t === "hallo") return this.hallo(ws, v, m);
    if (m.t === "start") return this.start(ws, v);
    if (m.t === "rang") return this.rang(ws, v, m);
    const u = v.uid && this.konto(v.uid);
    if (!u) return this.sende(ws, { t: "gast" });
    const f = this["m_" + m.t];
    if (typeof f === "function") {
      try { await f.call(this, ws, v, u, m); } catch (e) { console.error(m.t, e); this.sende(ws, { t: "fehler", c: "intern" }); }
    }
    this.weiter();
  }

  async webSocketClose(ws, code) { this.weg(ws); try { ws.close(code === 1006 || code === 1005 ? 1000 : code); } catch {} }
  async webSocketError(ws) { this.weg(ws); }

  weg(ws) {
    const v = this.verb.get(ws);
    if (!v) return;
    this.verb.delete(ws);
    if (v.job) this.jobZurueck(v.job, v.uid, false);
    this.weiter();
  }

  // ---------- Konten ----------

  konto(uid) {
    let u = this.nutzer.get(uid);
    if (!u) {
      const r = this.sql.exec("SELECT * FROM nutzer WHERE id=?", uid).toArray()[0];
      if (!r) return null;
      u = { ...r, sperren: new Set(this.sql.exec("SELECT anderer FROM sperre WHERE uid=?", uid).toArray().map((x) => x.anderer)) };
      if (this.nutzer.size > 5000) for (const k of this.nutzer.keys()) {
        if (this.nutzer.size <= 4000) break;
        this.nutzer.delete(k);
      }
      this.nutzer.set(uid, u);
    }
    return u;
  }
  // Credits, die für offene Fragen reserviert sind. Abgebucht wird erst, wenn die Antwort da ist.
  belegt(uid) { let n = 0; for (const q of this.fragen.values()) if (q.von === uid) n += q.preis; return n; }
  setze(u, felder) {
    Object.assign(u, felder);
    const k = Object.keys(felder);
    this.sql.exec(`UPDATE nutzer SET ${k.map((x) => x + "=?").join(",")} WHERE id=?`, ...k.map((x) => felder[x]), u.id);
  }
  ich(u) {
    const p = u.pause > Date.now() ? u.pause : 0;
    let m = null;
    if (p) m = this.sql.exec("SELECT id, grund, einspruch FROM meldung WHERE gegen=? AND status!='unbegruendet' ORDER BY id DESC LIMIT 1", u.id).toArray()[0] || null;
    return {
      t: "ich", nick: u.nick, adult: !!u.adult, rr: !!u.rr, credits: u.credits - this.belegt(u.id), gratis: !!u.gratis, pause: p, sperrgrund: m,
      neu: this.sql.exec("SELECT COUNT(*) n FROM post WHERE uid=? AND neu=1", u.id).one().n,
    };
  }
  meld(u) { this.anAlle(u.id, this.ich(u)); }

  async hallo(ws, v, m) {
    if (typeof m.uid !== "string" || typeof m.key !== "string") { if (m.neu) this.zaehl("besuche"); return this.sende(ws, { t: "gast" }); }
    const u = this.konto(m.uid);
    if (!u || hex(await crypto.subtle.digest("SHA-256", enc.encode(m.key))) !== u.schluessel) return this.sende(ws, { t: "gast", falsch: true });
    v.uid = u.id; this.merke(ws);
    if (berlinTag(u.da) !== berlinTag()) { this.setze(u, { da: Date.now() }); this.zaehl("wiederkehrer"); }
    if (m.neu) this.zaehl("besuche");
    this.sende(ws, this.ich(u));
    for (const r of this.sql.exec("SELECT * FROM frage WHERE von=? AND status='fertig' ORDER BY ats", u.id).toArray()) this.liefere(ws, this.antwortVon(r));
    const offen = [];
    for (const q of this.fragen.values()) if (q.von === u.id) offen.push([q.id, q.status === "wartet" ? "wartet" : "denkt", q.cid, this.imDienst(q), q.text, q.ki ? nummer(q.ki) : 0, !!q.mehr]);
    this.sende(ws, { t: "offen", q: offen }); // zuletzt: Danach schickt der Browser, was sich ohne Verbindung angesammelt hat
    const z = this.sql.exec("SELECT qid FROM zurueck WHERE uid=?", u.id).toArray().map((x) => x.qid);
    if (z.length) { this.sende(ws, { t: "zurueck", q: z }); this.sql.exec("DELETE FROM zurueck WHERE uid=?", u.id); }
  }

  async start(ws, v) {
    if (v.uid) return;
    const jetzt = Date.now(), alt = (this.ips.get(v.ip) || []).filter((t) => t > jetzt - STD);
    if (alt.length >= 200) return this.sende(ws, { t: "fehler", c: "zuviele" });
    alt.push(jetzt); this.ips.set(v.ip, alt);
    if (this.ips.size > 5000) this.ips.delete(this.ips.keys().next().value);
    const uid = zufall(8), key = zufall(12);
    this.sql.exec("INSERT INTO nutzer(id,schluessel,credits,neu,da) VALUES(?,?,?,?,?)", uid,
      hex(await crypto.subtle.digest("SHA-256", enc.encode(key))), STARTCREDITS, jetzt, jetzt);
    v.uid = uid; this.merke(ws);
    this.zaehl("neue");
    this.sende(ws, { t: "konto", uid, key });
    this.sende(ws, this.ich(this.konto(uid)));
    this.sende(ws, { t: "offen", q: [] });
  }

  m_setze(ws, v, u, m) {
    const f = {};
    if (typeof m.nick === "string") {
      const n = [...sauber(m.nick, 60).replace(/\s+/g, " ")].slice(0, 12).join("");
      if (n && GESPERRTE_NAMEN.test(n.replace(/[\s._-]/g, ""))) return this.sende(ws, { t: "fehler", c: "nick" });
      f.nick = n;
    }
    if (typeof m.adult === "boolean") f.adult = m.adult ? 1 : 0;
    if (typeof m.rr === "boolean") f.rr = m.rr ? 1 : 0;
    if (Object.keys(f).length) this.setze(u, f);
    if (f.adult === 0) for (const [w, x] of this.verb) if (x.uid === u.id && x.dienst) { x.dienst = x.dienst.filter((k) => !AB18.has(k)); this.merke(w); }
    this.rangCache.clear();
    this.meld(u);
  }

  m_weg(ws, v, u) {
    for (const q of [...this.fragen.values()]) if (q.von === u.id) this.frageEnde(q, "weg");
    for (const t of ["rang", "sperre", "post", "geteilt", "zurueck"]) this.sql.exec(`DELETE FROM ${t} WHERE uid=?`, u.id);
    this.sql.exec("DELETE FROM sperre WHERE anderer=?", u.id);
    this.sql.exec("DELETE FROM frage WHERE von=?", u.id);
    for (const r of this.sql.exec("SELECT * FROM nachfrage WHERE von=? OR an=?", u.id, u.id).toArray()) {
      if (r.an === u.id && r.status === "offen") this.nachfrageZurueck(r, "abgelehnt");
      this.sql.exec("DELETE FROM nachfrage WHERE id=?", r.id);
    }
    this.sql.exec("DELETE FROM nutzer WHERE id=?", u.id);
    this.nutzer.delete(u.id); this.rangCache.clear();
    for (const s of [...this.sockets(u.id)]) {
      const x = this.verb.get(s);
      if (x.job) this.jobZurueck(x.job, x.uid, false);
      x.uid = null; x.dienst = null; x.job = null; this.merke(s);
      this.sende(s, { t: "geloescht" });
    }
  }

  // ---------- Siegel: verschlüsselter Beleg je Antwort, damit nichts dauerhaft gespeichert werden muss ----------

  async beleg(o) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, this.siegel, enc.encode(JSON.stringify(o))));
    const r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12);
    return b64(r);
  }
  async oeffne(tok, uid) {
    try {
      const r = unb64(String(tok).slice(0, 2000));
      const o = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: r.slice(0, 12) }, this.siegel, r.slice(12))));
      if (o.f !== uid && o.k !== uid) return null;
      o.anderer = o.f === uid ? o.k : o.f; o.seite = o.f === uid ? "frage" : "antwort";
      return o;
    } catch { return null; }
  }
  async abdruck(frage, antwort, datei) {
    const a = enc.encode(frage + "\u0000" + (antwort || "") + "\u0000"), d = datei ? new Uint8Array(datei) : new Uint8Array(0);
    const x = new Uint8Array(a.length + d.length); x.set(a); x.set(d, a.length);
    return b64((await crypto.subtle.digest("SHA-256", x)).slice(0, 12));
  }

  // ---------- Fragen ----------

  darf(u, ws) {
    if (u.pause > Date.now()) { this.sende(ws, this.ich(u)); this.sende(ws, { t: "fehler", c: "pause" }); return false; }
    return true;
  }

  m_frage(ws, v, u, m) {
    const nein = (c) => this.sende(ws, { t: "frage_nein", cid: m.cid, c });
    if (!this.darf(u, ws)) return nein("pause");
    const modus = m.modus, stufe = DENKZEIT[m.denk | 0];
    if (!MODI.includes(modus) || !AN[modus] || !stufe) return nein("modus");
    if (AB18.has(modus) && !u.adult) return nein("alter");
    const text = sauber(m.text, 1000);
    if (!text) return nein("leer");
    if (klingtNachKrise(text)) return nein("krise");
    const offen = [...this.fragen.values()].filter((q) => q.von === u.id);
    if (offen.length >= 3) return nein("offen");
    let preis = PREISE[modus] + stufe.plus, gratis = false;
    if (modus === "text" && u.gratis && !stufe.plus && !offen.some((q) => q.gratis)) { gratis = true; preis = 0; }
    if (u.credits - this.belegt(u.id) < preis) return nein("credits");
    const q = {
      id: zufall(8), cid: sauber(m.cid, 20), von: u.id, modus, text, vor: m.vor && typeof m.vor === "object" ? { f: sauber(m.vor.f, 1000), a: sauber(m.vor.a, 1500) } : null,
      sek: modus === "draw" ? stufe.zeichnen : stufe.sek, preis, gratis, neu: Date.now(), status: "wartet", nicht: new Map(),
    };
    this.fragen.set(q.id, q);
    this.sql.exec("INSERT INTO frage(id,cid,ts,von,modus,text,vorfrage,vorantwort,sek,preis,gratis) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      q.id, q.cid, q.neu, q.von, q.modus, q.text, q.vor?.f || "", q.vor?.a || "", q.sek, q.preis, q.gratis ? 1 : 0);
    this.zaehl("fragen"); this.zaehl("fragen_" + modus);
    this.sende(ws, { t: "frage_ok", cid: m.cid, qid: q.id, text });
    this.meld(u);
    this.verteile();
    if (q.status === "wartet") this.sende(ws, { t: "stand", qid: q.id, s: "wartet", dienst: this.imDienst(q) });
  }

  m_abbruch(ws, v, u, m) {
    const q = this.fragen.get(m.qid);
    if (q && q.von === u.id) this.frageEnde(q, "abgebrochen");
    else if (!q) this.m_erhalten(ws, v, u, m); // schon beantwortet, aber nicht mehr gewollt
  }
  // Der Browser hat die Antwort gespeichert, also braucht der Server sie nicht mehr.
  m_erhalten(ws, v, u, m) { this.sql.exec("DELETE FROM frage WHERE id=? AND von=? AND status='fertig'", String(m.qid), u.id); }

  imDienst(q) {
    let n = 0;
    for (const [, v] of this.verb) if (v.dienst && v.uid !== q.von && v.dienst.includes(q.modus)) n++;
    return n;
  }
  passt(q, v) {
    if (!v.dienst || !v.uid || v.uid === q.von || !v.dienst.includes(q.modus) || (q.nicht.get(v.uid) || 0) > Date.now()) return false;
    const k = this.konto(v.uid), f = this.konto(q.von);
    if (!k || !f || k.pause > Date.now()) return false;
    if (AB18.has(q.modus) && !k.adult) return false;
    return !k.sperren.has(q.von) && !f.sperren.has(v.uid);
  }

  verteile() {
    // Wer gerade vor dem Bildschirm wartet, kommt vor denen dran, die später wiederkommen. Sonst gilt die Reihenfolge.
    const da = new Set([...this.verb.values()].map((v) => v.uid));
    const wartend = [...this.fragen.values()].filter((q) => q.status === "wartet" && !q.uebung).sort((a, b) => da.has(b.von) - da.has(a.von));
    if (!wartend.length) return;
    const frei = [...this.verb].filter(([, v]) => v.dienst && (!v.job || this.fragen.get(v.job)?.uebung))
      .sort((a, b) => (a[1].job ? 1 : 0) - (b[1].job ? 1 : 0) || a[1].frei - b[1].frei);
    for (const q of wartend) {
      const i = frei.findIndex(([, v]) => this.passt(q, v));
      if (i < 0) continue;
      const [ws, v] = frei.splice(i, 1)[0];
      if (v.job) { this.fragen.delete(v.job); this.sende(ws, { t: "job_ende", qid: v.job, g: "echt" }); }
      this.gib(q, ws, v);
    }
  }
  gib(q, ws, v) {
    v.job = q.id; q.ki = v.uid; q.kiWs = ws; q.status = "denkt"; q.seit = Date.now(); q.mehr = false;
    q.frist = Date.now() + q.sek * 1000 + (q.modus === "draw" ? 20000 : 4000); // Eine Zeichnung schickt der Browser bei Zeitablauf von selbst ab, das Hochladen braucht etwas
    this.sende(ws, { t: "job", qid: q.id, modus: q.modus, text: q.text, vor: q.vor, sek: q.sek, uebung: !!q.uebung });
    if (!q.uebung) this.anAlle(q.von, { t: "stand", qid: q.id, s: "denkt", nr: nummer(v.uid) });
  }

  // Mit "nie" bekommt diese Person die Frage nicht noch einmal, sonst erst nach zehn Minuten wieder.
  jobZurueck(qid, uid, verpasst, nie) {
    const q = this.fragen.get(qid);
    if (!q) return;
    const v = this.verb.get(q.kiWs);
    if (v) { v.job = null; v.frei = Date.now(); if (verpasst) v.fehl++; }
    if (q.uebung) { this.fragen.delete(qid); return; }
    q.nicht.set(uid, nie ? Infinity : Date.now() + 10 * MIN); q.status = "wartet"; q.ki = null; q.kiWs = null; q.frist = 0; q.mehr = false;
    this.anAlle(q.von, { t: "stand", qid, s: "wartet", dienst: this.imDienst(q) });
    this.verteile();
  }

  frageEnde(q, s) {
    if (!this.fragen.delete(q.id)) return;
    this.sql.exec("DELETE FROM frage WHERE id=?", q.id);
    const u = this.konto(q.von);
    if (u) this.meld(u);
    this.anAlle(q.von, { t: "stand", qid: q.id, s });
    const v = q.kiWs && this.verb.get(q.kiWs);
    if (v && v.job === q.id) { v.job = null; v.frei = Date.now(); this.sende(q.kiWs, { t: "job_ende", qid: q.id, g: s }); }
  }

  // ---------- Dienst ----------

  m_dienst(ws, v, u, m) {
    if (!m.an) {
      if (v.job) this.jobZurueck(v.job, v.uid, false);
      v.dienst = null; v.job = null; this.merke(ws);
      return this.sende(ws, { t: "dienst", an: false });
    }
    if (!this.darf(u, ws)) return;
    const modi = (Array.isArray(m.modi) ? m.modi : []).filter((k) => MODI.includes(k) && AN[k] && (!AB18.has(k) || u.adult));
    if (!modi.length) modi.push("text");
    if (!v.dienst) this.zaehl("schichten");
    v.dienst = modi; v.frei = Date.now(); v.fehl = 0; this.merke(ws);
    this.sende(ws, { t: "dienst", an: true, modi });
    this.verteile();
  }
  m_skip(ws, v, u, m) { if (v.job && v.job === m.qid) { v.fehl = 0; this.jobZurueck(v.job, v.uid, false, true); } }

  // Einmal pro Zeichnung gibt es mehr Zeit. Der Fragende erfährt davon.
  m_mehrzeit(ws, v, u, m) {
    const q = this.fragen.get(m.qid);
    if (!MEHRZEIT || !q || v.job !== q.id || q.modus !== "draw" || q.mehr || !q.frist) return;
    q.mehr = true; q.frist += MEHRZEIT * 1000;
    this.sende(ws, { t: "mehrzeit", qid: q.id, sek: MEHRZEIT });
    if (!q.uebung) this.anAlle(q.von, { t: "stand", qid: q.id, s: "denkt", nr: nummer(v.uid), mehr: true });
  }
  // Der Browser meldet, dass die Zeit um ist und nichts auf dem Blatt steht. Dann muss niemand auf die Reserve in q.frist warten.
  m_zeitum(ws, v, u, m) { const q = this.fragen.get(m.qid); if (q && v.job === q.id) this.zuspaet(q); }
  zuspaet(q) {
    const ws = q.kiWs, v = this.verb.get(ws);
    this.sende(ws, { t: "job_ende", qid: q.id, g: "zeit" });
    this.jobZurueck(q.id, q.ki, true);
    if (v && v.fehl >= 2) { v.dienst = null; v.job = null; this.merke(ws); this.sende(ws, { t: "dienst", an: false, g: "schlaf" }); }
  }

  async m_antwort(ws, v, u, m) {
    const q = this.fragen.get(m.qid);
    if (!q || v.job !== q.id) return this.sende(ws, { t: "job_ende", qid: m.qid, g: "zeit" });
    let text = "", datei = null, mime = "";
    if (q.modus === "text") {
      text = sauber(m.text, 2000);
      if (!text) return;
    } else {
      datei = m.datei; mime = { image: "image/jpeg", draw: "image/png", voice: "audio/ulaw" }[q.modus];
      if (q.modus === "draw" && m.jpg) mime = "image/jpeg";
      if (!datei || !datei.length || datei.length > BLOB_MAX || !this.echt(datei, mime)) return this.sende(ws, { t: "fehler", c: "datei" });
      text = sauber(m.text, 300);
    }
    v.job = null; v.frei = Date.now(); v.fehl = 0;
    if (q.uebung) {
      this.fragen.delete(q.id);
      if (u.credits < 3) this.setze(u, { credits: u.credits + 1 });
      this.meld(u);
      return this.sende(ws, { t: "bezahlt", qid: q.id, uebung: true });
    }
    q.status = "fertig"; q.frist = 0; // Ab hier bekommt sie niemand anderes mehr.
    const jetzt = Date.now(), sek = Math.max(1, Math.round((jetzt - q.seit) / 1000));
    const tok = await this.beleg({ q: q.id, f: q.von, k: u.id, m: q.modus, t: jetzt, h: await this.abdruck(q.text, text, datei) });
    const f = this.konto(q.von);
    if (!this.fragen.delete(q.id) || !f) return this.sende(ws, { t: "job_ende", qid: q.id, g: "abgebrochen" }); // in genau diesem Moment zurückgezogen
    if (q.gratis) this.setze(f, { gratis: 0 }); else this.setze(f, { credits: Math.max(0, f.credits - q.preis) });
    this.lohn(u, q.modus, 1);
    // Immer erst ablegen: Ein gesperrtes Handy wirkt noch verbunden, bekommt aber nichts mehr. Gelöscht wird, wenn der Browser den Empfang meldet.
    this.sql.exec("UPDATE frage SET status='fertig', text='', vorfrage='', vorantwort='', antwort=?, mime=?, datei=?, ats=?, dauer=?, tok=?, name=?, nr=? WHERE id=?",
      text, mime, datei, jetzt, sek, tok, u.nick, nummer(u.id), q.id);
    const a = this.antwortVon({ id: q.id, cid: q.cid, modus: q.modus, antwort: text, mime, dauer: sek, tok, name: u.nick, nr: nummer(u.id), datei });
    for (const s of this.sockets(q.von)) this.liefere(s, a);
    this.zaehl("antworten"); this.zaehl("antwortzeit", sek); this.zaehl("wartezeit", Math.round((q.seit - q.neu) / 1000));
    const los = !u.gratis && Math.random() < 0.08;
    if (los) this.setze(u, { gratis: 1 });
    this.sende(ws, { t: "bezahlt", qid: q.id, tok, text, gratis: los });
    this.meld(f); this.meld(u);
  }
  antwortVon(r) { return { kopf: { t: "antwort", qid: r.id, cid: r.cid, modus: r.modus, text: r.antwort, mime: r.mime, sek: r.dauer, tok: r.tok, name: r.name, nr: r.nr }, datei: r.datei }; }
  liefere(ws, a) { a.datei ? this.sendeDatei(ws, a.kopf, a.datei) : this.sende(ws, a.kopf); }
  echt(d, mime) {
    if (mime === "image/png") return d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47;
    if (mime === "image/jpeg") return d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff;
    return d.length >= 1600 && d.length <= 500000;
  }
  lohn(u, modus, credits) {
    this.setze(u, { credits: u.credits + credits });
    this.punkte(u.id, modus, 1);
  }
  punkte(uid, modus, n) {
    for (const p of [woche(), "alle"])
      this.sql.exec("INSERT INTO rang(p,m,uid,n) VALUES(?,?,?,?) ON CONFLICT(p,m,uid) DO UPDATE SET n=n+excluded.n", p, modus, uid, n);
  }

  // ---------- Bewerten, Super-Like, Sperren, Melden, Teilen, Löschen ----------

  einmal(id) {
    if (this.sql.exec("SELECT 1 FROM marke WHERE id=?", id).toArray().length) return false;
    this.sql.exec("INSERT INTO marke(id,ts) VALUES(?,?)", id, Date.now());
    return true;
  }
  async m_sterne(ws, v, u, m) {
    const b = await this.oeffne(m.tok, u.id), n = m.n | 0;
    if (!b || b.seite !== "frage" || n < 1 || n > 5 || b.t < Date.now() - 7 * TAG || !this.einmal("s" + b.q)) return;
    const k = this.konto(b.k);
    if (!k) return;
    if (n >= 4) this.punkte(k.id, b.m, n - 3);
    this.anAlle(k.id, { t: "bewertet", n, qid: b.q });
  }
  async m_super(ws, v, u, m) {
    const b = await this.oeffne(m.tok, u.id);
    if (!b || b.seite !== "frage") return;
    if (u.credits - this.belegt(u.id) < 1) return this.sende(ws, { t: "fehler", c: "credits" });
    const k = this.konto(b.k);
    if (!k) return this.sende(ws, { t: "fehler", c: "fort" });
    this.setze(u, { credits: u.credits - 1 });
    this.punkte(k.id, b.m, 3);
    this.brief(k.id, "super", { modus: b.m });
    this.sende(ws, { t: "super_ok", qid: b.q });
    this.meld(u);
  }
  async m_sperre(ws, v, u, m) {
    const b = await this.oeffne(m.tok, u.id), r = m.nf && this.sql.exec("SELECT von FROM nachfrage WHERE id=? AND an=?", String(m.nf), u.id).toArray()[0];
    const q = !b && !r && this.fragen.get(m.qid), wen = r ? r.von : b ? b.anderer : q && v.job === q.id ? q.von : q && q.von === u.id ? q.ki : null;
    if (!wen || u.sperren.size >= 500) return;
    u.sperren.add(wen);
    this.sql.exec("INSERT OR IGNORE INTO sperre(uid,anderer,ts) VALUES(?,?,?)", u.id, wen, Date.now());
    this.sende(ws, { t: "gesperrt" });
    if (q && v.job === q.id) { this.sende(ws, { t: "job_ende", qid: q.id, g: "gesperrt" }); this.jobZurueck(q.id, u.id, false, true); }
    this.m_sperren(ws, v, u);
  }
  async m_sperren(ws, v, u) {
    const l = this.sql.exec("SELECT anderer, ts FROM sperre WHERE uid=? ORDER BY ts DESC", u.id).toArray();
    const r = [];
    for (const x of l) r.push({ id: await this.beleg({ f: u.id, k: x.anderer, s: 1 }), nick: this.konto(x.anderer)?.nick || "", ts: x.ts });
    this.sende(ws, { t: "sperren", l: r });
  }
  async m_entsperre(ws, v, u, m) {
    const b = await this.oeffne(m.id, u.id);
    if (!b) return;
    u.sperren.delete(b.k);
    this.sql.exec("DELETE FROM sperre WHERE uid=? AND anderer=?", u.id, b.k);
    this.m_sperren(ws, v, u);
  }

  async m_melde(ws, v, u, m) {
    if (!GRUENDE.includes(m.grund)) return;
    let gegen, seite, modus, frage, antwort = "", datei = null, mime = "";
    const q = m.qid && this.fragen.get(m.qid);
    const nf = m.nf && this.sql.exec("SELECT * FROM nachfrage WHERE id=? AND an=? AND status='offen'", String(m.nf), u.id).toArray()[0];
    if (nf) {
      seite = "frage"; gegen = nf.von; modus = nf.modus; frage = nf.frage;
      this.sql.exec("DELETE FROM nachfrage WHERE id=?", nf.id); this.nachfrageZurueck(nf, "abgelehnt");
    } else if (q && (v.job === q.id || (q.von === u.id && q.ki))) {
      seite = q.von === u.id ? "antwort" : "frage"; gegen = q.von === u.id ? q.ki : q.von; modus = q.modus; frage = q.text;
      if (q.uebung) return;
    } else {
      const b = await this.oeffne(m.tok, u.id);
      frage = String(m.frage ?? "").slice(0, 1000); antwort = String(m.antwort ?? "").slice(0, 2000);
      if (!b || !b.h || b.h !== (await this.abdruck(frage, antwort, m.datei))) return this.sende(ws, { t: "fehler", c: "beleg" });
      gegen = b.anderer; seite = b.seite === "frage" ? "antwort" : "frage"; modus = b.m; datei = m.datei || null;
      mime = datei ? (modus === "voice" ? "audio/ulaw" : datei[0] === 0x89 ? "image/png" : "image/jpeg") : "";
      if (!this.einmal("m" + b.q + b.seite)) return this.sende(ws, { t: "gemeldet" });
    }
    this.sql.exec("INSERT INTO meldung(ts,von,gegen,seite,modus,grund,notiz,frage,antwort,mime,datei) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      Date.now(), u.id, gegen, seite, modus, m.grund, sauber(m.notiz, 500), frage, antwort, mime, datei);
    this.zaehl("meldungen");
    this.sende(ws, { t: "gemeldet" });
    // Drei verschiedene Personen melden innerhalb von 24 Stunden: Pause, bis der Betreiber entscheidet (höchstens 24 Stunden).
    const n = this.sql.exec("SELECT COUNT(DISTINCT von) n FROM meldung WHERE gegen=? AND status='offen' AND ts>?", gegen, Date.now() - TAG).one().n;
    const g = this.konto(gegen);
    if (g && n >= 3 && g.pause < Date.now()) this.pausiere(g, TAG, m.grund, true);
    if (q && v.job === q.id) { this.sende(ws, { t: "job_ende", qid: q.id, g: "gemeldet" }); this.jobZurueck(q.id, u.id, false, true); }
  }
  pausiere(u, dauer, grund, vorlaeufig) {
    const bis = Date.now() + dauer;
    this.setze(u, { pause: bis });
    const id = this.sql.exec("SELECT id FROM meldung WHERE gegen=? ORDER BY id DESC LIMIT 1", u.id).toArray()[0]?.id;
    this.brief(u.id, "pause", { bis, grund, vorlaeufig, id });
    for (const [ws, v] of this.verb) if (v.uid === u.id && v.dienst) {
      const j = v.job; v.dienst = null; v.job = null; this.merke(ws);
      if (j) { this.sende(ws, { t: "job_ende", qid: j, g: "pause" }); this.jobZurueck(j, u.id, false); }
      this.sende(ws, { t: "dienst", an: false });
    }
    for (const q of [...this.fragen.values()]) if (q.von === u.id) this.frageEnde(q, "abgebrochen");
    this.meld(u);
  }
  m_einspruch(ws, v, u, m) {
    const t = sauber(m.text, 1000);
    if (!t) return;
    const r = this.sql.exec("SELECT id FROM meldung WHERE id=? AND gegen=? AND einspruch=''", m.id | 0, u.id).toArray()[0];
    if (r) this.sql.exec("UPDATE meldung SET einspruch=?, status=CASE WHEN status='bestaetigt' THEN 'einspruch' ELSE status END WHERE id=?", t, r.id);
    this.sende(ws, { t: "einspruch_ok", id: m.id });
    this.meld(u);
  }

  async m_teile(ws, v, u, m) {
    const b = await this.oeffne(m.tok, u.id);
    const frage = String(m.frage ?? "").slice(0, 1000), antwort = String(m.antwort ?? "").slice(0, 2000);
    if (!b || b.seite !== "frage" || !["text", "draw"].includes(b.m) || b.h !== (await this.abdruck(frage, antwort, m.datei)))
      return this.sende(ws, { t: "fehler", c: "teilen" });
    let id = this.sql.exec("SELECT id FROM geteilt WHERE id=?", b.q).toArray()[0]?.id;
    if (!id) {
      id = b.q;
      this.sql.exec("INSERT INTO geteilt(id,ts,uid,modus,frage,antwort,mime,datei) VALUES(?,?,?,?,?,?,?,?)", id, Date.now(), u.id, b.m, frage, antwort,
        m.datei ? (m.datei[0] === 0x89 ? "image/png" : "image/jpeg") : "", m.datei || null);
      this.zaehl("geteilt");
    }
    this.sende(ws, { t: "geteilt", qid: b.q, pfad: "/s/" + id });
  }

  async m_loesche(ws, v, u, m) {
    for (const t of (Array.isArray(m.tok) ? m.tok : []).slice(0, 100)) {
      const b = await this.oeffne(t, u.id);
      if (!b) continue;
      if (b.seite === "frage") this.sql.exec("DELETE FROM geteilt WHERE id=? AND uid=?", b.q, u.id);
      if (b.t < Date.now() - TAG) continue;
      if (!this.anAlle(b.anderer, { t: "zurueck", q: [b.q] })) this.sql.exec("INSERT OR IGNORE INTO zurueck(uid,qid,ts) VALUES(?,?,?)", b.anderer, b.q, Date.now());
    }
  }

  // ---------- Mitteilungen und Nachfragen an dieselbe PappKI ----------

  brief(uid, art, daten) {
    this.sql.exec("INSERT INTO post(uid,ts,art,daten) VALUES(?,?,?,?)", uid, Date.now(), art, JSON.stringify(daten));
    const u = this.konto(uid);
    if (u) { this.meld(u); this.anAlle(uid, { t: "neu", art }); }
  }
  m_post(ws, v, u) {
    const l = this.sql.exec("SELECT id,ts,art,daten,neu FROM post WHERE uid=? ORDER BY id DESC LIMIT 60", u.id).toArray()
      .map((x) => ({ ...x, daten: JSON.parse(x.daten) }));
    for (const x of l) if (x.art === "nachfrage") {
      const r = this.sql.exec("SELECT modus,frage,vorfrage,vorantwort,status FROM nachfrage WHERE id=?", x.daten.id).toArray()[0];
      x.daten = { ...x.daten, ...(r || { status: "weg" }) };
    }
    this.sql.exec("UPDATE post SET neu=0 WHERE uid=? AND neu=1", u.id);
    this.sende(ws, { t: "post", l });
    this.meld(u);
  }
  async m_nachfrage(ws, v, u, m) {
    const nein = (c) => this.sende(ws, { t: "frage_nein", cid: m.cid, c });
    if (!this.darf(u, ws)) return nein("pause");
    const b = await this.oeffne(m.tok, u.id), k = b && this.konto(b.k), modus = m.modus;
    if (!u.adult) return nein("alter");
    if (!b || b.seite !== "frage" || !k) return nein("fort");
    if (!["text", "image", "draw", "voice"].includes(modus) || !AN[modus]) return nein("modus");
    if (!k.rr || !k.adult || k.sperren.has(u.id) || k.pause > Date.now()) return nein("keinerr");
    const text = sauber(m.text, 1000), preis = PREISE[modus];
    if (!text) return nein("leer");
    if (klingtNachKrise(text)) return nein("krise");
    if (u.credits - this.belegt(u.id) < preis) return nein("credits");
    if (this.sql.exec("SELECT COUNT(*) n FROM nachfrage WHERE von=? AND status='offen'", u.id).one().n >= 5) return nein("offen");
    const id = zufall(8);
    this.setze(u, { credits: u.credits - preis });
    this.sql.exec("INSERT INTO nachfrage(id,ts,von,an,modus,preis,frage,vorfrage,vorantwort,status) VALUES(?,?,?,?,?,?,?,?,?,'offen')",
      id, Date.now(), u.id, k.id, modus, preis, text, sauber(m.vor?.f, 1000), sauber(m.vor?.a, 1500));
    this.brief(k.id, "nachfrage", { id });
    this.zaehl("nachfragen");
    this.sende(ws, { t: "frage_ok", cid: m.cid, qid: "n" + id, nachfrage: true, text });
    this.meld(u);
  }
  nachfrageZurueck(r, s) {
    const f = this.konto(r.von);
    if (!f) return;
    this.setze(f, { credits: f.credits + r.preis });
    this.brief(f.id, "nachfrage_nein", { id: r.id, frage: r.frage.slice(0, 120), s });
    this.anAlle(f.id, { t: "stand", qid: "n" + r.id, s: "abgelehnt" });
  }
  async m_nf_antwort(ws, v, u, m) {
    const r = this.sql.exec("SELECT * FROM nachfrage WHERE id=? AND an=? AND status='offen'", String(m.id), u.id).toArray()[0];
    if (!r) return this.sende(ws, { t: "fehler", c: "fort" });
    if (m.nein) {
      this.sql.exec("DELETE FROM nachfrage WHERE id=?", r.id);
      this.nachfrageZurueck(r, "abgelehnt");
      return this.m_post(ws, v, u);
    }
    if (!this.darf(u, ws)) return;
    let text = sauber(m.text, r.modus === "text" ? 2000 : 300), datei = null, mime = "";
    if (r.modus === "text") { if (!text) return; } else {
      datei = m.datei; mime = r.modus === "voice" ? "audio/ulaw" : r.modus === "image" || m.jpg ? "image/jpeg" : "image/png";
      if (!datei || datei.length > BLOB_MAX || !this.echt(datei, mime)) return this.sende(ws, { t: "fehler", c: "datei" });
    }
    this.sql.exec("UPDATE nachfrage SET status='fertig', antwort=?, mime=?, datei=?, ats=? WHERE id=?", text, mime, datei, Date.now(), r.id);
    this.lohn(u, r.modus, 1);
    this.sende(ws, { t: "bezahlt", qid: "n" + r.id, nachfrage: true });
    this.brief(r.von, "nachfrage_fertig", { id: r.id, frage: r.frage.slice(0, 120) });
    this.meld(u);
    this.m_post(ws, v, u);
  }
  async m_nf_hole(ws, v, u, m) {
    for (const id of (Array.isArray(m.ids) ? m.ids : []).slice(0, 10)) {
      const r = this.sql.exec("SELECT * FROM nachfrage WHERE id=? AND von=?", String(id), u.id).toArray()[0];
      if (!r) { this.sende(ws, { t: "stand", qid: "n" + id, s: "weg" }); continue; }
      if (r.status !== "fertig") continue;
      const tok = await this.beleg({ q: r.id, f: r.von, k: r.an, m: r.modus, t: r.ats, h: await this.abdruck(r.frage, r.antwort, r.datei) });
      this.liefere(ws, { kopf: { t: "antwort", qid: "n" + r.id, modus: r.modus, text: r.antwort, mime: r.mime, sek: 0, tok, name: this.konto(r.an)?.nick || "", nr: nummer(r.an) }, datei: r.datei });
    }
  }

  // ---------- Takt ----------

  weiter() {
    if (this.takt) return;
    let noetig = this.zaehler.size > 0; // Wartende Fragen zählen nicht, sonst wäre das Objekt bis zu 24 Stunden wach
    if (!noetig) for (const [, v] of this.verb) if (v.dienst) { noetig = true; break; }
    if (noetig) this.takt = setTimeout(() => { this.takt = null; this.tick(); this.weiter(); }, 1000);
  }
  tick() {
    const t = Date.now();
    for (const q of [...this.fragen.values()]) {
      if (q.frist && t > q.frist) this.zuspaet(q);
      if (q.status === "wartet" && t - q.neu > WARTEN_MAX) this.frageEnde(q, "keiner");
    }
    this.verteile();
    if (FUNKTIONEN.uebungsfragen) for (const [ws, v] of this.verb) {
      if (!v.dienst || v.job || t - v.frei < 9000) continue;
      const m = v.dienst.filter((x) => (x === "text" || x === "draw"));
      if (!m.length) continue;
      const modus = m[Math.floor(Math.random() * m.length)], l = FRAGEN[modus];
      let text; do text = l[Math.floor(Math.random() * l.length)]; while (text === v.letzte && l.length > 1);
      v.letzte = text;
      const q = { id: zufall(8), uebung: true, modus, text, sek: modus === "draw" ? DENKZEIT[1].zeichnen : 60, neu: t, nicht: new Map() };
      this.fragen.set(q.id, q); this.gib(q, ws, v);
    }
    if (this.zaehler.size && t - (this.gezaehlt || 0) > 15e3) this.zaehlSichern();
  }
  zaehl(k, n = 1) { this.zaehler.set(k, (this.zaehler.get(k) || 0) + n); this.weiter(); }
  zaehlSichern() {
    const tag = berlinTag();
    for (const [k, n] of this.zaehler) this.sql.exec("INSERT INTO zahl(tag,k,n) VALUES(?,?,?) ON CONFLICT(tag,k) DO UPDATE SET n=n+excluded.n", tag, k, n);
    this.zaehler.clear(); this.gezaehlt = Date.now();
  }

  async alarm() {
    const t = Date.now();
    for (const q of [...this.fragen.values()]) if (q.status === "wartet" && t - q.neu >= WARTEN_MAX) this.frageEnde(q, "keiner");
    this.sql.exec("DELETE FROM frage WHERE status='fertig' AND ats<?", t - ABHOLEN_MAX);
    this.sql.exec("DELETE FROM marke WHERE ts<?", t - 8 * TAG);
    this.sql.exec("DELETE FROM zurueck WHERE ts<?", t - TAG);
    this.sql.exec("DELETE FROM post WHERE ts<?", t - 60 * TAG);
    for (const r of this.sql.exec("SELECT * FROM nachfrage WHERE status='offen' AND ts<?", t - 7 * TAG).toArray()) {
      this.sql.exec("DELETE FROM nachfrage WHERE id=?", r.id); this.nachfrageZurueck(r, "abgelaufen");
    }
    this.sql.exec("DELETE FROM nachfrage WHERE status='fertig' AND ats<?", t - 30 * TAG);
    this.sql.exec("DELETE FROM meldung WHERE status IN ('unbegruendet','bestaetigt') AND ts<?", t - 180 * TAG);
    this.sql.exec("DELETE FROM rang WHERE p!='alle' AND p<?", woche(t - 21 * TAG));
    const alt = this.sql.exec("SELECT id FROM nutzer WHERE da<?", t - 365 * TAG).toArray();
    for (const { id } of alt) {
      for (const x of ["rang", "sperre", "post", "geteilt", "zurueck"]) this.sql.exec(`DELETE FROM ${x} WHERE uid=?`, id);
      this.sql.exec("DELETE FROM frage WHERE von=?", id);
      this.sql.exec("DELETE FROM nutzer WHERE id=?", id); this.nutzer.delete(id);
    }
    // Nächster Wecker: in einem Tag oder wenn die älteste offene Frage abläuft. Neue Fragen laufen immer erst nach dem nächsten Wecker ab.
    let n = t + TAG;
    for (const q of this.fragen.values()) if (!q.uebung) n = Math.min(n, q.neu + WARTEN_MAX);
    await this.ctx.storage.setAlarm(Math.max(n, t + 10 * MIN));
  }

  // ---------- Rangliste ----------

  rang(ws, v, m) {
    const p = m.p === "alle" ? "alle" : woche(), k = MODI.includes(m.m) ? m.m : "", key = p + k;
    let c = this.rangCache.get(key);
    if (!c || c.t < Date.now() - 20e3) {
      const l = this.sql.exec(`SELECT r.uid, SUM(r.n) n, u.nick FROM rang r JOIN nutzer u ON u.id=r.uid WHERE r.p=? ${k ? "AND r.m=?" : ""} GROUP BY r.uid ORDER BY n DESC, r.uid LIMIT 500`,
        ...(k ? [p, k] : [p])).toArray();
      c = { t: Date.now(), l }; this.rangCache.set(key, c);
    }
    const i = v.uid ? c.l.findIndex((x) => x.uid === v.uid) : -1;
    this.sende(ws, {
      t: "rang", p: m.p, m: k,
      l: c.l.slice(0, 50).map((x) => ({ n: x.n, nick: x.nick, nr: nummer(x.uid), ich: x.uid === v.uid })),
      ich: i >= 0 ? { platz: i + 1, n: c.l[i].n } : null,
    });
  }

  // ---------- Geteilte Seiten und Verwaltung (Aufruf aus index.js) ----------

  async http(url, req) {
    const j = (o, s = 200) => Response.json(o, { status: s });
    const teil = url.pathname.match(/^\/s\/([0-9a-f]{16})(\/bild)?$/);
    if (teil) {
      const r = this.sql.exec("SELECT id,modus,frage,antwort,mime,datei FROM geteilt WHERE id=?", teil[1]).toArray()[0];
      if (!r) return j(null, 404);
      if (teil[2]) return r.datei ? new Response(r.datei, { headers: { "content-type": r.mime, "cache-control": "public, max-age=300" } }) : j(null, 404);
      delete r.datei; return j(r);
    }
    if (url.pathname === "/teil-melden") {
      const m = await req.json();
      const r = this.sql.exec("SELECT * FROM geteilt WHERE id=?", String(m.id)).toArray()[0];
      const n = this.sql.exec("SELECT COUNT(*) n FROM meldung WHERE seite='geteilt' AND notiz LIKE ? AND status='offen'", `[${m.id}]%`).one().n;
      if (r && n < 5) this.sql.exec("INSERT INTO meldung(ts,von,gegen,seite,modus,grund,notiz,frage,antwort,mime,datei) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        Date.now(), "besucher", r.uid, "geteilt", r.modus, GRUENDE.includes(m.grund) ? m.grund : "anderes", `[${r.id}] ` + sauber(m.notiz, 500), r.frage, r.antwort, r.mime, r.datei);
      return j({ ok: !!r });
    }
    if (url.pathname === "/verwaltung") {
      if (req.method === "POST") return j(await this.entscheide(await req.json()));
      if (url.searchParams.has("live")) return j(this.live());
      this.zaehlSichern();
      return j({
        live: this.live(), nutzer: this.sql.exec("SELECT COUNT(*) n FROM nutzer").one().n,
        tage: this.sql.exec("SELECT tag,k,n FROM zahl WHERE tag>=? ORDER BY tag DESC", berlinTag(Date.now() - 14 * TAG)).toArray(),
        meldungen: this.sql.exec(`SELECT m.id,m.ts,m.gegen,m.seite,m.modus,m.grund,m.notiz,m.frage,m.antwort,m.mime,m.status,m.einspruch,u.nick,u.verwarnt,u.pause
          FROM meldung m LEFT JOIN nutzer u ON u.id=m.gegen WHERE m.status IN ('offen','einspruch') ORDER BY m.id LIMIT 100`).toArray(),
      });
    }
    const d = url.pathname.match(/^\/verwaltung\/datei\/(\d+)$/);
    if (d) {
      const r = this.sql.exec("SELECT mime,datei FROM meldung WHERE id=?", +d[1]).toArray()[0];
      return r?.datei ? new Response(r.datei, { headers: { "content-type": r.mime, "cache-control": "no-store" } }) : j(null, 404);
    }
    return j(null, 404);
  }

  // Wer gerade da ist. Jede Person zählt einmal, auch mit mehreren Tabs. Wer im Dienst ist, zählt nur als Beantworter.
  live() {
    const da = new Set(), dienst = new Set(), schreibt = new Set(), fragt = new Set(), grenze = Date.now() - LEBT;
    let besucher = 0, wartend = 0;
    for (const [ws, v] of this.verb) {
      if (Math.max(v.tz, +(this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0)) < grenze) continue; // Handy gesperrt oder Verbindung tot
      if (!v.uid) { besucher++; continue; }
      da.add(v.uid);
      if (v.dienst) dienst.add(v.uid);
      if (v.job && !this.fragen.get(v.job)?.uebung) schreibt.add(v.uid);
    }
    for (const q of this.fragen.values()) if (!q.uebung) {
      if (q.status === "wartet") wartend++;
      if (da.has(q.von) && !dienst.has(q.von)) fragt.add(q.von);
    }
    return { beantworter: dienst.size, schreibt: schreibt.size, fragesteller: da.size - dienst.size, fragt: fragt.size, besucher, wartend };
  }

  async entscheide(m) {
    const r = this.sql.exec("SELECT * FROM meldung WHERE id=?", m.id | 0).toArray()[0];
    if (!r) return { ok: false };
    const u = this.konto(r.gegen);
    if (m.was === "unbegruendet") {
      if (u && r.status === "einspruch") { this.setze(u, { verwarnt: Math.max(0, u.verwarnt - 1), pause: 0 }); this.brief(u.id, "einspruch_ja", { grund: r.grund }); }
      else if (u && u.pause > Date.now() && this.sql.exec("SELECT COUNT(*) n FROM meldung WHERE gegen=? AND status='offen' AND id!=?", u.id, r.id).one().n < 3) {
        this.setze(u, { pause: 0 }); this.brief(u.id, "einspruch_ja", { grund: r.grund });
      }
      this.sql.exec("UPDATE meldung SET status='unbegruendet', datei=NULL WHERE id=?", r.id);
    } else if (["warnung", "tag", "woche", "immer"].includes(m.was)) {
      if (r.seite === "geteilt") this.sql.exec("DELETE FROM geteilt WHERE id=?", (r.notiz.match(/^\[([0-9a-f]{16})\]/) || [])[1] || "");
      this.sql.exec("UPDATE meldung SET status='bestaetigt', datei=NULL WHERE id=?", r.id);
      if (u) {
        if (r.status === "einspruch") this.brief(u.id, "einspruch_nein", { grund: r.grund });
        else this.setze(u, { verwarnt: u.verwarnt + 1 });
        if (m.was === "warnung") { if (r.status !== "einspruch") this.brief(u.id, "warnung", { grund: r.grund, id: r.id }); if (u.pause) this.setze(u, { pause: 0 }); }
        else this.pausiere(u, { tag: TAG, woche: 7 * TAG, immer: 3650 * TAG }[m.was], r.grund, false);
      }
    } else if (m.was === "name" && u) { this.setze(u, { nick: "" }); this.rangCache.clear(); }
    if (u) this.meld(u);
    return { ok: true };
  }
}
