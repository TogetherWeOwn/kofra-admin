<script lang="ts">
	import { bytes, int, percent } from '#lib/format.js';
	import AsOf from '#lib/components/AsOf.svelte';
	import Badge from '#lib/components/Badge.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import TableRegion from '#lib/components/TableRegion.svelte';
	import Meter from '#lib/components/Meter.svelte';
	import ColumnChart from '#lib/components/ColumnChart.svelte';

	let { data } = $props();
	const b = $derived(data.buckets.data);
	const ops = $derived(data.ops.data);
	const st = $derived(data.status.data);
	const totalBytes = $derived(b?.buckets.reduce((s, x) => s + x.bytes, 0) ?? 0);
	const totalObjects = $derived(b?.buckets.reduce((s, x) => s + x.objects, 0) ?? 0);
	const top = $derived(b?.buckets.slice(0, 10) ?? []);
	// One binary unit for the whole chart, chosen by the largest bucket, so ticks and bars agree.
	const unit = $derived.by(() => {
		const max = Math.max(0, ...top.map((x) => x.bytes));
		const units = [
			{ name: 'TiB', size: 1024 ** 4 },
			{ name: 'GiB', size: 1024 ** 3 },
			{ name: 'MiB', size: 1024 ** 2 },
			{ name: 'KiB', size: 1024 }
		];
		return units.find((u) => max >= u.size) ?? { name: 'B', size: 1 };
	});
</script>

<svelte:head><title>Storage · Kofra admin</title></svelte:head>

<div class="ph">
	<div>
		<h1>Storage</h1>
		<p>
			What is stored, per bucket, and how much of it still has a safety copy. Bucket figures refresh
			every 5 minutes.
		</p>
	</div>
	<AsOf section={data.buckets} source="usage per bucket" />
</div>

{#if b && !b.seeded}
	<p class="notice is-error" role="note">
		<Icon name="triangle-alert" />Usage counters are off: bucket figures are stale until a recount.
	</p>
{/if}

<ul class="tiles">
	<li class="tile">
		<p class="tile-l">Stored</p>
		<p class="tile-v">{ops ? bytes(ops.liveBytes) : '–'}</p>
		<p class="tile-s">{ops ? `${int(ops.liveObjects)} objects` : ''}</p>
	</li>
	<li class="tile">
		<p class="tile-l">Not yet released</p>
		<p class="tile-v">{ops ? bytes(ops.unreleasedBytes) : '–'}</p>
		<p class="tile-s">
			{ops ? `${int(ops.unreleasedExtents)} extents still hold a safety copy` : ''}
		</p>
	</li>
	<li class="tile">
		<p class="tile-l">Hot cache</p>
		<p class="tile-v">{st ? bytes(st.hot.evictable) : '–'}</p>
		{#if st}
			<Meter
				value={st.hot.evictable}
				max={st.hot.cap}
				mark={st.hot.lowWatermark}
				label="Hot cache against its cap"
				valueText="{bytes(st.hot.evictable)} of {bytes(st.hot.cap)}"
			/>
			<p class="tile-s">
				{percent(st.hot.cap ? st.hot.evictable / st.hot.cap : null)} of {bytes(st.hot.cap)} cap
			</p>
		{/if}
		{#if !data.status.ok}<AsOf section={data.status} source="status" />{/if}
	</li>
	<li class="tile">
		<p class="tile-l">Buckets</p>
		<p class="tile-v">{b ? int(b.buckets.length) : '–'}</p>
		<p class="tile-s">{b?.truncated ? 'First 2,000 shown' : 'All buckets'}</p>
	</li>
</ul>

{#if top.length > 0}
	<section class="card pad">
		<ColumnChart
			id="bucket-chart"
			title="Largest buckets"
			sub="Live data per bucket in {unit.name}, largest first (top {top.length})."
			x={top.map((x) => x.name)}
			xHeading="Bucket"
			series={[
				{ name: `Stored (${unit.name})`, slot: 's1', values: top.map((x) => x.bytes / unit.size) }
			]}
			// Exact per bucket (a small bucket never reads as 0); the axis uses the chart's unit.
			format={(v) => bytes(v * unit.size)}
			axisFormat={(v) => `${+v.toPrecision(3)} ${unit.name}`}
			summary="Column chart of the largest buckets by stored bytes."
			valueLabels
		/>
	</section>
{/if}

<section class="card" aria-labelledby="b-h">
	<div class="card-bar">
		<h2 id="b-h" class="h3">Buckets</h2>
		<span class="asof">{b ? `${int(totalObjects)} objects · ${bytes(totalBytes)}` : ''}</span>
	</div>
	{#if b && b.buckets.length > 0}
		<TableRegion label="Buckets">
			<table class="tbl">
				<caption class="sr">Live objects and bytes per bucket, largest first</caption>
				<thead>
					<tr>
						<th scope="col">Bucket</th>
						<th scope="col" class="num">Objects</th>
						<th scope="col" class="num">Stored</th>
						<th scope="col" class="num">Share</th>
					</tr>
				</thead>
				<tbody>
					{#each b.buckets as x (x.id)}
						<tr>
							<th scope="row">{x.name}<span class="sub mono">{x.id}</span></th>
							<td class="num">{int(x.objects)}</td>
							<td class="num">{bytes(x.bytes)}</td>
							<td class="num">{percent(totalBytes ? x.bytes / totalBytes : null, 1)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</TableRegion>
	{:else if b}
		<p class="empty"><Badge tone="muted" word="No buckets with live objects" /></p>
	{:else}
		<p class="empty">Bucket usage is not available.</p>
	{/if}
</section>
