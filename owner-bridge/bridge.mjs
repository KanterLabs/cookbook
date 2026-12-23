// Bound only to the cookbook handoff on the gateway's existing admin host.
// The platform service binding invokes the current login gateway. The browser
// never sees a gateway key and the cookbook never gets a shared session cookie.
const encoder = new TextEncoder();
const encode = value => btoa(String.fromCharCode(...new Uint8Array(value)))
  .replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const part = data => encode(encoder.encode(JSON.stringify(data)));
const fixed = {
  'cache-control':'private, no-store', 'content-type':'text/html; charset=utf-8',
  'referrer-policy':'origin', 'x-content-type-options':'nosniff',
  'x-frame-options':'DENY', 'x-robots-tag':'noindex, nofollow'
};

async function handle(request, env) {
  const url = new URL(request.url);
  const login = new URL(env.LOGIN_URL);
  const challenge = url.searchParams.get('state');
  if (request.method !== 'GET' || url.origin !== login.origin || url.pathname !== login.pathname ||
      !/^[a-zA-Z0-9_-]{43}$/.test(challenge || '') || url.searchParams.size !== 1) {
    return new Response('Invalid cookbook sign-in request.', {status:400, headers:fixed});
  }
  const cookies = (request.headers.get('cookie') || '').split(';').map(pair => pair.trim())
    .filter(pair => /^__Secure-home-(?:browser|session)=/.test(pair)).join('; ');
  const info = await env.GATEWAY.fetch(new Request(login.origin+'/.auth/api/session', {
    redirect:'manual', headers:{cookie:cookies,'user-agent':request.headers.get('user-agent')||'',
      'accept':'application/json'}
  }));
  if (info.status !== 200 || !info.headers.get('content-type')?.includes('application/json')) throw Error();
  const session = await info.json();
  if (session.authenticated === false || session.consentRequired) {
    const target = new URL('/.auth/', login);
    target.searchParams.set('next', login.pathname + '?state=' + challenge);
    return new Response(null, {status:302, headers:{...fixed,location:target.href}});
  }
  const now = Math.floor(Date.now()/1000);
  if (session.authenticated !== true || session.isAdminHost !== true || !session.sessionId ||
      !['passkey','sms','email'].includes(session.method) || !Number.isSafeInteger(session.expires) || session.expires <= now) {
    return new Response('An active KanterLabs owner session is required.', {status:403, headers:fixed});
  }
  const key = await crypto.subtle.importKey('jwk',JSON.parse(env.SIGNING_KEY),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const body = part({alg:'ES256',typ:'cookbook-login+jwt'}) + '.' + part({
    iss:login.href, sub:'owner', aud:env.COOKBOOK_ORIGIN, nonce:challenge,
    iat:now, exp:Math.min(session.expires,now+45), until:Math.min(session.expires,now+900)
  });
  const signature = await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(body));
  const nonce = encode(crypto.getRandomValues(new Uint8Array(18)));
  const destination = env.COOKBOOK_ORIGIN+'/auth/kanterlabs';
  const headers = {...fixed, 'content-security-policy':"default-src 'none'; script-src 'nonce-"+nonce+
    "'; form-action "+env.COOKBOOK_ORIGIN+"; frame-ancestors 'none'; base-uri 'none'"};
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Returning to Shane’s Cookbook</title>
    <form action="${destination}" method="post"><input type="hidden" name="proof" value="${body}.${encode(signature)}">
    <button type="submit">Continue to Shane’s Cookbook</button></form>
    <script nonce="${nonce}">document.forms[0].submit()</script></html>`,{headers});
}
export default {
  async fetch(request,env) {
    try {return await handle(request,env)}
    catch {return new Response('KanterLabs sign-in is temporarily unavailable.',{status:503,headers:fixed})}
  }
};
