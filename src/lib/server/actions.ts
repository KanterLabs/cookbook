import {fail,redirect,type RequestEvent} from '@sveltejs/kit';
import {schema,empty,lines,publicLink} from '$lib/recipe';
import {save} from './store';
import {photo} from './sources';
export async function saveAction({request,params}:RequestEvent){
 const form=await request.formData(),id=String(form.get('id')),v=Number(form.get('v'));
 const publish=form.get('intent')==='publish';
 if(!/^[0-9a-f-]{36}$/.test(id)||(params.id&&params.id!==id)||!Number.isSafeInteger(v))return fail(400,{message:'Please reload this recipe.'});
 const input=Object.fromEntries(Object.keys(empty).map(k=>[k,String(form.get(k)||'')]));
 if(input.link&&!publicLink(input.link))return fail(400,{message:'Check the source link.'});
 input.link=publicLink(input.link);
 if(form.has('removeCover'))input.cover='';
 const result=schema.safeParse(input);
 if(!result.success)return fail(400,{message:'Check '+result.error.issues[0].path.join(' ')+'. '+result.error.issues[0].message});
 const r=result.data;
 if(publish&&(!r.title||![r.ingredients,r.steps].every(t=>lines(t).some(line=>!line.startsWith('#')))))return fail(400,{message:'Add a title, ingredients and directions before publishing.'});
 const cover=form.get('newCover');
 let bytes:Buffer|null=null;
 if(cover instanceof File&&cover.size){
  try{bytes=await photo(cover,true)}catch{return fail(400,{message:'Choose a cover photo under 12 MB in JPEG, PNG, WebP or HEIC format.'})}
 }
 save(id,v,r,bytes,form.has('reviewed'),publish);
 redirect(303,publish?'/owner/edit/'+id+'?published=1':'/owner/draft/'+id+'?saved=1');
}
