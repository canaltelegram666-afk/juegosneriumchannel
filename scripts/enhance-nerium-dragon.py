#!/usr/bin/env python3
"""Apply Telegram account-name display and automatic full-volume adventure music."""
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
  const telegramUser = tg && tg.initDataUnsafe && tg.initDataUnsafe.user;
  let currentUser = telegramUser || null;

  function getDisplayName(user) {
    if (!user) return "";
    const firstLast = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
    const username = user.username ? "@" + user.username : "";
    if (firstLast && username) return firstLast + " (" + username + ")";
    return firstLast || username;
  }

  function updateGuestName(user) {
    if (user) {
      currentUser = {
        ...(telegramUser || {}),
        ...(currentUser || {}),
        ...user
      };
      if (!currentUser.first_name && telegramUser && telegramUser.first_name) currentUser.first_name = telegramUser.first_name;
      if (!currentUser.last_name && telegramUser && telegramUser.last_name) currentUser.last_name = telegramUser.last_name;
      if (!currentUser.username && telegramUser && telegramUser.username) currentUser.username = telegramUser.username;
    }
    const displayName = getDisplayName(currentUser);
    if (!displayName || !document.body) return;

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const targets = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const value = node.nodeValue || "";
      if (!/\bINVITADO\b/i.test(value)) continue;
      const owner = node.parentElement;
      if (!owner || owner.closest("script,style,noscript,textarea")) continue;

      let element = owner;
      let belongsToTelegramAccess = /ACCESO TELEGRAM/i.test(value);
      while (element && element !== document.body) {
        const text = (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();
        if (/ACCESO TELEGRAM/i.test(text) && /\bINVITADO\b/i.test(text)) {
          belongsToTelegramAccess = true;
          break;
        }
        element = element.parentElement;
      }
      if (belongsToTelegramAccess) targets.push(node);
    }

    targets.forEach(node => {
      node.nodeValue = (node.nodeValue || "").replace(/\bINVITADO\b/gi, displayName);
    });
  }

  // The profile API contains the same registered Telegram name used by the ranking.
  // Hook the existing renderer so the access label is updated from that verified profile.
  const originalRender = window.render;
  if (typeof originalRender === "function" && !originalRender.__neriumGuestNameWrapped) {
    const wrappedRender = function(data) {
      const result = originalRender.apply(this, arguments);
      updateGuestName(data && data.user ? data.user : telegramUser);
      return result;
    };
    wrappedRender.__neriumGuestNameWrapped = true;
    window.render = wrappedRender;
  }

  const guestObserver = new MutationObserver(() => updateGuestName());
  const observeGuestArea = () => {
    if (document.body) {
      guestObserver.observe(document.body, {subtree: true, childList: true, characterData: true});
      updateGuestName();
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", observeGuestArea, {once: true});
  } else {
    observeGuestArea();
  }

  function installAutomaticGameMusic() {
    // Remove the old visible music panel: playback is automatic and uses device volume.
    document.querySelectorAll("#nerium-game-music-panel").forEach(panel => panel.remove());

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    let context = null;
    let master = null;
    let timer = null;
    let playing = false;
    let waitingForGesture = false;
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
        if (position % 2 === 0) tone(root, nextNoteTime, 0.34, "triangle", 0.22);
        tone(root + arpeggio[position], nextNoteTime, 0.18, "triangle", 0.15);
        if (melody[step] !== null) tone(melody[step], nextNoteTime, 0.22, "square", 0.12);
        if (position === 0) {
          [root + 24, root + 28, root + 31].forEach(note => tone(note, nextNoteTime, 1.8, "sine", 0.045));
        }
        nextNoteTime += stepDuration;
        step = (step + 1) % 32;
      }
    }

    function mutePreviousBackgroundMusic() {
      const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,legend,summary,.sectionTitle,[data-title]"));
      const heading = headings.find(el => /Música y sonidos/i.test((el.textContent || "").trim()));
      const section = heading && (heading.closest(".card,section,article,fieldset") || heading.parentElement);
      const audios = section ? section.querySelectorAll("audio") : document.querySelectorAll("audio");

      audios.forEach(audio => {
        const source = [
          audio.id || "",
          audio.className || "",
          audio.getAttribute("src") || "",
          audio.querySelector("source")?.getAttribute("src") || ""
        ].join(" ");
        if (section || audio.loop || /music|musica|ambient|ambiente|background|bgm/i.test(source)) {
          audio.pause();
          audio.volume = 0;
          audio.muted = true;
        }
      });
    }

    async function startMusic() {
      if (playing) return;
      if (!context) {
        context = new AudioContextClass();
        master = context.createGain();
        master.gain.value = 1;
        master.connect(context.destination);
      }
      await context.resume();
      if (context.state !== "running") throw new Error("Audio playback is waiting for a user gesture");

      mutePreviousBackgroundMusic();
      playing = true;
      nextNoteTime = context.currentTime + 0.06;
      timer = window.setInterval(scheduleNotes, 35);
      master.gain.setTargetAtTime(1, context.currentTime, 0.05);
    }

    function waitForFirstInteraction() {
      if (waitingForGesture || playing) return;
      waitingForGesture = true;
      const retry = () => {
        ["pointerdown", "touchstart", "keydown", "click"].forEach(eventName => {
          document.removeEventListener(eventName, retry, true);
        });
        waitingForGesture = false;
        startMusic().catch(() => waitForFirstInteraction());
      };
      ["pointerdown", "touchstart", "keydown", "click"].forEach(eventName => {
        document.addEventListener(eventName, retry, {capture: true, once: true});
      });
    }

    // Start on page load where autoplay is allowed; otherwise start invisibly
    // on the first normal interaction with the game. No extra music button is shown.
    startMusic().catch(() => waitForFirstInteraction());

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && playing && context && context.state === "suspended") {
        context.resume().catch(() => {});
      }
    });

    window.addEventListener("pagehide", () => {
      playing = false;
      if (timer) window.clearInterval(timer);
      timer = null;
      if (context && context.state !== "closed") context.close().catch(() => {});
    }, {once: true});
  }

  function boot() {
    updateGuestName();
    installAutomaticGameMusic();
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
print("Applied automatic adventure music at 100% device-controlled volume and Telegram profile name.")
