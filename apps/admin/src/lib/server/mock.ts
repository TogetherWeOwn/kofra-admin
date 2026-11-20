// Sample data in the exact shapes of the service's read endpoints, so every
// page works before those endpoints are deployed. Figures move with the
// clock (a steady pipeline with a daily rhythm), so polling visibly updates.
// Nothing here is real; the layout says so on every page.

import type {
	AlertRow,
	BucketsPage,
	CostReport,
	OpsSnapshot,
	ServiceStatus,
	UsageHour
} from './contract.js';
import { parseBucketsPage, parseCostReport, parseOpsSnapshot, parseStatus } from './contract.js';
import type { OpsSource } from './source.js';

const HOUR = 3_600_000;
const GIB = 1024 ** 3;
const TIB = 1024 ** 4;

/** Deterministic noise in [0, 1) for an integer seed. */
function noise(seed: number): number {
	let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
	x ^= x >>> 13;
	x = Math.imul(x, 0xc2b2ae35);
	x ^= x >>> 16;
	return (x >>> 0) / 2 ** 32;
}

/** Posts in one hour: busier in the European day, quieter at night. */
function postsIn(hour: number): number {
	const h = ((hour % 24) + 24) % 24;
	const day = h >= 7 && h <= 22 ? 1 : 0.55;
	return Math.round(1500 * day + noise(hour) * 420);
}

function hourOf(hour: number, fraction = 1): UsageHour {
	const posts = Math.round(postsIn(hour) * fraction);
	const failures = Math.round((noise(hour * 7 + 1) < 0.12 ? 18 : 2) * noise(hour * 3) * fraction);
	return {
		hour,
		posts,
		verifies: Math.round(posts * (0.96 + noise(hour * 5) * 0.06)),
		releases: Math.round(posts * (0.9 + noise(hour * 11) * 0.08)),
		dead: noise(hour * 13) < 0.04 ? 1 : 0,
		failures
	};
}

/** Running total of an hourly figure since a fixed origin, to `now`. */
function total(now: number, pick: (h: UsageHour) => number): number {
	const origin = Math.floor(Date.UTC(2026, 10, 1) / HOUR);
	const cur = Math.floor(now / HOUR);
	let sum = 0;
	for (let h = origin; h < cur; h++) sum += pick(hourOf(h));
	return sum + pick(hourOf(cur, (now % HOUR) / HOUR));
}

export function mockOpsSnapshot(now: number, hours: number): OpsSnapshot {
	const cur = Math.floor(now / HOUR);
	const posts = total(now, (h) => h.posts);
	const verifies = total(now, (h) => h.verifies);
	const releases = total(now, (h) => h.releases);
	const dead = total(now, (h) => h.dead);
	const failures = total(now, (h) => h.failures);
	const minute = Math.floor(now / 60_000);
	const backlogPost = 180 + Math.round(noise(minute) * 260);
	const backlogVerify = 2400 + Math.round(noise(minute + 1) * 900);
	const backlogRelease = 310 + Math.round(noise(minute + 2) * 140);
	const extentBytes = 16 * 1024 * 1024;
	const released = releases;
	// Smooth, so extents created (unreleased + released + deleted) only grows.
	const unreleased = 4200 + Math.round(200 * Math.sin(now / (3 * HOUR)));
	const liveBytes = Math.round(4.62 * TIB + ((now % (30 * 86_400_000)) / 86_400_000) * 0.04 * TIB);
	const snapshot = {
		now,
		seeded: true,
		counters: {
			seeded: true,
			extents_unreleased: unreleased,
			unreleased_bytes: unreleased * extentBytes,
			extents_released: released,
			released_bytes: released * extentBytes,
			extents_deleted: 4210,
			outbox_post: backlogPost,
			outbox_verify: backlogVerify,
			outbox_release: backlogRelease,
			outbox_done: released,
			outbox_cancelled: 312,
			outbox_dead: 3,
			posts_total: posts,
			verifies_total: verifies,
			releases_total: releases,
			dead_total: dead,
			failures_total: failures,
			current: hourOf(cur, (now % HOUR) / HOUR)
		},
		live_objects: 391_204 + Math.floor((now % 86_400_000) / 4000),
		live_bytes: liveBytes,
		buckets_counted: 7,
		oldest_due_ms: {
			post: 4 * 60_000 + Math.round(noise(minute + 3) * 9 * 60_000),
			verify: 13 * HOUR + Math.round(noise(minute + 4) * 10 * 60_000),
			release: 22 * 60_000 + Math.round(noise(minute + 5) * 10 * 60_000)
		},
		hours: Array.from({ length: Math.min(hours, 168) }, (_, i) => hourOf(cur - 1 - i)),
		recount: {
			running: false,
			started_at: now - 2 * 86_400_000,
			rows_seen: 0,
			table: 'finish',
			adopt: false
		},
		last_recount: {
			started_at: now - 2 * 86_400_000,
			finished_at: now - 2 * 86_400_000 + 41 * 60_000,
			rows: 1_284_311,
			adopted: false,
			drift: 0,
			detail: null
		}
	};
	// Through the parser, so the sample can never drift from the contract.
	return parseOpsSnapshot(snapshot);
}

export function mockStatus(now: number): ServiceStatus {
	const minute = Math.floor(now / 60_000);
	const cooling = noise(Math.floor(minute / 20)) < 0.35;
	return parseStatus({
		environment: 'prod',
		maintenance: 'off',
		usage_counters: 'on',
		gc_mode: 'off',
		required_backbones: 1,
		config_warnings: [],
		last_dispatch_at: now - (now % 60_000),
		hot: {
			pinned_bytes: 41.5 * GIB,
			evictable_bytes: 63.2 * GIB,
			cap_bytes: 100 * GIB,
			low_watermark_bytes: 90 * GIB
		},
		providers: [
			{
				id: 'p1',
				backbone: 'backbone-a',
				priority: 0,
				enabled: true,
				release: true,
				max_conns: 50,
				held: 38 + (minute % 9),
				holders: 6,
				failures: 0,
				cooling: false,
				cooldown_until: 0,
				healthy: true,
				reason: null
			},
			{
				id: 'p2',
				backbone: 'backbone-b',
				priority: 1,
				enabled: true,
				release: true,
				max_conns: 30,
				held: cooling ? 0 : 12,
				holders: cooling ? 0 : 3,
				failures: cooling ? 4 : 0,
				cooling,
				cooldown_until: cooling ? now + 9 * 60_000 : 0,
				healthy: !cooling,
				reason: cooling ? 'timeout' : null
			},
			{
				id: 'p3',
				backbone: 'backbone-c',
				priority: 2,
				enabled: true,
				release: false,
				max_conns: 20,
				held: 4,
				holders: 1,
				failures: 0,
				cooling: false,
				cooldown_until: 0,
				healthy: true,
				reason: null
			},
			{
				id: 'p4',
				backbone: 'backbone-b',
				priority: 3,
				enabled: false,
				release: false,
				max_conns: 10,
				held: 0,
				holders: 0,
				failures: 0,
				cooling: false,
				cooldown_until: 0,
				healthy: true,
				reason: null
			}
		]
	});
}

const BUCKETS: [string, number, number][] = [
	['drive-archive', 2.31 * TIB, 188_420],
	['photos', 1.12 * TIB, 141_007],
	['music-library', 640 * GIB, 52_310],
	['restic-home', 412 * GIB, 8_114],
	['documents', 18.4 * GIB, 1_240],
	['scratch', 2.1 * GIB, 113],
	['drill', 0.3 * GIB, 0]
];

export function mockBuckets(now: number, after: string, limit: number): BucketsPage {
	// Scaled so the buckets add up to the snapshot's total.
	const snap = mockOpsSnapshot(now, 0);
	const sumBytes = BUCKETS.reduce((s, b) => s + b[1], 0);
	const sumObjects = BUCKETS.reduce((s, b) => s + b[2], 0);
	const rows = BUCKETS.map(([name, bytes, objects], i) => ({
		bucket_id: `b${i}${'0f1e2d3c4b5a6978'.slice(0, 15)}`,
		name,
		live_objects: Math.round((objects * snap.live_objects) / sumObjects),
		live_bytes: Math.round((bytes * snap.live_bytes) / sumBytes)
	})).sort((a, b) => (a.bucket_id < b.bucket_id ? -1 : 1));
	const page = rows.filter((r) => r.bucket_id > after).slice(0, limit);
	const next = page.length === limit ? (page.at(-1)?.bucket_id ?? null) : null;
	return parseBucketsPage({ seeded: true, buckets: page, next_after: next });
}

export function mockCost(now: number): CostReport {
	const today = new Date(now);
	const y = today.getUTCFullYear();
	const m = today.getUTCMonth();
	const dayOfMonth = today.getUTCDate();
	const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
	const daily = [];
	let mtd = 0;
	for (let d = 1; d < dayOfMonth; d++) {
		const seed = y * 400 + m * 32 + d;
		const busy = d >= 13 ? 1 : 0.15;
		const by = {
			workers: +(0.3 + busy * (3.1 + noise(seed) * 1.4)).toFixed(2),
			r2: +(0.2 + busy * (1.1 + noise(seed + 1) * 0.5) + d * 0.04).toFixed(2),
			d1: +(0.05 + busy * (0.6 + noise(seed + 2) * 0.4)).toFixed(2),
			queues: +(0.02 + busy * (0.7 + noise(seed + 3) * 0.3)).toFixed(2),
			other: +(0.01 + noise(seed + 4) * 0.05).toFixed(2)
		};
		const usd = +Object.values(by)
			.reduce((s, v) => s + v, 0)
			.toFixed(2);
		mtd += usd;
		daily.push({
			date: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
			usd,
			by_product: by
		});
	}
	const yesterday = daily.at(-1)?.usd ?? 0;
	const tb = 3.424;
	return parseCostReport({
		generated_at: new Date(Date.UTC(y, m, dayOfMonth, 0, 41)).toISOString(),
		day: daily.at(-1)?.date ?? null,
		month_to_date_usd: +mtd.toFixed(2),
		yesterday_usd: yesterday,
		run_rate_month_usd: +(mtd + yesterday * (daysInMonth - daily.length)).toFixed(2),
		projected_month_usd: +(mtd + 1.1 * (daysInMonth - daily.length)).toFixed(2),
		list_month_to_date_usd: +(mtd * 2.7).toFixed(2),
		tb_ingested_month_to_date: tb,
		usd_per_tb_ingested: +(mtd / tb).toFixed(2),
		usd_per_1000_extents: 0.05,
		daily,
		lines: [
			{ name: 'workers_cpu_ms', usd: 15.13, share: 0.92 },
			{ name: 'r2_storage_std_gbmo', usd: 11.1, share: 0.89 },
			{ name: 'queues_ops', usd: 5.27, share: 0.97 },
			{ name: 'd1_rows_written', usd: 3.99, share: 0.54 },
			{ name: 'r2_class_a_std', usd: 1.43, share: 0.88 }
		]
	});
}

/** Alerts as the alert lane's checks raise them. */
export function mockAlerts(now: number): AlertRow[] {
	const minute = Math.floor(now / 60_000);
	const cooling = noise(Math.floor(minute / 20)) < 0.35;
	// Stable start times (an acknowledgement is keyed by the run's start).
	// Run starts move once a week, so a sample acknowledgement holds for days.
	const WEEK = 7 * 86_400_000;
	const anchor = now - (now % WEEK) + 86_400_000;
	const since = (ms: number) => (anchor <= now ? anchor : anchor - WEEK) - ms;
	const seen = now - (now % 60_000);
	const rows: AlertRow[] = [
		{
			key: 'cron:verify-backlog',
			source: 'cron',
			severity: 'page',
			title: 'Verify backlog older than 12 h',
			detail: 'The oldest due verify row has waited 13 h 05 min (threshold 12 h).',
			active: true,
			active_since: since(65 * 60_000),
			last_seen_at: seen,
			resolved_at: null
		},
		{
			key: 'cron:dead-rows',
			source: 'cron',
			severity: 'page',
			title: '3 dead outbox rows',
			detail: 'Rows that ran out of attempts. Each needs a look before it is re-driven.',
			active: true,
			active_since: since(5 * HOUR),
			last_seen_at: seen,
			resolved_at: null
		},
		{
			key: 'host:cost-jump',
			source: 'host',
			severity: 'info',
			title: 'Daily cost rose 58 % (list price)',
			detail:
				'Yesterday $13.91 against $8.80 the day before. Migration ingest explains most of it.',
			active: true,
			active_since: since(9 * HOUR),
			last_seen_at: since(9 * HOUR),
			resolved_at: null
		},
		{
			key: 'cron:export-age',
			source: 'cron',
			severity: 'page',
			title: 'Catalogue export older than 26 h',
			detail: 'The nightly export ran again at 03:12 UTC.',
			active: false,
			active_since: null,
			last_seen_at: since(20 * HOUR),
			resolved_at: since(19 * HOUR)
		}
	];
	if (cooling) {
		rows.splice(1, 0, {
			key: 'cron:provider-cooling:p2',
			source: 'cron',
			severity: 'page',
			title: 'Provider p2 cooling for more than 15 min',
			detail: 'Four connection timeouts in a row; new sessions wait for the cool-down.',
			active: true,
			active_since: Math.floor(minute / 20) * 20 * 60_000,
			last_seen_at: seen,
			resolved_at: null
		});
	}
	return rows;
}

export function createMockSource(clock: () => number = Date.now): OpsSource {
	return {
		kind: 'mock',
		opsSnapshot: async (hours) => mockOpsSnapshot(clock(), hours),
		status: async () => mockStatus(clock()),
		buckets: async (after, limit) => mockBuckets(clock(), after, limit),
		cost: async () => mockCost(clock())
	};
}
