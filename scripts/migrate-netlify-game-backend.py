#!/usr/bin/env python3
from pathlib import Path
import re
import sys

COMMUNITY = "https://nerium-community.canaltelegram666.workers.dev"
FLOR = "https://nerium-flor.canaltelegram666.workers.dev"
DRAGON = "https://nerium-dragon.canaltelegram666.workers.dev"


def adapter(kind: str) -> str:
    game_api = FLOR if kind == "flor" else DRAGON
    endpoint = f"const ENDPOINT_TELEGRAM = '{FLOR}/api/flor';" if kind == "flor" else f"const ENDPOINT_BOT = '{DRAGON}/api/dragon';"
    return f"""const API_COMMUNITY = '{COMMUNITY}';
const API_GAME = '{game_api}';
const GAME_KIND = '{kind}';
const WEB_SESSION_KEY = 'nerium.web.session.' + GAME_KIND;
const BOT_USERNAME = 'NeriumChannelBot';
{endpoint}
function getWebSession() {{
  try {{ return localStorage.getItem(WEB_SESSION_KEY) || ''; }} catch (e) {{ return ''; }}
}}
async function postJson(url, body) {{
  const response = await fetch(url, {{
    method: 'POST',
    headers: {{ 'Content-Type': 'application/json' }},
    body: JSON.stringify(body)
  }});
  let data;
  try {{ data = await response.json(); }} catch (e) {{ data = {{ ok: false, error: 'invalid_server_response' }}; }}
  return {{ response, data }};
}}
async function callGame(action, extra = {{}}) {{
  const tg = window.Telegram?.WebApp;
  const result = await postJson(API_GAME + '/api/game', {{
    game: GAME_KIND,
    action,
    initData: tg?.initData || '',
    webSession: getWebSession(),
    ...extra
  }});
  if (!result.response.ok) throw new Error(result.data?.error || result.data?.reason || 'game_api_error');
  return result.data;
}}
function makeQuery(table) {{
  const filters = {{}};
  let rowLimit = 20;
  const query = {{
    select() {{ return query; }},
    eq(field, value) {{ filters[field] = value; return query; }},
    order() {{ return query; }},
    limit(value) {{ rowLimit = Number(value) || 20; return query; }},
    single() {{ return execute(true); }},
    maybeSingle() {{ return execute(false); }},
    then(resolve, reject) {{ return execute(false).then(resolve, reject); }}
  }};
  async function execute(requireRow) {{
    try {{
      const profile = await callGame('profile');
      let data;
      if (table === 'pet_total') data = {{ total_points: profile.total || 0 }};
      else if (table === 'pet_users' && Object.prototype.hasOwnProperty.call(filters, 'telegram_id')) data = profile.user || null;
      else if (table === 'pet_users') data = (profile.leaderboard || []).slice(0, rowLimit);
      else throw new Error('unsupported_table');
      if (requireRow && data === null) return {{ data: null, error: new Error('row_not_found') }};
      return {{ data, error: null }};
    }} catch (error) {{ return {{ data: null, error }}; }}
  }}
  return query;
}}
const sb = {{
  async rpc(fn, params = {{}}) {{
    try {{
      let data;
      if (fn === 'tg_consume_weblogin') {{
        const result = await postJson(API_COMMUNITY + '/api/web-login', {{ code: params.p_code }});
        if (!result.response.ok) return {{ data: result.data, error: new Error(result.data?.reason || result.data?.error || 'web_login_error') }};
        if (result.data?.ok && result.data.session) localStorage.setItem(WEB_SESSION_KEY, result.data.session);
        const user = result.data?.user || {{}};
        data = result.data?.ok ? {{
          ok: true,
          telegram_id: user.id,
          username: user.username || '',
          first_name: user.first_name || '',
          last_name: user.last_name || '',
          photo_url: user.photo_url || ''
        }} : result.data;
      }} else if (fn === 'tg_register_guest') {{
        const result = await postJson(API_COMMUNITY + '/api/guest', {{
          telegram_id: params.p_telegram_id,
          name: params.p_nombre
        }});
        if (!result.response.ok) return {{ data: result.data, error: new Error(result.data?.error || result.data?.reason || 'guest_registration_failed') }};
        if (result.data?.session) localStorage.setItem(WEB_SESSION_KEY, result.data.session);
        data = result.data;
      }} else if (fn === 'tg_register_user') {{
        const result = await callGame('profile');
        data = {{ ok: result.ok === true }};
      }} else if (GAME_KIND === 'flor' && fn === 'flor_get_user') {{
        const result = await callGame('profile');
        data = result.user || result;
      }} else if (GAME_KIND === 'flor' && fn === 'flor_regar') {{
        data = await callGame('water');
      }} else if (GAME_KIND === 'dragon' && fn === 'do_gift') {{
        data = await callGame('gift');
      }} else if (GAME_KIND === 'dragon' && fn === 'do_checkin') {{
        data = await callGame('checkin');
      }} else if (GAME_KIND === 'dragon' && fn === 'do_minigame_score') {{
        data = await callGame('minigame', {{ minigame: params.p_game, level: params.p_level }});
      }} else {{
        return {{ data: null, error: new Error('unsupported_operation:' + fn) }};
      }}
      return {{ data, error: null }};
    }} catch (error) {{ return {{ data: null, error }}; }}
  }},
  from(table) {{ return makeQuery(table); }}
}};
"""


def remove_floating_dragon_from_egg(source: str) -> str:
    # El dragón decorativo se superponía al huevo y tapaba parte de su silueta.
    source = re.sub(r"\.egg:after\s*\{[^}]*\}", "", source)
    if re.search(r"\.egg:after\s*\{", source):
        raise RuntimeError("Could not remove the floating dragon from the egg")
    return source


def patch(path: Path, kind: str):
    source = path.read_text(encoding="utf-8")
    if kind == "dragon":
        source = remove_floating_dragon_from_egg(source)
    if "const API_COMMUNITY = 'https://nerium-community.canaltelegram666.workers.dev';" in source and not re.search(r"supabase|vercel", source, re.I):
        if kind == "dragon":
            path.write_text(source, encoding="utf-8")
        return
    supabase_script = '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>'
    if source.count(supabase_script) != 1:
        raise RuntimeError(f"{path}: expected one legacy client script tag")
    source = source.replace(supabase_script, "")
    if kind == "flor":
        old = """const SUPABASE_URL  = 'https://ivilmlheayczozlbtheb.supabase.co';
const SUPABASE_ANON = 'sb_publishable_oGh53ffh6fA7DAUhXoX9zg_ttAuaKKr';
const ENDPOINT_TELEGRAM = 'https://flor-bot.vercel.app/api/flor';
const BOT_USERNAME = 'NeriumChannelBot';"""
    else:
        old = """const SUPABASE_URL  = 'https://ivilmlheayczozlbtheb.supabase.co';
const SUPABASE_ANON = 'sb_publishable_oGh53ffh6fA7DAUhXoX9zg_ttAuaKKr';
const ENDPOINT_BOT  = 'https://flor-bot.vercel.app/api/mascota';
const BOT_USERNAME  = 'NeriumChannelBot';"""
    if source.count(old) != 1:
        raise RuntimeError(f"{path}: legacy backend block not found exactly once")
    source = source.replace(old, adapter(kind).rstrip())
    old_client = "const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);"
    if source.count(old_client) != 1:
        raise RuntimeError(f"{path}: legacy client constructor not found exactly once")
    source = source.replace(old_client, "")
    notify_old = """        accion: 'notificar',
        initData,
        telegram_id: tgUser.id,"""
    notify_new = """        accion: 'notificar',
        initData,
        webSession: getWebSession(),
        telegram_id: tgUser.id,"""
    if source.count(notify_old) != 1:
        raise RuntimeError(f"{path}: notification payload not found exactly once")
    source = source.replace(notify_old, notify_new)
    source = source.replace("Supabase", "Neon").replace("supabase", "Neon")
    if re.search(r"supabase|vercel", source, re.I):
        raise RuntimeError(f"{path}: legacy provider reference remains")
    if kind == "dragon":
        source = remove_floating_dragon_from_egg(source)
    path.write_text(source, encoding="utf-8")


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Usage: migrate-netlify-game-backend.py <site-directory>")
    root = Path(sys.argv[1])
    patch(root / "flor" / "index.html", "flor")
    patch(root / "mascota" / "index.html", "dragon")
    print("Original game UI and images preserved; APIs now use Cloudflare Workers + Neon.")


if __name__ == "__main__":
    main()
