// Für die pages.dev-Adresse: reicht Aufrufe an den Worker "pappki" weiter (Service Binding mit dem Namen APP).
export const onRequest = ({ request, env }) =>
  env.APP ? env.APP.fetch(request) : new Response("Es fehlt noch das Service Binding APP zum Worker pappki.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
