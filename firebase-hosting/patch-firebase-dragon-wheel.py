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
if (
    "wheel_extra_spins" in html
    and "Disponible · 1 tirada diaria" in html
    and "function renderWheel" in html
):
    print("Dragon roulette status is already patched in the published page.")
elif "function renderActions(){\n  const user=profile?.user||{};" in html:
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
if "wheelModal" not in html or 'id="openWheel"' not in html or 'id="rankTrack"' not in html or 'id="rankUp"' not in html or 'id="rankDown"' not in html:
    raise SystemExit("The downloaded page does not look like the current NERIUM Dragon game.")

external_browser_script = r"""<script id="nerium-external-browser-gate-v1">
(function () {
  var tg = window.Telegram && window.Telegram.WebApp;
  if (!tg) return;
  var platform = String(tg.platform || "").toLowerCase();
  var desktopPlatforms = { tdesktop: true, macos: true, web: true, weba: true, webk: true };
  if (!desktopPlatforms[platform]) return;
  window.__NERIUM_EXTERNAL_BROWSER_GATE__ = true;
  try { if (typeof tg.ready === "function") tg.ready(); } catch (e) {}
  var targetUrl = window.location.href;
  try {
    var target = new URL(window.location.href);
    target.searchParams.set("nerium_open_external", "1");
    targetUrl = target.toString();
  } catch (e) {
    targetUrl = window.location.href + (window.location.search ? "&" : "?") + "nerium_open_external=1";
  }
  function showLauncher() {
    if (!document.body || document.getElementById("neriumExternalBrowserOverlay")) return;
    var overlay = document.createElement("div");
    overlay.id = "neriumExternalBrowserOverlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:100vh;padding:28px 20px;background:radial-gradient(circle at top,#35121b 0,#10090d 62%,#070709 100%);color:#fff;font:16px system-ui,sans-serif;overflow:auto";
    overlay.innerHTML = ''
      + '<section style="box-sizing:border-box;width:min(460px,100%);padding:30px 24px;text-align:center;background:linear-gradient(155deg,#211319,#100c10);border:1px solid #783044;border-radius:26px;box-shadow:0 18px 55px #0009">'
      + '<div style="font-size:48px;margin-bottom:12px">🔒</div>'
      + '<h1 style="font-size:25px;margin:0 0 12px">NERIUM · Juegos</h1>'
      + '<p style="line-height:1.55;color:#e2cbd1;margin:0 0 22px">Para jugar desde ordenador o Telegram Web, abre el juego en tu navegador. Así evitamos utilizar la ventana integrada de Telegram.</p>'
      + '<button id="neriumOpenExternal" type="button" style="width:100%;border:0;border-radius:15px;padding:16px 18px;background:linear-gradient(135deg,#d51b3d,#8e1028);color:#fff;font-size:17px;font-weight:700;cursor:pointer">🌐 Abrir juego en el navegador</button>'
      + '<p style="font-size:13px;line-height:1.5;color:#bbaab0;margin:18px 0 0">Si no se abre automáticamente, utiliza este enlace:</p>'
      + '<a id="neriumExternalLink" style="display:inline-block;margin-top:8px;color:#ff9bad;font-weight:600" target="_blank" rel="noopener noreferrer">Abrir en una pestaña nueva</a>'
      + '<p style="font-size:12px;color:#8f858a;margin:18px 0 0">En Android y iPhone, el juego seguirá abriéndose dentro de Telegram.</p>'
      + '</section>';
    document.body.appendChild(overlay);
    var button = document.getElementById("neriumOpenExternal");
    var link = document.getElementById("neriumExternalLink");
    if (link) link.href = targetUrl;
    if (button) button.addEventListener("click", function () {
      button.disabled = true;
      button.textContent = "Abriendo navegador…";
      try {
        if (tg && typeof tg.openLink === "function") {
          tg.openLink(targetUrl);
          return;
        }
      } catch (e) {}
      button.disabled = false;
      button.textContent = "🌐 Abrir juego en el navegador";
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showLauncher);
  else showLauncher();
})();
</script>
"""

def install_external_browser_gate(markup, label):
    markup = re.sub(
        r'<script\s+id="nerium-external-browser-gate-v1">.*?</script>',
        "",
        markup,
        flags=re.IGNORECASE | re.DOTALL,
    )
    head_close = re.search(r"</head\s*>", markup, flags=re.IGNORECASE)
    if not head_close:
        raise SystemExit("Could not find </head> in " + label)
    return markup[:head_close.start()] + external_browser_script + "\n" + markup[head_close.start():]

flor_page = site / "flor" / "index.html"
if not flor_page.is_file():
    raise SystemExit("Firebase mirror is missing flor/index.html")
flor_html = flor_page.read_text(encoding="utf-8")
html = install_external_browser_gate(html, "mascota/index.html")
flor_html = install_external_browser_gate(flor_html, "flor/index.html")

# Desktop Telegram may expose the WebApp object before initData is ready.
# Always signal ready/expand when the Telegram bridge exists.
html = html.replace(
    "if(tg?.initDataUnsafe?.user&&tg?.initData){tg.ready();tg.expand();}",
    "if(tg){try{tg.ready();tg.expand()}catch(e){}}",
)
# Prefer Telegram's own deep-link handler inside Telegram Desktop; keep a popup fallback.
html = html.replace(
    "window.open(url,'_blank','noopener');",
    "if(tg?.openTelegramLink){try{tg.openTelegramLink(url)}catch(e){window.open(url,'_blank','noopener')}}else{window.open(url,'_blank','noopener')};",
)
# Use the available width of Telegram Desktop sooner instead of forcing a single narrow column.
html = html.replace("@media(min-width:1001px)", "@media(min-width:820px)")
html = html.replace("@media(max-width:1000px)", "@media(max-width:819px)")

ranking_script = r"""<script id="nerium-dragon-ranking-pagination-v2">
(() => {
  const track = document.getElementById("rankTrack");
  const previous = document.getElementById("rankUp");
  const next = document.getElementById("rankDown");
  const hint = document.getElementById("rankHint");
  if (!track || !previous || !next || !hint) return;

  const endpoint = "https://nerium-dragon.canaltelegram666.workers.dev/api/game";
  const pageSize = 5;
  let rows = [];
  let total = 0;
  let offset = 0;
  let busy = false;
  let loaded = false;
  let internalRender = false;

  function render() {
    internalRender = true;
    track.innerHTML = "";
    if (!rows.length) {
      const empty = document.createElement("div");
      empty.className = "leader";
      empty.textContent = busy ? "Cargando clasificación…" : "Aún no hay participantes con puntos.";
      track.appendChild(empty);
    } else {
      rows.forEach((user, index) => {
        const rank = offset + index + 1;
        const row = document.createElement("div");
        row.className = "leader";

        const position = document.createElement("span");
        position.className = "rankNum";
        position.textContent = rank === 1 ? "🥇 1." :
          rank === 2 ? "🥈 2." :
          rank === 3 ? "🥉 3." : "#" + rank;

        const name = document.createElement("span");
        name.className = "leaderName";
        name.textContent = user.first_name || user.username || "Jugador";

        const points = document.createElement("b");
        points.textContent = Number(user.points || 0) + " XP";

        row.append(position, name, points);
        track.appendChild(row);
      });
    }

    track.style.transform = "translateY(0)";
    previous.disabled = busy || offset <= 0;
    next.disabled = busy || offset + rows.length >= total;
    hint.textContent = total
      ? "Mostrando " + (offset + 1) + "–" + Math.min(offset + rows.length, total) + " de " + total
      : (busy ? "Cargando ranking…" : "Sin clasificación todavía");

    window.setTimeout(() => { internalRender = false; }, 0);
  }

  async function loadPage(nextOffset) {
    if (busy || nextOffset < 0 || (total > 0 && nextOffset >= total)) return;
    busy = true;
    render();
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          game: "dragon",
          action: "leaderboard",
          offset: nextOffset
        })
      });
      const data = await response.json();
      if (!response.ok || !data || data.ok !== true) {
        throw new Error((data && data.error) || "ranking_unavailable");
      }
      rows = Array.isArray(data.leaderboard) ? data.leaderboard : [];
      total = Number(data.total || 0);
      offset = Number(data.offset || 0);
      loaded = true;
    } catch (error) {
      console.warn("[NERIUM DRAGON] No se pudo cargar el ranking", error);
      if (!loaded) hint.textContent = "No se pudo cargar el ranking. Inténtalo de nuevo.";
    } finally {
      busy = false;
      render();
    }
  }

  previous.onclick = () => loadPage(offset - pageSize);
  next.onclick = () => loadPage(offset + pageSize);

  // The original profile renderer can redraw the first five rows after login.
  // Restore the server-paginated page if that happens.
  const observer = new MutationObserver(() => {
    if (loaded && !internalRender) render();
  });
  observer.observe(track, { childList: true });

  loadPage(0);
})();
</script>
"""

html = re.sub(
    r'<script\s+id="nerium-dragon-ranking-pagination-v\d+">.*?</script>',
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

if 'id="nerium-external-browser-gate-v1"' not in html or 'id="nerium-external-browser-gate-v1"' not in flor_html:
    raise SystemExit("External-browser gate is missing from one or more game pages.")
page.write_text(html, encoding="utf-8")
flor_page.write_text(flor_html, encoding="utf-8")
print("Dragon and Flor external-browser launchers installed.")
print("Dragon page validated; inline JavaScript syntax is OK.")

# Validation workflow is configured for Firebase Hosting.

# Trigger first production publication after Firebase credentials setup.
