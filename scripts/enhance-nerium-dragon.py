#!/usr/bin/env python3
"""Add a toggle for the original adventure soundtrack and enforce Telegram-only access."""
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

  function updateTelegramName(user) {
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

  function normalizedText(element) {
    return [
      element.innerText || element.textContent || "",
      element.getAttribute && element.getAttribute("aria-label") || "",
      element.getAttribute && element.getAttribute("title") || "",
      typeof element.value === "string" ? element.value : ""
    ].join(" ").replace(/\s+/g, " ").trim();
  }

  function removeGuestAccess() {
    const guestOnly = /^(?:👤\s*)?(?:(?:acceso|entrar|continuar|iniciar|usar|modo|jugar)\s+(?:de\s+)?(?:como\s+)?)?invitad[oa]s?$/i;
    const explicitGuestSelectors = [
      '[data-auth-provider="guest"]',
      '[data-auth="guest"]',
      '[data-provider="guest"]',
      '.guest-access',
      '.guest-login',
      '.guest-option',
      '.access-guest',
      '.login-guest',
      '.acceso-invitado',
      '.acceso-invitado',
      '[class*="guest-access"]',
      '[class*="guest-login"]'
    ].join(",");

    document.querySelectorAll(explicitGuestSelectors).forEach(element => {
      if (!/telegram/i.test(normalizedText(element))) element.remove();
    });

    document.querySelectorAll("button,a,[role='button'],[role='option'],label,input[type='button'],input[type='submit'],.auth-option,.login-option,.access-option").forEach(element => {
      const label = normalizedText(element);
      if (!label || /telegram/i.test(label)) return;
      if (guestOnly.test(label) || /^(?:guest access|continue as guest|play as guest|guest login)$/i.test(label)) {
        const target = element.closest("button,a,[role='button']") || element;
        if (!/telegram/i.test(normalizedText(target))) target.remove();
      }
    });

    document.querySelectorAll("h1,h2,h3,h4,h5,legend").forEach(heading => {
      if (!guestOnly.test(normalizedText(heading))) return;
      const card = heading.closest(".card,section,article,fieldset");
      if (card && !/telegram/i.test(normalizedText(card))) card.remove();
      else heading.remove();
    });
  }

  function installAdventureMusic() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    let context = null;
    let master = null;
    let timer = null;
    let playing = false;
    let waitingForGesture = false;
    let step = 0;
    let nextNoteTime = 0;
    let toggleButton = null;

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
      if (!playing || !context || context.state !== "running") return;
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

    function findMusicSection() {
      const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,legend,summary,.sectionTitle,[data-title]"));
      const heading = headings.find(el => /Música y sonidos/i.test((el.textContent || "").trim()));
      return heading && (heading.closest(".card,section,article,fieldset") || heading.parentElement);
    }

    function mutePreviousBackgroundMusic(section) {
      const audios = section ? section.querySelectorAll("audio") : document.querySelectorAll("audio");
      audios.forEach(audio => {
        audio.pause();
        audio.volume = 0;
        audio.muted = true;
      });
      if (section) {
        section.querySelectorAll('input[type="range"],.volume-control,[class*="volume-control"]').forEach(control => control.remove());
      }
    }

    function updateToggleLabel() {
      if (!toggleButton) return;
      const label = playing ? "⏸ Pausar música" : "▶ Activar música";
      // Avoid recreating the text node on every MutationObserver callback.
      // Rewriting identical text here caused an endless observer loop and froze the page.
      if (toggleButton.textContent !== label) toggleButton.textContent = label;
      const pressed = String(playing);
      if (toggleButton.getAttribute("aria-pressed") !== pressed) toggleButton.setAttribute("aria-pressed", pressed);
      const ariaLabel = playing ? "Pausar música de aventura" : "Activar música de aventura";
      if (toggleButton.getAttribute("aria-label") !== ariaLabel) toggleButton.setAttribute("aria-label", ariaLabel);
      const title = ariaLabel;
      if (toggleButton.title !== title) toggleButton.title = title;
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

      mutePreviousBackgroundMusic(findMusicSection());
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setValueAtTime(1, context.currentTime);
      playing = true;
      nextNoteTime = context.currentTime + 0.06;
      timer = window.setInterval(scheduleNotes, 35);
      updateToggleLabel();
    }

    async function pauseMusic() {
      playing = false;
      if (timer) window.clearInterval(timer);
      timer = null;
      if (context && context.state !== "closed") {
        master.gain.cancelScheduledValues(context.currentTime);
        master.gain.setValueAtTime(0, context.currentTime);
        if (context.state === "running") await context.suspend();
      }
      updateToggleLabel();
    }

    function waitForFirstInteraction() {
      if (waitingForGesture || playing) return;
      waitingForGesture = true;
      const eventNames = ["pointerdown", "touchstart", "keydown", "click"];
      const retry = event => {
        if (event.target && event.target.closest && event.target.closest("#nerium-adventure-music-toggle")) {
          waitingForGesture = false;
          return;
        }
        eventNames.forEach(eventName => document.removeEventListener(eventName, retry, true));
        waitingForGesture = false;
        startMusic().catch(() => waitForFirstInteraction());
      };
      eventNames.forEach(eventName => {
        document.addEventListener(eventName, retry, {capture: true, once: true});
      });
    }

    async function toggleMusic() {
      if (playing) {
        await pauseMusic();
        return;
      }
      try {
        await startMusic();
      } catch (_) {
        updateToggleLabel();
        waitForFirstInteraction();
      }
    }

    function ensureMusicToggle() {
      const section = findMusicSection();
      const candidates = Array.from(document.querySelectorAll("button,a,[role='button'],label,input[type='button']"));
      const oldAmbientButton = candidates.find(element => /m[uú]sica\s+ambient|ambient.*m[uú]sica/i.test(normalizedText(element)));

      if (!toggleButton || !document.contains(toggleButton)) {
        toggleButton = document.getElementById("nerium-adventure-music-toggle");
      }
      if (!toggleButton) {
        toggleButton = document.createElement("button");
        toggleButton.id = "nerium-adventure-music-toggle";
        toggleButton.type = "button";
        toggleButton.className = oldAmbientButton && oldAmbientButton.className ? oldAmbientButton.className : "btn";
        if (oldAmbientButton && oldAmbientButton.getAttribute("style")) {
          toggleButton.setAttribute("style", oldAmbientButton.getAttribute("style"));
        } else {
          toggleButton.style.width = "100%";
        }
        toggleButton.addEventListener("click", toggleMusic);

        if (oldAmbientButton) {
          oldAmbientButton.replaceWith(toggleButton);
        } else if (section) {
          const controls = section.querySelector(".actions") || section;
          controls.appendChild(toggleButton);
        }
      }

      if (section) {
        mutePreviousBackgroundMusic(section);
        section.querySelectorAll('input[type="range"],.volume-control,[class*="volume-control"]').forEach(control => control.remove());
      }
      updateToggleLabel();
    }

    ensureMusicToggle();
    startMusic().catch(() => waitForFirstInteraction());

    const visibilityHandler = () => {
      if (!context || context.state === "closed" || !playing) return;
      if (document.hidden) {
        context.suspend().catch(() => {});
      } else {
        context.resume().then(() => {
          if (playing) nextNoteTime = context.currentTime + 0.06;
        }).catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", visibilityHandler);

    window.addEventListener("pagehide", () => {
      playing = false;
      if (timer) window.clearInterval(timer);
      timer = null;
      if (context && context.state !== "closed") context.close().catch(() => {});
    }, {once: true});

    return ensureMusicToggle;
  }

  let ensureMusicToggle = null;
  function boot() {
    updateTelegramName();
    removeGuestAccess();
    ensureMusicToggle = installAdventureMusic();
  }

  const originalRender = window.render;
  if (typeof originalRender === "function" && !originalRender.__neriumTelegramNameWrapped) {
    const wrappedRender = function(data) {
      const result = originalRender.apply(this, arguments);
      updateTelegramName(data && data.user ? data.user : telegramUser);
      removeGuestAccess();
      return result;
    };
    wrappedRender.__neriumTelegramNameWrapped = true;
    window.render = wrappedRender;
  }

  const observer = new MutationObserver(() => {
    updateTelegramName();
    removeGuestAccess();
    if (ensureMusicToggle) ensureMusicToggle();
  });
  const observePage = () => {
    if (!document.body) return;
    observer.observe(document.body, {subtree: true, childList: true, characterData: true});
    boot();
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", observePage, {once: true});
  } else {
    observePage();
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
print("Replaced ambient music with a 100%-volume adventure-music toggle and removed guest access.")
