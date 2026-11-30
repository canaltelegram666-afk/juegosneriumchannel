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
if "wheelModal" not in html or "id=\"openWheel\"" not in html:
    raise SystemExit("The downloaded page does not look like the expected NERIUM Dragon game.")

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
