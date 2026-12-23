import {read} from '$lib/server/store';
import type {PageServerLoad} from './$types';
export const load:PageServerLoad=({params,url})=>({...read(params.slug),canonical:url.origin+url.pathname});
