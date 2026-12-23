import {randomBytes,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';

export async function checkConnector(origin,actor,publicPath,browserPage,restart){
 const url=new URL('/mcp',origin),resource=url.href;
 const get=async path=>(await fetch(origin+path)).json();
 const pr=await get('/.well-known/oauth-protected-resource/mcp');
 assert.equal(pr.resource,resource);
 const meta=await get('/.well-known/oauth-authorization-server');
 assert.equal(meta.issuer,origin);
 assert(meta.client_id_metadata_document_supported && meta.authorization_response_iss_parameter_supported);
 const verifier=randomBytes(40).toString('base64url');
 const auth={response_type:'code',client_id:'https://chatgpt.com/oauth/client.json',redirect_uri:'https://chatgpt.com/connector_platform_oauth_redirect',
   scope:'recipes.read recipes.create',resource,state:'opaque123',code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')};
 const authorize=a=>meta.authorization_endpoint+'?'+new URLSearchParams(a);
 assert.equal((await fetch(authorize(auth))).status,403);
 for(const mutation of [{redirect_uri:'https://other.example/cb'},{client_id:'https://other.example/client.json'},{code_challenge_method:'plain'},{scope:'recipes.publish'},{resource:origin+'/other'}])
   assert.equal((await fetch(authorize({...auth,...mutation}),{headers:actor})).status,400);
 // Navigate the actual form and stop the outbound redirect inside the test browser.
 const ui=await browserPage.context().newPage();ui.setDefaultTimeout(5000);

 await ui.goto(authorize(auth));
 const callbackRequest=ui.waitForRequest(req=>req.url().startsWith(auth.redirect_uri+'?'));
 await ui.getByRole('button',{name:'Cancel'}).click();
 assert.equal(new URL((await callbackRequest).url()).searchParams.get('error'),'access_denied');
 await ui.close();
 await browserPage.goto(origin+'/owner/chatgpt');
 assert(await browserPage.getByText('Copy server URL').isVisible());
 const page=await fetch(authorize(auth),{headers:actor});
 assert.equal(page.status,200);
 const cookie=actor.cookie+'; '+page.headers.get('set-cookie').split(';')[0];
 const send=(choice,extra={})=>fetch(authorize({...auth,...extra}),{method:'POST',redirect:'manual',headers:{...actor,origin,cookie,accept:'text/html'},
  body:new URLSearchParams({choice})});
 assert.equal((await send('allow',{state:'swapped'})).status,403);
 const redirect=await send('allow');assert.equal(redirect.status,303);
 assert.equal((await send('allow')).status,403);
 const callback=new URL(redirect.headers.get('location'));
 assert.equal(callback.searchParams.get('iss'),origin);assert.equal(callback.searchParams.get('state'),auth.state);
 const form={client_id:auth.client_id,redirect_uri:auth.redirect_uri,code:callback.searchParams.get('code'),code_verifier:verifier,grant_type:'authorization_code',resource};
 const exchange=(body)=>fetch(meta.token_endpoint,{method:'POST',body:new URLSearchParams(body)});
 assert.equal((await exchange({...form,code_verifier:verifier+'x'})).status,400);
 assert.equal((await exchange({...form,resource:origin+'/other'})).status,400);
 const granted=await exchange(form);assert.equal(granted.status,200);
 const tokens=await granted.json();assert(tokens.access_token && tokens.refresh_token);
 assert.equal((await exchange(form)).status,400);
 async function connect(token){
  const c=new Client({name:'cookbook-check',version:'1.0.0'});
  const headers=token?{Authorization:'Bearer '+token}:{};
  await c.connect(new StreamableHTTPClientTransport(url,{requestInit:{headers}}));
  return c;
 }
 const anon=await connect();
 const {tools}=await anon.listTools();
 assert.deepEqual(tools.map(t=>t.name).sort(),['create_recipe','get_profile','get_recipe','search_recipes']);
 assert.match(tools.find(t=>t.name==='create_recipe').inputSchema.properties.steps.description,/quantity and unit directly/);
 const denied=await anon.callTool({name:'search_recipes',arguments:{}});
 assert(denied.isError&&denied._meta['mcp/www_authenticate']);
 const recipe={title:'Connector granola',ingredients:['2 cups oats','½ cup almonds'],steps:['Bake at 300°F for 20 minutes.'],makes:'Serves 4'};
 assert((await anon.callTool({name:'create_recipe',arguments:recipe})).isError);
 await anon.close();
 const c=await connect(tokens.access_token);
 assert((await (await fetch(origin+'/owner/chatgpt',{headers:actor})).text()).includes('Disconnect ChatGPT'));
 const readOnly={...auth,scope:'recipes.read'};
 const readPage=await fetch(authorize(readOnly),{headers:actor});
 const readRedirect=await fetch(authorize(readOnly),{method:'POST',headers:{...actor,origin,accept:'text/html',cookie:actor.cookie+'; '+readPage.headers.get('set-cookie').split(';')[0]},
  redirect:'manual',body:new URLSearchParams({choice:'allow'})});
 const limited=await (await exchange({...form,code:new URL(readRedirect.headers.get('location')).searchParams.get('code')})).json();
 assert.equal(limited.scope,'recipes.read');
 const viewer=await connect(limited.access_token);
 assert((await viewer.callTool({name:'create_recipe',arguments:recipe})).isError);
 assert((await viewer.callTool({name:'get_profile',arguments:{}})).structuredContent.id);
 await viewer.close();
 const rotateRead={grant_type:'refresh_token',client_id:auth.client_id,refresh_token:limited.refresh_token};
 assert.equal((await exchange({...rotateRead,scope:'recipes.create'})).status,400);
 const once=await (await exchange(rotateRead)).json();assert(once.refresh_token);
 assert.equal((await exchange(rotateRead)).status,400);
 assert.equal((await exchange({...rotateRead,refresh_token:once.refresh_token})).status,400);
 async function call(name,args={}){
  const result=await c.callTool({name,arguments:args});
  assert(!result.isError,'error from '+name);return result.structuredContent;
 }
 const ownerId=(await call('get_profile')).id;assert(ownerId);
 const found=(await call('search_recipes',{query:'milk'})).recipes;
 assert(found.some(r=>r.url===origin+publicPath));
 const pub=await call('get_recipe',{id:found.find(r=>r.url===origin+publicPath).id});assert(pub.ingredients.includes('1 cup milk'));
 assert((await c.callTool({name:'create_recipe',arguments:{...recipe,publish:true}})).isError);
 const created=await call('create_recipe',recipe);
 assert.equal(created.status,'draft');
 assert.equal((await call('create_recipe',recipe)).id,created.id);
 assert((await call('search_recipes',{query:'almonds',include_drafts:true})).recipes.some(r=>r.id===created.id));
 const draft=await call('get_recipe',{id:created.id});assert.deepEqual(draft.ingredients,recipe.ingredients);
 for(const field of ['link','photos','evidence','excerpt','cover','token'])assert(!(field in draft));
 assert.equal((await call('search_recipes',{query:'almonds'})).recipes.length,0);
 await browserPage.goto(created.url);
 assert.equal(await browserPage.locator('[name=title]').inputValue(),recipe.title);
 assert.equal((await fetch(created.url)).status,403);
 assert(!(await (await fetch(origin+'/')).text()).includes(recipe.title));
 assert(!(await (await fetch(origin+'/sitemap.xml')).text()).includes(created.id));
 // An image rollout restarts Node with the same data mount. The connection and draft must survive.
 await c.close();
 await restart();
 const refresh={grant_type:'refresh_token',resource,client_id:auth.client_id,refresh_token:tokens.refresh_token};
 const rotated=await (await exchange(refresh)).json();assert(rotated.access_token&&rotated.refresh_token!==tokens.refresh_token);
 const valid=await connect(rotated.access_token);
 assert.equal((await valid.callTool({name:'get_profile',arguments:{}})).structuredContent.id,ownerId);
 const restored=await valid.callTool({name:'get_recipe',arguments:{id:created.id}});
 assert.deepEqual(restored.structuredContent.steps,recipe.steps);
 const revoked=await fetch(origin+'/owner/chatgpt?/revoke',{headers:{...actor,origin,accept:'text/html'},method:'POST',body:new URLSearchParams(),redirect:'manual'});
 assert.equal(revoked.status,303);
 assert.equal((await exchange({...refresh,refresh_token:rotated.refresh_token})).status,400);
 const revokedResponse=await fetch(url,{method:'POST',headers:{authorization:'Bearer '+rotated.access_token,'content-type':'application/json'},body:'{}'});
 assert.equal(revokedResponse.status,401);assert(revokedResponse.headers.has('www-authenticate'));
 await valid.close();
 console.log('PASS · OAuth consent, callback, PKCE, rotation, revocation, SDK discovery, private creation and persistence across restart');
}
