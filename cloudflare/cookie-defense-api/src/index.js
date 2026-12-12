import { Buffer } from "node:buffer";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const ORIGINS = new Set(["https://canaltelegram666-afk.github.io","http://localhost:5173","http://127.0.0.1:5173"]);
const AVATARS = ["elf","santa","reindeer","snowman","gingerbread","penguin","tree","grinch"];
const DAILY = [
 {id:"daily_trap_mice",title:"Cazador de Ratones",description:"Elimina 50 ratones o roedores usando Trampas de Ratones.",target:50,progress:0,metric:"trap_mice",completed:false},
 {id:"daily_no_cookies",title:"Guardia Pura",description:"Sobrevive 120 segundos acumulados sin activar galletas sagradas.",target:120,progress:0,metric:"no_cookie_seconds",completed:false},
 {id:"daily_forest_score",title:"Guardián del Bosque",description:"Consigue 10,000 puntos totales en el Bosque Encantado.",target:10000,progress:0,metric:"forest_score",completed:false}
];
const GLOBAL_SEED = [];
const WEEKLY_SEED = [];
const BADGES = {first_blood:"Primer Guardián",untouchable:"Taller Intocable",star_collector:"Coleccionista Estelar",combo_master:"Maestro de Sinergias",ninja_raider:"Asaltante Ninja",cookie_baker:"Maestro Galletero",streak_hero:"Fiel al Polo",daily_champion:"Retador del Grinch"};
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
function activeSessionSecret(env) { return env.SESSION_SECRET_V2 || env.SESSION_SECRET; }
async function createLocalToken(user,env) {
 const p={userId:Number(user.id),uid:String(user.uid),displayName:String(user.display_name),exp:Date.now()+SESSION_MS};
 const encoded=b64url(enc.encode(JSON.stringify(p)));
 return "local."+encoded+"."+await hmac(encoded,activeSessionSecret(env));
}
async function verifyLocalToken(token,env) {
 const parts=String(token||"").split("."); if(parts.length!==3||parts[0]!=="local")return null;
 try {
  if(!safeEqual(await hmac(parts[1],activeSessionSecret(env)),parts[2]))return null;
  const p=JSON.parse(dec.decode(fromB64url(parts[1])));
  return Number.isInteger(p.userId)&&p.userId>0&&p.uid&&Number.isFinite(p.exp)&&p.exp>Date.now()?p:null;
 } catch{return null;}
}
async function authenticateRequest(req,env) {
 const m=(req.headers.get("authorization")||"").match(/^Bearer\s+(.+)$/i);if(!m)return null;
 const payload=await verifyLocalToken(m[1].trim(),env);
 return payload?{userId:payload.userId,uid:payload.uid,displayName:payload.displayName,kind:"local"}:null;
}

async function registerUser(env,b) {
 const username=typeof b.username==="string"?b.username.trim():"",password=typeof b.password==="string"?b.password:"";
 if(!/^[a-zA-Z0-9_-]{3,24}$/.test(username))return{status:400,data:{error:"El usuario debe tener entre 3 y 24 caracteres (letras, números, _ o -)."}};
 if(password.length<8||password.length>128)return{status:400,data:{error:"La contraseña debe tener entre 8 y 128 caracteres."}};
 const normalized=username.toLowerCase();
 const exists=await sql(env,"SELECT id FROM public.users WHERE username=$1 LIMIT 1",[normalized]);
 if(exists.length)return{status:409,data:{error:"Ese nombre de usuario ya está registrado."}};
 const recoveryCode=randomBytes(24).toString("hex").toUpperCase();
 const recoveryHash=createHash("sha256").update(recoveryCode.toLowerCase()).digest("hex");
 const q="WITH created AS (INSERT INTO public.users(uid,username,display_name,password_hash) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id,uid,username,display_name), recovery AS (INSERT INTO public.password_recovery_codes(user_id,code_hash) SELECT id,$5 FROM created RETURNING user_id) SELECT c.id,c.uid,c.username,c.display_name FROM created c JOIN recovery r ON r.user_id=c.id";
 const rows=await sql(env,q,["local:"+normalized,normalized,username,hashPassword(password),recoveryHash]);
 if(!rows.length)return{status:409,data:{error:"Ese nombre de usuario ya está registrado."}};
 try{await ensureProfileRow(env,Number(rows[0].id));}catch(error){await sql(env,"DELETE FROM public.users WHERE id=$1",[Number(rows[0].id)]);throw error;}
 return{status:201,data:{token:await createLocalToken(rows[0],env),profile:await getFullProfile(env,Number(rows[0].id)),username:rows[0].username,recoveryCode}};
}
async function loginUser(env,b) {
 const identifier=typeof b.identifier==="string"?b.identifier.trim().toLowerCase():typeof b.username==="string"?b.username.trim().toLowerCase():"",password=typeof b.password==="string"?b.password:"";
 if(!identifier||!password)return{status:401,data:{error:"Usuario o contraseña incorrectos."}};
 const rows=await sql(env,"SELECT id,uid,username,display_name,password_hash FROM public.users WHERE username=$1 LIMIT 1",[identifier]),user=rows[0];
 if(!user||!user.password_hash||!verifyPassword(password,user.password_hash))return{status:401,data:{error:"Usuario o contraseña incorrectos."}};
 await ensureProfileRow(env,Number(user.id));
 return{status:200,data:{token:await createLocalToken(user,env),profile:await getFullProfile(env,Number(user.id)),username:user.username}};
}

function normalizeRecoveryCode(value){return String(value||"").replace(/[\s-]/g,"").toLowerCase();}
async function recoverPasswordUser(env,b){
 const username=typeof b.username==="string"?b.username.trim().toLowerCase():"";
 const recoveryCode=normalizeRecoveryCode(b.recoveryCode),newPassword=typeof b.newPassword==="string"?b.newPassword:"";
 if(!/^[a-z0-9_-]{3,24}$/.test(username)||!/^[a-f0-9]{48}$/.test(recoveryCode)||newPassword.length<8||newPassword.length>128)return{status:400,data:{ok:false,error:"invalid_recovery_details"}};
 const found=await sql(env,"SELECT u.id,r.code_hash,r.locked_until FROM public.users u JOIN public.password_recovery_codes r ON r.user_id=u.id WHERE u.username=$1 LIMIT 1",[username]);
 const row=found[0],invalid={status:400,data:{ok:false,error:"invalid_recovery_details"}};
 if(!row)return invalid;
 if(row.locked_until&&Date.parse(row.locked_until)>Date.now())return invalid;
 const codeHash=createHash("sha256").update(recoveryCode).digest("hex");
 if(!safeEqual(row.code_hash,codeHash)){
  await sql(env,"UPDATE public.password_recovery_codes SET failed_attempts=failed_attempts+1,locked_until=CASE WHEN failed_attempts+1>=5 THEN NOW()+INTERVAL '15 minutes' ELSE locked_until END,updated_at=NOW() WHERE user_id=$1 AND (locked_until IS NULL OR locked_until<=NOW())",[Number(row.id)]);
  return invalid;
 }
 const nextRecoveryCode=randomBytes(24).toString("hex").toUpperCase(),nextHash=createHash("sha256").update(nextRecoveryCode.toLowerCase()).digest("hex"),passwordHash=hashPassword(newPassword);
 const rows=await sql(env,"WITH consumed AS (UPDATE public.password_recovery_codes SET code_hash=$4,failed_attempts=0,locked_until=NULL,created_at=NOW(),updated_at=NOW() WHERE user_id=$1 AND code_hash=$2 AND (locked_until IS NULL OR locked_until<=NOW()) RETURNING user_id), changed AS (UPDATE public.users u SET password_hash=$3 FROM consumed c WHERE u.id=c.user_id RETURNING u.id) SELECT id FROM changed",[Number(row.id),codeHash,passwordHash,nextHash]);
 if(!rows.length)return invalid;
 return{status:200,data:{ok:true,recoveryCode:nextRecoveryCode}};
}

function boardRow(r,uid) {
 return{id:"db_"+r.id,playerName:r.player_name,avatarId:r.avatar_id||"elf",avatarDataUrl:r.avatar_data_url||"",badgeTitle:r.badge_title||"",modeLabel:r.mode_label,score:Number(r.score),wave:Number(r.wave),isPlayer:uid!==undefined&&Number(r.user_id)===Number(uid),rankFrame:r.equipped_rank_frame||"",dateLabel:new Date(r.created_at).toLocaleDateString("es-ES",{month:"short",day:"numeric"})};
}
function mergeSeed(live,seed){return[...live,...seed].sort((a,b)=>b.score-a.score).slice(0,10);}
async function getLeaderboards(env,uid) {
 const selectBest = "WITH ranked AS (SELECT s.id,s.user_id,s.player_name,s.avatar_id,u.avatar_data_url,s.badge_title,gp.equipped_rank_frame,s.mode_label,s.score,s.wave,s.created_at,ROW_NUMBER() OVER (PARTITION BY s.user_id ORDER BY s.score DESC,s.created_at DESC) AS player_rank FROM public.leaderboard_scores s JOIN public.users u ON u.id=s.user_id LEFT JOIN public.game_profiles gp ON gp.user_id=s.user_id";
 const g=await sql(env,selectBest+" ) SELECT id,user_id,player_name,avatar_id,avatar_data_url,badge_title,equipped_rank_frame,mode_label,score,wave,created_at FROM ranked WHERE player_rank=1 ORDER BY score DESC,created_at ASC LIMIT 10");
 const w=await sql(env,selectBest+" WHERE s.created_at >= $1) SELECT id,user_id,player_name,avatar_id,avatar_data_url,badge_title,equipped_rank_frame,mode_label,score,wave,created_at FROM ranked WHERE player_rank=1 ORDER BY score DESC,created_at ASC LIMIT 10",[startOfUtcWeek()]);
 return{global:mergeSeed(g.map(r=>boardRow(r,uid)),GLOBAL_SEED),weekly:mergeSeed(w.map(r=>boardRow(r,uid)),WEEKLY_SEED)};
}
function validAvatarDataUrl(value) {
 return value === undefined || value === null || value === "" ||
  (typeof value === "string" && value.length <= 200000 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value));
}
async function getAccountSettings(env,id) {
 const rows=await sql(env,"SELECT u.username,u.display_name,u.avatar_data_url,u.password_hash,g.avatar_id,g.unlocked_rank_frames,g.equipped_rank_frame FROM public.users u JOIN public.game_profiles g ON g.user_id=u.id WHERE u.id=$1 LIMIT 1",[id]);
 if(!rows.length)throw new Error("Usuario no encontrado");
 const r=rows[0];
 return {username:r.username,displayName:r.display_name,avatarId:r.avatar_id||"elf",avatarDataUrl:r.avatar_data_url||"",unlockedRankFrames:parseJson(r.unlocked_rank_frames,[]),equippedRankFrame:r.equipped_rank_frame||"",hasPassword:!!r.password_hash};
}
async function updateAccountSettings(env,id,b) {
 const displayName=String(b.displayName||"").trim().slice(0,24);
 const avatarId=String(b.avatarId||"elf");
 const avatarDataUrl=b.avatarDataUrl===undefined?null:b.avatarDataUrl;
 if(displayName.length<2||displayName.length>24||!AVATARS.includes(avatarId)||!validAvatarDataUrl(avatarDataUrl)) {
  return {status:400,data:{error:"Datos de perfil no válidos."}};
 }
 const current=await sql(env,"SELECT unlocked_rank_frames,equipped_rank_frame FROM public.game_profiles WHERE user_id=$1 LIMIT 1",[id]);
 const unlocked=parseJson(current[0]?.unlocked_rank_frames,[]);
 const equipped=b.equippedRankFrame===undefined?(current[0]?.equipped_rank_frame||""):String(b.equippedRankFrame);
 if(!["","gold","silver","bronze"].includes(equipped)||(equipped&&!unlocked.includes(equipped)))return {status:403,data:{error:"Ese marco todavía está bloqueado."}};
 await sql(env,"UPDATE public.users SET display_name=$2,avatar_data_url=COALESCE($3,avatar_data_url) WHERE id=$1",[id,displayName,avatarDataUrl]);
 await sql(env,"UPDATE public.game_profiles SET avatar_id=$2,equipped_rank_frame=$3,updated_at=NOW() WHERE user_id=$1",[id,avatarId,equipped]);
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
 } else {
  return {status:401,data:{error:"No se pudo verificar la cuenta."}};
 }
 await sql(env,"UPDATE public.users SET password_hash=$2 WHERE id=$1",[user.userId,hashPassword(newPassword)]);
 return {status:200,data:{ok:true}};
}
async function ensureProfileRow(env,id) {
 const existing=await sql(env,"SELECT * FROM public.game_profiles WHERE user_id=$1 LIMIT 1",[id]);
 if(existing.length)return existing[0];
 const values=[id,JSON.stringify({speed:0,damage:0,economy:0,magic:0}),JSON.stringify(["cookie_rainbow","cookie_giant"]),JSON.stringify(["classic"]),JSON.stringify([]),JSON.stringify([]),JSON.stringify([]),JSON.stringify(DAILY),todayKey()];
 const inserted=await sql(env,"INSERT INTO public.game_profiles(user_id,skill_ranks,unlocked_cookies,unlocked_elf_skins,unlocked_enemy_cosmetics,enabled_enemy_cosmetics,advent_claimed_days,daily_challenges,last_daily_reset) VALUES($1,$2::jsonb,$3::jsonb,$4::jsonb,$5::jsonb,$6::jsonb,$7::jsonb,$8::jsonb,$9) ON CONFLICT(user_id) DO NOTHING RETURNING *",values);
 if(inserted.length)return inserted[0];
 const fallback=await sql(env,"SELECT * FROM public.game_profiles WHERE user_id=$1 LIMIT 1",[id]);
 if(!fallback.length)throw new Error("No se pudo crear el perfil del jugador.");
 return fallback[0];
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
  unlockedBadges:parseJson(r.unlocked_badges,[]),equippedBadgeId:r.equipped_badge_id||"",unlockedRankFrames:parseJson(r.unlocked_rank_frames,[]),equippedRankFrame:r.equipped_rank_frame||"",dailyGrinchCompletedDate:r.daily_grinch_completed_date||"",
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
 (p.unlockedRankFrames===undefined||Array.isArray(p.unlockedRankFrames))&&
 (p.equippedRankFrame===undefined||["","gold","silver","bronze"].includes(p.equippedRankFrame))&&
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
 "unlocked_badges=$27::jsonb,equipped_badge_id=$28,daily_grinch_completed_date=$29,counterattack_wins=$30,total_matches_played=$31,unlocked_rank_frames=$32::jsonb,equipped_rank_frame=$33,updated_at=NOW() WHERE user_id=$1";
 await sql(env,q,[id,avatar,p.chocolateCoins,p.xp,p.totalPoints,p.highestCampaignLevel,JSON.stringify(p.levelStars||{}),JSON.stringify(p.claimedWorldChests||[]),
 !!p.infiniteUnlocked,JSON.stringify(p.skillRanks),JSON.stringify(p.unlockedCookies),p.equippedLegendaryId,JSON.stringify(p.unlockedElfSkins),
 p.equippedElfSkin,JSON.stringify(p.unlockedEnemyCosmetics||[]),JSON.stringify(p.enabledEnemyCosmetics||[]),p.unopenedGifts,p.nextGiftThreshold,
 p.doubleDamageCharges,JSON.stringify(p.adventClaimedDays),JSON.stringify(p.dailyChallenges),!!p.dailyMysteryClaimed,p.lastDailyReset,
 Math.max(1,Math.floor(p.dailyStreak||1)),p.lastStreakDate||todayKey(),!!p.streakClaimedToday,JSON.stringify(unlocked),
 unlocked.includes(badgeId)?badgeId:"",p.dailyGrinchCompletedDate||"",p.counterattackWins||0,p.totalMatchesPlayed||0,JSON.stringify(Array.isArray(p.unlockedRankFrames)?p.unlockedRankFrames:[]),Array.isArray(p.unlockedRankFrames)&&p.unlockedRankFrames.includes(p.equippedRankFrame)?p.equippedRankFrame:""]);
}
async function awardTopThreeRankFrames(env) {
 const top=await sql(env,"WITH best AS (SELECT user_id,MAX(score) AS best_score FROM public.leaderboard_scores GROUP BY user_id), ranked AS (SELECT user_id,row_number() OVER (ORDER BY best_score DESC,user_id ASC) AS place FROM best) SELECT user_id,place FROM ranked WHERE place<=3 ORDER BY place");
 const frames=["gold","silver","bronze"];
 for(const row of top){
  const frame=frames[Number(row.place)-1];
  await sql(env,"UPDATE public.game_profiles SET unlocked_rank_frames=CASE WHEN unlocked_rank_frames ? $2 THEN unlocked_rank_frames ELSE unlocked_rank_frames || to_jsonb($2::text) END,equipped_rank_frame=CASE WHEN COALESCE(equipped_rank_frame,'')='' THEN $2 ELSE equipped_rank_frame END,updated_at=NOW() WHERE user_id=$1",[Number(row.user_id),frame]);
 }
}
async function getMatchHistory(env,id) {
 const rows=await sql(env,"SELECT id,mode_label,score,wave,created_at FROM public.leaderboard_scores WHERE user_id=$1 ORDER BY created_at DESC LIMIT 25",[id]);
 return rows.map(r=>({id:String(r.id),modeLabel:r.mode_label,score:Number(r.score),wave:Number(r.wave),playedAt:r.created_at}));
}
async function recordScore(env,id,b) {
 const mode=typeof b.modeLabel==="string"?b.modeLabel:"",score=b.score,wave=b.wave;
 if(!mode||typeof score!=="number"||!Number.isFinite(score)||typeof wave!=="number"||!Number.isFinite(wave)||score<0||wave<1)return null;
 if(score>0){
  const rows=await sql(env,"SELECT u.display_name,g.avatar_id,g.equipped_badge_id,g.unlocked_badges FROM public.users u JOIN public.game_profiles g ON g.user_id=u.id WHERE u.id=$1 LIMIT 1",[id]);
  if(rows.length){const p=rows[0],unlocked=parseJson(p.unlocked_badges,[]),badge=unlocked.includes(p.equipped_badge_id)?(BADGES[p.equipped_badge_id]||""):"";
   await sql(env,"INSERT INTO public.leaderboard_scores(user_id,player_name,avatar_id,badge_title,mode_label,score,wave) VALUES($1,$2,$3,$4,$5,$6,$7)",[id,p.display_name||"Guardián",p.avatar_id||"elf",badge,mode.slice(0,60),Math.floor(score),Math.floor(wave)]);
   await awardTopThreeRankFrames(env);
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
  if(req.method==="POST"&&url.pathname==="/api/auth/recover-password"){const result=await recoverPasswordUser(env,await readBody(req));return response(result.data,result.status,origin);}
  if(req.method==="GET"&&url.pathname==="/health"){await sql(env,"SELECT 1 AS ok");return response({ok:true,service:"cookie-defense-api"},200,origin);}
  if(req.method==="POST"&&url.pathname==="/api/auth/register"){const r=await registerUser(env,await readBody(req));return response(r.data,r.status,origin);}
  if(req.method==="POST"&&url.pathname==="/api/auth/login"){const r=await loginUser(env,await readBody(req));return response(r.data,r.status,origin);}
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
  if(req.method==="GET"&&url.pathname==="/api/matches"){const user=await authenticateRequest(req,env);if(!user)return response({error:"Debes iniciar sesión para continuar."},401,origin);return response({matches:await getMatchHistory(env,user.userId)},200,origin);}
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