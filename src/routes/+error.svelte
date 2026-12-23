<script lang="ts">import {page} from '$app/stores'</script>
<main><a class="brand" href="/">Shane’s Cookbook</a><h1>{$page.status===404?'Recipe unavailable':$page.error?.message}</h1><a class="button" href="/">Back to the cookbook</a></main>
