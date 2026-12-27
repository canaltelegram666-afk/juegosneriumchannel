import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
const root=path.resolve(process.cwd(),"dist");
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".webmanifest":"application/manifest+json; charset=utf-8",".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".ico":"image/x-icon",".woff":"font/woff",".woff2":"font/woff2",".mp3":"audio/mpeg",".wav":"audio/wav"};
const server=createServer(async(req,res)=>{
 try{
  if(!["GET","HEAD"].includes(req.method||"GET")){res.writeHead(405,{"content-type":"text/plain; charset=utf-8","allow":"GET, HEAD"});res.end("Method not allowed");return;}
  const pathname=decodeURIComponent(new URL(req.url||"/","http://localhost").pathname);
  let target=path.resolve(root,"."+pathname);
  if(target!==root&&!target.startsWith(root+path.sep)){res.writeHead(403);res.end("Forbidden");return;}
  try{const info=await stat(target);if(info.isDirectory())target=path.join(target,"index.html");await stat(target);}
  catch{if(path.extname(pathname)){res.writeHead(404,{"content-type":"text/plain; charset=utf-8"});res.end("Not found");return;}target=path.join(root,"index.html");}
  const data=await readFile(target),ext=path.extname(target).toLowerCase();
  res.writeHead(200,{"content-type":types[ext]||"application/octet-stream","content-length":data.length,"cache-control":ext===".html"?"no-cache":"public, max-age=31536000, immutable","x-content-type-options":"nosniff"});
  res.end(req.method==="HEAD"?undefined:data);
 }catch(error){console.error("Dragon frontend server error:",error?.name||"Error");if(!res.headersSent)res.writeHead(500,{"content-type":"text/plain; charset=utf-8"});res.end("Internal server error");}
});
const port=Number(process.env.PORT||8080);server.listen(port,"0.0.0.0",()=>console.log(`NERIUM Dragon frontend listening on 0.0.0.0:${port}`));
