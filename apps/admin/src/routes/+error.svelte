<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<svelte:head><title>{page.status} · Kofra admin</title></svelte:head>

<div class="ph">
	<div>
		<h1>{page.status === 404 ? 'Page not found' : 'Something went wrong'}</h1>
		<p>
			{page.status === 404
				? 'There is no page at this address.'
				: 'The page could not be shown. Try again in a moment.'}
		</p>
	</div>
</div>
<p><a href={resolve('/')}>Back to the overview</a></p>
