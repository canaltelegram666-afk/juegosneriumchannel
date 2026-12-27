import {Ready,useReady} from './Ready'
import {useEffect,useRef,useState} from 'react'
import {games,gameToday,icon,label,makeRound} from '../data/kitchen'
import {utcDateKey} from '../data/gameData'
import {soundEngine} from '../utils/sound'
import {X} from 'lucide-react'
import './kitchen.css'

type Props={day:string;player:string;level:number;onClose:()=>void;onWin:(bonus:number,elapsed:number)=>void;onFail:(reason:string)=>void}
type Phase='prep'|'ready'|'spin'|'guide'|'study'|'play'|'win'|'loss'
function Reels({game,phase}:{game:number;phase:Phase}){
  return <div className="reels" aria-hidden="true">
    {[0,1,2].map(i=>{
      const end=phase==='ready'?i:game
      return <div key={i}><div className={phase==='spin'?'rolling':''} style={{animationDuration:(1.05+i*.38)+'s'}}>
        {Array.from({length:13},(_,j)=><img key={j} alt="" src={icon(games[(j+end)%4].icon)}/>)}
      </div></div>
    })}
  </div>
}

export function Kitchen({day,player,level,onClose,onWin,onFail}:Props){
  const key='nerium.kitchen.'+player.toLowerCase()
  const game=gameToday(day)
  const info=games[game]
  const [phase,setPhase]=useState<Phase>(()=>{
    if(level>1)return 'guide'
    try{if(localStorage.getItem(key)===day)return 'guide'}catch{}
    return 'ready'
  })
  const panel=useRef<HTMLElement>(null)
  const start=useRef(0),end=useRef(0),settled=useRef(false)
  const [order,setOrder]=useState(0)
  const [selected,select]=useState<number[]>([])
  const [left,time]=useState(0)
  const [notice,say]=useState('')
  const {title,hint,options,goal}=makeRound(day,game,level,order)
  const timed=phase==='study'||(phase==='play'&&game===2)
  const slot=phase==='ready'||phase==='spin'
  const playing=phase==='play'||phase==='study'
  useEffect(()=>{panel.current?.scrollIntoView({block:'nearest'})},[phase])
  useEffect(()=>{
    if(phase!=='spin')return
    const id=setTimeout(()=>{
      try{localStorage.setItem(key,day)}catch{}
      soundEngine.playTone(784,.18)
      setPhase('guide')
    },matchMedia('(prefers-reduced-motion: reduce)').matches?100:1900)
    return ()=>clearTimeout(id)
  },[phase,key,day])
  function finish(ok:boolean){
    if(settled.current||utcDateKey()!==day)return
    settled.current=true
    const ms=Math.max(250,Date.now()-start.current)
    if(ok){
      setPhase('win')
      say('¡Nivel '+level+' superado!')
      onWin(ms<3000?15:ms<5500?8:0,ms)
    }else{
      const reason=game===2?'Se acabó el tiempo. Pedidos completados: '+order+' de 5.':'La respuesta era '+goal.map(label).join(' · ')+'.'
      say(reason)
      setPhase('loss')
      onFail(reason)
    }
  }
  useEffect(()=>{
    if(!timed)return
    const id=setInterval(()=>{
      const remaining=Math.max(0,end.current-Date.now())
      time(remaining)
      if(!remaining){
        if(phase==='study')setPhase('play')
        else finish(false)
      }
    },100)
    return ()=>clearInterval(id)
  },[timed,phase,order,day])
  const prep=useReady('cook'+level,phase==='prep')
  useEffect(()=>{if(phase==='prep'&&!prep)begin()},[phase,prep])
  function begin(){
    settled.current=false
    setOrder(0); select([]); say('')
    start.current=Date.now()
    const duration=game===0?6000:30000
    end.current=start.current+duration
    time(duration)
    setPhase(game===0?'study':'play')
  }
  function tap(id:number){
    if(settled.current)return
    if(game===1)return finish(goal.includes(id))
    if(game===2){
      if(Date.now()>=end.current)return finish(false)
      if(!goal.includes(id)){
        end.current-=3000
        if(Date.now()>=end.current)return finish(false)
        time(end.current-Date.now())
        soundEngine.playTone(140,.12)
        say('Ingrediente equivocado · −3 s')
        return
      }
      if(selected.includes(id))return
      say('')
      if(selected.length){
        if(order===4)return finish(true)
        setOrder(order+1);select([])
        soundEngine.playTone(660,.1)
        return
      }
    }
    if(selected.includes(id))select(selected.filter(x=>x!==id))
    else if(selected.length<goal.length)select([...selected,id])
  }
  const study=phase==='study'
  return <section className="kitchen" ref={panel} aria-label="Cocina del Dragón">
    <header><span>Cocina del Dragón · Nivel {level}/7</span><button aria-label="Cerrar cocina" onClick={onClose}><X size={20}/></button></header>
    <h3 aria-live="polite">{slot?'El juego de hoy':info.title}</h3>
    {(slot||phase==='guide')&&<Reels game={game} phase={phase}/>}
    {slot?<><p>Un giro gratis para todo el día. El grupo comparte el mismo reto durante siete niveles.</p>
      <button className="cook" disabled={phase==='spin'} onClick={()=>setPhase('spin')}>{phase==='spin'?'Girando…':'Girar tragamonedas'}</button></>
    :phase==='guide'?<><h4>Cómo jugar</h4><p>{info.guide}</p>
      <button className="cook" onClick={()=>setPhase('prep')}>Empezar nivel {level}</button></>
    :phase==='prep'?<><p>{game===1||game===3?makeRound(day,game,level,0).hint:info.guide}</p><Ready seconds={prep}/></>:playing?<>
      <h4>{title}</h4>
      {timed&&<div className="clock"><progress value={left} max={study?6000:30000}/>{(left/1000).toFixed(1)} s</div>}
      <p className={game===2?'order':''}>{study?'Memoriza estos cuatro ingredientes.':hint}</p>
      <div className={'ingredients '+(study||game===1?'two':'')}>
        {(study?goal:options).map(id=><button key={id} disabled={study} aria-pressed={selected.includes(id)}
          onClick={()=>tap(id)}><img alt="" draggable={false} src={icon(id)}/>{label(id)}</button>)}
      </div>
      {study?<button className="cook" onClick={()=>setPhase('play')}>Ya los recuerdo</button>
      :game===2?<p role="status">{notice}</p>
      :game!==1&&<button className="cook" disabled={selected.length!==goal.length} onClick={()=>finish(goal.every(x=>selected.includes(x)))}>
        {game===0?'Comprobar receta':'Preparar poción'} · {selected.length}/{goal.length}</button>}
    </>:<><p role="status">{notice}</p><button className="cook" onClick={()=>setPhase('guide')}>{phase==='win'?'Siguiente nivel':'Volver a intentarlo'}</button></>}
  </section>
}
