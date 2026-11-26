// Cloudflare migration baseline for NERIUM COMMUNITY.
// Application routes are intentionally disabled until their Vercel handlers
// are ported and tested. Do not point production traffic here yet.
export default {
  async fetch(request) {
    const url = new URL(request.url);
    const headers = {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-nerium-service": "nerium-community"
    };
    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        service: "NERIUM COMMUNITY",
        state: "migration_scaffold",
        ready: false,
        productionCutover: false
      }, { headers });
    }
    return Response.json({
      ok: false,
      service: "NERIUM COMMUNITY",
      error: "migration_not_ready"
    }, { status: 503, headers });
  }
};
