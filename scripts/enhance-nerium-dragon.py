#!/usr/bin/env python3
"""Apply the Telegram guest-name and original game-music enhancement to the live Dragon page."""
from pathlib import Path
import re
import sys

if len(sys.argv) != 2:
    raise SystemExit("Usage: enhance-nerium-dragon.py <mascota/index.html>")

page = Path(sys.argv[1])
html = page.read_text(encoding="utf-8")
upper = html.upper()
for marker in ("ACCESO TELEGRAM", "INVITADO", "MÚSICA Y SONIDOS"):
    if marker not in upper:
        raise RuntimeError("Live Dragon page is missing the expected marker: " + marker)

script = r"""<script id="nerium-game-enhancements-v1">
(() => {
  const tg = window.Telegram && window.Telegram.WebApp;
  const user = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
  const firstLast = user ? [user.first_name, user.last_name].filter(Boolean).join(" ").trim() : "";
  const displayName = firstLast
    ? firstLast + (user.username ? " (@" + user.username + ")" : "")
    : (user && user.username ? "@" + user.username : "");

  function updateGuestName() {
    if (!displayName || !document.body) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const targets = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!/INVITADO/i.test(node.nodeValue || "")) continue;
      const owner = node.parentElement;
      if (!owner || owner.closest("script,style,noscript,textarea")) continue;
      let element = owner;
      let inTelegramGuestArea = false;
      for (let depth = 0; element && depth < 8; depth++, element = element.parentElement) {
        const text = (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();
        if (/ACCESO TELEGRAM/i.test(text) && /INVITADO/i.test(text)) {
          inTelegramGuestArea = true;
          break;
        }
      }
      if (inTelegramGuestArea) targets.push(node);
    }
    targets.forEach(node => {
      node.nodeValue = node.nodeValue.replace(/INVITADO/gi, displayName);
    });
  }

  if (displayName) {
    const observer = new MutationObserver(updateGuestName);
    const observe = () => {
      if (document.body) observer.observe(document.body, {subtree: true, childList: true, characterData: true});
      updateGuestName();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", observe, {once: true});
    } else {
      observe();
    }
  }

  function installGameMusic() {
    if (document.getElementById("nerium-game-music-panel")) return;
    const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,legend,summary,.sectionTitle,[data-title]"));
    const heading = headings.find(el => /Música y sonidos/i.test((el.textContent || "").trim()));
    const musicSection = heading && (heading.closest(".card,section,article,fieldset") || heading.parentElement);

    const panel = document.createElement("div");
    panel.id = "nerium-game-music-panel";
    panel.style.cssText = "margin-top:14px;padding:14px;border:1px solid #6688b8;border-radius:16px;background:linear-gradient(135deg,#203b60,#182b47);color:#f4f7ff;display:grid;gap:10px";
    const title = document.createElement("strong");
    title.textContent = "🎮 Música de aventura";
    title.style.cssText = "font-size:15px";
    const description = document.createElement("span");
    description.textContent = "Nueva banda sonora original estilo videojuego, en bucle.";
    description.style.cssText = "font-size:12px;color:#c7d8f0";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "▶ Activar música";
    button.setAttribute("aria-label", "Activar o pausar la música de aventura");
    button.style.cssText = "border:0;border-radius:12px;padding:12px 14px;background:linear-gradient(135deg,#b8d5ff,#83a9f4);color:#102442;font-weight:800;font-size:14px;cursor:pointer";
    const volumeRow = document.createElement("label");
    volumeRow.style.cssText = "display:flex;align-items:center;gap:10px;font-size:13px;color:#e4edff";
    const volumeText = document.createElement("span");
    volumeText.textContent = "Volumen";
    const volume = document.createElement("input");
    volume.type = "range";
    volume.min = "0";
    volume.max = "100";
    volume.step = "1";
    volume.value = "80";
    volume.setAttribute("aria-label", "Volumen de la música de aventura");
    volume.style.cssText = "flex:1;min-width:80px;accent-color:#a9caff";
    const volumeValue = document.createElement("span");
    volumeValue.textContent = "80%";
    volumeValue.style.cssText = "min-width:34px;text-align:right;font-variant-numeric:tabular-nums";
    volumeRow.append(volumeText, volume, volumeValue);
    const status = document.createElement("span");
    status.textContent = "Pulsa activar para escuchar la nueva música.";
    status.style.cssText = "font-size:11px;color:#b7cbe8";
    panel.append(title, description, button, volumeRow, status);
    if (musicSection) {
      musicSection.appendChild(panel);
    } else {
      (document.querySelector("main") || document.body).appendChild(panel);
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    let context = null;
    let master = null;
    let timer = null;
    let playing = false;
    let step = 0;
    let nextNoteTime = 0;
    const stepDuration = 60 / 108 / 2;
    const roots = [36, 43, 45, 41];
    const arpeggio = [24, 31, 36, 31, 28, 31, 36, 31];
    const melody = [
      72, null, 76, 79, 76, null, 74, null,
      72, null, 67, 72, 76, null, 79, null,
      81, null, 79, 76, 74, null, 72, null,
      67, null, 72, 74, 76, null, 72, null
    ];

    function hz(note) {
      return 440 * Math.pow(2, (note - 69) / 12);
    }

    function tone(note, start, duration, type, peak) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(hz(note), start);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(peak, start + 0.018);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(envelope);
      envelope.connect(master);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.035);
    }

    function scheduleNotes() {
      if (!playing || !context) return;
      while (nextNoteTime < context.currentTime + 0.22) {
        const bar = Math.floor(step / 8) % 4;
        const position = step % 8;
        const root = roots[bar];
        if (position % 2 === 0) tone(root, nextNoteTime, 0.34, "triangle", 0.16);
        tone(root + arpeggio[position], nextNoteTime, 0.18, "triangle", 0.095);
        if (melody[step] !== null) tone(melody[step], nextNoteTime, 0.22, "square", 0.075);
        if (position === 0) {
          [root + 24, root + 28, root + 31].forEach(note => tone(note, nextNoteTime, 1.8, "sine", 0.025));
        }
        nextNoteTime += stepDuration;
        step = (step + 1) % 32;
      }
    }

    function mutePreviousBackgroundMusic() {
      const section = musicSection || document;
      section.querySelectorAll("audio").forEach(audio => {
        const source = [
          audio.id || "",
          audio.className || "",
          audio.getAttribute("src") || "",
          audio.querySelector("source")?.getAttribute("src") || ""
        ].join(" ");
        if (audio.loop || /music|musica|ambient|ambiente|background|bgm/i.test(source)) {
          audio.pause();
          audio.volume = 0;
        }
      });
    }

    async function startMusic() {
      if (!AudioContextClass) {
        status.textContent = "Este navegador no permite reproducir la música generada.";
        return;
      }
      if (!context) {
        context = new AudioContextClass();
        master = context.createGain();
        master.gain.value = 0;
        master.connect(context.destination);
      }
      await context.resume();
      mutePreviousBackgroundMusic();
      playing = true;
      nextNoteTime = context.currentTime + 0.06;
      timer = window.setInterval(scheduleNotes, 35);
      master.gain.setTargetAtTime((Number(volume.value) / 100) * 0.9, context.currentTime, 0.1);
      button.textContent = "⏸ Pausar música";
      status.textContent = "Música de aventura activa · melodía original en bucle.";
    }

    function stopMusic() {
      if (!context || !playing) return;
      playing = false;
      if (timer) window.clearInterval(timer);
      timer = null;
      master.gain.setTargetAtTime(0, context.currentTime, 0.08);
      button.textContent = "▶ Activar música";
      status.textContent = "Música pausada.";
    }

    button.addEventListener("click", () => {
      if (playing) {
        stopMusic();
      } else {
        startMusic().catch(() => {
          status.textContent = "No se pudo iniciar el audio. Vuelve a pulsar activar.";
        });
      }
    });

    volume.addEventListener("input", () => {
      volumeValue.textContent = volume.value + "%";
      if (master && playing) {
        master.gain.setTargetAtTime((Number(volume.value) / 100) * 0.9, context.currentTime, 0.06);
      }
    });

    window.addEventListener("pagehide", stopMusic, {once: true});
  }

  function boot() {
    updateGuestName();
    installGameMusic();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, {once: true});
  } else {
    boot();
  }
})();
</script>
"""

html = re.sub(
    r'<script\s+id="nerium-game-enhancements-v1">.*?</script>',
    "",
    html,
    flags=re.IGNORECASE | re.DOTALL,
)
body_close = re.search(r"</body\s*>", html, flags=re.IGNORECASE)
if not body_close:
    raise RuntimeError("Could not find the closing body tag in the live Dragon page")
html = html[:body_close.start()] + script + "\n" + html[body_close.start():]
page.write_text(html, encoding="utf-8")
print("Applied Telegram account name and louder original adventure soundtrack.")
