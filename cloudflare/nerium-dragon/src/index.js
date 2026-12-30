import {arena,publish,tick} from './arena.js'
import { neon } from '@neondatabase/serverless'
const RPCS=new Set(["register_telegram_user","do_checkin","do_gift","do_action","do_minigame_score","do_wheel_spin"]);
const TABLES=new Set(["pet_users","pet_total","pet_minigame_best"]);
function sql(env) {
 return {
  query: async (query, params = []) => {
   const usesDragon = /\b(?:community\.)?(?:dragon_[a-z0-9_]+|record_dragon_duel)\b/i.test(query);
   const dedicatedDragon = Boolean(env.DRAGON_DATABASE_URL);
   const connectionString = usesDragon && dedicatedDragon ? env.DRAGON_DATABASE_URL : env.DATABASE_URL;
   if (!connectionString) throw new Error("DATABASE_URL is not configured");
   const routedQuery = usesDragon && dedicatedDragon
    ? query.replace(/\bcommunity\.(?=(?:dragon_[a-z0-9_]+|record_dragon_duel)\b)/gi, "dragon.")
    : query;
   const client = neon(connectionString);
   return client.query(routedQuery, params);
  }
 };
}
function ident(v){if(!/^[a-z_][a-z0-9_]*$/i.test(String(v)))throw new Error("Invalid SQL identifier");return '"'+v+'"'}
async function rpc(env,fn,params={}){if(!RPCS.has(fn))throw new Error("RPC not allowed");const e=Object.entries(params),v=e.map(([,x])=>x),m=v.map((_,i)=>"$"+(i+1)).join(",");const r=await sql(env).query("SELECT community."+ident(fn)+"("+m+") AS result",v);return r[0]?.result??null}
async function get(env,path){const [table,q=""]=String(path).split("?");if(!TABLES.has(table))throw new Error("Table not allowed");const p=new URLSearchParams(q),v=[],where=[];for(const [k,raw] of p){if(["select","order","limit","offset"].includes(k))continue;const c=ident(k);if(raw.startsWith("eq.")){v.push(raw.slice(3));where.push(c+" = $"+v.length)}else if(raw.startsWith("gt.")){v.push(raw.slice(3));where.push(c+" > $"+v.length)}else throw new Error("Unsupported filter")}const sel=p.get("select")||"*",cols=sel==="*"?"*":sel.split(",").map(x=>ident(x.trim())).join(",");const order=p.get("order"),orderSql=order?" ORDER BY "+order.split(",").map(x=>{const [c,d]=x.split(".");return ident(c)+(d?.toLowerCase()==="desc"?" DESC":" ASC")}).join(","):"";const limit=p.get("limit"),limitSql=limit?" LIMIT "+Math.max(0,Math.min(5000,Number(limit)||0)):"",offset=p.get("offset"),offsetSql=offset?" OFFSET "+Math.max(0,Math.min(100000,Number(offset)||0)):"";return sql(env).query("SELECT "+cols+' FROM community."'+table+'"'+(where.length?" WHERE "+where.join(" AND "):"")+orderSql+limitSql+offsetSql,v)}
async function countPoints(env,points){const r=await sql(env).query("SELECT count(*)::int AS count FROM community.pet_users WHERE points > $1",[points]);return Number(r[0]?.count||0)}
async function hmac(k,m){const key=await crypto.subtle.importKey("raw",k,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(m)))}
const hex=b=>[...b].map(x=>x.toString(16).padStart(2,"0")).join("");
function equal(a,b){if(!/^[0-9a-f]{64}$/i.test(a)||!/^[0-9a-f]{64}$/i.test(b))return false;let d=0;for(let i=0;i<64;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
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
  const valid=payload?.iss==="nerium-account"&&payload?.account===true&&payload?.game===expectedGame&&Number.isSafeInteger(id)&&id<0;
  if(!valid||Number(payload.exp)<=Math.floor(Date.now()/1000))return null;
  return {...payload.user,id,is_guest:false,is_account:true,account_game:expectedGame};
 }catch{return null;}
}
async function resolveUser(body,secret,expectedGame){
 const webUser=await verifyWebSession(body?.webSession,secret,expectedGame);
 if(webUser?.id)return {user:webUser,guest:false,account:true};
 return null;
}
function json(data,status=200){if(status===409)console.warn("[NERIUM API] conflict",JSON.stringify({error:String(data?.error||"unknown")}));return Response.json(data,{status,headers:{"cache-control":"no-store","access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"Content-Type, Authorization"}})}
function options(){return new Response(null,{status:204,headers:{"access-control-allow-origin":"*","access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"Content-Type, Authorization"}})}
function accountTable(game) {
  if (game === "flor") return "community.flor_accounts";
  if (game === "dragon") return "dragon.dragon_accounts";
  throw new Error("game_not_supported");
}
function accountAvatarValid(value) {
  if (value === "" || value == null) return true;
  return typeof value === "string" && value.length <= 200000 && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}
function accountAvatarIdValid(value) { return ["dragon","phoenix","knight","mage","wolf","crown","blade","shield"].includes(value); }
function accountBase64Url(bytes) { let binary=""; for(const byte of bytes)binary+=String.fromCharCode(byte); return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""); }
async function accountPasswordDigest(password,salt,iterations=100000) {
 if(!Number.isInteger(iterations)||iterations<10000||iterations>100000)throw new Error("Unsupported password hash iteration count");
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);
 const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:base64UrlToBytes(salt),iterations,hash:"SHA-256"},key,256);
 return hex(new Uint8Array(bits));
}
async function accountMakePasswordHash(password) { const salt=accountBase64Url(crypto.getRandomValues(new Uint8Array(16))); return "pbkdf2$100000$"+salt+"$"+await accountPasswordDigest(password,salt,100000); }
async function accountVerifyPassword(password,stored) {
 const parts=String(stored||"").split("$");
 if(parts.length!==4||parts[0]!=="pbkdf2"||parts[1]!=="100000"||!/^[A-Za-z0-9_-]{20,30}$/.test(parts[2])||!/^[a-f0-9]{64}$/i.test(parts[3]))return false;
 try{return equal(await accountPasswordDigest(password,parts[2],100000),parts[3]);}catch{return false;}
}
async function signGameAccountSession(row,game,env) {
 const payload={iss:"nerium-account",exp:Math.floor(Date.now()/1000)+7*24*60*60,account:true,game,user:{id:Number(row.game_user_id),username:row.username,first_name:row.display_name,last_name:"",photo_url:"",avatar_id:row.avatar_id}};
 const encoded=accountBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
 return encoded+"."+hex(await hmac(new TextEncoder().encode(env.ACCOUNT_SESSION_SECRET),encoded));
}
async function accountRows(env,game,id) { return sql(env).query("SELECT id,game_user_id,username,display_name,password_hash,avatar_id,avatar_data_url,unlocked_rank_frames,equipped_rank_frame FROM "+accountTable(game)+" WHERE game_user_id=$1 LIMIT 1",[id]); }
function publicAccount(row) { return {username:row.username,displayName:row.display_name,avatarId:row.avatar_id||"dragon",avatarDataUrl:row.avatar_data_url||"",unlockedRankFrames:Array.isArray(row.unlocked_rank_frames)?row.unlocked_rank_frames:[],equippedRankFrame:row.equipped_rank_frame||""}; }
async function accountRegister(env,game,body) {
 const username=String(body.username||"").trim().toLowerCase(),password=String(body.password||""),displayName=String(body.displayName||username).trim().slice(0,24),avatarId=accountAvatarIdValid(body.avatarId)?body.avatarId:"dragon",avatarDataUrl=body.avatarDataUrl||"";
 if(!/^[a-z0-9_-]{3,24}$/.test(username))return json({ok:false,error:"invalid_username"},400);
 if(password.length<8||password.length>128)return json({ok:false,error:"invalid_password"},400);
 if(displayName.length<2||displayName.length>24)return json({ok:false,error:"invalid_display_name"},400);
 if(!accountAvatarValid(avatarDataUrl))return json({ok:false,error:"invalid_avatar"},400);
 const recoveryCode=accountNewRecoveryCode(),recoveryHash=await accountTokenHash(recoveryCode.toLowerCase()),passwordHash=await accountMakePasswordHash(password);
 const rows=await sql(env).query("WITH created AS (INSERT INTO "+accountTable(game)+" (username,display_name,password_hash,avatar_id,avatar_data_url) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (username) DO NOTHING RETURNING id,game_user_id,username,display_name,password_hash,avatar_id,avatar_data_url), recovery AS (INSERT INTO "+recoveryTable(game)+" (account_id,code_hash) SELECT id,$6 FROM created RETURNING account_id) SELECT c.* FROM created c JOIN recovery r ON r.account_id=c.id",[username,displayName,passwordHash,avatarId,avatarDataUrl,recoveryHash]);
 if(!rows.length)return json({ok:false,error:"username_taken"},409);
 const row=rows[0],id=Number(row.game_user_id);
 if(!Number.isSafeInteger(id)||id>=0){
  await sql(env).query("DELETE FROM "+accountTable(game)+" WHERE id=$1",[row.id]);
  throw new Error("Invalid game_user_id generated for account");
 }
 try{if(game==="flor")await rpc(env,"flor_register_user",{p_telegram_id:id,p_username:null,p_first_name:displayName,p_last_name:"",p_photo_url:""});}
 catch(error){await sql(env).query("DELETE FROM "+accountTable(game)+" WHERE id=$1",[row.id]);throw error;}
 const session=await signGameAccountSession(row,game,env);
 return json({ok:true,session,recoveryCode,user:{id,username,first_name:displayName,last_name:"",photo_url:avatarDataUrl,is_account:true,avatar_id:avatarId,avatar_data_url:avatarDataUrl}},201);
}
async function accountLogin(env,game,body) {
 const username=String(body.identifier||body.username||"").trim().toLowerCase(),password=String(body.password||"");
 if(!username||!password)return json({ok:false,error:"invalid_credentials"},401);
 const rows=await sql(env).query("SELECT id,game_user_id,username,display_name,password_hash,avatar_id,avatar_data_url FROM "+accountTable(game)+" WHERE username=$1 LIMIT 1",[username]),row=rows[0];
 if(!row||!await accountVerifyPassword(password,row.password_hash))return json({ok:false,error:"invalid_credentials"},401);
 await sql(env).query("UPDATE "+accountTable(game)+" SET last_login_at=now() WHERE id=$1",[row.id]);
 const session=await signGameAccountSession(row,game,env);
 return json({ok:true,session,user:{id:Number(row.game_user_id),username:row.username,first_name:row.display_name,last_name:"",photo_url:row.avatar_data_url||"",is_account:true,avatar_id:row.avatar_id,avatar_data_url:row.avatar_data_url||""}});
}
function recoveryTable(game) {
 if(game==="flor")return "community.flor_recovery_codes";
 if(game==="dragon")return "dragon.dragon_recovery_codes";
 throw new Error("game_not_supported");
}
function accountNewRecoveryCode(){return hex(crypto.getRandomValues(new Uint8Array(24))).toUpperCase();}
function accountNormalizeRecoveryCode(value){return String(value||"").replace(/[\s-]/g,"").toLowerCase();}
async function accountTokenHash(token){return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))));}
async function accountRecoverPassword(env,game,body){
 const username=String(body.username||"").trim().toLowerCase(),recoveryCode=accountNormalizeRecoveryCode(body.recoveryCode),newPassword=String(body.newPassword||"");
 const invalid=()=>json({ok:false,error:"invalid_recovery_details"},400);
 if(!/^[a-z0-9_-]{3,24}$/.test(username)||!/^[a-f0-9]{48}$/.test(recoveryCode)||newPassword.length<8||newPassword.length>128)return invalid();
 const found=await sql(env).query("SELECT a.id,r.code_hash,r.locked_until FROM "+accountTable(game)+" a JOIN "+recoveryTable(game)+" r ON r.account_id=a.id WHERE a.username=$1 LIMIT 1",[username]),row=found[0];
 if(!row)return invalid();
 if(row.locked_until&&Date.parse(row.locked_until)>Date.now())return invalid();
 const codeHash=await accountTokenHash(recoveryCode);
 if(!equal(row.code_hash,codeHash)){
  await sql(env).query("UPDATE "+recoveryTable(game)+" SET failed_attempts=failed_attempts+1,locked_until=CASE WHEN failed_attempts+1>=5 THEN now()+interval '15 minutes' ELSE locked_until END,updated_at=now() WHERE account_id=$1 AND (locked_until IS NULL OR locked_until<=now())",[Number(row.id)]);
  return invalid();
 }
 const nextRecoveryCode=accountNewRecoveryCode(),nextHash=await accountTokenHash(nextRecoveryCode.toLowerCase()),passwordHash=await accountMakePasswordHash(newPassword);
 const rows=await sql(env).query("WITH consumed AS (UPDATE "+recoveryTable(game)+" SET code_hash=$4,failed_attempts=0,locked_until=NULL,created_at=now(),updated_at=now() WHERE account_id=$1 AND code_hash=$2 AND (locked_until IS NULL OR locked_until<=now()) RETURNING account_id), changed AS (UPDATE "+accountTable(game)+" a SET password_hash=$3,updated_at=now() FROM consumed c WHERE a.id=c.account_id RETURNING a.id) SELECT id FROM changed",[Number(row.id),codeHash,passwordHash,nextHash]);
 if(!rows.length)return invalid();
 return json({ok:true,recoveryCode:nextRecoveryCode});
}

async function accountApi(request,env,game) {
 if(request.method==="OPTIONS")return options();
 if(request.method!=="POST")return json({ok:false,error:"method_not_allowed"},405);
 try{
  const body=await request.json();if(body.game!==game)return json({ok:false,error:"game_not_supported"},400);
  if(game==="flor"&&!["recoverPassword","register","login","profile","update","password"].includes(body.action))return json({ok:false,error:"maintenance_mode",message:"Flor de la Muerte está en mantenimiento."},503);
  if(body.action==="recoverPassword")return await accountRecoverPassword(env,game,body);
  if(body.action==="register")return await accountRegister(env,game,body);
  if(body.action==="login")return await accountLogin(env,game,body);
  const auth=await resolveUser(body,env.ACCOUNT_SESSION_SECRET,game);
  if(!auth||auth.account!==true)return json({ok:false,error:"account_session_required"},401);
  const id=Number(auth.user.id),rows=await accountRows(env,game,id),row=rows[0];if(!row)return json({ok:false,error:"account_not_found"},404);
  if(body.action==="profile")return json({ok:true,user:publicAccount(row)});
  if(body.action==="update"){
   const displayName=String(body.displayName===undefined?row.display_name:body.displayName).trim().slice(0,24),avatarId=body.avatarId===undefined?row.avatar_id:body.avatarId,avatarDataUrl=body.avatarDataUrl===undefined?(row.avatar_data_url||""):(body.avatarDataUrl??"");
   const unlockedFrames=Array.isArray(row.unlocked_rank_frames)?row.unlocked_rank_frames:[];
   const equippedRankFrame=body.equippedRankFrame===undefined?(row.equipped_rank_frame||""):String(body.equippedRankFrame);
   if(displayName.length<2||displayName.length>24)return json({ok:false,error:"invalid_display_name"},400);
   if(!accountAvatarIdValid(avatarId))return json({ok:false,error:"invalid_avatar_id"},400);
   if(!accountAvatarValid(avatarDataUrl))return json({ok:false,error:"invalid_avatar"},400);
   if(!["","gold","silver","bronze"].includes(equippedRankFrame)|| (equippedRankFrame&&!unlockedFrames.includes(equippedRankFrame)))return json({ok:false,error:"rank_frame_locked"},403);
   const updated=await sql(env).query("UPDATE "+accountTable(game)+" SET display_name=$2,avatar_id=$3,avatar_data_url=$4,equipped_rank_frame=$5,updated_at=now() WHERE game_user_id=$1 RETURNING username,display_name,avatar_id,avatar_data_url,unlocked_rank_frames,equipped_rank_frame",[id,displayName,avatarId,avatarDataUrl,equippedRankFrame]);
   const gameTable=game==="flor"?"flor_users":"pet_users";
   await sql(env).query('UPDATE community."'+gameTable+'" SET first_name=$2 WHERE telegram_id=$1',[id,displayName]);
   return json({ok:true,user:publicAccount(updated[0])});
  }
  if(body.action==="delete"){
   const currentPassword=String(body.currentPassword||"");
   if(!currentPassword||!await accountVerifyPassword(currentPassword,row.password_hash))return json({ok:false,error:"current_password_incorrect"},401);
   const deleted=await sql(env).query("WITH removed_seen AS (DELETE FROM dragon.dragon_question_seen WHERE game_user_id=$1), removed_inbox AS (DELETE FROM dragon.dragon_inbox_items WHERE game_user_id=$1) DELETE FROM dragon.dragon_accounts WHERE game_user_id=$1 RETURNING game_user_id",[id]);
   if(!deleted.length)return json({ok:false,error:"account_not_found"},404);
   return json({ok:true,deleted:true});
  }
  if(body.action==="password"){
   const currentPassword=String(body.currentPassword||""),newPassword=String(body.newPassword||"");
   if(newPassword.length<8||newPassword.length>128)return json({ok:false,error:"invalid_password"},400);
   if(!await accountVerifyPassword(currentPassword,row.password_hash))return json({ok:false,error:"current_password_incorrect"},401);
   const nextHash=await accountMakePasswordHash(newPassword);
   await sql(env).query("UPDATE "+accountTable(game)+" SET password_hash=$2,updated_at=now() WHERE game_user_id=$1",[id,nextHash]);
   return json({ok:true});
  }
  return json({ok:false,error:"unknown_action"},400);
 }catch(error){console.error("[NERIUM ACCOUNT] "+game+" request failed",error?.message||"service error");return json({ok:false,error:"account_service_unavailable"},503);}
}
async function awardDragonRankRewards(env,cycleStartUtc,doubleRewards=false) {
 const rankedCte=dragonRankedCte(cycleStartUtc);
 const [globalRows,weeklyRows]=await Promise.all([
  sql(env).query(rankedCte+"SELECT game_user_id,ROW_NUMBER() OVER (ORDER BY points DESC,created_at ASC,id ASC) AS place FROM unique_accounts WHERE points>0 ORDER BY place"),
  sql(env).query(rankedCte+"SELECT game_user_id,ROW_NUMBER() OVER (ORDER BY weekly_points DESC,created_at ASC,id ASC) AS place FROM unique_accounts WHERE weekly_points>0 ORDER BY place")
 ]);
 for(const [rankingType,rows] of [["global",globalRows],["weekly",weeklyRows]]) {
  for(const row of rows) {
   const place=Number(row.place);
   let xp=place===1?1000:place===2?750:place===3?500:100;
   let spins=place===1?5:place===2?3:place===3?2:1;
   if(doubleRewards){xp*=2;spins*=2;}
   const title=rankingType==="global"?"Recompensa de clasificación global":"Recompensa de clasificación semanal";
   const body=place<=3?"Has terminado en el puesto "+place+". Reclama tu recompensa desde el Buzón.":"Has participado en la clasificación y tienes una recompensa disponible en el Buzón.";
   await sql(env).query(
    "INSERT INTO dragon.dragon_inbox_items(item_key,game_user_id,kind,title,body,reward_xp,metadata) VALUES ($1,$2,'reward',$3,$4,0,jsonb_build_object('source','ranking_reward','rankingType',$5::text,'cycleStartUtc',$6::text,'place',$7::int,'rewards',jsonb_build_array(jsonb_build_object('type','xp','amount',$8::int),jsonb_build_object('type','wheel_spins','amount',$9::int)))) ON CONFLICT(item_key,game_user_id) DO NOTHING",
    ["ranking-"+rankingType+":"+cycleStartUtc+":"+Number(row.game_user_id),Number(row.game_user_id),title,body,rankingType,cycleStartUtc,place,xp,spins]
   );
  }
 }
}
function dragonMilestoneCycleStartUtc(date=new Date()) {
 const base=Date.UTC(2026,11,28);
 const today=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate());
 const days=Math.floor((today-base)/86400000);
 const cycle=Math.max(0,Math.floor(days/14));
 return new Date(base+cycle*14*86400000).toISOString().slice(0,10);
}
const DRAGON_FORM_STAGES=[["stage-01-huevo","Huevo","stage-01-huevo.png"],["stage-02-huevo-fisurado","Huevo fisurado","stage-02-huevo-fisurado.png"],["stage-03-huevo-agrietado","Huevo agrietado","stage-03-huevo-agrietado.png"],["stage-04-eclosion","Eclosión","stage-04-eclosion.png"],["stage-05-nacimiento","Nacimiento","stage-05-nacimiento.png"],["stage-06-cria","Cría","stage-06-cria.png"],["stage-07-bebe","Bebé","stage-07-bebe.png"],["stage-08-bebe-alado","Bebé alado","stage-08-bebe-alado.png"],["stage-09-pequeno","Pequeño","stage-09-pequeno.png"],["stage-10-joven","Joven","stage-10-joven.png"],["stage-11-adulto","Adulto","stage-11-adulto.png"],["stage-12-legendario","Legendario","stage-12-legendario.png"]];
function dragonVisualFormIndex(totalGroupXp) {
 const total=Math.max(0,Number(totalGroupXp)||0);
 let level=Math.max(1,Math.floor(Math.sqrt(total/2000))+1);
 for(;2000*level*level<=total;)level++;
 for(;level>1&&2000*(level-1)*(level-1)>total;)level--;
 const lower=level<=1?0:2000*(level-1)*(level-1);
 const upper=2000*level*level;
 const current=Math.max(0,total-lower);
 const needed=Math.max(1,upper-lower);
 const progressPct=Math.min(2000,current/needed*2000);
 const stageIndex=level>=21?5:level>=16?4:level>=11?3:level>=6?2:1;
 const ranges=[[1,3],[4,6],[7,8],[9,10],[11,12]];
 const [start,end]=ranges[stageIndex-1];
 const levelStart=(stageIndex-1)*5+1;
 const withinLevel=Math.min(4,Math.max(0,Math.floor(level)-levelStart));
 const progress=Math.max(0,Math.min(1,progressPct/2000));
 const fraction=Math.max(0,Math.min(1,(withinLevel+progress)/5));
 return Math.max(1,Math.min(12,start+Math.round((end-start)*fraction)));
}
async function awardDragonForms(env,gameUserId) {
 const weekStartUtc=utcWeekStartKey();
 const rows=await sql(env).query(dragonRankedCte(weekStartUtc)+"SELECT COALESCE(SUM(points),0)::bigint AS total_group_xp FROM unique_accounts");
 const currentIndex=dragonVisualFormIndex(rows[0]?.total_group_xp||0);
 for(let i=0;i<currentIndex;i++){
  const [formId,label]=DRAGON_FORM_STAGES[i];
  await sql(env).query(
   "INSERT INTO dragon.dragon_inbox_items(item_key,game_user_id,kind,title,body,reward_xp,metadata) VALUES ($1,$2,'reward',$3,$4,0,jsonb_build_object('source','dragon_form_unlock','formId',$5::text,'stage',$6::int)) ON CONFLICT(item_key,game_user_id) DO NOTHING",
   ["dragon-form:"+formId,gameUserId,"Nueva forma del Dragón: "+label,"El progreso del grupo ha desbloqueado esta forma. Reclámala desde el Buzón para poder usarla en tu perfil.",formId,i+1]
  );
 }
}
async function awardDragonMilestones(env,gameUserId,cycleOverride=null) {
 const rows=await sql(env).query("SELECT state FROM dragon.dragon_game_states WHERE game_user_id=$1 LIMIT 1",[gameUserId]);
 if(!rows.length)return;
 const state=rows[0].state||{};
 const cycle=cycleOverride||dragonMilestoneCycleStartUtc();
 const stats=String(state.milestoneCycleStartUtc||"")===cycle?(state.milestoneStats||{}):{};
 const checks=[
  ["duels_played_15","15 duelos jugados",Number(stats.duelsPlayed||0),15,150],
  ["duels_played_30","30 duelos jugados",Number(stats.duelsPlayed||0),30,300],
  ["duel_wins_15","15 victorias",Number(stats.duelsWon||0),15,200],
  ["duel_wins_30","30 victorias",Number(stats.duelsWon||0),30,400],
  ["duel_wins_50","50 victorias",Number(stats.duelsWon||0),50,700],
  ["points_10000","10.000 puntos",Math.max(Number(stats.pointsPeak||0),Number(state.points||0)),10000,100],
  ["points_20000","20.000 puntos",Math.max(Number(stats.pointsPeak||0),Number(state.points||0)),20000,200],
  ["points_30000","30.000 puntos",Math.max(Number(stats.pointsPeak||0),Number(state.points||0)),30000,350],
  ["points_50000","50.000 puntos",Math.max(Number(stats.pointsPeak||0),Number(state.points||0)),50000,600],
  ["streak_7","Racha de 7 días",Math.max(Number(stats.streakPeak||0),Number(state.streak||0)),7,300],
  ["wins_streak_5","5 victorias consecutivas",Number(stats.bestConsecutiveWins||stats.consecutiveWins||0),5,250]
 ];
 for(const [key,label,value,threshold,xp] of checks) {
  if(value<threshold)continue;
  await sql(env).query(
   "INSERT INTO dragon.dragon_inbox_items(item_key,game_user_id,kind,title,body,reward_xp,metadata) VALUES ($1,$2,'reward',$3,$4,0,jsonb_build_object('source','milestone_reward','milestoneId',$5::text,'cycleStartUtc',$6::text,'rewards',jsonb_build_array(jsonb_build_object('type','xp','amount',$7::int)))) ON CONFLICT(item_key,game_user_id) DO NOTHING",
   ["milestone:"+cycle+":"+key,gameUserId,"Hito completado: "+label,"Has completado el hito "+label+". Reclama tus "+xp+" XP desde el Buzón.",key,cycle,xp]
  );
 }
}
function previousDragonMilestoneCycleStartUtc(date=new Date()) {
 const base=Date.UTC(2026,11,28);
 const today=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate());
 const days=Math.floor((today-base)/86400000);
 if(days<=0||days%14!==0)return null;
 return new Date(base+(days/14-1)*14*86400000).toISOString().slice(0,10);
}
async function awardAllDragonMilestones(env,cycle) {
 return sql(env).query(`
  WITH players AS (
   SELECT game_user_id,state,
    CASE WHEN state->>'milestoneCycleStartUtc'=$1::text THEN COALESCE(state->'milestoneStats','{}'::jsonb) ELSE '{}'::jsonb END AS stats
   FROM dragon.dragon_game_states
  ), milestones AS (
   SELECT * FROM (VALUES
    ('duels_played_15','15 duelos jugados','duelsPlayed',15,150),
    ('duels_played_30','30 duelos jugados','duelsPlayed',30,300),
    ('duel_wins_15','15 victorias','duelsWon',15,200),
    ('duel_wins_30','30 victorias','duelsWon',30,400),
    ('duel_wins_50','50 victorias','duelsWon',50,700),
    ('points_10000','10.000 puntos','pointsPeak',10000,100),
    ('points_20000','20.000 puntos','pointsPeak',20000,200),
    ('points_30000','30.000 puntos','pointsPeak',30000,350),
    ('points_50000','50.000 puntos','pointsPeak',50000,600),
    ('streak_7','Racha de 7 días','streakPeak',7,300),
    ('wins_streak_5','5 victorias consecutivas','bestConsecutiveWins',5,250)
   ) AS m(id,label,metric,threshold,xp)
  ), eligible AS (
   SELECT p.game_user_id,m.id,m.label,m.threshold,m.xp,
    CASE m.metric
     WHEN 'duelsPlayed' THEN COALESCE((p.stats->>'duelsPlayed')::int,0)
     WHEN 'duelsWon' THEN COALESCE((p.stats->>'duelsWon')::int,0)
     WHEN 'pointsPeak' THEN GREATEST(COALESCE((p.stats->>'pointsPeak')::bigint,0),COALESCE((p.state->>'points')::bigint,0))
     WHEN 'streakPeak' THEN GREATEST(COALESCE((p.stats->>'streakPeak')::int,0),COALESCE((p.state->>'streak')::int,0))
     WHEN 'bestConsecutiveWins' THEN COALESCE((p.stats->>'bestConsecutiveWins')::int,0)
     ELSE 0
    END AS value
   FROM players p CROSS JOIN milestones m
  )
  INSERT INTO dragon.dragon_inbox_items(item_key,game_user_id,kind,title,body,reward_xp,metadata)
  SELECT 'milestone:'||$1::text||':'||id,game_user_id,'reward','Hito completado: '||label,
   'Has completado el hito '||label||'. Reclama tus '||xp||' XP desde el Buzón.',0,
   jsonb_build_object('source','milestone_reward','milestoneId',id,'cycleStartUtc',$1::text,'rewards',jsonb_build_array(jsonb_build_object('type','xp','amount',xp)))
  FROM eligible WHERE value>=threshold
  ON CONFLICT(item_key,game_user_id) DO NOTHING
 `,[cycle]);
}
async function awardDragonRankFrames(env,cycleStartUtc=utcWeekStartKey()) {
 // A frame can only be awarded for a week that has already ended.
 if(!isUtcDateKey(cycleStartUtc)||cycleStartUtc>=utcWeekStartKey())return;
 const rankedCte=dragonRankedCte(cycleStartUtc);
 const top=await sql(env).query(rankedCte+"SELECT game_user_id,ROW_NUMBER() OVER (ORDER BY weekly_points DESC,points DESC,created_at ASC,id ASC) AS place FROM unique_accounts WHERE weekly_points>0 ORDER BY place LIMIT 3");
 const frames=["gold","silver","bronze"];
 const weekStartUtc=cycleStartUtc;
 for(const row of top){
  const frame=frames[Number(row.place)-1];
  const query = [
   "INSERT INTO dragon.dragon_inbox_items(item_key,game_user_id,kind,title,body,reward_xp,metadata)",
   "SELECT 'ranking-frame:'||$3::text||':'||$2::text,$1,'reward',",
   "CASE $2::text WHEN 'gold' THEN '¡Primer puesto en la clasificación!' WHEN 'silver' THEN '¡Segundo puesto en la clasificación!' ELSE '¡Tercer puesto en la clasificación!' END,",
   "CASE $2::text WHEN 'gold' THEN 'Has conseguido el marco Oro. Reclámalo desde el Buzón para desbloquearlo en tu perfil.' WHEN 'silver' THEN 'Has conseguido el marco Plata. Reclámalo desde el Buzón para desbloquearlo en tu perfil.' ELSE 'Has conseguido el marco Bronce. Reclámalo desde el Buzón para desbloquearlo en tu perfil.' END,",
   "0,jsonb_build_object('source','ranking','frame',$2::text,'place',$4::int,'seasonStartUtc',$3::text)",
   "WHERE EXISTS (SELECT 1 FROM dragon.dragon_accounts WHERE game_user_id=$1)",
   "ON CONFLICT(item_key,game_user_id) DO UPDATE SET kind='reward',title=EXCLUDED.title,body=EXCLUDED.body,metadata=EXCLUDED.metadata",
   "WHERE dragon.dragon_inbox_items.claimed_at IS NULL"
  ].join(' ');
  await sql(env).query(query,[Number(row.game_user_id),frame,weekStartUtc,Number(row.place)]);
 }
}
function utcWeekStartKey(date=new Date()) {
 const daysSinceMonday=(date.getUTCDay()+6)%7;
 return new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()-daysSinceMonday)).toISOString().slice(0,10);
}
function isUtcDateKey(value) {
 return typeof value==="string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}
function advanceDragonStreak(state,todayUtc) {
 const lastDate=String(state?.lastActiveDate||"");
 const baseStreak=Math.max(1,Math.floor(Number(state?.streak)||1));
 const baseCycle=Math.max(1,Math.min(7,Math.floor(Number(state?.streakCycleDay)||1)));
 if(!isUtcDateKey(lastDate))return {...state,streak:baseStreak,streakCycleDay:baseCycle,lastActiveDate:todayUtc};
 if(lastDate===todayUtc)return state;
 const previousTime=Date.parse(lastDate+"T00:00:00.000Z");
 const todayTime=Date.parse(todayUtc+"T00:00:00.000Z");
 const diffDays=Math.round((todayTime-previousTime)/86400000);
 if(!Number.isFinite(diffDays)||diffDays<=0)return state;
 let nextStreak=baseStreak,nextCycle=baseCycle;
 if(diffDays===1){
  nextStreak+=1;
  nextCycle=baseCycle>=7?1:baseCycle+1;
 }else{
  const dailyActions=state.dailyActions&&typeof state.dailyActions==="object"&&!Array.isArray(state.dailyActions)?Object.values(state.dailyActions):[];
  const activityDates=[state.streakRewardClaimedDate,state.dailyMissions?.date,...dailyActions].filter(isUtcDateKey).filter(date=>date>lastDate&&date<=todayUtc).sort();
  if(diffDays===2&&activityDates.length){
   // Recover the two-day gap left by the remote-profile merge bug when saved activity proves a later play date.
   nextStreak+=2;
   nextCycle=((baseCycle-1+2)%7)+1;
  }else{
   nextStreak=1;
   nextCycle=1;
  }
 }
 return {...state,streak:nextStreak,streakCycleDay:nextCycle,lastActiveDate:todayUtc};
}
function reconcileDragonDailySpinClaims(state,todayUtc) {
 if(!state||typeof state!=="object")return {state,changed:false,spinsAdded:0};
 let next=state,changed=false,spinsAdded=0;
 if(String(state.streakRewardClaimedDate||"")===todayUtc&&String(state.streakRewardAppliedDate||"")!==todayUtc){
  const day=Math.max(1,Math.min(7,Math.floor(Number(state.streakCycleDay)||1)));
  spinsAdded+=([0,0,1,0,0,1,1][day-1]||0);
  next={...next,streakRewardAppliedDate:todayUtc};
  changed=true;
 }
 const missions=state.dailyMissions&&typeof state.dailyMissions==="object"&&!Array.isArray(state.dailyMissions)?state.dailyMissions:{};
 if(String(missions.date||"")===todayUtc){
  const claimed=new Set(Array.isArray(missions.claimedIds)?missions.claimedIds:[]);
  const rewarded=new Set(Array.isArray(missions.rewardedIds)?missions.rewardedIds:[]);
  const checks=[["daily_3_wins","minigamesWonToday",3,1],["daily_combo_3","maxComboToday",3,1],["daily_duel_1","duelsWonToday",1,1],["daily_care_3","actionsDoneToday",3,0]];
  for(const [missionId,metric,target,spins] of checks){
   if(claimed.has(missionId)&&!rewarded.has(missionId)&&Number(missions[metric]||0)>=target){
    rewarded.add(missionId);
    spinsAdded+=spins;
    changed=true;
   }
  }
  if(changed)next={...next,dailyMissions:{...missions,rewardedIds:[...rewarded]}};
 }
 if(spinsAdded>0)next={...next,wheelExtraSpins:Math.max(0,Math.floor(Number(next.wheelExtraSpins)||0))+spinsAdded};
 return {state:next,changed,spinsAdded};
}
async function persistDragonGameState(env,id,state,updatedAt) {
 return sql(env).query("UPDATE dragon.dragon_game_states SET state=$2::jsonb,updated_at=now() WHERE game_user_id=$1 AND updated_at IS NOT DISTINCT FROM $3::timestamptz RETURNING state",[id,JSON.stringify(state),updatedAt]);
}
async function resetDragonSeason(env,weekStartUtc) {
 return sql(env).query(`WITH gate AS MATERIALIZED (SELECT 1 WHERE $1::text::date=date_trunc('week',now() AT TIME ZONE 'UTC')::date AND NOT EXISTS (SELECT 1 FROM dragon.dragon_game_states WHERE state->>'seasonStartUtc'=$1::text)),
cleared AS (DELETE FROM dragon.dragon_duel_history WHERE week_start_utc <= $1::text::date AND EXISTS(SELECT FROM gate) RETURNING 1),
frames AS (SELECT 0::int AS frame_count WHERE false),
players AS (UPDATE dragon.dragon_game_states SET state=replace('{"points":0,"weeklyPoints":0,"groupBonusTotal":0,"streak":0,"streakCycleDay":0,"lastActiveDate":null,"streakRewardClaimedDate":null,"feeds":0,"combo":0,"bestCombo":0,"fury":0,"duelsWon":0,"duelsPlayed":0,"selectedAura":"crimson","selectedFrame":"iron","selectedTitle":"Aprendiz del Nido","unlockedAchievements":[],"unlockedRankFrames":[],"dailyActions":{"checkin":null,"feed":null,"pet":null,"train":null,"gift":null},"lastWheelDate":null,"wheelExtraSpins":0,"wheelNextMultiplier":1,"dailyMissions":{"date":"@week","minigamesWonToday":0,"duelsWonToday":0,"duelsPlayedToday":0,"actionsDoneToday":0,"maxComboToday":0,"claimedIds":[]},"minigames":{"quiz":{"dailyLevel":1,"dailyWindowUtcDay":"@week","fastestMs":null},"memory":{"dailyLevel":1,"dailyWindowUtcDay":"@week","fastestMs":null},"reflex":{"dailyLevel":1,"dailyWindowUtcDay":"@week","fastestMs":null},"food":{"dailyLevel":1,"dailyWindowUtcDay":"@week","fastestMs":null}},"weeklyWindowUtcStart":"@week","seasonStartUtc":"@week"}','@week',$1::text)::jsonb || jsonb_strip_nulls(jsonb_build_object('soundOn',state->'soundOn','musicOn',state->'musicOn','tutorialCompleted',state->'tutorialCompleted','duelsPaused',state->'duelsPaused')) || jsonb_build_object('points',COALESCE((state->>'points')::bigint,0),'unlockedAchievements',COALESCE(state->'unlockedAchievements','[]'::jsonb),'unlockedRankFrames',COALESCE(state->'unlockedRankFrames','[]'::jsonb),'streak',COALESCE((state->>'streak')::int,0),'streakCycleDay',COALESCE((state->>'streakCycleDay')::int,0),'lastActiveDate',state->'lastActiveDate','streakRewardClaimedDate',state->'streakRewardClaimedDate','milestoneStats',COALESCE(state->'milestoneStats','{}'::jsonb),'milestoneCycleStartUtc',state->'milestoneCycleStartUtc','milestoneProcessedDuels',COALESCE(state->'milestoneProcessedDuels','[]'::jsonb),'unlockedDragonForms',COALESCE(state->'unlockedDragonForms','[]'::jsonb),'equippedDragonForm',state->'equippedDragonForm'),updated_at=now() WHERE EXISTS(SELECT FROM gate) RETURNING 1)
SELECT (SELECT count(*) FROM players) players,(SELECT count(*) FROM frames) frames,(SELECT count(*) FROM cleared) duels`,[weekStartUtc]);
}
function dragonRankedCte(weekStartUtc) {
 return "WITH candidates AS (SELECT a.id,a.game_user_id,COALESCE(s.state->>'duelsPaused','false') AS duels_paused,a.username,a.display_name,a.created_at,COALESCE((s.state->>'points')::bigint,0) AS points,CASE WHEN COALESCE(NULLIF(s.state->>'weeklyWindowUtcStart',''),'"+weekStartUtc+"')='"+weekStartUtc+"' THEN COALESCE((s.state->>'weeklyPoints')::bigint,0) ELSE 0 END AS weekly_points,COALESCE((s.state->>'streak')::integer,0) AS streak,COALESCE((s.state->>'duelsWon')::integer,0) AS duels_won,COALESCE((s.state->>'bestCombo')::integer,0) AS best_combo,COALESCE(s.state->>'selectedAura','crimson') AS aura,COALESCE(s.state->>'avatarIcon',a.avatar_id) AS avatar_id,COALESCE(s.state->>'selectedFrame','iron') AS avatar_frame,a.avatar_data_url,a.equipped_rank_frame AS rank_frame FROM dragon.dragon_accounts a JOIN dragon.dragon_game_states s USING(game_user_id) WHERE COALESCE((s.state->>'points')::bigint,0)>0),deduplicated AS (SELECT *,ROW_NUMBER() OVER (PARTITION BY CASE WHEN NULLIF(trim(username),'') IS NULL THEN 'id:'||game_user_id::text ELSE 'username:'||lower(regexp_replace(trim(username),'^@','')) END ORDER BY points DESC,created_at ASC,id ASC) AS duplicate_rank FROM candidates),unique_accounts AS (SELECT * FROM deduplicated WHERE duplicate_rank=1) ";
}
async function dragonLeaderboard(env,offset) {
 const weekStartUtc=utcWeekStartKey();
 const rankedCte=dragonRankedCte(weekStartUtc);
 const [leaderboard,totalRows,aggregateRows]=await Promise.all([
  sql(env).query(rankedCte+"SELECT duels_paused,username,display_name,points,weekly_points,streak,duels_won,best_combo,aura,avatar_id,avatar_frame,avatar_data_url,rank_frame FROM unique_accounts ORDER BY points DESC,created_at ASC,id ASC LIMIT 100 OFFSET $1",[offset]),
  sql(env).query(rankedCte+"SELECT count(*)::int AS total FROM unique_accounts"),
  sql(env).query(rankedCte+"SELECT COALESCE(SUM(points),0)::bigint AS total_points,COALESCE(SUM(weekly_points),0)::bigint AS total_weekly_points FROM unique_accounts")
 ]);
 const total=Number(totalRows[0]?.total||0);
 const totalPoints=Number(aggregateRows[0]?.total_points||0);
 const totalWeeklyPoints=Number(aggregateRows[0]?.total_weekly_points||0);
 return json({ok:true,leaderboard,offset,total,total_points:totalPoints,total_weekly_points:totalWeeklyPoints,week_start_utc:weekStartUtc,hasPrevious:offset>0,hasNext:offset+leaderboard.length<total});
}
function dragonDefaultState(todayUtc=new Date().toISOString().slice(0,10),weekStartUtc=utcWeekStartKey()) {
 const progress=()=>({dailyLevel:1,dailyWindowUtcDay:todayUtc,dailyCompletedUtcDay:null,fastestMs:null});
 return {points:0,weeklyPoints:0,weeklyWindowUtcStart:weekStartUtc,groupBonusTotal:0,streak:1,streakCycleDay:1,lastActiveDate:todayUtc,streakRewardClaimedDate:null,streakRewardAppliedDate:null,feeds:0,combo:0,bestCombo:0,fury:30,duelsWon:0,duelsPlayed:0,duelBalance:0,selectedAura:"crimson",selectedFrame:"iron",selectedTitle:"Aprendiz del Nido",unlockedAchievements:[],unlockedRankFrames:[],dailyActions:{checkin:null,gift:null,feed:null,train:null,pet:null},lastWheelDate:null,wheelExtraSpins:0,wheelNextMultiplier:1,slotVersion:0,bonusDuelDate:null,bonusDuels:0,dailyMissions:{date:todayUtc,minigamesWonToday:0,duelsWonToday:0,duelsPlayedToday:0,actionsDoneToday:0,maxComboToday:0,claimedIds:[],rewardedIds:[]},minigames:{quiz:progress(),food:progress(),memory:progress(),reflex:progress()},recentSyncEvents:[],dragonTapRemainder:0,milestoneStats:{},milestoneCycleStartUtc:dragonMilestoneCycleStartUtc()};
}
function dragonAwardAchievements(state,weekStartUtc=utcWeekStartKey()) {
 const checks=[["first_spark",Number(state.points||0)>=600,40],["combo_5",Number(state.bestCombo||0)>=5,70],["duel_victor",Number(state.duelsWon||0)>=1,90],["silver_ascension",Number(state.points||0)>=5000,80],["gold_ascension",Number(state.points||0)>=13000,130],["streak_master",Number(state.duelsWon||0)>=5,160]];
 const unlocked=new Set(Array.isArray(state.unlockedAchievements)?state.unlockedAchievements:[]);
 const added=[];
 for(const [key,eligible,xp] of checks)if(eligible&&!unlocked.has(key)){unlocked.add(key);added.push({id:key,xp});}
 if(!added.length)return {state,added:[]};
 const total=added.reduce((sum,item)=>sum+item.xp,0);
 const weeklyBase=String(state.weeklyWindowUtcStart||"")===weekStartUtc?Number(state.weeklyPoints||0):(String(state.weeklyWindowUtcStart||"")?0:Number(state.weeklyPoints||0));
 return {state:{...state,points:Number(state.points||0)+total,weeklyPoints:weeklyBase+total,weeklyWindowUtcStart:weekStartUtc,unlockedAchievements:[...unlocked]},added};
}
async function dragonMutateState(env,id,eventId,mutator) {
 const event=String(eventId||"");
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event))return {ok:false,error:"invalid_event_id"};
 const todayUtc=new Date().toISOString().slice(0,10),weekStartUtc=utcWeekStartKey();
 for(let attempt=0;attempt<8;attempt++){
  const rows=await sql(env).query("SELECT state,updated_at::text AS updated_at FROM dragon.dragon_game_states WHERE game_user_id=$1 LIMIT 1",[id]);
  if(!rows.length){
   const initial=dragonDefaultState(todayUtc,weekStartUtc);
   await sql(env).query("INSERT INTO dragon.dragon_game_states(game_user_id,state,updated_at) VALUES($1,$2::jsonb,now()) ON CONFLICT(game_user_id) DO NOTHING",[id,JSON.stringify(initial)]);
   continue;
  }
  let state=rows[0].state||dragonDefaultState(todayUtc,weekStartUtc);
  const recent=Array.isArray(state.recentSyncEvents)?state.recentSyncEvents:[];
  if(recent.includes(event))return {ok:true,duplicate:true,state};
  if(String(state.weeklyWindowUtcStart||"")!==weekStartUtc)state={...state,weeklyPoints:String(state.weeklyWindowUtcStart||"")?0:Number(state.weeklyPoints||0),weeklyWindowUtcStart:weekStartUtc};
  state=advanceDragonStreak(state,todayUtc);
  const spinRepair=reconcileDragonDailySpinClaims(state,todayUtc);
  state=spinRepair.state;
  const result=await mutator(state,{todayUtc,weekStartUtc});
  if(!result||result.ok===false)return {...result,state:result?.state||state};
  let next=result.state||state;
  const achievements=dragonAwardAchievements(next,weekStartUtc);
  next=achievements.state;
  next={...next,recentSyncEvents:[...recent.filter(x=>x!==event),event].slice(-128)};
  const saved=await sql(env).query("UPDATE dragon.dragon_game_states SET state=$2::jsonb,updated_at=now() WHERE game_user_id=$1 AND updated_at IS NOT DISTINCT FROM $3::timestamptz RETURNING state,updated_at::text AS updated_at",[id,JSON.stringify(next),rows[0].updated_at]);
  if(saved.length){
   await awardDragonMilestones(env,id);
   return {ok:true,duplicate:false,state:saved[0].state,updatedAt:saved[0].updated_at,result:result.meta||{},newAchievements:achievements.added,spinRepair:spinRepair.spinsAdded||0};
  }
  await new Promise(resolve=>setTimeout(resolve,Math.min(300,25*(2**attempt))));
 }
 return {ok:false,error:"state_conflict"};
}
function settleDragonSlots(state,day,index,chest) {
 const rewards=[75,15,0,-10,35,0,25,chest,-5,45,0,20];
 const extra=Math.max(0,Math.floor(Number(state.wheelExtraSpins)||0));
 const paid=state.lastWheelDate===day;
 if(paid&&!extra)return null;
 const mult=state.wheelNextMultiplier===2?2:1;
 const delta=rewards[index]*(rewards[index]>0?mult:1);
 return {points:Math.max(0,Number(state.points||0)+delta),weeklyPoints:Math.max(0,Number(state.weeklyPoints||0)+delta),
 lastWheelDate:day,wheelExtraSpins:extra-Number(paid)+Number(index===2||index===10),
 wheelNextMultiplier:index===2?2:index===10?mult:1,
 slotVersion:Number(state.slotVersion||0)+1,bonusDuelDate:day,
 bonusDuels:(state.bonusDuelDate===day?Number(state.bonusDuels||0):0)+Number(index===5)};
}
async function game(request,env,ctx){
 if(request.method==="OPTIONS")return options();
 if(request.method!=="POST")return json({ok:false,error:"method_not_allowed"},405);
 try{
  const b=await request.json();if(b.game!=="dragon")return json({ok:false,error:"game_not_supported"},400);
  if(b.action==="leaderboard"){const offset=Math.max(0,Math.min(1e5,Math.floor(Number(b.offset)||0)));return await dragonLeaderboard(env,offset);}
  const auth=await resolveUser(b,env.ACCOUNT_SESSION_SECRET,"dragon"),u=auth?.user,isAccount=auth?.account===true;
  if(!u?.id||!isAccount)return json({ok:false,error:"account_session_required"},401);
  const id=Number(u.id);if(!Number.isSafeInteger(id)||id>=0)return json({ok:false,error:"account_session_required"},401);
  // Merge persistent messages and reward claims into the player notification inbox.
  if(b.action==="equipDragonForm"){
   const formId=String(b.formId||"").trim();
   if(formId&&!DRAGON_FORM_STAGES.some(([stageId])=>stageId===formId))return json({ok:false,error:"invalid_dragon_form"},400);
   await sql(env).query("INSERT INTO dragon.dragon_game_states(game_user_id,state,updated_at) SELECT $1,'{}'::jsonb,now() FROM dragon.dragon_accounts WHERE game_user_id=$1 ON CONFLICT(game_user_id) DO NOTHING",[id]);
   const updated=await sql(env).query("UPDATE dragon.dragon_game_states SET state=jsonb_set(COALESCE(state,'{}'::jsonb),'{equippedDragonForm}',to_jsonb($2::text),true),updated_at=now() WHERE game_user_id=$1 AND ($2='' OR COALESCE(state->'unlockedDragonForms','[]'::jsonb) ? $2::text) RETURNING state->>'equippedDragonForm' AS equipped_form,state->'unlockedDragonForms' AS unlocked_forms",[id,formId]);
   if(!updated.length)return json({ok:false,error:"dragon_form_not_claimed"},403);
   return json({ok:true,equippedDragonForm:updated[0].equipped_form||"",unlockedDragonForms:updated[0].unlocked_forms||[]});
  }
  if(b.action==="inbox"){
   await awardDragonMilestones(env,id);
   await awardDragonForms(env,id);
   const data=await arena(env,sql(env),id,b,ctx);
   if(!data?.ok)return json(data||{ok:false,error:"inbox_unavailable"},503);
   const rewards=await sql(env).query("SELECT item_key,kind,title,body,reward_xp,created_at,read_at,claimed_at,metadata FROM dragon.dragon_inbox_items WHERE game_user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50",[id]);
   return json({...data,rewards});
  }
  if(b.action==="claimInboxReward"){
   const itemKey=String(b.itemKey||"").trim();
   if(!/^[A-Za-z0-9._:-]{1,100}$/.test(itemKey))return json({ok:false,error:"invalid_inbox_item"},400);
   const rows=await sql(env).query("SELECT kind,reward_xp,claimed_at,metadata FROM dragon.dragon_inbox_items WHERE game_user_id=$1 AND item_key=$2 LIMIT 1",[id,itemKey]);
   const item=rows[0];if(!item)return json({ok:false,error:"inbox_item_not_found"},404);
   if(item.claimed_at)return json({ok:true,claimed:false,alreadyClaimed:true});
   let metadata=item.metadata||{};if(typeof metadata==="string"){try{metadata=JSON.parse(metadata)}catch{metadata={}}}
   const frame=metadata.source==="ranking"?String(metadata.frame||""):"";
   if(item.kind==="reward"&&["gold","silver","bronze"].includes(frame)&&Number(item.reward_xp||0)<=0){
    const frameClaim=await sql(env).query("WITH claimed AS (UPDATE dragon.dragon_inbox_items SET claimed_at=now(),read_at=COALESCE(read_at,now()) WHERE game_user_id=$1 AND item_key=$2 AND kind='reward' AND claimed_at IS NULL AND metadata->>'source'='ranking' AND metadata->>'frame'=$3 AND COALESCE(metadata->>'seasonStartUtc','9999-12-31') < $4::text RETURNING game_user_id),updated AS (UPDATE dragon.dragon_accounts a SET unlocked_rank_frames=CASE WHEN COALESCE(a.unlocked_rank_frames,'[]'::jsonb) ? $3::text THEN COALESCE(a.unlocked_rank_frames,'[]'::jsonb) ELSE COALESCE(a.unlocked_rank_frames,'[]'::jsonb)||jsonb_build_array($3::text) END,updated_at=now() FROM claimed c WHERE a.game_user_id=c.game_user_id RETURNING a.unlocked_rank_frames) SELECT unlocked_rank_frames FROM updated",[id,itemKey,frame,utcWeekStartKey()]);
    if(frameClaim.length)return json({ok:true,claimed:true,frame,unlockedRankFrames:frameClaim[0].unlocked_rank_frames||[]});
    const frameCheck=await sql(env).query("SELECT claimed_at FROM dragon.dragon_inbox_items WHERE game_user_id=$1 AND item_key=$2 LIMIT 1",[id,itemKey]);
    if(frameCheck[0]?.claimed_at)return json({ok:true,claimed:false,alreadyClaimed:true});
    return json({ok:false,error:"reward_not_claimable"},409);
   }
   const formId=metadata.source==="dragon_form_unlock"?String(metadata.formId||""):"";
   if(item.kind==="reward"&&DRAGON_FORM_STAGES.some(([id])=>id===formId)&&Number(item.reward_xp||0)<=0){
    await sql(env).query("INSERT INTO dragon.dragon_game_states(game_user_id,state,updated_at) SELECT $1,'{}'::jsonb,now() FROM dragon.dragon_accounts WHERE game_user_id=$1 ON CONFLICT(game_user_id) DO NOTHING",[id]);
    const formClaim=await sql(env).query("WITH claimed AS (UPDATE dragon.dragon_inbox_items SET claimed_at=now(),read_at=COALESCE(read_at,now()) WHERE game_user_id=$1 AND item_key=$2 AND kind='reward' AND claimed_at IS NULL AND metadata->>'source'='dragon_form_unlock' AND metadata->>'formId'=$3 RETURNING game_user_id),updated AS (UPDATE dragon.dragon_game_states s SET state=jsonb_set(COALESCE(s.state,'{}'::jsonb),'{unlockedDragonForms}',CASE WHEN COALESCE(s.state->'unlockedDragonForms','[]'::jsonb) ? $3::text THEN COALESCE(s.state->'unlockedDragonForms','[]'::jsonb) ELSE COALESCE(s.state->'unlockedDragonForms','[]'::jsonb)||jsonb_build_array($3::text) END,true),updated_at=now() FROM claimed c WHERE s.game_user_id=c.game_user_id RETURNING s.state->'unlockedDragonForms' AS forms) SELECT forms FROM updated",[id,itemKey,formId]);
    if(formClaim.length)return json({ok:true,claimed:true,form:formId,unlockedDragonForms:formClaim[0].forms||[]});
    const formCheck=await sql(env).query("SELECT claimed_at FROM dragon.dragon_inbox_items WHERE game_user_id=$1 AND item_key=$2 LIMIT 1",[id,itemKey]);
    if(formCheck[0]?.claimed_at)return json({ok:true,claimed:false,alreadyClaimed:true});
    return json({ok:false,error:"reward_not_claimable"},409);
   }
   const rewards=Array.isArray(metadata.rewards)?metadata.rewards:[];
   const allowed=new Set(["points","xp","wheel_spins","extra_duels"]);
   for(const reward of rewards){
    const type=String(reward?.type||"");
    const amount=Number(reward?.amount);
    const max=type==="wheel_spins"?100:type==="extra_duels"?20:100000;
    if(!allowed.has(type)||!Number.isSafeInteger(amount)||amount<1||amount>max)return json({ok:false,error:"unsupported_reward"},409);
   }
   const legacyXp=Math.max(0,Number(item.reward_xp)||0);
   if(item.kind!=="reward"||(!rewards.length&&legacyXp<=0))return json({ok:false,error:"reward_not_claimable"},409);
   await sql(env).query("INSERT INTO dragon.dragon_game_states(game_user_id,state,updated_at) SELECT $1,'{}'::jsonb,now() FROM dragon.dragon_accounts WHERE game_user_id=$1 ON CONFLICT(game_user_id) DO NOTHING",[id]);
   const weekStartUtc=utcWeekStartKey();
   const claimed=await sql(env).query("WITH claimed AS (UPDATE dragon.dragon_inbox_items SET claimed_at=now(),read_at=COALESCE(read_at,now()) WHERE game_user_id=$1 AND item_key=$2 AND kind='reward' AND claimed_at IS NULL AND (reward_xp>0 OR jsonb_typeof(metadata->'rewards')='array') RETURNING reward_xp,metadata), totals AS (SELECT COALESCE((SELECT SUM(reward_xp) FROM claimed),0)+COALESCE((SELECT SUM((r->>'amount')::bigint) FROM claimed c CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.metadata->'rewards')='array' THEN c.metadata->'rewards' ELSE '[]'::jsonb END) r WHERE r->>'type' IN ('points','xp')),0) AS points,COALESCE((SELECT SUM((r->>'amount')::bigint) FROM claimed c CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.metadata->'rewards')='array' THEN c.metadata->'rewards' ELSE '[]'::jsonb END) r WHERE r->>'type'='wheel_spins'),0) AS spins,COALESCE((SELECT SUM((r->>'amount')::bigint) FROM claimed c CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.metadata->'rewards')='array' THEN c.metadata->'rewards' ELSE '[]'::jsonb END) r WHERE r->>'type'='extra_duels'),0) AS duels), updated AS (UPDATE dragon.dragon_game_states s SET state=COALESCE(s.state,'{}'::jsonb)||jsonb_build_object('points',COALESCE((s.state->>'points')::bigint,0)+t.points,'weeklyPoints',(CASE WHEN COALESCE(s.state->>'weeklyWindowUtcStart','')=$3::text THEN COALESCE((s.state->>'weeklyPoints')::bigint,0) ELSE 0 END)+t.points,'weeklyWindowUtcStart',$3::text,'wheelExtraSpins',COALESCE((s.state->>'wheelExtraSpins')::bigint,0)+t.spins,'bonusDuels',COALESCE((s.state->>'bonusDuels')::bigint,0)+t.duels),updated_at=now() FROM totals t WHERE s.game_user_id=$1 AND EXISTS(SELECT 1 FROM claimed) RETURNING (s.state->>'points')::bigint AS points,(s.state->>'weeklyPoints')::bigint AS weekly_points,(s.state->>'wheelExtraSpins')::bigint AS wheel_extra_spins,(s.state->>'bonusDuels')::bigint AS bonus_duels) SELECT t.points AS points_added,t.spins AS spins_added,t.duels AS duels_added,u.points,u.weekly_points,u.wheel_extra_spins,u.bonus_duels FROM totals t JOIN updated u ON true",[id,itemKey,weekStartUtc]);
   if(claimed.length)return json({ok:true,claimed:true,pointsAdded:Number(claimed[0].points_added)||0,spinsAdded:Number(claimed[0].spins_added)||0,duelsAdded:Number(claimed[0].duels_added)||0,points:Number(claimed[0].points)||0,weeklyPoints:Number(claimed[0].weekly_points)||0,wheelExtraSpins:Number(claimed[0].wheel_extra_spins)||0,bonusDuels:Number(claimed[0].bonus_duels)||0});
   const check=await sql(env).query("SELECT claimed_at FROM dragon.dragon_inbox_items WHERE game_user_id=$1 AND item_key=$2 LIMIT 1",[id,itemKey]);
   if(check[0]?.claimed_at)return json({ok:true,claimed:false,alreadyClaimed:true});
   return json({ok:false,error:"reward_not_claimable"},409);
  }
  if(b.action==="readInboxItem"){
   const itemKey=String(b.itemKey||"").trim();
   if(!/^[A-Za-z0-9._:-]{1,100}$/.test(itemKey))return json({ok:false,error:"invalid_inbox_item"},400);
   const rows=await sql(env).query("UPDATE dragon.dragon_inbox_items SET read_at=COALESCE(read_at,now()) WHERE game_user_id=$1 AND item_key=$2 RETURNING read_at",[id,itemKey]);
   if(!rows.length)return json({ok:false,error:"inbox_item_not_found"},404);
   return json({ok:true,readAt:rows[0].read_at});
  }
  if(b.action==="christmasGift"){
   await sql(env).query("INSERT INTO dragon.dragon_gifts(gift_key,game_user_id,xp) SELECT 'navidad-2026',game_user_id,1000 FROM dragon.dragon_accounts WHERE game_user_id=$1 ON CONFLICT(gift_key,game_user_id) DO NOTHING",[id]);
   const rows=await sql(env).query("SELECT g.xp,g.claimed_at,g.seen_at,COALESCE((s.state->>'points')::bigint,0) AS points FROM dragon.dragon_gifts g LEFT JOIN dragon.dragon_game_states s USING(game_user_id) WHERE g.gift_key='navidad-2026' AND g.game_user_id=$1 LIMIT 1",[id]);
   const gift=rows[0];if(!gift)return json({ok:true,available:false});
   return json({ok:true,available:true,pending:!gift.claimed_at,claimed:!!gift.claimed_at,seen:!!gift.seen_at,xp:Number(gift.xp),points:Number(gift.points)||0});
  }
  if(b.action==="claimChristmasGift"){
   await sql(env).query("INSERT INTO dragon.dragon_game_states(game_user_id,state,updated_at) SELECT $1,'{}'::jsonb,now() FROM dragon.dragon_accounts WHERE game_user_id=$1 ON CONFLICT(game_user_id) DO NOTHING",[id]);
   const weekStartUtc=utcWeekStartKey();
   const claimed=await sql(env).query("WITH gift AS (UPDATE dragon.dragon_gifts SET claimed_at=now() WHERE gift_key='navidad-2026' AND game_user_id=$1 AND claimed_at IS NULL RETURNING game_user_id,xp), updated AS (UPDATE dragon.dragon_game_states s SET state=COALESCE(s.state,'{}'::jsonb)||jsonb_build_object('points',COALESCE((s.state->>'points')::bigint,0)+g.xp,'weeklyPoints',(CASE WHEN COALESCE(s.state->>'weeklyWindowUtcStart','')=$2::text THEN COALESCE((s.state->>'weeklyPoints')::bigint,0) ELSE 0 END)+g.xp,'weeklyWindowUtcStart',$2::text),updated_at=now() FROM gift g WHERE s.game_user_id=g.game_user_id RETURNING (s.state->>'points')::bigint AS points,(s.state->>'weeklyPoints')::bigint AS weekly_points) SELECT points,weekly_points FROM updated",[id,weekStartUtc]);
   if(claimed.length)return json({ok:true,claimed:true,xp:1000,points:Number(claimed[0].points)||0,weeklyPoints:Number(claimed[0].weekly_points)||0});
   const rows=await sql(env).query("SELECT g.xp,g.claimed_at,g.seen_at,COALESCE((s.state->>'points')::bigint,0) AS points FROM dragon.dragon_gifts g LEFT JOIN dragon.dragon_game_states s USING(game_user_id) WHERE g.gift_key='navidad-2026' AND g.game_user_id=$1 LIMIT 1",[id]);
   const gift=rows[0];if(!gift)return json({ok:false,error:"gift_not_available"},404);
   return json({ok:true,claimed:false,alreadyClaimed:!!gift.claimed_at,xp:Number(gift.xp),points:Number(gift.points)||0,seen:!!gift.seen_at});
  }
  if(b.action==="ackChristmasGift"){
   const rows=await sql(env).query("UPDATE dragon.dragon_gifts SET seen_at=COALESCE(seen_at,now()) WHERE gift_key='navidad-2026' AND game_user_id=$1 AND claimed_at IS NOT NULL RETURNING game_user_id",[id]);
   return json({ok:true,seen:rows.length>0});
  }
  if(['device','start','answer','resume','network'].includes(b.action))return json(await arena(env,sql(env),id,b,ctx));
  if(b.action==="duel_history"){
   const weekStartUtc=utcWeekStartKey();
   const duels=await sql(env).query(
    "SELECT id,challenger_username,challenger_display_name,opponent_username,opponent_display_name,coalesce((settlement->>'draw')::boolean,false) AS is_draw,CASE WHEN coalesce((settlement->>'draw')::boolean,false) THEN NULL ELSE challenger_won END AS challenger_won,CASE WHEN coalesce((settlement->>'draw')::boolean,false) THEN NULL WHEN challenger_won THEN challenger_username ELSE opponent_username END AS winner_username,CASE WHEN coalesce((settlement->>'draw')::boolean,false) THEN NULL WHEN challenger_won THEN challenger_display_name ELSE opponent_display_name END AS winner_display_name,CASE WHEN coalesce((settlement->>'draw')::boolean,false) THEN NULL WHEN challenger_won THEN opponent_username ELSE challenger_username END AS loser_username,CASE WHEN coalesce((settlement->>'draw')::boolean,false) THEN NULL WHEN challenger_won THEN opponent_display_name ELSE challenger_display_name END AS loser_display_name,winner_xp_awarded,loser_xp_lost,created_at FROM dragon.dragon_duel_history WHERE week_start_utc=$1 UNION ALL SELECT -(row_number() OVER (ORDER BY m.mid)),p.username,p.display_name,r.username,r.display_name,true,NULL,NULL,NULL,NULL,NULL,0,0,m.finished FROM dragon.dragon_matches m JOIN dragon.dragon_accounts p ON p.game_user_id=m.a JOIN dragon.dragon_accounts r ON r.game_user_id=m.b WHERE m.sent IS NOT NULL AND m.sa=m.sb AND m.ta=m.tb AND m.finished IS NOT NULL AND m.sent>=($1::date::timestamp AT TIME ZONE 'UTC') AND NOT EXISTS(SELECT 1 FROM dragon.dragon_duel_history h WHERE h.duel_id=m.mid) ORDER BY created_at DESC,id DESC LIMIT 100",
    [weekStartUtc]
   );
   return json({ok:true,weekStartUtc,duels});
  }
  if(b.action==="spin_slots"){
   const day=new Date().toISOString().slice(0,10);
   const [row]=await sql(env).query("SELECT state FROM dragon.dragon_game_states WHERE game_user_id=$1",[id]);
   if(!row||Number(row.state.slotVersion||0)!==b.version||b.day!==day)return json({ok:false,error:"refresh_slots"},409);
   const index=Math.floor(Math.random()*12),chest=30+Math.floor(Math.random()*61);
   const patch=settleDragonSlots(row.state,day,index,chest);
   if(!patch)return json({ok:false,error:"no_spins",state:row.state},409);
   const updated=await sql(env).query("UPDATE dragon.dragon_game_states SET state=state||$2::jsonb,updated_at=now() WHERE game_user_id=$1 AND state=$3::jsonb RETURNING game_user_id",[id,JSON.stringify(patch),JSON.stringify(row.state)]);
   if(!updated.length)return json({ok:false,error:"refresh_slots"},409);
   return json({ok:true,index,patch,chest});
  }
  if(b.action==="set_duels_paused"){
   if(typeof b.paused!=="boolean")return json({ok:false,error:"invalid_preference"},400);
   const rows=await sql(env).query("INSERT INTO dragon.dragon_game_states(game_user_id,state,updated_at) VALUES($1,jsonb_build_object('duelsPaused',$2::boolean),now()) ON CONFLICT(game_user_id) DO UPDATE SET state=dragon_game_states.state||EXCLUDED.state,updated_at=now() RETURNING state->>'duelsPaused' AS paused",[id,b.paused]);
   return json({ok:true,paused:rows[0]?.paused==="true"});
  }
  if(b.action==="record_duel"){
   const rivalUsername=String(b.rivalUsername||"").trim();
   const duelId=String(b.duelId||"");
   if(typeof b.playerWon!=="boolean"||! /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(duelId))
    return json({ok:false,error:"invalid_duel"},400);
   const resultRows=await sql(env).query("WITH rival AS (SELECT game_user_id FROM dragon.dragon_accounts WHERE lower(regexp_replace(trim(username),'^@',''))=lower(regexp_replace(trim($2::text),'^@','')) LIMIT 1), locked AS MATERIALIZED (SELECT game_user_id,state FROM dragon.dragon_game_states WHERE game_user_id=$1::bigint OR game_user_id=(SELECT game_user_id FROM rival) ORDER BY game_user_id FOR UPDATE) SELECT CASE WHEN EXISTS(SELECT 1 FROM locked JOIN rival USING(game_user_id) WHERE state->>'duelsPaused'='true') AND NOT EXISTS(SELECT 1 FROM dragon.dragon_duel_history WHERE duel_id=$4::uuid) THEN jsonb_build_object('ok',false,'error','rival_paused') ELSE community.record_dragon_duel($1,$2,$3,$4::uuid) END AS result",[id,rivalUsername,b.playerWon,duelId]);
   const settlement=resultRows[0]?.result;
   if(!settlement?.ok){
    const status=settlement?.error==="rival_not_found"?404:400;
    return json(settlement||{ok:false,error:"duel_record_failed"},status);
   }
   return json(settlement);
  }
  if(b.action==="shareAchievements"){
   if(!env.DRAGON_ACHIEVEMENT_SECRET)return json({ok:false,error:"share_service_not_configured"},503);
   const rows=await sql(env).query("SELECT a.display_name,a.username,s.state FROM dragon.dragon_accounts a JOIN dragon.dragon_game_states s USING(game_user_id) WHERE a.game_user_id=$1 LIMIT 1",[id]);
   const saved=rows[0];if(!saved)return json({ok:false,error:"account_state_not_found"},404);
   const state=saved.state||{},points=Math.max(0,Math.floor(Number(state.points)||0));
   const title=String(state.selectedTitle||"Sin título").trim().slice(0,60)||"Sin título";
   const leagueRows=[
    {minXp:0,name:"Bronce Ígneo"},
    {minXp:5000,name:"Plata Templada"},
    {minXp:13000,name:"Oro Solar"},
    {minXp:26000,name:"Rubí Carmesí"},
    {minXp:46000,name:"Obsidiana Abisal"},
    {minXp:76000,name:"Leyenda NERIUM"}
   ];
   let league=leagueRows[0].name;
   for(const entry of leagueRows){if(points>=entry.minXp)league=entry.name;}
   const weekStartUtc=utcWeekStartKey();
   const weeklyRankRows=await sql(env).query(
    dragonRankedCte(weekStartUtc)+
    "SELECT weekly_position FROM (SELECT username,game_user_id,weekly_points,points,created_at,id,ROW_NUMBER() OVER (ORDER BY weekly_points DESC,points DESC,created_at ASC,id ASC) AS weekly_position FROM unique_accounts WHERE weekly_points>0) weekly_ranks WHERE (NULLIF(trim($2),'') IS NOT NULL AND lower(regexp_replace(trim(username),'^@',''))=lower(regexp_replace(trim($2),'^@',''))) OR (NULLIF(trim($2),'') IS NULL AND game_user_id=$1) LIMIT 1",
    [id,saved.username||""]
   );
   const weeklyPosition=weeklyRankRows[0]?Number(weeklyRankRows[0].weekly_position):null;
   const communityUrl="https://nerium-community.canaltelegram666.workers.dev/api/internal/dragon-achievement";
   const communityInit={
    method:"POST",
    headers:{"content-type":"application/json","authorization":"Bearer "+env.DRAGON_ACHIEVEMENT_SECRET},
    body:JSON.stringify({playerName:saved.display_name||u.first_name||u.username||"Jugador",xpEarned:points,title,league,weeklyPosition})
   };
   let response;
   try {
    response=env.COMMUNITY?.fetch
     ? await env.COMMUNITY.fetch(new Request(communityUrl,communityInit))
     : await fetch("https://nerium-community.canaltelegram666.workers.dev/api/internal/dragon-achievement",communityInit);
   } catch(error) {
    console.error("[DRAGON ACHIEVEMENT SHARE] Community connection failed",error?.message||"network error");
    return json({ok:false,error:"community_connection_failed"},502);
   }
   const responseText=await response.text();
   let result;
   try { result=JSON.parse(responseText); }
   catch {
    const contentType=response.headers.get("content-type")||"unknown";
    console.error("[DRAGON ACHIEVEMENT SHARE] Community returned non-JSON",response.status,contentType,responseText.slice(0,240));
    return json({ok:false,error:"invalid_community_response",upstreamStatus:response.status},502);
   }
   if(!response.ok||!result.ok){
    const upstreamError=String(result.error||"community_share_failed");
    const safeError=upstreamError==="unauthorized"?"community_auth_failed":upstreamError;
    console.error("[DRAGON ACHIEVEMENT SHARE] Community rejected share",response.status,safeError);
    return json({ok:false,error:safeError},502);
   }
   return json({ok:true,messageId:result.message_id||null});
  }
  if(b.action==="claimDailyAction"){
   const actionName=String(b.dailyAction||"");
   const definitions={checkin:{xp:25},gift:{xp:30},feed:{xp:20},train:{xp:25},pet:{xp:15}};
   const definition=definitions[actionName];
   if(!definition)return json({ok:false,error:"invalid_daily_action"},400);
   const result=await dragonMutateState(env,id,b.eventId,(state,{todayUtc,weekStartUtc})=>{
    const actions=state.dailyActions&&typeof state.dailyActions==="object"?state.dailyActions:{};
    if(String(actions[actionName]||"")===todayUtc)return {ok:false,error:"already_claimed",state};
    const weeklyBase=String(state.weeklyWindowUtcStart||"")===weekStartUtc?Number(state.weeklyPoints||0):0;
    const points=Number(state.points||0);
    const league=points>=76000?2:points>=46000?1.65:points>=26000?1.45:points>=13000?1.3:points>=5000?1.15:1;
    const xp=Math.round(definition.xp*league);
    const missions=state.dailyMissions&&state.dailyMissions.date===todayUtc?state.dailyMissions:{date:todayUtc,minigamesWonToday:0,duelsWonToday:0,duelsPlayedToday:0,actionsDoneToday:0,maxComboToday:0,claimedIds:[],rewardedIds:[]};
    const next={...state,points:points+xp,weeklyPoints:weeklyBase+xp,weeklyWindowUtcStart:weekStartUtc,fury:Math.min(100,Number(state.fury||0)+15),feeds:actionName==="feed"?Number(state.feeds||0)+1:Number(state.feeds||0),dailyActions:{...actions,[actionName]:todayUtc},dailyMissions:{...missions,actionsDoneToday:Number(missions.actionsDoneToday||0)+1}};
    return {state:next,meta:{dailyAction:actionName,xp,leagueMultiplier:league,furyAdded:Math.min(15,100-Number(state.fury||0))}};
   });
   if(!result.ok)return json({ok:false,error:result.error,state:result.state},result.error==="invalid_event_id"?400:409);
   return json({ok:true,claimed:!result.duplicate,alreadyClaimed:!!result.duplicate,state:result.state,updatedAt:result.updatedAt,reward:result.result,newAchievements:result.newAchievements||[]});
  }
  if(b.action==="recordDragonTaps"){
   const taps=Number(b.taps);
   if(!Number.isInteger(taps)||taps<1||taps>40)return json({ok:false,error:"invalid_tap_batch"},400);
   const result=await dragonMutateState(env,id,b.eventId,(state,{weekStartUtc})=>{
    const previous=Math.max(0,Math.min(7,Math.floor(Number(state.dragonTapRemainder)||0)));
    const total=previous+taps,earned=Math.floor(total/8)*2;
    const weeklyBase=String(state.weeklyWindowUtcStart||"")===weekStartUtc?Number(state.weeklyPoints||0):0;
    const next={...state,dragonTapRemainder:total%8,fury:Math.min(100,Number(state.fury||0)+taps*6),points:Number(state.points||0)+earned,weeklyPoints:weeklyBase+earned,weeklyWindowUtcStart:weekStartUtc};
    return {state:next,meta:{taps,earnedXp:earned,furyAdded:Math.min(taps*6,100-Number(state.fury||0)),tapRemainder:total%8}};
   });
   if(!result.ok)return json({ok:false,error:result.error},result.error==="invalid_event_id"?400:409);
   return json({ok:true,duplicate:!!result.duplicate,state:result.state,updatedAt:result.updatedAt,result:result.result,newAchievements:result.newAchievements||[]});
  }
  if(b.action==="recordMinigameResult"){
   const minigame=String(b.minigame||""),mode=String(b.mode||"daily"),bonusXp=Number(b.bonusXp),elapsedMs=Number(b.elapsedMs);
   const baseXp={quiz:22,food:24,memory:26,reflex:24};
   if(!Object.prototype.hasOwnProperty.call(baseXp,minigame)||!["daily","arcade"].includes(mode)||!Number.isInteger(bonusXp)||bonusXp<0||bonusXp>40||!Number.isInteger(elapsedMs)||elapsedMs<250||elapsedMs>600000)return json({ok:false,error:"invalid_minigame_result"},400);
   const result=await dragonMutateState(env,id,b.eventId,(state,{todayUtc,weekStartUtc})=>{
    const stored=state.minigames&&typeof state.minigames==="object"?state.minigames:{};
    const old=stored[minigame]&&typeof stored[minigame]==="object"?stored[minigame]:{dailyLevel:1,dailyWindowUtcDay:todayUtc,fastestMs:null,dailyCompletedUtcDay:null};
    const progress=String(old.dailyWindowUtcDay||"")===todayUtc?old:{...old,dailyLevel:1,dailyWindowUtcDay:todayUtc,fastestMs:null,dailyCompletedUtcDay:null};
    const level=Math.max(1,Math.min(7,Math.floor(Number(progress.dailyLevel)||1)));
    if(mode==="daily"&&(Number(progress.dailyLevel)>=8||progress.dailyCompletedUtcDay===todayUtc))return {ok:false,error:"daily_campaign_complete",state};
    const combo=Math.max(0,Math.floor(Number(state.combo)||0));
    const comboMultiplier=1+Math.min(combo,6)*0.25;
    const points=Number(state.points||0);
    const league=points>=76000?2:points>=46000?1.65:points>=26000?1.45:points>=13000?1.3:points>=5000?1.15:1;
    const weekday=new Date(todayUtc+"T00:00:00.000Z").getUTCDay();
    const dayBonus=({0:{quiz:1.35},1:{memory:1.15},2:{reflex:1.2},3:{memory:1.15},4:{quiz:1.2},5:{reflex:1.25},6:{memory:1.4}})[weekday]||{};
    const eventMultiplier=dayBonus[minigame]||1;
    const baseAward=Math.round((baseXp[minigame]+bonusXp)*comboMultiplier*league*eventMultiplier);
    const critical=Number(state.fury||0)>=100;
    const xp=critical?baseAward*2:baseAward;
    const nextLevel=mode==="daily"?Math.min(8,level+1):level;
    const fastest=Number(progress.fastestMs);
    const nextProgress={...progress,dailyLevel:nextLevel,dailyCompletedUtcDay:mode==="daily"&&level>=7?todayUtc:(progress.dailyCompletedUtcDay||null),dailyWindowUtcDay:todayUtc,fastestMs:Number.isFinite(fastest)&&fastest>0?Math.min(fastest,elapsedMs):elapsedMs};
    const missions=state.dailyMissions&&state.dailyMissions.date===todayUtc?state.dailyMissions:{date:todayUtc,minigamesWonToday:0,duelsWonToday:0,duelsPlayedToday:0,actionsDoneToday:0,maxComboToday:0,claimedIds:[],rewardedIds:[]};
    const nextCombo=combo+1;
    const weeklyBase=String(state.weeklyWindowUtcStart||"")===weekStartUtc?Number(state.weeklyPoints||0):0;
    const next={...state,points:points+xp,weeklyPoints:weeklyBase+xp,weeklyWindowUtcStart:weekStartUtc,fury:critical?0:Math.min(100,Number(state.fury||0)+(bonusXp>0?28:18)),feeds:minigame==="food"?Number(state.feeds||0)+1:Number(state.feeds||0),combo:nextCombo,bestCombo:Math.max(Number(state.bestCombo||0),nextCombo),dailyMissions:{...missions,minigamesWonToday:Number(missions.minigamesWonToday||0)+1,maxComboToday:Math.max(Number(missions.maxComboToday||0),nextCombo)},minigames:{...stored,[minigame]:nextProgress}};
    return {state:next,meta:{minigame,mode,xp,baseXp:baseXp[minigame],bonusXp,critical,combo:nextCombo,level:nextLevel,fastestMs:nextProgress.fastestMs}};
   });
   if(!result.ok)return json({ok:false,error:result.error,state:result.state},result.error==="invalid_event_id"?400:409);
   return json({ok:true,duplicate:!!result.duplicate,state:result.state,updatedAt:result.updatedAt,result:result.result,newAchievements:result.newAchievements||[]});
  }
  if(b.action==="recordMinigameFailure"){
   const result=await dragonMutateState(env,id,b.eventId,(state)=>({state:{...state,combo:0},meta:{combo:0}}));
   if(!result.ok)return json({ok:false,error:result.error},result.error==="invalid_event_id"?400:409);
   return json({ok:true,duplicate:!!result.duplicate,state:result.state,updatedAt:result.updatedAt});
  }
  if(b.action==="claimStreakReward"){
   const todayUtc=new Date().toISOString().slice(0,10),weekStartUtc=utcWeekStartKey();
   const rewards=[{xp:25,spins:0,fury:15},{xp:35,spins:0,fury:25},{xp:20,spins:1,fury:20},{xp:50,spins:0,fury:35},{xp:40,spins:0,fury:100},{xp:60,spins:1,fury:40},{xp:140,spins:1,fury:100}];
   for(let attempt=0;attempt<6;attempt++){
    const rows=await sql(env).query("SELECT state,updated_at::text AS updated_at FROM dragon.dragon_game_states WHERE game_user_id=$1 LIMIT 1",[id]);
    if(!rows.length)return json({ok:false,error:"game_state_missing"},404);
    const current=rows[0].state||{};
    let state=advanceDragonStreak(current,todayUtc);
    const reconciled=reconcileDragonDailySpinClaims(state,todayUtc);
    state=reconciled.state;
    const alreadyClaimed=String(state.streakRewardClaimedDate||"")===todayUtc;
    if(alreadyClaimed){
     if(state!==current){
      const savedState=await persistDragonGameState(env,id,state,rows[0].updated_at);
      if(savedState.length){await awardDragonMilestones(env,id);return json({ok:true,claimed:false,alreadyClaimed:true,repairedSpins:reconciled.spinsAdded||0,state:savedState[0].state});}
      continue;
     }
     return json({ok:true,claimed:false,alreadyClaimed:true,state});
    }
    const day=Math.max(1,Math.min(7,Math.floor(Number(state.streakCycleDay)||1)));
    const reward=rewards[day-1]||rewards[0];
    const storedWeek=String(state.weeklyWindowUtcStart||"");
    const weeklyBase=storedWeek===weekStartUtc?Number(state.weeklyPoints||0):(storedWeek?0:Number(state.weeklyPoints||0));
    const nextState={...state,points:Number(state.points||0)+reward.xp,weeklyPoints:weeklyBase+reward.xp,weeklyWindowUtcStart:weekStartUtc,wheelExtraSpins:Math.max(0,Math.floor(Number(state.wheelExtraSpins)||0))+reward.spins,fury:Math.min(100,Number(state.fury||0)+reward.fury),streakRewardClaimedDate:todayUtc,streakRewardAppliedDate:todayUtc};
    const savedState=await persistDragonGameState(env,id,nextState,rows[0].updated_at);
    if(savedState.length){await awardDragonMilestones(env,id);return json({ok:true,claimed:true,reward:{day,xp:reward.xp,spins:reward.spins,fury:reward.fury},state:savedState[0].state});}
   }
   return json({ok:false,error:"state_conflict"},409);
  }
  if(b.action==="claimDailyMission"){
   const missionId=String(b.missionId||"");
   const definitions={daily_3_wins:{metric:"minigamesWonToday",target:3,xp:45,spins:1},daily_combo_3:{metric:"maxComboToday",target:3,xp:40,spins:1},daily_duel_1:{metric:"duelsWonToday",target:1,xp:60,spins:1},daily_care_3:{metric:"actionsDoneToday",target:3,xp:35,spins:0}};
   const definition=definitions[missionId];
   if(!definition)return json({ok:false,error:"invalid_mission"},400);
   const todayUtc=new Date().toISOString().slice(0,10),weekStartUtc=utcWeekStartKey();
   for(let attempt=0;attempt<6;attempt++){
    const rows=await sql(env).query("SELECT state,updated_at::text AS updated_at FROM dragon.dragon_game_states WHERE game_user_id=$1 LIMIT 1",[id]);
    if(!rows.length)return json({ok:false,error:"game_state_missing"},404);
    const current=rows[0].state||{};
    let state=advanceDragonStreak(current,todayUtc);
    const reconciled=reconcileDragonDailySpinClaims(state,todayUtc);
    state=reconciled.state;
    if(state!==current){
     const savedState=await persistDragonGameState(env,id,state,rows[0].updated_at);
     if(!savedState.length)continue;
     state=savedState[0].state;
     const syncedMissions=state.dailyMissions||{};
     if((Array.isArray(syncedMissions.rewardedIds)?syncedMissions.rewardedIds:[]).includes(missionId))return json({ok:true,claimed:false,alreadyClaimed:true,repairedSpins:reconciled.spinsAdded||0,state});
     continue;
    }
    const missions=state.dailyMissions&&typeof state.dailyMissions==="object"&&!Array.isArray(state.dailyMissions)?state.dailyMissions:{};
    if(String(missions.date||"")!==todayUtc)return json({ok:false,error:"mission_not_ready",state},409);
    const claimedIds=Array.isArray(missions.claimedIds)?missions.claimedIds:[];
    const rewardedIds=Array.isArray(missions.rewardedIds)?missions.rewardedIds:[];
    if(rewardedIds.includes(missionId)||claimedIds.includes(missionId))return json({ok:true,claimed:false,alreadyClaimed:true,state});
    if(Number(missions[definition.metric]||0)<definition.target)return json({ok:false,error:"mission_not_complete",state},409);
    const storedWeek=String(state.weeklyWindowUtcStart||"");
    const weeklyBase=storedWeek===weekStartUtc?Number(state.weeklyPoints||0):(storedWeek?0:Number(state.weeklyPoints||0));
    const nextMissions={...missions,claimedIds:[...new Set([...claimedIds,missionId])],rewardedIds:[...new Set([...rewardedIds,missionId])]};
    const nextState={...state,points:Number(state.points||0)+definition.xp,weeklyPoints:weeklyBase+definition.xp,weeklyWindowUtcStart:weekStartUtc,wheelExtraSpins:Math.max(0,Math.floor(Number(state.wheelExtraSpins)||0))+definition.spins,dailyMissions:nextMissions};
    const savedState=await persistDragonGameState(env,id,nextState,rows[0].updated_at);
    if(savedState.length){await awardDragonMilestones(env,id);return json({ok:true,claimed:true,reward:{missionId,xp:definition.xp,spins:definition.spins},state:savedState[0].state});}
   }
   return json({ok:false,error:"state_conflict"},409);
  }
  if(b.action==="profile"||b.action==="load_state"){
   const accountRowsResult=await accountRows(env,"dragon",id),account=accountRowsResult[0];
   if(!account)return json({ok:false,error:"account_not_found"},401);
   await awardDragonForms(env,id);
   const saved=await sql(env).query("SELECT state,updated_at::text AS updated_at FROM dragon.dragon_game_states WHERE game_user_id=$1 LIMIT 1",[id]);
   let state=saved[0]?.state||null;
   if(state){
    let stateChanged=false;
    const weekStartUtc=utcWeekStartKey();
    const storedWeek=String(state.weeklyWindowUtcStart||"");
    if(storedWeek!==weekStartUtc){
     state={...state,weeklyPoints:storedWeek?0:Number(state.weeklyPoints||0),weeklyWindowUtcStart:weekStartUtc};
     stateChanged=true;
    }
    const todayUtc=new Date().toISOString().slice(0,10);
    const advancedState=advanceDragonStreak(state,todayUtc);
    if(advancedState!==state){
     state=advancedState;
     stateChanged=true;
    }
    const spinReconciliation=reconcileDragonDailySpinClaims(state,todayUtc);
    if(spinReconciliation.changed){
     state=spinReconciliation.state;
     stateChanged=true;
    }
    if(stateChanged){
     const persisted=await sql(env).query("UPDATE dragon.dragon_game_states SET state=($2::jsonb-'duelsPaused')||jsonb_build_object('duelsPaused',COALESCE(state->'duelsPaused','false'::jsonb)),updated_at=now() WHERE game_user_id=$1 AND coalesce(state->>'duelsPlayed','0')=coalesce($2::jsonb->>'duelsPlayed','0') AND (state->>'seasonStartUtc') IS NOT DISTINCT FROM ($2::jsonb->>'seasonStartUtc') AND updated_at IS NOT DISTINCT FROM $3::timestamptz RETURNING state",[id,JSON.stringify(state),saved[0]?.updated_at??null]);
     if(persisted.length)state=persisted[0].state;
     else{const refreshed=await sql(env).query("SELECT state FROM dragon.dragon_game_states WHERE game_user_id=$1 LIMIT 1",[id]);if(refreshed.length)state=refreshed[0].state;}
    }
    await awardDragonMilestones(env,id);
   }
   const user={username:account.username,first_name:account.display_name,points:Number(state?.points||0),feeds:Number(state?.feeds||0),streak:Number(state?.streak||1),photo_url:account.avatar_data_url||"",is_account:true};
   return json({ok:true,user,account:publicAccount(account),state,updatedAt:saved[0]?.updated_at||null});
  }
  if(b.action==="save_state"){
   const input=b.state;
   if(!input||typeof input!=="object"||Array.isArray(input))return json({ok:false,error:"invalid_state"},400);
   let savedState=[];
   for(let saveAttempt=0;saveAttempt<8;saveAttempt++){
   const clean={...input}; delete clean.duelsPaused;
   const previousRows=await sql(env).query("SELECT state,updated_at::text AS updated_at FROM dragon.dragon_game_states WHERE game_user_id=$1 LIMIT 1",[id]);
   const previousState=previousRows[0]?.state||{};
   // Never reject an unrelated save because the browser has an older duel counter.
   // Server-confirmed duel counters and balances are restored from previousState below.
   if(previousState.seasonStartUtc && clean.seasonStartUtc!==previousState.seasonStartUtc) return json({ok:false,error:"season_changed",message:"Nueva temporada. Vuelve a abrir el juego."},409);
   // Merge monotonic progress from the current database state before saving a full client snapshot.
   // Points, weekly points and fury are merged monotonically; server-owned duel progress is
   // restored from previousState below so stale browser snapshots cannot roll it back.
   clean.points=Math.max(Number(clean.points||0),Number(previousState.points||0));
   clean.fury=Math.max(Number(clean.fury||0),Number(previousState.fury||0));
   const activeWeek=utcWeekStartKey();
   if(String(previousState.weeklyWindowUtcStart||"")===activeWeek){
    clean.weeklyWindowUtcStart=activeWeek;
    clean.weeklyPoints=Math.max(Number(clean.weeklyPoints||0),Number(previousState.weeklyPoints||0));
   }
   const previousMissions=previousState.dailyMissions&&typeof previousState.dailyMissions==="object"?previousState.dailyMissions:{};
   const incomingMissions=clean.dailyMissions&&typeof clean.dailyMissions==="object"?clean.dailyMissions:{};
   if(String(previousMissions.date||"")>String(incomingMissions.date||"")){
    clean.dailyMissions=previousMissions;
   }else if(previousMissions.date&&previousMissions.date===incomingMissions.date){
    clean.dailyMissions={
     ...incomingMissions,
     claimedIds:[...new Set([...(Array.isArray(previousMissions.claimedIds)?previousMissions.claimedIds:[]),...(Array.isArray(incomingMissions.claimedIds)?incomingMissions.claimedIds:[])])],
     rewardedIds:Array.isArray(previousMissions.rewardedIds)?previousMissions.rewardedIds:[],
     minigamesWonToday:Math.max(Number(previousMissions.minigamesWonToday||0),Number(incomingMissions.minigamesWonToday||0)),
     duelsWonToday:Math.max(Number(previousMissions.duelsWonToday||0),Number(incomingMissions.duelsWonToday||0)),
     duelsPlayedToday:Math.max(Number(previousMissions.duelsPlayedToday||0),Number(incomingMissions.duelsPlayedToday||0)),
     actionsDoneToday:Math.max(Number(previousMissions.actionsDoneToday||0),Number(incomingMissions.actionsDoneToday||0)),
     maxComboToday:Math.max(Number(previousMissions.maxComboToday||0),Number(incomingMissions.maxComboToday||0))
    };
   }
   const priorGames=previousState.minigames&&typeof previousState.minigames==="object"?previousState.minigames:{};
   const nextGames=clean.minigames&&typeof clean.minigames==="object"?{...clean.minigames}:{};
   for(const gameKey of ["quiz","food","memory","reflex"]){
    const prior=priorGames[gameKey]&&typeof priorGames[gameKey]==="object"?priorGames[gameKey]:{};
    const next=nextGames[gameKey]&&typeof nextGames[gameKey]==="object"?nextGames[gameKey]:{};
    const priorDay=String(prior.dailyWindowUtcDay||"");
    const nextDay=String(next.dailyWindowUtcDay||"");
    if(priorDay>nextDay)nextGames[gameKey]=prior;
    else if(priorDay&&priorDay===nextDay){
     const priorBest=Number(prior.fastestMs),nextBest=Number(next.fastestMs);
     nextGames[gameKey]={
      ...next,
      dailyLevel:Math.max(Number(prior.dailyLevel||1),Number(next.dailyLevel||1)),
      fastestMs:Number.isFinite(priorBest)&&priorBest>0&&Number.isFinite(nextBest)&&nextBest>0?Math.min(priorBest,nextBest):Number.isFinite(priorBest)&&priorBest>0?prior.fastestMs:next.fastestMs
     };
    }
   }
   if(Object.keys(nextGames).length)clean.minigames=nextGames;
   const priorActions=previousState.dailyActions&&typeof previousState.dailyActions==="object"?previousState.dailyActions:{};
   const nextActions=clean.dailyActions&&typeof clean.dailyActions==="object"?clean.dailyActions:{};
   clean.dailyActions={...nextActions};
   for(const actionKey of ["checkin","gift","feed","train","pet"]){
    if(String(priorActions[actionKey]||"")>String(nextActions[actionKey]||""))clean.dailyActions[actionKey]=priorActions[actionKey];
   }
   if(!previousState.seasonStartUtc) delete clean.seasonStartUtc;
   // Slot version is server-owned; preserve the stored value below instead of rejecting unrelated saves.
   const activeMilestoneCycle=dragonMilestoneCycleStartUtc();
   if(previousState.milestoneCycleStartUtc&&previousState.milestoneCycleStartUtc!==activeMilestoneCycle)await awardDragonMilestones(env,id,previousState.milestoneCycleStartUtc);
   for(const k of ["slotVersion","bonusDuels","bonusDuelDate","lastWheelDate","wheelExtraSpins","streakRewardClaimedDate","streakRewardAppliedDate","dailyPushDate","milestoneStats","milestoneCycleStartUtc","milestoneProcessedDuels","unlockedDragonForms","equippedDragonForm"])clean[k]=previousState[k];
   const milestoneCycle=dragonMilestoneCycleStartUtc();
   const priorMilestones=String(previousState.milestoneCycleStartUtc||"")===milestoneCycle?(previousState.milestoneStats||{}):{};
   clean.milestoneCycleStartUtc=milestoneCycle;
   clean.milestoneStats={
    duelsPlayed:Number(priorMilestones.duelsPlayed||0),
    duelsWon:Number(priorMilestones.duelsWon||0),
    consecutiveWins:Number(priorMilestones.consecutiveWins||0),
    bestConsecutiveWins:Number(priorMilestones.bestConsecutiveWins||0),
    pointsPeak:Math.max(Number(priorMilestones.pointsPeak||0),Number(clean.points||0)),
    streakPeak:Math.max(Number(priorMilestones.streakPeak||0),Number(clean.streak||0))
   };
   if(new Date().toISOString().slice(0,10)>='2026-12-24'){
    const balance=Number(previousState.duelBalance||0), diff=balance-Number(clean.duelBalance||0);
    clean.duelBalance=balance;
    clean.points=Math.max(0,Number(clean.points)+diff);
    clean.weeklyPoints=Math.max(0,Number(clean.weeklyPoints)+diff);
    for(const k of ['duelsPlayed','duelsWon'])clean[k]=previousState[k]||0;
    if(clean.dailyMissions&&previousState.dailyMissions?.date===clean.dailyMissions.date)clean.dailyMissions.duelsWonToday=previousState.dailyMissions.duelsWonToday||0;
   }
   const previousLastActiveDate=String(previousState.lastActiveDate||"");
   const incomingLastActiveDate=String(clean.lastActiveDate||"");
   if(isUtcDateKey(previousLastActiveDate)){
    if(!isUtcDateKey(incomingLastActiveDate)||incomingLastActiveDate<previousLastActiveDate){
     for(const key of ["streak","streakCycleDay","lastActiveDate","streakRewardClaimedDate"]){
      if(previousState[key]!==undefined)clean[key]=previousState[key];
     }
    }else if(incomingLastActiveDate===previousLastActiveDate){
     clean.streak=previousState.streak??clean.streak;
     clean.streakCycleDay=previousState.streakCycleDay??clean.streakCycleDay;
     if(previousState.streakRewardClaimedDate&&(!clean.streakRewardClaimedDate||clean.streakRewardClaimedDate<previousState.streakRewardClaimedDate)){
      clean.streakRewardClaimedDate=previousState.streakRewardClaimedDate;
     }
    }
   }
   const previousMinigames=previousState.minigames&&typeof previousState.minigames==="object"&&!Array.isArray(previousState.minigames)?previousState.minigames:{};
   const incomingMinigames=clean.minigames&&typeof clean.minigames==="object"&&!Array.isArray(clean.minigames)?clean.minigames:{};
   for(const key of ["quiz","food","memory","reflex"]){
    const before=previousMinigames[key]||{};
    const after=incomingMinigames[key]||{};
    if(Number(after.arcadeWins||0)>Number(before.arcadeWins||0)||Number(after.arcadeBestScore||0)>Number(before.arcadeBestScore||0)){
     return json({ok:false,error:"mode_removed",message:"El modo Contrarreloj ya no está disponible. Recarga el juego."},410);
    }
   }
   if(clean.minigames&&typeof clean.minigames==="object"&&!Array.isArray(clean.minigames)){
    const cleanedMinigames={...clean.minigames};
    for(const [key,value] of Object.entries(cleanedMinigames)){
     if(value&&typeof value==="object"&&!Array.isArray(value)){
      const progress={...value};
      delete progress.arcadeWins;
      delete progress.arcadeBestScore;
      cleanedMinigames[key]=progress;
     }
    }
    clean.minigames=cleanedMinigames;
   }
   const weekStartUtc=utcWeekStartKey();
   const storedWeek=String(clean.weeklyWindowUtcStart||"");
   if(storedWeek&&storedWeek!==weekStartUtc)clean.weeklyPoints=0;
   clean.weeklyWindowUtcStart=weekStartUtc;
   for(const key of ["passwordHash","rivals","playerName","username","avatarIcon","avatarPhotoDataUrl","avatarPhotoSizeKb","neriumUsername","neriumConnected","accountCreated"])delete clean[key];
   const points=Number(clean.points),weekly=Number(clean.weeklyPoints);
   if(!Number.isFinite(points)||points<0||points>1000000000||!Number.isFinite(weekly)||weekly<0||weekly>1000000000)return json({ok:false,error:"invalid_score"},400);
   const serialized=JSON.stringify(clean);
   if(serialized.length>60000)return json({ok:false,error:"state_too_large"},413);
   savedState=await sql(env).query("INSERT INTO dragon.dragon_game_states (game_user_id,state,updated_at) VALUES ($1,$2::jsonb,now()) ON CONFLICT (game_user_id) DO UPDATE SET state=EXCLUDED.state||jsonb_build_object('duelsPaused',COALESCE(dragon_game_states.state->'duelsPaused','false'::jsonb)),updated_at=now() WHERE dragon_game_states.updated_at IS NOT DISTINCT FROM $3::timestamptz RETURNING updated_at",[id,serialized,previousRows[0]?.updated_at??null]);
   if(savedState.length)break;
   if(saveAttempt===7){
    console.warn("[DRAGON SAVE] optimistic lock exhausted",{gameUserId:id,attempts:8});
    return json({ok:false,error:"state_conflict",message:"El servidor ha conservado el progreso más reciente. Vuelve a intentarlo."},409);
   }
   await new Promise(resolve=>setTimeout(resolve,Math.min(400,35*(2**saveAttempt))));
   }
   await awardDragonMilestones(env,id);
   return json({ok:true,updatedAt:savedState[0].updated_at});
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
export default {async fetch(request,env,ctx){
 const p=new URL(request.url).pathname;
 if(p==='/api/internal/news'&&request.method==='POST')return publish(request,env,sql(env),ctx);
 if(p==="/health"){
  const configured=Boolean(env.DATABASE_URL&&env.ACCOUNT_SESSION_SECRET);
  if(!configured)return json({ok:false,service:"NERIUM DRAGON",configured:false,ready:false,database:false,accountSchema:false},503);
  try{
   await sql(env).query("SELECT 1 FROM dragon.dragon_accounts LIMIT 0");
   await sql(env).query("SELECT 1 FROM dragon.dragon_recovery_codes LIMIT 0");
   await sql(env).query("SELECT 1 FROM dragon.dragon_game_states LIMIT 0");
   await sql(env).query("SELECT 1 FROM dragon.dragon_duel_history LIMIT 0");
   await sql(env).query("SELECT mid FROM dragon.dragon_matches LIMIT 0");
   await sql(env).query("SELECT gift_key FROM dragon.dragon_gifts LIMIT 0");
   await sql(env).query("SELECT item_key FROM dragon.dragon_inbox_items LIMIT 0");
   return json({arenaReady:!!env.DRAGON_PUSH_KEYS,arenaLive:new Date().toISOString().slice(0,10)>="2026-12-24",ok:true,service:"NERIUM DRAGON",configured:true,ready:true,database:true,accountSchema:true,duelHistory:true,rewardInbox:true});
  }catch(error){
   console.error("[NERIUM HEALTH] database schema check failed",error?.message||"service error");
   return json({ok:false,service:"NERIUM DRAGON",configured:true,ready:false,database:false,accountSchema:false},503);
  }
 }
 if(p==="/api/account")return accountApi(request,env,"dragon");
 if(p==="/api/game")return game(request,env,ctx);
 return Response.redirect("https://canaltelegram666-afk.github.io/nerium-games-public/mascota/",302);
}, async scheduled(controller,env,ctx){
 const weekStartUtc=utcWeekStartKey(new Date(controller.scheduledTime));
 const date=new Date(controller.scheduledTime);
 try{if(date.toISOString().slice(0,10)>='2026-12-24')await tick(env,sql(env))}
 finally{
  if(date.getUTCDay()===1&&date.getUTCHours()===0&&date.getUTCMinutes()===0){
   const cycleStartUtc=utcWeekStartKey(new Date(date.getTime()-1));
   const previousMilestoneCycle=previousDragonMilestoneCycleStartUtc(date);
   if(previousMilestoneCycle)await awardAllDragonMilestones(env,previousMilestoneCycle);
   const nextMonday=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()+7));
   const doubleRewards=nextMonday.getUTCMonth()!==date.getUTCMonth();
   // No conceder ciclos anteriores al inicio acordado del sistema de recompensas.
   if(cycleStartUtc>="2026-12-28"){
    await awardDragonRankRewards(env,cycleStartUtc,doubleRewards);
    await awardDragonRankFrames(env,cycleStartUtc);
   }
   await resetDragonSeason(env,weekStartUtc);
  }
 }
}};

