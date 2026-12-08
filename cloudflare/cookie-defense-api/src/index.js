import { Buffer } from "node:buffer";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const FIREBASE_PROJECT_ID = "vernal-pilot-vbpf3";
const FIREBASE_ISSUER = "https://securetoken.google.com/" + FIREBASE_PROJECT_ID;
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const ORIGINS = new Set(["https://canaltelegram666-afk.github.io","http://localhost:5173","http://127.0.0.1:5173"]);
const AVATARS = ["elf","santa","reindeer","snowman","gingerbread","penguin","tree","grinch"];
const DAILY = [
 {id:"daily_trap_mice",title:"Cazador de Ratones",description:"Elimina 50 ratones o roedores usando Trampas de Ratones.",target:50,progress:0,metric:"trap_mice",completed:false},
 {id:"daily_no_cookies",title:"Guardia Pura",description:"Sobrevive 120 segundos acumulados sin activar galletas sagradas.",target:120,progress:0,metric:"no_cookie_seconds",completed:false},
 {id:"daily_forest_score",title:"Guardián del Bosque",description:"Consigue 10,000 puntos totales en el Bosque Encantado.",target:10000,progress:0,metric:"forest_score",completed:false}
];
const GLOBAL_SEED = [
 {id:"g1",playerName:"CapitanaPolvorón",avatarId:"gingerbread",badgeTitle:"Taller Intocable",modeLabel:"Modo Infinito",score:48200,wave:34,dateLabel:"Dic 2026"},
 {id:"g2",playerName:"ElfoSombra_99",avatarId:"elf",badgeTitle:"Asaltante Ninja",modeLabel:"Supervivencia Flash",score:36950,wave:24,dateLabel:"Dic 2026"},
 {id:"g3",playerName:"RudolphLaser",avatarId:"reindeer",badgeTitle:"Coleccionista Estelar",modeLabel:"Modo Caos Total",score:29400,wave:19,dateLabel:"Dic 2026"},
 {id:"g4",playerName:"NieveEterna",avatarId:"snowman",badgeTitle:"Maestro de Sinergias",modeLabel:"Campaña Nv.50",score:24100,wave:12,dateLabel:"Dic 2026"},
 {id:"g5",playerName:"MaestroJengibre",avatarId:"santa",badgeTitle:"Maestro Galletero",modeLabel:"Navidad Épica",score:19850,wave:15,dateLabel:"Dic 2026"}
];
const WEEKLY_SEED = [
 {id:"w1",playerName:"DuendeVeloz",avatarId:"grinch",badgeTitle:"Retador del Grinch",modeLabel:"Supervivencia Flash",score:22400,wave:16,dateLabel:"Esta semana"},
 {id:"w2",playerName:"GalletaDorada",avatarId:"tree",badgeTitle:"Fiel al Polo",modeLabel:"Bosque Encantado",score:17600,wave:12,dateLabel:"Esta semana"},
 {id:"w3",playerName:"TrineoTurbo",avatarId:"reindeer",badgeTitle:"Primer Guardián",modeLabel:"Modo Caos Total",score:14200,wave:10,dateLabel:"Esta semana"},
 {id:"w4",playerName:"MentaHelada",avatarId:"penguin",badgeTitle:"Taller Intocable",modeLabel:"Invasión de Ratones",score:11850,wave:9,dateLabel:"Esta semana"}
];
const BADGES = {first_blood:"Primer Guardián",untouchable:"Taller Intocable",star_collector:"Coleccionista Estelar",combo_master:"Maestro de Sinergias",ninja_raider:"Asaltante Ninja",cookie_baker:"Maestro Galletero",streak_hero:"Fiel al Polo",daily_champion:"Retador del Grinch"};
let firebaseJwks = null;
let firebaseJwksUntil = 0;
const enc = new TextEncoder();
const dec = new TextDecoder();

function b64url(bytes) {
 let s=""; for (const b of bytes) s+=String.fromCharCode(b);
 return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}
function fromB64url(s) {
 s=String(s).replace(/-/g,"+").replace(/_/g,"/"); s+="=".repeat((4-s.length%4)%4);
 return Uint8Array.from(atob(s),c=>c.charCodeAt(0));
}
function safeEqual(a,b) {
 const x=enc.encode(String(a)),y=enc.encode(String(b)); if(x.length!==y.length)return false;
 let d=0; for(let i=0;i<x.length;i++)d|=x[i]^y[i]; return d===0;
}
function parseJson(v,f) { if(v==null)return f; if(typeof v==="string"){try{return JSON.parse(v)}catch{return f}} return v; }
function todayKey() { const d=new Date(); return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0")+"-"+String(d.getUTCDate()).padStart(2,"0"); }
function yesterdayKey() { return new Date(Date.now()-86400000).toISOString().slice(0,10); }
function startOfUtcWeek() { const d=new Date(),day=d.getUTCDay(); return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()-(day===0?6:day-1),0,0,0)).toISOString(); }

function response(data,status,origin) {
 const h=new Headers({"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","vary":"Origin"});
 if(origin&&ORIGINS.has(origin)){h.set("access-control-allow-origin",origin);h.set("access-control-allow-methods","GET,POST,PUT,OPTIONS");h.set("access-control-allow-headers","Authorization,Content-Type");h.set("access-control-max-age","86400");}
 return new Response(JSON.stringify(data),{status:status||200,headers:h});
}
async function readBody(req) {
 const raw=await req.text(); if(raw.length>1100000)throw new Error("PAYLOAD_TOO_LARGE");
 try{const v=JSON.parse(raw||"{}");if(!v||typeof v!=="object"||Array.isArray(v))throw new Error();return v;}catch{throw new Error("INVALID_JSON");}
}
function neonSqlUrl(connectionString) {
 const u=new URL(connectionString); if(!u.hostname.endsWith(".neon.tech"))throw new Error("Invalid Neon host");
 return "https://api."+u.hostname.slice(u.hostname.indexOf(".")+1)+"/sql";
}
async function sql(env,query,params=[]) {
 if(!env.DATABASE_URL)throw new Error("Missing DATABASE_URL");
 const res=await fetch(neonSqlUrl(env.DATABASE_URL),{method:"POST",headers:{"content-type":"application/json","accept":"application/json","Neon-Connection-String":env.DATABASE_URL},body:JSON.stringify({query,params})});
 const raw=await res.text(); let data; try{data=JSON.parse(raw)}catch{throw new Error("Invalid database response")}
 if(!res.ok||(data?.message&&!Array.isArray(data?.rows)))throw new Error("Database request failed");
 return Array.isArray(data)?data:(Array.isArray(data?.rows)?data.rows:[]);
}

function hashPassword(password) {
 const salt=randomBytes(16).toString("hex");
 return salt+":"+scryptSync(password,salt,64).toString("hex");
}
function verifyPassword(password,storedHash) {
 const parts=String(storedHash||"").split(":"); if(parts.length!==2||!/^[a-f0-9]{128}$/i.test(parts[1]))return false;
 const expected=Buffer.from(parts[1],"hex"),actual=scryptSync(password,parts[0],64);
 return expected.length===actual.length&&timingSafeEqual(expected,actual);
}
async function hmac(value,secret) {
 if(!secret||secret.length<32)throw new Error("SESSION_SECRET must contain at least 32 characters");
 const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return b64url(new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(value))));
}
async function createLocalToken(user,env) {
 const p={userId:Number(user.id),uid:String(user.uid),displayName:String(user.display_name),exp:Date.now()+SESSION_MS};
 const encoded=b64url(enc.encode(JSON.stringify(p)));
 return "local."+encoded+"."+await hmac(encoded,env.SESSION_SECRET);
}
async function verifyLocalToken(token,env) {
 const parts=String(token||"").split("."); if(parts.length!==3||parts[0]!=="local")return null;
 try {
  if(!safeEqual(await hmac(parts[1],env.SESSION_SECRET),parts[2]))return null;
  const p=JSON.parse(dec.decode(fromB64url(parts[1])));
  return Number.isInteger(p.userId)&&p.userId>0&&p.uid&&Number.isFinite(p.exp)&&p.exp>Date.now()?p:null;
 } catch{return null;}
}
async function getFirebaseJwk(kid) {
 if(!firebaseJwks||Date.now()>=firebaseJwksUntil){
  const res=await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",{headers:{accept:"application/json"}});
  if(!res.ok)throw new Error("Firebase signing keys unavailable");
  const data=await res.json(); firebaseJwks=Array.isArray(data.keys)?data.keys:[];
  const m=(res.headers.get("cache-control")||"").match(/max-age=(\d+)/i);
  firebaseJwksUntil=Date.now()+Math.min(3600,Math.max(300,Number(m?.[1]||3600)))*1000;
 }
 return firebaseJwks.find(k=>k.kid===kid)||null;
}
async function verifyFirebaseIdToken(token) {
 const parts=String(token||"").split("."); if(parts.length!==3)throw new Error("Invalid Firebase token");
 let header,claims; try{header=JSON.parse(dec.decode(fromB64url(parts[0])));claims=JSON.parse(dec.decode(fromB64url(parts[1])));}catch{throw new Error("Invalid Firebase token");}
 const now=Math.floor(Date.now()/1000);
 if(header.alg!=="RS256"||!header.kid||claims.aud!==FIREBASE_PROJECT_ID||claims.iss!==FIREBASE_ISSUER||
  typeof claims.sub!=="string"||!claims.sub||claims.sub.length>128||!Number.isFinite(claims.exp)||claims.exp<=now||
  !Number.isFinite(claims.iat)||claims.iat>now+300||!Number.isFinite(claims.auth_time)||claims.auth_time>now+300)
  throw new Error("Firebase token claims rejected");
 const jwk=await getFirebaseJwk(header.kid); if(!jwk){firebaseJwks=null;throw new Error("Unknown Firebase signing key");}
 const key=await crypto.subtle.importKey("jwk",jwk,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 const ok=await crypto.subtle.verify({name:"RSASSA-PKCS1-v1_5"},key,fromB64url(parts[2]),enc.encode(parts[0]+"."+parts[1]));
 if(!ok||(claims.user_id&&claims.user_id!==claims.sub))throw new Error("Firebase token signature rejected");
 return claims;
}

async function ensureProfileRow(env,id) {
 const q="INSERT INTO public.game_profiles (user_id,chocolate_coins,xp,total_points,highest_campaign_level,level_stars,claimed_world_chests,infinite_unlocked,skill_ranks,unlocked_cookies,equipped_legendary_id,unlocked_elf_skins,equipped_elf_skin,unlocked_enemy_cosmetics,enabled_enemy_cosmetics,unopened_gifts,next_gift_threshold,double_damage_charges,advent_claimed_days,daily_challenges,daily_mystery_claimed,last_daily_reset,daily_streak,last_streak_date,streak_claimed_today,unlocked_badges,equipped_badge_id,daily_grinch_completed_date,counterattack_wins,total_matches_played) "+
 "VALUES ($1,350,220,0,1,'{}'::jsonb,'[]'::jsonb,false,$2::jsonb,$3::jsonb,'cookie_rainbow',$4::jsonb,'classic','[]'::jsonb,'[]'::jsonb,1,500,0,'[]'::jsonb,$5::jsonb,false,$6,1,$6,false,'[]'::jsonb,'','',0,0) ON CONFLICT (user_id) DO NOTHING";
 await sql(env,q,[id,JSON.stringify({speed:0,damage:0,economy:0,magic:0}),JSON.stringify(["cookie_rainbow","cookie_giant"]),JSON.stringify(["classic"]),JSON.stringify(DAILY),todayKey()]);
}
async function getOrCreateFirebaseUser(env,claims) {
 const uid=claims.sub,email=typeof claims.email==="string"?claims.email:"";
 const display=(typeof claims.name==="string"&&claims.name)||email.split("@")[0]||"Guardián";
 const base=(display||email.split("@")[0]||"guardian").replace(/[^a-zA-Z0-9_-]/g,"").slice(0,18)||"guardian";
 const username="g_"+uid.slice(0,12).toLowerCase();
 const q="INSERT INTO public.users(uid,username,display_name,email) VALUES($1,$2,$3,$4) ON CONFLICT (uid) DO UPDATE SET email=EXCLUDED.email,display_name=EXCLUDED.display_name RETURNING id,uid,username,display_name";
 const rows=await sql(env,q,[uid,username,display||base,email]); if(!rows.length)throw new Error("Firebase user upsert failed");
 await ensureProfileRow(env,Number(rows[0].id)); return rows[0];
}
async function authenticateRequest(req,env) {
 const m=(req.headers.get("authorization")||"").match(/^Bearer\s+(.+)$/i); if(!m)return null;
 const token=m[1].trim();
 if(token.startsWith("local.")){const p=await verifyLocalToken(token,env);return p?{userId:p.userId,uid:p.uid,displayName:p.displayName,kind:"local"}:null;}
 try{const claims=await verifyFirebaseIdToken(token),user=await getOrCreateFirebaseUser(env,claims);return{userId:Number(user.id),uid:user.uid,displayName:user.display_name,kind:"firebase"};}catch{return null;}
}

async function registerUser(env,b) {
 const username=typeof b.username==="string"?b.username.trim():"",email=typeof b.email==="string"?b.email.trim().toLowerCase():"",password=typeof b.password==="string"?b.password:"";
 if(!/^[a-zA-Z0-9_-]{3,24}$/.test(username))return{status:400,data:{error:"El usuario debe tener entre 3 y 24 caracteres (letras, números, _ o -)."}};
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)||email.length>254)return{status:400,data:{error:"Introduce un correo electrónico válido."}};
 if(password.length<8||password.length>128)return{status:400,data:{error:"La contraseña debe tener entre 8 y 128 caracteres."}};
 if(!env.RESEND_API_KEY||!env.EMAIL_FROM)return{status:503,data:{error:"email_service_not_configured"}};
 const normalized=username.toLowerCase();
 const exists=await sql(env,"SELECT id FROM public.users WHERE username=$1 OR lower(email)=$2 LIMIT 1",[normalized,email]);
 if(exists.length)return{status:409,data:{error:"Ese usuario o correo ya está registrado."}};
 const q="INSERT INTO public.users(uid,username,display_name,email,password_hash) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING id,uid,username,display_name";
 const rows=await sql(env,q,["local:"+normalized,normalized,username,email,hashPassword(password)]);
 if(!rows.length)return{status:409,data:{error:"Ese usuario o correo ya está registrado."}};
 await ensureProfileRow(env,Number(rows[0].id));
 return{status:201,data:{token:await createLocalToken(rows[0],env),profile:await getFullProfile(env,Number(rows[0].id)),username:rows[0].username}};
}
async function loginUser(env,b) {
 const identifier=typeof b.identifier==="string"?b.identifier.trim().toLowerCase():typeof b.username==="string"?b.username.trim().toLowerCase():"",password=typeof b.password==="string"?b.password:"";
 if(!identifier||!password)return{status:401,data:{error:"Usuario/correo o contraseña incorrectos."}};
 const rows=await sql(env,"SELECT id,uid,username,display_name,email,password_hash FROM public.users WHERE username=$1 OR lower(email)=$1 LIMIT 1",[identifier]),user=rows[0];
 if(!user||!user.password_hash||!verifyPassword(password,user.password_hash))return{status:401,data:{error:"Usuario/correo o contraseña incorrectos."}};
 await ensureProfileRow(env,Number(user.id));
 return{status:200,data:{token:await createLocalToken(user,env),profile:await getFullProfile(env,Number(user.id)),username:user.username}};
}

function validEmailAddress(value){return typeof value==="string"&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);}
function passwordResetPage(){
 const html="<!doctype html><html lang='es'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>Recuperar contraseña · Cookie Defense</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:#101923;color:#fff;font-family:system-ui,sans-serif}.card{width:min(100%,430px);padding:28px;border:1px solid #536779;border-radius:18px;background:#172534}h1{font-size:25px}p{color:#c6d3df;line-height:1.5}label{display:block;margin:18px 0 6px}input{width:100%;box-sizing:border-box;padding:12px;border-radius:9px;border:1px solid #526779;background:#0d1720;color:#fff}button,a{display:block;width:100%;box-sizing:border-box;margin-top:16px;padding:12px;border:0;border-radius:9px;background:#16a34a;color:#fff;text-align:center;text-decoration:none;font-weight:700;cursor:pointer}small{display:block;margin-top:12px;color:#f5c2c7}</style></head><body><main class='card'><h1>Restablecer contraseña</h1><p>Elige una contraseña nueva para tu cuenta de Cookie Defense.</p><form id='form'><label for='password'>Nueva contraseña</label><input id='password' type='password' minlength='8' maxlength='128' autocomplete='new-password' required><label for='confirm'>Repite la contraseña</label><input id='confirm' type='password' minlength='8' maxlength='128' autocomplete='new-password' required><button id='submit'>Guardar contraseña</button></form><small id='message' role='status'></small><a id='back' href='https://canaltelegram666-afk.github.io/nerium-games-public/cookie-defense/' style='display:none'>Volver a Cookie Defense</a></main><script>const token=new URLSearchParams(location.search).get('token')||'';const form=document.getElementById('form');const message=document.getElementById('message');form.addEventListener('submit',async e=>{e.preventDefault();const password=document.getElementById('password').value;const confirm=document.getElementById('confirm').value;if(password.length<8){message.textContent='La contraseña debe tener al menos 8 caracteres.';return;}if(password!==confirm){message.textContent='Las contraseñas no coinciden.';return;}const button=document.getElementById('submit');button.disabled=true;message.textContent='Guardando…';try{const r=await fetch('/api/auth/reset-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,newPassword:password})});const d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error==='invalid_or_expired_token'?'El enlace ha caducado o ya se ha utilizado. Solicita uno nuevo.':'No se pudo cambiar la contraseña.');form.style.display='none';message.textContent='Contraseña actualizada correctamente.';document.getElementById('back').style.display='block';}catch(err){message.textContent=err.message||'Error de conexión.';button.disabled=false;}});</script></body></html>";
 return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
}
async function sendPasswordResetEmail(env,email,token,origin){
 if(!env.RESEND_API_KEY||!env.EMAIL_FROM)throw new Error("email_service_not_configured");
 const link=origin+"/reset?token="+encodeURIComponent(token);
 const html="<div style='font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:28px;color:#222'><h2>Recuperar contraseña · Cookie Defense</h2><p>Hemos recibido una solicitud para cambiar la contraseña de tu cuenta.</p><p><a href='"+link+"' style='display:inline-block;background:#16a34a;color:white;text-decoration:none;padding:12px 20px;border-radius:8px'>Crear nueva contraseña</a></p><p>El enlace caduca en 30 minutos y solo puede utilizarse una vez.</p><p>Si no has solicitado este cambio, ignora este mensaje. Tu contraseña no cambiará.</p></div>";
 const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+env.RESEND_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({from:env.EMAIL_FROM,to:[email],subject:"Recupera tu contraseña de Cookie Defense",html,text:"Recupera tu contraseña de Cookie Defense: "+link})});
 if(!r.ok){console.error("[COOKIE DEFENSE EMAIL] send failed",r.status);throw new Error("email_send_failed");}
}
async function forgotPasswordUser(env,b,origin){
 if(!env.RESEND_API_KEY||!env.EMAIL_FROM)return{status:503,data:{ok:false,error:"email_service_not_configured"}};
 const email=typeof b.email==="string"?b.email.trim().toLowerCase():"";
 const generic={ok:true,message:"Si existe una cuenta con ese correo, recibirás un enlace de recuperación."};
 if(!validEmailAddress(email))return{status:200,data:generic};
 const found=await sql(env,"SELECT id FROM public.users WHERE lower(email)=$1 LIMIT 1",[email]);
 if(found.length){
  const userId=Number(found[0].id),recent=await sql(env,"SELECT id FROM public.password_reset_tokens WHERE user_id=$1 AND used_at IS NULL AND created_at>NOW()-INTERVAL '1 minute' LIMIT 1",[userId]);
  if(!recent.length){
   await sql(env,"UPDATE public.password_reset_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL",[userId]);
   const token=randomBytes(32).toString("base64url"),tokenHash=createHash("sha256").update(token).digest("hex");
   await sql(env,"INSERT INTO public.password_reset_tokens(user_id,token_hash,expires_at) VALUES($1,$2,NOW()+INTERVAL '30 minutes')",[userId,tokenHash]);
   try{await sendPasswordResetEmail(env,email,token,origin);}catch(error){await sql(env,"UPDATE public.password_reset_tokens SET used_at=NOW() WHERE token_hash=$1",[tokenHash]);throw error;}
  }
 }
 return{status:200,data:generic};
}
async function resetPasswordUser(env,b){
 const token=typeof b.token==="string"?b.token:"",newPassword=typeof b.newPassword==="string"?b.newPassword:"";
 if(token.length<30||token.length>100||newPassword.length<8||newPassword.length>128)return{status:400,data:{ok:false,error:"invalid_password_or_token"}};
 const tokenHash=createHash("sha256").update(token).digest("hex"),passwordHash=hashPassword(newPassword);
 const rows=await sql(env,"WITH consumed AS (UPDATE public.password_reset_tokens SET used_at=NOW() WHERE token_hash=$1 AND used_at IS NULL AND expires_at>NOW() RETURNING user_id) UPDATE public.users u SET password_hash=$2 FROM consumed c WHERE u.id=c.user_id RETURNING u.id",[tokenHash,passwordHash]);
 if(!rows.length)return{status:400,data:{ok:false,error:"invalid_or_expired_token"}};
 return{status:200,data:{ok:true}};
}

function boardRow(r,uid) {
 return{id:"db_"+r.id,playerName:r.player_name,avatarId:r.avatar_id||"elf",avatarDataUrl:r.avatar_data_url||"",badgeTitle:r.badge_title||"",modeLabel:r.mode_label,score:Number(r.score),wave:Number(r.wave),isPlayer:uid!==undefined&&Number(r.user_id)===Number(uid),dateLabel:new Date(r.created_at).toLocaleDateString("es-ES",{month:"short",day:"numeric"})};
}
function mergeSeed(live,seed){return[...live,...seed].sort((a,b)=>b.score-a.score).slice(0,10);}
async function getLeaderboards(env,uid) {
 const g=await sql(env,"SELECT s.id,s.user_id,s.player_name,s.avatar_id,u.avatar_data_url,s.badge_title,s.mode_label,s.score,s.wave,s.created_at FROM public.leaderboard_scores s JOIN public.users u ON u.id=s.user_id ORDER BY s.score DESC LIMIT 10");
 const w=await sql(env,"SELECT s.id,s.user_id,s.player_name,s.avatar_id,u.avatar_data_url,s.badge_title,s.mode_label,s.score,s.wave,s.created_at FROM public.leaderboard_scores s JOIN public.users u ON u.id=s.user_id WHERE s.created_at >= $1 ORDER BY s.score DESC LIMIT 10",[startOfUtcWeek()]);
 return{global:mergeSeed(g.map(r=>boardRow(r,uid)),GLOBAL_SEED),weekly:mergeSeed(w.map(r=>boardRow(r,uid)),WEEKLY_SEED)};
}
function validAvatarDataUrl(value) {
 return value === undefined || value === null || value === "" ||
  (typeof value === "string" && value.length <= 200000 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value));
}
async function getAccountSettings(env,id) {
 const rows=await sql(env,"SELECT u.username,u.email,u.display_name,u.avatar_data_url,u.password_hash,g.avatar_id FROM public.users u JOIN public.game_profiles g ON g.user_id=u.id WHERE u.id=$1 LIMIT 1",[id]);
 if(!rows.length)throw new Error("Usuario no encontrado");
 const r=rows[0];
 return {username:r.username,email:r.email||'',displayName:r.display_name,avatarId:r.avatar_id||"elf",avatarDataUrl:r.avatar_data_url||"",hasPassword:!!r.password_hash};
}
async function updateAccountSettings(env,id,b) {
 const displayName=String(b.displayName||"").trim().slice(0,24);
 const avatarId=String(b.avatarId||"elf");
 const avatarDataUrl=b.avatarDataUrl===undefined?null:b.avatarDataUrl;
 if(displayName.length<2||displayName.length>24||!AVATARS.includes(avatarId)||!validAvatarDataUrl(avatarDataUrl)) {
  return {status:400,data:{error:"Datos de perfil no válidos."}};
 }
 await sql(env,"UPDATE public.users SET display_name=$2,avatar_data_url=COALESCE($3,avatar_data_url) WHERE id=$1",[id,displayName,avatarDataUrl]);
 await sql(env,"UPDATE public.game_profiles SET avatar_id=$2,updated_at=NOW() WHERE user_id=$1",[id,avatarId]);
 await sql(env,"UPDATE public.leaderboard_scores SET player_name=$2,avatar_id=$3 WHERE user_id=$1",[id,displayName,avatarId]);
 return {status:200,data:{ok:true,settings:await getAccountSettings(env,id)}};
}
async function changeAccountPassword(env,user,b) {
 const newPassword=typeof b.newPassword==="string"?b.newPassword:"";
 const currentPassword=typeof b.currentPassword==="string"?b.currentPassword:"";
 if(newPassword.length<8||newPassword.length>128)return {status:400,data:{error:"La nueva contraseña debe tener entre 8 y 128 caracteres."}};
 const rows=await sql(env,"SELECT password_hash FROM public.users WHERE id=$1 LIMIT 1",[user.userId]);
 if(!rows.length)return {status:404,data:{error:"Usuario no encontrado."}};
 const stored=rows[0].password_hash;
 if(stored) {
  if(!currentPassword||!verifyPassword(currentPassword,stored))return {status:401,data:{error:"La contraseña actual no es correcta."}};
 } else if(user.kind!=="firebase") {
  return {status:401,data:{error:"No se pudo verificar la cuenta."}};
 }
 await sql(env,"UPDATE public.users SET password_hash=$2 WHERE id=$1",[user.userId,hashPassword(newPassword)]);
 return {status:200,data:{ok:true}};
}
async function getFullProfile(env,id) {
 await ensureProfileRow(env,id);
 const rows=await sql(env,"SELECT u.display_name,u.avatar_data_url,gp.* FROM public.users u JOIN public.game_profiles gp ON gp.user_id=u.id WHERE u.id=$1 LIMIT 1",[id]);
 if(!rows.length)throw new Error("Usuario no encontrado");
 const r=rows[0],today=todayKey(),newDay=r.last_daily_reset!==today;
 let dailyStreak=Number(r.daily_streak||1),lastStreakDate=r.last_streak_date||today,streakClaimedToday=!!r.streak_claimed_today;
 if(r.last_streak_date&&r.last_streak_date!==today){dailyStreak=r.last_streak_date===yesterdayKey()?Math.max(1,dailyStreak+1):1;lastStreakDate=today;streakClaimedToday=false;}
 const boards=await getLeaderboards(env,id);
 return{
  playerName:r.display_name,avatarId:r.avatar_id||"elf",avatarDataUrl:r.avatar_data_url||"",chocolateCoins:Number(r.chocolate_coins),xp:Number(r.xp),totalPoints:Number(r.total_points),
  highestCampaignLevel:Number(r.highest_campaign_level),levelStars:parseJson(r.level_stars,{}),claimedWorldChests:parseJson(r.claimed_world_chests,[]),
  infiniteUnlocked:!!r.infinite_unlocked,skillRanks:parseJson(r.skill_ranks,{speed:0,damage:0,economy:0,magic:0}),
  unlockedCookies:parseJson(r.unlocked_cookies,["cookie_rainbow","cookie_giant"]),equippedLegendaryId:r.equipped_legendary_id||"cookie_rainbow",
  unlockedElfSkins:parseJson(r.unlocked_elf_skins,["classic"]),equippedElfSkin:r.equipped_elf_skin||"classic",
  unlockedEnemyCosmetics:parseJson(r.unlocked_enemy_cosmetics,[]),enabledEnemyCosmetics:parseJson(r.enabled_enemy_cosmetics,[]),
  unopenedGifts:Number(r.unopened_gifts),nextGiftThreshold:Number(r.next_gift_threshold),doubleDamageCharges:Number(r.double_damage_charges),
  adventClaimedDays:parseJson(r.advent_claimed_days,[]),dailyChallenges:newDay?DAILY:parseJson(r.daily_challenges,DAILY),
  dailyMysteryClaimed:newDay?false:!!r.daily_mystery_claimed,lastDailyReset:today,dailyStreak,lastStreakDate,streakClaimedToday,
  unlockedBadges:parseJson(r.unlocked_badges,[]),equippedBadgeId:r.equipped_badge_id||"",dailyGrinchCompletedDate:r.daily_grinch_completed_date||"",
  globalLeaderboard:boards.global,weeklyLeaderboard:boards.weekly,counterattackWins:Number(r.counterattack_wins),totalMatchesPlayed:Number(r.total_matches_played)
 };
}
function validProfile(p) {
 return!!p&&typeof p.playerName==="string"&&p.playerName.trim().length>=2&&p.playerName.trim().length<=24&&AVATARS.includes(p.avatarId)&&validAvatarDataUrl(p.avatarDataUrl)&&
 Number.isFinite(p.chocolateCoins)&&p.chocolateCoins>=0&&Number.isFinite(p.xp)&&p.xp>=0&&Number.isFinite(p.totalPoints)&&p.totalPoints>=0&&
 Number.isFinite(p.highestCampaignLevel)&&p.highestCampaignLevel>=1&&p.highestCampaignLevel<=50&&Array.isArray(p.unlockedCookies)&&
 Array.isArray(p.unlockedElfSkins)&&Array.isArray(p.adventClaimedDays)&&Array.isArray(p.dailyChallenges)&&typeof p.skillRanks==="object"&&p.skillRanks!==null&&
 (p.levelStars===undefined||(typeof p.levelStars==="object"&&p.levelStars!==null))&&
 (p.claimedWorldChests===undefined||Array.isArray(p.claimedWorldChests))&&
 (p.unlockedBadges===undefined||Array.isArray(p.unlockedBadges))&&
 (p.dailyStreak===undefined||(Number.isFinite(p.dailyStreak)&&p.dailyStreak>=1));
}
async function saveFullProfile(env,id,p) {
 const name=(p.playerName||"Guardián").trim().slice(0,24)||"Guardián",avatar=p.avatarId||"elf";
 const unlocked=Array.isArray(p.unlockedBadges)?p.unlockedBadges:[],badgeId=typeof p.equippedBadgeId==="string"?p.equippedBadgeId:"";
 const badgeTitle=unlocked.includes(badgeId)?(BADGES[badgeId]||""):"";
 await sql(env,"UPDATE public.users SET display_name=$2,avatar_data_url=COALESCE($3,avatar_data_url) WHERE id=$1",[id,name,typeof p.avatarDataUrl==="string"?p.avatarDataUrl:null]);
 await sql(env,"UPDATE public.leaderboard_scores SET player_name=$2,avatar_id=$3,badge_title=$4 WHERE user_id=$1",[id,name,avatar,badgeTitle]);
 const q="UPDATE public.game_profiles SET avatar_id=$2,chocolate_coins=$3,xp=$4,total_points=$5,highest_campaign_level=$6,"+
 "level_stars=$7::jsonb,claimed_world_chests=$8::jsonb,infinite_unlocked=$9,skill_ranks=$10::jsonb,unlocked_cookies=$11::jsonb,"+
 "equipped_legendary_id=$12,unlocked_elf_skins=$13::jsonb,equipped_elf_skin=$14,unlocked_enemy_cosmetics=$15::jsonb,"+
 "enabled_enemy_cosmetics=$16::jsonb,unopened_gifts=$17,next_gift_threshold=$18,double_damage_charges=$19,advent_claimed_days=$20::jsonb,"+
 "daily_challenges=$21::jsonb,daily_mystery_claimed=$22,last_daily_reset=$23,daily_streak=$24,last_streak_date=$25,streak_claimed_today=$26,"+
 "unlocked_badges=$27::jsonb,equipped_badge_id=$28,daily_grinch_completed_date=$29,counterattack_wins=$30,total_matches_played=$31,updated_at=NOW() WHERE user_id=$1";
 await sql(env,q,[id,avatar,p.chocolateCoins,p.xp,p.totalPoints,p.highestCampaignLevel,JSON.stringify(p.levelStars||{}),JSON.stringify(p.claimedWorldChests||[]),
 !!p.infiniteUnlocked,JSON.stringify(p.skillRanks),JSON.stringify(p.unlockedCookies),p.equippedLegendaryId,JSON.stringify(p.unlockedElfSkins),
 p.equippedElfSkin,JSON.stringify(p.unlockedEnemyCosmetics||[]),JSON.stringify(p.enabledEnemyCosmetics||[]),p.unopenedGifts,p.nextGiftThreshold,
 p.doubleDamageCharges,JSON.stringify(p.adventClaimedDays),JSON.stringify(p.dailyChallenges),!!p.dailyMysteryClaimed,p.lastDailyReset,
 Math.max(1,Math.floor(p.dailyStreak||1)),p.lastStreakDate||todayKey(),!!p.streakClaimedToday,JSON.stringify(unlocked),
 unlocked.includes(badgeId)?badgeId:"",p.dailyGrinchCompletedDate||"",p.counterattackWins||0,p.totalMatchesPlayed||0]);
}
async function recordScore(env,id,b) {
 const mode=typeof b.modeLabel==="string"?b.modeLabel:"",score=b.score,wave=b.wave;
 if(!mode||typeof score!=="number"||!Number.isFinite(score)||typeof wave!=="number"||!Number.isFinite(wave)||score<0||wave<1)return null;
 if(score>0){
  const rows=await sql(env,"SELECT u.display_name,g.avatar_id,g.equipped_badge_id,g.unlocked_badges FROM public.users u JOIN public.game_profiles g ON g.user_id=u.id WHERE u.id=$1 LIMIT 1",[id]);
  if(rows.length){const p=rows[0],unlocked=parseJson(p.unlocked_badges,[]),badge=unlocked.includes(p.equipped_badge_id)?(BADGES[p.equipped_badge_id]||""):"";
   await sql(env,"INSERT INTO public.leaderboard_scores(user_id,player_name,avatar_id,badge_title,mode_label,score,wave) VALUES($1,$2,$3,$4,$5,$6,$7)",[id,p.display_name||"Guardián",p.avatar_id||"elf",badge,mode.slice(0,60),Math.floor(score),Math.floor(wave)]);
  }
 }
 return getLeaderboards(env,id);
}

async function handle(req,env) {
 const origin=req.headers.get("origin")||"",url=new URL(req.url);
 if(req.method==="OPTIONS"){
  if(!ORIGINS.has(origin))return new Response(null,{status:403});
  return new Response(null,{status:204,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,PUT,OPTIONS","access-control-allow-headers":"Authorization,Content-Type","access-control-max-age":"86400","vary":"Origin"}});
 }
 if(origin&&!ORIGINS.has(origin))return response({error:"Origen no permitido."},403,"");
 try{
  if(req.method==="GET"&&url.pathname==="/reset")return passwordResetPage();
  if(req.method==="POST"&&url.pathname==="/api/auth/forgot-password"){const result=await forgotPasswordUser(env,await readBody(req),url.origin);return response(result.data,result.status,origin);}
  if(req.method==="POST"&&url.pathname==="/api/auth/reset-password"){const result=await resetPasswordUser(env,await readBody(req));return response(result.data,result.status,origin);}
  if(req.method==="GET"&&url.pathname==="/health"){await sql(env,"SELECT 1 AS ok");return response({ok:true,service:"cookie-defense-api"},200,origin);}
  if(req.method==="POST"&&url.pathname==="/api/auth/register"){const r=await registerUser(env,await readBody(req));return response(r.data,r.status,origin);}
  if(req.method==="POST"&&url.pathname==="/api/auth/login"){const r=await loginUser(env,await readBody(req));return response(r.data,r.status,origin);}
  if(req.method==="POST"&&url.pathname==="/api/auth/firebase"){
   const user=await authenticateRequest(req,env);
   if(!user||user.kind!=="firebase")return response({error:"No se pudo validar la sesión."},401,origin);
   return response({profile:await getFullProfile(env,user.userId),username:user.username},200,origin);
  }
  if(req.method==="POST"&&url.pathname==="/api/auth/logout")return response({ok:true},200,origin);
  if(req.method==="GET"&&url.pathname==="/api/account/settings"){const user=await authenticateRequest(req,env);if(!user)return response({error:"Debes iniciar sesión para continuar."},401,origin);return response({settings:await getAccountSettings(env,user.userId)},200,origin);}
  if(req.method==="PUT"&&url.pathname==="/api/account/settings"){const user=await authenticateRequest(req,env);if(!user)return response({error:"Debes iniciar sesión para continuar."},401,origin);const result=await updateAccountSettings(env,user.userId,await readBody(req));return response(result.data,result.status,origin);}
  if(req.method==="POST"&&url.pathname==="/api/auth/password"){const user=await authenticateRequest(req,env);if(!user)return response({error:"Debes iniciar sesión para continuar."},401,origin);const result=await changeAccountPassword(env,user,await readBody(req));return response(result.data,result.status,origin);}
  if(req.method==="GET"&&url.pathname==="/api/profile"){
   const user=await authenticateRequest(req,env);if(!user)return response({error:"Debes iniciar sesión para continuar."},401,origin);
   return response({profile:await getFullProfile(env,user.userId)},200,origin);
  }
  if(req.method==="PUT"&&url.pathname==="/api/profile"){
   const user=await authenticateRequest(req,env);if(!user)return response({error:"Debes iniciar sesión para continuar."},401,origin);
   const b=await readBody(req);if(!validProfile(b.profile))return response({error:"Datos de perfil inválidos."},400,origin);
   await saveFullProfile(env,user.userId,b.profile);return response({profile:await getFullProfile(env,user.userId)},200,origin);
  }
  if(req.method==="GET"&&url.pathname==="/api/leaderboard")return response(await getLeaderboards(env),200,origin);
  if(req.method==="POST"&&url.pathname==="/api/leaderboard"){
   const user=await authenticateRequest(req,env);if(!user)return response({error:"Debes iniciar sesión para continuar."},401,origin);
   const result=await recordScore(env,user.userId,await readBody(req));
   return result?response(result,200,origin):response({error:"Datos de puntuación inválidos."},400,origin);
  }
  return response({error:"Ruta no encontrada."},404,origin);
 }catch(error){
  if(error?.message==="PAYLOAD_TOO_LARGE")return response({error:"La solicitud es demasiado grande."},413,origin);
  if(error?.message==="INVALID_JSON")return response({error:"Solicitud JSON inválida."},400,origin);
  console.error("Cookie Defense API error:",error?.name||"Error",error?.message||"Unknown error");
  return response({error:"Error interno del servicio. Inténtalo de nuevo."},500,origin);
 }
}
export default {fetch:handle};
