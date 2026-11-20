<script lang="ts">
	import { ICONS, type IconName } from '#lib/icons.js';

	let { name, label = '' }: { name: IconName; label?: string } = $props();
</script>

<!-- Static icon markup from $lib/icons only; never user data. -->
<svg
	class="icon"
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.75"
	stroke-linecap="round"
	stroke-linejoin="round"
	role={label ? 'img' : undefined}
	aria-label={label || undefined}
	aria-hidden={label ? undefined : 'true'}
	focusable="false"
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html ICONS[name]}
</svg>
