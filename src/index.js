import { Lobby } from "./lobby.js";
import { SEITE, STARTCREDITS, MINDESTALTER } from "../public/einstellungen.js";
import { schriftzug, impressum, datenschutz, bedingungen, teilseite, verwaltung, fehlt } from "./seiten.js";
export { Lobby };

const html = (t, s = 200, extra = {}) => new Response(t, {
  status: s,
  headers: {
    "content-type": "text/html; charset=utf-8", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY",
    "content-security-policy": "default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' blob: data:; media-src blob:; script-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'",
    ...extra,
  },
});

function lobby(env) {
  let ns = env.LOBBY;
  try { ns = env.LOBBY.jurisdiction("eu"); } catch {} // Verarbeitung in der EU. Lokal beim Testen nicht verfügbar.
  return env.LOBBY.get(ns.idFromName("lobby-1"));
}

function gleich(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
}

let vorlage = null;
const adresse = () => (SEITE.adresse || "").trim().replace(/\/+$/, "");

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname, basis = adresse() || url.origin;

    // Eigene Domain eingetragen: Die workers.dev-Adresse leitet dauerhaft dorthin um.
    if (adresse() && url.host.endsWith(".workers.dev") && url.host !== new URL(adresse()).host && p !== "/ws" && !p.startsWith("/verwaltung"))
      return Response.redirect(adresse() + p + url.search, 301);

    if (p === "/" || p === "/index.html") {
      if (p !== "/") return Response.redirect(url.origin + "/", 301);
      vorlage ??= await (await env.ASSETS.fetch(new Request(url.origin + "/", { headers: {} }))).text();
      const t = vorlage.replaceAll("{{SCHRIFTZUG}}", schriftzug).replaceAll("{{NAME}}", SEITE.name).replaceAll("{{BASIS}}", basis).replaceAll("{{ALTER}}", String(MINDESTALTER)).replaceAll("{{STARTCREDITS}}", String(STARTCREDITS));
      return html(t, 200, {
        "content-security-policy": "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        "permissions-policy": "microphone=(self), camera=(), geolocation=()", "cache-control": "no-cache", "referrer-policy": "strict-origin-when-cross-origin",
      });
    }
    if (p === "/robots.txt") return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${basis}/sitemap.xml\n`, { headers: { "content-type": "text/plain; charset=utf-8" } });
    if (p === "/sitemap.xml") return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${basis}/</loc></url></urlset>\n`, { headers: { "content-type": "application/xml; charset=utf-8" } });
    if (p === "/app.webmanifest") return Response.json({
      name: SEITE.name, short_name: SEITE.name, description: "Die Fake KI, bei der Menschen antworten", lang: "de", start_url: "/", scope: "/", display: "standalone",
      background_color: "#fefefd", theme_color: "#fefefd",
      icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icons/icon-maske.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
    }, { headers: { "content-type": "application/manifest+json" } });

    if (p === "/ws") {
      if (req.headers.get("Upgrade") !== "websocket") return new Response("Nur WebSocket", { status: 426 });
      const o = req.headers.get("Origin");
      if (!o || new URL(o).host !== url.host) return new Response("Verboten", { status: 403 });
      return lobby(env).fetch(req);
    }

    if (p === "/impressum") return html(impressum(), 200, { "x-robots-tag": "noindex" });
    if (p === "/datenschutz") return html(datenschutz(), 200, { "x-robots-tag": "noindex" });
    if (p === "/nutzungsbedingungen") return html(bedingungen());

    if (/^\/s\/[0-9a-f]{16}(\/bild)?$/.test(p)) {
      const r = await lobby(env).fetch(req);
      if (p.endsWith("/bild")) return r;
      const d = r.ok ? await r.json() : null;
      return d ? html(teilseite(d, basis), 200, { "x-robots-tag": "noindex" }) : html(fehlt(), 404);
    }
    if (p === "/teil-melden" && req.method === "POST") {
      if (+(req.headers.get("content-length") || 0) > 4000) return new Response(null, { status: 413 });
      return lobby(env).fetch(req);
    }

    if (p === "/verwaltung" || p.startsWith("/verwaltung/")) {
      if (p === "/verwaltung" && req.method === "GET" && !req.headers.get("Authorization")) return html(verwaltung(!!env.ADMIN_KEY), 200, { "x-robots-tag": "noindex" });
      const k = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!env.ADMIN_KEY || !gleich(k, env.ADMIN_KEY)) return new Response(null, { status: 401 });
      return lobby(env).fetch(req);
    }

    return html(fehlt(), 404);
  },
};
