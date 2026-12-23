import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { access, issuer, scopes } from '$lib/server/chat-auth.js';
import { challenge, cookbook } from '$lib/server/connector';
import type { RequestHandler } from './$types';

export const POST:RequestHandler=async({request})=>{
 const origin=request.headers.get('origin');
 if(origin && ![issuer(),'https://chatgpt.com'].includes(origin)) return new Response(null,{status:403});
 const auth=request.headers.get('authorization');
 const token=auth?.match(/^Bearer ([\w-]{43})$/i)?.[1]||'';
 if(auth && !access(token)) return new Response(null,{status:401,headers:{
  'WWW-Authenticate':challenge(scopes.join(' '))+', error="invalid_token"'
 }});
 const server=cookbook(token);
 const transport=new WebStandardStreamableHTTPServerTransport({
  sessionIdGenerator:undefined,enableJsonResponse:true,maxRequestBodySize:128*1024
 });
 await server.connect(transport);
 try {return await transport.handleRequest(request)} finally {await server.close()}
};
export const GET:RequestHandler=()=>new Response(null,{status:405,headers:{Allow:'POST'}});
export const DELETE=GET;
