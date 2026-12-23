import {read,image} from '$lib/server/store';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=({params})=>image(read(params.slug).recipe.cover);
