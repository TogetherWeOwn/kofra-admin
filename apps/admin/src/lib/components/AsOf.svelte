<script lang="ts">
	import { timeUtc } from '#lib/format.js';
	import type { Section } from '#lib/view.js';
	import Icon from './Icon.svelte';

	let { section, source }: { section: Section<unknown>; source: string } = $props();
</script>

{#if section.ok}
	<span class="asof"><Icon name="clock" />As of {timeUtc(section.asOf)} · {source}</span>
{:else}
	<span class="asof is-stale" role="note">
		<Icon name="triangle-alert" />
		{section.data ? `Stale since ${timeUtc(section.asOf)}` : 'Not available'} · {section.error}
	</span>
{/if}
