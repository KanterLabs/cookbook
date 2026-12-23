// Server-only. The gateway signs a proof of a live owner session, never a shared browser cookie.
import { createHash, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { importJWK, jwtVerify } from 'jose';

const hash = text => createHash('sha256').update(text).digest('base64url');
const random = () => randomBytes(32).toString('base64url');
const now = () => Math.floor(Date.now()/1000);
const prefix = () => process.env.ORIGIN.startsWith('https:') ? '__Host-' : '';
export const sessionName = () => prefix()+'cookbook-owner';
const stateName = () => prefix()+'cookbook-browser';
const cookie = (name,value,age) => name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(prefix()?'; Secure':'');
let sql;
function sessions(){
 if (sql) return sql;
 const dir=process.env.DATA_DIR||'data';
 mkdirSync(dir,{recursive:true,mode:0o700});
 sql=new DatabaseSync(join(dir,'connections.sqlite'));
 sql.exec(`PRAGMA busy_timeout=5000;
   CREATE TABLE IF NOT EXISTS owner_sessions(
    digest TEXT PRIMARY KEY, nonce TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0
   )`);
 return sql;
}
export function signedIn(token){
 return !!token && /^[\w-]{43}$/.test(token) &&
  !!sessions().prepare('SELECT 1 FROM owner_sessions WHERE digest=? AND expires>? AND revoked=0').get(hash(token),now());
}
export function startLogin(url){
 const target=url.pathname+url.search;
 if (Buffer.byteLength(target)>2500) return new Response('Sign-in URL too long',{status:414});
 const browser=random()+'.'+Buffer.from(target).toString('base64url');
 const location=new URL(process.env.KANTERLABS_LOGIN);
 location.searchParams.set('state',hash(browser));
 return new Response(null,{status:302,headers:{
  'cache-control':'private, no-store','referrer-policy':'no-referrer','x-robots-tag':'noindex',
  'set-cookie':cookie(stateName(),browser,600),location:location.href
 }});
}
export function endLogin(token){
 if (token) sessions().prepare('UPDATE owner_sessions SET revoked=1 WHERE digest=?').run(hash(token));
 return new Response(null,{status:303,headers:{
  'cache-control':'private, no-store','set-cookie':cookie(sessionName(),'',0),location:'/'
 }});
}

// A cross-origin POST only from the configured gateway. All other forms retain SvelteKit's CSRF protection.
export async function completeLogin(req,res){
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 const deny=()=>{res.writeHead(403,{'Content-Type':'text/plain; charset=utf-8'});res.end('Sign-in expired or invalid. Return to the cookbook to sign in again.')};
 try {
  const issuer=process.env.KANTERLABS_LOGIN;
  if (req.method!=='POST'||req.headers.origin!==new URL(issuer).origin||
     req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded')return deny();
  const name=stateName()+'=';
  const values=(req.headers.cookie||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(name));
  if (values.length!==1)return deny();
  const browser=values[0].slice(name.length);
  if (!/^[\w-]{43}\.[\w-]{1,3400}$/.test(browser))return deny();
  const target=Buffer.from(browser.split('.')[1],'base64url').toString();
  const parsed=new URL(target,process.env.ORIGIN);
  if (parsed.origin!==process.env.ORIGIN||!/^\/owner(?:\/|$)/.test(parsed.pathname)||target!==parsed.pathname+parsed.search)return deny();
  let body='';
  for await(const chunk of req){body+=chunk.toString();if(body.length>4096)return deny()}
  const form=new URLSearchParams(body);
  if(form.size!==1||!form.get('proof'))return deny();
  const publicKey=await importJWK(JSON.parse(process.env.KANTERLABS_KEY),'ES256');
  const {payload}=await jwtVerify(form.get('proof'),publicKey,{
   algorithms:['ES256'],typ:'cookbook-login+jwt',issuer,audience:process.env.ORIGIN,subject:'owner',
   maxTokenAge:'45s',requiredClaims:['nonce','iat','exp','until']
  });
  if (payload.nonce!==hash(browser)||!Number.isSafeInteger(payload.until)||payload.until<=now()||
   payload.until>payload.iat+900||payload.exp>payload.iat+45||payload.exp>payload.until)return deny();
  const token=random();
  sessions().prepare('DELETE FROM owner_sessions WHERE expires<=?').run(now());
  const ok=sessions().prepare('INSERT OR IGNORE INTO owner_sessions(digest,nonce,expires) VALUES(?,?,?)')
   .run(hash(token),payload.nonce,payload.until);
  if(!ok.changes)return deny();
  res.writeHead(303,{Location:target,'Set-Cookie':[cookie(stateName(),'',0),cookie(sessionName(),token,payload.until-now())]});
  res.end();
 }catch{return deny()}
}
