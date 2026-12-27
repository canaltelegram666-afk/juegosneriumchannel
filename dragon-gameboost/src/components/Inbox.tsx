import {useEffect,useRef,useState} from 'react'
import {Bell,X,Settings,RefreshCw} from 'lucide-react'
import {playRequest} from '../utils/neriumSync'
import {MEMORY_CRYSTALS} from '../data/gameData'
import {icon} from '../data/kitchen'
import {Ready,useReady} from './Ready'
import {soundEngine} from '../utils/sound'
import './inbox.css'

const root=import.meta.env.BASE_URL
const read=(k:string)=>{try{return localStorage.getItem(k)||''}catch{return ''}}
const save=(k:string,v:string)=>{try{localStorage.setItem(k,v)}catch{}}
const expiry=(v:string)=>new Date(v).toLocaleString('es-ES',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const timeLabel=(ms:number)=>ms?(ms/1000).toFixed(3).replace('.',',')+' s':'Sin respuestas'
const modeNames:Record<string,string>={classic:'Duelo clásico',random:'Duelo aleatorio',thematic:'Duelo temático',timed:'Duelo contrarreloj',survival:'Duelo supervivencia'};
const modeName=(mode:string)=>modeNames[mode]||'Modalidad por asignar';
const tourVersion='2026-12-27';
const tour=[
 ['¡Nueva actualización de los duelos!','Ahora todos los enfrentamientos usan preguntas de cuatro opciones, con cinco modalidades que el servidor asigna al azar.'],
 ['Cinco modalidades','Clásico: categorías variadas. Aleatorio: cinco categorías sorpresa. Temático: todas las preguntas de una categoría. Contrarreloj: 25 segundos por pregunta. Supervivencia: cinco categorías distintas, preguntas fáciles y 25 segundos por pregunta.'],
 ['La modalidad se asigna automáticamente','Al iniciar el duelo, el servidor elige una de las cinco modalidades con la misma probabilidad. Ningún participante puede escogerla ni cambiarla. La modalidad se muestra al comenzar el enfrentamiento.'],
 ['Cinco preguntas y un ganador','Cada respuesta correcta suma un acierto. Nadie queda eliminado antes del final. Gana quien consiga más aciertos; si hay empate, ambos jugadores participan en un tragamonedas del 1 al 9. Si sale el mismo número, el servidor repite la tirada.'],
 ['Recompensas y notificaciones','Se mantienen las recompensas: +85 XP y el 2 % de los puntos del rival para el ganador; el perdedor puede perder hasta 15 XP. Recibe avisos de nuevos desafíos, turnos y resultados.']
]
const types={news:'Actualizaciones',challenge:'Retos recibidos',result:'Resultados',reminder:'Recordatorio una hora antes',daily:'Recordatorio diario',streak:'Racha en peligro',reward:'Recompensa diaria'}
async function prepareSubscription(reg:ServiceWorkerRegistration,serverKey:string,config:any){
 let sub=await reg.pushManager.getSubscription()
 let previousEndpoint:string|undefined
 let registered=false
 if(sub){
  const status=await playRequest('device',{subscription:sub.toJSON(),prefs:config,check:true})
  const bytes=sub.options.applicationServerKey
  const stored=bytes?btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''):''
  if(status.renew===true||(stored&&stored!==serverKey.replace(/=+$/,''))){
   previousEndpoint=sub.endpoint
   if(!await sub.unsubscribe())throw Error('No se pudo renovar la suscripción. Inténtalo otra vez.')
   sub=null
  }else registered=status.registered===true
 }
 if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:serverKey})
 return {sub,previousEndpoint,registered}
}
async function refreshExistingDevice(serverKey:string,player:string){
 if(!serverKey||!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)||Notification.permission!=='granted'||read('dragon.device')!==player)return
 const config={...JSON.parse(read('dragon.prefs.'+player)||'{}'),zone:Intl.DateTimeFormat().resolvedOptions().timeZone}
 const reg=await navigator.serviceWorker.getRegistration(root)
 if(!reg?.active)return
 const {sub,previousEndpoint,registered}=await prepareSubscription(reg,serverKey,config)
 if(!registered||previousEndpoint)await playRequest('device',{subscription:sub.toJSON(),prefs:config,previousEndpoint})
}
function Device({serverKey,player}:{serverKey:string,player:string}){
 const key='dragon.prefs.'+player
 const [prefs,setPrefs]=useState<any>(()=>{try{return JSON.parse(read(key)||'{}')}catch{return {}}})
 const [active,setActive]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState('')
 const supported='serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window
 useEffect(()=>{if(supported)navigator.serviceWorker.getRegistration(root).then(r=>r?.pushManager.getSubscription()).then(s=>setActive(!!s&&read('dragon.device')===player&&Notification.permission==='granted')).catch(()=>{})},[])
 async function update(remove=false){
  setBusy(true);setMsg('')
  try{
   if(!remove&&Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted')throw Error('Activa las notificaciones en los permisos del navegador para recibir avisos.')
   if(!serverKey)throw Error('Vuelve a abrir la campana para conectar con el servidor.')
   await navigator.serviceWorker.register(root+'avisos.js',{scope:root})
   const reg=await navigator.serviceWorker.ready
   const config={...prefs,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}
   let sub:PushSubscription|null
   if(remove){
    sub=await reg.pushManager.getSubscription()
    if(sub)await playRequest('device',{subscription:sub.toJSON(),prefs:config,remove:true})
   }else{
    const prepared=await prepareSubscription(reg,serverKey,config)
    sub=prepared.sub
    await playRequest('device',{subscription:sub.toJSON(),prefs:config,previousEndpoint:prepared.previousEndpoint})
   }
   if(remove)await sub?.unsubscribe()
   save(key,JSON.stringify(config));save('dragon.device',remove?'':player)
   setActive(!remove);setMsg(remove?'Avisos desactivados.':'Notificaciones activadas en este dispositivo.')
  }catch(e){setMsg(e instanceof Error?e.message:'No se pudo activar el dispositivo.')}
  finally{setBusy(false)}
 }
 if(!supported)return <p>Abre el juego en un navegador compatible. En iPhone, añádelo a la pantalla de inicio desde Safari y ábrelo desde su icono.</p>
 return <><button className="hot" disabled={busy||!serverKey} onClick={()=>update()}>{active?'Guardar preferencias':'Activar notificaciones'}</button>
 <p role="status">{msg}</p>
 {Object.entries(types).map(([k,title])=><label key={k}>{title}<input type="checkbox" checked={['daily','streak','reward'].includes(k)?prefs[k]===true:prefs[k]!==false} onChange={e=>setPrefs({...prefs,[k]:e.target.checked})}/></label>)}
 <p>Horario de silencio opcional · hora local</p>
 {['from','to'].map((k,i)=><label key={k}>{i?'Hasta':'Desde'}<input type="time" value={prefs[k]||''} onChange={e=>setPrefs({...prefs,[k]:e.target.value})}/></label>)}
 {active&&<button disabled={busy} onClick={()=>update(true)}>Desactivar avisos en este dispositivo</button>}</>
}
function Round({round,busy,submit}:{round:any,busy:boolean,submit:(v:any[],ms:number,roundId:string)=>void}){
 const idx=Number(round.idx)||0
 const q=round.task||{kind:'wait',title:'Esperando al rival',prompt:'La ronda se sincronizará cuando ambos jugadores estén listos.',options:[]}
 const prep=useReady(round.mid+(round.roundId||idx))
 const timeLimit=Number(q.timeLimitMs)||0
 const [remaining,setRemaining]=useState(Math.ceil(timeLimit/1000))
 const draft='arena.'+round.mid+'.'+(round.roundId||round.idx)+'.'+round.idx+'.'+round.mine
 const clock=draft+'.ms'
 const elapsed=useRef(Number(read(clock))||0)
 const since=useRef<number|null>(null)
 const sent=useRef(false)
 function stop(){
  if(since.current!==null){
   elapsed.current+=performance.now()-since.current
   since.current=null
   save(clock,String(elapsed.current))
  }
  return Math.max(1,Math.round(elapsed.current))
 }
 useEffect(()=>{
  if(prep||busy||sent.current)return
  function sync(){
   if(document.hidden)stop()
   else if(since.current===null)since.current=performance.now()
  }
  sync()
  document.addEventListener('visibilitychange',sync)
  window.addEventListener('pagehide',stop)
  window.addEventListener('pageshow',sync)
  return ()=>{
   stop()
   document.removeEventListener('visibilitychange',sync)
   window.removeEventListener('pagehide',stop)
   window.removeEventListener('pageshow',sync)
  }
 },[prep,busy])
 function send(answer:any[]){
  if(sent.current||busy||prep)return
  sent.current=true
  submit(answer,stop(),round.roundId)
 }
 useEffect(()=>{
  if(!timeLimit||prep||busy||sent.current)return
  const update=()=>{
   const running=elapsed.current+(since.current===null?0:performance.now()-since.current)
   const left=Math.max(0,timeLimit-running)
   setRemaining(Math.ceil(left/1000))
   if(left<=0&&!sent.current)send([])
  }
  update()
  const timer=window.setInterval(update,100)
  return ()=>window.clearInterval(timer)
 },[timeLimit,prep,busy,round.roundId])
 function choose(i:number){send([i])}
 if(round.wait||!round.task)return <><small>Duelo · sincronización</small><h2>Esperando al rival</h2><p>Tu respuesta está guardada. La siguiente pregunta se abrirá cuando el otro jugador termine y el servidor confirme el turno.</p><p>No se consumen puntos ni tiempo mientras esperas.</p></>;
 const mode=String(q.mode||round.mode||'')
 const title=modeName(mode)
 const level=q.level===1?'Nivel I · Fácil':'Nivel II · Intermedio'
 const timed=timeLimit>0
 return <>
  <small>Pregunta {Math.min(idx+1,5)} de 5 · Hasta el {expiry(round.expires)} · hora local</small>
  {mode&&<article className="border border-amber-500/40 bg-amber-950/30 text-center">
   {idx===0?<><b className="block text-amber-300">⚔️ ¡NUEVO DUELO INICIADO!</b><strong className="mt-1 block">MODALIDAD ASIGNADA: {title.toUpperCase()}</strong></>:<strong>Modalidad: {title}</strong>}
  </article>}
  <Ready seconds={prep}/>
  {timed&&<div className="my-3 rounded-xl border border-red-500/40 bg-red-950/30 p-3" role="timer" aria-live="off">
   <div className="flex items-center justify-between gap-3"><span className="text-sm font-semibold text-red-100">Tiempo restante</span><strong className="font-mono-num text-xl text-amber-200">{remaining} s</strong></div>
   <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/50"><div className="h-full rounded-full bg-red-500 transition-[width] duration-100" style={{width:Math.max(0,Math.min(100,(remaining/(timeLimit/1000))*100))+'%'}}/></div>
  </div>}
  <h2>{q.title}</h2><p>{q.prompt}</p>
  <small>{level} · Una respuesta correcta suma un acierto.</small>
  <div className="tiles">
   {(q.options||[]).map((value:any,i:number)=><button key={i} disabled={busy||prep>0||sent.current} onClick={()=>choose(i)} className="flex items-center gap-2 text-left">
    <b className="shrink-0 text-amber-300">{String.fromCharCode(65+i)}.</b><span>{value}</span>
   </button>)}
  </div>
  {busy&&<p role="status">Guardando respuesta…</p>}
  {timed&&remaining===0&&busy&&<p role="status">Tiempo agotado. La respuesta cuenta como fallo.</p>}
 </>
}
function SlotReveal({mine,rival}:{mine:number,rival:number}){
 const [left,setLeft]=useState(1),[right,setRight]=useState(1),[rolling,setRolling]=useState(true)
 useEffect(()=>{
  let spins=0
  const timer=window.setInterval(()=>{
   spins+=1
   setLeft(1+Math.floor(Math.random()*9))
   setRight(1+Math.floor(Math.random()*9))
   if(spins>=16){
    window.clearInterval(timer)
    setLeft(mine);setRight(rival);setRolling(false)
   }
  },85)
  return ()=>window.clearInterval(timer)
 },[mine,rival])
 return <article className="border border-amber-500/40 bg-amber-950/25 text-center">
  <b className="text-amber-300">🎰 DESEMPATE · TRAGAMONEDAS 1–9</b>
  <div className="my-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
   <div><small>Tu número</small><div className="rounded-xl border border-amber-400/50 bg-black/40 py-3 font-mono-num text-4xl font-black text-amber-200">{left}</div></div>
   <b className="text-lg text-amber-100">VS.</b>
   <div><small>Rival</small><div className="rounded-xl border border-amber-400/50 bg-black/40 py-3 font-mono-num text-4xl font-black text-amber-200">{right}</div></div>
  </div>
  <p className="text-sm">{rolling?'Girando…':mine>rival?'Tu número es más alto. ¡Has ganado!':'El número del rival es más alto.'}</p>
 </article>
}
type Props={player:string,day:string,tutorial:boolean,rival:any,clear:()=>void,onStats:(stats:any,used:number)=>void}
export function Inbox({player,day,tutorial,rival,clear,onStats}:Props){
 const prefix='nerium.aviso.'+player+'.'
 const [panel,show]=useState(read(prefix+'tour')===tourVersion?'':'tour'),[slide,next]=useState(0)
 const [box,fill]=useState<any>({}),[error,fail]=useState(''),[busy,wait]=useState(false)
 const [round,play]=useState<any>(null),[target,setTarget]=useState<any>(null)
 const [seen,mark]=useState({news:read(prefix+'news'),duels:read(prefix+'duels')})
 const deep=useRef('')
 const serial=useRef(0),last=useRef(0),renewed=useRef('')
 const matches:any[]=box.matches||[],news:any[]=box.news||[]
 const items={duels:matches.map(m=>m.updated).sort(),news:news.map(n=>n.published).sort()}
 const count=items.duels.filter(t=>t>seen.duels).length+items.news.filter(t=>t>seen.news).length
 useEffect(()=>{
  if(panel==='news'||panel==='duels'){
   const t=items[panel].at(-1)
   if(t&&t>seen[panel]){mark({...seen,[panel]:t});save(prefix+panel,t)}
  }
 },[panel,box])
 async function refresh(){
  const req=++serial.current
  try{
   const data=await playRequest('inbox')
   if(serial.current!==req)return
   fill(data);last.current=Date.now()
   if(data.key&&renewed.current!==player+':'+data.key){renewed.current=player+':'+data.key;void refreshExistingDevice(data.key,player).catch(()=>{})}
   if(deep.current){
    const m=data.matches?.find((x:any)=>x.mid===deep.current)
    deep.current=''
    if(m&&!m.finished&&m.step<5&&Date.parse(m.expires)>Date.now())void request('resume',{mid:m.mid})
   }
   if(data.live&&data.stats)onStats(data.stats,Number(data.used))
  }catch{fail('No se pudieron cargar los avisos. Pulsa actualizar.')}
 }
 function challenge(r:any){
  setTarget({...r,mid:crypto.randomUUID()});show('start');fail('')
 }
 useEffect(()=>{if(rival)challenge(rival)},[rival])
 useEffect(()=>{
  const url=new URL(location.href),mid=url.searchParams.get('aviso')
  if(mid){deep.current=mid;url.searchParams.delete('aviso');history.replaceState(null,'',url);show(mid==='news'?'news':'duels')}
  void refresh()
  const resume=()=>{if(!document.hidden&&Date.now()-last.current>30000)void refresh()}
  const push=(e:MessageEvent)=>{if(e.data?.type==='open'){deep.current=e.data.mid||'';show(e.data.panel||(e.data.mid?'duels':'news'))}void refresh()}
  document.addEventListener('visibilitychange',resume)
  navigator.serviceWorker?.addEventListener('message',push)
  return ()=>{++serial.current;document.removeEventListener('visibilitychange',resume);navigator.serviceWorker?.removeEventListener('message',push)}
 },[day])
 function close(){
  if(panel==='tour')save(prefix+'tour',tourVersion)

  if(panel==='round')void refresh()
  show('');clear();play(null);fail('')
 }
 async function request(action:string,payload:any){
  if(busy)return
  wait(true);fail('')
  try{
   const data=await playRequest(action,payload)
   if(action==='answer'){try{const draft='arena.'+payload.mid+'.'+(payload.roundId||payload.idx)+'.'+payload.idx+'.'+round.mine;localStorage.removeItem(draft+'.ms');sessionStorage.removeItem(draft)}catch{}}
   if(data.wait){play(data);show('round')}
   else if(data.task){play(data);show('round');if(action==='start')void refresh()}
   else{play(null);show('duels');clear();await refresh()}
  }catch(e){
   const message=e instanceof Error?e.message:'No se pudo guardar. Vuelve a intentarlo.'
   const networkFailure=action==='answer'&&(e instanceof TypeError||!navigator.onLine||/network|fetch|timeout|connection|conexi|red/i.test(message))
   if(networkFailure){
    try{
     const replay=await playRequest('network',{mid:payload.mid,idx:payload.idx,roundId:payload.roundId})
     if(replay.wait||replay.task){play(replay);show('round');fail('La ronda afectada por el fallo de red se ha anulado y se repetirá con otra pregunta.')}
     else{play(null);show('duels');clear();await refresh()}
     return
    }catch(recoveryError){fail('Se detectó un fallo de red. Reconecta y vuelve a abrir el duelo para repetir la ronda.');return}
   }
   fail(message)
  }
  finally{wait(false)}
 }
 useEffect(()=>{
 if(panel!=='round'||!round?.wait||!round?.mid)return
 let active=true,timer=0
 const poll=async()=>{
  try{
   const data=await playRequest('resume',{mid:round.mid})
   if(!active)return
   if(data.task){play(data);return}
   if(data.finished){play(null);show('duels');void refresh();return}
   play(data)
  }catch{}
  if(active)timer=window.setTimeout(poll,900)
 }
 timer=window.setTimeout(poll,500)
 return ()=>{active=false;window.clearTimeout(timer)}
},[panel,round?.wait,round?.mid])
useEffect(()=>{
  if(panel!=='round'||!round?.expires)return
  const stop=window.setTimeout(()=>{show('duels');clear();play(null);void refresh()},Math.max(0,Date.parse(round.expires)-Date.now()))
  return ()=>clearTimeout(stop)
 },[panel,round])
 const list=panel==='duels'||panel==='news'||panel==='prefs'
 return <>
 <button aria-label={'Notificaciones · '+count} className="relative shrink-0 rounded-full border border-[#653239] p-2.5 text-amber-200" onClick={()=>{show('duels');fail('');void refresh()}}><Bell size={19}/>{count>0&&<b className="absolute -right-2 -top-2 rounded-full bg-red-600 px-1.5 text-xs text-white">{count}</b>}</button>
 {panel&&!tutorial&&<div className="mail" role="dialog" aria-modal="true" aria-label="Notificaciones">
 <div className="letter"><header><b>{panel==='tour'?'Novedades · '+(slide+1)+'/'+tour.length:list?'Notificaciones':'Duelos del Dragón'}</b>
 {list&&<button aria-label="Actualizar avisos" onClick={()=>{fail('');void refresh()}}><RefreshCw size={17}/></button>}
 <button disabled={busy} aria-label={panel==='round'?'Pausar duelo':'Cerrar avisos'} onClick={close}>{panel==='round'?'Pausar':<X size={20}/>}</button></header>
 {error&&<p role="alert">{error}</p>}
 {list&&<nav><button aria-pressed={panel==='news'} onClick={()=>show('news')}>Actualizaciones</button><button aria-pressed={panel==='duels'} onClick={()=>show('duels')}>Duelos</button><button aria-label="Configurar avisos" aria-pressed={panel==='prefs'} onClick={()=>show('prefs')}><Settings size={19}/></button></nav>}
 {panel==='tour'&&<><h2>{tour[slide][0]}</h2><p>{tour[slide][1]}</p><button className="hot" onClick={()=>{save(prefix+'tour',tourVersion);show('news');fail('');void refresh()}}>Ver actualización</button>{slide<tour.length-1?<button onClick={()=>next(slide+1)}>Siguiente</button>:<><Device serverKey={box.key} player={player}/><button onClick={close}>Entrar al juego</button></>}</>}
 {panel==='prefs'&&<Device serverKey={box.key} player={player}/>}
 {panel==='news'&&<>{news.map(n=><article key={n.id}><small>{expiry(n.published)}</small><p>{n.body}</p></article>)}
 <article><h2>Nuevo sistema de duelos · 27 de diciembre</h2><p>Hay cinco modalidades de preguntas, asignadas al azar por el servidor: clásico, aleatorio, temático, contrarreloj y supervivencia. Cada duelo tiene cinco preguntas con cuatro opciones. Contrarreloj y supervivencia dan 25 segundos por pregunta. Si los aciertos terminan empatados, el servidor resuelve el desempate con un tragamonedas del 1 al 9. Las recompensas de XP se mantienen.</p></article>
 <button onClick={()=>{next(0);show('tour')}}>Repetir recorrido</button></>}
 {panel==='duels'&&<>{!matches.length&&<p>{box.live?'Aquí verás tus retos enviados, recibidos y terminados. Desafía a alguien desde la clasificación.':'Los nuevos duelos comienzan el 24 de diciembre a las 00:00 UTC.'}</p>}
 {matches.map(m=>{
 const done=!!m.finished,ready=!done&&m.step<5&&Date.parse(m.expires)>Date.now()
 const outcome=Number(m.xp)>0?'Victoria':Number(m.xp)<0?'Derrota':'Empate'
 return <article key={m.mid}><small>{m.mine?m.sent?'Enviado':'En preparación':'Recibido'} · {expiry(m.updated)}</small>
 <h2>{m.name||m.username}</h2>
 {done?<><p><b>{outcome}</b> · {m.score}–{m.against} aciertos · {Number(m.xp)>0?'+':''}{m.xp} XP</p>
 <p>Modalidad: {modeName(String(m.mode||''))}</p>
 {m.dice&&m.rival_dice&&<SlotReveal mine={Number(m.dice)} rival={Number(m.rival_dice)}/>}
 <button onClick={()=>challenge({username:m.username,displayName:m.name})}>Revancha</button></>
 :<><p>{Date.parse(m.expires)<=Date.now()?'Plazo cerrado · calculando resultado':m.step===5?'Esperando al rival':m.step+' de 5 preguntas'} · Hasta el {expiry(m.expires)}</p>
 {m.mode&&<p>Modalidad asignada: {modeName(String(m.mode))}</p>}
 {ready&&<button className="hot" disabled={busy} onClick={()=>request('resume',{mid:m.mid})}>{m.step?'Continuar duelo':m.mine?'Jugar mis preguntas':'Responder desafío'}</button>}</>}
 </article>})}</>}
 {panel==='start'&&target&&<><h2>Desafiar a {target.displayName}</h2>
 <small>Si empiezas ahora, el plazo termina el {expiry(new Date(Math.min(Date.now()+43200000,(Math.floor(Date.now()/86400000)+1)*86400000)).toISOString())} (hora local).</small>
 <p>El servidor asignará al azar una de cinco modalidades, todas con la misma probabilidad. No podrás escogerla ni cambiarla después de empezar.</p>
 <article><b>🎯 Clásico</b> · Preguntas de categorías variadas.<br/><b>🎲 Aleatorio</b> · Cinco categorías sorpresa.<br/><b>📚 Temático</b> · Todas las preguntas de una misma categoría.<br/><b>⏳ Contrarreloj</b> · 25 segundos por pregunta.<br/><b>💀 Supervivencia</b> · Cinco categorías distintas, nivel fácil y 25 segundos por pregunta.</article>
 <p>Cada duelo tiene cinco preguntas de cuatro opciones y una respuesta correcta. Cada acierto suma 1. Nadie queda eliminado antes del final y el tiempo no da puntos adicionales. Si empatáis en aciertos, el servidor lanza un tragamonedas del 1 al 9 para cada jugador y repite si coinciden.</p>
 <article>Victoria · +85 XP y el 2 % de los puntos del rival.<br/>Derrota · Hasta −15 XP.<br/>El sistema de XP se mantiene.</article>
 <p>Empezar consume un desafío. Puedes cerrar y reanudarlo desde la campana. Responder a uno recibido es gratis.</p>
 <button className="hot" disabled={busy} onClick={()=>request('start',{rival:target.username,mid:target.mid})}>Empezar duelo</button></>}
 {panel==='round'&&round&&<Round key={round.mid+round.idx+(round.roundId||'')} round={round} busy={busy} submit={(answer,ms,roundId)=>request('answer',{mid:round.mid,idx:round.idx,answer,ms,roundId})}/>}
 </div></div>}</>
}
