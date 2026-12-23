<script lang="ts">
 import {artFor,type Recipe} from './recipe';
	interface Props {
		recipe: Recipe;
		cover?: string;
	}

	let { recipe, cover = '' }: Props = $props();
</script>
{#if cover}<img class="art photo" alt="" src={cover}/>
{:else}<span class={'art '+artFor(recipe)}></span>{/if}
