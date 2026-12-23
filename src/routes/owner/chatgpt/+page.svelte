<script lang="ts">
 import type {PageData} from './$types';
 let {data}:{data:PageData}=$props();
 let copied=$state(false);
 let field=$state<HTMLInputElement>();
 async function copy(){
  try {await navigator.clipboard.writeText(data.endpoint);copied=true}
  catch {field?.focus();field?.select()}
 }
</script>
<svelte:head><title>ChatGPT · Shane’s Cookbook</title></svelte:head>
<main class="narrow">
 <div class="line toolbar"><a href="/owner">← Cookbook</a><span class="tag">Private</span></div>
 <h1>ChatGPT</h1>
 {#if data.connected}
  <h2>Access granted</h2>
  <p>In ChatGPT, mention your cookbook with @ and ask it to find a dish or save a recipe for review.</p>
  <form method="POST" action="?/revoke">
   <button class="button">Disconnect ChatGPT</button>
   <p class="muted">This revokes all ChatGPT connections. Your recipes and drafts stay here.</p>
  </form>
 {:else}
  <p>Find recipes in ChatGPT and save new ones as private drafts. You decide what goes public.</p>
  <section class="stack">
   <label>Server URL<input readonly bind:this={field} value={data.endpoint}/></label>
   <button class="button" onclick={copy}>{copied?'Copied':'Copy server URL'}</button>
  </section>
  <ol>
   <li>Open <a href="https://chatgpt.com/plugins" target="_blank" rel="noreferrer">ChatGPT Plugins ↗</a> in your account. Choose <strong>+</strong> and <strong>Add custom MCP server</strong>.</li>
   <li>Name it <strong>Shane’s Cookbook</strong>. For the description, use “Find recipes and save private drafts in my cookbook.”</li>
   <li>Paste the URL and choose <strong>OAuth</strong>. Use automatic client discovery (CIMD) if asked.</li>
   <li>Choose <strong>Create as a plugin</strong> and install it. Sign in here when prompted and review the permissions.</li>
  </ol>
  <p class="muted">Custom servers require a supported ChatGPT workspace. Return here any time to disconnect.</p>
 {/if}
</main>
<style>
 h2+p,form,form p{margin-top:1em}ol{padding-left:1.4em} li{margin:1em 0} section{margin:1.5em 0} input{font-size:16px}
</style>
