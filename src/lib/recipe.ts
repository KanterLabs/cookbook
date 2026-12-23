import {z} from 'zod';
export const textFields=z.object({
 title:z.string().trim().max(150),makes:z.string().trim().max(80),
 prep:z.string().trim().max(60),cook:z.string().trim().max(60),total:z.string().trim().max(60),
 ingredients:z.string().trim().max(9000),steps:z.string().trim().max(18000),notes:z.string().trim().max(4000),tags:z.string().trim().max(240)
});
export const resultSchema=textFields.extend({
 issues:z.array(z.string().max(600)).max(32),evidence:z.array(z.string().max(500)).max(80)
}).strict();
export const arts=['tomato','lemon','egg','berry','book'] as const;
export const schema=textFields.extend({credit:z.string().trim().max(160),link:z.string().max(2048),art:z.enum(arts),cover:z.string().max(64)});
export type Recipe=z.infer<typeof schema>;
export const empty:Recipe={title:'',makes:'',prep:'',cook:'',total:'',ingredients:'',steps:'',notes:'',tags:'',credit:'',link:'',art:'book',cover:''};
export const lines=(s:string)=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
export function publicLink(input:string){
 if(!input.trim())return '';
 try{
  const url=new URL(input.trim());
  if(!['https:','http:'].includes(url.protocol)||url.username||url.password)return '';
  url.hash='';url.search='';return url.href;
 }catch{return ''}
}
export const artFor=(r:Recipe)=>r.art!=='book'?r.art:/tomato|pasta|pizza/i.test(r.title)?'tomato':/lemon|citrus/i.test(r.title)?'lemon':/egg|brunch/i.test(r.title)?'egg':/berr|fruit/i.test(r.title)?'berry':'book';
