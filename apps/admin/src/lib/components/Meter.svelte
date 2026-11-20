<script lang="ts">
	// A ratio against a limit, drawn in SVG so no inline width is needed.
	// The fill carries the value; the track is a lighter step of the same ramp.
	let {
		value,
		max,
		label,
		valueText,
		second = 0,
		mark = null
	}: {
		value: number;
		max: number;
		label: string;
		valueText: string;
		/** A second segment after the first (e.g. evictable after pinned). */
		second?: number;
		/** A marker position (e.g. the low watermark). */
		mark?: number | null;
	} = $props();

	const pct = (v: number) => (max > 0 ? Math.max(0, Math.min(100, (v / max) * 100)) : 0);
	const a = $derived(pct(value));
	const b = $derived(Math.min(100 - a, pct(second)));
</script>

<svg
	class="meter"
	viewBox="0 0 100 8"
	preserveAspectRatio="none"
	role="meter"
	aria-label={label}
	aria-valuemin={0}
	aria-valuemax={max}
	aria-valuenow={Math.min(max, value + second)}
	aria-valuetext={valueText}
>
	<rect class="track" x="0" y="0" width="100" height="8" rx="2" />
	{#if a > 0}<rect class="fill" x="0" y="0" width={a} height="8" rx="2" />{/if}
	{#if b > 0}<rect
			class="fill-2"
			x={a + (a > 0 ? 0.4 : 0)}
			y="0"
			width={Math.max(0, b - 0.4)}
			height="8"
		/>{/if}
	{#if mark !== null}<line
			class="mark"
			x1={pct(mark)}
			x2={pct(mark)}
			y1="0"
			y2="8"
			vector-effect="non-scaling-stroke"
		/>{/if}
</svg>
