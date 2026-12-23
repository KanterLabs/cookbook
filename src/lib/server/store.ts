import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {error} from '@sveltejs/kit';
import {empty, publicLink, resultSchema, type Recipe} from '$lib/recipe';

let connection:DatabaseSync;
export function db(){
 if(connection)return connection;
 const root=process.env.DATA_DIR||'data';
 mkdirSync(root,{recursive:true,mode:0o700});
 const sql=new DatabaseSync(join(root,'cookbook.sqlite'));
 sql.exec(`
 PRAGMA journal_mode=WAL;
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS books(id TEXT PRIMARY KEY,slug TEXT UNIQUE,live INTEGER,updated INTEGER);
 CREATE TABLE IF NOT EXISTS revisions(n INTEGER PRIMARY KEY,id TEXT NOT NULL,body TEXT NOT NULL,created INTEGER);
 CREATE INDEX IF NOT EXISTS history ON revisions(id,n);
 CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5(id UNINDEXED,content);
 CREATE TABLE IF NOT EXISTS drafts(id TEXT PRIMARY KEY,v INTEGER,state TEXT,body TEXT,created INTEGER,updated INTEGER,
   issues TEXT,evidence TEXT,message TEXT,token TEXT,deadline INTEGER DEFAULT 0,attempts INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sources(id TEXT PRIMARY KEY,url TEXT,photos TEXT,fingerprint TEXT,expires INTEGER DEFAULT 0,
   excerpt TEXT DEFAULT '',options TEXT DEFAULT '[]',choice INTEGER DEFAULT -1);
 CREATE TABLE IF NOT EXISTS images(id TEXT PRIMARY KEY,bytes BLOB NOT NULL);
 CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY,value INTEGER);
 `);
 connection=sql;
 return sql;
}
function transaction<T>(f:()=>T){
 const sql=db();sql.exec('BEGIN IMMEDIATE');
 try{const out=f();sql.exec('COMMIT');return out}catch(e){sql.exec('ROLLBACK');throw e}
}
export type Book={id:string;slug:string;revision:number;recipe:Recipe};
function book(row:any):Book{return {id:row.id,slug:row.slug,revision:row.live,recipe:JSON.parse(row.body)}}
const select='SELECT books.id,slug,live,body FROM books JOIN revisions ON live=n ';
export function library(q=''){
 const query=q.slice(0,160).match(/[\p{L}\p{N}]+/gu)?.map(s=>'"'+s+'"*').join(' ');
 const rows=query?db().prepare(select+'JOIN search ON search.id=books.id WHERE search MATCH ? ORDER BY books.updated DESC').all(query):
  db().prepare(select+'ORDER BY books.updated DESC').all();
 return rows.map(book);
}
export function read(key:string,byID=false){
 const row=db().prepare(select+'WHERE '+(byID?'books.id':'slug')+'=?').get(key);
 if(!row)error(404,'Recipe unavailable');
 return book(row);
}
export function image(id:string){
 const row=db().prepare('SELECT bytes FROM images WHERE id=?').get(id);
 if(!row)error(404,'Photo unavailable');
 return new Response(Buffer.from(row.bytes as Uint8Array),{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store'}});
}
function put(bytes:Buffer){
 const id=randomUUID();db().prepare('INSERT INTO images VALUES (?,?)').run(id,bytes);return id;
}
export type Draft={
 id:string;v:number;state:string;recipe:Recipe;issues:string[];evidence:string[];message:string;
 url:string;photos:string[];excerpt:string;options:string[];choice:number;slug:string|null;live:number|null
};
export function draft(id:string):Draft{
 const row:any=db().prepare(`SELECT d.*,url,photos,excerpt,options,choice,slug,live FROM drafts d LEFT JOIN sources USING(id)
  LEFT JOIN books USING(id) WHERE d.id=?`).get(id);
 if(!row)error(404,'Draft unavailable');
 return {id,v:row.v,state:row.state,recipe:JSON.parse(row.body),message:row.message,
  issues:JSON.parse(row.issues),evidence:JSON.parse(row.evidence),url:row.url||'',photos:JSON.parse(row.photos||'[]'),
  excerpt:row.excerpt||'',options:JSON.parse(row.options||'[]'),choice:row.choice??-1,slug:row.slug,live:row.live};
}
export function drafts(){
 return db().prepare('SELECT id,body,state FROM drafts ORDER BY updated DESC').all().map(r=>({
  id:String(r.id),title:JSON.parse(String(r.body)).title||'Untitled recipe',state:String(r.state)
 }));
}
export function duplicate(fingerprint:string){
 return db().prepare('SELECT id FROM sources WHERE fingerprint=? LIMIT 1').get(fingerprint)?.id;
}
function insert(id:string,recipe:Recipe,state='review'){
 const now=Date.now();
 db().prepare("INSERT INTO drafts (id,v,state,body,created,updated,issues,evidence,message) VALUES (?,1,?,?,?,?,'[]','[]','')").run(id,state,JSON.stringify(recipe),now,now);
}
export function enqueue(id:string,url:string,photos:Buffer[],hash:string){
 transaction(()=>{
  if(db().prepare('SELECT id FROM sources WHERE id=?').get(id))return;
  const recipe={...empty,link:publicLink(url)};
  insert(id,recipe,'queued');
  db().prepare('INSERT INTO sources(id,url,photos,fingerprint) VALUES(?,?,?,?)').run(id,url,JSON.stringify(photos.map(put)),hash);
 });
}
function stale():never{error(409,'This recipe has changed. Reopen it to see the latest version.')}
export function save(id:string,v:number,recipe:Recipe,cover:Buffer|null,reviewed:boolean,publish:boolean){
 return transaction(()=>{
  let current=db().prepare('SELECT v FROM drafts WHERE id=?').get(id);
  if(!current){
   const live=db().prepare('SELECT live,body FROM books JOIN revisions ON live=n WHERE books.id=?').get(id);
   if(live ? Number(live.live)!==-v : v!==0)stale();
   insert(id,live?JSON.parse(String(live.body)):empty);
  }else if(current.v!==v)stale();
  const old=draft(id);
  if(publish&&old.issues.length&&!reviewed)error(400,'Review the flagged fields before publishing.');
  recipe.cover=cover?put(cover):recipe.cover===old.recipe.cover?old.recipe.cover:'';
  const now=Date.now(),body=JSON.stringify(recipe);
  if(!publish){
   db().prepare("UPDATE drafts SET v=v+1,body=?,updated=?,state='review',message='',token=NULL,issues=? WHERE id=?")
    .run(body,now,reviewed?'[]':JSON.stringify(old.issues),id);
   return;
  }
  const slug=old.slug||((recipe.title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').slice(0,64).replace(/^-|-$/g,'')||'recipe')+'-'+id.slice(0,8));
  const n=db().prepare('INSERT INTO revisions(id,body,created) VALUES(?,?,?)').run(id,body,now).lastInsertRowid;
  db().prepare('INSERT INTO books VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET live=excluded.live,updated=excluded.updated').run(id,slug,n,now);
  db().prepare('DELETE FROM search WHERE id=?').run(id);
  db().prepare('INSERT INTO search VALUES(?,?)').run(id,[recipe.title,recipe.tags,recipe.ingredients].join(' '));
  db().prepare('DELETE FROM drafts WHERE id=?').run(id);
  db().prepare("UPDATE sources SET expires=? WHERE id=?").run(now+30*86400000,id);
 });
}
export function unpublish(id:string,revision:number){
 transaction(()=>{
  const prev=read(id,true);
  if(prev.revision!==revision)stale();
  if(!db().prepare('SELECT v FROM drafts WHERE id=?').get(id))insert(id,prev.recipe);
  db().prepare('UPDATE books SET live=NULL WHERE id=?').run(id);
  db().prepare('DELETE FROM search WHERE id=?').run(id);
 });
}
function eraseSources(id:string){
 const s=db().prepare('SELECT photos FROM sources WHERE id=?').get(id);
 if(s)for(const photo of JSON.parse(String(s.photos)))db().prepare('DELETE FROM images WHERE id=?').run(photo);
 db().prepare('DELETE FROM sources WHERE id=?').run(id);
 db().prepare("UPDATE drafts SET evidence='[]' WHERE id=?").run(id);
}
export function change(id:string,v:number,action:string,choice=-1){
 transaction(()=>{
  const d=draft(id);if(d.v!==v)stale();
  if(action==='retry'&&(d.photos.length||d.url)){
   if(choice>=0&&choice<d.options.length)db().prepare('UPDATE sources SET choice=? WHERE id=?').run(choice,id);
   db().prepare("UPDATE drafts SET state='queued',attempts=0,deadline=0,token=NULL,v=v+1,message='' WHERE id=?").run(id);
   return;
  }
  if(action==='discard'||action==='erase')eraseSources(id);
  if(action==='discard')db().prepare('DELETE FROM drafts WHERE id=?').run(id);
  else db().prepare("UPDATE drafts SET token=NULL,state='review',v=v+1,message='' WHERE id=?").run(id);
 });
}
export function claim(){
 return transaction(()=>{
  const now=Date.now();
  db().prepare("INSERT OR REPLACE INTO settings VALUES ('worker',?)").run(now);
  for(const s of db().prepare('SELECT id FROM sources WHERE expires>0 AND expires<?').all(now))eraseSources(String(s.id));
  db().prepare("UPDATE drafts SET state='failed',message='Reading timed out. Try again or type the recipe.',token=NULL,v=v+1 WHERE state='reading' AND deadline<? AND attempts>=3").run(now);
  const row=db().prepare("SELECT id FROM drafts WHERE state IN ('queued','reading') AND deadline<=? ORDER BY created LIMIT 1").get(now);
  if(!row)return null;
  const d=draft(String(row.id)),token=randomUUID();
  db().prepare("UPDATE drafts SET state='reading',attempts=attempts+1,token=?,deadline=?,v=v+1 WHERE id=?").run(token,now+180000,d.id);
  return {id:d.id,token,url:d.url,choice:d.choice,photos:d.photos.map(k=>Buffer.from(db().prepare('SELECT bytes FROM images WHERE id=?').get(k)!.bytes as Uint8Array).toString('base64'))};
 });
}
export function workerOnline(){
 return Number(db().prepare("SELECT value FROM settings WHERE name='worker'").get()?.value||0)>Date.now()-210000;
}
export function sourceText(id:string,token:string,text:string,options:string[]){
 db().prepare('UPDATE sources SET excerpt=?,options=? WHERE id=? AND EXISTS(SELECT 1 FROM drafts WHERE id=? AND token=?)')
  .run(text.slice(0,40000),JSON.stringify(options),id,id,token);
}
export function finish(id:string,token:string,result:unknown,message='',retry=false){
 return transaction(()=>{
  const row=db().prepare("SELECT attempts,body FROM drafts WHERE id=? AND token=? AND state='reading'").get(id,token);
  if(!row)return false;
  const parsed=resultSchema.safeParse(result);
  const state=parsed.success?'review':retry&&Number(row.attempts)<3?'queued':'failed';
  const {issues,evidence,...r}=parsed.success?parsed.data:{issues:[],evidence:[]};
  const body={...JSON.parse(String(row.body)),...r};
  if(!parsed.success&&!message)message='Luna could not read this source. Try a sharper photo or type the recipe.';
  db().prepare('UPDATE drafts SET body=?,issues=?,evidence=?,message=?,state=?,deadline=?,token=NULL,v=v+1,updated=? WHERE id=?')
   .run(JSON.stringify(body),JSON.stringify(issues),JSON.stringify(evidence),message.slice(0,350),state,Date.now()+15000,Date.now(),id);
  return true;
 });
}
