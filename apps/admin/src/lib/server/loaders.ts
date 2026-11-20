// The reads behind each page, with their refresh classes. Every function
// returns a Section: data, when it was read, and whether it is stale.

import type { AdminContext } from './context.js';
import { cached, describe, lastGood, TTL } from './context.js';
import type { BucketUsage, CostReport, OpsSnapshot, ServiceStatus } from './contract.js';
import { alertItems, opsView, statusView } from './derive.js';
import { withAcks } from './alerts.js';
import type { AlertItem, BucketView, OpsView, Section, StatusView } from '#lib/view.js';

/** Hours of history the overview charts. */
export const CHART_HOURS = 48;
/** Resolved alerts shown for this long. */
export const RESOLVED_WINDOW_MS = 7 * 86_400_000;
/** Pages of 200 buckets read at most (2,000 buckets). */
export const MAX_BUCKET_PAGES = 10;

export function mapSection<A, B>(s: Section<A>, f: (a: A) => B): Section<B> {
	if (s.ok) return { ...s, data: f(s.data) };
	return { ...s, data: s.data === null ? null : f(s.data) };
}

export function rawSnapshot(ctx: AdminContext): Promise<Section<OpsSnapshot>> {
	return cached(`${ctx.mode}:snapshot:${CHART_HOURS}`, TTL.snapshot, () =>
		ctx.source.opsSnapshot(CHART_HOURS)
	);
}

export async function snapshotSection(ctx: AdminContext): Promise<Section<OpsView>> {
	return mapSection(await rawSnapshot(ctx), (s) => opsView(s, CHART_HOURS));
}

/**
 * `/_admin/status` counts tables until the usage counters are on, so in live
 * mode it is read only after a fresh snapshot says they are (no production
 * table scans from the dashboard).
 */
export async function statusSection(
	ctx: AdminContext,
	snap?: Section<OpsSnapshot>
): Promise<Section<StatusView>> {
	if (ctx.mode === 'live') {
		const s = snap ?? (await rawSnapshot(ctx));
		if (!s.ok || !s.data.seeded) {
			// Not read now; the last status read, if any, is shown as stale.
			const prev = lastGood<ServiceStatus>(`${ctx.mode}:status`);
			const now = Date.now();
			return {
				ok: false,
				error: s.ok
					? 'status: not read while the usage counters are off'
					: 'status: waits for the snapshot',
				data: prev ? statusView(prev.value, now) : null,
				asOf: prev?.at ?? null,
				stale: true
			};
		}
	}
	const sec = await cached(`${ctx.mode}:status`, TTL.status, () => ctx.source.status());
	const now = Date.now();
	return mapSection(sec, (st) => statusView(st, now));
}

export async function alertsSection(
	ctx: AdminContext,
	actor: string
): Promise<Section<AlertItem[]>> {
	const sec = await cached(`${ctx.mode}:alerts`, TTL.alerts, () =>
		ctx.alerts.list(Date.now(), RESOLVED_WINDOW_MS)
	);
	if (sec.data === null) return { ...sec, data: null } as Section<AlertItem[]>;
	try {
		const acks = await ctx.acks.list(sec.data.map((a) => a.key));
		return mapSection(sec, (rows) => alertItems(withAcks(rows, acks), actor));
	} catch (e) {
		// Alerts without their acknowledgements are still worth showing.
		const items = alertItems(withAcks(sec.data, []), actor, false);
		return {
			ok: false,
			error: `acknowledgements: ${describe(e)}`,
			data: items,
			asOf: sec.asOf,
			stale: true
		};
	}
}

export async function bucketsSection(
	ctx: AdminContext
): Promise<Section<{ seeded: boolean; buckets: BucketView[]; truncated: boolean }>> {
	const sec = await cached(`${ctx.mode}:buckets`, TTL.buckets, async () => {
		const all: BucketUsage[] = [];
		let after = '';
		let seeded = true;
		let truncated = false;
		for (let page = 0; page < MAX_BUCKET_PAGES; page++) {
			const p = await ctx.source.buckets(after, 200);
			seeded &&= p.seeded;
			all.push(...p.buckets);
			if (!p.next_after) break;
			after = p.next_after;
			if (page === MAX_BUCKET_PAGES - 1) truncated = true;
		}
		return { seeded, all, truncated };
	});
	return mapSection(sec, (r) => ({
		seeded: r.seeded,
		truncated: r.truncated,
		buckets: r.all
			.map((b) => ({ id: b.bucket_id, name: b.name, objects: b.live_objects, bytes: b.live_bytes }))
			.sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))
	}));
}

export function costSection(ctx: AdminContext): Promise<Section<CostReport | null>> {
	return cached(`${ctx.mode}:cost`, TTL.cost, () => ctx.source.cost());
}
