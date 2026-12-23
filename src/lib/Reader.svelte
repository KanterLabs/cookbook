<script lang="ts">
 import {onMount,onDestroy} from 'svelte';
 import {lines,type Recipe} from './recipe';
 import Art from './Art.svelte';
 import {directions,type Direction} from './step-amounts';
  interface Props {
    recipe: Recipe;
    image?: string;
    storage?: string;
  }

  let { recipe, image = '', storage = '' }: Props = $props();
 let checked:string[]=$state([]);
 let cooking=$state(false),step=$state(0),awake=$state(false);
 let supported=$state(false),wake:WakeLockSentinel|undefined = $state();
 let shareText=$state('Share');
 let content=$state<HTMLDivElement>();
 let items=$derived(lines(recipe.ingredients));
 let instructions=$derived(directions(items,lines(recipe.steps)));
 let steps=$derived(instructions.filter(line=>line.number));
 function advance(next:number){
  if(next===steps.length){step=0;end()}
  else {step=next;content?.scrollTo(0,0)}
  save();
 }
 function save(){
  try{if(storage)localStorage.setItem(storage,JSON.stringify({checked,step}))}catch{/* private browsing */}
 }
 onMount(()=>{
  supported='wakeLock' in navigator;
  try{
   const stored=JSON.parse(localStorage.getItem(storage)||'{}');
   if(storage&&Array.isArray(stored.checked)){
    checked=stored.checked;
    if(Number.isInteger(stored.step))step=Math.max(0,Math.min(steps.length-1,stored.step));
   }
  }catch{/* use a fresh checklist */}
  const visible=()=>{if(document.visibilityState==='visible'&&cooking&&awake)hold()};
  document.addEventListener('visibilitychange',visible);
  return ()=>document.removeEventListener('visibilitychange',visible);
 });
 onDestroy(()=>{wake?.release()});
 async function hold(){
  try{wake=await navigator.wakeLock.request('screen');awake=true}catch{awake=false}
 }
 function end(){cooking=false;awake=false;wake?.release()}
 async function share(){
  try{
   if(navigator.share)await navigator.share({title:recipe.title,url:location.href});
   else{await navigator.clipboard.writeText(location.href);shareText='Link copied'}
  }catch{shareText='Share'}
 }
</script>
{#snippet instruction(line:Direction)}
 {#each line.parts as part}
  {#if part.amount}<span class="measured">{part.text}<span class="step-amount">{part.amount}</span>{part.tail ?? ''}</span>{:else}{part.text}{/if}
 {/each}
{/snippet}
<svelte:window onkeydown={e=>{if(e.key==='Escape')end()}}/>
{#if storage}
 <div class="line toolbar"><a href="/">← All recipes</a><span class="spacer"></span><button class="link" onclick={()=>window.print()}>Print</button><button class="link" onclick={share}>{shareText}</button></div>
{/if}
<div class="intro">
 <div><span class="tag">{recipe.tags||'From the kitchen'}</span><h1>{recipe.title||'Untitled recipe'}</h1>
 <p class="meta">{[recipe.makes,recipe.prep&&'Prep '+recipe.prep,recipe.cook&&'Cook '+recipe.cook,recipe.total&&'Total '+recipe.total].filter(Boolean).join(' · ')}</p></div>
 <span class="tile"><Art {recipe} cover={image}/></span>
</div>
{#if storage&&steps.length}
 <div class="tools line">
  <a href="#ingredients">Ingredients</a><a href="#directions">Steps</a><button class="button" onclick={()=>cooking=true}>Cook mode</button>
 </div>
{/if}
<div class="recipe">
 <section id="ingredients">
  <h2>Ingredients</h2>
  {#each items as item,i}
   {#if item.startsWith('#')}<h3>{item.replace(/^#+/,'')}</h3>
   {:else}
    <label class={['check',{done:checked.includes(String(i))}]}><input type="checkbox" value={String(i)} bind:group={checked} onchange={()=>queueMicrotask(save)}/><span>{item}</span></label>
   {/if}
  {/each}
  {#if checked.length}<button class="link" onclick={()=>{checked=[];save()}}>Clear checks</button>{/if}
 </section>
 <section id="directions">
  <h2>Directions</h2>
  {#each instructions as line}
   {#if !line.number}<h3>{line.text.replace(/^#+/,'')}</h3>
   {:else}<div class="step"><b>{line.number}</b><p>{@render instruction(line)}</p></div>{/if}
  {/each}
  {#if recipe.notes}<h2>Notes</h2><p class="notes">{recipe.notes}</p>{/if}
 </section>
</div>
{#if recipe.link||recipe.credit}
 <p class="credit">Source · {#if recipe.link}<a rel="noopener noreferrer" href={recipe.link}>{recipe.credit||new URL(recipe.link).hostname} ↗</a>{:else}{recipe.credit}{/if}</p>
{/if}
{#if cooking}
 <section class="cook" aria-label="Cook mode">
  <div class="line"><b>{recipe.title}</b><button class="link" onclick={end}>Close</button></div>
  <progress max={steps.length} value={step+1}></progress>
  <div class="cook-content" bind:this={content} aria-live="polite">
   {#key step}
    <div>
     <span class="tag">Step {step+1} of {steps.length}</span>
     <h2>{@render instruction(steps[step])}</h2>
    </div>
    <details>
     <summary>All ingredients</summary>
     {#each items as item}
      {#if item.startsWith('#')}<h3>{item.replace(/^#+/,'')}</h3>
      {:else}<p>{item}</p>{/if}
     {/each}
    </details>
   {/key}
  </div>
  <div class="line">
   <button class="link" disabled={!step} onclick={()=>advance(step-1)}>← Back</button>
   <button class="button" onclick={()=>advance(step+1)}>{step===steps.length-1?'Finish':'Next step →'}</button>
  </div>
  {#if supported}<button class="link wake" onclick={()=>{if(awake){wake?.release();awake=false}else hold()}}>{awake?'Keeping screen on ✓':'Keep screen on'}</button>{/if}
 </section>
{/if}
