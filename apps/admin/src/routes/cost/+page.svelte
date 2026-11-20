<script lang="ts">
	import { stackable } from '#lib/cost.js';
	import { shortDate, usd } from '#lib/format.js';
	import AsOf from '#lib/components/AsOf.svelte';
	import ColumnChart from '#lib/components/ColumnChart.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import TableRegion from '#lib/components/TableRegion.svelte';

	let { data } = $props();
	const r = $derived(data.cost.data);
	const days = $derived(r?.daily.slice(-30) ?? []);
	const byProduct = $derived(stackable(days));
	const PRODUCTS = [
		{ key: 'workers', name: 'Workers', slot: 's1' },
		{ key: 'r2', name: 'R2', slot: 's2' },
		{ key: 'd1', name: 'D1', slot: 's3' },
		{ key: 'queues', name: 'Queues', slot: 's4' },
		{ key: 'other', name: 'Other', slot: 's5' }
	] as const;
	const series = $derived(
		byProduct
			? PRODUCTS.map((p) => ({
					name: p.name,
					slot: p.slot,
					values: days.map((d) => d.by_product[p.key] ?? 0)
				}))
			: [{ name: 'Cost', slot: 's1' as const, values: days.map((d) => d.usd) }]
	);
	const generated = $derived(r?.generated_at ? Date.parse(r.generated_at) : null);
</script>

<svelte:head><title>Cost · Kofra admin</title></svelte:head>

<div class="ph">
	<div>
		<h1>Cost</h1>
		<p>
			From the nightly cost meter: the service's marginal cost (usage beyond the plan's allowances,
			at list prices).
			{#if generated}Report generated {new Date(generated)
					.toISOString()
					.slice(0, 16)
					.replace('T', ' ')} UTC{#if r?.day}, covering days to {r.day}{/if}.{/if}
		</p>
	</div>
	<AsOf section={data.cost} source="cost report" />
</div>

{#if data.cost.ok && r === null}
	<p class="notice" role="note">
		<Icon name="info" />No cost report has been written yet. The meter writes one after its nightly
		run.
	</p>
{:else if !r}
	<p class="notice is-error" role="alert">
		<Icon name="triangle-alert" />The cost report is not available.
	</p>
{:else}
	<ul class="tiles">
		<li class="tile">
			<p class="tile-l">Month to date</p>
			<p class="tile-v">{usd(r.month_to_date_usd)}</p>
			<p class="tile-s">
				{r.list_month_to_date_usd !== null
					? `${usd(r.list_month_to_date_usd)} at list price, no allowance`
					: 'Marginal cost'}
			</p>
		</li>
		<li class="tile">
			<p class="tile-l">Projected month</p>
			<p class="tile-v">{usd(r.projected_month_usd)}</p>
			<p class="tile-s">
				{r.run_rate_month_usd !== null
					? `Run-rate: ${usd(r.run_rate_month_usd)} if yesterday repeated`
					: 'Migration-aware projection'}
			</p>
		</li>
		<li class="tile">
			<p class="tile-l">Per TB ingested</p>
			<p class="tile-v">{usd(r.usd_per_tb_ingested)}</p>
			<p class="tile-s">
				{r.tb_ingested_month_to_date !== null
					? `${r.tb_ingested_month_to_date.toFixed(3)} TB ingested this month`
					: 'Month to date'}
			</p>
		</li>
		<li class="tile">
			<p class="tile-l">Yesterday</p>
			<p class="tile-v">{usd(r.yesterday_usd)}</p>
			<p class="tile-s">
				{r.usd_per_1000_extents !== null ? `${usd(r.usd_per_1000_extents)} per 1,000 extents` : ''}
			</p>
		</li>
	</ul>

	{#if days.length > 0}
		<section class="card pad">
			<ColumnChart
				id="cost-chart"
				title="Cost per day"
				sub="Last {days.length} metered days, US dollars{byProduct ? ', by product' : ''}."
				x={days.map((d) => shortDate(d.date))}
				xHeading="Day"
				{series}
				format={(v) => usd(v)}
				axisFormat={(v) => `$${v}`}
				summary="Column chart of the daily cost over the last {days.length} days{byProduct
					? ', stacked by product'
					: ''}."
			/>
		</section>
	{/if}

	<section class="card" aria-labelledby="drv-h">
		<div class="card-bar">
			<h2 id="drv-h" class="h3">Top cost drivers</h2>
			<span class="asof">Projected month, as the meter reports them</span>
		</div>
		{#if r.lines.length > 0}
			<TableRegion label="Top cost drivers">
				<table class="tbl">
					<thead>
						<tr>
							<th scope="col">Dimension</th><th scope="col" class="num">Cost</th><th
								scope="col"
								class="num"
							>
								Share of account usage
							</th>
						</tr>
					</thead>
					<tbody>
						{#each r.lines as l (l.name)}
							<tr>
								<th scope="row" class="mono">{l.name}</th>
								<td class="num">{usd(l.usd)}</td>
								<td class="num">{l.share === null ? '–' : `${Math.round(l.share * 100)} %`}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</TableRegion>
		{:else}
			<p class="empty">The report lists no drivers.</p>
		{/if}
	</section>

	<section class="card pad" aria-labelledby="gap-h">
		<h2 id="gap-h" class="h3">Known gaps</h2>
		<ul class="gaps">
			<li>
				<Icon name="info" />Workers Logs events and Analytics Engine read queries are not metered.
			</li>
			<li><Icon name="info" />Days are UTC days; the billing period may start on another day.</li>
			<li><Icon name="info" />A field the report does not carry is shown as –.</li>
		</ul>
	</section>
{/if}
