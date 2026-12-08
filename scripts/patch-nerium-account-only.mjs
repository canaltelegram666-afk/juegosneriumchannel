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
<footer>Gracias por tu paciencia · <a href="https://canaltelegram666-afk.github.io/nerium-games-public/">Volver a NERIUM Games</a></footer></main>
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
// Dragón usa la misma pantalla de mantenimiento y administración de cuenta que Flor.
// Solo cambia la identidad visual y el identificador de juego; no se carga el juego interactivo.
const florFile=path.join(root,'flor/index.html');
const dragonFile=path.join(root,'mascota/index.html');
let dragonPage=readFileSync(florFile,'utf8');
dragonPage=dragonPage
  .replaceAll('La Flor volverá a estar disponible cuando terminemos. No necesitas hacer nada mientras tanto.','El Dragón volverá a estar disponible cuando terminemos. No necesitas hacer nada mientras tanto.')
  .replaceAll('Flor de la Muerte','Dragón del Grupo')
  .replaceAll('flor','dragon')
  .replaceAll('Flor','Dragón')
  .replaceAll('🌺','🐉')
  .replaceAll('flower','dragon');
writeFileSync(dragonFile,dragonPage);
if(!dragonPage.includes('Dragón del Grupo')||!dragonPage.includes("accountProfile('dragon')")||!dragonPage.includes('Código personal de recuperación')) {
  throw new Error('No se pudo generar la pantalla de mantenimiento y cuenta de Dragón.');
}
