import type { Handle, HandleServerError } from '@sveltejs/kit';
import {sessionName,signedIn,startLogin} from '$lib/server/owner-login.js';
const deny=(status=403)=>new Response('Access denied',{status,headers:{'cache-control':'private, no-store'}});
export const handle:Handle=async({event,resolve})=>{
 const route=event.route.id||'';
 const {request}=event;
 const env=process.env;
 const owner=route.startsWith('/owner');
 if(route==='/internal'){
  if(!env.JOB_CHANNEL||env.JOB_CHANNEL!==request.headers.get('x-job-channel'))return deny(404);
  if(!env.WORKER_KEY||request.headers.get('authorization')!=='Bearer '+env.WORKER_KEY)return deny();
 }else if(owner){
  const safe=['GET','HEAD'].includes(request.method);
  if(!safe && request.headers.get('origin')!==env.ORIGIN)return deny();
  if(!signedIn(event.cookies.get(sessionName()))){
   if(safe && env.KANTERLABS_LOGIN && !route.startsWith('/owner/source/') && !event.isDataRequest &&
    (route==='/owner'||request.headers.get('accept')?.includes('text/html')))return startLogin(event.url);
   return deny();
  }
 }
 const response=await resolve(event);
 response.headers.set('cache-control',owner||route==='/internal'?'private, no-store':'no-store');
 if(route==="/owner/chatgpt/authorize"){
  const policy=response.headers.get("content-security-policy");
  if(policy)response.headers.set("content-security-policy",policy.replace("form-action 'self'","form-action 'self' https://chatgpt.com/connector_platform_oauth_redirect"));
 }
 if(owner) response.headers.set('x-robots-tag','noindex, nofollow');
 return response;
};
export const handleError:HandleServerError=({event,status,error})=>{
 console.error('request failed',event.route.id,status,error instanceof Error?error.name:'unknown');
 return {message:'Something went wrong. Your saved recipes are unchanged.'};
};
