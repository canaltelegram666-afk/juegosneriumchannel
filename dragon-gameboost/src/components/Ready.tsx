import {useEffect,useState} from 'react'
export function useReady(key:string,active=true){
 const [clock,set]=useState({key:'',left:3})
 useEffect(()=>{
  if(!active){set({key:'',left:3});return}
  const end=Date.now()+3000
  set({key,left:3})
  let shown=3
  const id=setInterval(()=>{
   const left=Math.max(0,Math.ceil((end-Date.now())/1000))
   if(shown!==left){set({key,left});shown=left}
   if(!left)clearInterval(id)
  },100)
  return ()=>clearInterval(id)
 },[key,active])
 return !active?0:clock.key===key?clock.left:3
}
export function Ready({seconds}:{seconds:number}){
 return seconds?<div role="status" className="my-3 rounded-xl border border-amber-600/40 bg-amber-900/20 p-3 text-center font-bold text-amber-200">Prepárate · {seconds} s</div>:null
}
