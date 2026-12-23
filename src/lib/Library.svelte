<script lang="ts">
 import Art from './Art.svelte';
 import {artFor} from './recipe';
 import type {Book} from './server/store';
  interface Props {
    books: Book[];
    drafts?: {id:string;title:string;state:string}[]|null;
  }

  let { books, drafts = null }: Props = $props();
 let search=$state('');
 let shown=$derived(books.filter(({recipe:r})=>search.toLowerCase().split(/\s+/).every(q=>[r.title,r.tags,r.ingredients].join(' ').toLowerCase().includes(q))));
</script>
<svelte:head><title>Shane’s Cookbook</title><meta name="description" content="A personal collection of recipes to cook and share."/></svelte:head>
<header><a class="brand" href={drafts?'/owner':'/'}><img width="35" height="35" src="/book.svg" alt=""/>Shane’s Cookbook</a>
 {#if drafts}<a class="button add" href="/owner/add">Add recipe</a>
 {:else if books.length}<span class="muted">{books.length} {books.length===1?'recipe':'recipes'}</span>{/if}
</header>
<main>
 {#if drafts?.length}
  <section class="drafts">
   <h2>Private drafts</h2>
   {#each drafts as d}
    <a class="draft" href={'/owner/draft/'+d.id}><strong>{d.title}</strong><span>{({failed:'Needs attention',queued:'Queued',reading:'Reading',review:'Review'} as Record<string,string>)[d.state]} →</span></a>
   {/each}
  </section>
 {/if}
 {#if !books.length}
  <div class="empty gingham">
   <img src="/first-page.svg" alt="" width="460" height="300"/>
   <span class="tag">{drafts?'Owner view':'Shane’s kitchen'}</span>
   <h1>{drafts?'Your cookbook is ready.':'No recipes yet'}</h1>
   <p>{drafts?'Start with a recipe photo, a link, or both. Only you can see drafts.':'The first recipe will appear here as soon as it’s published.'}</p>
   {#if drafts}<a class="button" href="/owner/add">Create a recipe →</a>{/if}
  </div>
 {:else}
  <label class="find"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
   <input type="search" placeholder="Find a dish or ingredient" aria-label="Search recipes or ingredients" bind:value={search}/>
  </label>
  <div class="list">
  {#each shown as {id,recipe:r,slug,revision},i (id)}

   <a class={'dish '+artFor(r)+(i===0?' hero gingham':'')} href={drafts?'/owner/edit/'+id:'/r/'+slug}>
    <span class="tile"><Art recipe={r} cover={r.cover?'/cover/'+slug+'?v='+revision:''}/></span>
    <span class="copy">
     {#if !i||r.tags}<span class="tag">{r.tags.split(',')[0]||'From the kitchen'}</span>{/if}
     <span class="dish-title">{r.title}</span>
     <span class="meta">{[r.total||r.cook,r.makes].filter(Boolean).join(' · ')}</span>
     {#if !i}<span class="open">{drafts?'Edit recipe':'View recipe'} →</span>{/if}
    </span>
   </a>
  {:else}<p>No matches. Try another dish or ingredient.</p>{/each}
  </div>
 {/if}
</main>
<footer><span>{drafts?'Owner view':'Shane’s Cookbook'}</span>
 {#if drafts}<a href="/owner/chatgpt">ChatGPT</a><a href="/">Public view</a><form method="POST" action="/owner/logout"><button class="link">Sign out</button></form>
 {:else}<a href="/owner" rel="nofollow">Owner sign-in</a>{/if}
</footer>
