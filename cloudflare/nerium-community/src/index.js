import startHandler from "./api/start.cjs";
import { neon } from "@neondatabase/serverless";

async function handleGameIdentityCallback(update, env) {
  const cq = update.callback_query;
  const user = cq?.from;
  const message = cq?.message;
  const data = cq?.data || "";
  if (!cq || !data.startsWith("verify_")) return null;

  const telegram = async (method, payload) => {
    const response = await fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.description || `Telegram ${method} failed`);
    return result.result;
  };

  // Acknowledge immediately so Telegram never leaves the button spinning
  // while the database operation is pending.
  try {
    await telegram("answerCallbackQuery", {
      callback_query_id: cq.id,
      text: "⏳ Verificando tu identidad…"
    });
  } catch (error) {
    console.error("[GAME_VERIFY] callback acknowledgement failed", error);
  }

  try {
    if (!user?.id || !message?.chat?.id || !message?.message_id) {
      throw new Error("Incomplete Telegram callback payload");
    }
    const code = data.slice("verify_".length);
    if (!code || code.length > 160) throw new Error("Invalid verification code");
    // El juego Netlify del día 29 consume la verificación desde Supabase.
    if (!env.SUPABASE_SERVICE_KEY) throw new Error("SUPABASE_SERVICE_KEY is not configured");

    const supabaseResponse = await fetch(
      "https://ivilmlheayczozlbtheb.supabase.co/rest/v1/rpc/tg_create_weblogin",
      {
        method: "POST",
        headers: {
          "apikey": env.SUPABASE_SERVICE_KEY,
          "Authorization": `Bearer ${env.SUPABASE_SERVICE_KEY}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          p_code: code,
          p_telegram_id: user.id,
          p_username: user.username || "",
          p_first_name: user.first_name || "",
          p_last_name: user.last_name || "",
          p_photo_url: user.photo_url || ""
        })
      }
    );
    if (!supabaseResponse.ok) {
      const detail = await supabaseResponse.text();
      throw new Error(`Supabase tg_create_weblogin failed (${supabaseResponse.status}): ${detail.slice(0, 240)}`);
    }

    await telegram("editMessageText", {
      chat_id: message.chat.id,
      message_id: message.message_id,
      text: "✅ <b>¡Identidad verificada!</b>\n\nYa puedes volver al juego. La página se actualizará automáticamente.",
      parse_mode: "HTML"
    });
  } catch (error) {
    console.error("[GAME_VERIFY] identity verification failed", error);
    try {
      await telegram("editMessageText", {
        chat_id: message?.chat?.id,
        message_id: message?.message_id,
        text: "⚠️ No se pudo completar la verificación. Vuelve al juego y solicita un nuevo enlace de verificación."
      });
    } catch (editError) {
      console.error("[GAME_VERIFY] could not update Telegram message", editError);
    }
  }
  return new Response("OK", { status: 200, headers: { "cache-control": "no-store" } });
}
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
      const gameVerificationReady = Boolean(env.SUPABASE_SERVICE_KEY);
      return Response.json({ ok: true, service: "NERIUM COMMUNITY", configured, ready: configured, gameVerificationReady });
    }
    if (url.pathname === "/api/web-login") {
      if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
      try {
        const body = await request.json();
        const code = typeof body?.code === "string" ? body.code.trim() : "";
        if (!/^[A-Za-z0-9_-]{6,128}$/.test(code)) {
          return Response.json({ ok: false, reason: "invalid_code" }, { status: 400 });
        }
        if (!env.DATABASE_URL) throw new Error("DATABASE_URL is not configured");
        const sql = neon(env.DATABASE_URL);
        const rows = await sql`SELECT community.tg_consume_weblogin(${code}) AS result`;
        const result = rows[0]?.result;
        if (!result || result.ok !== true) {
          return Response.json({ ok: false, reason: "invalid_or_expired" });
        }
        return Response.json({
          ok: true,
          user: {
            id: result.telegram_id,
            username: result.username || "",
            first_name: result.first_name || "",
            last_name: result.last_name || "",
            photo_url: result.photo_url || ""
          }
        }, { headers: { "cache-control": "no-store" } });
      } catch (error) {
        console.error("[WEB LOGIN] verification failed", error);
        return Response.json({ ok: false, reason: "verification_unavailable" }, { status: 503 });
      }
    }
    if (url.pathname === "/api/start" || url.pathname === "/api/webhook") {
      if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
      let body;
      try { body = await request.json(); } catch { return Response.json({ ok: false, error: "invalid_json" }, { status: 400 }); }
      if (body?.callback_query?.data?.startsWith("verify_")) {
        return handleGameIdentityCallback(body, env);
      }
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
