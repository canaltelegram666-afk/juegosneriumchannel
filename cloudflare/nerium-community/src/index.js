import startHandler from "./api/start.cjs";
function makeResponse() {
  let status = 200;
  return {
    status(code) { status = code; return this; },
    json(data) { return Response.json(data, { status, headers: { "cache-control": "no-store" } }); },
    send(data) { return new Response(typeof data === "string" ? data : JSON.stringify(data), { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }); }
  };
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      const configured = Boolean(env.TG_TOKEN && env.DATABASE_URL && env.TG_GROUP);
      return Response.json({ ok: true, service: "NERIUM COMMUNITY", configured, ready: configured });
    }
    if (url.pathname === "/api/start" || url.pathname === "/api/webhook") {
      if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
      let body;
      try { body = await request.json(); } catch { return Response.json({ ok: false, error: "invalid_json" }, { status: 400 }); }
      return startHandler({ method: request.method, body, headers: request.headers }, makeResponse());
    }
    if (url.pathname === "/api/process-albums") {
      if (!env.CRON_SECRET || request.headers.get("authorization") !== "Bearer " + env.CRON_SECRET) {
        return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
      }
      const result = await startHandler.processChannelAlbums(12);
      return Response.json({ ok: true, ...result }, { headers: { "cache-control": "no-store" } });
    }
    return env.ASSETS.fetch(request);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(startHandler.processChannelAlbums(12));
  }
};
