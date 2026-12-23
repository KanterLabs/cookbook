<script lang="ts">
 import Reader from '$lib/Reader.svelte';
 import {lines} from '$lib/recipe';
 import type {PageData} from './$types';
  interface Props {
    data: PageData;
  }

  let { data }: Props = $props();
 let r=$derived(data.recipe);
 let image=$derived(r.cover?'/cover/'+data.slug+'?v='+data.revision:'');
 let json=$derived(JSON.stringify({'@context':'https://schema.org','@type':'Recipe',name:r.title,recipeYield:r.makes||undefined,url:data.canonical,
  image:image?new URL(image,data.canonical).href:undefined,keywords:r.tags||undefined,
  recipeIngredient:lines(r.ingredients).filter(x=>!x.startsWith('#')),
  recipeInstructions:lines(r.steps).filter(x=>!x.startsWith('#')).map(text=>({'@type':'HowToStep',text}))}).replaceAll('<','\\u003c'));
</script>
<svelte:head>
 <title>{r.title} · Shane’s Cookbook</title><link rel="canonical" href={data.canonical}/>
 <meta property="og:title" content={r.title}/><meta property="og:url" content={data.canonical}/>
 {#if image}<meta property="og:image" content={new URL(image,data.canonical).href}/>{/if}
 {@html '<script type="application/ld+json">'+json+'</scr'+'ipt>'}
</svelte:head>
<main><Reader recipe={r} {image} storage={'recipe-'+data.slug+'-'+data.revision}/></main>
