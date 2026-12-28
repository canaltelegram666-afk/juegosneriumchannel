self.addEventListener('install',()=>self.skipWaiting())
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
 if(tab){await tab.focus();tab.postMessage(data.mid||data.type==='news'?{type:'open',mid:data.mid||'',panel:data.panel||(data.type==='news'?'news':'duels')}:{type:'refresh'});return}
 const url=new URL(self.registration.scope)
 if(data.mid||data.type==='news')url.searchParams.set('aviso',data.panel||data.mid||'news')
 await self.clients.openWindow(url.href)
})()))
