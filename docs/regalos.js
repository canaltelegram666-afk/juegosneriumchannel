(()=> {
'use strict';
const API='https://nerium-dragon.canaltelegram666.workers.dev/api/game';
const SESSION_KEY='nerium.dragon.webSession.v1';
const labels={points:'puntos',xp:'puntos',wheel_spins:'giros de tragamonedas',extra_duels:'duelos extra'};
let cached=[],overlay=null,autoShown=false,checking=false,lastCheck=0,lastSession='';
const session=()=>{try{return localStorage.getItem(SESSION_KEY)||''}catch{return ''}};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n};
async function call(action,extra={}) {
 const webSession=session();if(!webSession)throw Error('Inicia sesión para consultar tus regalos.');
 const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({game:'dragon',action,webSession,...extra})});
 const data=await response.json().catch(()=>({ok:false,error:'invalid_server_response'}));
 if(!response.ok||!data.ok)throw Error(data.error==='account_session_required'?'Vuelve a iniciar sesión.':'No se pudo conectar con el buzón. Inténtalo de nuevo.');
 return data;
}
function entries(item){
 let meta=item.metadata||{};if(typeof meta==='string'){try{meta=JSON.parse(meta)}catch{meta={}}}
 return [...(Number(item.reward_xp)>0?[{type:'points',amount:Number(item.reward_xp)}]:[]),...(Array.isArray(meta.rewards)?meta.rewards:[])];
}
function supported(item){const a=entries(item);return a.length>0&&a.every(r=>labels[r.type]&&Number.isSafeInteger(Number(r.amount))&&Number(r.amount)>0)}
function ensureStyle(){
 if(document.getElementById('nerium-gifts-style'))return;
 const s=el('style');s.id='nerium-gifts-style';s.textContent=`
 #nerium-gifts-overlay{position:fixed;inset:0;z-index:10020;background:#080607dd;display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif}
 #nerium-gifts-card{width:min(560px,100%);max-height:85vh;overflow:auto;background:#171014;color:#f7eeee;border:1px solid #70404a;border-radius:18px;box-shadow:0 24px 80px #000b;padding:18px}
 #nerium-gifts-card header{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #493039;padding-bottom:12px;margin-bottom:12px}
 #nerium-gifts-card h2{font-size:18px;font-weight:800;margin:8px 0;color:#ffe1b0}
 #nerium-gifts-card p{font-size:14px;line-height:1.55;color:#e5d7da;margin:8px 0}
 #nerium-gifts-card article{border:1px solid #50313a;background:#21171c;border-radius:12px;padding:13px;margin:12px 0}
 #nerium-gifts-card small{color:#c3aeb4}
 #nerium-gifts-card button{border:1px solid #8a4855;border-radius:9px;padding:9px 13px;color:#fff;background:#4b202a;font-weight:700;cursor:pointer}
 #nerium-gifts-card button:disabled{opacity:.55;cursor:wait}
 #nerium-gifts-card .nerium-gift-primary{background:#a82d43;border-color:#e05c70}
 #nerium-gifts-card .nerium-gift-muted{color:#bdaeb2;font-size:12px}
 #nerium-gifts-tab{white-space:nowrap}
 `;document.head.appendChild(s);
}
function closeOverlay(){overlay?.remove();overlay=null}
function render(data,message=''){
 cached=Array.isArray(data?.rewards)?data.rewards:[];
 ensureStyle();closeOverlay();
 overlay=el('div');overlay.id='nerium-gifts-overlay';
 const card=el('section');card.id='nerium-gifts-card';
 const header=el('header');header.append(el('strong','', '🎁 Regalos y recompensas'));
 const close=el('button','','Cerrar');close.setAttribute('aria-label','Cerrar regalos');close.addEventListener('click',closeOverlay);header.append(close);card.append(header);
 if(message){const m=el('p','',message);m.setAttribute('role','status');card.append(m)}
 const pending=cached.filter(x=>x.kind==='reward'&&!x.claimed_at).length;
 card.append(el('p','',pending?('Tienes '+pending+' recompensa(s) pendiente(s). Cada regalo se entrega una sola vez al reclamarlo.'): 'Aquí aparecerán tus regalos y recompensas del buzón.'));
 if(!cached.length)card.append(el('p','','No tienes mensajes ni regalos guardados.'));
 for(const item of cached){
  const article=el('article');
  const date=el('small','',item.created_at?new Date(item.created_at).toLocaleString('es-ES'):'');
  const title=el('h2','',item.title||'Mensaje del buzón');
  const body=el('p','',item.body||'');
  article.append(date,title,body);
  const list=entries(item);
  if(list.length)article.append(el('p','',list.map(r=>String(r.amount)+' '+(labels[r.type]||'recompensa')).join(' · ')));
  if(item.claimed_at)article.append(el('p','nerium-gift-muted','✓ Reclamado'));
  else if(item.kind==='reward'&&supported(item)){
   const btn=el('button','nerium-gift-primary','Reclamar recompensa');
   btn.addEventListener('click',async()=>{
    btn.disabled=true;btn.textContent='Reclamando…';
    try{await call('claimInboxReward',{itemKey:item.item_key});window.dispatchEvent(new Event('nerium:state-refresh'));const fresh=await call('inbox');render(fresh,'Recompensa añadida. Tu progreso y tus tiradas se sincronizarán automáticamente.');}
    catch(e){btn.disabled=false;btn.textContent='Reclamar recompensa';alert(e instanceof Error?e.message:'No se pudo reclamar.');}
   });
   article.append(btn);
  }else if(item.kind==='reward')article.append(el('p','nerium-gift-muted','Esta recompensa aún no tiene un tipo compatible para reclamarla.'));
  else article.append(el('p','nerium-gift-muted','Mensaje informativo'));
  card.append(article);
 }
 const footer=el('div');footer.style.display='flex';footer.style.flexWrap='wrap';footer.style.gap='8px';footer.style.marginTop='14px';
 const refresh=el('button','','Actualizar buzón');refresh.addEventListener('click',()=>openGifts(false));
 const reload=el('button','nerium-gift-primary','Actualizar juego');reload.addEventListener('click',()=>location.reload());
 footer.append(refresh,reload);card.append(footer);overlay.append(card);
 overlay.addEventListener('click',e=>{if(e.target===overlay)closeOverlay()});
 document.body.append(overlay);
}
async function openGifts(auto=false){
 try{const data=await call('inbox');render(data);if(auto)autoShown=true;}
 catch(e){if(!auto){ensureStyle();closeOverlay();overlay=el('div');overlay.id='nerium-gifts-overlay';const card=el('section');card.id='nerium-gifts-card';const h=el('header');h.append(el('strong','','🎁 Regalos y recompensas'));const c=el('button','','Cerrar');c.onclick=closeOverlay;h.append(c);card.append(h,el('p','',e instanceof Error?e.message:'No se pudo cargar el buzón.'));overlay.append(card);document.body.append(overlay);}}
}
function addTab(){
 const nav=document.querySelector('.mail .letter nav');if(!nav||nav.querySelector('[data-nerium-gifts]'))return;
 const button=el('button','','Regalos');button.id='nerium-gifts-tab';button.dataset.neriumGifts='1';button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();openGifts(false)});
 const settings=nav.querySelector('button[aria-label*="Configurar"]');nav.insertBefore(button,settings||null);
}
async function check(){
 if(checking)return;const webSession=session();if(!webSession)return;
 if(webSession!==lastSession){lastSession=webSession;autoShown=false;lastCheck=0}
 if(Date.now()-lastCheck<12000)return;
 checking=true;lastCheck=Date.now();
 try{
  const data=await call('inbox');cached=Array.isArray(data.rewards)?data.rewards:[];
  addTab();
  const gift=cached.some(x=>x.item_key==='duel-compensation-2026-12-27'&&!x.claimed_at);
  if(gift&&!autoShown){render(data);autoShown=true;}
 }catch{}finally{checking=false}
}
document.addEventListener('click',e=>{
 const target=e.target&&e.target.closest?e.target.closest('button[aria-label^="Notificaciones"]'):null;
 if(target)setTimeout(()=>{addTab();check()},250);
},true);
if('serviceWorker'in navigator)navigator.serviceWorker.addEventListener('message',e=>{
 if(e.data?.type==='open'&&e.data?.panel==='rewards')openGifts(false);
});
const observer=new MutationObserver(()=>addTab());observer.observe(document.documentElement,{childList:true,subtree:true});
setInterval(()=>{addTab();check()},4000);
if(new URL(location.href).searchParams.get('aviso')==='rewards')setTimeout(()=>openGifts(false),500);
document.documentElement.dataset.neriumGiftsReady='1';
})();
