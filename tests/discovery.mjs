// Public deployment smoke test. No credentials, owner requests or recipe writes.
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const origin=new URL(process.env.COOKBOOK_ORIGIN).origin;
const url=new URL('/mcp',origin);
const json=async path=>{
 const response=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(10000)});
 assert.equal(response.status,200);
 return response.json();
};
for(const path of ['/.well-known/oauth-protected-resource/mcp','/.well-known/oauth-protected-resource']){
 const meta=await json(path);
 assert.equal(meta.resource,url.href);
 assert.deepEqual(meta.authorization_servers,[origin]);
}
const auth=await json('/.well-known/oauth-authorization-server');
assert.equal(auth.issuer,origin);
assert(auth.client_id_metadata_document_supported&&auth.authorization_response_iss_parameter_supported);
assert.deepEqual(auth.code_challenge_methods_supported,['S256']);
assert.equal(auth.authorization_endpoint,origin+'/owner/chatgpt/authorize');
const client=new Client({name:'cookbook-public-check',version:'1.0'});
await client.connect(new StreamableHTTPClientTransport(url));
try{
 const {tools}=await client.listTools();
 assert.deepEqual(tools.map(t=>t.name).sort(),['create_recipe','get_profile','get_recipe','search_recipes']);
 for(const tool of tools){
  assert.equal(tool.annotations.readOnlyHint,tool.name!=='create_recipe');
  assert.equal(tool._meta.securitySchemes[0].type,'oauth2');
 }
 const denied=await client.callTool({name:'search_recipes',arguments:{}});
 assert(denied.isError && denied._meta['mcp/www_authenticate'][0].includes(origin+'/.well-known/'));
 console.log('PASS · live OAuth metadata, MCP initialization, four scoped tools and anonymous denial');
}finally{await client.close()}
