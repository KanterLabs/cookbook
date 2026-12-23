<script lang="ts">
 import type {PageData} from './$types';
 let {data}:{data:PageData}=$props();
</script>
<svelte:head><title>Connect ChatGPT · Shane’s Cookbook</title></svelte:head>
<main class="narrow">
 <div class="line toolbar"><span>Shane’s Cookbook</span><span class="tag">Private</span></div>
 <h1>Connect ChatGPT?</h1>
 <p>Only allow access if you started this request in your own ChatGPT account.</p>
 <ul>
  {#if data.permissions.includes('recipes.read')}<li>ChatGPT can search and read recipes, including private drafts.</li>{/if}
  {#if data.permissions.includes('recipes.create')}<li>ChatGPT can save new recipes as private drafts.</li>{/if}
 </ul>
 <p class="muted">ChatGPT cannot publish, edit or delete recipes, or access your original uploads. You can disconnect in the owner view.</p>
 <form method="POST" class="line">
  <button class="button" name="choice" value="allow">Allow access</button>
  <button class="link" name="choice" value="deny">Cancel</button>
 </form>
</main>
<style>ul{margin:1.4em 0;padding-left:1.3em}li+li{margin-top:.8em}form{margin-top:1.6em}</style>
