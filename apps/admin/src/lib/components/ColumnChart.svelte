<script lang="ts">
	// Column chart, single or stacked (dataviz: <= 24 px columns, 4 px rounded
	// data end, square base, 2 px surface gap between stacked segments, legend
	// for >= 2 series, per-column hover/keyboard tooltip, table view).
	import { compact } from '#lib/format.js';
	import { columnPath, labelEvery, nearestIndex, niceScale, truncate } from '#lib/chart.js';
	import Icon from './Icon.svelte';

	interface Series {
		name: string;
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
		axisFormat = (v: number) => compact(v),
		totalLabel = 'Total',
		short = false,
		valueLabels = false
	}: {
		id: string;
		title: string;
		sub: string;
		x: string[];
		series: Series[];
		summary: string;
		xHeading: string;
		/** Full labels for the tooltip and table (e.g. with the day), when `x` is short. */
		xFull?: string[];
		/** Whole-number axis ticks (counts). */
		integer?: boolean;
		format?: (v: number) => string;
		axisFormat?: (v: number) => string;
		totalLabel?: string;
		short?: boolean;
		/** Value on each column's cap (single series, when there is room). */
		valueLabels?: boolean;
	} = $props();

	let width = $state(720);
	const height = $derived(short ? 180 : 240);
	const pad = { l: 48, r: 12, t: 12, b: 26 };
	const n = $derived(x.length);
	const x0 = pad.l;
	const x1 = $derived(Math.max(pad.l + 10, width - pad.r));
	const y0 = $derived(height - pad.b);
	const totals = $derived(
		x.map((_, i) => series.reduce((s, ser) => s + Math.max(0, ser.values[i] ?? 0), 0))
	);
	const full = $derived(xFull ?? x);
	const scale = $derived(niceScale(Math.max(0, ...totals), 4, integer));
	const band = $derived(n > 0 ? (x1 - x0) / n : 0);
	const barW = $derived(Math.max(2, Math.min(24, band * 0.6)));
	const cx = (i: number) => x0 + band * (i + 0.5);
	const h = (v: number) => ((y0 - pad.t) * Math.max(0, v)) / scale.max;
	const every = $derived(labelEvery(n, x1 - x0, 52));

	/** Segments of column i, bottom up, with the 2 px surface gap between them. */
	function segments(i: number) {
		const out: { slot: string; name: string; y: number; hgt: number; top: boolean }[] = [];
		let base = y0;
		const live = series.filter((s) => (s.values[i] ?? 0) > 0);
		live.forEach((s, k) => {
			const full = h(s.values[i] ?? 0);
			const gap = k > 0 ? 2 : 0;
			const hgt = Math.max(0, full - gap);
			out.push({
				slot: s.slot,
				name: s.name,
				y: base - gap - hgt,
				hgt,
				top: k === live.length - 1
			});
			base -= full;
		});
		return out;
	}

	let active = $state<number | null>(null);
	let tableOpen = $state(false);
	let spoken = $state('');

	function onMove(e: PointerEvent) {
		const svg = (e.currentTarget as SVGElement).ownerSVGElement;
		if (!svg) return;
		const rect = svg.getBoundingClientRect();
		active = nearestIndex(e.clientX - rect.left, cx(0), cx(n - 1), n);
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
		const rows: { slot: string; name: string; value: string }[] = series.map((s) => ({
			slot: s.slot,
			name: s.name,
			value: format(s.values[i] ?? 0)
		}));
		if (series.length > 1) rows.push({ slot: '', name: totalLabel, value: format(totals[i] ?? 0) });
		const title = full[i] ?? '';
		const chars = Math.max(title.length, ...rows.map((r) => r.value.length + r.name.length + 2));
		const w = 28 + chars * 7;
		const hh = 22 + rows.length * 18;
		const c = cx(i);
		// The side with room, then kept inside the plot so nothing is clipped.
		const left = Math.max(0, Math.min(width - w, c + 16 + w > width ? c - 16 - w : c + 16));
		return { i, left, top: pad.t, w, h: hh, title, rows };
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
						<rect class="bar {s.slot}" x="3" y="0" width="10" height="10" rx="2" />
					</svg>{s.name}
				</li>
			{/each}
		</ul>
	{/if}
	<div class="chart-plot" class:short bind:clientWidth={width}>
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
					<line x1={x0} x2={x1} y1={y0 - h(t)} y2={y0 - h(t)} />
					<text x={x0 - 8} y={y0 - h(t) + 4} text-anchor="end">{axisFormat(t)}</text>
				{/each}
			</g>
			{#each x as label, i (i)}
				{#each segments(i) as seg (seg.name)}
					{#if seg.top}
						<path
							class="bar {seg.slot}"
							class:is-hover={active === i}
							d={columnPath(cx(i) - barW / 2, seg.y, barW, seg.hgt)}
						/>
					{:else}
						<rect
							class="bar {seg.slot}"
							class:is-hover={active === i}
							x={cx(i) - barW / 2}
							y={seg.y}
							width={barW}
							height={seg.hgt}
						/>
					{/if}
				{/each}
				{#if valueLabels && series.length === 1 && band >= 56}
					<text class="end-label" x={cx(i)} y={y0 - h(totals[i] ?? 0) - 6} text-anchor="middle">
						{format(totals[i] ?? 0)}
					</text>
				{/if}
				{#if i % every === 0}
					<text x={cx(i)} y={height - 6} text-anchor="middle">
						{truncate(label, Math.floor((band * every) / 7.5))}<title>{full[i]}</title>
					</text>
				{/if}
			{/each}
			<line class="baseline" x1={x0} x2={x1} y1={y0} y2={y0} />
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
				<g transform="translate({tip.left},{tip.top})" aria-hidden="true">
					<rect class="tip-box" width={tip.w} height={tip.h} rx="4" />
					<text class="tip-title" x="10" y="16">{tip.title}</text>
					{#each tip.rows as r, k (r.name)}
						{#if r.slot}<rect
								class="bar {r.slot}"
								x="10"
								y={25 + k * 18}
								width="10"
								height="10"
								rx="2"
							/>{/if}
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
					{#if series.length > 1}<th scope="col" class="num">{totalLabel}</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each full as label, i (i)}
					<tr>
						<th scope="row">{label}</th>
						{#each series as s (s.name)}<td class="num">{format(s.values[i] ?? 0)}</td>{/each}
						{#if series.length > 1}<td class="num">{format(totals[i] ?? 0)}</td>{/if}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</figure>
