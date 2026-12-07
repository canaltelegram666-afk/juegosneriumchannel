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
  } catch (e) {}

  function showLauncher() {
    if (!document.body || document.getElementById("neriumExternalBrowserOverlay")) return;
    var overlay = document.createElement("div");
    overlay.id = "neriumExternalBrowserOverlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:100vh;padding:28px 20px;background:radial-gradient(circle at top,#35121b 0,#10090d 62%,#070709 100%);color:#fff;font:16px system-ui,sans-serif;overflow:auto";
    overlay.innerHTML =
      '<section style="box-sizing:border-box;width:min(460px,100%);padding:30px 24px;text-align:center;background:linear-gradient(155deg,#211319,#100c10);border:1px solid #783044;border-radius:26px;box-shadow:0 18px 55px #0009">' +
      '<div style="font-size:48px;margin-bottom:12px">🔒</div>' +
      '<h1 style="font-size:25px;margin:0 0 12px">NERIUM · Juegos</h1>' +
      '<p style="line-height:1.55;color:#e2cbd1;margin:0 0 22px">Para jugar desde ordenador o Telegram Web, abre el juego en tu navegador. Así evitamos utilizar la ventana integrada de Telegram.</p>' +
      '<button id="neriumOpenExternal" type="button" style="width:100%;border:0;border-radius:15px;padding:16px 18px;background:linear-gradient(135deg,#d51b3d,#8e1028);color:#fff;font-size:17px;font-weight:700;cursor:pointer">🌐 Abrir juego en el navegador</button>' +
      '<p style="font-size:13px;line-height:1.5;color:#bbaab0;margin:18px 0 0">Si no se abre automáticamente, utiliza este enlace:</p>' +
      '<a id="neriumExternalLink" style="display:inline-block;margin-top:8px;color:#ff9bad;font-weight:600" target="_blank" rel="noopener noreferrer">Abrir en una pestaña nueva</a>' +
      '<p style="font-size:12px;color:#8f858a;margin:18px 0 0">En Android y iPhone, el juego seguirá abriéndose dentro de Telegram.</p>' +
      '</section>';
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
      var opened = null;
      try { opened = window.open(targetUrl, "_blank", "noopener,noreferrer"); } catch (e) {}
      if (!opened) {
        button.disabled = false;
        button.textContent = "🌐 Abrir juego en el navegador";
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showLauncher);
  else showLauncher();
})();