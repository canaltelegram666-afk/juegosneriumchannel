import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]||'.');
const put=(name,data)=>writeFileSync(path.join(root,name),data);
put('shared/nerium-api.js',`/* NERIUM shared browser API — independent email/password accounts per game. */
(() => {
  "use strict";
  const GAME_APIS={flor:"https://nerium-flor.canaltelegram666.workers.dev",dragon:"https://nerium-dragon.canaltelegram666.workers.dev"};
  const SESSION_KEYS={flor:"nerium.flor.webSession.v1",dragon:"nerium.dragon.webSession.v1"};
  const key=g=>SESSION_KEYS[g]||SESSION_KEYS.flor;
  function read(g){try{return{token:localStorage.getItem(key(g))||"",user:JSON.parse(localStorage.getItem(key(g)+".user")||"null")}}catch(_){return{token:"",user:null}}}
  function store(g,d){if(!d?.session)return;try{localStorage.setItem(key(g),d.session);localStorage.setItem(key(g)+".user",JSON.stringify(d.user||null))}catch(_){}}
  function clear(g){try{localStorage.removeItem(key(g));localStorage.removeItem(key(g)+".user")}catch(_){}}
  function identity(g,p={}){const b={...p};if(!b.webSession){const s=read(g);if(s.token)b.webSession=s.token}return b}
  async function post(base,path,body){const c=typeof AbortController!=="undefined"?new AbortController():null,t=c?setTimeout(()=>c.abort(),15000):null;try{const r=await fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",...(c?{signal:c.signal}:{}),body:JSON.stringify(body)});const d=await r.json().catch(()=>({ok:false,error:"invalid_server_response"}));if(!r.ok&&!d.error)d.error="http_"+r.status;return d}finally{if(t)clearTimeout(t)}}
  async function game(g,a,x={}){const b=GAME_APIS[g];return b?post(b,"/api/game",identity(g,{game:g,action:a,...x})):{ok:false,error:"game_not_supported"}}
  async function accountRegister(g,p){const b=GAME_APIS[g];if(!b)return{ok:false,error:"game_not_supported"};const d=await post(b,"/api/account",{game:g,action:"register",...p});if(d?.ok&&d.session)store(g,d);return d}
  async function accountLogin(g,p){const b=GAME_APIS[g];if(!b)return{ok:false,error:"game_not_supported"};const d=await post(b,"/api/account",{game:g,action:"login",...p});if(d?.ok&&d.session)store(g,d);return d}
  async function accountProfile(g){const b=GAME_APIS[g];return b?post(b,"/api/account",identity(g,{game:g,action:"profile"})):{ok:false,error:"game_not_supported"}}
  async function updateAccountProfile(g,p){const b=GAME_APIS[g];return b?post(b,"/api/account",identity(g,{game:g,action:"update",...p})):{ok:false,error:"game_not_supported"}}
  async function changePassword(g,currentPassword,newPassword){const b=GAME_APIS[g];return b?post(b,"/api/account",identity(g,{game:g,action:"password",currentPassword,newPassword})):{ok:false,error:"game_not_supported"}}
  async function forgotPassword(g,email){const b=GAME_APIS[g];return b?post(b,"/api/account",{game:g,action:"forgotPassword",email}):{ok:false,error:"game_not_supported"}}
  async function resetPassword(g,token,newPassword){const b=GAME_APIS[g];return b?post(b,"/api/account",{game:g,action:"resetPassword",token,newPassword}):{ok:false,error:"game_not_supported"}}
  window.NERIUM_API=Object.freeze({game,accountRegister,accountLogin,accountProfile,updateAccountProfile,changePassword,forgotPassword,resetPassword,clearSession:clear,logout:clear,getSessionUser:g=>read(g).user});
})();
`);
put('flor/index.html',`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Flor de la Muerte · En mantenimiento</title>
<style>:root{color-scheme:dark;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;background:#10090d;color:#fff}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 50% 10%,#4a1222 0,#1a0b12 48%,#080709 100%)}main{width:min(100%,560px);padding:38px 28px;border:1px solid rgba(255,111,137,.28);border-radius:24px;background:rgba(15,8,12,.9);box-shadow:0 24px 80px #0009;text-align:center}.flower{font-size:64px;filter:drop-shadow(0 0 24px #e42b5c66)}.eyebrow{margin:18px 0 8px;color:#ff8aa6;font-size:12px;font-weight:800;letter-spacing:.18em;text-transform:uppercase}h1{margin:0;font-size:clamp(28px,6vw,42px);line-height:1.08}p{color:#d8c3cc;line-height:1.7;margin:16px auto 0;max-width:430px}.status{display:inline-flex;align-items:center;gap:8px;margin-top:24px;padding:9px 14px;border:1px solid #a93c5b;border-radius:999px;background:#3a1120;color:#ffdce5;font-size:12px;font-weight:800}footer{margin-top:28px;color:#8e7480;font-size:11px}a{color:#ff9ab0;text-decoration:none}</style></head>
<body><main><div class="flower" aria-hidden="true">🌺</div><div class="eyebrow">NERIUM GAMES</div><h1>Flor de la Muerte</h1><p>Estamos realizando tareas de mantenimiento y preparando un reinicio del juego y de su sistema de cuentas.</p><p>La Flor volverá a estar disponible cuando terminemos. No necesitas hacer nada mientras tanto.</p><div class="status">🛠️ Juego temporalmente fuera de servicio</div><footer>Gracias por tu paciencia · <a href="../">Volver a NERIUM Games</a></footer></main></body></html>
`);
const file=path.join(root,'mascota/index.html');let s=readFileSync(file,'utf8');
s=s.replace(/<script[^>]*telegram-web-app\.js[^>]*>/gi,'').replace(/telegram-web-app\.js/gi,'');
s=s.replace(/\(function\s*\(\)\s*\{\s*var tg = window\.Telegram && window\.Telegram\.WebApp;[\s\S]*?\}\)\(\);/i,'');
s=s.replace(/const tg = \(_a = window\.Telegram\) === null \|\| _a === void 0 \? void 0 : _a\.WebApp;/,'const tg = null;');
s=s.replace(/<script\b[^>]*src=["'][^"']*nerium-external-browser-gate\.js[^"']*["'][^>]*>\s*<\/script>/gi,'');
s=s.replace('</head>','<style>#guestBtn,#telegramBtn,#cancelLogin,#telegramOpen{display:none!important}</style></head>');

s=s.replace("        if(dragonAccountMode==='login'){\n          // Login includes the password; keep it out of the identifier-only payload.\n        }\n",'');
s=s.replace("showAuth('La sesión ha caducado. Vuelve a identificarte.');","showAuth('La sesión ha caducado. Vuelve a iniciar sesión.');");
for(const line of ["    $('guestBtn').onclick = loginGuest;\n","    $('telegramBtn').onclick = loginTelegram;\n","    $('cancelLogin').onclick = cancelTelegramLogin;\n"])s=s.replace(line,'');
s=s.replace("    $('accountBtn').onclick = () => $('dragonAccountPanel').classList.toggle('hidden');\n","    $('accountBtn').onclick = () => $('dragonAccountPanel').classList.toggle('hidden');\n    $('dragonForgotPassword').onclick = async () => { const email=$('dragonAccountEmail').value.trim().toLowerCase(); if(!email){$('dragonAccountMessage').textContent='Introduce el correo electrónico de tu cuenta.';return;} try { const result=await NERIUM_API.forgotPassword('dragon',email); $('dragonAccountMessage').textContent=result?.ok?'Si existe una cuenta con ese correo, recibirás un enlace para restablecer la contraseña.':(result?.error==='email_service_not_configured'?'La recuperación por correo todavía no está configurada.':'No se pudo enviar el correo. Inténtalo más tarde.'); } catch(e) { $('dragonAccountMessage').textContent='No se pudo enviar el correo. Inténtalo más tarde.'; } };\n");
s=s.replace('<button class="shareDragon" id="shareDragon" type="button" disabled>📣 Compartir mis logros</button>','<button class="shareDragon" id="shareDragon" type="button" disabled style="display:none">📣 Compartir mis logros</button>');
s=s.replace('updateTelegramName','updateAccountName').replace('__neriumTelegramNameWrapped','__neriumAccountNameWrapped').replace('ACCESO TELEGRAM','ACCESO CUENTA').replaceAll('belongsToTelegramAccess','belongsToAccountAccess').replace('telegramUser','currentUser');
s=s.replace(/    function updateAccountName\(user\) \{\n        if \(user\) \{.*?\n        \}\n        const displayName = getDisplayName\(currentUser\);/s,"    function updateAccountName(user) {\n        if (user) currentUser = Object.assign({}, currentUser || {}, user);\n        const displayName = getDisplayName(currentUser);");
s=s.replace('function removeGuestAccess() {\n        // Guest play is intentionally available on desktop and mobile.\n    }','function removeGuestAccess() {\n        // Independent accounts are required; guest access is disabled.\n    }');
s=s.replace(/(<input\b[^>]*id=["']dragonAccountUsername["'][^>]*>)/i,'$1<label for="dragonAccountEmail">Correo electrónico</label><input id="dragonAccountEmail" type="email" autocomplete="email" placeholder="tu@correo.com">');
s=s.replace(/(<input\b[^>]*id=["']dragonAccountPassword["'][^>]*>)/i,'$1<button type="button" class="authOpen" id="dragonForgotPassword">¿Has olvidado tu contraseña?</button>');
s=s.replaceAll('minlength="6"','minlength="8"').replace('newPassword.length<6','newPassword.length<8').replace('La nueva contraseña debe tener al menos 6 caracteres.','La nueva contraseña debe tener al menos 8 caracteres.');
s=s.replace("const username=$('dragonAccountUsername').value.trim().toLowerCase(),password=","const username=$('dragonAccountUsername').value.trim().toLowerCase(),email=$('dragonAccountEmail').value.trim().toLowerCase(),password=");
s=s.replace('password.length<6','password.length<8').replace('La contraseña debe tener al menos 6 caracteres.','La contraseña debe tener al menos 8 caracteres.');
s=s.replace("if(password.length<8){","if(dragonAccountMode!=='login'&&(!email.includes('@')||!email.split('@')[1]?.includes('.'))){$('dragonAccountMessage').textContent='Introduce un correo electrónico válido.';return;}if(password.length<8){");
s=s.replace("accountRegister('dragon',{username,password,displayName","accountRegister('dragon',{username,email,password,displayName");
s=s.replace('Telegram e invitado siguen disponibles.','Acceso exclusivo mediante cuenta propia.');
writeFileSync(file,s);
