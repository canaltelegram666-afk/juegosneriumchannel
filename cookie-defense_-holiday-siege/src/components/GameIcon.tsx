export function GameIcon({code,label=""}:{code:string;label?:string}){
 return <img alt={label} draggable={false} src={'../mascota/iconos/'+code+'.svg'} style={{display:'inline-block',width:'1.1em',height:'1.1em',verticalAlign:'-0.15em'}}/>;
}
export function WaveText({text}:{text:string}){
 const match=/^\[([a-f0-9]+)\] /.exec(text)
 return match?<><GameIcon code={match[1]}/> {text.slice(match[0].length)}</>:<>{text}</>
}
