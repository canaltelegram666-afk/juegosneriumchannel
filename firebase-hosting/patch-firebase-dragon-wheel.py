#!/usr/bin/env python3
"""Patch only the Dragon daily-wheel button state in the currently published Firebase site."""
from pathlib import Path
import re
import subprocess
import sys
import tempfile

if len(sys.argv) != 2:
    raise SystemExit("Usage: patch-firebase-dragon-wheel.py <downloaded-site-root>")

site = Path(sys.argv[1])
page = site / "mascota" / "index.html"
if not page.is_file():
    raise SystemExit("Firebase mirror is missing mascota/index.html")

html = page.read_text(encoding="utf-8")
if "function renderActions(){\n  const user=profile?.user||{};" in html:
    print("Dragon roulette status is already patched.")
elif "function renderActions(){const user=profile?.user||{};" in html:
    old = """function renderActions(){const user=profile?.user||{};document.querySelectorAll('[data-action]').forEach(btn=>{const rule=actionRules[btn.dataset.action];if(!rule)return;const last=user[rule.field],done=completedToday(last),small=btn.querySelector('small');btn.disabled=busy||!profile||done;if(small)small.textContent=done?'Reinicia 00:00 UTC · '+formatRemaining(nextUtcResetMs()):'Disponible'});$('openWheel').disabled=busy||!profile;renderWheel()}"""
    new = """function renderActions(){
  const user=profile?.user||{};
  document.querySelectorAll('[data-action]').forEach(btn=>{
    const rule=actionRules[btn.dataset.action];
    if(!rule)return;
    const last=user[rule.field],done=completedToday(last),small=btn.querySelector('small');
    btn.disabled=busy||!profile||done;
    if(small)small.textContent=done?'Reinicia 00:00 UTC · '+formatRemaining(nextUtcResetMs()):'Disponible';
  });
  const wheel=$('openWheel');
  const wheelExtra=Number(user.wheel_extra_spins||0)>0;
  const wheelDone=completedToday(user.last_wheel);
  const wheelSmall=wheel?.querySelector('small');
  if(wheel){
    wheel.disabled=busy||!profile||(!wheelExtra&&wheelDone);
    if(wheelSmall){
      wheelSmall.textContent=wheelExtra
        ?'Tirada extra ×2 disponible'
        :wheelDone
          ?'Reinicia 00:00 UTC · '+formatRemaining(nextUtcResetMs())
          :'Disponible · 1 tirada diaria';
    }
  }
  renderWheel();
}"""
    html = html.replace(old, new, 1)
    page.write_text(html, encoding="utf-8")
    print("Patched Dragon roulette status in mascota/index.html.")
else:
    raise SystemExit("The expected original renderActions() function was not found; refusing to alter or publish an unknown page.")

required = [
    "const wheelExtra=Number(user.wheel_extra_spins||0)>0;",
    "const wheelDone=completedToday(user.last_wheel);",
    "Reinicia 00:00 UTC · '+formatRemaining(nextUtcResetMs())",
    "Disponible · 1 tirada diaria",
]
if not all(token in html for token in required):
    raise SystemExit("The roulette status patch did not pass its content checks.")
if "wheelModal" not in html or "id=\"openWheel\"" not in html or 'id="leaderboard"' not in html:
    raise SystemExit("The downloaded page does not look like the expected NERIUM Dragon game.")

# Diagnostic release: keep a snapshot of the exact Firebase HTML before patching.
# The production page can use a newer markup than the legacy repository copy.
ranking_script = r"""<script id="nerium-dragon-ranking-pagination-v1">
(() => {
  const tg = window.Telegram && window.Telegram.WebApp;
  const api = "https://nerium-dragon.canaltelegram666.workers.dev/api/game";
  const pageSize = 5;
  let rows = [];
  let total = 0;
  let offset = 0;
  let busy = false;
  let userNavigated = false;

  const style = document.createElement("style");
  style.textContent = [
    ".nerium-ranking-controls{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:12px}",
    ".nerium-ranking-button{border:1px solid #a52a35;border-radius:11px;background:#211216;color:#fff;padding:8px 13px;font-weight:800;font-size:13px;cursor:pointer}",
    ".nerium-ranking-button:disabled{opacity:.35;cursor:not-allowed}",
    ".nerium-ranking-page{color:#c6c6cc;font-size:12px;font-weight:750;white-space:nowrap}"
  ].join("");
  document.head.appendChild(style);

  function root() {
    return document.getElementById("leaderboard");
  }

  function render() {
    const target = root();
    if (!target || !rows.length) return;
    target.innerHTML = "";
    rows.forEach((user, index) => {
      const rank = offset + index + 1;
      const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : rank === 4 ? "4️⃣" : rank === 5 ? "5️⃣" : "#" + rank;
      const row = document.createElement("div");
      row.className = "leader";
      const name = (user.first_name || user.username || "Jugador") +
        (user.username && user.username !== "invitado" ? " (@" + user.username + ")" : "");
      const left = document.createElement("strong");
      left.textContent = medal + " " + name;
      const right = document.createElement("span");
      right.className = "points";
      right.textContent = (user.points || 0) + " pts";
      row.append(left, right);
      target.appendChild(row);
    });

    if (total > pageSize) {
      const controls = document.createElement("div");
      controls.className = "nerium-ranking-controls";
      const previous = document.createElement("button");
      previous.type = "button";
      previous.className = "nerium-ranking-button";
      previous.textContent = "‹";
      previous.setAttribute("aria-label", "Página anterior del ranking");
      previous.disabled = busy || offset <= 0;
      previous.addEventListener("click", () => {
        userNavigated = true;
        loadPage(offset - pageSize);
      });

      const page = document.createElement("span");
      page.className = "nerium-ranking-page";
      page.textContent = (Math.floor(offset / pageSize) + 1) + " / " + Math.ceil(total / pageSize);

      const next = document.createElement("button");
      next.type = "button";
      next.className = "nerium-ranking-button";
      next.textContent = "›";
      next.setAttribute("aria-label", "Página siguiente del ranking");
      next.disabled = busy || offset + rows.length >= total;
      next.addEventListener("click", () => {
        userNavigated = true;
        loadPage(offset + pageSize);
      });
      controls.append(previous, page, next);
      target.appendChild(controls);
    }
  }

  async function loadPage(nextOffset) {
    if (busy || !tg || !tg.initData || nextOffset < 0 || (total && nextOffset >= total)) return;
    busy = true;
    const target = root();
    if (target) target.querySelectorAll("button").forEach(button => { button.disabled = true; });
    try {
      const response = await fetch(api, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game: "dragon",
          action: "leaderboard",
          initData: tg.initData,
          offset: nextOffset
        })
      });
      const data = await response.json();
      if (!response.ok || !data || data.ok !== true) throw new Error((data && data.error) || "ranking_unavailable");
      rows = Array.isArray(data.leaderboard) ? data.leaderboard : [];
      total = Number(data.total || 0);
      offset = Number(data.offset || 0);
      render();
    } catch (error) {
      console.warn("[NERIUM DRAGON] No se pudo cargar la página del ranking", error);
    } finally {
      busy = false;
      render();
    }
  }

  function install() {
    const target = root();
    if (!target || target.dataset.neriumRankingReady === "1") return;
    target.dataset.neriumRankingReady = "1";

    const original = window.renderLeaderboard;
    if (typeof original === "function" && !original.__neriumRankingWrapped) {
      const wrapped = function() {
        const result = original.apply(this, arguments);
        if (rows.length) render();
        return result;
      };
      wrapped.__neriumRankingWrapped = true;
      window.renderLeaderboard = wrapped;
    }

    loadPage(0);
    window.setTimeout(() => {
      if (!userNavigated && rows.length) render();
    }, 1500);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", install, { once: true });
  } else {
    install();
  }
})();
</script>
"""

html = re.sub(
    r'<script\s+id="nerium-dragon-ranking-pagination-v1">.*?</script>',
    "",
    html,
    flags=re.IGNORECASE | re.DOTALL,
)
body_close = re.search(r"</body\s*>", html, flags=re.IGNORECASE)
if not body_close:
    raise SystemExit("Could not find the closing body tag in the live Dragon page")
html = html[:body_close.start()] + ranking_script + "\n" + html[body_close.start():]

scripts = re.findall(r"<script(?:\s[^>]*)?>(.*?)</script>", html, flags=re.I | re.S)
with tempfile.TemporaryDirectory() as tmp:
    for index, content in enumerate(scripts):
        if not content.strip():
            continue
        js = Path(tmp) / f"inline-{index}.js"
        js.write_text(content, encoding="utf-8")
        subprocess.run(["node", "--check", str(js)], check=True)

print("Dragon page validated; inline JavaScript syntax is OK.")

# Validation workflow is configured for Firebase Hosting.

# Trigger first production publication after Firebase credentials setup.
