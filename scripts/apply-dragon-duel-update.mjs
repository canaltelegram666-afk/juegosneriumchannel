import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

// Duelos NERIUM 2026-12-27: cinco modalidades, limite de 25 s y tragamonedas 1-9.
// Se ejecuta tras extraer dragon-gameboost.b64 y falla si algun fragmento ya no coincide.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
const file=path.join(root,'dragon-gameboost/src/components/Inbox.tsx')
if(!existsSync(file))throw new Error('Inbox.tsx not found after extraction.')
let s=readFileSync(file,'utf8')
const marker='/* DRAGON_DUEL_MODES_2026_12_27 */'
if(!s.includes(marker)){
function swap(find,repl){
 const n=s.split(find).length-1
 if(n!==1)throw new Error('Duel patch target matched '+n+' times: '+find.slice(0,70))
 s=s.replace(find,()=>repl)
}
swap(`const tourVersion='2026-12-25'`,`const tourVersion='2026-12-27'`)
swap(`['¡Nueva actualización del Dragón!','Hemos mejorado los duelos y las pruebas de Memoria y Runas. Pulsa «Ver actualización» para consultar todos los cambios.']`,
`['¡Nuevo sistema de duelos!','Ahora hay cinco modalidades de duelo y un tragamonedas de desempate. Pulsa «Ver actualización» para consultar todos los cambios.']`)
swap(`['Cinco rondas al azar','El duelo comienza con cinco rondas compartidas. Pueden salir preguntas, Memoria de Cristales, Caza de Runas o Cocina. Si hay empate en aciertos, se juegan tres rondas extra de desempate.']`,
`['Cinco modalidades al azar','Al empezar, el sistema asigna una modalidad: Clásico, Aleatorio, Temático, Contrarreloj o Supervivencia. Nadie puede elegirla. Son cinco preguntas de cuatro opciones, de dificultad fácil o intermedia.']`)
swap(`['¿Quién gana el duelo?','Gana quien consiga más aciertos. Si igualáis, jugáis tres rondas extra de desempate. Si seguís empatados, el duelo termina en empate y nadie gana ni pierde XP. El tiempo de respuesta no influye.']`,
`['¿Quién gana el duelo?','Gana quien consiga más aciertos tras las cinco preguntas. Si igualáis, un tragamonedas con números del 1 al 9 decide: gana el número más alto y, si salen iguales, se repite. En Contrarreloj y Supervivencia cada pregunta tiene 25 segundos.']`)
swap(`<article><h2>Duelos más justos · 25 de diciembre</h2><p>Gana quien consiga más aciertos, sin importar el tiempo de respuesta. Si hay empate, se juegan tres rondas extra. Si seguís empatados, el duelo termina en empate y nadie gana ni pierde XP.</p></article>`,
`<article><h2>Nuevo sistema de duelos · 27 de diciembre</h2><p>Hay cinco modalidades: Clásico, Aleatorio (categoría distinta en cada pregunta), Temático (una sola categoría), Contrarreloj y Supervivencia (25 segundos por pregunta; las respuestas fuera de tiempo cuentan como fallo). La modalidad se asigna al azar al empezar y no se puede cambiar. Cada duelo tiene cinco preguntas con cuatro opciones y una sola correcta, solo de nivel fácil o intermedio. Gana quien consiga más aciertos. Si hay empate, un tragamonedas con números del 1 al 9 decide el duelo. Las recompensas de XP no cambian.</p></article>`)
swap(`<p>Al empezar, ambos recibís las mismas cinco rondas al azar. Cada ronda tiene un 25 % de probabilidad de ser preguntas, memoria, runas o cocina. Cualquier modalidad puede repetirse las cinco veces.</p>`,
`<p>Al empezar, el sistema asigna al azar una de cinco modalidades: Clásico, Aleatorio, Temático, Contrarreloj o Supervivencia. Ambos recibís las mismas cinco preguntas de cuatro opciones. En Contrarreloj y Supervivencia tienes 25 segundos por pregunta.</p>`)
swap(`<p>Si igualáis en aciertos, gana quien sume menos tiempo activo en sus respuestas. Pausar detiene tu tiempo, pero el plazo sigue corriendo. Sin respuestas no puedes ganar.</p>`,
`<p>Si igualáis en aciertos, un tragamonedas con números del 1 al 9 decide el duelo: gana el número más alto y, si salen iguales, se repite.</p>`)
swap(`Mismos aciertos y tiempo · 0 XP para ambos.`,`Plazo agotado con empate sin desempatar · 0 XP para ambos.`)
swap(`{idx<5?'Ronda '+(idx+1)+' de 5':'Desempate · Ronda '+(idx-4)+' de 3'}`,`{'Ronda '+(idx+1)+' de 5'}`)
swap(`<h2>{q.title}</h2><p>{q.prompt}</p>`,`{modeBox}<h2>{q.title}</h2><p>{q.prompt}</p>`)
swap(` const need=memory?`,` const limit=Number(q.timeLimitMs)||0
 const [left,setLeft]=useState(limit)
 const sent=useRef(false)
 useEffect(()=>{if(!busy)sent.current=false},[busy])
 useEffect(()=>{
  if(!limit||prep||watch||busy)return
  const id=window.setInterval(()=>{
   const used=elapsed.current+(since.current===null?0:performance.now()-since.current)
   const remaining=Math.max(0,limit-used)
   setLeft(remaining)
   if(remaining<=0&&!sent.current){sent.current=true;submit([],stop(),round.roundId)}
  },200)
  return ()=>window.clearInterval(id)
 },[limit,prep,watch,busy])
 const modes:any={classic:'Duelo Clásico',random:'Duelo Aleatorio',thematic:'Duelo Temático',timed:'Duelo Contrarreloj',survival:'Duelo Supervivencia'}
 const modeBox=q.mode?<p role="status">🎲 {idx===0?'MODALIDAD ASIGNADA: ':'Modalidad: '}<b>{modes[q.mode]||q.mode}</b>{idx===0?' · ¡Preparaos para demostrar vuestros conocimientos!':''}{limit>0&&!prep&&!watch?' · ⏳ '+Math.ceil(left/1000)+' s':''}</p>:null
 const need=memory?`)
swap(`{done?<><p>{m.xp>0?'Victoria':m.score===m.against&&m.ms===m.rival_ms?'Empate':'Derrota'} · {m.score} – {m.against} · {m.xp>0?'+':''}{m.xp} XP</p><p>Tiempo activo · Tú {timeLabel(m.ms)} · Rival {timeLabel(m.rival_ms)}</p><button`,
`{done?<><p>{outcome(m)} · {m.score} – {m.against} · {m.xp>0?'+':''}{m.xp} XP</p>{m.dice&&m.rival_dice?<Slots mine={m.dice} rival={m.rival_dice} id={m.mid}/>:null}<button`)
swap(`type Props=`,`const outcome=(m:any)=>m.score>m.against?'Victoria':m.score<m.against?'Derrota':m.dice&&m.rival_dice?(m.dice>m.rival_dice?'Victoria':'Derrota'):'Empate'
function Slots({mine,rival,id}:{mine:number,rival:number,id:string}){
 const key='dragon.slots.'+id
 const [spin,setSpin]=useState(()=>read(key)!=='1')
 const [shown,setShown]=useState([0,0])
 useEffect(()=>{
  if(!spin)return
  const tick=window.setInterval(()=>setShown([1+Math.floor(Math.random()*9),1+Math.floor(Math.random()*9)]),90)
  const end=window.setTimeout(()=>{window.clearInterval(tick);save(key,'1');setSpin(false)},1800)
  return ()=>{window.clearInterval(tick);window.clearTimeout(end)}
 },[spin])
 const a=spin?shown[0]:mine,b=spin?shown[1]:rival
 return <p role="status">🎰 Desempate · Tú <b>{a||'–'}</b> · Rival <b>{b||'–'}</b></p>
}
type Props=`)
s=marker+'\n'+s
writeFileSync(file,s)
}
