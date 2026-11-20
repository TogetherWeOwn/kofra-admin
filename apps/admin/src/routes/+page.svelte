<script lang="ts">
	import { resolve } from '$app/paths';
	import { addSample, changePerMinute, perMinute, type Sample } from '#lib/rates.js';
	import { bytes, compact, dateTimeUtc, duration, hourLabel, int, timeUtc } from '#lib/format.js';
	import AsOf from '#lib/components/AsOf.svelte';
	import Badge from '#lib/components/Badge.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import TableRegion from '#lib/components/TableRegion.svelte';
	import LineChart from '#lib/components/LineChart.svelte';
	import ColumnChart from '#lib/components/ColumnChart.svelte';
	import Meter from '#lib/components/Meter.svelte';

	let { data } = $props();
	const ops = $derived(data.ops.data);
	const st = $derived(data.status.data);
	const source = $derived(data.ops.ok ? 'ops snapshot' : 'ops snapshot');

	// Ingest rates come from two reads of the totals (the service keeps totals, not rates).
	let samples = $state<Sample[]>([]);
	$effect(() => {
		if (!ops) return;
		samples = addSample(samples, {
			at: ops.now,
			values: { extents: ops.extentsCreated, bytes: ops.liveBytes, objects: ops.liveObjects }
		});
	});
	const extentsPerMin = $derived(perMinute(samples, 'extents'));
	const bytesPerMin = $derived(changePerMinute(samples, 'bytes'));
	const objectsPerMin = $derived(changePerMinute(samples, 'objects'));

	const hourLabels = $derived(ops?.hours.map((h) => hourLabel(h.hour)) ?? []);
	const hourFull = $derived(ops?.hours.map((h) => dateTimeUtc(h.hour * 3_600_000)) ?? []);
	const signed = (n: number, f: (v: number) => string) => (n < 0 ? `−${f(-n)}` : `+${f(n)}`);
</script>

<svelte:head><title>Overview · Kofra admin</title></svelte:head>

<div class="ph">
	<div>
		<h1>Overview</h1>
		<p>Pipeline, providers, backlogs and errors. Refreshes every 10 seconds.</p>
	</div>
	<AsOf section={data.ops} {source} />
</div>

{#if !ops}
	<p class="notice is-error" role="alert">
		<Icon name="triangle-alert" />The operations snapshot is not available: {data.ops.ok
			? ''
			: data.ops.error}
	</p>
{:else}
	{#if !ops.seeded}
		<p class="notice is-error" role="note">
			<Icon name="triangle-alert" />Usage counters are off: these figures are not maintained until a
			recount switches them on.
		</p>
	{/if}

	<section aria-labelledby="pipe-h">
		<h2 id="pipe-h" class="sr">Pipeline</h2>
		<ul class="tiles">
			<li class="tile">
				<p class="tile-l"><span>Ingest</span></p>
				<p class="tile-v">
					{extentsPerMin === null ? '–' : compact(extentsPerMin)}<span class="tile-u">
						extents/min
					</span>
				</p>
				<p class="tile-s">
					{#if bytesPerMin === null}Measuring over the next polls{:else}Stored {signed(
							bytesPerMin,
							(v) => bytes(v)
						)}/min{/if}
				</p>
				<dl class="tile-rows">
					<div>
						<dt>Objects stored</dt>
						<dd>{int(ops.liveObjects)}</dd>
					</div>
					<div>
						<dt>Bytes stored</dt>
						<dd>{bytes(ops.liveBytes)}</dd>
					</div>
					<div>
						<dt>Objects/min</dt>
						<dd>{objectsPerMin === null ? '–' : signed(objectsPerMin, (v) => compact(v))}</dd>
					</div>
				</dl>
			</li>
			{#each ops.stages as s (s.id)}
				<li class="tile" data-stage={s.id}>
					<p class="tile-l"><span>{s.label}</span><Badge tone={s.tone} word={s.toneWord} /></p>
					<p class="tile-v">{int(s.lastHour)}<span class="tile-u">last hour</span></p>
					<p class="tile-s">
						{s.pacePerHour === null
							? 'This hour: too early to tell'
							: `This hour: ${int(s.pacePerHour)}/h pace`}
					</p>
					<dl class="tile-rows">
						<div>
							<dt>Backlog</dt>
							<dd>{int(s.backlog)}</dd>
						</div>
						<div>
							<dt>Oldest waiting</dt>
							<dd>{s.oldestMs === null ? 'none' : duration(s.oldestMs)}</dd>
						</div>
						<div>
							<dt>Target</dt>
							<dd>{s.target}</dd>
						</div>
					</dl>
				</li>
			{/each}
		</ul>
	</section>

	<div class="two">
		<section class="card" aria-labelledby="prov-h">
			<div class="card-bar">
				<h2 id="prov-h" class="h3">Providers</h2>
				<AsOf section={data.status} source="status" />
			</div>
			{#if st}
				<TableRegion label="Providers">
					<table class="tbl">
						<thead>
							<tr>
								<th scope="col">Provider</th>
								<th scope="col">State</th>
								<th scope="col" class="num">Connections</th>
								<th scope="col" class="num">Failures</th>
							</tr>
						</thead>
						<tbody>
							{#each st.providers as p (p.id)}
								<tr>
									<th scope="row" class="nowrap">
										<span class="mono">{p.id}</span>
										<span class="sub">
											{p.backbone}{p.release ? '' : ' · not used for release'}
										</span>
									</th>
									<td>
										<Badge tone={p.tone} word={p.state} />
										{#if p.coolingUntil}<span class="sub">
												until {timeUtc(p.coolingUntil)}{p.reason ? ` · ${p.reason}` : ''}
											</span>
										{:else if p.reason && p.tone !== 'good'}<span class="sub">{p.reason}</span>{/if}
									</td>
									<td class="num">{p.held} / {p.maxConns}</td>
									<td class="num">{p.failures}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</TableRegion>
				<p class="empty">
					Healthy backbones: {st.backbonesHealthy} of {st.backbonesTotal}{st.requiredBackbones !==
					null
						? ` · release needs ${st.requiredBackbones}`
						: ''}
				</p>
			{:else}
				<p class="empty">Provider health is not available.</p>
			{/if}
		</section>

		<section class="card" aria-labelledby="q-h">
			<div class="card-bar">
				<h2 id="q-h" class="h3">Queues and errors</h2>
				<Badge tone={ops.errors.tone} word={ops.errors.toneWord} />
			</div>
			<TableRegion label="Outbox stages">
				<table class="tbl">
					<caption class="sr">Outbox rows waiting per stage</caption>
					<thead>
						<tr>
							<th scope="col">Outbox stage</th><th scope="col" class="num">Rows</th><th
								scope="col"
								class="num"
							>
								Oldest waiting
							</th>
						</tr>
					</thead>
					<tbody>
						{#each ops.outbox as q (q.stage)}
							{@const stage = ops.stages.find((s) => s.label === q.stage)}
							<tr>
								<th scope="row">{q.stage}</th>
								<td class="num">{int(q.count)}</td>
								<td class="num">
									{stage ? (stage.oldestMs === null ? 'none' : duration(stage.oldestMs)) : '–'}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</TableRegion>
			<dl class="kv pad-box" aria-label="Errors">
				<dt>Failures, last hour</dt>
				<dd>{int(ops.errors.failuresLastHour)}</dd>
				<dt>Failures, this hour</dt>
				<dd>{int(ops.errors.failuresThisHour)}</dd>
				<dt>Dead, last hour</dt>
				<dd>{int(ops.errors.deadLastHour)}</dd>
				<dt>Recount</dt>
				<dd>
					{ops.recount.running
						? `running (${ops.recount.table})`
						: ops.recount.lastFinishedAt
							? `last ${dateTimeUtc(ops.recount.lastFinishedAt)}, drift ${ops.recount.lastDrift ?? 0}`
							: 'never run'}
				</dd>
			</dl>
		</section>
	</div>

	<section class="card pad">
		<LineChart
			id="pipe-chart"
			title="Pipeline events per hour"
			sub="Last 48 completed hours, UTC. Rows posted, verified and released."
			x={hourLabels}
			xFull={hourFull}
			integer
			xHeading="Hour (UTC)"
			series={[
				{ name: 'Posted', slot: 's1', values: ops.hours.map((h) => h.posts) },
				{ name: 'Verified', slot: 's2', values: ops.hours.map((h) => h.verifies) },
				{ name: 'Released', slot: 's3', values: ops.hours.map((h) => h.releases) }
			]}
			summary="Line chart of posted, verified and released rows per hour over the last 48 hours."
		/>
	</section>

	<div class="two">
		<section class="card pad">
			<ColumnChart
				id="fail-chart"
				title="Failures per hour"
				sub="Last 48 completed hours, UTC. Attempts that failed and will be retried."
				x={hourLabels}
				xFull={hourFull}
				integer
				xHeading="Hour (UTC)"
				series={[{ name: 'Failures', slot: 's1', values: ops.hours.map((h) => h.failures) }]}
				summary="Column chart of failed attempts per hour over the last 48 hours."
				short
			/>
		</section>
		<section class="card" aria-labelledby="hot-h">
			<div class="card-bar">
				<h2 id="hot-h" class="h3">Hot tier and safety copies</h2>
			</div>
			<div class="pad-box">
				{#if st}
					<dl class="kv">
						<dt>Pinned (safety copies)</dt>
						<dd>{bytes(st.hot.pinned)}</dd>
						<dt>Evictable (cache)</dt>
						<dd>{bytes(st.hot.evictable)}</dd>
						<dt>Cache cap</dt>
						<dd>{bytes(st.hot.cap)} · low watermark {bytes(st.hot.lowWatermark)}</dd>
					</dl>
					<Meter
						value={st.hot.evictable}
						max={st.hot.cap}
						mark={st.hot.lowWatermark}
						label="Evictable cache against the cap"
						valueText="{bytes(st.hot.evictable)} of {bytes(st.hot.cap)}"
					/>
				{/if}
				<dl class="kv">
					<dt>Not yet released</dt>
					<dd>{bytes(ops.unreleasedBytes)} in {int(ops.unreleasedExtents)} extents</dd>
				</dl>
			</div>
		</section>
	</div>

	<section class="card" aria-labelledby="al-h">
		<div class="card-bar">
			<h2 id="al-h" class="h3">Active alerts</h2>
			<a class="asof" href={resolve('/alerts')}>All alerts<Icon name="arrow-right" /></a>
		</div>
		{#if data.alerts.data && data.alerts.data.length > 0}
			<TableRegion label="Active alerts">
				<table class="tbl">
					<thead>
						<tr>
							<th scope="col">Severity</th><th scope="col">Alert</th><th scope="col">Since</th><th
								scope="col"
							>
								Acknowledged
							</th>
						</tr>
					</thead>
					<tbody>
						{#each data.alerts.data as a (a.key)}
							<tr>
								<td>
									<Badge
										tone={a.severity === 'page' ? 'critical' : 'warning'}
										word={a.severity === 'page' ? 'Page' : 'Info'}
									/>
								</td>
								<th scope="row">{a.title}</th>
								<td class="nowrap">{a.activeSince ? dateTimeUtc(a.activeSince) : '–'}</td>
								<td class="nowrap">
									{a.ack ? (a.ack.byYou ? 'Yes, by you' : 'Yes') : a.ackKnown ? 'No' : 'Unknown'}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</TableRegion>
		{:else if data.alerts.data}
			<p class="empty"><Badge tone="good" word="No active alerts" /></p>
		{:else}
			<p class="empty">Alerts are not available{data.alerts.ok ? '' : `: ${data.alerts.error}`}.</p>
		{/if}
	</section>
{/if}
