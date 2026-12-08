import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const root=path.resolve(process.argv[2]||'.');
const put=(name,data)=>writeFileSync(path.join(root,name),data);
put('shared/nerium-api.js',`/* NERIUM shared browser API — independent username/password accounts with one-time recovery codes. */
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
  async function accountRegister(g,p){const b=GAME_APIS[g];if(!b)return{ok:false,error:"game_not_supported"};const d=await post(b,"/api/account",{game:g,action:"register",...p});if(d?.ok&&d.session)store(g,d);if(d?.ok&&d.recoveryCode)window.dispatchEvent(new CustomEvent("nerium:recovery-code",{detail:{game:g,code:d.recoveryCode}}));return d}
  async function accountLogin(g,p){const b=GAME_APIS[g];if(!b)return{ok:false,error:"game_not_supported"};const d=await post(b,"/api/account",{game:g,action:"login",...p});if(d?.ok&&d.session)store(g,d);return d}
  async function accountProfile(g){const b=GAME_APIS[g];return b?post(b,"/api/account",identity(g,{game:g,action:"profile"})):{ok:false,error:"game_not_supported"}}
  async function updateAccountProfile(g,p){const b=GAME_APIS[g];return b?post(b,"/api/account",identity(g,{game:g,action:"update",...p})):{ok:false,error:"game_not_supported"}}
  async function changePassword(g,currentPassword,newPassword){const b=GAME_APIS[g];return b?post(b,"/api/account",identity(g,{game:g,action:"password",currentPassword,newPassword})):{ok:false,error:"game_not_supported"}}
  async function recoverPassword(g,username,recoveryCode,newPassword){const b=GAME_APIS[g];if(!b)return{ok:false,error:"game_not_supported"};const d=await post(b,"/api/account",{game:g,action:"recoverPassword",username,recoveryCode,newPassword});if(d?.ok&&d.recoveryCode)window.dispatchEvent(new CustomEvent("nerium:recovery-code",{detail:{game:g,code:d.recoveryCode}}));return d}

  window.NERIUM_API=Object.freeze({game,accountRegister,accountLogin,accountProfile,updateAccountProfile,changePassword,recoverPassword,clearSession:clear,logout:clear,getSessionUser:g=>read(g).user});
})();
`);
put('flor/index.html',`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Flor de la Muerte · En mantenimiento</title>
<style>:root{color-scheme:dark;font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;background:#10090d;color:#fff}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 50% 10%,#4a1222 0,#1a0b12 48%,#080709 100%)}main{width:min(100%,560px);padding:38px 28px;border:1px solid rgba(255,111,137,.28);border-radius:24px;background:rgba(15,8,12,.9);box-shadow:0 24px 80px #0009;text-align:center}.flower{font-size:64px;filter:drop-shadow(0 0 24px #e42b5c66)}.eyebrow{margin:18px 0 8px;color:#ff8aa6;font-size:12px;font-weight:800;letter-spacing:.18em;text-transform:uppercase}h1{margin:0;font-size:clamp(28px,6vw,42px);line-height:1.08}p{color:#d8c3cc;line-height:1.7;margin:16px auto 0;max-width:430px}.status{display:inline-flex;align-items:center;gap:8px;margin-top:24px;padding:9px 14px;border:1px solid #a93c5b;border-radius:999px;background:#3a1120;color:#ffdce5;font-size:12px;font-weight:800}footer{margin-top:28px;color:#8e7480;font-size:11px}a{color:#ff9ab0;text-decoration:none}.account{margin-top:28px;text-align:left;padding:20px;border:1px solid #633046;border-radius:18px;background:#1a1018}.account h2{margin:0 0 8px}.accountNote{font-size:12px;margin:0 0 12px}.account label{display:block;font-size:12px;margin:10px 0 5px;color:#f2cbd8}.account input{width:100%;padding:10px;border:1px solid #5b3038;border-radius:10px;background:#090a0d;color:#fff}.accountActions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.accountActions button,.linkButton{border:1px solid #c34e79;border-radius:10px;padding:10px 13px;background:#571d38;color:#fff;font-weight:750}.linkButton{margin-top:10px;background:transparent}.accountMessage{margin-top:12px;min-height:18px;font-size:12px;color:#ffc6d8}.recoveryCodePanel{margin-top:14px;padding:12px;border:1px solid #c99a3b;border-radius:12px;background:#30240f;color:#ffe9b0}.recoveryCodePanel p{font-size:12px;margin:6px 0}.recoveryCodePanel code{display:block;overflow-wrap:anywhere;padding:10px;border-radius:8px;background:#090a0d;color:#fff;font-size:14px;letter-spacing:.08em}.profileHead{display:flex;align-items:center;gap:12px;margin:12px 0}.profileHead>span{width:58px;height:58px;border:4px solid #d36b92;border-radius:50%;display:grid;place-items:center;font-size:28px;overflow:hidden}.profileHead img{width:100%;height:100%;object-fit:cover}.profileHead small{display:block;color:#bfa5b1}.avatarGrid,.frameGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}.avatarChoice,.frameChoice{padding:9px 4px;border:1px solid #633046;border-radius:10px;background:#100b10;color:#fff;font-size:20px}.avatarChoice.selected,.frameChoice.selected{border:2px solid #ffbd55}.frameChoice{font-size:11px}.frameChoice.gold{border-color:#f5c542;color:#ffe08a}.frameChoice.silver{border-color:#cbd5e1;color:#e2e8f0}.frameChoice.bronze{border-color:#c47a45;color:#e8a879}.frameChoice:disabled{opacity:.35}@media(max-width:420px){.accountActions button{flex:1}}</style><script src="../shared/nerium-api.js"></script></head>
<body><main><div class="flower" aria-hidden="true">🌺</div><div class="eyebrow">NERIUM GAMES</div><h1>Flor de la Muerte</h1><p>Estamos realizando tareas de mantenimiento y preparando un reinicio del juego y de su sistema de cuentas.</p><p>La Flor volverá a estar disponible cuando terminemos. No necesitas hacer nada mientras tanto.</p><div class="status">🛠️ Juego temporalmente fuera de servicio</div><section class="account">
<h2>👤 Mi cuenta</h2>
<p class="accountNote">El juego sigue en mantenimiento. Mientras tanto puedes entrar y administrar tu perfil.</p>
<div id="florAuth">
<label for="florUser">Nombre de usuario</label><input id="florUser" maxlength="24" autocomplete="username" placeholder="Tu usuario">
<label for="florPassword">Contraseña</label><input id="florPassword" type="password" autocomplete="current-password" placeholder="Mínimo 8 caracteres">
<div class="accountActions"><button id="florLogin" type="button">Iniciar sesión</button><button id="florRegister" type="button">Crear cuenta</button></div>
<button class="linkButton" id="florForgot" type="button">¿Has olvidado tu contraseña?</button>
<div id="florRecoveryPanel" hidden>
<label for="florRecoveryCode">Código personal de recuperación</label><input id="florRecoveryCode" autocomplete="off" autocapitalize="characters" placeholder="Código de 48 caracteres">
<label for="florRecoveryPassword">Nueva contraseña</label><input id="florRecoveryPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password" placeholder="Mínimo 8 caracteres">
<div class="accountActions"><button id="florRecover" type="button">Restablecer contraseña</button></div>
</div>
</div>
<div id="florProfile" hidden>
<div class="profileHead"><span id="florAvatarPreview">🌺</span><div><strong id="florDisplayPreview">Tu perfil</strong><small id="florUserPreview">@usuario</small></div></div>
<label for="florDisplayName">Nombre visible</label><input id="florDisplayName" maxlength="24">
<label for="florFixedUsername">Nombre de usuario · fijo</label><input id="florFixedUsername" readonly>
<label>Icono de perfil</label><div class="avatarGrid" id="florAvatarOptions"></div>
<label for="florAvatarUpload">O subir imagen del dispositivo</label><input id="florAvatarUpload" type="file" accept="image/png,image/jpeg,image/webp">
<label>Marcos de clasificación · podio global histórico</label><div class="frameGrid" id="florFrameOptions"></div>
<label for="florCurrentPassword">Contraseña actual</label><input id="florCurrentPassword" type="password" autocomplete="current-password">
<label for="florNewPassword">Nueva contraseña</label><input id="florNewPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password">
<div class="accountActions"><button id="florSaveProfile" type="button">Guardar perfil</button><button id="florChangePassword" type="button">Cambiar contraseña</button><button id="florLogout" type="button">Cerrar sesión</button></div>
</div>
<div id="florRecoveryCodePanel" class="recoveryCodePanel" hidden><strong>🔐 Guarda tu código de recuperación</strong><p>Es la única forma automática de recuperar la cuenta si olvidas la contraseña. Guárdalo fuera del juego y no lo compartas.</p><code id="florRecoveryCodeValue" data-raw=""></code><button class="linkButton" id="florCopyRecoveryCode" type="button">Copiar código</button></div>
<div class="accountMessage" id="florAccountMessage" aria-live="polite"></div>
</section>
<footer>Gracias por tu paciencia · <a href="../">Volver a NERIUM Games</a></footer></main>
<script src="../shared/nerium-api.js"></script>
<script>
(() => {
 const $=id=>document.getElementById(id);
 const avatars=[['elf','🧝'],['santa','🎅'],['reindeer','🦌'],['snowman','⛄'],['gingerbread','🍪'],['penguin','🐧'],['tree','🎄'],['grinch','💚']];
 const frames=[['gold','🥇 Oro'],['silver','🥈 Plata'],['bronze','🥉 Bronce']];
 let avatarId='elf',avatarDataUrl='',equippedRankFrame='',unlockedRankFrames=[];
 const say=t=>$('florAccountMessage').textContent=t;
 function showRecoveryCode(code){const raw=String(code||"");$('florRecoveryCodeValue').dataset.raw=raw;$('florRecoveryCodeValue').textContent=raw.match(/.{1,4}/g)?.join('-')||raw;$('florRecoveryCodePanel').hidden=!raw;}
 window.addEventListener('nerium:recovery-code',e=>{if(e.detail?.game==='flor'&&e.detail.code){showRecoveryCode(e.detail.code);say('Guarda tu nuevo código de recuperación en un lugar seguro.');}});
 function renderAvatars(){
  const root=$('florAvatarOptions');root.innerHTML='';
  avatars.forEach(([id,icon])=>{const b=document.createElement('button');b.type='button';b.className='avatarChoice'+(avatarId===id&&!avatarDataUrl?' selected':'');b.textContent=icon;b.addEventListener('click',()=>{avatarId=id;avatarDataUrl='';renderAvatars();$('florAvatarPreview').textContent=icon;});root.append(b)});
 }
 function renderFramePreview(){const el=$('florAvatarPreview'),colors={gold:'#f5c542',silver:'#cbd5e1',bronze:'#c47a45'};const color=colors[equippedRankFrame]||'#d36b92';el.style.borderColor=color;el.style.boxShadow=equippedRankFrame?'0 0 14px '+color+'88':'none'}
 function renderFrames(){
  const root=$('florFrameOptions');root.innerHTML='';
  const none=document.createElement('button');none.type='button';none.textContent='Sin marco';none.className='frameChoice';none.addEventListener('click',()=>{equippedRankFrame='';renderFrames();});root.append(none);
  frames.forEach(([id,label])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.className='frameChoice '+id;b.disabled=!unlockedRankFrames.includes(id);if(equippedRankFrame===id)b.classList.add('selected');b.addEventListener('click',()=>{equippedRankFrame=id;renderFrames();});root.append(b)});
  renderFramePreview();
 }
 async function loadProfile(){
  const d=await NERIUM_API.accountProfile('flor');
  if(!d?.ok||!d.user){say('Inicia sesión para consultar tu perfil.');return}
  const u=d.user;avatarId=u.avatarId||'elf';avatarDataUrl=u.avatarDataUrl||'';equippedRankFrame=u.equippedRankFrame||'';unlockedRankFrames=u.unlockedRankFrames||[];
  $('florDisplayName').value=u.displayName||'';$('florFixedUsername').value='@'+(u.username||'');
  $('florUserPreview').textContent='@'+(u.username||'');$('florDisplayPreview').textContent=u.displayName||u.username||'';
  $('florAvatarPreview').textContent=avatars.find(x=>x[0]===avatarId)?.[1]||'🌺';renderFramePreview();
  if(avatarDataUrl){$('florAvatarPreview').innerHTML='';const img=document.createElement('img');img.src=avatarDataUrl;img.alt='Avatar';$('florAvatarPreview').append(img)}
  renderAvatars();renderFrames();$('florAuth').hidden=true;$('florProfile').hidden=false;say('Perfil cargado.');
 }
 async function authenticate(mode){
  const username=$('florUser').value.trim().toLowerCase(),password=$('florPassword').value;
  if(!username||password.length<8){say('Introduce usuario y contraseña (mínimo 8 caracteres).');return}
  let d;
  if(mode==='login')d=await NERIUM_API.accountLogin('flor',{identifier:username,password});
  else d=await NERIUM_API.accountRegister('flor',{username,password,displayName:username,avatarId,avatarDataUrl});
  if(!d?.ok){say(d?.error==='username_taken'?'Ese nombre de usuario ya está en uso.':'No se pudo acceder. Comprueba los datos.');return}
  await loadProfile();
 }
 $('florLogin').addEventListener('click',()=>authenticate('login'));
 $('florRegister').addEventListener('click',()=>authenticate('register'));
 $('florForgot').addEventListener('click',()=>{$('florRecoveryPanel').hidden=!$('florRecoveryPanel').hidden;say('Introduce tu usuario, el código personal y una contraseña nueva.')});
 $('florRecover').addEventListener('click',async()=>{const username=$('florUser').value.trim().toLowerCase(),recoveryCode=$('florRecoveryCode').value,newPassword=$('florRecoveryPassword').value;if(newPassword.length<8){say('La nueva contraseña debe tener al menos 8 caracteres.');return}const d=await NERIUM_API.recoverPassword('flor',username,recoveryCode,newPassword);if(!d?.ok){say('Usuario o código incorrectos, o recuperación temporalmente bloqueada.');return}$('florRecoveryPanel').hidden=true;$('florRecoveryCode').value='';$('florRecoveryPassword').value='';say('Contraseña cambiada. Guarda el nuevo código que aparece arriba.')});
 $('florCopyRecoveryCode').addEventListener('click',async()=>{const raw=$('florRecoveryCodeValue').dataset.raw||'';try{await navigator.clipboard.writeText(raw);say('Código copiado. Guárdalo en un lugar seguro.')}catch{say('No se pudo copiar. Selecciona el código y cópialo manualmente.')}});
 $('florAvatarUpload').addEventListener('change',e=>{const file=e.target.files?.[0];if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024){say('Sube PNG, JPG o WebP de máximo 5 MB.');return}const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{const c=document.createElement('canvas'),scale=Math.min(1,256/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);avatarDataUrl=c.toDataURL('image/webp',.78);URL.revokeObjectURL(url);if(avatarDataUrl.length>200000){say('La imagen es demasiado grande.');return}$('florAvatarPreview').innerHTML='';const preview=document.createElement('img');preview.src=avatarDataUrl;preview.alt='Avatar';$('florAvatarPreview').append(preview);say('Imagen preparada. Guarda el perfil.')};img.onerror=()=>{URL.revokeObjectURL(url);say('No se pudo leer la imagen')};img.src=url});
 $('florSaveProfile').addEventListener('click',async()=>{const displayName=$('florDisplayName').value.trim();if(displayName.length<2||displayName.length>24){say('El nombre visible debe tener entre 2 y 24 caracteres.');return}const d=await NERIUM_API.updateAccountProfile('flor',{displayName,avatarId,avatarDataUrl,equippedRankFrame});say(d?.ok?'Perfil actualizado.':d?.error==='rank_frame_locked'?'Ese marco todavía está bloqueado.':'No se pudo guardar el perfil.')});
 $('florChangePassword').addEventListener('click',async()=>{const currentPassword=$('florCurrentPassword').value,newPassword=$('florNewPassword').value;if(newPassword.length<8){say('La nueva contraseña debe tener al menos 8 caracteres.');return}const d=await NERIUM_API.changePassword('flor',currentPassword,newPassword);if(d?.ok){$('florCurrentPassword').value='';$('florNewPassword').value='';say('Contraseña cambiada.')}else say('No se pudo cambiar la contraseña. Comprueba la actual.')});
 $('florLogout').addEventListener('click',()=>{NERIUM_API.clearSession('flor');$('florProfile').hidden=true;$('florAuth').hidden=false;say('Sesión cerrada.')});
 if(NERIUM_API.getSessionUser('flor'))loadProfile().catch(()=>{});
})();
</script></body></html>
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
s=s.replace("    $('accountBtn').onclick = () => $('dragonAccountPanel').classList.toggle('hidden');\n","    $('accountBtn').onclick = () => $('dragonAccountPanel').classList.toggle('hidden');\n    $('dragonForgotPassword').onclick = () => { $('dragonRecoveryPanel').classList.toggle('hidden'); };\n    $('dragonRecoverPassword').onclick = async () => { const username=$('dragonAccountUsername').value.trim().toLowerCase(),recoveryCode=$('dragonRecoveryCode').value,newPassword=$('dragonRecoveryPassword').value; if(newPassword.length<8){$('dragonAccountMessage').textContent='La nueva contraseña debe tener al menos 8 caracteres.';return;} const result=await NERIUM_API.recoverPassword('dragon',username,recoveryCode,newPassword); if(!result?.ok){$('dragonAccountMessage').textContent='Usuario o código incorrectos, o recuperación temporalmente bloqueada.';return;} $('dragonRecoveryPanel').classList.add('hidden');$('dragonRecoveryCode').value='';$('dragonRecoveryPassword').value='';$('dragonAccountMessage').textContent='Contraseña cambiada. Guarda el nuevo código que aparece arriba.'; };\n");
s=s.replace('<button class="shareDragon" id="shareDragon" type="button" disabled>📣 Compartir mis logros</button>','<button class="shareDragon" id="shareDragon" type="button" disabled style="display:none">📣 Compartir mis logros</button>');
s=s.replace('updateTelegramName','updateAccountName').replace('__neriumTelegramNameWrapped','__neriumAccountNameWrapped').replace('ACCESO TELEGRAM','ACCESO CUENTA').replaceAll('belongsToTelegramAccess','belongsToAccountAccess').replace('telegramUser','currentUser');
s=s.replace(/    function updateAccountName\(user\) \{\n        if \(user\) \{.*?\n        \}\n        const displayName = getDisplayName\(currentUser\);/s,"    function updateAccountName(user) {\n        if (user) currentUser = Object.assign({}, currentUser || {}, user);\n        const displayName = getDisplayName(currentUser);");
s=s.replace('function removeGuestAccess() {\n        // Guest play is intentionally available on desktop and mobile.\n    }','function removeGuestAccess() {\n        // Independent accounts are required; guest access is disabled.\n    }');
s=s.replace(/(<input\b[^>]*id=["']dragonAccountPassword["'][^>]*>)/i,'$1<button type="button" class="authOpen" id="dragonForgotPassword">¿Has olvidado tu contraseña?</button><div id="dragonRecoveryPanel" class="hidden" style="margin-top:10px"><label for="dragonRecoveryCode">Código personal de recuperación</label><input id="dragonRecoveryCode" autocomplete="off" autocapitalize="characters" placeholder="Código de 48 caracteres"><label for="dragonRecoveryPassword">Nueva contraseña</label><input id="dragonRecoveryPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password" placeholder="Mínimo 8 caracteres"><button type="button" class="authOpen" id="dragonRecoverPassword">Restablecer contraseña</button></div>');
s=s.replaceAll('minlength="6"','minlength="8"').replace('newPassword.length<6','newPassword.length<8').replace('La nueva contraseña debe tener al menos 6 caracteres.','La nueva contraseña debe tener al menos 8 caracteres.');
s.replace('password.length<6','password.length<8').replace('La contraseña debe tener al menos 6 caracteres.','La contraseña debe tener al menos 8 caracteres.');
s=s.replace('Telegram e invitado siguen disponibles.','Acceso exclusivo mediante cuenta propia.');

// Shared profile settings: immutable username, editable display name, password,
// uploaded/preset avatar and permanent podium frames.
if (!s.includes('id="neriumProfileSettings"')) {
  s=s.replace('</head>',`<script src="../shared/nerium-api.js"></script><style>
    .neriumProfilePanel{display:none;margin-bottom:14px}.neriumProfilePanel.open{display:block}
    .neriumProfileGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .neriumProfilePanel label{display:block;font-size:12px;color:#d9c8cc;margin:10px 0 5px}
    .neriumProfilePanel input{width:100%;border:1px solid #5b3038;border-radius:10px;background:#090a0d;color:#fff;padding:10px}
    .neriumProfilePanel input[readonly]{opacity:.65}
    .neriumAvatarChoices,.neriumFrameChoices{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px}
    .neriumAvatarChoice,.neriumFrameChoice{border:1px solid #533039;border-radius:12px;background:#171015;color:#fff;padding:10px 5px;font-size:23px}
    .neriumAvatarChoice.selected{border:2px solid #ffbd55;box-shadow:0 0 12px #ffbd5544}
    .neriumFrameChoice{font-size:12px;font-weight:800}
    .neriumFrameChoice.gold{border:2px solid #f5c542;color:#ffe08a}.neriumFrameChoice.silver{border:2px solid #cbd5e1;color:#e2e8f0}.neriumFrameChoice.bronze{border:2px solid #c47a45;color:#e8a879}
    .neriumFrameChoice:disabled{opacity:.35}
    .neriumProfileAvatar{width:58px;height:58px;border-radius:50%;object-fit:cover;border:4px solid #5b3038}
    .neriumProfileAvatar.gold{border-color:#f5c542;box-shadow:0 0 15px #f5c54288}.neriumProfileAvatar.silver{border-color:#cbd5e1;box-shadow:0 0 12px #cbd5e188}.neriumProfileAvatar.bronze{border-color:#c47a45;box-shadow:0 0 12px #c47a4588}
    .neriumProfileMessage{font-size:12px;margin-top:9px;color:#ffdca5;min-height:18px}
    .neriumLeaderAvatar{width:34px;height:34px;flex:0 0 34px;border-radius:50%;display:grid;place-items:center;overflow:hidden;border:3px solid #5b3038;background:#08090c;font-size:18px}
    .neriumLeaderAvatar img{width:100%;height:100%;object-fit:cover}
    .neriumLeaderAvatar.gold{border-color:#f5c542;box-shadow:0 0 12px #f5c54288}.neriumLeaderAvatar.silver{border-color:#cbd5e1;box-shadow:0 0 10px #cbd5e188}.neriumLeaderAvatar.bronze{border-color:#c47a45;box-shadow:0 0 10px #c47a4588}
    @media(max-width:420px){.neriumProfileGrid{grid-template-columns:1fr}.neriumAvatarChoices,.neriumFrameChoices{grid-template-columns:repeat(4,minmax(0,1fr))}}
  </style></head>`);
  const profilePanel = `
<section class="card neriumProfilePanel" id="neriumProfileSettings">
  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px"><h2 class="sectionTitle">⚙ Ajustes de perfil</h2><button class="leaderboardNav" id="neriumProfileClose" type="button">Cerrar</button></div>
  <div style="display:flex;align-items:center;gap:14px;margin:12px 0">
    <img id="neriumProfileAvatar" class="neriumProfileAvatar" alt="Avatar de perfil" style="display:none"><span id="neriumPresetAvatar" style="width:58px;height:58px;border-radius:50%;display:grid;place-items:center;background:#171015;border:4px solid #5b3038;font-size:30px">🐉</span>
    <div><strong id="neriumProfileDisplayPreview">Tu perfil</strong><div class="small" id="neriumProfileUserPreview">Nombre de usuario fijo</div></div>
  </div>
  <div class="neriumProfileGrid">
    <div><label for="neriumDisplayName">Nombre visible</label><input id="neriumDisplayName" maxlength="24" autocomplete="nickname"></div>
    <div><label for="neriumUsername">Nombre de usuario · fijo</label><input id="neriumUsername" readonly></div>
    <div><label for="neriumAvatarUpload">Subir imagen propia</label><input id="neriumAvatarUpload" type="file" accept="image/png,image/jpeg,image/webp"></div>
  </div>
  <label>Iconos predeterminados</label><div class="neriumAvatarChoices" id="neriumAvatarChoices"></div>
  <label>Marcos de clasificación · se desbloquean al alcanzar el podio global</label><div class="neriumFrameChoices" id="neriumFrameChoices"></div>
  <div class="neriumProfileGrid" style="margin-top:14px">
    <div><label for="neriumCurrentPassword">Contraseña actual</label><input id="neriumCurrentPassword" type="password" autocomplete="current-password"></div>
    <div><label for="neriumNewPassword">Nueva contraseña</label><input id="neriumNewPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password"></div>
  </div>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn" id="neriumChangePassword" type="button">🔐 Cambiar contraseña</button><button class="btn" id="neriumSaveProfile" type="button">💾 Guardar perfil</button><button class="btn" id="neriumProfileLogout" type="button">Cerrar sesión</button></div>
  <div class="neriumProfileMessage" id="neriumProfileMessage" aria-live="polite"></div>
</section>`;
  const heroStart=s.indexOf('<section class="card hero');
  const heroEnd=heroStart>=0?s.indexOf('</section>',heroStart):-1;
  if (heroEnd<0) throw new Error('No se encontró la cabecera del Dragón para insertar el perfil.');
  s=s.slice(0,heroEnd+'</section>'.length)+'\n'+profilePanel+'\n'+s.slice(heroEnd+'</section>'.length);
  s=s.replace('<div class="stats"><div class="stat">', '<button class="btn" id="neriumOpenProfile" type="button" style="width:100%;margin-top:12px">⚙ Ajustes de perfil</button><div class="stats"><div class="stat">');
  const leaderboardOld = `    const left=document.createElement('strong');
    left.textContent=medal+' '+name;
    const right=document.createElement('span');
    right.className='points';
    right.textContent=(u.points||0)+' pts';
    row.append(left,right);`;
  const leaderboardNew = `    const avatar=document.createElement('span');
    avatar.className='neriumLeaderAvatar'+(['gold','silver','bronze'].includes(u.rank_frame)?' '+u.rank_frame:'');
    if(u.avatar_data_url){const image=document.createElement('img');image.src=u.avatar_data_url;image.alt='Avatar';avatar.append(image)}
    else avatar.textContent=({elf:'🧝',santa:'🎅',reindeer:'🦌',snowman:'⛄',gingerbread:'🍪',penguin:'🐧',tree:'🎄',grinch:'💚'})[u.avatar_id]||'🐉';
    const left=document.createElement('strong');
    left.textContent=medal+' '+name;
    const right=document.createElement('span');
    right.className='points';
    right.textContent=(u.points||0)+' pts';
    row.append(avatar,left,right);`;
  s=s.replace(leaderboardOld,leaderboardNew);
  if (!s.includes('neriumLeaderAvatar')) throw new Error('No se pudo añadir el marco al avatar del ranking del Dragón.');
  const profileScript = `
<script id="nerium-profile-settings-script">
(() => {
  const $ = id => document.getElementById(id);
  const frames = [{id:'gold',label:'🥇 Oro',css:'gold'},{id:'silver',label:'🥈 Plata',css:'silver'},{id:'bronze',label:'🥉 Bronce',css:'bronze'}];
  const avatars = [{id:'elf',icon:'🧝'},{id:'santa',icon:'🎅'},{id:'reindeer',icon:'🦌'},{id:'snowman',icon:'⛄'},{id:'gingerbread',icon:'🍪'},{id:'penguin',icon:'🐧'},{id:'tree',icon:'🎄'},{id:'grinch',icon:'💚'}];
  let selectedAvatar='elf', avatarDataUrl='', equippedFrame='';
  const panel=$('neriumProfileSettings'), message=$('neriumProfileMessage');
  const say=t=>{if(message)message.textContent=t};
  const accountPanel=$('dragonAccountPanel');
  if(accountPanel&&!$('dragonRecoveryCodeNotice')){const notice=document.createElement('div');notice.id='dragonRecoveryCodeNotice';notice.hidden=true;notice.style.cssText='position:fixed;z-index:99999;left:50%;bottom:16px;transform:translateX(-50%);width:min(92vw,460px);padding:16px;border:1px solid #c99a3b;border-radius:14px;background:#30240f;color:#ffe9b0;box-shadow:0 12px 40px #000b';notice.innerHTML='<strong>🔐 Guarda tu código de recuperación</strong><p style="font-size:12px;margin:6px 0">Es la única forma automática de recuperar la cuenta si olvidas la contraseña. Guárdalo fuera del juego y no lo compartas.</p><code id="dragonRecoveryCodeValue" style="display:block;overflow-wrap:anywhere;padding:10px;border-radius:8px;background:#090a0d;color:#fff"></code><div style="display:flex;gap:8px;margin-top:10px"><button type="button" id="dragonCopyRecoveryCode" class="authOpen">Copiar código</button><button type="button" id="dragonDismissRecoveryCode" class="authOpen">Cerrar</button></div>';document.body.append(notice);$('dragonCopyRecoveryCode').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('dragonRecoveryCodeValue').dataset.raw||'');$('dragonAccountMessage').textContent='Código copiado. Guárdalo en un lugar seguro.'}catch{$('dragonAccountMessage').textContent='No se pudo copiar. Selecciona el código y cópialo manualmente.'}});$('dragonDismissRecoveryCode').addEventListener('click',()=>{notice.hidden=true;});}
  window.addEventListener('nerium:recovery-code',e=>{if(e.detail?.game!=='dragon'||!e.detail.code)return;const code=$('dragonRecoveryCodeValue');code.dataset.raw=e.detail.code;code.textContent=e.detail.code.match(/.{1,4}/g)?.join('-')||e.detail.code;$('dragonRecoveryCodeNotice').hidden=false;const m=$('dragonAccountMessage');if(m)m.textContent='Guarda tu nuevo código de recuperación en un lugar seguro.';});
  function renderAvatarChoices(){
    const root=$('neriumAvatarChoices');if(!root)return;root.innerHTML='';
    avatars.forEach(a=>{const b=document.createElement('button');b.type='button';b.className='neriumAvatarChoice'+(selectedAvatar===a.id&&!avatarDataUrl?' selected':'');b.textContent=a.icon;b.title=a.id;b.addEventListener('click',()=>{selectedAvatar=a.id;avatarDataUrl='';renderAvatarChoices();renderAvatar();});root.append(b)});
  }
  function renderAvatar(){
    const img=$('neriumProfileAvatar');if(!img)return;
    img.src=avatarDataUrl||'';
    img.style.display=avatarDataUrl?'block':'none';
    img.className='neriumProfileAvatar'+(equippedFrame?' '+equippedFrame:'');
    const preset=$('neriumPresetAvatar');preset.style.display=avatarDataUrl?'none':'grid';preset.textContent=({elf:'🧝',santa:'🎅',reindeer:'🦌',snowman:'⛄',gingerbread:'🍪',penguin:'🐧',tree:'🎄',grinch:'💚'})[selectedAvatar]||'🐉';preset.className=equippedFrame?'neriumProfileAvatar '+equippedFrame:'';
    $('neriumProfileDisplayPreview').textContent=$('neriumDisplayName').value||'Tu perfil';
  }
  function renderFrames(unlocked=[]){
    const root=$('neriumFrameChoices');if(!root)return;root.innerHTML='';
    const none=document.createElement('button');none.type='button';none.className='neriumFrameChoice';none.textContent='Sin marco';none.disabled=false;none.addEventListener('click',()=>{equippedFrame='';renderFrames(unlocked);renderAvatar()});root.append(none);
    frames.forEach(f=>{const b=document.createElement('button');b.type='button';b.className='neriumFrameChoice '+f.css;b.textContent=f.label;b.disabled=!unlocked.includes(f.id);if(equippedFrame===f.id)b.style.background='#392b13';b.addEventListener('click',()=>{equippedFrame=f.id;renderFrames(unlocked);renderAvatar()});root.append(b)});
  }
  async function loadProfile(){
    if(!window.NERIUM_API){say('No se pudo cargar el módulo de cuentas.');return}
    const data=await NERIUM_API.accountProfile('dragon');
    if(!data?.ok||!data.user){say('Inicia sesión para consultar tu perfil.');return}
    const u=data.user;
    $('neriumDisplayName').value=u.displayName||'';
    $('neriumUsername').value='@'+(u.username||'');
    selectedAvatar=u.avatarId||'elf';avatarDataUrl=u.avatarDataUrl||'';
    equippedFrame=u.equippedRankFrame||'';
    $('neriumProfileUserPreview').textContent='@'+(u.username||'');
    $('neriumProfileDisplayPreview').textContent=u.displayName||u.username||'';
    renderAvatarChoices();renderFrames(u.unlockedRankFrames||[]);
    renderAvatar();
    say('Perfil cargado.');
  }
  $('neriumOpenProfile').addEventListener('click',async()=>{panel.classList.toggle('open');if(panel.classList.contains('open'))await loadProfile()});
  $('neriumProfileClose').addEventListener('click',()=>panel.classList.remove('open'));
  $('neriumProfileLogout').addEventListener('click',()=>{NERIUM_API.clearSession('dragon');window.location.reload()});
  $('neriumDisplayName').addEventListener('input',()=>renderAvatar());
  $('neriumAvatarUpload').addEventListener('change',async e=>{
    const file=e.target.files?.[0];if(!file)return;
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5*1024*1024){say('Sube PNG, JPG o WebP de máximo 5 MB.');return}
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{const c=document.createElement('canvas'),scale=Math.min(1,256/Math.max(img.width,img.height));c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext('2d').drawImage(img,0,0,c.width,c.height);avatarDataUrl=c.toDataURL('image/webp',.78);URL.revokeObjectURL(url);if(avatarDataUrl.length>200000){say('La imagen ocupa demasiado. Prueba otra.');return}renderAvatar();say('Imagen lista. Pulsa Guardar perfil.')};
    img.onerror=()=>{URL.revokeObjectURL(url);say('No se pudo leer la imagen')};img.src=url;
  });
  $('neriumSaveProfile').addEventListener('click',async()=>{
    const displayName=$('neriumDisplayName').value.trim();
    if(displayName.length<2||displayName.length>24){say('El nombre visible debe tener entre 2 y 24 caracteres.');return}
    const result=await NERIUM_API.updateAccountProfile('dragon',{displayName,avatarId:selectedAvatar,avatarDataUrl,equippedRankFrame:equippedFrame});
    if(!result?.ok){say(result?.error==='rank_frame_locked'?'Ese marco todavía está bloqueado.':'No se pudo guardar el perfil.');return}
    say('Perfil actualizado correctamente.');
  });
  $('neriumChangePassword').addEventListener('click',async()=>{
    const current=$('neriumCurrentPassword').value,newPassword=$('neriumNewPassword').value;
    if(newPassword.length<8){say('La nueva contraseña debe tener al menos 8 caracteres.');return}
    const result=await NERIUM_API.changePassword('dragon',current,newPassword);
    if(!result?.ok){say('No se pudo cambiar la contraseña. Comprueba la actual.');return}
    $('neriumCurrentPassword').value='';$('neriumNewPassword').value='';say('Contraseña cambiada correctamente.');
  });
})();
</script>`;
  s=s.replace('</body>',profileScript+'</body>');
  if (!s.includes('id="neriumProfileSettings"') || !s.includes('id="nerium-profile-settings-script"')) throw new Error('No se pudo inyectar la pantalla de perfil de Dragón.');
}

writeFileSync(file,s);
