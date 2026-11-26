import { neon } from "@neondatabase/serverless";
const TABLE_FUNCTIONS = new Set(["tg_search_group_messages", "tg_list_ready_channel_media_albums"]);
const TABLES = new Set(["tg_group_messages", "gamsgo_auth", "flor_users", "pet_users", "pet_total", "pet_minigame_best"]);
function sqlFor(env) { if (!env.DATABASE_URL) throw new Error("DATABASE_URL is not configured"); return neon(env.DATABASE_URL); }
function ident(value) { if (!/^[a-z_][a-z0-9_]*$/i.test(String(value))) throw new Error("Invalid SQL identifier"); return '"' + value + '"'; }
async function dbRpc(env, fn, params = {}) {
  const entries = Object.entries(params), values = entries.map(([, value]) => value);
  const placeholders = values.map((_, i) => "$" + (i + 1)).join(","), name = ident(fn);
  if (TABLE_FUNCTIONS.has(fn)) return sqlFor(env).query("SELECT * FROM community." + name + "(" + placeholders + ")", values);
  const rows = await sqlFor(env).query("SELECT community." + name + "(" + placeholders + ") AS result", values);
  return rows[0]?.result ?? null;
}
async function dbGet(env, path) {
  const [tableName, queryString = ""] = String(path).split("?");
  if (!TABLES.has(tableName)) throw new Error("Table not allowed");
  const params = new URLSearchParams(queryString), values = [], bind = value => { values.push(value); return "$" + values.length; }, where = [];
  for (const [key, raw] of params.entries()) {
    if (["select", "order", "limit"].includes(key)) continue;
    const col = ident(key);
    if (raw.startsWith("eq.")) where.push(col + " = " + bind(raw.slice(3)));
    else if (raw.startsWith("gt.")) where.push(col + " > " + bind(raw.slice(3)));
    else throw new Error("Unsupported filter");
  }
  const selection = params.get("select") || "*", columns = selection === "*" ? "*" : selection.split(",").map(x => ident(x.trim())).join(",");
  const order = params.get("order"), orderSql = order ? " ORDER BY " + order.split(",").map(part => { const [column, direction] = part.split("."); return ident(column) + (direction?.toLowerCase() === "desc" ? " DESC" : " ASC"); }).join(",") : "";
  const limit = params.get("limit"), limitSql = limit ? " LIMIT " + Math.max(0, Math.min(5000, Number(limit) || 0)) : "";
  return sqlFor(env).query("SELECT " + columns + ' FROM community."' + tableName + '"' + (where.length ? " WHERE " + where.join(" AND ") : "") + orderSql + limitSql, values);
}
async function dbCount(env, tableName, column, operator, value) {
  if (tableName !== "pet_users" || column !== "points" || operator !== "gt") throw new Error("Count query not allowed");
  const rows = await sqlFor(env).query("SELECT count(*)::int AS count FROM community.pet_users WHERE points > $1", [value]);
  return Number(rows[0]?.count || 0);
}
async function hmac(keyBytes, message) {
  const key = await crypto.subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
}
const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
function equalHex(a, b) { if (!/^[0-9a-f]{64}$/i.test(a) || !/^[0-9a-f]{64}$/i.test(b)) return false; let diff = 0; for (let i = 0; i < 64; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); return diff === 0; }
async function telegramUser(initData, token) {
  if (!initData || !token) return null;
  try {
    const params = new URLSearchParams(initData), hash = params.get("hash");
    if (!hash) return null;
    params.delete("hash");
    const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => k + "=" + v).join("\n");
    const secret = await hmac(new TextEncoder().encode("WebAppData"), token), expected = hex(await hmac(secret, check));
    if (!equalHex(hash, expected)) return null;
    const authDate = Number(params.get("auth_date") || 0), now = Math.floor(Date.now() / 1000);
    if (!authDate || authDate > now + 60 || now - authDate > 86400) return null;
    return JSON.parse(params.get("user") || "null");
  } catch { return null; }
}
async function isGroupMember(id, env) {
  if (!env.TG_TOKEN || !env.TG_GROUP) throw new Error("Telegram membership check is not configured");
  const r = await fetch("https://api.telegram.org/bot" + env.TG_TOKEN + "/getChatMember?chat_id=" + encodeURIComponent(env.TG_GROUP) + "&user_id=" + encodeURIComponent(id));
  const j = await r.json();
  if (!r.ok || !j.ok) throw new Error("Telegram could not verify group membership");
  return ["member", "administrator", "creator", "restricted"].includes(j.result.status);
}
function json(data, status = 200, extra = {}) { return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "Content-Type, Authorization", ...extra } }); }
async function handleGame(request, env) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "Content-Type, Authorization" } });
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const body = await request.json(), user = await telegramUser(body.initData, env.TG_TOKEN);
    if (!user || !Number.isSafeInteger(Number(user.id)) || Number(user.id) <= 0) return json({ ok: false, error: "telegram_auth_required" }, 401);
    const id = Number(user.id), username = user.username || "", first = user.first_name || "Usuario", last = user.last_name || "", photo = user.photo_url || "", game = body.game, action = body.action;
    if (game === "flor") {
      if (action === "profile") {
        const reg = await dbRpc(env, "flor_register_user", { p_telegram_id: id, p_username: username, p_first_name: first, p_last_name: last, p_photo_url: photo });
        const profile = await dbRpc(env, "flor_get_user", { p_telegram_id: id });
        return json({ ok: true, registered: reg, user: profile });
      }
      if (action === "water") {
        const profile = await dbRpc(env, "flor_get_user", { p_telegram_id: id });
        if (!profile || profile.ok !== true) await dbRpc(env, "flor_register_user", { p_telegram_id: id, p_username: username, p_first_name: first, p_last_name: last, p_photo_url: photo });
        return json(await dbRpc(env, "flor_regar", { p_telegram_id: id }));
      }
    }
    if (game === "mascota") {
      if (!(await isGroupMember(id, env))) return json({ ok: false, error: "not_group_member" }, 403);
      if (action === "profile") {
        await dbRpc(env, "register_telegram_user", { p_telegram_id: id, p_username: username, p_first_name: first, p_last_name: last, p_photo_url: photo });
        const [rows, total, leaderboard, minigames] = await Promise.all([
          dbGet(env, "pet_users?telegram_id=eq." + id + "&select=telegram_id,username,first_name,points,feeds,streak,last_checkin"),
          dbGet(env, "pet_total?id=eq.1&select=total_points"),
          dbGet(env, "pet_users?points=gt.0&select=first_name,username,points&order=points.desc&limit=5"),
          dbGet(env, "pet_minigame_best?telegram_id=eq." + id + "&select=game,best_level,window_started_at&order=game.asc")
        ]);
        return json({ ok: true, user: rows[0] || null, total: total[0]?.total_points || 0, leaderboard, minigames });
      }
      if (action === "checkin") return json(await dbRpc(env, "do_checkin", { p_telegram_id: id }));
      if (action === "gift") return json(await dbRpc(env, "do_gift", { p_telegram_id: id }));
      const rules = { feed: { points: 2, cooldown: 4 }, train: { points: 3, cooldown: 8 }, pet: { points: 1, cooldown: 2 }, quiz: { points: 2, cooldown: 6 } };
      if (rules[action]) return json(await dbRpc(env, "do_action", { p_telegram_id: id, p_source: action, p_points: rules[action].points, p_cooldown_hours: rules[action].cooldown }));
      if (action === "minigame") {
        const gameName = body.minigame, level = Number(body.level);
        if (!["quiz", "feed"].includes(gameName) || !Number.isInteger(level) || level < 1 || level > 10) return json({ ok: false, error: "invalid_minigame" }, 400);
        return json(await dbRpc(env, "do_minigame_score", { p_telegram_id: id, p_game: gameName, p_level: level }));
      }
    }
    return json({ ok: false, error: "unknown_action" }, 400);
  } catch (error) {
    console.error("[NERIUM GAME] request failed", error?.message || "unknown");
    return json({ ok: false, error: "database_or_service_unavailable" }, 503);
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "NERIUM GAME", configured: Boolean(env.DATABASE_URL && env.TG_TOKEN && env.TG_GROUP), ready: Boolean(env.DATABASE_URL && env.TG_TOKEN && env.TG_GROUP) });
    if (url.pathname === "/api/game") return handleGame(request, env);
    return json({ ok: false, error: "not_found" }, 404);
  }
};
