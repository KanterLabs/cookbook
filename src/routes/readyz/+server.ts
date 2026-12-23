import {db} from '$lib/server/store';
export function GET(){
 db().prepare('SELECT 1 FROM books LIMIT 1').get();
 return new Response('ready\n',{headers:{'x-cookbook-revision':process.env.REVISION||'development'}});
}
