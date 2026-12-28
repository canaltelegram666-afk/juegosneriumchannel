(() => {
'use strict';
const milestones=[['duelsPlayed','15 duelos jugados',15,150],['duelsPlayed','30 duelos jugados',30,300],['duelsWon','15 victorias',15,200],['duelsWon','30 victorias',30,400],['duelsWon','50 victorias',50,700],['pointsPeak','10.000 puntos',10000,100],['pointsPeak','20.000 puntos',20000,200],['pointsPeak','30.000 puntos',30000,350],['pointsPeak','50.000 puntos',50000,600],['streakPeak','Racha de 7 días',7,300],['bestConsecutiveWins','5 victorias consecutivas',5,250]];
let active='global',busy=false,board=null,state=null;
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
const session=()=>{try{return localStorage.getItem('nerium.dragon.webSession.v1')||''}catch{return ''}};
async function post(data){const r=await fetch('/api/game',{method:'POST',headers:{'content-type':'application/json'},cache:'no-store',body:JSON.stringify({game:'dragon',...data})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.message||d.error||'Error al cargar los datos');return d}
function drawRanking(panel,weekly){
 panel.append(el('h3','nr-title',weekly?'Clasificación semanal':'Clasificación global'),el('p','nr-muted',weekly?'Puntuación obtenida durante la semana actual.':'Puntuación global acumulada.'));
 const rows=[...(board?.leaderboard||[])].sort((a,b)=>weekly?Number(b.weekly_points||0)-Number(a.weekly_points||0):Number(b.points||0)-Number(a.points||0));
 if(!rows.length){panel.append(el('p','nr-empty','Aún no hay jugadores en esta clasificación.'));return}
 const list=el('ol','nr-list');rows.slice(0,50).forEach((row,i)=>{const item=el('li','nr-row');item.append(el('span','nr-rank',String(i+1)),el('span','nr-player',row.display_name||row.username||'Jugador'),el('strong','nr-score',Number(weekly?row.weekly_points:row.points||0).toLocaleString('es-ES')+' XP'));list.append(item)});panel.append(list);
}
function drawMilestones(panel){
 const stats=state?.milestoneStats||{};panel.append(el('h3','nr-title','Hitos quincenales'),el('p','nr-muted','Ciclo de 14 días. Al completar un hito, la recompensa queda pendiente en el Buzón.'));
 const grid=el('div','nr-milestones');milestones.forEach(([key,title,target,xp])=>{const value=Number(stats[key]||0),pct=Math.min(100,Math.round(value/target*100)),card=el('article','nr-milestone'),head=el('div','nr-milestone-head');head.append(el('strong','',title),el('b','nr-xp','+'+xp+' XP'));const track=el('div','nr-track'),fill=el('span','nr-fill');fill.style.width=pct+'%';track.append(fill);card.append(head,el('p','nr-muted',value.toLocaleString('es-ES')+' / '+target.toLocaleString('es-ES')),track);if(value>=target)card.append(el('small','nr-ready','Objetivo alcanzado · Revisa el Buzón'));grid.append(card)});panel.append(grid);
}
function render(){
 const section=document.getElementById('recompensas');if(!section)return;section.replaceChildren();
 const wrap=el('div','nr-wrap'),head=el('header','nr-head');head.append(el('span','nr-kicker','NERIUM · SISTEMA DE PREMIOS'),el('h2','nr-heading','Recompensas'),el('p','nr-muted','Tres sistemas independientes, con ciclos y premios propios.'));wrap.append(head);
 const tabs=el('nav','nr-tabs');[['global','Clasificación global'],['weekly','Clasificación semanal'],['milestones','Hitos quincenales']].forEach(([id,label])=>{const b=el('button',active===id?'nr-tab active':'nr-tab',label);b.type='button';b.setAttribute('aria-pressed',String(active===id));b.onclick=()=>{active=id;render()};tabs.append(b)});wrap.append(tabs);
 const panel=el('div','nr-panel');if(busy)panel.append(el('p','nr-empty','Cargando información…'));else if(active==='milestones')drawMilestones(panel);else drawRanking(panel,active==='weekly');
 const actions=el('div','nr-actions'),inbox=el('button','nr-inbox','Abrir Buzón'),refresh=el('button','nr-refresh','Actualizar');inbox.type='button';refresh.type='button';inbox.onclick=()=>window.dispatchEvent(new Event('nerium:open-inbox'));refresh.onclick=refreshData;actions.append(inbox,refresh);wrap.append(panel,actions);section.append(wrap);
}
async function refreshData(){busy=true;render();try{const requests=[post({action:'leaderboard',offset:0})],token=session();if(token)requests.push(post({action:'load_state',webSession:token}));const result=await Promise.allSettled(requests);if(result[0].status!=='fulfilled')throw result[0].reason;board=result[0].value;state=result[1]?.status==='fulfilled'?result[1].value.state:null;busy=false;render()}catch(error){busy=false;render();const panel=document.querySelector('#recompensas .nr-panel');if(panel)panel.replaceChildren(el('p','nr-error',error.message||'No se pudieron cargar las recompensas.'))}}
function install(){
 if(!document.getElementById('recompensas'))return;
 if(!document.getElementById('nr-rewards-style')){const style=el('style');style.id='nr-rewards-style';style.textContent=[
 '#recompensas{padding:clamp(14px,3vw,30px)!important;background:linear-gradient(145deg,#170d11,#0d090b)!important;border-color:#63303a!important}',
 '.nr-wrap{max-width:980px;margin:auto}.nr-head{text-align:center;margin:0 auto 22px}.nr-kicker{font-size:10px;letter-spacing:.2em;color:#F5B94C;font-weight:800}.nr-heading{font-family:Georgia,serif;font-size:clamp(25px,5vw,36px);font-weight:800;color:#fff;margin:7px 0}.nr-muted{color:#BDA9AE;font-size:12px;line-height:1.55;margin:5px 0 14px}',
 '.nr-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:14px}.nr-tab{min-height:44px;padding:9px 7px;border:1px solid #4A252D;border-radius:12px;background:#170e11;color:#D8C6CA;font-size:12px;font-weight:800}.nr-tab.active{background:#3a141d;border-color:#E62E3D;color:#fff;box-shadow:0 0 0 1px #E62E3D55}.nr-panel{min-height:180px;padding:clamp(12px,2.5vw,20px);border:1px solid #43212a;border-radius:16px;background:#100a0d}.nr-title{font-size:18px;font-weight:800;color:#fff;margin:0 0 4px}',
 '.nr-list{display:grid;gap:7px;margin:14px 0 0;padding:0;list-style:none}.nr-row{display:grid;grid-template-columns:32px minmax(0,1fr) auto;align-items:center;gap:10px;padding:10px;border:1px solid #352027;border-radius:11px;background:#180f13}.nr-rank{font-weight:900;color:#F6C66A;text-align:center}.nr-player{font-size:13px;font-weight:700;color:#F8ECEF;overflow:hidden;text-overflow:ellipsis}.nr-score{font-size:12px;color:#F5C66C;white-space:nowrap}',
 '.nr-milestones{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:12px}.nr-milestone{padding:12px;border:1px solid #3b2229;border-radius:12px;background:#180f13}.nr-milestone-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;color:#F7ECEF;font-size:12px}.nr-xp{color:#F5C66C;white-space:nowrap}.nr-track{height:7px;border-radius:99px;background:#35232a;overflow:hidden}.nr-fill{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#9f2738,#f5b94c)}.nr-ready{display:block;color:#78D8A5;font-size:10px;margin-top:8px}',
 '.nr-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:9px;margin-top:15px}.nr-inbox,.nr-refresh{min-height:44px;padding:10px 17px;border-radius:99px;font-size:12px;font-weight:800}.nr-inbox{background:#56202b;color:#fff;border:1px solid #a34a58}.nr-refresh{background:#191115;color:#EADCE0;border:1px solid #4b3037}.nr-empty,.nr-error{text-align:center;padding:30px 8px;color:#D7BEC4;font-size:13px}.nr-error{color:#FF9A9A}',
 '@media(max-width:540px){.nr-tabs{grid-template-columns:1fr}.nr-milestones{grid-template-columns:1fr}.nr-row{grid-template-columns:26px minmax(0,1fr) auto;padding:9px 7px}.nr-score{font-size:11px}}'
 ].join('') ;document.head.append(style)}
 refreshData();
}
let queued=false;const observer=new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;if(document.getElementById('recompensas')&&!document.querySelector('#recompensas .nr-wrap'))install()})});observer.observe(document.documentElement,{childList:true,subtree:true});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
window.addEventListener('nerium:rewards-refresh',refreshData);
})();