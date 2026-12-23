// Shared by the Node OAuth endpoints and SvelteKit. One owner and one pinned client.
import { randomBytes, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const client = 'https://chatgpt.com/oauth/client.json';
export const callback = 'https://chatgpt.com/connector_platform_oauth_redirect';
export const scopes = ['recipes.read', 'recipes.create'];
export const issuer = () => process.env.ORIGIN;
export const resource = () => issuer() + '/mcp';
const random = () => randomBytes(32).toString('base64url');
const hash = value => createHash('sha256').update(value).digest('base64url');
const authorizedOwner = () => hash('cookbook-profile:' + process.env.OWNER_HASH);
let store;
function db() {
 if (store) return store;
 const root = process.env.DATA_DIR || 'data';
 mkdirSync(root, { recursive:true, mode:0o700 });
 const sql = new DatabaseSync(join(root, 'connections.sqlite'));
 sql.exec(`
  PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS credentials(
    digest TEXT PRIMARY KEY, kind TEXT, profile TEXT, audience TEXT, scope TEXT,
    expires INTEGER, challenge TEXT, family TEXT
  );
  CREATE TABLE IF NOT EXISTS consent(digest TEXT PRIMARY KEY, expires INTEGER);
 `);
 store = sql;
 return store;
}
function atomic(fn) {
 const sql = db();
 sql.exec('BEGIN IMMEDIATE');
 try {
  const result = fn(sql);
  sql.exec('COMMIT');
  return result;
 } catch (err) { sql.exec('ROLLBACK'); throw err; }
}
function cleanup(sql) {
 for (const table of ['consent','credentials']) sql.prepare('DELETE FROM '+table+' WHERE expires<=?').run(Date.now());
}
function issue(kind,seconds,scope,family,challenge='') {
 const key=random();
 db().prepare('INSERT INTO credentials VALUES (?,?,?,?,?,?,?,?)')
  .run(hash(key),kind,authorizedOwner(),resource(),scope,Date.now()+seconds*1000,challenge,family);
 return key;
}
function lookup(key) {
 if (!key || !/^[\w-]{43}$/.test(key)) return;
 return db().prepare('SELECT * FROM credentials WHERE digest=? AND profile=? AND audience=? AND expires>?')
  .get(hash(key),authorizedOwner(),resource(),Date.now());
}
export function access(key) {
 const row=lookup(key);
 if (row?.kind==='access') return {id:String(row.profile), scopes:String(row.scope).split(' ')};
}
export function connected() {
 return !!db().prepare("SELECT 1 FROM credentials WHERE kind IN ('access','refresh') AND profile=? AND audience=? AND expires>?")
  .get(authorizedOwner(),resource(),Date.now());
}
export function disconnect() {
 atomic(sql=>sql.exec('DELETE FROM credentials; DELETE FROM consent;'));
}
function unique(params) {
 return new Set(params.keys()).size===params.size;
}
export function authorization(params) {
 const p=Object.fromEntries(params);
 const requested=(p.scope ?? scopes.join(' ')).split(' ');
 if (!unique(params) || p.client_id!==client || p.redirect_uri!==callback || p.response_type!=='code'
  || p.code_challenge_method!=='S256' || !/^[\w-]{43}$/.test(p.code_challenge||'')
  || !p.state || p.state.length>2048 || p.resource!==resource() || !requested.every(s=>scopes.includes(s))) return;
 return {state:p.state,challenge:p.code_challenge,scope:[...new Set(requested)].join(' ')};
}
export async function verifyClient() {
 if (new URL(issuer()).protocol==='http:') return; // server.mjs allows HTTP on loopback for tests only
 const response=await fetch(client,{redirect:'error',signal:AbortSignal.timeout(5000)});
 if (!response.ok) throw Error('Client metadata unavailable');
 const data=await response.json();
 if (data.client_id!==client || !Array.isArray(data.redirect_uris) || !data.redirect_uris.includes(callback)
   || !data.token_endpoint_auth_methods_supported?.includes('none')) throw Error('Client metadata changed');
}
const binding = (nonce,request) => hash(JSON.stringify([nonce,authorizedOwner(),resource(),request]));
export function startConsent(request) {
 return atomic(sql=>{
  cleanup(sql);
  const nonce=random();
  sql.prepare('INSERT INTO consent VALUES (?,?)').run(binding(nonce,request),Date.now()+600000);
  return nonce;
 });
}
export function finishConsent(nonce,request,allow) {
 return atomic(sql=>{
  if (!nonce || !sql.prepare('DELETE FROM consent WHERE digest=? AND expires>?').run(binding(nonce,request),Date.now()).changes) return;
  const target=new URL(callback);
  target.searchParams.set('state',request.state);
  target.searchParams.set('iss',issuer());
  if (allow) target.searchParams.set('code',issue('code',90,request.scope,random(),request.challenge));
  else target.searchParams.set('error','access_denied');
  return target.href;
 });
}
function exchange(p) {
 const refresh=p.grant_type==='refresh_token';
 if (!refresh && p.grant_type!=='authorization_code') return {error:'unsupported_grant_type'};
 if (p.resource!==resource() && !(refresh && !p.resource)) return {error:'invalid_target'};
 const row=lookup(refresh?p.refresh_token:p.code);
 if (row && refresh && row.kind==='used') db().prepare('DELETE FROM credentials WHERE family=?').run(row.family);
 if (!row || row.kind!==(refresh?'refresh':'code')) return {error:'invalid_grant'};
 if (!refresh && (p.redirect_uri!==callback || !/^[\w.~\-]{43,128}$/.test(p.code_verifier||'')
  || hash(p.code_verifier)!==row.challenge)) return {error:'invalid_grant'};
 if (p.scope && !p.scope.split(' ').every(s=>row.scope.split(' ').includes(s))) return {error:'invalid_scope'};
 const scope=p.scope||row.scope;
 if (refresh) db().prepare("UPDATE credentials SET kind='used' WHERE digest=?").run(row.digest);
 else db().prepare('DELETE FROM credentials WHERE digest=?').run(row.digest);
 return {access_token:issue('access',3600,scope,row.family),token_type:'Bearer',expires_in:3600,
  refresh_token:issue('refresh',30*86400,scope,row.family),scope};
}
function discovery(path) {
 const origin=issuer();
 if (['/.well-known/oauth-protected-resource/mcp','/.well-known/oauth-protected-resource'].includes(path))
  return {resource:resource(),authorization_servers:[origin],scopes_supported:scopes,bearer_methods_supported:['header'],resource_name:'Shane’s Cookbook'};
 if (path==='/.well-known/oauth-authorization-server') return {
  issuer:origin,authorization_endpoint:origin+'/owner/chatgpt/authorize',token_endpoint:origin+'/oauth/token',
  revocation_endpoint:origin+'/oauth/revoke',response_types_supported:['code'],grant_types_supported:['authorization_code','refresh_token'],
  code_challenge_methods_supported:['S256'],token_endpoint_auth_methods_supported:['none'],revocation_endpoint_auth_methods_supported:['none'],
  scopes_supported:scopes,client_id_metadata_document_supported:true,authorization_response_iss_parameter_supported:true
 };
}
// Only these protocol endpoints receive cross-site POSTs. All owner forms still go through SvelteKit CSRF and Access.
export async function oauth(req,res) {
 res.setHeader('Content-Type','application/json');
 res.setHeader('Cache-Control','no-store');
 function send(status,data) { res.writeHead(status);res.end(JSON.stringify(data)); }
 try {
  const path=req.url.split('?')[0];
  const meta=discovery(path);
  if (meta) return ['GET','HEAD'].includes(req.method)?send(200,meta):send(405,{});
  if (req.method!=='POST') return send(405,{});
  if (req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded') return send(400,{error:'invalid_request'});
  let bytes=0;
  const body=[];
  for await (const chunk of req) {
   bytes+=chunk.length;
   if (bytes>8192) return send(413,{error:'invalid_request'});
   body.push(chunk);
  }
  const params=new URLSearchParams(Buffer.concat(body).toString('utf8'));
  const p=Object.fromEntries(params);
  if (!unique(params)) return send(400,{error:'invalid_request'});
  if (p.client_id!==client || req.headers.authorization || p.client_secret || p.client_assertion) return send(400,{error:'invalid_client'});
  if (path==='/oauth/revoke') {
   const row=lookup(p.token);
   if (row) db().prepare('DELETE FROM credentials WHERE family=?').run(row.family);
   return send(200,{});
  }
  const data=atomic(sql=>{cleanup(sql);return exchange(p)});
  send(data.error?400:200,data);
 } catch { send(500,{error:'server_error'}); }
}
export function isOAuth(url) {
 const path=url.split('?')[0];
 return path==='/oauth/token' || path==='/oauth/revoke' || !!discovery(path);
}
