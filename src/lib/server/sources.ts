import {lookup} from 'node:dns/promises';
import {request as http} from 'node:http';
import {request as https} from 'node:https';
import {parse} from 'parse5';
import ipaddr from 'ipaddr.js';
import sharp from 'sharp';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const reject=()=>{throw Error('Unsupported source')};
export function checkURL(s:string){
 const u=new URL(s);
 if(s.length>2048||!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port||!u.hostname.includes('.')||/\.(home|internal|local|lan|localhost|test|onion)\.?$/i.test(u.hostname))return reject();
 u.hash='';return u;
}
async function fetchPage(u:URL,signal:AbortSignal,depth=0):Promise<string>{
 if(depth>3||signal.aborted)return reject();
 const addresses=await Promise.race([lookup(u.hostname,{all:true,family:4}),new Promise<never>((_,fail)=>signal.addEventListener('abort',()=>fail(Error('Timeout')),{once:true}))]);
 if(!addresses.length||addresses.some(x=>ipaddr.process(x.address).range()!=='unicast'))return reject();
 // Pin the checked answer to this socket. TLS still verifies the URL hostname.
 const response=await new Promise<import('node:http').IncomingMessage>((ok,fail)=>{
  const req=(u.protocol==='https:'?https:http)(u,{signal,agent:false,family:4,
   lookup:(_name,_opts,callback)=>callback(null,addresses[0].address,4),
   headers:{'User-Agent':'CookbookRecipeReader/1.0','Accept':'text/html,application/xhtml+xml','Accept-Encoding':'identity'}},ok);
  req.on('error',fail);req.end();
 });
 const status=response.statusCode||0;
 if(status>=300&&status<400&&response.headers.location){
  response.destroy();return fetchPage(checkURL(new URL(response.headers.location,u).href),signal,depth+1);
 }
 if(status!==200||!/^text\/html|^application\/xhtml\+xml/i.test(response.headers['content-type']||'')){response.destroy();return reject()}
 const parts:Buffer[]=[];let n=0;
 for await(const chunk of response){
  n+=chunk.length;if(n>3500000){response.destroy();return reject()}parts.push(chunk);
 }
 return Buffer.concat(parts).toString('utf8');
}
export async function extractPage(s:string,choice:number){
 const html=await fetchPage(checkURL(s),AbortSignal.timeout(14000));
 const nodes:any[]=[parse(html)],visible:string[]=[],main:string[]=[],recipes:any[]=[];
 let count=0;
 while(nodes.length&&++count<120000){
  const n=nodes.pop();
  if(n.nodeName==='script'){
   if(n.attrs?.some((a:any)=>a.name==='type'&&a.value.toLowerCase()==='application/ld+json')){
    try{
     const json=JSON.parse(n.childNodes[0].value);
     const parts=[json];
     for(let k=0;k<parts.length&&k<5000;k++){
      const v=parts[k];if(!v||typeof v!=='object')continue;
      if([v['@type']].flat().includes('Recipe'))recipes.push(v);
      else for(const child of Object.values(v))if(child&&typeof child==='object')parts.push(child);
     }
    }catch{/* malformed metadata falls back to page text */}
   }continue;
  }
  if(['style','nav','header','footer','aside','form','head-title','svg','noscript','iframe','template'].includes(n.nodeName)||n.attrs?.some((a:any)=>a.name==='hidden'||(a.name==='aria-hidden'&&a.value==='true')))continue;
  if(n.nodeName==='#text'){
   const t=n.value.replace(/\s+/g,' ').trim();
   if(t){visible.push(t);if(n.inMain)main.push(t)}
  }
  if(n.childNodes)for(let i=n.childNodes.length-1;i>=0;i--){
   const c=n.childNodes[i];c.inMain=n.inMain||n.tagName==='main'||n.tagName==='article';nodes.push(c);
  }
 }
 const found=recipes.slice(0,24),options=found.map((r,i)=>String(r.name||'Recipe '+(i+1)).slice(0,120));
 if(found.length>1&&(!Number.isInteger(choice)||choice<0||choice>=found.length))return {options,text:''};
 if(found.length){
  const r=found[choice<0?0:choice];
  const text=Object.entries(r).filter(([k])=>['name','recipeIngredient','recipeInstructions','cookTime','totalTime','prepTime','recipeYield','recipeCategory','author'].includes(k))
   .map(([k,v])=>k+' '+JSON.stringify(v)).join('\n');
  if(r.recipeIngredient&&r.recipeInstructions)return {options,text:text.slice(0,40000)};
 }
 const t=(main.join('').length>120?main:visible).join('\n');
 if(t.length<35)return reject();
 const start=t.search(/ingredients|what you.ll need/i);
 return {options,text:t.slice(Math.max(0,start-2000)).slice(0,40000)};
}
sharp.cache(false);sharp.concurrency(1);
export async function photo(file:File,cover=false){
 if(!file.size||file.size>12*1024*1024)throw Error('Choose an image under 12 MB.');
 const bytes=Buffer.from(await file.arrayBuffer());
 const opts={limitInputPixels:52000000,failOn:'error' as const};
 let src=sharp(bytes,opts),dir='';
 try{
  const info=await src.metadata();
  if(!['jpeg','png','heif','webp'].includes(info.format||''))return reject();
  if(info.format==='heif'){
   dir=await mkdtemp(tmpdir()+'/cookbook-');
   await writeFile(dir+'/photo.heic',bytes,{mode:0o600});
   await promisify(execFile)('heif-convert',['-q','95',dir+'/photo.heic',dir+'/photo.jpg'],{timeout:18000,maxBuffer:8192});
   src=sharp(dir+'/photo.jpg',opts);
  }
  const size=cover?1600:2400;
  return await src.rotate().resize(size,size,{fit:'inside',withoutEnlargement:true}).flatten({background:'#fff'}).jpeg({quality:87,mozjpeg:true}).toBuffer();
 }finally{if(dir)await rm(dir,{recursive:true,force:true})}
}
