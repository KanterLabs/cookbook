import {redirect} from '@sveltejs/kit';
import {change,draft,workerOnline} from '$lib/server/store';
import {saveAction} from '$lib/server/actions';
import type {Actions,PageServerLoad} from './$types';
export const load:PageServerLoad=({params,url})=>({...draft(params.id),saved:url.searchParams.has('saved'),online:workerOnline()});
export const actions:Actions={save:saveAction,change:async({params,request})=>{
 const f=await request.formData(),action=String(f.get('action'));
 change(params.id,Number(f.get('v')),action,Number(f.get('choice')??'-1'));
 redirect(303,action==='discard'?'/owner':'/owner/draft/'+params.id);
}};
