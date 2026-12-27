import {useState,useRef,useEffect} from 'react';
import {X, Crown, Swords, Gift, Gem, RotateCw, Zap, Skull} from 'lucide-react';
import {WHEEL_SECTORS as prizes} from '../data/gameData';
import {soundEngine} from '../utils/sound';

const icons={jackpot:Crown,extra_duel:Swords,chest:Gift,xp:Gem,penalty:Skull,extra_spin:RotateCw,multiplier:Zap};
function SymbolTile({index}:{index:number}) {
  const item=prizes[index], Icon=icons[item.kind];
  return <div className="flex flex-col items-center justify-center gap-1 font-black" style={{height:92,color:item.color}}>
    <Icon size={34} strokeWidth={2.5}/><span className="text-sm">{item.label}{['xp','penalty','jackpot'].includes(item.kind)?' XP':item.kind==='extra_spin'?' GIRO':''}</span>
  </div>;
}
type Props={open:boolean;free:boolean;canSpin:boolean;extraSpins:number;nextMultiplier:number;onClose:()=>void;onSpin:()=>Promise<{index:number;chest:number}>};
export function SlotsModal({open,free,canSpin,extraSpins,nextMultiplier,onClose,onSpin}:Props) {
  const [busy,setBusy]=useState(false), [stops,setStops]=useState([5,0,7]), [round,setRound]=useState(0);
  const [notice,setNotice]=useState(''),lock=useRef(false),timer=useRef<number>(0);
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  if(!open)return null;
  async function spin(){
    if(lock.current||!canSpin)return;
    lock.current=true;setBusy(true);setNotice('Preparando la tirada…');
    try{
      const {index,chest}=await onSpin();
      const p=prizes[index], multi=nextMultiplier===2?2:1;
      const msg=p.kind==='chest'?'Cofre · +'+chest*multi+' XP':
        p.kind==='jackpot'||p.kind==='xp'?(p.kind==='jackpot'?'Bote dorado · ':'')+'+'+p.value*multi+' XP':
        p.kind==='extra_duel'?'¡Un duelo extra para hoy!':p.shortDesc;
      setRound(r=>r+1);setStops([index,index,index]);setNotice('Girando…');
      const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      timer.current=window.setTimeout(()=>{
        setNotice(msg);setBusy(false);lock.current=false;
        if(p.kind!=='penalty')soundEngine.playCritical();
      },reduced?50:2360);
    }catch(error){lock.current=false;setBusy(false);setNotice(error instanceof Error?error.message:'Comprueba tu conexión.');}
  }
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
    <section role="dialog" aria-modal="true" aria-label="Tragamonedas del Dragón" className="max-h-[94dvh] w-full max-w-sm overflow-y-auto rounded-3xl border border-amber-500/60 bg-[#170e15] p-4 text-center text-white shadow-2xl">
      <style>{`
        @keyframes neriumRoll{from{transform:translateY(-1104px)}to{transform:translateY(0)}}
        .neriumStrip{animation:neriumRoll var(--duration) cubic-bezier(.15,.55,.18,1.04) both}
        @media(prefers-reduced-motion:reduce){.neriumStrip{animation:none}}
        .neriumLamps{height:12px;background:radial-gradient(circle,#fffbd4 2px,#ffbb35 3px,transparent 4px) center/18px 12px;filter:drop-shadow(0 0 4px #ff9811)}
      `}</style>
      <header className="relative mb-4"><div className="text-[10px] font-bold uppercase tracking-[.32em] text-amber-300">Tesoro del dragón</div>
        <h2 className="text-2xl font-black">Tragamonedas</h2>
        <button aria-label="Cerrar" disabled={busy} onClick={()=>{setNotice('');onClose()}} className="absolute right-0 top-0 rounded-full bg-white/10 p-2 disabled:opacity-30"><X size={18}/></button>
      </header>
      <div className="rounded-3xl border-2 border-amber-300 px-3 py-2 shadow-lg" style={{background:'linear-gradient(145deg,#a52b32,#580b1b 55%,#921d2b)',boxShadow:'inset 0 0 0 4px #450717,0 6px 0 #380b13'}}>
        <div className="neriumLamps"/>
        <div className="my-2 grid grid-cols-3 gap-1.5 rounded-2xl bg-[#240e10] p-2" aria-hidden="true">
          {stops.map((idx,i)=><div key={i} className="relative overflow-hidden rounded-lg" style={{height:134,background:'linear-gradient(#ac8864,#fff6dc 26%,#fffdf5 50%,#fff6dc 74%,#ac8864)'}}>
            <div key={round} className={round&&notice==='Girando…'?'neriumStrip':''} style={{marginTop:-71,'--duration':(1.45+i*.43)+'s'} as React.CSSProperties} onAnimationEnd={()=>soundEngine.playWheelTick()}>
              {Array.from({length:15},(_,j)=><SymbolTile key={j} index={(idx+11+j*(i===1?5:1)+(i===1?-4:0)+12)%12}/>)}
            </div>
            <div className="pointer-events-none absolute inset-x-0 border-y border-amber-600/60" style={{top:21,height:92}}/>
          </div>)}
        </div><div className="neriumLamps"/>
      </div>
      <div role="status" className="my-4 flex min-h-12 items-center justify-center font-bold text-amber-200">{notice||(canSpin?'Consigue XP, tiradas o un duelo extra':'Vuelve mañana o completa misiones para ganar tiradas.')}</div>
      <button disabled={busy||!canSpin} onClick={spin} className="w-full rounded-xl bg-gradient-to-b from-amber-200 to-amber-500 py-3 text-lg font-black text-[#461507] shadow-[0_4px_0_#934416] disabled:opacity-50">{busy?'En juego…':canSpin?'GIRAR':'SIN TIRADAS'}</button>
      <p className="mt-4 text-sm text-amber-100">{Number(free)+extraSpins} tiradas disponibles{nextMultiplier===2?' · XP positivo ×2':''}</p>
      <details className="mt-3 rounded-xl bg-black/25 p-3 text-left text-xs"><summary className="cursor-pointer font-bold text-amber-200">Resultados posibles · 1 de 12 cada uno</summary>
      <ul className="mt-3 grid gap-2">{prizes.map(p=><li key={p.label}>{p.shortDesc}</li>)}</ul>
      <p className="mt-2 text-stone-300">Los duelos extra se acumulan hasta las 00:00 UTC. El multiplicador solo duplica XP positivo.</p></details>
    </section>
  </div>
}
