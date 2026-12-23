<script lang="ts">
 import {fromAction} from "svelte/attachments";
 import Editor from '$lib/Editor.svelte';
 import {enhance} from '$app/forms';
 import {onDestroy,untrack} from 'svelte';
 import type {PageData} from './$types';
  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
 let manual=$state(false),busy=$state(false),duplicate=$state(false),issue=$state(''),url=$state('');
 let input:HTMLInputElement;
 let photos:{file:File;src:string}[]=$state([]);
 function sync(){
  const items=new DataTransfer();
  for(const p of photos)items.items.add(p.file);
  input.files=items.files;duplicate=false;
 }
 function selected(e:Event){
  issue='';
  const picker=e.target as HTMLInputElement;
  for(const f of Array.from(picker.files||[])){
   if(photos.length>=6||f.size>12582912){issue='Choose up to six photos under 12 MB each.';break}
   photos=[...photos,{file:f,src:URL.createObjectURL(f)}];
  }
  if(picker!==input)picker.value='';
  sync();
 }
 function remove(i:number){URL.revokeObjectURL(photos[i].src);photos=photos.filter((_,n)=>n!==i);sync()}
 function move(i:number){const next=[...photos];[next[i-1],next[i]]=[next[i],next[i-1]];photos=next;sync()}
 async function rotate(i:number){
  const old=photos[i];const img=new Image();img.src=old.src;
  try{
   await img.decode();
   const c=document.createElement('canvas'),scale=Math.min(1,2800/Math.max(img.width,img.height));
   c.width=img.height*scale;c.height=img.width*scale;
   const ctx=c.getContext('2d')!;ctx.translate(c.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(img,0,0,c.height,c.width);
   c.toBlob(blob=>{
    if(!blob||photos[i]!==old)return;
    URL.revokeObjectURL(old.src);const file=new File([blob],'page.jpg',{type:'image/jpeg'});
    photos[i]={file,src:URL.createObjectURL(file)};sync();
   },'image/jpeg',.94)
  }catch{issue='Rotate this image in your photo library first.'}
 }
 onDestroy(()=>photos.forEach(p=>URL.revokeObjectURL(p.src)));
</script>
<main class="narrow">
 <div class="line toolbar"><a href="/owner">← Cookbook</a><span class="tag">Private</span></div>
 <h1>Add a recipe</h1>
 {#if manual}
  <button class="link" onclick={()=>manual=false}>Use photos or a link</button>
  <Editor id={data.id} recipe={data.recipe} v={0}/>
 {/if}
 <div hidden={manual}>
  <p class="muted">Use a photo, a link, or both. Add pictures in page order.</p>
  <form class="stack add-form" method="POST" action="?/extract" enctype="multipart/form-data"
   {@attach fromAction(enhance,()=>()=>{busy=true;issue='';return async({result})=>{
    if(result.type==='redirect'){location.assign(result.location);return}
    busy=false;duplicate=result.type==='failure'&&!!result.data?.duplicate;
    issue=result.type==='failure'?String(result.data?.message):'Upload interrupted. Please try again.';
   }})}>
   <input type="hidden" name="id" value={data.id}/>
   <div class="fields">
    <label class="pick"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 7h4l2-3h6l2 3h4v13H3Z"/><circle cx="12" cy="13" r="4"/></svg>
     Take a photo<input class="sr" type="file" accept="image/*" capture="environment" onchange={selected}/></label>
    <label class="pick"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-4 4 3 5-6 4 5"/></svg>
     Choose photos<input class="sr" type="file" name="photos" accept="image/*,.heic,.heif" multiple bind:this={input} onchange={selected}/></label>
   </div>
   <small>Up to 6 photos · 12 MB each · HEIC, JPEG, PNG or WebP</small>
   {#each photos as photo,i}
    <div class="line shot"><img src={photo.src} alt={'Page '+(i+1)}/>
     {#if i}<button class="link" type="button" onclick={()=>move(i)}>Move up</button>{/if}
     <button class="link" type="button" onclick={()=>rotate(i)}>Rotate</button>
     <button class="link" type="button" onclick={()=>remove(i)}>Remove</button>
    </div>
   {/each}
   <label>Recipe link<input type="url" inputmode="url" name="url" placeholder="https://…" maxlength="2048" bind:value={url} oninput={()=>duplicate=false}/></label>
   <p class="muted">Luna will read your images and the recipe text through Codex. The result stays in Drafts until you publish.</p>
   {#if !data.online}<p class="notice">The worker is offline. Imports will wait in Drafts.</p>{/if}
   {#if issue}<p role="alert" class="notice">{issue}</p>{/if}
   {#if duplicate}<input type="hidden" name="again" value="yes"/>{/if}
   <button disabled={busy||(!photos.length&&!url.trim())} class="button">{busy?'Uploading…':duplicate?'Import another copy':'Extract recipe'}</button>
  </form>
  <button class="link center" onclick={()=>manual=true}>Type it myself</button>
 </div>
</main>
