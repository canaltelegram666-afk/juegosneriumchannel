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
const tourVersion='2026-12-25'
const tour=[
 ['¡Nueva actualización del Dragón!','Hemos mejorado los duelos y las pruebas de Memoria y Runas. Pulsa «Ver actualización» para consultar todos los cambios.'],
 ['Duelos a tu ritmo','Desde el reinicio del 24 de diciembre, ambos podéis jugar en cuanto se envía el desafío. Tenéis hasta 12 horas o hasta el próximo reinicio, lo que ocurra antes. Puedes pausar y continuar desde la campana, en Duelos.'],
 ['Cinco rondas al azar','El duelo comienza con cinco rondas compartidas. Pueden salir preguntas, Memoria de Cristales, Caza de Runas o Cocina. Si hay empate en aciertos, se juegan tres rondas extra de desempate.'],
 ['¿Quién gana el duelo?','Gana quien consiga más aciertos. Si igualáis, jugáis tres rondas extra de desempate. Si seguís empatados, el duelo termina en empate y nadie gana ni pierde XP. El tiempo de respuesta no influye.'],
 ['Activa las notificaciones','Recibe avisos de nuevos desafíos, recordatorios, resultados y actualizaciones. También puedes activar un recordatorio diario si llevas un día sin entrar. Elige qué quieres recibir y en qué horario. Si estás ocupado, puedes dejar de recibir desafíos desde tu perfil.']]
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
 const idx=round.idx
 const q=round.task||{kind:'wait',title:'Esperando al rival',prompt:'La ronda se sincronizará cuando ambos jugadores estén listos.',options:[],solution:[]}
 const prep=useReady(round.mid+(round.roundId||idx))
 const memory=q.kind==='memory',run=q.kind==='runes',food=q.kind==='food'
 const [lit,light]=useState(-1),[watch,setWatch]=useState(memory),[flash,flashAt]=useState(-1)
 const draft='arena.'+round.mid+'.'+(round.roundId||round.idx)+'.'+round.idx+'.'+round.mine
 const clock=draft+'.ms'
 const elapsed=useRef(Number(read(clock))||0)
 const since=useRef<number|null>(null)
 function stop(){
  if(since.current!==null){
   elapsed.current+=performance.now()-since.current
   since.current=null
   save(clock,String(elapsed.current))
  }
  return Math.max(1,Math.round(elapsed.current))
 }
 useEffect(()=>{
  if(prep||watch||busy)return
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
 },[prep,watch,busy])
 const [picks,update]=useState<number[]>(()=>{try{return JSON.parse(sessionStorage.getItem(draft)||'[]')}catch{return []}})
 function set(a:number[]){update(a);try{sessionStorage.setItem(draft,JSON.stringify(a))}catch{}}
 useEffect(()=>{
  if(!memory||prep)return
  const ids:number[]=[]
  q.sequence.forEach((v:number,i:number)=>{
   ids.push(window.setTimeout(()=>{light(v);soundEngine.playTone(MEMORY_CRYSTALS[v].noteHz,.25)},i*850))
   ids.push(window.setTimeout(()=>light(-1),i*850+600))
  })
  ids.push(window.setTimeout(()=>setWatch(false),q.sequence.length*850))
  return ()=>ids.forEach(clearTimeout)
 },[prep])
 const need=memory?q.sequence.length:run||food&&q.options.length===9?3:1
 const rune=(id:number)=><img src={root+'iconos/runas/'+id+'.svg'} alt={'Runa '+(id+1)}/>
 function choose(i:number){
  if(memory){flashAt(i);window.setTimeout(()=>flashAt(v=>v===i?-1:v),220)}
  if(need===1){
   const answer=[i]
   set(answer)
   submit(answer,stop(),round.roundId)
   return
  }
  if(!memory&&picks.includes(i))return set(picks.filter(x=>x!==i))
  if(picks.length<need)set([...picks,i])
 }
 if(round.wait||!round.task)return <><small>Duelo · sincronización</small><h2>Esperando al rival</h2><p>Tu respuesta está guardada. La siguiente ronda se abrirá cuando el otro jugador termine y pase la comprobación de conexión.</p><p>No se consumen puntos ni tiempo mientras esperas.</p></>;
 return <><small>{idx<5?'Ronda '+(idx+1)+' de 5':'Desempate · Ronda '+(idx-4)+' de 3'} · Hasta el {expiry(round.expires)} · hora local</small><h2>{q.title}</h2><p>{q.prompt}</p>
 {run&&<div className="model">{rune(q.target)}</div>}
 <Ready seconds={prep}/>
 {memory&&!prep&&<p>{watch?'Observa los cristales…':'Repite la secuencia · '+picks.length+'/'+need}</p>}
 <div className={'tiles '+(q.options.length===9?'nine':'')}>
 {q.options.map((v:any,i:number)=><button key={i} aria-pressed={memory||run?false:picks.includes(i)} hidden={run&&picks.includes(i)||memory&&flash===i} disabled={busy||!!prep||watch} style={lit===i?{background:MEMORY_CRYSTALS[i].hex,boxShadow:'0 0 18px '+MEMORY_CRYSTALS[i].hex,opacity:1}:undefined} onClick={()=>choose(i)}>
 {run?rune(v):memory?<><img src={root+'iconos/cristales/'+MEMORY_CRYSTALS[v].id+'.svg'} alt=""/>{MEMORY_CRYSTALS[v].name}</>:food?<><img src={icon(v)} alt=""/>{q.names[i]}</>:v}</button>)}
 </div>
 {memory&&<button disabled={!picks.length||busy} onClick={()=>set(picks.slice(0,-1))}>Deshacer</button>}
   {need===1&&busy&&<p role="status">Guardando respuesta…</p>}
  {need>1&&(<button className="hot" disabled={!!prep||busy||watch||picks.length!==need} onClick={()=>{
 const values=picks.map(i=>q.options[i]);submit(food?values.sort((a,b)=>a-b):values,stop(),round.roundId)
 }}>{busy?'Guardando…':idx<4?'Confirmar respuesta':'Terminar mis rondas'} · {picks.length}/{need}</button>)}</>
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
    if(m&&!m.finished&&m.step<8&&Date.parse(m.expires)>Date.now())void request('resume',{mid:m.mid})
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
   if(action==='answer'){try{const draft='arena.'+payload.mid+'.'+payload.idx+'.'+round.mine;localStorage.removeItem(draft+'.ms');sessionStorage.removeItem(draft)}catch{}}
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
 <article><h2>Duelos más justos · 25 de diciembre</h2><p>Gana quien consiga más aciertos, sin importar el tiempo de respuesta. Si hay empate, se juegan tres rondas extra. Si seguís empatados, el duelo termina en empate y nadie gana ni pierde XP.</p></article>
 <button onClick={()=>{next(0);show('tour')}}>Repetir recorrido</button></>}
 {panel==='duels'&&<>{!matches.length&&<p>{box.live?'Aquí verás tus retos enviados, recibidos y terminados. Desafía a alguien desde la clasificación.':'Los nuevos duelos comienzan el 24 de diciembre a las 00:00 UTC.'}</p>}
 {matches.map(m=>{
 const done=!!m.finished,ready=!done&&m.step<5&&Date.parse(m.expires)>Date.now()
 return <article key={m.mid}><small>{m.mine?m.sent?'Enviado':'En preparación':'Recibido'} · {expiry(m.updated)}</small>
 <h2>{m.name||m.username}</h2>
 {done?<><p>{m.xp>0?'Victoria':m.score===m.against&&m.ms===m.rival_ms?'Empate':'Derrota'} · {m.score} – {m.against} · {m.xp>0?'+':''}{m.xp} XP</p><p>Tiempo activo · Tú {timeLabel(m.ms)} · Rival {timeLabel(m.rival_ms)}</p><button onClick={()=>challenge({username:m.username,displayName:m.name})}>Revancha</button></>
 :<><p>{Date.parse(m.expires)<=Date.now()?'Plazo cerrado · calculando resultado':m.step===5?'Esperando al rival':m.step+' de 5 rondas'} · Hasta el {expiry(m.expires)}</p>
 {ready&&<button className="hot" disabled={busy} onClick={()=>request('resume',{mid:m.mid})}>{m.step?'Continuar duelo':m.mine?'Jugar mis rondas':'Responder desafío'}</button>}</>}
 </article>})}</>}
 {panel==='start'&&target&&<><h2>Desafiar a {target.displayName}</h2>
 <small>Si empiezas ahora, el plazo termina el {expiry(new Date(Math.min(Date.now()+43200000,(Math.floor(Date.now()/86400000)+1)*86400000)).toISOString())} (hora local).</small>
 <p>Al empezar, ambos recibís las mismas cinco rondas al azar. Cada ronda tiene un 25 % de probabilidad de ser preguntas, memoria, runas o cocina. Cualquier modalidad puede repetirse las cinco veces.</p>
 <p>Compartís 12 horas desde el inicio, con el reinicio diario como límite. Gana quien más aciertos tenga cuando ambos terminéis o se agote el plazo.</p>
 <p>Si igualáis en aciertos, gana quien sume menos tiempo activo en sus respuestas. Pausar detiene tu tiempo, pero el plazo sigue corriendo. Sin respuestas no puedes ganar.</p>
 <article>Victoria · +85 XP y el 2 % de los puntos del rival al finalizar.<br/>Derrota · Hasta −15 XP.<br/>Mismos aciertos y tiempo · 0 XP para ambos.</article>
 <p>Empezar consume un desafío. Puedes cerrar y reanudarlo desde la campana. Responder a uno recibido es gratis.</p>
 <button className="hot" disabled={busy} onClick={()=>request('start',{rival:target.username,mid:target.mid})}>Empezar duelo</button></>}
 {panel==='round'&&round&&<Round key={round.mid+round.idx+(round.roundId||'')} round={round} busy={busy} submit={(answer,ms,roundId)=>request('answer',{mid:round.mid,idx:round.idx,answer,ms,roundId})}/>}
 </div></div>}</>
}
