import {json} from '@sveltejs/kit';
import {claim,finish,sourceText} from '$lib/server/store';
import {extractPage} from '$lib/server/sources';
import type {RequestHandler} from './$types';
export const POST:RequestHandler=async({request})=>{
 const data=await request.json();
 if(data.action==='claim'){
  const lease=claim();
  if(!lease)return json({});
  const {id,token,url,choice,photos}=lease;
  let text='',warning='';
  if(url){
   try{
    const page=await extractPage(url,choice);
    text=page.text;sourceText(id,token,text,page.options);
    if(!text){finish(id,token,null,'Choose which recipe to import from this page.');return json({})}
   }catch{
    warning='Could not read the link. Check the address or use a screenshot.';
    if(!photos.length){finish(id,token,null,warning);return json({})}
   }
  }
  return json({id,token,photos,text,warning});
 }
 if(data.action==='finish'){
  const {id,token,result}=data;
  if(typeof id!=='string'||typeof token!=='string')return json({ok:false});
  const message=data.retry?'Luna is unavailable. Try again in a moment or type the recipe.':data.warning||'';
  return json({ok:finish(id,token,result,message,!!data.retry)});
 }
 return json({ok:false},{status:400});
};
