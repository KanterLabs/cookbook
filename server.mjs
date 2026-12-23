import { completeLogin } from './src/lib/server/owner-login.js';
import { isOAuth, oauth } from './src/lib/server/chat-auth.js';
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
const env=process.env;
const config='/run/cookbook/settings.json';
if(existsSync(config)){
 const settings=JSON.parse(readFileSync(config,'utf8'));
 for(const key of ['ORIGIN','OWNER_HASH','WORKER_KEY'])env[key]=settings[key]||'';
}
const login='/run/cookbook/owner.json';
if(existsSync(login)){
 const settings=JSON.parse(readFileSync(login,'utf8'));
 env.KANTERLABS_LOGIN=settings.issuer;
 env.KANTERLABS_KEY=JSON.stringify(settings.publicKey);
}
if(!env.ORIGIN || !env.WORKER_KEY || env.WORKER_KEY.length<32 || !env.KANTERLABS_KEY || !env.KANTERLABS_LOGIN || !env.OWNER_HASH) throw Error('Missing service configuration');
const origin=new URL(env.ORIGIN);
const issuer=new URL(env.KANTERLABS_LOGIN);
const key=JSON.parse(env.KANTERLABS_KEY);
if(key.kty!=='EC'||key.crv!=='P-256'||!key.x||!key.y||key.d||issuer.username||issuer.password||issuer.search||issuer.hash)
 throw Error('Invalid owner login configuration');
if(!['localhost','127.0.0.1'].includes(origin.hostname) && (origin.protocol!=='https:'||issuer.protocol!=='https:'))
 throw Error('Expected HTTPS for cookbook and owner login');
env.JOB_CHANNEL=randomBytes(32).toString('hex');
env.BODY_SIZE_LIMIT='80M';
const {handler}=await import('./build/handler.js');
function listen(port,internal){
 const server=createServer((req,res)=>{
  delete req.headers['x-job-channel'];
  if(internal){
   if(req.url!=='/internal'||req.method!=='POST'){res.writeHead(404);res.end();return}
   req.headers['x-job-channel']=env.JOB_CHANNEL;
  }else if(req.url==='/readyz'&&req.socket.remoteAddress==='127.0.0.1'&&req.headers.host==='127.0.0.1:'+port){
   req.headers.host=origin.host;
  }else if(req.headers.host!==origin.host || req.url.startsWith('/internal') || !req.url.startsWith('/') || req.url.startsWith('//')){
   res.writeHead(404);res.end();return;
  }
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Permissions-Policy','geolocation=(), microphone=()');
  if(!internal && req.url==='/auth/kanterlabs')return completeLogin(req,res);
  if(!internal && isOAuth(req.url))return oauth(req,res);
  handler(req,res);
 });
 server.requestTimeout=120000;
 server.listen(Number(port),env.HOST||'0.0.0.0');
 return server;
}
const servers=[listen(env.PORT||8080,false),listen(env.JOBS_PORT||8081,true)];
process.on('SIGTERM',()=>{for(const s of servers)s.close();setTimeout(()=>process.exit(0),8000).unref()});
