<script lang="ts">
	import { enhance } from '$app/forms';
	import { dateTimeUtc, duration } from '#lib/format.js';
	import AsOf from '#lib/components/AsOf.svelte';
	import Badge from '#lib/components/Badge.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import TableRegion from '#lib/components/TableRegion.svelte';

	let { data, form } = $props();
	const all = $derived(data.alerts.data ?? []);
	const active = $derived(all.filter((a) => a.active));
	const resolved = $derived(all.filter((a) => !a.active));
	const now = $derived(data.alerts.asOf ?? Date.now());
	let busy = $state<string | null>(null);
</script>

<svelte:head><title>Alerts · Kofra admin</title></svelte:head>

<div class="ph">
	<div>
		<h1>Alerts</h1>
		<p>
			The alert lane's state: what holds now, and what resolved in the last 7 days. Acknowledging
			stops nothing; it records who has seen it.
		</p>
	</div>
	<AsOf section={data.alerts} source="alert state" />
</div>

{#if form?.error}
	<p class="notice is-error" role="alert"><Icon name="triangle-alert" />{form.error}</p>
{:else if form?.done}
	<p class="notice" role="status"><Icon name="circle-check" />{form.done}</p>
{/if}

<section class="card" aria-labelledby="act-h">
	<div class="card-bar"><h2 id="act-h" class="h3">Active ({active.length})</h2></div>
	{#if data.alerts.data === null}
		<p class="empty">Alert state is not available.</p>
	{:else if active.length === 0}
		<p class="empty"><Badge tone="good" word="Nothing holds now" /></p>
	{:else}
		<ul>
			{#each active as a (`${a.key}@${a.activeSince}`)}
				<li class="alert-item" data-alert={a.key}>
					<div class="ph">
						<div>
							<h3 class="h3">{a.title}</h3>
							<p class="muted">{a.detail}</p>
						</div>
						<Badge
							tone={a.severity === 'page' ? 'critical' : 'warning'}
							word={a.severity === 'page' ? 'Page' : 'Info'}
						/>
					</div>
					<dl class="kv">
						<dt>Since</dt>
						<dd>
							{a.activeSince
								? `${dateTimeUtc(a.activeSince)} (${duration(now - a.activeSince)})`
								: '–'}
						</dd>
						<dt>Last seen</dt>
						<dd>{dateTimeUtc(a.lastSeenAt)}</dd>
						<dt>Rule</dt>
						<dd class="mono">{a.key}</dd>
						<dt>Acknowledged</dt>
						<dd>
							{a.ack
								? `${a.ack.byYou ? 'By you' : 'Yes'}, ${dateTimeUtc(a.ack.at)}${a.ack.note ? ` · ${a.ack.note}` : ''}`
								: a.ackKnown
									? 'No'
									: 'Unknown (acknowledgements could not be read)'}
						</dd>
					</dl>
					{#if !a.ack && a.ackKnown && a.activeSince !== null}
						<form
							method="POST"
							action="?/ack"
							class="ack-form"
							use:enhance={() => {
								busy = a.key;
								return async ({ update }) => {
									await update({ reset: true });
									busy = null;
								};
							}}
						>
							<input type="hidden" name="key" value={a.key} />
							<input type="hidden" name="since" value={a.activeSince} />
							<label class="field">
								<span>Note (optional)</span>
								<input name="note" maxlength="500" autocomplete="off" />
							</label>
							<button class="btn btn-primary" type="submit" disabled={busy === a.key}>
								<Icon name="check" />Acknowledge<span class="sr"> {a.title}</span>
							</button>
						</form>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>

<section class="card" aria-labelledby="res-h">
	<div class="card-bar">
		<h2 id="res-h" class="h3">Resolved, last 7 days ({resolved.length})</h2>
	</div>
	{#if resolved.length === 0}
		<p class="empty">None.</p>
	{:else}
		<TableRegion label="Resolved alerts">
			<table class="tbl">
				<thead>
					<tr>
						<th scope="col">Alert</th><th scope="col">Severity</th><th scope="col">Resolved</th><th
							scope="col"
						>
							Rule
						</th>
					</tr>
				</thead>
				<tbody>
					{#each resolved as a (a.key)}
						<tr>
							<th scope="row">{a.title}<span class="sub">{a.detail}</span></th>
							<td>{a.severity === 'page' ? 'Page' : 'Info'}</td>
							<td class="nowrap">
								<Badge tone="good" word={a.resolvedAt ? dateTimeUtc(a.resolvedAt) : 'Resolved'} />
							</td>
							<td class="mono">{a.key}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</TableRegion>
	{/if}
</section>
