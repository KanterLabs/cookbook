import assert from 'node:assert/strict';
import bridge from './bridge.mjs';

const keys = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'}, true, ['sign','verify']);
const expires = Math.floor(Date.now()/1000)+180;
const owner = {authenticated:true,isAdminHost:true,sessionId:'owner-test',method:'passkey',expires};
let session = {authenticated:false,consentRequired:true};
const env = {
  COOKBOOK_ORIGIN:'https://cookbook.example.org', LOGIN_URL:'https://lab.example.org/_cookbook/login',
  SIGNING_KEY:JSON.stringify(await crypto.subtle.exportKey('jwk',keys.privateKey)),
  GATEWAY:{fetch:async req=>{
    assert.equal(req.url,'https://lab.example.org/.auth/api/session');
    assert.equal(req.headers.get('cookie'),'__Secure-home-session=synthetic; __Secure-home-browser=synthetic');
    assert.equal(req.headers.get('authorization'),null);
    return Response.json(session);
  }}
};
const state='a'.repeat(43);
const url=env.LOGIN_URL+'?state='+state;
const invoke=(target=url)=>bridge.fetch(new Request(target,{headers:{
  cookie:'__Secure-home-session=synthetic; guest=something; __Secure-home-browser=synthetic; app_secret=unrelated',
  authorization:'Bearer unused'}}),env);
assert.equal((await invoke(url+'&next=https://untrusted.example')).status,400);
assert.equal((await invoke('https://other.example/_cookbook/login?state='+state)).status,400);
assert.equal((await invoke()).headers.get('location'),'https://lab.example.org/.auth/?next=%2F_cookbook%2Flogin%3Fstate%3D'+state);
for (const change of [{expires:0},{isAdminHost:false},{method:'guest'},{sessionId:null}]) {
  session={...owner,...change};
  assert.equal((await invoke()).status,403);
}
for (const method of ['passkey','email','sms']) {
  session={...owner,method};
  const response=await invoke();
  assert.equal(response.status,200);
  const html=await response.text();
  assert(!html.includes('synthetic') && !html.includes('owner-test'));
  const [header,data,sig]=html.match(/name="proof" value="([^"]+)"/)[1].split('.');
  assert(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},keys.publicKey,
    Buffer.from(sig,'base64url'),Buffer.from(header+'.'+data)));
  const claims=JSON.parse(Buffer.from(data,'base64url'));
  assert.equal(claims.nonce,state);assert.equal(claims.until,expires);assert.equal(claims.aud,env.COOKBOOK_ORIGIN);
}
env.GATEWAY.fetch=async()=>{throw Error('Outage')};
assert.equal((await invoke()).status,503);
console.log('PASS · KanterLabs owner handoff, exact return destination, guest denial, expiry, no cookie forwarding to cookbook');
