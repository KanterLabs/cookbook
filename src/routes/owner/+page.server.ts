import {library,drafts} from '$lib/server/store';
export function load(){return {books:library(),drafts:drafts()}}
