import {redirect} from '@sveltejs/kit';
import {db,read,unpublish} from '$lib/server/store';
import {saveAction} from '$lib/server/actions';
import type {Actions,PageServerLoad} from './$types';
export const load:PageServerLoad=({params,url})=>{
 if(db().prepare('SELECT id FROM drafts WHERE id=?').get(params.id))redirect(303,'/owner/draft/'+params.id);
 const b=read(params.id,true);
 return {...b,v:-b.revision,published:url.searchParams.has('published')};
};
export const actions:Actions={save:saveAction,unpublish:async({params,request})=>{
 const f=await request.formData();unpublish(params.id,Number(f.get('revision')));
 redirect(303,'/owner/draft/'+params.id);
}};
