<script lang="ts">
 import {onMount} from 'svelte';
 import Editor from '$lib/Editor.svelte';
 import type {PageData} from './$types';
  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
 let discarding=$state(false);
 let pending=$derived(['queued','reading'].includes(data.state));
 onMount(()=>{
  if(!pending)return;
  const timer=setTimeout(()=>location.reload(),4500);
  return ()=>clearTimeout(timer);
 });
</script>
<div class="line toolbar"><a href="/owner">← Cookbook</a><span class="tag">Private draft</span></div>
<main class={(data.photos.length||data.url)&&!pending?'columns':'narrow'}>
 {#if (data.photos.length||data.url)&&!pending}
  <aside class="source">
   <details><summary>View private sources</summary>
    {#each data.photos as _,i}
     <a href={'/owner/source/'+data.id+'/'+i} target="_blank" rel="noreferrer"><img src={'/owner/source/'+data.id+'/'+i} alt={'Page '+(i+1)}/></a>
    {/each}
    {#if data.url}<p><a href={data.url} target="_blank" rel="noreferrer">Open original link ↗</a></p>{/if}
    {#if data.excerpt}<pre>{data.excerpt}</pre>{/if}
    {#each data.evidence as e}<p>{e}</p>{/each}
    <form method="POST" action="?/change"><input type="hidden" name="v" value={data.v}/>
     <button class="link" name="action" value="erase" onclick={e=>{if(!confirm('Permanently remove the source files and link?'))e.preventDefault()}}>Delete sources</button></form>
   </details>
  </aside>
 {/if}
 <section class="stack">
  {#if pending}
   <h1>{data.state==='queued'?'Waiting for Luna…':'Reading your recipe…'}</h1>
   <p>You can close this page and return to Drafts later.</p>
   {#if !data.online}<p class="notice">The worker is offline. Your upload is safe.</p>{/if}
   <form method="POST" action="?/change"><input type="hidden" name="v" value={data.v}/><button class="link" name="action" value="cancel">Stop and edit manually</button></form>
  {:else}
   {#if data.saved}<p role="status" class="notice good">Draft saved. Only you can see this version.</p>{/if}
   {#if data.message}<p class="notice">{data.message}</p>{/if}
   {#if data.state==='failed'||data.options.length>1}
    <form class="stack" method="POST" action="?/change">
     <input type="hidden" name="v" value={data.v}/>
     {#if data.options.length>1}<label>Choose a recipe<select name="choice">{#each data.options as name,i}<option value={i}>{name}</option>{/each}</select></label>{/if}
     <button class="button" name="action" value="retry">Retry extraction</button>
    </form>
   {/if}
   {#if data.live}<a href={'/r/'+data.slug}>View published version ↗</a>{/if}
   <Editor recipe={data.recipe} id={data.id} v={data.v} issues={data.issues} cover={data.recipe.cover?'/owner/source/'+data.id+'/cover':''}/>
   {#if !discarding}<button class="link" onclick={()=>discarding=true}>Discard draft</button>
   {:else}
    <form method="POST" class="line" action="?/change"><input type="hidden" name="v" value={data.v}/>
     <button class="link" type="button" onclick={()=>discarding=false}>Cancel</button><button class="button" name="action" value="discard">Confirm discard</button>
    </form>
   {/if}
  {/if}
 </section>
</main>
