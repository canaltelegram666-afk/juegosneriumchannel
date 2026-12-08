import { neon } from "@neondatabase/serverless";
const INDEX_HTML = "<!doctype html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"theme-color\" content=\"#12271d\"><title>Flor de la Muerte · NERIUM</title><script src=\"https://telegram.org/js/telegram-web-app.js\"></script>\n<style>\n:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(circle at top,#28543c,#101d18 65%);color:#f2fff5;font:16px system-ui;display:grid;place-items:center;padding:22px}.card{width:min(460px,100%);background:#152c23;border:1px solid #42785a;border-radius:28px;padding:25px;text-align:center;box-shadow:0 20px 70px #0008}.home{display:block;text-align:left;color:#b9d5c3;text-decoration:none;font-size:13px;margin-bottom:12px}.plant{font-size:102px;filter:drop-shadow(0 8px 14px #0008);margin:8px 0}h1{margin:4px 0 8px;font-size:29px}.muted{color:#b9d5c3}.stats{display:flex;gap:9px;margin:20px 0}.stat{flex:1;background:#203d30;border-radius:16px;padding:12px 7px}.stat b{display:block;font-size:24px}.btn{width:100%;border:0;border-radius:16px;padding:16px;background:linear-gradient(135deg,#86e5a5,#4bbd7a);color:#10301d;font-weight:850;font-size:17px;cursor:pointer}.btn:disabled{opacity:.5;cursor:not-allowed}.secondary{margin-top:10px;background:#284936;color:#d9f4df;border:1px solid #4b815c}.msg{min-height:32px;margin-top:14px;color:#d8f5df}.tiny{font-size:12px;color:#9bb8a5}\n</style></head><body><main class=\"card\"><a class=\"home\" href=\"https://nerium-juegos-dbed3.web.app/\">← Menú de juegos</a><div class=\"plant\" id=\"plant\">🌱</div><h1>La Flor de la Muerte</h1><p class=\"muted\" id=\"welcome\">Conectando con Telegram…</p><section class=\"stats\"><div class=\"stat\">💧<b id=\"riegos\">—</b><small>Riegos</small></div><div class=\"stat\">🔥<b id=\"racha\">—</b><small>Racha</small></div><div class=\"stat\">🌿<b id=\"nivel\">—</b><small>Nivel</small></div></section><button class=\"btn\" id=\"water\" disabled>💧 Regar mi flor</button><button class=\"btn secondary\" id=\"notify\" disabled>📣 Compartir progreso</button><p class=\"msg\" id=\"msg\">Validando identidad…</p><p class=\"tiny\">Cada riego respeta el descanso de 12 horas</p></main>\n<script>\nconst tg=window.Telegram?.WebApp;tg?.ready();tg?.expand();const $=id=>document.getElementById(id);const initData=tg?.initData||'';let nextWaterAt=0;let userName='jugador';\nasync function call(action){const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({game:'flor',action,initData})});return r.json()}\nasync function notify(){if(!initData)return;$('notify').disabled=true;$('msg').textContent='Compartiendo tu progreso…';try{const r=await fetch('/api/flor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({accion:'notificar',initData})});const d=await r.json();$('msg').textContent=d.ok?'¡Progreso compartido en NERIUM GROUP! 📣':d.reason==='cooldown'?'Ya compartiste hace poco. Vuelve más tarde.':(d.error||'No se pudo compartir el progreso.')}catch(e){$('msg').textContent='No se pudo conectar con Telegram.'}finally{$('notify').disabled=false}}\nfunction remainingText(ms){if(ms<=0)return 'Tu flor necesita agua 🌱';const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),s=Math.floor(ms%60000/1000);return 'Próximo riego en '+h+' h '+m+' min '+s+' s'}\nfunction updateTimer(){const left=nextWaterAt-Date.now();if(left>0){$('water').disabled=true;$('water').textContent='⏳ Espera para regar';$('msg').textContent=remainingText(left)}else{$('water').disabled=false;$('water').textContent='💧 Regar mi flor';if(nextWaterAt)$('msg').textContent='¡Tu flor está lista para otro riego! 🌱'}}\nfunction show(u){if(!u?.ok){$('msg').textContent='No se pudo cargar tu perfil. Abre el juego desde el menú del bot en Telegram.';return}const r=Number(u.riegos||0),level=Math.floor(r/5)+1;$('riegos').textContent=r;$('racha').textContent=u.racha||0;$('nivel').textContent=level;$('plant').textContent=level>=20?'🌳':level>=10?'🌸':level>=5?'🪴':level>=2?'🌿':'🌱';nextWaterAt=u.ultimo_riego?new Date(u.ultimo_riego).getTime()+12*3600000:0;updateTimer()}\nasync function load(){if(!initData){$('msg').textContent='Abre este juego desde el botón del bot en Telegram para identificar tu cuenta.';return}const d=await call('profile');userName=tg.initDataUnsafe?.user?.first_name||'jugador';$('welcome').textContent='¡Hola, '+userName+'!';show(d.user)}\n$('water').onclick=async()=>{if(Date.now()<nextWaterAt)return;$('water').disabled=true;$('msg').textContent='Regando…';try{const d=await call('water');if(d.ok){show(d);$('msg').textContent='¡Tu flor ha crecido! 💚'}else if(d.reason==='cooldown'){nextWaterAt=Date.now()+Number(d.next_ms||0);updateTimer()}else{$('msg').textContent=d.reason==='not_registered'?'No se pudo registrar tu cuenta. Vuelve a abrir el juego.':'No se pudo regar. Inténtalo de nuevo.';$('water').disabled=false}}catch(e){$('msg').textContent='Error de conexión. Inténtalo de nuevo.';$('water').disabled=false}};\n$('notify').onclick=notify;setInterval(updateTimer,1000);load().then(()=>{$('notify').disabled=!initData}).catch(()=>{$('msg').textContent='Error de conexión. Inténtalo de nuevo.'});\n</script></body></html>";
const RPCS=new Set(["flor_register_user","flor_get_user","flor_regar","tg_can_notify","tg_mark_notified"]);
function sql(env){if(!env.DATABASE_URL)throw new Error("DATABASE_URL is not configured");return neon(env.DATABASE_URL)}
function ident(v){if(!/^[a-z_][a-z0-9_]*$/i.test(String(v)))throw new Error("Invalid SQL identifier");return '"'+v+'"'}
async function rpc(env,fn,params={}){if(!RPCS.has(fn))throw new Error("RPC not allowed");const e=Object.entries(params),v=e.map(([,x])=>x),m=v.map((_,i)=>"$"+(i+1)).join(",");const r=await sql(env).query("SELECT community."+ident(fn)+"("+m+") AS result",v);return r[0]?.result??null}
async function florUser(env,id){return sql(env).query('SELECT riegos, racha FROM community."flor_users" WHERE telegram_id=$1 LIMIT 1',[id])}
async function hmac(k,m){const key=await crypto.subtle.importKey("raw",k,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(m)))}
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,"0")).join("");
function equal(a,b){if(!/^[0-9a-f]{64}$/i.test(a)||!/^[0-9a-f]{64}$/i.test(b))return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
async function verify(data,token){if(!data||!token)return null;try{const p=new URLSearchParams(data),hash=p.get("hash");if(!hash)return null;p.delete("hash");const check=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+"="+v).join("\n");const secret=await hmac(new TextEncoder().encode("WebAppData"),token),expected=hex(await hmac(secret,check));if(!equal(hash,expected))return null;const date=Number(p.get("auth_date")||0),now=Math.floor(Date.now()/1000);if(!date||date>now+60||now-date>86400)return null;return JSON.parse(p.get("user")||"null")}catch{return null}}
function base64UrlToBytes(value) {
  const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function verifyWebSession(token,secret,expectedGame){
 if(!token||!secret)return null;
 try{
  const parts=String(token).split(".");if(parts.length!==2)return null;
  const [encoded,signature]=parts,expected=hex(await hmac(new TextEncoder().encode(secret),encoded));
  if(!equal(signature,expected))return null;
  const payload=JSON.parse(new TextDecoder().decode(base64UrlToBytes(encoded))),id=Number(payload?.user?.id);
  const isAccount=payload?.iss==="nerium-account"&&payload?.account===true&&payload?.game===expectedGame&&Number.isSafeInteger(id)&&id<0;
  const isLegacy=payload?.iss==="nerium-web"&&Number.isSafeInteger(id)&&id>0;
  if((!isAccount&&!isLegacy)||Number(payload.exp)<=Math.floor(Date.now()/1000))return null;
  return {...payload.user,id,is_guest:payload.guest===true,is_account:isAccount,account_game:isAccount?expectedGame:""};
 }catch{return null;}
}
async function resolveUser(body,secret,expectedGame){
 if(body?.initData){const telegramUser=await verify(body.initData,secret);return telegramUser?.id?{user:telegramUser,guest:false,account:false}:null;}
 const webUser=await verifyWebSession(body?.webSession,secret,expectedGame);
 if(webUser?.id)return {user:webUser,guest:webUser.is_guest===true,account:webUser.is_account===true};
 return null;
}
function json(data,status=200){return Response.json(data,{status,headers:{"cache-control":"no-store","access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"Content-Type, Authorization"}})}
function options(){return new Response(null,{status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"Content-Type, Authorization"}})}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c])}
async function tg(env,chat,text){if(!env.TG_TOKEN||!chat)throw new Error("Telegram is not configured");const r=await fetch("https://api.telegram.org/bot"+env.TG_TOKEN+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,message_thread_id:8783,text,parse_mode:"HTML",disable_web_page_preview:true,reply_markup:{inline_keyboard:[[{text:"🌺 Juega a Flor de la Muerte",url:"https://nerium-juegos-dbed3.web.app/flor/"}]]}})});return r.json()}
function accountTable(game) {
  if (game === "flor") return "community.flor_accounts";
  if (game === "dragon") return "community.dragon_accounts";
  throw new Error("game_not_supported");
}
function accountAvatarValid(value) {
  if (value === "" || value == null) return true;
  return typeof value === "string" && value.length <= 200000 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}
function accountAvatarIdValid(value) { return ["elf","santa","reindeer","snowman","gingerbread","penguin","tree","grinch"].includes(value); }
function accountBase64Url(bytes) { let binary=""; for(const byte of bytes)binary+=String.fromCharCode(byte); return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""); }
async function accountPasswordDigest(password,salt) {
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:base64UrlToBytes(salt),iterations:100000,hash:"SHA-256"},key,256);
 return hex(new Uint8Array(bits));
}
async function accountMakePasswordHash(password) { const salt=accountBase64Url(crypto.getRandomValues(new Uint8Array(16))); return "pbkdf2$100000$"+salt+"$"+await accountPasswordDigest(password,salt); }
async function accountVerifyPassword(password,stored) {
 const parts=String(stored||"").split("$");
 if(parts.length!==4||parts[0]!=="pbkdf2"||parts[1]!=="100000"||!/^[A-Za-z0-9_-]{20,30}$/.test(parts[2])||!/^[a-f0-9]{64}$/i.test(parts[3]))return false;
 return equal(await accountPasswordDigest(password,parts[2]),parts[3]);
}
async function signGameAccountSession(row,game,env) {
 const payload={iss:"nerium-account",exp:Math.floor(Date.now()/1000)+7*24*60*60,account:true,game,user:{id:Number(row.game_user_id),username:row.username,first_name:row.display_name,last_name:"",photo_url:"",avatar_id:row.avatar_id}};
 const encoded=accountBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
 return encoded+"."+hex(await hmac(new TextEncoder().encode(env.TG_TOKEN),encoded));
}
async function accountRows(env,game,id) { return sql(env).query("SELECT id,game_user_id,username,display_name,password_hash,avatar_id,avatar_data_url FROM "+accountTable(game)+" WHERE game_user_id=$1 LIMIT 1",[id]); }
function publicAccount(row) { return {username:row.username,displayName:row.display_name,avatarId:row.avatar_id||"elf",avatarDataUrl:row.avatar_data_url||""}; }
async function accountRegister(env,game,body) {
 const username=String(body.username||"").trim().toLowerCase(),password=String(body.password||""),displayName=String(body.displayName||username).trim().slice(0,24),avatarId=accountAvatarIdValid(body.avatarId)?body.avatarId:"elf",avatarDataUrl=body.avatarDataUrl||"";
 if(!/^[a-z0-9_-]{3,24}$/.test(username))return json({ok:false,error:"invalid_username"},400);
 if(password.length<6||password.length>128)return json({ok:false,error:"invalid_password"},400);
 if(displayName.length<2||displayName.length>24)return json({ok:false,error:"invalid_display_name"},400);
 if(!accountAvatarValid(avatarDataUrl))return json({ok:false,error:"invalid_avatar"},400);
 const passwordHash=await accountMakePasswordHash(password);
 const rows=await sql(env).query("INSERT INTO "+accountTable(game)+" (username,display_name,password_hash,avatar_id,avatar_data_url) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (username) DO NOTHING RETURNING id,game_user_id,username,display_name,password_hash,avatar_id,avatar_data_url",[username,displayName,passwordHash,avatarId,avatarDataUrl]);
 if(!rows.length)return json({ok:false,error:"username_taken"},409);
 const row=rows[0],id=Number(row.game_user_id);
 try{const internalUsername="nerium_account_"+String(row.id);if(game==="flor")await rpc(env,"flor_register_user",{p_telegram_id:id,p_username:internalUsername,p_first_name:displayName,p_last_name:"",p_photo_url:avatarDataUrl});else await rpc(env,"register_telegram_user",{p_telegram_id:id,p_username:internalUsername,p_first_name:displayName,p_last_name:"",p_photo_url:avatarDataUrl});}
 catch(error){await sql(env).query("DELETE FROM "+accountTable(game)+" WHERE id=$1",[row.id]);throw error;}
 const session=await signGameAccountSession(row,game,env);
 return json({ok:true,session,user:{id,username,first_name:displayName,last_name:"",photo_url:avatarDataUrl,is_account:true,avatar_id:avatarId,avatar_data_url:avatarDataUrl}},201);
}
async function accountLogin(env,game,body) {
 const username=String(body.username||"").trim().toLowerCase(),password=String(body.password||"");
 if(!/^[a-z0-9_-]{3,24}$/.test(username)||!password)return json({ok:false,error:"invalid_credentials"},401);
 const rows=await sql(env).query("SELECT id,game_user_id,username,display_name,password_hash,avatar_id,avatar_data_url FROM "+accountTable(game)+" WHERE username=$1 LIMIT 1",[username]),row=rows[0];
 if(!row||!await accountVerifyPassword(password,row.password_hash))return json({ok:false,error:"invalid_credentials"},401);
 await sql(env).query("UPDATE "+accountTable(game)+" SET last_login_at=now() WHERE id=$1",[row.id]);
 const session=await signGameAccountSession(row,game,env);
 return json({ok:true,session,user:{id:Number(row.game_user_id),username:row.username,first_name:row.display_name,last_name:"",photo_url:row.avatar_data_url||"",is_account:true,avatar_id:row.avatar_id,avatar_data_url:row.avatar_data_url||""}});
}
async function accountApi(request,env,game) {
 if(request.method==="OPTIONS")return options();
 if(request.method!=="POST")return json({ok:false,error:"method_not_allowed"},405);
 try{
  const body=await request.json();if(body.game!==game)return json({ok:false,error:"game_not_supported"},400);
  if(body.action==="register")return await accountRegister(env,game,body);
  if(body.action==="login")return await accountLogin(env,game,body);
  const auth=await resolveUser(body,env.TG_TOKEN,game);
  if(!auth||auth.account!==true)return json({ok:false,error:"account_session_required"},401);
  const id=Number(auth.user.id),rows=await accountRows(env,game,id),row=rows[0];if(!row)return json({ok:false,error:"account_not_found"},404);
  if(body.action==="profile")return json({ok:true,user:publicAccount(row)});
  if(body.action==="update"){
   const displayName=String(body.displayName===undefined?row.display_name:body.displayName).trim().slice(0,24),avatarId=body.avatarId===undefined?row.avatar_id:body.avatarId,avatarDataUrl=body.avatarDataUrl===undefined?(row.avatar_data_url||""):body.avatarDataUrl;
   if(displayName.length<2||displayName.length>24)return json({ok:false,error:"invalid_display_name"},400);
   if(!accountAvatarIdValid(avatarId))return json({ok:false,error:"invalid_avatar_id"},400);
   if(!accountAvatarValid(avatarDataUrl))return json({ok:false,error:"invalid_avatar"},400);
   const updated=await sql(env).query("UPDATE "+accountTable(game)+" SET display_name=$2,avatar_id=$3,avatar_data_url=$4,updated_at=now() WHERE game_user_id=$1 RETURNING username,display_name,avatar_id,avatar_data_url",[id,displayName,avatarId,avatarDataUrl]);
   const gameTable=game==="flor"?"flor_users":"pet_users";
   await sql(env).query('UPDATE community."'+gameTable+'" SET first_name=$2,photo_url=$3 WHERE telegram_id=$1',[id,displayName,avatarDataUrl]);
   return json({ok:true,user:publicAccount(updated[0])});
  }
  if(body.action==="password"){
   const currentPassword=String(body.currentPassword||""),newPassword=String(body.newPassword||"");
   if(newPassword.length<6||newPassword.length>128)return json({ok:false,error:"invalid_password"},400);
   if(!await accountVerifyPassword(currentPassword,row.password_hash))return json({ok:false,error:"current_password_incorrect"},401);
   const nextHash=await accountMakePasswordHash(newPassword);
   await sql(env).query("UPDATE "+accountTable(game)+" SET password_hash=$2,updated_at=now() WHERE game_user_id=$1",[id,nextHash]);
   return json({ok:true});
  }
  return json({ok:false,error:"unknown_action"},400);
 }catch(error){console.error("[NERIUM ACCOUNT] "+game+" request failed",error?.message||"service error");return json({ok:false,error:"account_service_unavailable"},503);}
}
async function game(request,env){
 if(request.method==="OPTIONS")return options();
 if(request.method!=="POST")return json({ok:false,error:"method_not_allowed"},405);
 try{
  const b=await request.json();if(b.game!=="flor")return json({ok:false,error:"game_not_supported"},400);
  const auth=await resolveUser(b,env.TG_TOKEN,"flor"),u=auth?.user,isAccount=auth?.account===true;
  if(!u?.id)return json({ok:false,error:"telegram_auth_required"},401);
  const id=Number(u.id);if(!Number.isSafeInteger(id)||(isAccount?id>=0:id<=0))return json({ok:false,error:"telegram_auth_required"},401);
  let account=null;if(isAccount){const rows=await accountRows(env,"flor",id);account=rows[0];if(!account)return json({ok:false,error:"account_not_found"},401);}
  const params={p_telegram_id:id,p_username:isAccount?"nerium_account_"+String(account.id):(u.username||""),p_first_name:isAccount?account.display_name:(u.first_name||"Usuario"),p_last_name:u.last_name||"",p_photo_url:isAccount?(account.avatar_data_url||""):(u.photo_url||"")};
  if(b.action==="profile"){const registered=await rpc(env,"flor_register_user",params),profile=await rpc(env,"flor_get_user",{p_telegram_id:id});return json({ok:true,registered,user:profile,account:isAccount?publicAccount(account):null});}
  if(b.action==="water"){const profile=await rpc(env,"flor_get_user",{p_telegram_id:id});if(!profile||profile.ok!==true)await rpc(env,"flor_register_user",params);return json(await rpc(env,"flor_regar",{p_telegram_id:id}));}
  return json({ok:false,error:"unknown_action"},400);
 }catch(e){console.error("[NERIUM FLOR DE LA MUERTE]",e?.message||"service error");return json({ok:false,error:"database_or_service_unavailable"},503);}
}
async function notifications(request,env){if(request.method==="OPTIONS")return options();if(request.method!=="POST")return json({ok:false,error:"method_not_allowed"},405);try{const b=await request.json(),{accion,initData,webSession,mensaje}=b;if(accion==="recordatorio"||mensaje){if(!env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+env.CRON_SECRET)return json({ok:false,error:"unauthorized"},401);const text=accion==="recordatorio"?"🌺 <b>¡Tu Flor de la Muerte te espera!</b>\n\nVuelve al juego, cuídala y mantén tu progreso.\n\n👉 Abre NERIUM y visita tu flor.":String(mensaje).slice(0,4096);return json(await tg(env,env.TG_GROUP,text))}const auth=await resolveUser({initData,webSession},env.TG_TOKEN,"flor");const u=auth?.user;if(!u?.id||auth.guest)return json({ok:false,error:"telegram_auth_required"},401);const id=Number(u.id);if(!Number.isSafeInteger(id)||id<=0)return json({ok:false,error:"telegram_auth_required"},401);if(accion!=="notificar")return json({ok:false,error:"unknown_action"},400);const can=await rpc(env,"tg_can_notify",{p_telegram_id:id,p_tipo:"flor"});if(can&&!can.ok)return json({ok:false,reason:"cooldown",next_ms:can.next_ms});const users=await florUser(env,id);if(!users.length)return json({ok:false,error:"no_registered"});const r=Number(users[0].riegos||0),streak=Number(users[0].racha||0),level=Math.floor(r/5)+1,name=esc([u.first_name,u.last_name].filter(Boolean).join(" ")||"Usuario"),username=esc(u.username?"@"+u.username:"sin usuario");const text="👤 <b>"+name+"</b> ("+username+")\n🏆 Nivel: <b>"+level+"</b>\n💧 Riegos totales: <b>"+r+"</b>\n🔥 Racha: <b>"+streak+" día"+(streak===1?"":"s")+"</b>\n\n🌺 ¡Mi Flor de la Muerte sigue creciendo!";const result=await tg(env,env.TG_GROUP,text);if(result.ok)await rpc(env,"tg_mark_notified",{p_telegram_id:id,p_tipo:"flor"});return json({ok:!!result.ok,result})}catch(e){console.error("[NERIUM FLOR DE LA MUERTE] notification failed",e?.message||"service error");return json({ok:false,error:"service_unavailable"},503)}}
export default {async fetch(request,env){const p=new URL(request.url).pathname;if(p==="/health"){const configured=Boolean(env.DATABASE_URL&&env.TG_TOKEN&&env.TG_GROUP);return json({ok:true,service:"NERIUM FLOR DE LA MUERTE",configured,ready:configured})}if(p==="/api/account")return accountApi(request,env,"flor");if(p==="/api/game")return game(request,env);if(p==="/api/flor")return notifications(request,env);return new Response(INDEX_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } })}};
