import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const archive=path.resolve(root,'../migration-source/dragon-gameboost/sections');
for(let i=1;i<=10;i++){
 const name='section-'+String(i).padStart(2,'0')+'.json';
 const data=JSON.parse(await readFile(path.join(archive,name),'utf8'));
 for(const [relative,file] of Object.entries(data.files||{})){
  if(!(relative.startsWith('dragon-gameboost/src/')||relative==='dragon-gameboost/vite.config.ts'||relative==='dragon-gameboost/tsconfig.json'))continue;
  const target=path.resolve(root,'..',relative);
  await mkdir(path.dirname(target),{recursive:true});
  const bytes=file.type==='binary'?Buffer.from(file.base64,'base64'):Buffer.from(typeof file.content==='string'?file.content:JSON.stringify(file.content,null,2));
  await writeFile(target,bytes);
 }
}
console.log('Dragon React source restored from the versioned migration archive.');
