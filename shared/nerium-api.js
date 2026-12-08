/* NERIUM shared browser API — independent email/password accounts per game. */
(() => {
  "use strict";
  const GAME_APIS={flor:"https://nerium-flor.canaltelegram666.workers.dev",dragon:"https://nerium-dragon.canaltelegram666.workers.dev"};
  const SESSION_KEYS={flor:"nerium.flor.webSession.v1",dragon:"nerium.dragon.webSession.v1"};
  const key=g=>SESSION_KEYS[g]||SESSION_KEYS.flor;
  function read(g){try{return{token:localStorage.getItem(key(g))||"",user:JSON.parse(localStorage.getItem(key(g)+".user")||"null")}}catch(_){return{token:"",user:null}}}
  function store(g,d){if(!d?.session)return;try{localStorage.setItem(key(g),d.session);localStorage.setItem(key(g)+".user",JSON.stringify(d.user||null))}catch(_){}}
  function clear(g){try{localStorage.removeItem(key(g));localStorage.removeItem(key(g)+".user")}catch(_){}}
  function identity(g,p={}){const b={...p};if(!b.webSession){const s=read(g);if(s.token)b.webSession=s.token}return b}
  async function post(base,path,body){const c=typeof AbortController!=="undefined"?new AbortController():null,t=c?setTimeout(()=>c.abort(),15000):null;try{const r=await fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",...(c?{signal:c.signal}:{}),body:JSON.stringify(body)});const d=await r.json().catch(()=>({ok:false,error:"invalid_server_response"}));if(!r.ok&&!d.error)d.error="http_"+r.status;return d}finally{if(t)clearTimeout(t)}}
  async function game(g,a,x={}){const b=GAME_APIS[g];return b?post(b,"/api/game",identity(g,{game:g,action:a,...x})):{ok:false,error:"game_not_supported"}}
  async function accountRegister(g,p){const b=GAME_APIS[g];if(!b)return{ok:false,error:"game_not_supported"};const d=await post(b,"/api/account",{game:g,action:"register",...p});if(d?.ok&&d.session)store(g,d);return d}
  async function accountLogin(g,p){const b=GAME_APIS[g];if(!b)return{ok:false,error:"game_not_supported"};const d=await post(b,"/api/account",{game:g,action:"login",...p});if(d?.ok&&d.session)store(g,d);return d}
  async function accountProfile(g){const b=GAME_APIS[g];return b?post(b,"/api/account",identity(g,{game:g,action:"profile"})):{ok:false,error:"game_not_supported"}}
  async function updateAccountProfile(g,p){const b=GAME_APIS[g];return b?post(b,"/api/account",identity(g,{game:g,action:"update",...p})):{ok:false,error:"game_not_supported"}}
  async function changePassword(g,currentPassword,newPassword){const b=GAME_APIS[g];return b?post(b,"/api/account",identity(g,{game:g,action:"password",currentPassword,newPassword})):{ok:false,error:"game_not_supported"}}
  async function forgotPassword(g,email){const b=GAME_APIS[g];return b?post(b,"/api/account",{game:g,action:"forgotPassword",email}):{ok:false,error:"game_not_supported"}}
  async function resetPassword(g,token,newPassword){const b=GAME_APIS[g];return b?post(b,"/api/account",{game:g,action:"resetPassword",token,newPassword}):{ok:false,error:"game_not_supported"}}
  window.NERIUM_API=Object.freeze({game,accountRegister,accountLogin,accountProfile,updateAccountProfile,changePassword,forgotPassword,resetPassword,clearSession:clear,logout:clear,getSessionUser:g=>read(g).user});
})();