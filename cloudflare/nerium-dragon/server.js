import { createServer } from "node:http";
import api from "./src/index.js";
const required=["DATABASE_URL","ACCOUNT_SESSION_SECRET"];
const missing=required.filter(name=>!process.env[name]);
if(missing.length){console.error("Missing required environment variables:",missing.join(", "));process.exit(1);}
const names=["DATABASE_URL","ACCOUNT_SESSION_SECRET","DRAGON_ACHIEVEMENT_SECRET","DRAGON_PUSH_KEYS","TG_GROUP"];
const env=Object.fromEntries(names.map(name=>[name,process.env[name]]));
const blocked=new Set(["connection","content-length","host","keep-alive","proxy-authenticate","proxy-authorization","te","trailer","transfer-encoding","upgrade"]);
const context={waitUntil(promise){Promise.resolve(promise).catch(error=>console.error("Dragon background task failed:",error?.name||"Error"));}};
const server=createServer(async(req,res)=>{
 try{
  const method=req.method||"GET",host=req.headers["x-forwarded-host"]||req.headers.host||"localhost";
  const proto=String(req.headers["x-forwarded-proto"]||"https").split(",")[0].trim();
  const url=new URL(req.url||"/",`${proto}://${host}`),headers=new Headers();
  for(const [name,value] of Object.entries(req.headers)){if(value===undefined||blocked.has(name.toLowerCase()))continue;headers.set(name,Array.isArray(value)?value.join(", "):String(value));}
  let body;
  if(method!=="GET"&&method!=="HEAD"){const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>1_300_000){res.writeHead(413,{"content-type":"application/json; charset=utf-8"});res.end(JSON.stringify({ok:false,error:"request_too_large"}));return;}chunks.push(chunk);}body=Buffer.concat(chunks);}
  const request=new Request(url,{method,headers,...(body&&body.length?{body}:{})});
  const response=await api.fetch(request,env,context);
  res.statusCode=response.status;response.headers.forEach((value,name)=>res.setHeader(name,value));res.end(Buffer.from(await response.arrayBuffer()));
 }catch(error){console.error("Dragon API server error:",error?.name||"Error",error?.message||"Unknown error");if(!res.headersSent)res.writeHead(500,{"content-type":"application/json; charset=utf-8"});res.end(JSON.stringify({ok:false,error:"internal_service_error"}));}
});
const port=Number(process.env.PORT||8080);server.requestTimeout=35_000;server.headersTimeout=40_000;
server.listen(port,"0.0.0.0",()=>console.log(`NERIUM Dragon API listening on 0.0.0.0:${port}`));
let scheduleTimer;let stopped=false;
async function runScheduled(){if(stopped)return;try{await api.scheduled({scheduledTime:Date.now(),cron:"*/10 * * * *"},env,context);console.log("Dragon scheduled cycle completed");}catch(error){console.error("Dragon scheduled cycle failed:",error?.name||"Error",error?.message||"Unknown error");}}
function scheduleNext(){const now=new Date(),remainder=now.getUTCMinutes()%10;const delay=((10-remainder)%10)*60_000-now.getUTCSeconds()*1_000-now.getUTCMilliseconds()+250;scheduleTimer=setTimeout(async()=>{await runScheduled();scheduleTimer=setInterval(runScheduled,10*60_000);scheduleTimer.unref?.();},Math.max(1_000,delay));scheduleTimer.unref?.();}
scheduleNext();
function shutdown(){stopped=true;if(scheduleTimer){clearTimeout(scheduleTimer);clearInterval(scheduleTimer);}server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),10_000).unref?.();}
process.on("SIGTERM",shutdown);process.on("SIGINT",shutdown);
