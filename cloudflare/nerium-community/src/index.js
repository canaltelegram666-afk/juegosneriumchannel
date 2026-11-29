import startHandler from "./api/start.cjs";
import { neon } from "@neondatabase/serverless";

const API_HEADERS = {
  "cache-control": "no-store",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "Content-Type, Authorization"
};
function apiJson(data, status = 200) {
  return Response.json(data, { status, headers: API_HEADERS });
}
function apiOptions() {
  return new Response(null, { status: 204, headers: API_HEADERS });
}
function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
async function hmacBytes(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}
function bytesToHex(bytes) {
  return [...bytes].map(value => value.toString(16).padStart(2, "0")).join("");
}
async function signWebSession(user, env, guest = false) {
  if (!env.TG_TOKEN) throw new Error("TG_TOKEN is not configured");
  const id = Number(user.id ?? user.telegram_id);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Invalid web-session user");
  const payload = {
    iss: "nerium-web",
    exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60,
    guest: Boolean(guest),
    user: {
      id,
      username: user.username || "",
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      photo_url: user.photo_url || ""
    }
  };
  const encoded = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = bytesToHex(await hmacBytes(env.TG_TOKEN, encoded));
  return encoded + "." + signature;
}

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
    if (!env.DATABASE_URL) throw new Error("DATABASE_URL is not configured");
    const sql = neon(env.DATABASE_URL);
    await sql`SELECT community.tg_create_weblogin(
      ${code},
      ${user.id},
      ${user.username || ""},
      ${user.first_name || ""},
      ${user.last_name || ""},
      ${user.photo_url || ""}
    )`;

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
      const webLoginReady = Boolean(env.TG_TOKEN && env.DATABASE_URL);
      return Response.json({ ok: true, service: "NERIUM COMMUNITY", configured, ready: configured, webLoginReady });
    }
    if (url.pathname === "/api/web-login") {
      if (request.method === "OPTIONS") return apiOptions();
      if (request.method !== "POST") return apiJson({ ok: false, error: "method_not_allowed" }, 405);
      try {
        const body = await request.json();
        const code = typeof body?.code === "string" ? body.code.trim() : "";
        if (!/^[A-Za-z0-9_-]{6,128}$/.test(code)) {
          return apiJson({ ok: false, reason: "invalid_code" }, 400);
        }
        if (!env.DATABASE_URL || !env.TG_TOKEN) throw new Error("Neon or Telegram signing is not configured");
        const sql = neon(env.DATABASE_URL);
        const rows = await sql`SELECT community.tg_consume_weblogin(${code}) AS result`;
        const result = rows[0]?.result;
        if (!result || result.ok !== true) {
          return apiJson({ ok: false, reason: "invalid_or_expired" });
        }
        const user = {
          id: result.telegram_id,
          username: result.username || "",
          first_name: result.first_name || "",
          last_name: result.last_name || "",
          photo_url: result.photo_url || ""
        };
        const session = await signWebSession(user, env, false);
        return apiJson({ ok: true, user, session });
      } catch (error) {
        console.error("[WEB LOGIN] Neon verification failed", error?.message || "service error");
        return apiJson({ ok: false, reason: "verification_unavailable" }, 503);
      }
    }
    if (url.pathname === "/api/guest") {
      if (request.method === "OPTIONS") return apiOptions();
      if (request.method !== "POST") return apiJson({ ok: false, error: "method_not_allowed" }, 405);
      try {
        const body = await request.json();
        const id = Number(body?.telegram_id);
        const name = typeof body?.name === "string" ? body.name.trim().slice(0, 80) : "";
        if (!Number.isSafeInteger(id) || id < 100000000 || id > 999999999 || !name) {
          return apiJson({ ok: false, error: "invalid_guest" }, 400);
        }
        if (!env.DATABASE_URL || !env.TG_TOKEN) throw new Error("Neon or Telegram signing is not configured");
        const sql = neon(env.DATABASE_URL);
        const checks = await sql`
          SELECT
            EXISTS (SELECT 1 FROM community.flor_users WHERE telegram_id = ${id} AND is_guest IS TRUE) AS flor_guest,
            EXISTS (SELECT 1 FROM community.pet_users WHERE telegram_id = ${id} AND is_guest IS TRUE) AS pet_guest,
            EXISTS (SELECT 1 FROM community.tg_users WHERE telegram_id = ${id}) AS central_exists,
            EXISTS (SELECT 1 FROM community.flor_users WHERE telegram_id = ${id}) AS flor_exists,
            EXISTS (SELECT 1 FROM community.pet_users WHERE telegram_id = ${id}) AS pet_exists
        `;
        const check = checks[0] || {};
        const exists = Boolean(check.central_exists || check.flor_exists || check.pet_exists);
        const existingGuest = Boolean(check.flor_guest && check.pet_guest);
        if (exists && !existingGuest) return apiJson({ ok: false, error: "guest_id_in_use" }, 409);
        await sql`SELECT community.tg_register_guest(${id}, ${name})`;
        const user = {
          id,
          username: "invitado",
          first_name: name,
          last_name: "",
          photo_url: ""
        };
        const session = await signWebSession(user, env, true);
        return apiJson({ ok: true, user, session });
      } catch (error) {
        console.error("[WEB GUEST] Neon registration failed", error?.message || "service error");
        return apiJson({ ok: false, error: "guest_registration_unavailable" }, 503);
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
    ctx.waitUntil(Promise.allSettled([
      startHandler.processChannelAlbums(12),
      startHandler.processExpiredMemberVerifications()
    ]));
  }
};
