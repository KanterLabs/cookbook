import {randomBytes,createHash} from 'node:crypto';
import {generateKeyPair, exportJWK, SignJWT} from 'jose';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';

export async function setupLogin(origin,issuer){
 const {publicKey,privateKey}=await generateKeyPair('ES256');
 const login=issuer+'/_cookbook/login';
 const env={KANTERLABS_LOGIN:login,KANTERLABS_KEY:JSON.stringify(await exportJWK(publicKey))};
 async function proof(state,options={}){
  const now=Math.floor(Date.now()/1000);
  return new SignJWT({nonce:state,until:now+900}).setProtectedHeader({alg:'ES256',typ:'cookbook-login+jwt'})
   .setIssuer(options.iss||login).setAudience(options.aud||origin).setSubject(options.sub||'owner')
   .setIssuedAt(now).setExpirationTime(options.exp||now+45).sign(options.key||privateKey);
 }
 async function check(){
  const path='/owner/chatgpt/authorize?state=test%2Bstate&scope=recipes.read+recipes.create';
  const start=await fetch(origin+path,{redirect:'manual',headers:{accept:'text/html'}});
  assert.equal(start.status,302);
  const url=new URL(start.headers.get('location'));
  assert.equal(url.origin+url.pathname,login);
  assert.deepEqual([...url.searchParams.keys()],['state']);
  const cookie=start.headers.get('set-cookie').split(';')[0];
  const state=url.searchParams.get('state');
  const finish=(assertion,options={})=>fetch(origin+'/auth/kanterlabs',{method:'POST',redirect:'manual',
   headers:{origin:issuer,cookie,...options},body:new URLSearchParams({proof:assertion})});
  for(const mutation of [{sub:'guest'},{exp:1},{iss:issuer+'/other'},{aud:issuer},{key:(await generateKeyPair('ES256')).privateKey}]){
   assert.equal((await finish(await proof(state,mutation))).status,403);
  }
  const signed=await proof(state);
  assert.equal((await finish(signed,{cookie:''})).status,403);
  assert.equal((await finish(signed,{origin:'https://example.org'})).status,403);
  assert.equal((await finish(await proof('wrong'))).status,403);
  for(const target of ['//other.example/owner','/owner/../internal','https://other.example/owner']){
   const value=randomBytes(32).toString('base64url')+'.'+Buffer.from(target).toString('base64url');
   const bad=await proof(createHash('sha256').update(value).digest('base64url'));
   assert.equal((await finish(bad,{cookie:'cookbook-browser='+value})).status,403);
  }
  const granted=await finish(signed);
  assert.equal(granted.status,303);
  assert.equal(granted.headers.get('location'),path);
  assert.equal((await finish(signed)).status,403);
  const session=granted.headers.getSetCookie().find(v=>v.startsWith('cookbook-owner='));
  assert(session.includes('HttpOnly') && session.includes('SameSite=Lax'));
  return {cookie:session.split(';')[0]};
 }
 async function browserCheck(browser){
  const page=await browser.newPage({viewport:{width:360,height:800}});
  const gateway=createServer(async(req,res)=>{
   const state=new URL(req.url,issuer).searchParams.get('state');
   const token=await proof(state);
   res.writeHead(200,{'Content-Type':'text/html','Referrer-Policy':'origin'});
   res.end(`<form method="post" action="${origin}/auth/kanterlabs"><input name="proof" value="${token}"></form><script>document.forms[0].submit()</script>`);
  });
  try{
   gateway.listen(Number(new URL(issuer).port),'127.0.0.1');
   await once(gateway,'listening');
   await page.goto(origin+'/owner/chatgpt');
   await page.waitForURL(origin+'/owner/chatgpt');
   await page.getByText('Copy server URL').waitFor({timeout:7000});
   const captured=(await page.context().cookies(origin)).find(c=>c.name==='cookbook-owner');
   assert(captured?.httpOnly);
   await page.goto(origin+'/owner');
   await page.getByRole('button',{name:'Sign out'}).click();
   await page.waitForURL(origin+'/');
   assert.equal((await fetch(origin+'/owner/add',{headers:{cookie:captured.name+'='+captured.value}})).status,403);
   console.log('PASS · KanterLabs owner return, one-use browser binding, sign-out, rejected guest, wrong issuer and expired proof');
  }finally{gateway.close();await page.close()}
 }
 return {env,check,browserCheck};
}
