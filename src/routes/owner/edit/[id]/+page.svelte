<script lang="ts">
 import Editor from '$lib/Editor.svelte';
 import type {PageData} from './$types';
  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
 let confirm=$state(false);
</script>
<main class="narrow">
 <div class="line toolbar"><a href="/owner">← Cookbook</a><a href={'/r/'+data.slug}>View public recipe</a></div>
 {#if data.published}<p role="status" class="notice good">Recipe published.</p>{/if}
 <h1>Edit recipe</h1>
 <p class="muted">Readers see the last published version while you edit.</p>
 <Editor recipe={data.recipe} id={data.id} v={data.v} cover={data.recipe.cover?'/cover/'+data.slug:''}/>
 {#if confirm}
  <form class="line" action="?/unpublish" method="POST">
   <input type="hidden" name="revision" value={data.revision}/>
   <button class="link" type="button" onclick={()=>confirm=false}>Cancel</button>
   <button class="button">Confirm unpublish</button>
  </form>
 {:else}<button class="link" onclick={()=>confirm=true}>Unpublish</button>{/if}
</main>
