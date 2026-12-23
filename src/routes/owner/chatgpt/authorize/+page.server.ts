import { authorization, startConsent, finishConsent, verifyClient } from '$lib/server/chat-auth.js';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';

const path='/owner/chatgpt/authorize';
const cookie='cookbook-consent';
function validate(url:URL) {
 const grant=authorization(url.searchParams);
 if(!grant) error(400,'Invalid ChatGPT connection request.');
 return grant;
}
export const load:PageServerLoad=async({url,cookies})=>{
 const grant=validate(url);
 try {await verifyClient()} catch {error(503,'Could not verify ChatGPT. Please reconnect in a moment.')}
 cookies.set(cookie,startConsent(grant),{path,httpOnly:true,sameSite:'lax',secure:url.protocol==='https:',maxAge:600});
 return {permissions:grant.scope.split(' ')};
};
export const actions:Actions={
 default:async({request,cookies,url})=>{
  const grant=validate(url);
  const choice=(await request.formData()).get('choice');
  if(choice!=='allow'&&choice!=='deny')error(400,'Please choose Allow or Cancel.');
  const target=finishConsent(cookies.get(cookie),grant,choice==='allow');
  if(!target)error(403,'This request expired. Start again from ChatGPT.');
  cookies.delete(cookie,{path});
  redirect(303,target);
 }
};
