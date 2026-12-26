import {buildPushPayload} from '@block65/webcrypto-web-push'
import {cards} from '../../../dragon-gameboost/src/data/trivia.ts'
const start='2026-12-24'
const enabled=()=>new Date().toISOString().slice(0,10)>=start
function sample(n){
 if(!Number.isInteger(n)||n<1)throw new Error('Invalid random range')
 const limit=Math.floor(0x100000000/n)*n
 let value
 do{value=crypto.getRandomValues(new Uint32Array(1))[0]}while(value>=limit)
 return value%n
}
function shuffle(items){
 const a=items.slice()
 for(let n=a.length;n>1;n--){const j=sample(n);[a[n-1],a[j]]=[a[j],a[n-1]]}
 return a
}
const DUEL_MODES = [
 {id:'classic',label:'Duelo clásico',timeLimitSeconds:0},
 {id:'random',label:'Duelo aleatorio',timeLimitSeconds:0},
 {id:'thematic',label:'Duelo temático',timeLimitSeconds:0},
 {id:'timed',label:'Duelo contrarreloj',timeLimitSeconds:15},
 {id:'survival',label:'Duelo supervivencia',timeLimitSeconds:20}
]
const questionKey=q=>String(q.id??(q.prompt+'\\u0000'+q.answer))
const eligibleCards=cards.filter(q=>{
 const distractors=Array.isArray(q.others)?[...new Set(q.others.filter(x=>x!==q.answer))]:[]
 return (q.tier===0||q.tier===1)&&typeof q.prompt==='string'&&typeof q.answer==='string'&&distractors.length>=3
})
function availableCards(category,used){
 return eligibleCards.filter(q=>(!category||q.category===category)&&!used.has(questionKey(q)))
}
function pickQuestion(category,used){
 const pool=availableCards(category,used)
 if(!pool.length)throw new Error('No hay preguntas suficientes sin repetir')
 const q=pool[sample(pool.length)]
 const distractors=shuffle([...new Set(q.others.filter(x=>x!==q.answer))]).slice(0,3)
 if(distractors.length!==3)throw new Error('La pregunta no tiene cuatro respuestas distintas')
 const key=questionKey(q)
 used.add(key)
 return {kind:'quiz',title:q.category,prompt:q.prompt,options:shuffle([q.answer,...distractors]),solution:[q.answer],category:q.category,difficulty:q.tier===0?'Fácil':'Intermedia',questionKey:key}
}
export function generate(count=8,preset=null){
 const mode=preset?.mode||DUEL_MODES[sample(DUEL_MODES.length)]
 const categories=shuffle([...new Set(eligibleCards.map(q=>q.category).filter(Boolean))])
 if(!categories.length)throw new Error('No hay preguntas disponibles')
 const used=new Set(preset?.excludeKeys||[])
 const retryCategory=count===1?preset?.category||null:null
 let fixedCategory=null
 if(mode.id==='thematic'){
  const candidates=categories.filter(category=>availableCards(category,used).length>=count)
  fixedCategory=preset?.category||candidates[sample(candidates.length)]
  if(!fixedCategory||availableCards(fixedCategory,used).length<count)throw new Error('No hay ocho preguntas temáticas distintas para esta categoría')
 }
 const rounds=[]
 const classicOrder=shuffle(categories)
 for(let i=0;i<count;i++){
  let category=retryCategory||fixedCategory
  if(!category&&mode.id==='random'){
   const available=categories.filter(c=>availableCards(c,used).length>0)
   category=available[sample(available.length)]
  }else if(!category){
   const available=classicOrder.filter(c=>availableCards(c,used).length>0)
   category=available.length?available[i%available.length]:null
  }
  if(!category)throw new Error('No hay suficientes preguntas distintas para completar el duelo')
  const round=pickQuestion(category,used)
  round.id=crypto.randomUUID()
  round.mode=mode.id
  round.modeLabel=mode.label
  round.timeLimitSeconds=mode.timeLimitSeconds
  if(i===0&&!preset)round.prompt=mode.label.toUpperCase()+(mode.timeLimitSeconds?' · '+mode.timeLimitSeconds+' SEGUNDOS POR PREGUNTA':'')+'\n'+round.prompt
  else if(mode.timeLimitSeconds)round.prompt='TIEMPO LÍMITE: '+mode.timeLimitSeconds+' SEGUNDOS\\n'+round.prompt
  rounds.push(round)
 }
 return rounds
}
function allowed(s){
 try{const u=new URL(s.endpoint);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&
 /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)*notify\.windows\.com|(?:[\w-]+\.)*push\.services\.mozilla\.com)$/.test(u.hostname)&&s.endpoint.length<2048&&/^[\w-]{87}$/.test(s.keys.p256dh)&&/^[\w-]{22}$/.test(s.keys.auth)}catch{return false}
}
function readPushKeys(env){
 try {
  const k=typeof env.DRAGON_PUSH_KEYS==='string'?JSON.parse(env.DRAGON_PUSH_KEYS):env.DRAGON_PUSH_KEYS
  if(k&&/^(mailto:|https:\/\/)/.test(k.subject)&&/^[A-Za-z0-9_-]{87}$/.test(k.publicKey)&&/^[A-Za-z0-9_-]{43}$/.test(k.privateKey))return k
 }catch{}
 return null
}
async function push(env,db,type,users,data){
 const stats={registered:0,attempted:0,accepted:0,skipped:0,expired:0,authRejected:0,failed:0,configurationError:false,statuses:{},exceptions:{}}
 const keys=readPushKeys(env)
 if(!keys){stats.configurationError=true;console.warn('dragon push summary',type,JSON.stringify(stats));return stats}
 try{
  const rows=await db.query("SELECT subscription,prefs FROM community.dragon_devices WHERE ($1::boolean OR uid::text IN (SELECT jsonb_array_elements_text($2::jsonb)))",[type==='news',JSON.stringify(users)])
  stats.registered=rows.length
  for(let i=0;i<rows.length;i+=8)await Promise.all(rows.slice(i,i+8).map(async({subscription:s,prefs:p})=>{
   let stage='preferences'
   try{
    p=p||{}
    if(!allowed(s)||p._pushInvalid===true||(type!=='challenge'&&p[type]===false)||(['daily','streak','reward'].includes(type)&&p[type]!==true)){stats.skipped++;return}
    if(type!=='challenge'&&p.from&&p.to&&p.from!==p.to){
     const t=new Intl.DateTimeFormat('es-ES',{timeZone:p.zone||'Europe/Madrid',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())
     if(p.from<p.to?t>=p.from&&t<p.to:t>=p.from||t<p.to){stats.skipped++;return}
    }
    stats.attempted++
    stage='encrypt'
    const payload=await buildPushPayload({data:{...data,type},options:{ttl:type==='reminder'?900:3600,urgency:'high'}},s,keys)
    stage='send'
    const headers=new Headers(payload.headers)
    // Workers calculates Content-Length from the binary request body.
    headers.delete('content-length')
    const body=payload.body instanceof Uint8Array?payload.body.slice().buffer:payload.body
    const r=await fetch(s.endpoint,{method:'POST',headers,body,redirect:'manual'})
    stats.statuses[r.status]=(stats.statuses[r.status]||0)+1
    if(r.ok)stats.accepted++
    else{
     stats.failed++
     if([404,410].includes(r.status))stats.expired++
     if([401,403].includes(r.status))stats.authRejected++
     if([403,404,410].includes(r.status)){try{await db.query("UPDATE community.dragon_devices SET prefs=prefs||jsonb_build_object('_pushInvalid',true) WHERE endpoint=$1 AND subscription=$2::jsonb",[s.endpoint,JSON.stringify(s)])}catch(e){console.warn('dragon push invalid marker failed',e?.name||'Error')}}
     console.warn('dragon push rejected',type,r.status)
    }
   }catch(e){stats.failed++;const reason=stage+':'+(e?.name||'Error');stats.exceptions[reason]=(stats.exceptions[reason]||0)+1;console.warn('dragon push exception',type,stage,e?.name||'Error',String(e?.message||'').replace(/https?:\/\/[^\s]+/g,'[url]').slice(0,200))}
  }))
 }catch(e){stats.failed++;console.warn('dragon push lookup failed',type,e?.name||'Error')}
 console.log('dragon push summary',type,JSON.stringify(stats))
 return stats
}
export async function publish(request,env,db,ctx){
 if(!env.DRAGON_ACHIEVEMENT_SECRET||request.headers.get('authorization')!=='Bearer '+env.DRAGON_ACHIEVEMENT_SECRET)return new Response('Forbidden',{status:403})
 const {id,body,test}=await request.json()
 if(!/^staff-\d+$/.test(id)||typeof body!=='string'||!body.trim()||body.length>900)return new Response('Invalid',{status:400})
 // Keep the in-app announcement and send a push to registered devices that have not disabled updates.
 if(test===true)return Response.json({ok:true,published:false,test:true,inApp:true,push:null})
 const added=await db.query(`WITH removed AS (
  DELETE FROM community.dragon_news WHERE id<>$1
 ), published AS (
  INSERT INTO community.dragon_news(id,body) VALUES($1,$2)
  ON CONFLICT(id) DO UPDATE SET body=EXCLUDED.body,published=now()
  RETURNING id
 ) SELECT id FROM published`,[id,body])
 if(added.length>0)ctx.waitUntil(push(env,db,'news',[],{title:'📢 Nueva actualización de NERIUM',body:'Hay una nueva actualización. Entra en NERIUM y pulsa «Ir a ver» para consultar los cambios.'}))
 return Response.json({ok:true,published:added.length>0,duplicate:false,inApp:true,push:added.length>0?'queued':null})
}

async function alertPlayers(env,db,result,mid){
 let match
 try{
  const rows=await db.query(`SELECT m.a::text AS a,m.b::text AS b,m.sa,m.sb,m.da,m.db,m.expires,
   coalesce(nullif(a.display_name,''),a.username,'Un jugador') AS name_a,
   coalesce(nullif(b.display_name,''),b.username,'Un jugador') AS name_b
   FROM community.dragon_matches m JOIN community.dragon_accounts a ON a.game_user_id=m.a
   JOIN community.dragon_accounts b ON b.game_user_id=m.b WHERE m.mid=$1`,[mid])
  match=rows[0]
 }catch(e){console.warn('dragon push match lookup failed',e?.name||'Error')}
 const rival=uid=>match?(String(uid)===match.a?match.name_b:match.name_a):'Otro jugador'
 const name=uid=>String(rival(uid)).replace(/[\r\n]/g,' ').slice(0,60)
 if(result.notify)await push(env,db,'challenge',[result.notify],{mid,title:'⚔️ Nuevo desafío',body:name(result.notify)+' te ha retado. El retador responde primero; te avisaremos cuando sea tu turno.'})
 if(result.turn)await push(env,db,'turn',[result.turn],{mid,title:'⚔️ Tu turno en el duelo',body:'Tu rival ha respondido. Tienes 1 hora para responder tu turno.'})
 if(result.remind)await push(env,db,'reminder',[result.remind],{mid,title:'⏳ Tu turno está por terminar',body:'Tu turno contra '+name(result.remind)+' caduca en menos de 15 minutos. ¡Responde ahora!'})
 if(result.done)for(const uid of result.done){
  const mine=match&&String(uid)===match.a
  const delta=match?Number(mine?match.da:match.db):null
  const detail=delta===null?'Consulta tu resultado.':delta>0?'¡Has ganado! +'+delta+' XP.':delta<0?'Has perdido '+Math.abs(delta)+' XP.':'Consulta el resultado y tus XP.'
  await push(env,db,'result',[uid],{mid,title:'🏆 ¡Tu duelo ha terminado!',body:'Duelo contra '+name(uid)+'. '+detail})
 }
}
export async function tick(env,db){
 const [row]=await db.query('SELECT community.dragon_tick() AS events')
 for(const e of row.events)await alertPlayers(env,db,e,e.mid)
 // One-time queued holiday push. It is processed independently of the daily activity window.
 if(readPushKeys(env)){
  const [announcement]=await db.query(`UPDATE community.dragon_push_announcements
   SET claimed_at=now()
   WHERE id='navidad-2026' AND sent_at IS NULL
    AND (claimed_at IS NULL OR claimed_at<now()-interval '20 minutes')
   RETURNING id,title,body`)
  if(announcement){
   const delivery=await push(env,db,'news',[],{title:announcement.title,body:announcement.body})
   await db.query("UPDATE community.dragon_push_announcements SET sent_at=now(),delivery=$2::jsonb WHERE id=$1",[announcement.id,JSON.stringify(delivery)])
   console.log('dragon holiday announcement processed',JSON.stringify({id:announcement.id,registered:delivery.registered,attempted:delivery.attempted,accepted:delivery.accepted,skipped:delivery.skipped,failed:delivery.failed}))
  }
 }
 // Como máximo un aviso de actividad por jugador y día, solo con consentimiento explícito.
 const hour=new Date().getUTCHours()
 if(hour<18||hour>=21||!readPushKeys(env))return
 const candidates=await db.query(`WITH eligible AS (
  SELECT g.game_user_id, CASE
   WHEN coalesce((g.state->>'streak')::int,0)>0
    AND g.state->>'lastActiveDate'=to_char((now() AT TIME ZONE 'UTC')::date-1,'YYYY-MM-DD')
    AND EXISTS(SELECT 1 FROM community.dragon_devices d WHERE d.uid=g.game_user_id AND d.prefs->>'streak'='true' AND coalesce(d.prefs->>'_pushInvalid','false')<>'true') THEN 'streak'
   WHEN coalesce((g.state->>'streak')::int,0)>0
    AND g.state->>'lastActiveDate'=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')
    AND g.state->>'streakRewardClaimedDate' IS DISTINCT FROM to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')
    AND EXISTS(SELECT 1 FROM community.dragon_devices d WHERE d.uid=g.game_user_id AND d.prefs->>'reward'='true' AND coalesce(d.prefs->>'_pushInvalid','false')<>'true') THEN 'reward'
   WHEN coalesce(g.state->>'lastActiveDate','')<>'' AND g.state->>'lastActiveDate'<to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')
    AND EXISTS(SELECT 1 FROM community.dragon_devices d WHERE d.uid=g.game_user_id AND d.prefs->>'daily'='true' AND coalesce(d.prefs->>'_pushInvalid','false')<>'true') THEN 'daily'
   END AS kind
  FROM community.dragon_game_states g
  WHERE g.state->>'dailyPushDate' IS DISTINCT FROM to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')
 ) SELECT game_user_id::text AS uid,kind FROM eligible WHERE kind IS NOT NULL`)
 const messages={
  daily:{title:'🐉 Tu Dragón te espera',body:'Hace tiempo que no visitas tu Dragón. Entra y completa tus actividades.'},
  streak:{title:'🔥 Cuida tu racha',body:'Visita a tu Dragón antes del reinicio diario para mantener tu racha.'},
  reward:{title:'🎁 Recompensa diaria',body:'Revisa tu recompensa de racha y completa las actividades de hoy.'}
 }
 for(const {uid,kind} of candidates){
  const claimed=await db.query(`UPDATE community.dragon_game_states SET state=state||jsonb_build_object('dailyPushDate',to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')) WHERE game_user_id=$1 AND state->>'dailyPushDate' IS DISTINCT FROM to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD') RETURNING game_user_id`,[uid])
  if(!claimed.length)continue
  const delivery=await push(env,db,kind,[uid],messages[kind])
  if(delivery.attempted===0&&!delivery.failed)await db.query(`UPDATE community.dragon_game_states SET state=state-'dailyPushDate' WHERE game_user_id=$1 AND state->>'dailyPushDate'=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD')`,[uid])
 }
}
export async function arena(env,db,id,b,ctx){
 const live=enabled()
 if(b.action==='device'){
  const s=b.subscription,p={...(b.prefs||{})};delete p._pushInvalid
  if(!allowed(s)||JSON.stringify(s).length>3000||JSON.stringify(p).length>500)return {error:'device'}
  if(b.check===true){
   const rows=await db.query("SELECT prefs FROM community.dragon_devices WHERE uid=$1 AND endpoint=$2",[id,s.endpoint])
   return {ok:true,registered:rows.length>0,renew:rows[0]?.prefs?._pushInvalid===true}
  }
  if(b.remove)await db.query("DELETE FROM community.dragon_devices WHERE uid=$1 AND endpoint=$2",[id,s.endpoint])
  else await db.query("INSERT INTO community.dragon_devices(uid,endpoint,subscription,prefs) VALUES($1,$2,$3,$4) ON CONFLICT(endpoint) DO UPDATE SET uid=EXCLUDED.uid,subscription=EXCLUDED.subscription,prefs=EXCLUDED.prefs",[id,s.endpoint,JSON.stringify(s),JSON.stringify(p)])
  if(!b.remove&&typeof b.previousEndpoint==='string'&&b.previousEndpoint.length<2048&&b.previousEndpoint!==s.endpoint)await db.query("UPDATE community.dragon_devices SET prefs=prefs||jsonb_build_object('_pushInvalid',true) WHERE uid=$1 AND endpoint=$2",[id,b.previousEndpoint])
  return {ok:true}
 }
 if(b.action==='inbox'){
  const [row]=await db.query(`SELECT
   (SELECT jsonb_agg(n ORDER BY published DESC) FROM (SELECT * FROM community.dragon_news ORDER BY published DESC LIMIT 25)n) news,
   (SELECT jsonb_agg(x ORDER BY x.updated DESC) FROM (
    SELECT mid, a=$1 AS mine, p.display_name AS name,p.username, sent,expires,finished,tiebreaker_started,turn_uid=$1 AS my_turn,CASE WHEN tiebreaker_started THEN 8 ELSE 5 END AS total_steps,coalesce(finished,sent,created) updated,
    CASE WHEN a=$1 THEN aa ELSE bb END AS step,
    CASE WHEN a=$1 THEN bb ELSE aa END AS rival_step,
    round_pause_until,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN sa ELSE sb END END score,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN sb ELSE sa END END against,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN ta ELSE tb END END AS ms,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN tb ELSE ta END END AS rival_ms,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN dice_a ELSE dice_b END END AS dice,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN dice_b ELSE dice_a END END AS rival_dice,
    CASE WHEN a=$1 THEN da ELSE db END AS xp
    FROM community.dragon_matches m JOIN community.dragon_accounts p ON p.game_user_id=CASE WHEN a=$1 THEN b ELSE a END
    WHERE (a=$1 OR (b=$1 AND sent IS NOT NULL)) AND (sent IS NOT NULL OR finished IS NULL)
    AND created>=date_trunc('week',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    AND NOT (coalesce((SELECT state->'hiddenDragonDuels' FROM community.dragon_game_states WHERE game_user_id=$1),'[]'::jsonb) ? m.mid::text))x) matches,
    (SELECT count(*)::int FROM community.dragon_matches WHERE a=$1 AND created>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') used,
    (SELECT jsonb_build_object('balance',coalesce((state->>'duelBalance')::int,0),'played',state->'duelsPlayed','won',state->'duelsWon','wins',CASE WHEN state->'dailyMissions'->>'date'=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD') THEN state->'dailyMissions'->'duelsWonToday' END) FROM community.dragon_game_states WHERE game_user_id=$1) stats`,[id])
  return {ok:true,live,key:readPushKeys(env)?.publicKey||null,...row}
 }
 if(b.action==='dismiss'){
  if(!/^\w{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(b.mid||''))return {error:'invalid'}
  const [row]=await db.query(`
   UPDATE community.dragon_game_states AS s
   SET state=jsonb_set(
     coalesce(s.state,'{}'::jsonb),
     '{hiddenDragonDuels}',
     coalesce(s.state->'hiddenDragonDuels','[]'::jsonb)||jsonb_build_array($2::text),
     true
   ),
   updated_at=now()
   WHERE s.game_user_id=$1
     AND EXISTS(
       SELECT 1 FROM community.dragon_matches m
       WHERE m.mid=$2::uuid AND m.finished IS NOT NULL AND $1 IN (m.a,m.b)
     )
   RETURNING s.game_user_id
  `,[id,b.mid])
  if(!row)return {error:'not_finished'}
  return {ok:true,hidden:true}
 }
 if(!live||!/^\w{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(b.mid))return {error:'inactive'}
 const mid=b.mid
 if(b.action==='start'||b.action==='answer'||b.action==='network'){
  const opening=b.action==='start',network=b.action==='network'
  if(!opening&&!network&&(!Number.isInteger(b.ms)||b.ms<1||b.ms>43200000||!Array.isArray(b.answer)||b.answer.length>5||!Number.isInteger(b.idx)||b.idx<0||b.idx>7||JSON.stringify(b.answer).length>600||typeof b.roundId!=='string'))return {error:'invalid'}
  if(network&&(!Number.isInteger(b.idx)||b.idx<0||b.idx>7||typeof b.roundId!=='string'))return {error:'invalid'}
  let preset=null
  if(network){
   const [current]=await db.query("SELECT rounds,rounds->($2::int)->>'mode' AS mode,rounds->($2::int)->>'modeLabel' AS label,(rounds->($2::int)->>'timeLimitSeconds')::int AS seconds,rounds->($2::int)->>'category' AS category FROM community.dragon_matches WHERE mid=$1 AND finished IS NULL",[mid,b.idx])
   if(current?.mode){
    const used=(Array.isArray(current.rounds)?current.rounds:[]).filter((_,i)=>i!==b.idx).map(r=>r?.questionKey).filter(Boolean)
    preset={mode:{id:current.mode,label:current.label||'Duelo',timeLimitSeconds:current.seconds||0},category:current.category||null,excludeKeys:used}
   }
  }
  let answer=b.answer,elapsed=b.ms
  if(!opening&&!network){
   const [current]=await db.query(`SELECT
    coalesce((rounds->($2::int)->>'timeLimitSeconds')::int,0) AS seconds,
    (answer_started_uid=$3 AND answer_started_idx=$2 AND answer_started_round_id=rounds->($2::int)->>'id' AND answer_started_at IS NOT NULL) AS timer_started,
    greatest(1,floor(extract(epoch FROM (clock_timestamp()-answer_started_at))*1000))::bigint AS server_elapsed
    FROM community.dragon_matches WHERE mid=$1 AND finished IS NULL`,[mid,b.idx,id])
   const limit=Number(current?.seconds||0)*1000
   if(limit>0){
    elapsed=Number(current?.server_elapsed||limit)
    if(!current?.timer_started||elapsed>limit)answer=[]
    elapsed=Math.min(limit,Math.max(1,elapsed))
   }
  }
  const args=opening?{rival:String(b.rival),rounds:generate()}:network?{idx:b.idx,roundId:b.roundId,round:generate(1,preset)[0]}:{idx:b.idx,answer,ms:elapsed,roundId:b.roundId}
  const [row]=await db.query('SELECT community.dragon_round($1,$2,$3,$4) AS reply',[id,b.action,mid,JSON.stringify(args)])
  if(row.reply.error)return row.reply
  if(row.reply.notify||row.reply.turn||row.reply.done)ctx.waitUntil(alertPlayers(env,db,row.reply,mid))
 }
 const [item]=await db.query(`SELECT a=$1 AS mine,expires,turn_uid::text AS turn_uid,
   CASE WHEN a=$1 THEN aa ELSE bb END AS idx,
   CASE WHEN a=$1 THEN bb ELSE aa END AS rival_idx,
   round_pause_until,tiebreaker_started,
   rounds->(CASE WHEN a=$1 THEN aa ELSE bb END)->>'id' AS round_id,
   (rounds->(CASE WHEN a=$1 THEN aa ELSE bb END))-'solution' AS task
   FROM community.dragon_matches
   WHERE mid=$2 AND (a=$1 OR (b=$1 AND sent IS NOT NULL)) AND finished IS NULL AND expires>now()`,[id,mid])
 if(!item)return {ok:true,mid,finished:true}
 const waiting=String(item.turn_uid)!==String(id)||(item.round_pause_until&&Date.now()<Date.parse(item.round_pause_until))
 if(waiting)return {ok:true,mid,wait:true,idx:Math.min(Number(item.idx),Number(item.rival_idx)),waitUntil:item.expires,turnUid:item.turn_uid,tiebreaker:!!item.tiebreaker_started}
 if(item.task&&!item.mine&&item.task.kind==='quiz')item.task.options.reverse()
 if(Number(item.task?.timeLimitSeconds||0)>0){
  await db.query(`UPDATE community.dragon_matches SET
   answer_started_at=CASE WHEN answer_started_uid IS DISTINCT FROM $2 OR answer_started_idx IS DISTINCT FROM $3 OR answer_started_round_id IS DISTINCT FROM $4 THEN clock_timestamp() ELSE answer_started_at END,
   answer_started_uid=$2,answer_started_idx=$3,answer_started_round_id=$4
   WHERE mid=$1 AND finished IS NULL AND turn_uid=$2
    AND (CASE WHEN a=$2 THEN aa ELSE bb END)=$3`,[mid,id,item.idx,item.round_id])
 }
 return {ok:true,mid,...item,roundId:item.round_id,tiebreaker:!!item.tiebreaker_started}
}
