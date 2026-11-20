<script lang="ts">
	// Multi-series line chart (dataviz: 2px lines, legend for >= 2 series,
	// end labels only when they do not collide, crosshair + one tooltip with
	// every series, keyboard reading, table view). SVG only, no inline styles.
	import { compact } from '#lib/format.js';
	import { endLabelsFit, labelEvery, linePath, nearestIndex, niceScale } from '#lib/chart.js';
	import Icon from './Icon.svelte';

	interface Series {
		name: string;
		/** `s1`..`s5`: the categorical slot, fixed per entity. */
		slot: 's1' | 's2' | 's3' | 's4' | 's5';
		values: number[];
	}

	let {
		id,
		title,
		sub,
		x,
		series,
		summary,
		xHeading,
		xFull = undefined,
		integer = false,
		format = (v: number) => compact(v),
		refreshing = false
	}: {
		id: string;
		title: string;
		sub: string;
		/** One label per point. */
		x: string[];
		series: Series[];
		summary: string;
		xHeading: string;
		/** Full labels for the tooltip and table (e.g. with the day), when `x` is short. */
		xFull?: string[];
		/** Whole-number axis ticks (counts). */
		integer?: boolean;
		format?: (v: number) => string;
		refreshing?: boolean;
	} = $props();

	let width = $state(720);
	const height = 240;
	const pad = { l: 44, r: 92, t: 12, b: 26 };
	const n = $derived(x.length);
	const x0 = pad.l;
	const x1 = $derived(Math.max(pad.l + 10, width - pad.r));
	const y0 = height - pad.b;
	const full = $derived(xFull ?? x);
	const scale = $derived(niceScale(Math.max(0, ...series.flatMap((s) => s.values)), 4, integer));
	const px = (i: number) => (n <= 1 ? x0 : x0 + ((x1 - x0) * i) / (n - 1));
	const py = (v: number) => y0 - ((y0 - pad.t) * v) / scale.max;
	const every = $derived(labelEvery(n, x1 - x0, 52));
	const ends = $derived(series.map((s) => py(s.values.at(-1) ?? 0)));
	const showEnds = $derived(series.length <= 4 && endLabelsFit(ends));

	let active = $state<number | null>(null);
	let tableOpen = $state(false);
	let spoken = $state('');

	function onMove(e: PointerEvent) {
		const svg =
			(e.currentTarget as SVGElement).ownerSVGElement ?? (e.currentTarget as SVGSVGElement);
		const rect = svg.getBoundingClientRect();
		active = nearestIndex(e.clientX - rect.left, x0, x1, n);
	}
	function onKey(e: KeyboardEvent) {
		if (n === 0) return;
		if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
			e.preventDefault();
			const step = e.key === 'ArrowRight' ? 1 : -1;
			active =
				active === null ? (step > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, active + step));
			// Read out only what the user asked for; polls never speak.
			const i = active;
			spoken = `${full[i] ?? ''}: ${series.map((s) => `${s.name} ${format(s.values[i] ?? 0)}`).join(', ')}`;
		} else if (e.key === 'Escape') {
			active = null;
			spoken = '';
		}
	}

	const tip = $derived.by(() => {
		if (active === null || active >= n) return null;
		const i = active;
		const rows = series.map((s) => ({
			slot: s.slot,
			name: s.name,
			value: format(s.values[i] ?? 0)
		}));
		const title = full[i] ?? '';
		const chars = Math.max(title.length, ...rows.map((r) => r.value.length + r.name.length + 2));
		const w = 28 + chars * 7;
		const h = 22 + rows.length * 18;
		const cx = px(i);
		// The side with room, then kept inside the plot so nothing is clipped.
		const left = Math.max(0, Math.min(width - w, cx + 12 + w > width ? cx - 12 - w : cx + 12));
		return { i, cx, left, top: pad.t, w, h, title, rows };
	});
</script>

<figure class="chart" aria-labelledby="{id}-t">
	<div class="chart-head">
		<div>
			<h2 class="chart-title" id="{id}-t">{title}</h2>
			<p class="chart-sub">{sub}</p>
		</div>
		<button
			class="icon-btn"
			type="button"
			aria-expanded={tableOpen}
			aria-controls="{id}-table"
			onclick={() => (tableOpen = !tableOpen)}
		>
			<Icon name="table-2" />{tableOpen ? 'Hide table' : 'Show table'}
		</button>
	</div>
	{#if series.length >= 2}
		<ul class="legend" aria-label="Series">
			{#each series as s (s.name)}
				<li>
					<svg viewBox="0 0 16 10" aria-hidden="true">
						<line class="line {s.slot}" x1="1" x2="15" y1="5" y2="5" />
					</svg>{s.name}
				</li>
			{/each}
		</ul>
	{/if}
	<div class="chart-plot" class:is-refreshing={refreshing} bind:clientWidth={width}>
		<!-- A chart is read with the arrow keys (dataviz: same details on keyboard focus as on hover);
		     its values are also in the table view. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<svg
			viewBox="0 0 {width} {height}"
			role="img"
			aria-label="{summary} The values are in the table view; the left and right arrow keys read them out."
			tabindex="0"
			onkeydown={onKey}
			onblur={() => {
				active = null;
				spoken = '';
			}}
		>
			<g class="grid">
				{#each scale.ticks as t (t)}
					<line x1={x0} x2={x1} y1={py(t)} y2={py(t)} />
					<text x={x0 - 8} y={py(t) + 4} text-anchor="end">{compact(t)}</text>
				{/each}
			</g>
			<line class="baseline" x1={x0} x2={x1} y1={y0} y2={y0} />
			{#each x as label, i (i)}
				{#if i % every === 0 || i === n - 1}
					{#if i === n - 1 || n - 1 - i >= every}
						<text x={px(i)} y={height - 6} text-anchor="middle">{label}</text>
					{/if}
				{/if}
			{/each}
			{#each series as s (s.name)}
				<path
					class="line {s.slot}"
					d={linePath(s.values.map((v, i) => ({ x: px(i), y: py(v) })))}
				/>
				{#if n > 0}
					<circle class="dot {s.slot}" cx={px(n - 1)} cy={py(s.values.at(-1) ?? 0)} r="4" />
				{/if}
			{/each}
			{#if showEnds}
				{#each series as s, k (s.name)}
					<text class="end-label" x={x1 + 10} y={(ends[k] ?? 0) + 4}>
						{format(s.values.at(-1) ?? 0)}
						{s.name}
					</text>
				{/each}
			{/if}
			<rect
				class="hit"
				x={x0}
				y={pad.t}
				width={Math.max(0, x1 - x0)}
				height={y0 - pad.t}
				role="presentation"
				onpointermove={onMove}
				onpointerleave={() => (active = null)}
			/>
			{#if tip}
				<line class="crosshair" x1={tip.cx} x2={tip.cx} y1={pad.t} y2={y0} />
				{#each series as s (s.name)}
					<circle class="dot {s.slot}" cx={tip.cx} cy={py(s.values[tip.i] ?? 0)} r="4" />
				{/each}
				<g transform="translate({tip.left},{tip.top})" aria-hidden="true">
					<rect class="tip-box" width={tip.w} height={tip.h} rx="4" />
					<text class="tip-title" x="10" y="16">{tip.title}</text>
					{#each tip.rows as r, k (r.name)}
						<line class="line {r.slot}" x1="10" x2="20" y1={30 + k * 18} y2={30 + k * 18} />
						<text x="26" y={34 + k * 18}>
							<tspan class="tip-value">{r.value}</tspan><tspan class="tip-name" dx="6">
								{r.name}
							</tspan>
						</text>
					{/each}
				</g>
			{/if}
		</svg>
	</div>
	<p class="sr" aria-live="polite">{spoken}</p>
	<div class="chart-table" id="{id}-table" hidden={!tableOpen}>
		<table>
			<caption class="sr">{title}</caption>
			<thead>
				<tr>
					<th scope="col">{xHeading}</th>
					{#each series as s (s.name)}<th scope="col" class="num">{s.name}</th>{/each}
				</tr>
			</thead>
			<tbody>
				{#each full as label, i (i)}
					<tr>
						<th scope="row">{label}</th>
						{#each series as s (s.name)}<td class="num">{format(s.values[i] ?? 0)}</td>{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</figure>
