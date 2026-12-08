/* NERIUM shared browser API — separate Flor and Dragon accounts. */
(() => {
  "use strict";
  const COMMUNITY_API = "https://nerium-community.canaltelegram666.workers.dev";
  const GAME_APIS = {
    flor: "https://nerium-flor.canaltelegram666.workers.dev",
    dragon: "https://nerium-dragon.canaltelegram666.workers.dev"
  };
  const SESSION_KEYS = { flor:"nerium.flor.webSession.v1", dragon:"nerium.dragon.webSession.v1" };
  const sessionKey = game => SESSION_KEYS[game] || SESSION_KEYS.flor;
  function readSession(game) {
    try { const key=sessionKey(game); return {token:localStorage.getItem(key)||"",user:JSON.parse(localStorage.getItem(key+".user")||"null")}; }
    catch (_) { return {token:"",user:null}; }
  }
  function storeSession(game,data) {
    if(!data?.session)return;
    try{const key=sessionKey(game);localStorage.setItem(key,data.session);localStorage.setItem(key+".user",JSON.stringify(data.user||null));}catch(_){}
  }
  function clearSession(gameOrUserId,maybeUserId) {
    let game="flor",userId=maybeUserId;
    if(typeof gameOrUserId==="string"&&GAME_APIS[gameOrUserId])game=gameOrUserId;else userId=gameOrUserId;
    try{const key=sessionKey(game),current=readSession(game);if(userId&&current.user?.id&&Number(current.user.id)!==Number(userId))return;localStorage.removeItem(key);localStorage.removeItem(key+".user");}catch(_){}
  }
  function identity(game,payload={}) {
    const body={...payload};if(body.initData||body.webSession)return body;
    const session=readSession(game);
    if(session.token&&session.user?.is_account){body.webSession=session.token;return body;}
    const initData=window.Telegram?.WebApp?.initData||"";
    if(initData)body.initData=initData;else if(session.token)body.webSession=session.token;
    return body;
  }
  async function postJson(base,path,body) {
    const controller=typeof AbortController!=="undefined"?new AbortController():null;
    const timeout=controller?setTimeout(()=>controller.abort(),15000):null;
    try{
      const response=await fetch(base+path,{method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",...(controller?{signal:controller.signal}:{}),body:JSON.stringify(body)});
      const data=await response.json().catch(()=>({ok:false,error:"invalid_server_response"}));
      if(!response.ok&&!data.error&&!data.reason)data.error="http_"+response.status;
      return data;
    }finally{if(timeout)clearTimeout(timeout);}
  }
  async function game(gameName,action,extra={}) {
    const base=GAME_APIS[gameName];if(!base)return {ok:false,error:"game_not_supported"};
    return postJson(base,"/api/game",identity(gameName,{game:gameName,action,...extra}));
  }
  async function notify(gameName,payload={}) {
    const base=GAME_APIS[gameName];if(!base)return {ok:false,error:"game_not_supported"};
    const body=identity(gameName,payload);if(!body.initData&&!body.webSession)return {ok:false,error:"telegram_auth_required"};
    return postJson(base,gameName==="flor"?"/api/flor":"/api/dragon",body);
  }
  async function accountRegister(game,payload) {
    const base=GAME_APIS[game];if(!base)return {ok:false,error:"game_not_supported"};
    const result=await postJson(base,"/api/account",{game,action:"register",...payload});if(result?.ok&&result.session)storeSession(game,result);return result;
  }
  async function accountLogin(game,payload) {
    const base=GAME_APIS[game];if(!base)return {ok:false,error:"game_not_supported"};
    const result=await postJson(base,"/api/account",{game,action:"login",...payload});if(result?.ok&&result.session)storeSession(game,result);return result;
  }
  async function accountProfile(game) {
    const base=GAME_APIS[game];if(!base)return {ok:false,error:"game_not_supported"};
    return postJson(base,"/api/account",identity(game,{game,action:"profile"}));
  }
  async function updateAccountProfile(game,profile) {
    const base=GAME_APIS[game];if(!base)return {ok:false,error:"game_not_supported"};
    return postJson(base,"/api/account",identity(game,{game,action:"update",...profile}));
  }
  async function changePassword(game,currentPassword,newPassword) {
    const base=GAME_APIS[game];if(!base)return {ok:false,error:"game_not_supported"};
    return postJson(base,"/api/account",identity(game,{game,action:"password",currentPassword,newPassword}));
  }
  async function webLogin(code) {
    const result=await postJson(COMMUNITY_API,"/api/web-login",{code});if(result?.ok&&result.session&&result.user)storeSession("flor",result);return result;
  }
  async function guest(telegramId,name) {
    const result=await postJson(COMMUNITY_API,"/api/guest",{telegram_id:Number(telegramId),name:String(name||"Invitado").slice(0,80)});if(result?.ok&&result.session&&result.user)storeSession("flor",result);return result;
  }
  window.NERIUM_API=Object.freeze({game,notify,webLogin,guest,clearSession,accountRegister,accountLogin,accountProfile,updateAccountProfile,changePassword,getSessionUser:game=>readSession(game).user,logout:game=>clearSession(game)});
})();