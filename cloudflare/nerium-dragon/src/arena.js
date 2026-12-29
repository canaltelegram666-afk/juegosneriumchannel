import {buildPushPayload} from '@block65/webcrypto-web-push'
const start='2026-12-24'
const enabled=()=>new Date().toISOString().slice(0,10)>=start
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
    const payload=await buildPushPayload({data:{...data,type},options:{ttl:['challenge','turn'].includes(type)?120:type==='reminder'?900:3600,urgency:'high'}},s,keys)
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

function milestoneCycleStartUtc(date=new Date()) {
 const base=Date.UTC(2026,11,28);
 const today=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate());
 const days=Math.floor((today-base)/86400000);
 return new Date(base+Math.max(0,Math.floor(days/14))*14*86400000).toISOString().slice(0,10);
}
async function alertPlayers(env,db,result,mid){
 let match
 try{
  const rows=await db.query(`SELECT m.a::text AS a,m.b::text AS b,m.sa,m.sb,m.da,m.db,m.mode,m.expires,m.finished,
   coalesce(nullif(a.display_name,''),a.username,'Un jugador') AS name_a,
   coalesce(nullif(b.display_name,''),b.username,'Un jugador') AS name_b
   FROM community.dragon_matches m JOIN community.dragon_accounts a ON a.game_user_id=m.a
   JOIN community.dragon_accounts b ON b.game_user_id=m.b WHERE m.mid=$1`,[mid])
  match=rows[0]
 }catch(e){console.warn('dragon push match lookup failed',e?.name||'Error')}
 const rival=uid=>match?(String(uid)===match.a?match.name_b:match.name_a):'Otro jugador'
 const name=uid=>String(rival(uid)).replace(/[\r\n]/g,' ').slice(0,60)
 if(result.done&&match?.finished){
  try{
   const cycle=milestoneCycleStartUtc();
   await db.query(`WITH duel AS (
    SELECT mid::text AS mid,a,b,COALESCE(da,0)::int AS da,COALESCE(db,0)::int AS db
    FROM community.dragon_matches WHERE mid=$1::uuid AND finished IS NOT NULL
   ), participants AS (
    SELECT a AS uid,(da>0) AS won FROM duel
    UNION ALL SELECT b AS uid,(db>0) AS won FROM duel
   )
   UPDATE community.dragon_game_states s
   SET state=COALESCE(s.state,'{}'::jsonb)||jsonb_build_object(
    'milestoneCycleStartUtc',$2::text,
    'milestoneStats',jsonb_build_object(
     'duelsPlayed',(CASE WHEN s.state->>'milestoneCycleStartUtc'=$2::text THEN COALESCE((s.state->'milestoneStats'->>'duelsPlayed')::int,0) ELSE 0 END)+1,
     'duelsWon',(CASE WHEN s.state->>'milestoneCycleStartUtc'=$2::text THEN COALESCE((s.state->'milestoneStats'->>'duelsWon')::int,0) ELSE 0 END)+(p.won::int),
     'consecutiveWins',CASE WHEN p.won THEN (CASE WHEN s.state->>'milestoneCycleStartUtc'=$2::text THEN COALESCE((s.state->'milestoneStats'->>'consecutiveWins')::int,0) ELSE 0 END)+1 ELSE 0 END,
     'bestConsecutiveWins',GREATEST(
      CASE WHEN s.state->>'milestoneCycleStartUtc'=$2::text THEN COALESCE((s.state->'milestoneStats'->>'bestConsecutiveWins')::int,0) ELSE 0 END,
      CASE WHEN p.won THEN (CASE WHEN s.state->>'milestoneCycleStartUtc'=$2::text THEN COALESCE((s.state->'milestoneStats'->>'consecutiveWins')::int,0) ELSE 0 END)+1 ELSE 0 END
     ),
     'pointsPeak',GREATEST(CASE WHEN s.state->>'milestoneCycleStartUtc'=$2::text THEN COALESCE((s.state->'milestoneStats'->>'pointsPeak')::bigint,0) ELSE 0 END,COALESCE((s.state->>'points')::bigint,0)),
     'streakPeak',GREATEST(CASE WHEN s.state->>'milestoneCycleStartUtc'=$2::text THEN COALESCE((s.state->'milestoneStats'->>'streakPeak')::int,0) ELSE 0 END,COALESCE((s.state->>'streak')::int,0))
    ),
    'milestoneProcessedDuels',COALESCE(s.state->'milestoneProcessedDuels','[]'::jsonb)||jsonb_build_array(duel.mid)
   )
   FROM participants p CROSS JOIN duel
   WHERE s.game_user_id=p.uid AND NOT (COALESCE(s.state->'milestoneProcessedDuels','[]'::jsonb) ? duel.mid)
   `,[mid,cycle]);
  }catch(e){console.warn('dragon milestone duel tracking failed',e?.name||'Error')}
 }
 if(result.notify){
  const modes={classic:'Duelo clásico',random:'Duelo aleatorio',thematic:'Duelo temático',timed:'Duelo contrarreloj',survival:'Duelo supervivencia'}
  const assigned=modes[match?.mode]||'modalidad asignada por el servidor'
  await push(env,db,'challenge',[result.notify],{mid,title:'⚔️ ¡Nuevo duelo iniciado!',body:name(result.notify)+' te ha retado. Modalidad asignada: '+assigned+'. El retador responde primero; te avisaremos cuando sea tu turno.'})
 }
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
 // Process queued push announcements, independently of the daily activity window.
 if(readPushKeys(env)){
  const announcements=await db.query(`UPDATE community.dragon_push_announcements
   SET claimed_at=now()
   WHERE id IN (SELECT id FROM community.dragon_push_announcements WHERE sent_at IS NULL
    AND (claimed_at IS NULL OR claimed_at<now()-interval '20 minutes') ORDER BY created_at LIMIT 10 FOR UPDATE SKIP LOCKED)
   RETURNING id,title,body`)
  for(const announcement of announcements){
   const panel=announcement.id==='duel-compensation-2026-12-27'?'rewards':'news'
   const delivery=await push(env,db,'news',[],{title:announcement.title,body:announcement.body,panel})
   await db.query("UPDATE community.dragon_push_announcements SET sent_at=now(),delivery=$2::jsonb WHERE id=$1",[announcement.id,JSON.stringify(delivery)])
   console.log('dragon queued announcement processed',JSON.stringify({id:announcement.id,registered:delivery.registered,attempted:delivery.attempted,accepted:delivery.accepted,skipped:delivery.skipped,failed:delivery.failed}))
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
    SELECT mid, mode, a=$1 AS mine, p.display_name AS name,p.username, sent,expires,finished,tiebreaker_started,turn_uid=$1 AS my_turn,5 AS total_steps,coalesce(finished,sent,created) updated,
    CASE WHEN a=$1 THEN aa ELSE bb END AS step,
    CASE WHEN a=$1 THEN bb ELSE aa END AS rival_step,
    round_pause_until,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN sa ELSE sb END END score,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN sb ELSE sa END END against,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN ta ELSE tb END END AS ms,
    CASE WHEN finished IS NOT NULL THEN CASE WHEN a=$1 THEN tb ELSE ta END END AS rival_ms,
    CASE WHEN finished IS NOT NULL THEN (
     SELECT jsonb_agg(jsonb_build_object(
      'number',rr.ordinality,
      'prompt',rr.question->>'prompt',
      'options',rr.question->'options',
      'solution',rr.question->'solution',
      'answerA',m.answers_a->((rr.ordinality-1)::text)->'answer'->0,
      'answerB',m.answers_b->((rr.ordinality-1)::text)->'answer'->0,
      'answeredA',coalesce(m.answers_a ? ((rr.ordinality-1)::text),false),
      'answeredB',coalesce(m.answers_b ? ((rr.ordinality-1)::text),false),
      'answerCapturedA',coalesce(m.answers_a->((rr.ordinality-1)::text) ? 'answer',false),
      'answerCapturedB',coalesce(m.answers_b->((rr.ordinality-1)::text) ? 'answer',false),
      'correctA',coalesce((m.answers_a->((rr.ordinality-1)::text)->>'correct')::int,0)=1,
      'correctB',coalesce((m.answers_b->((rr.ordinality-1)::text)->>'correct')::int,0)=1,
      'msA',(m.answers_a->((rr.ordinality-1)::text)->>'ms')::bigint,
      'msB',(m.answers_b->((rr.ordinality-1)::text)->>'ms')::bigint
     ) ORDER BY rr.ordinality)
     FROM jsonb_array_elements(m.rounds) WITH ORDINALITY AS rr(question,ordinality)
    ) END AS review,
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
  if(!opening&&!network&&(!Number.isInteger(b.ms)||b.ms<1||b.ms>43200000||!Array.isArray(b.answer)||b.answer.length>5||!Number.isInteger(b.idx)||b.idx<0||b.idx>4||JSON.stringify(b.answer).length>600||typeof b.roundId!=='string'))return {error:'invalid'}
  if(network&&(!Number.isInteger(b.idx)||b.idx<0||b.idx>4||typeof b.roundId!=='string'))return {error:'invalid'}
  const args=opening?{rival:String(b.rival)}:network?{idx:b.idx,roundId:b.roundId,round:{kind:'quiz'}}:{idx:b.idx,answer:b.answer,ms:b.ms,roundId:b.roundId}
  const [row]=await db.query('SELECT community.dragon_round($1,$2,$3,$4) AS reply',[id,b.action,mid,JSON.stringify(args)])
  if(row.reply.error)return row.reply
  if(row.reply.notify||row.reply.turn||row.reply.done)ctx.waitUntil(alertPlayers(env,db,row.reply,mid))
 }
 const [item]=await db.query(`SELECT a=$1 AS mine,mode,expires,turn_uid::text AS turn_uid,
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
 return {ok:true,mid,...item,roundId:item.round_id,tiebreaker:!!item.tiebreaker_started}
}
