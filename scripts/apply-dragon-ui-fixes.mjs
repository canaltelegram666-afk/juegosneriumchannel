import { readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const root = process.cwd();
const file = path.join(root, 'dragon-gameboost/src/components/LeaderboardPanel.tsx');
let s = readFileSync(file, 'utf8');
const marker = '                  {!entry.isPlayer && (';
const ownIcon = '                  {entry.isPlayer ? (entry.duelsPaused ? <span title="Tus duelos están bloqueados" aria-label="Tus duelos están bloqueados" className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed"><Swords className="h-3.5 w-3.5" aria-hidden="true" /></span> : null) : (';
if (s.includes(marker)) s = s.replace(marker, ownIcon);
if (!s.includes('Tus duelos están bloqueados')) throw new Error('No se pudo insertar el icono propio de duelo.');
const oldTop = '              <button\n                type="button"\n                disabled={rivalAbove.duelsPaused} onClick={() => onChallengeRival(rivalAbove)}\n                className="flex items-center gap-1.5 rounded-lg bg-[#E62E3D] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#F43F5E]"\n              >\n                <Swords className="h-3.5 w-3.5" aria-hidden="true" />\n                <Swords className="h-4 w-4" aria-hidden="true" />\n              </button>';
const newTop = '              <button\n                type="button"\n                disabled={!!rivalAbove.duelsPaused}\n                onClick={() => onChallengeRival(rivalAbove)}\n                title={rivalAbove.duelsPaused ? "No recibe desafíos" : "Desafiar"}\n                aria-label={rivalAbove.duelsPaused ? "Desafíos desactivados" : "Desafiar"}\n                className={rivalAbove.duelsPaused ? "flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed" : "flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#E62E3D] hover:border-[#E62E3D] hover:bg-[#3A141C]"}\n              >\n                <Swords className="h-4 w-4" aria-hidden="true" />\n              </button>';
if (s.includes(oldTop)) s = s.replace(oldTop, newTop);
writeFileSync(file, s);
const publicDir = path.join(root, 'dragon-gameboost/public');
const htmlPath = path.join(root, 'dragon-gameboost/index.html');
let html = readFileSync(htmlPath, 'utf8');
html = html.replace(/\\n\s*/g, '\n');
html = html.replace(/<link rel="icon"[^>]*>\s*/g, '');
if (!html.includes('</head>')) throw new Error('No se encontró </head>.');
html = html.replace('</head>', '  <link rel="icon" type="image/webp" href="%BASE_URL%iconos/dragon/sello.webp?v=5" />\n</head>');
const manifestPath = path.join(publicDir, 'manifest.webmanifest');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
manifest.icons = [{ src: 'iconos/dragon/sello.webp?v=5', sizes: 'any', type: 'image/webp' }];
writeFileSync(manifestPath, JSON.stringify(manifest));
writeFileSync(htmlPath, html);
writeFileSync(path.join(publicDir, 'dragon-favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#241015"/><circle cx="32" cy="32" r="27" fill="#3a141c" stroke="#e2a84a" stroke-width="2"/><text x="32" y="46" text-anchor="middle" font-size="42">🐉</text></svg>');
const profile = path.join(root, 'dragon-gameboost/src/components/ProfileModal.tsx');
let p = readFileSync(profile, 'utf8');
p = p.replace('Retos pausados. Puedes seguir desafiando a otros jugadores.', 'No recibirás desafíos de otros jugadores.');
p = p.replace('Puedes recibir desafíos. Activa la pausa si estás ocupado.', 'Puedes recibir desafíos de otros jugadores.');
writeFileSync(profile, p);
const inbox = path.join(root, 'dragon-gameboost/src/components/Inbox.tsx');
let i = readFileSync(inbox, 'utf8');
i = i.replace(
  "const types={news:'Actualizaciones',challenge:'Retos recibidos',result:'Resultados',reminder:'Recordatorio una hora antes'}",
  "const types={news:'Actualizaciones',challenge:'Retos recibidos',result:'Resultados',reminder:'Recordatorio una hora antes',daily:'Recordatorio diario'}"
);
i = i.replace(
  'checked={prefs[k]!==false} onChange={e=>setPrefs({...prefs,[k]:e.target.checked})}',
  "checked={k==='daily'?prefs.daily===true:prefs[k]!==false} onChange={e=>setPrefs({...prefs,[k]:e.target.checked})}"
);
i = i.replace(
  'Recibe avisos de nuevos desafíos, recordatorios, resultados y actualizaciones. Elige aquí qué quieres recibir y en qué horario.',
  'Recibe avisos de nuevos desafíos, recordatorios, resultados y actualizaciones. También puedes activar un recordatorio diario si llevas un día sin entrar. Elige qué quieres recibir y en qué horario.'
);
if (!i.includes("daily:'Recordatorio diario'") || !(i.includes("prefs.daily===true") || i.includes("prefs[k]===true"))) throw new Error('No se pudo añadir la preferencia de recordatorio diario.');
i = i.replace(
  "const push=(e:MessageEvent)=>{if(e.data?.type==='open'){deep.current=e.data.mid||'';show(e.data.mid?'duels':'news')}void refresh()}",
  "const push=(e:MessageEvent)=>{if(e.data?.type==='open'){deep.current=e.data.mid||'';show(e.data.panel||(e.data.mid?'duels':'news'))}void refresh()}"
);

// Patch notification preferences and renewal against the known source, idempotently.
if(!i.includes("const types={news:'Actualizaciones',challenge:'Retos recibidos',result:'Resultados',reminder:'Recordatorio una hora antes',daily:'Recordatorio diario',streak:'Racha en peligro',reward:'Recompensa diaria'}")){
  if(!i.includes("const types={news:'Actualizaciones',challenge:'Retos recibidos',result:'Resultados',reminder:'Recordatorio una hora antes',daily:'Recordatorio diario'}"))throw new Error('No se encontró el punto de actualización de avisos.');
  i=i.replace("const types={news:'Actualizaciones',challenge:'Retos recibidos',result:'Resultados',reminder:'Recordatorio una hora antes',daily:'Recordatorio diario'}","const types={news:'Actualizaciones',challenge:'Retos recibidos',result:'Resultados',reminder:'Recordatorio una hora antes',daily:'Recordatorio diario',streak:'Racha en peligro',reward:'Recompensa diaria'}");
}
if(!i.includes("checked={['daily','streak','reward'].includes(k)?prefs[k]===true:prefs[k]!==false}")){
  if(!i.includes("checked={k==='daily'?prefs.daily===true:prefs[k]!==false}"))throw new Error('No se encontró el punto de actualización de avisos.');
  i=i.replace("checked={k==='daily'?prefs.daily===true:prefs[k]!==false}","checked={['daily','streak','reward'].includes(k)?prefs[k]===true:prefs[k]!==false}");
}
if(!i.includes("async function prepareSubscription(reg:ServiceWorkerRegistration,serverKey:string,config:any){\n let sub=await reg.pushManager.getSubscription()\n let previousEndpoint:string|undefined\n let registered=false\n if(sub){\n  const status=await playRequest('device',{subscription:sub.toJSON(),prefs:config,check:true})\n  const bytes=sub.options.applicationServerKey\n  const stored=bytes?btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,''):''\n  if(status.renew===true||(stored&&stored!==serverKey.replace(/=+$/,''))){\n   previousEndpoint=sub.endpoint\n   if(!await sub.unsubscribe())throw Error('No se pudo renovar la suscripción. Inténtalo otra vez.')\n   sub=null\n  }else registered=status.registered===true\n }\n if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:serverKey})\n return {sub,previousEndpoint,registered}\n}\nasync function refreshExistingDevice(serverKey:string,player:string){\n if(!serverKey||!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)||Notification.permission!=='granted'||read('dragon.device')!==player)return\n const config={...JSON.parse(read('dragon.prefs.'+player)||'{}'),zone:Intl.DateTimeFormat().resolvedOptions().timeZone}\n const reg=await navigator.serviceWorker.getRegistration(root)\n if(!reg?.active)return\n const {sub,previousEndpoint,registered}=await prepareSubscription(reg,serverKey,config)\n if(!registered||previousEndpoint)await playRequest('device',{subscription:sub.toJSON(),prefs:config,previousEndpoint})\n}\nfunction Device({serverKey,player}:{serverKey:string,player:string}){")){
  if(!i.includes("function Device({serverKey,player}:{serverKey:string,player:string}){"))throw new Error('No se encontró el punto de actualización de avisos.');
  i=i.replace("function Device({serverKey,player}:{serverKey:string,player:string}){","async function prepareSubscription(reg:ServiceWorkerRegistration,serverKey:string,config:any){\n let sub=await reg.pushManager.getSubscription()\n let previousEndpoint:string|undefined\n let registered=false\n if(sub){\n  const status=await playRequest('device',{subscription:sub.toJSON(),prefs:config,check:true})\n  const bytes=sub.options.applicationServerKey\n  const stored=bytes?btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,''):''\n  if(status.renew===true||(stored&&stored!==serverKey.replace(/=+$/,''))){\n   previousEndpoint=sub.endpoint\n   if(!await sub.unsubscribe())throw Error('No se pudo renovar la suscripción. Inténtalo otra vez.')\n   sub=null\n  }else registered=status.registered===true\n }\n if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:serverKey})\n return {sub,previousEndpoint,registered}\n}\nasync function refreshExistingDevice(serverKey:string,player:string){\n if(!serverKey||!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)||Notification.permission!=='granted'||read('dragon.device')!==player)return\n const config={...JSON.parse(read('dragon.prefs.'+player)||'{}'),zone:Intl.DateTimeFormat().resolvedOptions().timeZone}\n const reg=await navigator.serviceWorker.getRegistration(root)\n if(!reg?.active)return\n const {sub,previousEndpoint,registered}=await prepareSubscription(reg,serverKey,config)\n if(!registered||previousEndpoint)await playRequest('device',{subscription:sub.toJSON(),prefs:config,previousEndpoint})\n}\nfunction Device({serverKey,player}:{serverKey:string,player:string}){");
}
if(!i.includes("   const config={...prefs,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}\n   let sub:PushSubscription|null\n   if(remove){\n    sub=await reg.pushManager.getSubscription()\n    if(sub)await playRequest('device',{subscription:sub.toJSON(),prefs:config,remove:true})\n   }else{\n    const prepared=await prepareSubscription(reg,serverKey,config)\n    sub=prepared.sub\n    await playRequest('device',{subscription:sub.toJSON(),prefs:config,previousEndpoint:prepared.previousEndpoint})\n   }")){
  if(!i.includes("   let sub=await reg.pushManager.getSubscription()\n   if(!sub&&!remove)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:serverKey})\n   const config={...prefs,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}\n   if(sub)await playRequest('device',{subscription:sub.toJSON(),prefs:config,remove})"))throw new Error('No se encontró el punto de actualización de avisos.');
  i=i.replace("   let sub=await reg.pushManager.getSubscription()\n   if(!sub&&!remove)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:serverKey})\n   const config={...prefs,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}\n   if(sub)await playRequest('device',{subscription:sub.toJSON(),prefs:config,remove})","   const config={...prefs,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}\n   let sub:PushSubscription|null\n   if(remove){\n    sub=await reg.pushManager.getSubscription()\n    if(sub)await playRequest('device',{subscription:sub.toJSON(),prefs:config,remove:true})\n   }else{\n    const prepared=await prepareSubscription(reg,serverKey,config)\n    sub=prepared.sub\n    await playRequest('device',{subscription:sub.toJSON(),prefs:config,previousEndpoint:prepared.previousEndpoint})\n   }");
}
if(!i.includes(" const serial=useRef(0),last=useRef(0),renewed=useRef('')")){
  if(!i.includes(" const serial=useRef(0),last=useRef(0)"))throw new Error('No se encontró el punto de actualización de avisos.');
  i=i.replace(" const serial=useRef(0),last=useRef(0)"," const serial=useRef(0),last=useRef(0),renewed=useRef('')");
}
if(!i.includes("   fill(data);last.current=Date.now()\n   if(data.key&&renewed.current!==player+':'+data.key){renewed.current=player+':'+data.key;void refreshExistingDevice(data.key,player).catch(()=>{})}")){
  if(!i.includes("   fill(data);last.current=Date.now()"))throw new Error('No se encontró el punto de actualización de avisos.');
  i=i.replace("   fill(data);last.current=Date.now()","   fill(data);last.current=Date.now()\n   if(data.key&&renewed.current!==player+':'+data.key){renewed.current=player+':'+data.key;void refreshExistingDevice(data.key,player).catch(()=>{})}");
}

const releaseReplace = (before, after, label) => {
  if (i.includes(after)) return;
  const count = i.split(before).length - 1;
  if (count !== 1) throw new Error(`No se encontró exactamente una vez el cambio de novedades: ${label} (${count}).`);
  i = i.replace(before, after);
};
releaseReplace(
  "const tourVersion='2026-12-25'",
  "const tourVersion='2026-12-26'",
  "versión del aviso de entrada"
);
releaseReplace(
  "const tour=[\n",
  "const tour=[\n ['¡NERIUM se ha actualizado!','Hemos renovado los duelos, el desempate y varias funciones visuales. Pulsa «Ver actualización» para descubrir todas las novedades de hoy.'],\n",
  "aviso inicial de actualización"
);
releaseReplace(
  "['Cinco rondas al azar','Jugáis las mismas cinco rondas. En cada una pueden salir preguntas, Memoria de Cristales, Caza de Runas o Cocina. Todas tienen la misma probabilidad y pueden repetirse, incluso cinco veces seguidas.'],",
  "['Cinco rondas al azar','El duelo comienza con cinco rondas compartidas. Pueden salir preguntas, Memoria de Cristales, Caza de Runas o Cocina. Si hay empate en aciertos, se juegan tres rondas extra de desempate.'],",
  "explicación de las rondas"
);
releaseReplace(
  "['¿Quién gana el duelo?','Gana quien consiga más aciertos. Si igualáis, gana quien sume menos tiempo activo. Los 3 segundos de preparación y las pausas quedan fuera del cálculo. Si también empatáis en tiempo, ambos recibís 0 XP.'],",
  "['¿Quién gana el duelo?','Gana quien consiga más aciertos. Si igualáis, jugáis tres rondas extra de desempate. Si seguís empatados, el duelo termina en empate y nadie gana ni pierde XP. El tiempo de respuesta no influye.'],",
  "reglas actualizadas del duelo"
);
releaseReplace(
  "{panel==='tour'&&<><h2>{tour[slide][0]}</h2><p>{tour[slide][1]}</p>{slide<tour.length-1?<button className=\"hot\" onClick={()=>next(slide+1)}>Siguiente</button>:<><Device serverKey={box.key} player={player}/><button onClick={close}>Entrar al juego</button></>}</>}",
  "{panel==='tour'&&<><h2>{tour[slide][0]}</h2><p>{tour[slide][1]}</p><button className=\"hot\" onClick={()=>{save(prefix+'tour',tourVersion);show('news');fail('');void refresh()}}>Ver actualización</button>{slide<tour.length-1?<button onClick={()=>next(slide+1)}>Siguiente</button>:<><Device serverKey={box.key} player={player}/><button onClick={close}>Entrar al juego</button></>}</>}",
  "botón que abre Actualizaciones"
);
releaseReplace(
  "<article><h2>Una nueva forma de competir</h2><p>Desde el 24 de diciembre a las 00:00 UTC, cada duelo incluye cinco rondas al azar. Las modalidades pueden repetirse. A igualdad de aciertos, gana el menor tiempo activo. Si también coincide el tiempo, ambos recibís 0 XP.</p></article>",
  "<article><h2>Actualización general · 26 de diciembre</h2><p><strong>Duelos por turnos, al estilo Preguntados:</strong> empieza el jugador retado y después vais alternando una respuesta cada uno. Cada turno dispone de una hora completa desde que se habilita; al responder, el reloj pasa al rival y se reinicia. Solo puede contestar quien tiene el turno activo. Hay aviso al recibir el turno y recordatorio cuando quedan 15 minutos.</p><p><strong>Desempate por aciertos:</strong> gana quien consiga más respuestas correctas, sin que el tiempo influya. Si hay empate tras las cinco rondas, se juegan tres rondas extra. Si continúa el empate, cada jugador tira un dado de seis caras; el número mayor gana y, si coinciden, se repite la tirada. El resultado se decide y guarda en el servidor, y se muestra con una animación de rodillos numéricos.</p><p><strong>Tarjetas de duelo más claras:</strong> una franja rojiza muestra «TU TURNO» o «ESPERANDO AL RIVAL», con el número de ronda y el plazo. Después de guardar una respuesta puedes salir con la X. Los duelos terminados se pueden quitar de tu lista con la papelera, sin borrar el historial ni la vista del rival.</p><p><strong>Memoria de Cristales y Caza de Runas:</strong> los destellos de selección duran 400 ms, las opciones permanecen siempre en su sitio y las selecciones múltiples se envían automáticamente al completar la respuesta.</p><p><strong>Mejoras visuales:</strong> icono y logotipo del Dragón con esquinas redondeadas, favicons renovados e indicador del estado de tus duelos en rojo cuando están activos y en gris cuando están bloqueados.</p></article><article><h2>Cómo se juega el desempate</h2><p>Primero se comparan los aciertos de las tres rondas extra. Si seguís igualados, aparece la tirada final animada: un dado para ti y otro para tu rival. El número más alto decide la victoria; si sale el mismo número, se vuelve a tirar. El tiempo de respuesta nunca desempata.</p></article>",
  "resumen estático de Actualizaciones"
);
writeFileSync(inbox, i);

const fairnessInboxPath = path.join(root, 'dragon-gameboost/src/components/Inbox.tsx');
let duel = readFileSync(fairnessInboxPath, 'utf8');
// Auto-submit and selection presentation are handled by the verified public bundle patch.
// Keep the extracted component unchanged here to avoid brittle source-shape assumptions.
writeFileSync(fairnessInboxPath, duel);
const sw = path.join(root, 'dragon-gameboost/public/avisos.js');
writeFileSync(sw, `self.addEventListener('install',()=>self.skipWaiting())
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('push',e=>e.waitUntil((async()=>{
 const data=e.data?.json()||{}
 const tabs=await self.clients.matchAll({type:'window',includeUncontrolled:true})
 for(const tab of tabs)if(tab.url.startsWith(self.registration.scope))tab.postMessage({type:'refresh'})
 const title=data.title||(data.type==='news'?'Novedades de NERIUM':'Duelos del Dragón')
 await self.registration.showNotification(title,{body:data.body||'Tienes una notificación.',tag:data.mid||'nerium-'+(data.type||'notice'),renotify:false,data,icon:new URL('dragon-favicon.svg',self.registration.scope).href,badge:new URL('dragon-favicon.svg',self.registration.scope).href})
})()))
self.addEventListener('notificationclick',e=>e.waitUntil((async()=>{
 e.notification.close()
 const data=e.notification.data||{}
 const tab=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(t=>t.url.startsWith(self.registration.scope))
 if(tab){await tab.focus();tab.postMessage(data.mid||data.type==='news'?{type:'open',mid:data.mid||'',panel:data.type==='news'?'news':'duels'}:{type:'refresh'});return}
 const url=new URL(self.registration.scope)
 if(data.mid||data.type==='news')url.searchParams.set('aviso',data.mid||'news')
 await self.clients.openWindow(url.href)
})()))
`);
const replaceOnce = (source, oldValue, newValue, label) => {
  if (source.includes(newValue)) return source;
  if (!source.includes(oldValue)) throw new Error('No se encontró el fragmento esperado: ' + label);
  return source.replace(oldValue, newValue);
};
duel = replaceOnce(
  duel,
  "function Round({round,busy,submit}:{round:any,busy:boolean,submit:(v:any[],ms:number)=>void}){",
  "function Round({round,busy,submit}:{round:any,busy:boolean,submit:(v:any[],ms:number,roundId:string)=>void}){",
  "firma de envío"
);
duel = replaceOnce(
  duel,
  " const {task:q,idx}=round\n const prep=useReady(round.mid+idx)",
  " const idx=round.idx\n const q=round.task||{kind:'wait',title:'Esperando al rival',prompt:'La ronda se sincronizará cuando ambos jugadores estén listos.',options:[],solution:[]}\n const prep=useReady(round.mid+(round.roundId||idx))",
  "inicio Round"
);
duel = replaceOnce(
  duel,
  " const draft='arena.'+round.mid+'.'+round.idx+'.'+round.mine",
  " const draft='arena.'+round.mid+'.'+(round.roundId||round.idx)+'.'+round.idx+'.'+round.mine",
  "borrador de ronda"
);
duel = replaceOnce(
  duel,
  "  if(need===1){\n   const answer=[i]",
  "  if(memory){flashAt(i);window.setTimeout(()=>flashAt(v=>v===i?-1:v),220)}\n  if(need===1){\n   const answer=[i]",
  "pulsación de memoria"
);
duel = replaceOnce(
  duel,
  " const [lit,light]=useState(-1),[watch,setWatch]=useState(memory)",
  " const [lit,light]=useState(-1),[watch,setWatch]=useState(memory),[flash,flashAt]=useState(-1)",
  "estado visual de Memoria"
);
const duelOptionPressOld = 'aria-pressed={picks.includes(i)}';
const duelOptionPressNew = 'aria-pressed={memory||run?false:picks.includes(i)} hidden={run&&picks.includes(i)||memory&&flash===i}';
if (!duel.includes(duelOptionPressNew)) {
  if (!duel.includes(duelOptionPressOld)) throw new Error('No se encontró el estado visual de las opciones.');
  duel = duel.replace(duelOptionPressOld, duelOptionPressNew);
}
const oldChooseMemory = " function choose(i:number){\n  if(need===1){";
const newChooseMemory = " function choose(i:number){\n  if(memory){flashAt(i);window.setTimeout(()=>flashAt(v=>v===i?-1:v),220)}\n  if(need===1){";
if (!duel.includes(newChooseMemory)) {
  if (!duel.includes(oldChooseMemory)) throw new Error('No se encontró el selector de Memoria.');
  duel = duel.replace(oldChooseMemory, newChooseMemory);
}
const oldFlashState = " const [lit,light]=useState(-1),[watch,setWatch]=useState(memory)";
const newFlashState = " const [lit,light]=useState(-1),[watch,setWatch]=useState(memory),[flash,flashAt]=useState(-1)";
if (!duel.includes(newFlashState)) {
  if (!duel.includes(oldFlashState)) throw new Error('No se encontró el estado de luces de Memoria.');
  duel = duel.replace(oldFlashState, newFlashState);
}
if (!duel.includes('hidden={run&&picks.includes(i)||memory&&flash===i}') && duel.includes('aria-pressed={picks.includes(i)}')) {
  duel = duel.replace('aria-pressed={picks.includes(i)}', 'aria-pressed={memory||run?false:picks.includes(i)} hidden={run&&picks.includes(i)||memory&&flash===i}');
}
duel = duel.replace(
  "submit(answer,stop())",
  "submit(answer,stop(),round.roundId)"
);
duel = duel.replace(
  "submit(food?values.sort((a,b)=>a-b):values,stop())",
  "submit(food?values.sort((a,b)=>a-b):values,stop(),round.roundId)"
);
duel = replaceOnce(
  duel,
  "   if(data.task){play(data);show('round');if(action==='start')void refresh()}\n   else{play(null);show('duels');clear();await refresh()}",
  "   if(data.wait){play(data);show('round')}\n   else if(data.task){play(data);show('round');if(action==='start')void refresh()}\n   else{play(null);show('duels');clear();await refresh()}",
  "respuesta de espera"
);
duel = replaceOnce(
  duel,
  "  }catch(e){fail(e instanceof Error?e.message:'No se pudo guardar. Vuelve a intentarlo.')}",
  "  }catch(e){\n   const message=e instanceof Error?e.message:'No se pudo guardar. Vuelve a intentarlo.'\n   const networkFailure=action==='answer'&&(e instanceof TypeError||!navigator.onLine||/network|fetch|timeout|connection|conexi|red/i.test(message))\n   if(networkFailure){\n    try{\n     const replay=await playRequest('network',{mid:payload.mid,idx:payload.idx,roundId:payload.roundId})\n     if(replay.wait||replay.task){play(replay);show('round');fail('La ronda afectada por el fallo de red se ha anulado y se repetirá con otra pregunta.')}\n     else{play(null);show('duels');clear();await refresh()}\n     return\n    }catch(recoveryError){fail('Se detectó un fallo de red. Reconecta y vuelve a abrir el duelo para repetir la ronda.');return}\n   }\n   fail(message)\n  }",
  "recuperación de error de red"
);
const expiryMarkerAt = duel.indexOf('round?.expires');
const expiryEffectAt = duel.lastIndexOf('useEffect(()=>{', expiryMarkerAt);
if (expiryMarkerAt < 0 || expiryEffectAt < 0) throw new Error('No se encontró el efecto de expiración del duelo.');
const pollEffect = `useEffect(()=>{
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
`;
duel = duel.slice(0, expiryEffectAt) + pollEffect + duel.slice(expiryEffectAt);
duel = replaceOnce(
  duel,
  "m.step<5&&Date.parse(m.expires)>Date.now()",
  "m.step<8&&Date.parse(m.expires)>Date.now()",
  "reanudar hasta desempate"
);
duel = replaceOnce(
  duel,
  "submit={(answer,ms)=>request('answer',{mid:round.mid,idx:round.idx,answer,ms})}",
  "submit={(answer,ms,roundId)=>request('answer',{mid:round.mid,idx:round.idx,answer,ms,roundId})}",
  "envío de identificador de ronda"
);
duel = replaceOnce(
  duel,
  "key={round.mid+round.idx}",
  "key={round.mid+round.idx+(round.roundId||'')}",
  "clave de pregunta"
);
writeFileSync(fairnessInboxPath, duel);

execFileSync('tar', ['-cf', '/tmp/dragon-updated.tar', 'dragon-gameboost'], { cwd: root });
const packed = brotliCompressSync(readFileSync('/tmp/dragon-updated.tar'), { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).toString('base64');
writeFileSync(path.join(root, 'migration-source/dragon-gameboost.b64'), packed);
console.log('Own duel icon and base-aware Dragon favicon patched.');