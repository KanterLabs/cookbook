import {library} from '$lib/server/store';
import type {RequestHandler} from './$types';
export const GET:RequestHandler=({url})=>new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+
 ['/',...library().map(r=>'/r/'+r.slug)].map(p=>'<url><loc>'+url.origin+p+'</loc></url>').join('')+'</urlset>',{headers:{'content-type':'application/xml'}});
