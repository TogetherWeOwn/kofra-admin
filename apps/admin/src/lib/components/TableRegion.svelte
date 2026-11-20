<script lang="ts">
	import type { Snippet } from 'svelte';

	let { label, children }: { label: string; children: Snippet } = $props();
</script>

<!-- A table that may scroll sideways must be reachable by keyboard (WCAG 2.1.1;
     axe scrollable-region-focusable): a labelled, focusable region. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="table-wrap" role="region" aria-label={label} tabindex="0">
	{@render children()}
</div>
