import {randomUUID,createHash} from 'node:crypto';
import {fail,redirect} from '@sveltejs/kit';
import {checkURL,photo} from '$lib/server/sources';
import {duplicate,enqueue,workerOnline} from '$lib/server/store';
import {empty} from '$lib/recipe';
import {saveAction} from '$lib/server/actions';
import type {Actions} from './$types';
export function load(){return {id:randomUUID(),recipe:empty,online:workerOnline()}}
export const actions:Actions={
 save:saveAction,
 extract:async({request})=>{
  const fields=await request.formData();
  const id=String(fields.get('id'));
  if(!/^[0-9a-f-]{36}$/.test(id))return fail(400,{message:'Reload this page and try again.'});
  const files=fields.getAll('photos').filter((v):v is File=>typeof v!=='string'&&v.size>0);
  let url=String(fields.get('url')||'').trim();
  if(files.length>6||(!files.length&&!url))return fail(400,{message:'Add a recipe link or up to six photos.'});
  try{if(url)url=checkURL(url).href}catch{return fail(400,{message:'Enter a public recipe page starting with https:// or http://.'})}
  const photos:Buffer[]=[];
  try{for(const f of files)photos.push(await photo(f))}
  catch{return fail(400,{message:'Use a clear JPEG, HEIC, PNG or WebP image under 12 MB.'})}
  const hash=createHash('sha256').update(url);
  for(const p of photos)hash.update(p);
  const fingerprint=hash.digest('hex');
  const dupe=duplicate(fingerprint);
  if(dupe&&dupe!==id&&!fields.has('again'))return fail(409,{duplicate:true,message:'This source is already in your cookbook. Import another copy?'});
  enqueue(id,url,photos,fingerprint);
  redirect(303,'/owner/draft/'+id);
 }
};
