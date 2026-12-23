<script lang="ts">
 import {fromAction} from "svelte/attachments";
 import { enhance } from '$app/forms';
 import {onDestroy,untrack} from 'svelte';
 import type {Recipe} from './recipe';
 import Reader from './Reader.svelte';
  interface Props {
    recipe: Recipe;
    id: string;
    v: number;
    cover?: string;
    issues?: string[];
  }

  let {
    recipe,
    id,
    v,
    cover = '',
    issues = []
  }: Props = $props();
 let r=$state({...untrack(()=>recipe)}),preview=$state(false),reviewed=$state(false),working=$state(false);
 let newPhoto=$state(''),removed=$state(false),message=$state('');
 let form:HTMLFormElement;
 function showPreview(){
  if(!form.reportValidity())return;
  preview=true;window.scrollTo(0,0);
 }
 function changeImage(e:Event){
  if(newPhoto)URL.revokeObjectURL(newPhoto);
  const file=(e.target as HTMLInputElement).files?.[0];newPhoto=file?URL.createObjectURL(file):'';
 }
 onDestroy(()=>{if(newPhoto)URL.revokeObjectURL(newPhoto)});
</script>
<form method="POST" action="?/save" enctype="multipart/form-data" bind:this={form}
 {@attach fromAction(enhance,()=>()=>{working=true;message='';return async({result,update})=>{
  working=false;
  if(result.type==='failure'){message=String(result.data?.message||'Please check the recipe.');preview=false;return}
  if(result.type==='error'){message='Could not save. Check your sign-in and reload if another tab changed this recipe.';return}
  if(result.type==='redirect')location.assign(result.location);else await update();
 }})}>
 <input type="hidden" name="id" value={id}/><input type="hidden" name="v" value={v}/>
 {#if message}<p class="notice" role="alert">{message}</p>{/if}
 <div hidden={preview}>
  <div class="stack editor">
   {#if issues.length}
    <section class="notice"><h3>Check these details</h3>
     {#each issues as issue}<p>{issue}</p>{/each}
     <label class="check"><input type="checkbox" name="reviewed" bind:checked={reviewed}/>I’ve reviewed and corrected these details.</label>
    </section>
   {/if}
   <label>Recipe name<input name="title" maxlength="150" bind:value={r.title} placeholder="Blueberry crumble"/></label>
   <div class="fields">
    <label>Yield<input name="makes" maxlength="80" bind:value={r.makes} placeholder="Serves 4"/></label>
    <label>Prep<input name="prep" maxlength="60" bind:value={r.prep} placeholder="10 min"/></label>
    <label>Cook<input name="cook" maxlength="60" bind:value={r.cook} placeholder="30 min"/></label>
    <label>Total<input name="total" maxlength="60" bind:value={r.total} placeholder="40 min"/></label>
   </div>
   <label>Ingredients <small>One per line. Start a group with #.</small><textarea name="ingredients" rows="6" maxlength="9000" bind:value={r.ingredients} placeholder="½ cup oats"></textarea></label>
   <label>Directions <small>One step per line. Include the amount used in each step, especially for divided ingredients.</small><textarea name="steps" rows="7" maxlength="18000" bind:value={r.steps}></textarea></label>
   <details open={!!r.notes||!!r.tags||!!r.link||!!r.credit}>
    <summary>Notes, tags &amp; source</summary>
    <div class="stack">
     <label>Public notes<textarea name="notes" rows="3" maxlength="4000" bind:value={r.notes}></textarea></label>
     <label>Tags<input name="tags" bind:value={r.tags} placeholder="Dessert, summer" maxlength="240"/></label>
     <label>Source credit<input name="credit" bind:value={r.credit} maxlength="160"/></label>
     <label>Public source link <small>Optional. Query parameters are removed.</small><input name="link" type="url" maxlength="2048" bind:value={r.link}/></label>
    </div>
   </details>
   <details>
    <summary>Cover photo or illustration</summary>
    <div class="stack">
     <input type="hidden" name="cover" value={r.cover}/>
     {#if cover||newPhoto}<img class="thumb" src={newPhoto||cover} alt="Recipe cover"/>{/if}
     <label>Public cover <small>Only use a photo you can share.</small><input type="file" name="newCover" accept="image/*" onchange={changeImage}/></label>
     {#if cover}<label class="check"><input type="checkbox" name="removeCover" bind:checked={removed}/>Remove existing cover</label>{/if}
     <label>Illustration<select name="art" bind:value={r.art}>
      <option value="book">Automatic</option><option value="tomato">Tomatoes</option><option value="lemon">Lemons</option><option value="egg">Egg</option><option value="berry">Blueberries</option>
     </select></label>
    </div>
   </details>
   <div class="line bar"><button class="link" disabled={working} type="submit" name="intent" value="save">Save draft</button>
    <button class="button" disabled={working} type="button" onclick={showPreview}>Preview</button></div>
  </div>
 </div>
 {#if preview}
  <div class="line bar"><button type="button" class="link" onclick={()=>preview=false}>← Edit draft</button>
   <button class="button" type="submit" name="intent" value="publish" disabled={working||(!reviewed&&!!issues.length)}>Publish</button></div>
  {#if issues.length&&!reviewed}<p class="notice">Review the flagged items in the editor first.</p>{/if}
  <Reader recipe={{...r,link:/^https?:\/\//i.test(r.link)?r.link:''}} image={newPhoto||(removed?'':cover)}/>
 {/if}
</form>
