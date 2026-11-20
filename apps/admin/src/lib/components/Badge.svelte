<script lang="ts">
	import type { Tone } from '#lib/view.js';
	import Icon from './Icon.svelte';

	let { tone, word }: { tone: Tone; word: string } = $props();
	const ICON = {
		good: 'circle-check',
		warning: 'triangle-alert',
		critical: 'octagon-alert',
		muted: 'circle-minus'
	} as const;
</script>

<span class="badge tone-{tone}"><Icon name={ICON[tone]} />{word}</span>
