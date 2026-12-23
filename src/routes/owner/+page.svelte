<script lang="ts">
 import Library from '$lib/Library.svelte';
 import type {PageData} from './$types';
	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>
<Library books={data.books} drafts={data.drafts}/>
