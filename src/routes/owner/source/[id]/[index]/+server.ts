import {draft,image} from '$lib/server/store';
import {error} from '@sveltejs/kit';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=({params})=>{
 const d=draft(params.id);
 const id=params.index==='cover'?d.recipe.cover:d.photos[Number(params.index)];
 if(!id)error(404,'Source unavailable');
 return image(id);
};
