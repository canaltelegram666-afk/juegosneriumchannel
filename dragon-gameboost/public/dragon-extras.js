(() => {
'use strict';
const STAGES=[
 {id:'stage-01-huevo',number:1,file:'/iconos/dragon/stages/stage-01-huevo.png',name:'Huevo'},
 {id:'stage-02-huevo-fisurado',number:2,file:'/iconos/dragon/stages/stage-02-huevo-fisurado.png',name:'Huevo fisurado'},
 {id:'stage-03-huevo-agrietado',number:3,file:'/iconos/dragon/stages/stage-03-huevo-agrietado.png',name:'Huevo agrietado'},
 {id:'stage-04-eclosion',number:4,file:'/iconos/dragon/stages/stage-04-eclosion.png',name:'Eclosión'},
 {id:'stage-05-nacimiento',number:5,file:'/iconos/dragon/stages/stage-05-nacimiento.png',name:'Nacimiento'},
 {id:'stage-06-cria',number:6,file:'/iconos/dragon/stages/stage-06-cria.png',name:'Cría'},
 {id:'stage-07-bebe',number:7,file:'/iconos/dragon/stages/stage-07-bebe.png',name:'Bebé'},
 {id:'stage-08-bebe-alado',number:8,file:'/iconos/dragon/stages/stage-08-bebe-alado.png',name:'Bebé alado'},
 {id:'stage-09-pequeno',number:9,file:'/iconos/dragon/stages/stage-09-pequeno.png',name:'Pequeño'},
 {id:'stage-10-joven',number:10,file:'/iconos/dragon/stages/stage-10-joven.png',name:'Joven'},
 {id:'stage-11-adulto',number:11,file:'/iconos/dragon/stages/stage-11-adulto.png',name:'Adulto'},
 {id:'stage-12-legendario',number:12,file:'/iconos/dragon/stages/stage-12-legendario.png',name:'Legendario'}
];
const css=document.createElement('style');
css.textContent=`
.mail .letter{width:min(100%,672px)!important;max-width:672px!important;max-height:92dvh!important;border-radius:1rem!important;border:1px solid #5B212C!important;background:#130B0E!important;padding:clamp(16px,3vw,24px)!important;box-shadow:0 24px 80px #000b!important}
.mail{padding:12px!important;background:#000b!important;backdrop-filter:blur(8px)!important}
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
let lastFetch=0;
let loading=null;
async function unlockedForms(){
 if(Date.now()-lastFetch<12000)return cachedForms;
 if(loading)return loading;
 loading=(async()=>{
  try{
   const session=localStorage.getItem('nerium.dragon.webSession.v1');
   if(!session){cachedForms=[];return cachedForms}
   const response=await fetch('/api/game',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({game:'dragon',action:'load_state',webSession:session})});
   const data=await response.json();
   cachedForms=response.ok&&data?.ok&&Array.isArray(data.state?.unlockedDragonForms)?data.state.unlockedDragonForms.filter(id=>STAGES.some(stage=>stage.id===id)):[];
  }catch{cachedForms=[]}
  lastFetch=Date.now();
  return cachedForms;
 })();
 try{return await loading}finally{loading=null}
}
function profileDialog(){
 return Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).find(d=>Array.from(d.querySelectorAll('h3')).some(h=>h.textContent.trim()==='8 iconos predeterminados'))||null;
}
function findProfileSave(dialog){
 return Array.from(dialog.querySelectorAll('button')).find(b=>/guardar avatar y marco|guardar cambios de perfil/i.test(b.textContent.trim()));
}
async function selectStageAvatar(stage,dialog){
 const input=dialog.querySelector('input[type="file"][accept*="image/png"]');
 if(!input)throw new Error('No se encontró el selector de fotografía del perfil.');
 const response=await fetch(stage.file,{cache:'force-cache'});
 if(!response.ok)throw new Error('No se pudo cargar la forma del dragón.');
 const blob=await response.blob();
 const file=new File([blob],'nerium-dragon-stage-'+stage.number+'.png',{type:'image/png'});
 const transfer=new DataTransfer();transfer.items.add(file);input.files=transfer.files;
 input.dispatchEvent(new Event('change',{bubbles:true}));
 const save=findProfileSave(dialog);
 if(!save)throw new Error('Pulsa Guardar avatar y marco para aplicar la forma.');
 save.disabled=true;save.textContent='Preparando forma…';
 window.setTimeout(()=>{save.disabled=false;save.textContent='Guardar avatar y marco';},900);
}
async function addStageOptions(){
 const dialog=profileDialog();if(!dialog)return;
 const title=Array.from(dialog.querySelectorAll('h3')).find(h=>h.textContent.trim()==='8 iconos predeterminados');
 if(!title)return;
 const grid=title.parentElement?.parentElement?.querySelector('.grid.grid-cols-4');
 if(!grid)return;
 const unlocked=await unlockedForms();
 const key=unlocked.slice().sort().join(',');
 let section=dialog.querySelector('.nerium-stage-avatar-section');
 if(!section){section=document.createElement('section');section.className='nerium-stage-avatar-section';grid.parentElement.insertAdjacentElement('afterend',section)}
 if(section.dataset.renderedForms===key)return;
 section.dataset.renderedForms=key;
 section.innerHTML='<h3>Formas desbloqueadas del Dragón</h3><p>Las formas se habilitan con el XP total del grupo y llegan al Buzón. Reclama cada forma antes de seleccionarla y guarda el perfil para usarla como imagen.</p><div class="nerium-stage-avatar-grid"></div>';
 const list=section.querySelector('.nerium-stage-avatar-grid');
 for(const stage of STAGES){
  const button=document.createElement('button');button.type='button';button.className='nerium-stage-avatar-option';button.disabled=!unlocked.includes(stage.id);button.setAttribute('aria-pressed','false');
  const img=document.createElement('img');img.src=stage.file;img.alt=stage.name;img.loading='lazy';
  const name=document.createElement('span');name.textContent=stage.name;
  button.append(img,name);
  if(button.disabled){const lock=document.createElement('small');lock.className='nerium-stage-avatar-lock';lock.textContent='Reclama la forma en Buzón';button.append(lock)}
  button.addEventListener('click',async()=>{if(button.disabled)return;list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed','false'));button.setAttribute('aria-pressed','true');try{await selectStageAvatar(stage,dialog)}catch(e){button.setAttribute('aria-pressed','false');alert(e.message||'No se pudo seleccionar la forma.')}});
  list.append(button);
 }
}
let queued=false;
const observer=new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;addStageOptions()})});
observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',addStageOptions,{once:true});else addStageOptions();
})();