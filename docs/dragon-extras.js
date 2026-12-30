(() => {
'use strict';
const STAGES=[
 {id:'stage-01-huevo',number:1,file:'/juegosneriumchannel/iconos/dragon/stages/stage-01-huevo.png',name:'Huevo'},
 {id:'stage-02-huevo-fisurado',number:2,file:'/juegosneriumchannel/iconos/dragon/stages/stage-02-huevo-fisurado.png',name:'Huevo fisurado'},
 {id:'stage-03-huevo-agrietado',number:3,file:'/juegosneriumchannel/iconos/dragon/stages/stage-03-huevo-agrietado.png',name:'Huevo agrietado'},
 {id:'stage-04-eclosion',number:4,file:'/juegosneriumchannel/iconos/dragon/stages/stage-04-eclosion.png',name:'Eclosión'},
 {id:'stage-05-nacimiento',number:5,file:'/juegosneriumchannel/iconos/dragon/stages/stage-05-nacimiento.png',name:'Nacimiento'},
 {id:'stage-06-cria',number:6,file:'/juegosneriumchannel/iconos/dragon/stages/stage-06-cria.png',name:'Cría'},
 {id:'stage-07-bebe',number:7,file:'/juegosneriumchannel/iconos/dragon/stages/stage-07-bebe.png',name:'Bebé'},
 {id:'stage-08-bebe-alado',number:8,file:'/juegosneriumchannel/iconos/dragon/stages/stage-08-bebe-alado.png',name:'Bebé alado'},
 {id:'stage-09-pequeno',number:9,file:'/juegosneriumchannel/iconos/dragon/stages/stage-09-pequeno.png',name:'Pequeño'},
 {id:'stage-10-joven',number:10,file:'/juegosneriumchannel/iconos/dragon/stages/stage-10-joven.png',name:'Joven'},
 {id:'stage-11-adulto',number:11,file:'/juegosneriumchannel/iconos/dragon/stages/stage-11-adulto.png',name:'Adulto'},
 {id:'stage-12-legendario',number:12,file:'/juegosneriumchannel/iconos/dragon/stages/stage-12-legendario.png',name:'Legendario'}
];
const css=document.createElement('style');
css.textContent=`
.mail{position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;z-index:120!important;display:flex!important;align-items:center!important;justify-content:center!important;overflow-y:auto!important;overscroll-behavior:contain!important;padding:max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom))!important;background:rgba(0,0,0,.82)!important;backdrop-filter:blur(9px)!important;-webkit-backdrop-filter:blur(9px)!important}
.mail .letter{position:relative!important;width:min(100%,980px)!important;max-width:980px!important;height:calc(100dvh - 24px)!important;max-height:calc(100dvh - 24px)!important;overflow-y:auto!important;overscroll-behavior:contain!important;margin:auto!important;border-radius:1rem!important;border:1px solid #8B343D!important;background:linear-gradient(155deg,#2a1218 0%,#12090d 55%)!important;padding:clamp(16px,3vw,24px)!important;padding-bottom:max(20px,env(safe-area-inset-bottom))!important;box-shadow:0 24px 80px #000b!important}
.mail .letter>header{position:sticky!important;top:-1px!important;z-index:2!important;display:flex!important;align-items:center!important;justify-content:space-between!important;gap:12px!important;padding:4px 0 12px!important;margin-bottom:12px!important;background:#190e12!important;border-bottom:1px solid #60303a!important;color:#fff!important}
.mail .letter>nav{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:7px!important;margin-bottom:14px!important}
.mail .letter>nav button{min-height:42px!important;border:1px solid #55303a!important;border-radius:10px!important;background:#211217!important;color:#e8dadd!important;font-size:12px!important;font-weight:800!important}
.mail .letter>nav button[aria-pressed=true]{border-color:#e8bd62!important;background:#46202a!important;color:#ffe4a3!important}
@media(max-width:480px){.mail{align-items:flex-start!important;padding: max(8px,env(safe-area-inset-top)) 8px max(8px,env(safe-area-inset-bottom))!important}.mail .letter{width:100%!important;height:calc(100dvh - 16px)!important;max-height:calc(100dvh - 16px)!important;padding:14px!important;border-radius:15px!important}.mail .letter>nav{grid-template-columns:repeat(3,minmax(0,1fr))!important}.mail .letter>nav button{font-size:10px!important;padding:7px 3px!important}}
.nerium-stage-avatar-section{margin-top:20px;padding:14px;border:1px solid #341A20;border-radius:14px;background:#160E11}
.nerium-stage-avatar-section h3{margin:0;color:#fff;font-size:14px;font-weight:800}
.nerium-stage-avatar-section p{margin:5px 0 12px;color:#B89FA4;font-size:11px;line-height:1.45}
.nerium-stage-avatar-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
.nerium-stage-avatar-option{min-width:0;padding:8px 5px;border:1px solid #321A20;border-radius:12px;background:#10090c;color:#EFE3E5;font-size:11px;font-weight:700}
.nerium-stage-avatar-option:disabled{opacity:.34;filter:grayscale(1)}
.nerium-stage-avatar-option[aria-pressed=true]{border-color:#E62E3D;background:#291118;box-shadow:0 0 0 1px #E62E3D55}
.nerium-stage-avatar-option img{display:block;width:68px;height:68px;max-width:100%;margin:0 auto 5px;object-fit:contain;object-position:center;border-radius:50%;background:radial-gradient(circle,#3b171d,#080607 72%);border:2px solid #81505a}
.nerium-stage-avatar-option:disabled img{border-color:#4b3b40}
.nerium-stage-avatar-lock{display:block;color:#B89FA4;font-size:9px;font-weight:500;margin-top:3px}
@media(max-width:420px){.nerium-stage-avatar-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.nerium-stage-avatar-option img{width:76px;height:76px}}
`;
document.head.appendChild(css);
let cachedForms=[];
let equippedForm='';
let lastFetch=0;
let loading=null;
const session=()=>{try{return localStorage.getItem('nerium.dragon.webSession.v1')||''}catch{return ''}};
async function loadForms(force=false){
 if(!force&&Date.now()-lastFetch<12000)return cachedForms;
 if(loading)return loading;
 loading=(async()=>{
  try{
   const webSession=session();
   if(!webSession){cachedForms=[];equippedForm='';return cachedForms}
   const response=await fetch('https://nerium-dragon.canaltelegram666.workers.dev/api/game',{method:'POST',headers:{'content-type':'application/json'},cache:'no-store',body:JSON.stringify({game:'dragon',action:'load_state',webSession})});
   const data=await response.json();
   const allowed=Array.isArray(data?.state?.unlockedDragonForms)?data.state.unlockedDragonForms.filter(id=>STAGES.some(stage=>stage.id===id)):[];
   cachedForms=allowed;
   equippedForm=allowed.includes(data?.state?.equippedDragonForm)?data.state.equippedDragonForm:'';
  }catch{cachedForms=[];equippedForm=''}
  lastFetch=Date.now();
  return cachedForms;
 })();
 try{return await loading}finally{loading=null}
}
async function equipForm(formId){
 const webSession=session();
 if(!webSession)throw new Error('Inicia sesión para cambiar la forma del dragón.');
 const response=await fetch('https://nerium-dragon.canaltelegram666.workers.dev/api/game',{method:'POST',headers:{'content-type':'application/json'},cache:'no-store',body:JSON.stringify({game:'dragon',action:'equipDragonForm',formId,webSession})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data?.ok)throw new Error(data?.error==='dragon_form_not_claimed'?'Primero reclama esta forma desde el Buzón.':'No se pudo guardar la forma en tu perfil.');
 cachedForms=Array.isArray(data.unlockedDragonForms)?data.unlockedDragonForms:cachedForms;
 equippedForm=data.equippedDragonForm||'';
 lastFetch=Date.now();
 if(data.state)window.dispatchEvent(new CustomEvent('nerium:state-updated',{detail:data.state}));else window.dispatchEvent(new Event('nerium:state-refresh'));
}
window.addEventListener('nerium:state-refresh',()=>{lastFetch=0;loadForms(true).catch(()=>{})});
window.addEventListener('nerium:state-updated',event=>{const state=event.detail;if(!state||typeof state!=='object')return;cachedForms=Array.isArray(state.unlockedDragonForms)?state.unlockedDragonForms.filter(id=>STAGES.some(stage=>stage.id===id)):cachedForms;equippedForm=state.equippedDragonForm||'';lastFetch=Date.now()});
function profileDialog(){
 return Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).find(d=>Array.from(d.querySelectorAll('h3')).some(h=>h.textContent.trim()==='8 iconos predeterminados'))||null;
}
async function addStageOptions(){
 const dialog=profileDialog();if(!dialog)return;
 const title=Array.from(dialog.querySelectorAll('h3')).find(h=>h.textContent.trim()==='8 iconos predeterminados');
 if(!title)return;
 const grid=title.parentElement?.parentElement?.querySelector('.grid.grid-cols-4');
 if(!grid)return;
 await loadForms();
 const key=cachedForms.slice().sort().join(',')+'|'+equippedForm;
 let section=dialog.querySelector('.nerium-stage-avatar-section');
 if(!section){section=document.createElement('section');section.className='nerium-stage-avatar-section';grid.parentElement.insertAdjacentElement('afterend',section)}
 if(section.dataset.renderedForms===key)return;
 section.dataset.renderedForms=key;
 section.innerHTML='<h3>Formas del Dragón</h3><p>La evolución depende de los puntos reales acumulados por el grupo. Las formas aparecen aquí después de reclamarlas en el Buzón. Tu forma equipada se guarda y valida en el servidor.</p><div class="nerium-stage-avatar-grid"></div>';
 const list=section.querySelector('.nerium-stage-avatar-grid');
 const defaultButton=document.createElement('button');
 defaultButton.type='button';defaultButton.className='nerium-stage-avatar-option';
 defaultButton.setAttribute('aria-pressed',String(!equippedForm));
 const defaultLabel=document.createElement('span');defaultLabel.textContent='Forma predeterminada';
 defaultButton.append(defaultLabel);
 defaultButton.addEventListener('click',async()=>{
  defaultButton.disabled=true;
  try{await equipForm('');await addStageOptions()}
  catch(error){alert(error.message||'No se pudo guardar el perfil.');defaultButton.disabled=false}
 });
 list.append(defaultButton);
 for(const stage of STAGES){
  const unlocked=cachedForms.includes(stage.id);
  const button=document.createElement('button');button.type='button';button.className='nerium-stage-avatar-option';button.disabled=!unlocked;button.setAttribute('aria-pressed',String(equippedForm===stage.id));
  const img=document.createElement('img');img.src=stage.file;img.alt=stage.name;img.loading='lazy';
  const name=document.createElement('span');name.textContent=stage.name;
  button.append(img,name);
  if(!unlocked){const lock=document.createElement('small');lock.className='nerium-stage-avatar-lock';lock.textContent='Reclama esta forma en el Buzón';button.append(lock)}
  else if(equippedForm===stage.id){const active=document.createElement('small');active.className='nerium-stage-avatar-lock';active.textContent='Forma equipada';button.append(active)}
  button.addEventListener('click',async()=>{
   if(!unlocked)return;
   button.disabled=true;
   try{await equipForm(stage.id);await addStageOptions()}
   catch(error){button.disabled=false;alert(error.message||'No se pudo guardar la forma.')}
  });
  list.append(button);
 }
}
let queued=false;
const observer=new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;addStageOptions()})});
observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addStageOptions,{once:true});else addStageOptions();

/* Aviso de bienvenida de la actualización: una sola vez por versión en este navegador. */
(function showUpdateWelcome(){
 const key='nerium.welcome.2026-12-29b';
 try{if(localStorage.getItem(key)==='seen')return}catch{return}
 const style=document.createElement('style');
 style.textContent=`
 .nerium-welcome-backdrop{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:max(16px,env(safe-area-inset-top)) 14px max(16px,env(safe-area-inset-bottom));background:rgba(5,3,5,.86);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
 .nerium-welcome-card{position:relative;width:min(100%,520px);max-height:calc(100dvh - 32px);overflow:auto;border:1px solid #9a5c43;border-radius:22px;padding:clamp(20px,5vw,30px);color:#f8eeee;background:radial-gradient(ellipse at 50% 0%,#51252b 0%,#211116 48%,#100a0d 100%);box-shadow:0 24px 90px #000c}
 .nerium-welcome-kicker{margin:0 0 8px;color:#edc477;font-size:11px;font-weight:900;letter-spacing:.18em;text-transform:uppercase}
 .nerium-welcome-card h2{margin:0 0 10px;font-family:Georgia,serif;font-size:clamp(25px,7vw,34px);line-height:1.12;color:#fff0d4}
 .nerium-welcome-card p{margin:0 0 14px;color:#d9c4c6;font-size:14px;line-height:1.55}
 .nerium-welcome-list{display:grid;gap:9px;margin:17px 0 22px;padding:0;list-style:none}
 .nerium-welcome-list li{padding:10px 12px;border:1px solid #62323b;border-radius:12px;background:#160d11;color:#f0dfe0;font-size:13px;line-height:1.4}
 .nerium-welcome-list strong{color:#f1c979}
 .nerium-welcome-go{width:100%;min-height:50px;border:1px solid #f1c979;border-radius:13px;background:linear-gradient(135deg,#a63c39,#64202b);color:#fff7e8;font-size:15px;font-weight:900;box-shadow:0 8px 24px #0005}
 .nerium-welcome-later{width:100%;min-height:42px;margin-top:8px;border:1px solid #74444b;border-radius:12px;background:#170d11;color:#e8dadd;font-size:13px;font-weight:700}
 .nerium-welcome-close{position:absolute;top:12px;right:12px;width:36px;height:36px;border:1px solid #74444b;border-radius:50%;background:#170d11;color:#f5e5e5;font-size:20px}
 @media(max-width:420px){.nerium-welcome-card{border-radius:18px;padding:20px 16px}.nerium-welcome-list li{font-size:12px}}
 `;
 document.head.appendChild(style);
 const mount=()=>{
  if(document.querySelector('.nerium-welcome-backdrop'))return;
  const overlay=document.createElement('div');overlay.className='nerium-welcome-backdrop';overlay.setAttribute('role','presentation');
  const card=document.createElement('section');card.className='nerium-welcome-card';card.setAttribute('role','dialog');card.setAttribute('aria-modal','true');card.setAttribute('aria-labelledby','nerium-welcome-title');
  card.innerHTML='<button class="nerium-welcome-close" type="button" aria-label="Cerrar">×</button><p class="nerium-welcome-kicker">NERIUM DRAGON · ACTUALIZACIÓN</p><h2 id="nerium-welcome-title">¡Tu aventura sigue creciendo!</h2><p>Hemos preparado mejoras y novedades para que disfrutes más de tu dragón.</p><ul class="nerium-welcome-list"><li><strong>Recompensas y ligas:</strong> premios, iconos, marcos y formas del dragón para reclamar en el Buzón.</li><li><strong>Duelos:</strong> cinco modalidades para competir con otros jugadores.</li><li><strong>Minijuegos:</strong> mejoras en Cocina Dragón y Caza de Runas, con nuevos símbolos rúnicos.</li><li><strong>Experiencia móvil:</strong> ajustes de interfaz, navegación y estabilidad.</li></ul><button class="nerium-welcome-go" type="button">Ver actualizaciones</button><button class="nerium-welcome-later" type="button">Ahora no</button>';
  overlay.append(card);document.body.append(overlay);
  const close=()=>{try{localStorage.setItem(key,'seen')}catch{}overlay.remove()};
  card.querySelector('.nerium-welcome-close').addEventListener('click',close);
  card.querySelector('.nerium-welcome-later').addEventListener('click',close);
  card.querySelector('.nerium-welcome-go').addEventListener('click',()=>{
   close();
   let player='';
   try{player=localStorage.getItem('dragon.device')||''}catch{}
   window.dispatchEvent(new CustomEvent('nerium:open-new-inbox',{detail:{player,tab:'news'}}));
  });
  overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
  card.querySelector('.nerium-welcome-go').focus({preventScroll:true});
 };
 const start=()=>setTimeout(mount,650);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
})();