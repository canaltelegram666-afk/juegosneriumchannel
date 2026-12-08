import { neon } from "@neondatabase/serverless";
const INDEX_HTML = "<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>NERIUM Dragón</title><p>Abriendo el juego NERIUM…</p><script>location.replace(\"https://nerium-juegos-dbed3.web.app/mascota/\");</script><a href=\"https://nerium-juegos-dbed3.web.app/mascota/\">Abrir Dragón</a></html>"
const RPCS=new Set(["register_telegram_user","do_checkin","do_gift","do_action","do_minigame_score","do_wheel_spin","tg_can_notify","tg_mark_notified"]);
const TABLES=new Set(["pet_users","pet_total","pet_minigame_best"]);
function sql(env){if(!env.DATABASE_URL)throw new Error("DATABASE_URL is not configured");return neon(env.DATABASE_URL)}
function ident(v){if(!/^[a-z_][a-z0-9_]*$/i.test(String(v)))throw new Error("Invalid SQL identifier");return '"'+v+'"'}
async function rpc(env,fn,params={}){if(!RPCS.has(fn))throw new Error("RPC not allowed");const e=Object.entries(params),v=e.map(([,x])=>x),m=v.map((_,i)=>"$"+(i+1)).join(",");const r=await sql(env).query("SELECT community."+ident(fn)+"("+m+") AS result",v);return r[0]?.result??null}
async function get(env,path){const [table,q=""]=String(path).split("?");if(!TABLES.has(table))throw new Error("Table not allowed");const p=new URLSearchParams(q),v=[],where=[];for(const [k,raw] of p){if(["select","order","limit","offset"].includes(k))continue;const c=ident(k);if(raw.startsWith("eq.")){v.push(raw.slice(3));where.push(c+" = $"+v.length)}else if(raw.startsWith("gt.")){v.push(raw.slice(3));where.push(c+" > $"+v.length)}else throw new Error("Unsupported filter")}const sel=p.get("select")||"*",cols=sel==="*"?"*":sel.split(",").map(x=>ident(x.trim())).join(",");const order=p.get("order"),orderSql=order?" ORDER BY "+order.split(",").map(x=>{const [c,d]=x.split(".");return ident(c)+(d?.toLowerCase()==="desc"?" DESC":" ASC")}).join(","):"";const limit=p.get("limit"),limitSql=limit?" LIMIT "+Math.max(0,Math.min(5000,Number(limit)||0)):"",offset=p.get("offset"),offsetSql=offset?" OFFSET "+Math.max(0,Math.min(100000,Number(offset)||0)):"";return sql(env).query("SELECT "+cols+' FROM community."'+table+'"'+(where.length?" WHERE "+where.join(" AND "):"")+orderSql+limitSql+offsetSql,v)}
async function countPoints(env,points){const r=await sql(env).query("SELECT count(*)::int AS count FROM community.pet_users WHERE points > $1",[points]);return Number(r[0]?.count||0)}
async function hmac(k,m){const key=await crypto.subtle.importKey("raw",k,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(m)))}
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,"0")).join("");
function equal(a,b){if(!/^[0-9a-f]{64}$/i.test(a)||!/^[0-9a-f]{64}$/i.test(b))return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
async function verify(data,token){if(!data||!token)return null;try{const p=new URLSearchParams(data),hash=p.get("hash");if(!hash)return null;p.delete("hash");const check=[...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>k+"="+v).join("\n");const secret=await hmac(new TextEncoder().encode("WebAppData"),token),expected=hex(await hmac(secret,check));if(!equal(hash,expected))return null;const date=Number(p.get("auth_date")||0),now=Math.floor(Date.now()/1000);if(!date||date>now+60||now-date>86400)return null;return JSON.parse(p.get("user")||"null")}catch{return null}}
async function member(env,id){if(!env.TG_TOKEN||!env.TG_GROUP)throw new Error("Telegram membership check is not configured");const r=await fetch("https://api.telegram.org/bot"+env.TG_TOKEN+"/getChatMember?chat_id="+encodeURIComponent(env.TG_GROUP)+"&user_id="+encodeURIComponent(id));const d=await r.json();if(!r.ok||!d.ok)throw new Error("Telegram could not verify group membership");return ["member","administrator","creator","restricted"].includes(d.result.status)}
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
async function send(env,chat,text){if(!env.TG_TOKEN||!chat)throw new Error("Telegram is not configured");const r=await fetch("https://api.telegram.org/bot"+env.TG_TOKEN+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,message_thread_id:8783,text,parse_mode:"HTML",disable_web_page_preview:true,reply_markup:{inline_keyboard:[[{text:"🐉 Juega tú también",url:"https://nerium-juegos-dbed3.web.app/mascota/"}]]}})});return r.json()}
async function sendPhoto(env,chat,photo,caption){if(!env.TG_TOKEN||!chat)throw new Error("Telegram is not configured");if(typeof photo==="string"&&photo.startsWith("data:image/")){const m=photo.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);if(!m)throw new Error("Invalid image data");const bytes=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0)),form=new FormData();form.append("chat_id",String(chat));form.append("message_thread_id","8783");form.append("photo",new Blob([bytes],{type:m[1]}),"dragon-capture."+m[1].split("/")[1]);form.append("caption",caption);form.append("parse_mode","HTML");form.append("reply_markup",JSON.stringify({inline_keyboard:[[{text:"🐉 Juega tú también",url:"https://nerium-juegos-dbed3.web.app/mascota/"}]]}));const r=await fetch("https://api.telegram.org/bot"+env.TG_TOKEN+"/sendPhoto",{method:"POST",body:form});return r.json()}const r=await fetch("https://api.telegram.org/bot"+env.TG_TOKEN+"/sendPhoto",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,message_thread_id:8783,photo,caption,parse_mode:"HTML",reply_markup:{inline_keyboard:[[{text:"🐉 Juega tú también",url:"https://nerium-juegos-dbed3.web.app/mascota/"}]]}})});return r.json()}
async function topFive(env){const users=await get(env,"pet_users?select=first_name,last_name,username,points,telegram_id&order=points.desc&limit=20");if(!users.length)return "🐣 <i>Nadie ha participado todavía.</i>\n¡Sé el primero!";const medals=["🥇","🥈","🥉","4️⃣","5️⃣"];return users.map((u,i)=>{const name=esc((u.first_name||u.username||"Anónimo").trim()),username=u.username&&u.username!=="invitado"?" (@"+esc(u.username)+")":"";return medals[i]+" <b>"+name+"</b>"+username+" — <b>"+Number(u.points||0)+"</b> pts"}).join("\n")}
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
  const b=await request.json();if(b.game!=="dragon")return json({ok:false,error:"game_not_supported"},400);
  if(b.action==="leaderboard"){const offset=Math.max(0,Math.min(1e5,Math.floor(Number(b.offset)||0)));const [leaderboard,leaderboardCount]=await Promise.all([get(env,"pet_users?points=gt.0&select=first_name,username,points&order=points.desc,telegram_id.asc&limit=5&offset="+offset),sql(env).query("SELECT count(*)::int AS total FROM community.pet_users WHERE points > 0")]);const total=Number(leaderboardCount[0]?.total||0);return json({ok:true,leaderboard,offset,total,hasPrevious:offset>0,hasNext:offset+leaderboard.length<total});}
  const auth=await resolveUser(b,env.TG_TOKEN,"dragon"),u=auth?.user,guest=auth?.guest===true,isAccount=auth?.account===true;
  if(!u?.id)return json({ok:false,error:"telegram_auth_required"},401);
  const id=Number(u.id);if(!Number.isSafeInteger(id)||(isAccount?id>=0:id<=0))return json({ok:false,error:"telegram_auth_required"},401);
  if(!guest&&!isAccount&&!await member(env,id))return json({ok:false,error:"not_group_member"},403);
  if(b.action==="profile"){
   let account=null;if(isAccount){const rows=await accountRows(env,"dragon",id);account=rows[0];if(!account)return json({ok:false,error:"account_not_found"},401);}
   if(!guest)await rpc(env,"register_telegram_user",{p_telegram_id:id,p_username:isAccount?"nerium_account_"+String(account.id):(u.username||""),p_first_name:isAccount?account.display_name:(u.first_name||"Usuario"),p_last_name:u.last_name||"",p_photo_url:isAccount?(account.avatar_data_url||""):(u.photo_url||"")});
   const [rows,total,leaderboard,leaderboardCount,minigames]=await Promise.all([get(env,"pet_users?telegram_id=eq."+id+"&select=telegram_id,username,first_name,last_name,photo_url,points,feeds,streak,last_checkin,last_gift,last_feed,last_train,last_pet,last_quiz,last_wheel,wheel_extra_spins"),get(env,"pet_total?id=eq.1&select=total_points"),get(env,"pet_users?points=gt.0&select=first_name,username,points&order=points.desc,telegram_id.asc&limit=5&offset=0"),sql(env).query("SELECT count(*)::int AS total FROM community.pet_users WHERE points > 0"),get(env,"pet_minigame_best?telegram_id=eq."+id+"&select=game,best_level,current_level,window_started_at,updated_at&order=game.asc")]);
   let user=rows[0]||null;if(isAccount&&user)user={...user,username:account.username,first_name:account.display_name,photo_url:account.avatar_data_url||"",avatar_id:account.avatar_id,avatar_data_url:account.avatar_data_url||"",is_account:true};
   return json({ok:true,user,total:total[0]?.total_points||0,leaderboard,leaderboardTotal:Number(leaderboardCount[0]?.total||0),minigames,account:isAccount?publicAccount(account):null});
  }
  if(b.action==="leaderboard"){const offset=Math.max(0,Math.min(1e5,Math.floor(Number(b.offset)||0)));const [leaderboard,leaderboardCount]=await Promise.all([get(env,"pet_users?points=gt.0&select=first_name,username,points&order=points.desc,telegram_id.asc&limit=5&offset="+offset),sql(env).query("SELECT count(*)::int AS total FROM community.pet_users WHERE points > 0")]);const total=Number(leaderboardCount[0]?.total||0);return json({ok:true,leaderboard,offset,total,hasPrevious:offset>0,hasNext:offset+leaderboard.length<total});}
  if(b.action==="checkin")return json(await rpc(env,"do_checkin",{p_telegram_id:id}));
  if(b.action==="gift")return json(await rpc(env,"do_gift",{p_telegram_id:id}));
  if(b.action==="wheel")return json(await rpc(env,"do_wheel_spin",{p_telegram_id:id}));
  const rules={feed:{points:2,cooldown:24},train:{points:3,cooldown:24},pet:{points:1,cooldown:24},quiz:{points:2,cooldown:24}};
  if(rules[b.action])return json(await rpc(env,"do_action",{p_telegram_id:id,p_source:b.action,p_points:rules[b.action].points,p_cooldown_hours:rules[b.action].cooldown}));
  if(b.action==="minigame"){const level=Number(b.level);if(!["quiz","feed","train","pet"].includes(b.minigame)||!Number.isInteger(level)||level<1||level>7)return json({ok:false,error:"invalid_minigame"},400);return json(await rpc(env,"do_minigame_score",{p_telegram_id:id,p_game:b.minigame,p_level:level}));}
  return json({ok:false,error:"unknown_action"},400);
 }catch(e){console.error("[NERIUM DRAGON] game request failed",e?.message||"service error");return json({ok:false,error:"database_or_service_unavailable"},503);}
}
async function notifications(request,env){if(request.method==="OPTIONS")return options();if(request.method!=="POST")return json({ok:false,error:"method_not_allowed"},405);try{const b=await request.json(),{accion,initData,webSession,imagen,puntos,clasificacion,accionTexto,puntosAccion}=b;if(accion==="recordatorio"){if(!env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+env.CRON_SECRET)return json({ok:false,error:"unauthorized"},401);const [top,totalRows]=await Promise.all([topFive(env),get(env,"pet_total?id=eq.1&select=total_points")]);const total=totalRows[0]?.total_points||0;return json(await send(env,env.TG_GROUP,"🐉 <b>Clasificación del Dragón del Grupo</b>\n\n"+top+"\n\n💠 Total del grupo: <b>"+Number(total)+" puntos</b>\n\n👉 Abre NERIUM y sigue sumando puntos."))}const auth=await resolveUser({initData,webSession},env.TG_TOKEN,"dragon");const u=auth?.user;if(!u?.id||auth.guest)return json({ok:false,error:"telegram_auth_required"},401);const id=Number(u.id);if(!Number.isSafeInteger(id)||id<=0)return json({ok:false,error:"telegram_auth_required"},401);if(!(await member(env,id)))return json({ok:false,error:"no_group_member"},403);const name=esc([u.first_name,u.last_name].filter(Boolean).join(" ")||"Usuario"),username=esc(u.username?"@"+u.username:"sin usuario");if(accion==="verificar")return json({ok:true,enGrupo:true});if(accion==="notificar"){const can=await rpc(env,"tg_can_notify",{p_telegram_id:id,p_tipo:"mascota"});if(can&&!can.ok)return json({ok:false,reason:"cooldown",next_ms:can.next_ms});const users=await get(env,"pet_users?telegram_id=eq."+id+"&select=points");if(!users.length)return json({ok:false,error:"no_registered"});const points=Number(users[0].points||0),rank=await countPoints(env,points)+1,text="👤 <b>"+name+"</b> ("+username+")\n🏆 Puntos totales: <b>"+points+"</b>\n📊 Ranking actual: <b>#"+rank+"</b>\n\n🐉 ¡Mi Dragón del Grupo sigue creciendo!";const result=await send(env,env.TG_GROUP,text);if(result.ok)await rpc(env,"tg_mark_notified",{p_telegram_id:id,p_tipo:"mascota"});return json({ok:!!result.ok,result})}if(accion==="accion"){const emoji=esc(accionTexto?.emoji||"✨"),label=esc(accionTexto?.nombre||"Acción"),text=emoji+" <b>"+label+"</b>\n\n👤 <b>"+name+"</b> ("+username+")\n🏆 Puntos totales: <b>"+Number(puntos||0)+"</b>\n📊 Ranking actual: <b>#"+esc(clasificacion||"?")+"</b>\n"+(puntosAccion?"➕ Ganados ahora: <b>+"+Number(puntosAccion)+"</b>\n":"")+"\n🐉 ¡El Dragón del Grupo sigue creciendo!";return json(await send(env,env.TG_GROUP,text))}if(accion==="captura"){const caption="📸 <b>Captura del Dragón</b>\n\n👤 <b>"+name+"</b> ("+username+")\n🏆 Puntos: <b>"+Number(puntos||0)+"</b> · Ranking <b>#"+esc(clasificacion||"?")+"</b>\n\n🐉 ¡Sigue participando!";return json(typeof imagen==="string"&&imagen.startsWith("data:image/")?await sendPhoto(env,env.TG_GROUP,imagen,caption):await send(env,env.TG_GROUP,caption))}if(accion==="quiz_acierto")return json(await send(env,env.TG_GROUP,"🎯 <b>¡Adivinanza acertada!</b>\n\n👤 <b>"+name+"</b> ("+username+")\n🏆 Puntos: <b>"+Number(puntos||0)+"</b> · Ranking <b>#"+esc(clasificacion||"?")+"</b>\n\n🐉 ¡El Dragón del Grupo ha crecido un poco más!"));return json({ok:false,error:"unknown_action"},400)}catch(e){console.error("[NERIUM DRAGON] notification failed",e?.message||"service error");return json({ok:false,error:"service_unavailable"},503)}}
export default {async fetch(request,env){const p=new URL(request.url).pathname;if(p==="/health"){const configured=Boolean(env.DATABASE_URL&&env.TG_TOKEN&&env.TG_GROUP);return json({ok:true,service:"NERIUM DRAGON",configured,ready:configured})}if(p==="/api/account")return accountApi(request,env,"dragon");if(p==="/api/game")return game(request,env);if(p==="/api/dragon")return notifications(request,env);return new Response(INDEX_HTML, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } })}};
