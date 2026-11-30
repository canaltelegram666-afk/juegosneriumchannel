/* NERIUM shared browser API
 * Used by Flor de la Muerte and compatible NERIUM web mini-games.
 * No credentials are stored here; web sessions are short-lived signed tokens.
 */
(() => {
  "use strict";

  const COMMUNITY_API = "https://nerium-community.canaltelegram666.workers.dev";
  const GAME_APIS = {
    flor: "https://nerium-flor.canaltelegram666.workers.dev",
    dragon: "https://nerium-dragon.canaltelegram666.workers.dev"
  };

  const SESSION_KEYS = {
    flor: "nerium.flor.webSession.v1",
    dragon: "nerium.dragon.webSession.v1"
  };

  function sessionKey(game) {
    return SESSION_KEYS[game] || SESSION_KEYS.flor;
  }

  function readSession(game) {
    try {
      const key = sessionKey(game);
      const token = localStorage.getItem(key) || "";
      let user = null;
      try { user = JSON.parse(localStorage.getItem(key + ".user") || "null"); } catch (_) {}
      return { token, user };
    } catch (_) {
      return { token: "", user: null };
    }
  }

  function storeSession(game, data) {
    if (!data?.session) return;
    try {
      const key = sessionKey(game);
      localStorage.setItem(key, data.session);
      localStorage.setItem(key + ".user", JSON.stringify(data.user || null));
    } catch (_) {}
  }

  function identity(game, payload = {}) {
    const body = { ...payload };
    if (body.initData || body.webSession) return body;

    const initData = window.Telegram?.WebApp?.initData || "";
    if (initData) {
      body.initData = initData;
      return body;
    }

    const session = readSession(game).token;
    if (session) body.webSession = session;
    return body;
  }

  async function postJson(base, path, body) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(base + path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        cache: "no-store",
        signal: controller.signal,
        body: JSON.stringify(body)
      });
      const data = await response.json().catch(() => ({
        ok: false,
        error: "invalid_server_response"
      }));
      if (!response.ok && !data.error && !data.reason) {
        data.error = "http_" + response.status;
      }
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  async function game(gameName, action, extra = {}) {
    const base = GAME_APIS[gameName];
    if (!base) return { ok: false, error: "game_not_supported" };
    const body = identity(gameName, {
      game: gameName,
      action,
      ...extra
    });
    return postJson(base, "/api/game", body);
  }

  async function notify(gameName, payload = {}) {
    const base = GAME_APIS[gameName];
    if (!base) return { ok: false, error: "game_not_supported" };
    const body = identity(gameName, payload);
    if (!body.initData && !body.webSession) {
      return { ok: false, error: "telegram_auth_required" };
    }
    const route = gameName === "flor" ? "/api/flor" : "/api/dragon";
    return postJson(base, route, body);
  }

  async function webLogin(code) {
    const result = await postJson(COMMUNITY_API, "/api/web-login", { code });
    if (result?.ok && result.session && result.user) {
      storeSession("flor", result);
    }
    return result;
  }

  async function guest(telegramId, name) {
    const result = await postJson(COMMUNITY_API, "/api/guest", {
      telegram_id: Number(telegramId),
      name: String(name || "Invitado").slice(0, 80)
    });
    if (result?.ok && result.session && result.user) {
      storeSession("flor", result);
    }
    return result;
  }

  function clearSession(userId) {
    try {
      const key = sessionKey("flor");
      const current = readSession("flor");
      if (userId && current.user?.id && Number(current.user.id) !== Number(userId)) return;
      localStorage.removeItem(key);
      localStorage.removeItem(key + ".user");
    } catch (_) {}
  }

  window.NERIUM_API = Object.freeze({
    game,
    notify,
    webLogin,
    guest,
    clearSession
  });
})();
