// Shapes of the storage service's admin read endpoints, as defined in the
// service repository (the change that adds usage counters and the dashboard
// read routes). Field names and meanings follow the Rust types there:
// `UsageCounters`, `UsageHour`, `UsageRecount`, `RecountState`,
// `BucketUsage`, and the JSON the `ops_snapshot`, `usage_buckets`, `cost` and
// `status` handlers build. Times are Unix milliseconds unless named `_s`.
//
// Every parser here is defensive: the dashboard shows what it can read and
// marks the rest as missing. It never passes an upstream body to the browser
// unparsed.

/** `GET /_admin/ops-snapshot` → `counters` (row 1 of `usage_global`). */
export interface UsageCounters {
	seeded: boolean;
	extents_unreleased: number;
	unreleased_bytes: number;
	extents_released: number;
	released_bytes: number;
	extents_deleted: number;
	outbox_post: number;
	outbox_verify: number;
	outbox_release: number;
	outbox_done: number;
	outbox_cancelled: number;
	outbox_dead: number;
	posts_total: number;
	verifies_total: number;
	releases_total: number;
	dead_total: number;
	failures_total: number;
	/** The hour still being counted. */
	current: UsageHour;
}

/** Events of one hour; `hour` = `UnixMs / 3_600_000`. */
export interface UsageHour {
	hour: number;
	posts: number;
	verifies: number;
	releases: number;
	dead: number;
	failures: number;
}

export interface UsageRecount {
	started_at: number;
	finished_at: number;
	rows: number;
	adopted: boolean;
	drift: number;
	detail: string | null;
}

export interface RecountState {
	running: boolean;
	started_at: number;
	rows_seen: number;
	/** `extents`, `outbox`, `generations` or `finish`. */
	table: string;
	adopt: boolean;
}

/** `GET /_admin/ops-snapshot[?hours=N]`. */
export interface OpsSnapshot {
	now: number;
	/** While `false` the figures are not maintained. */
	seeded: boolean;
	counters: UsageCounters;
	live_objects: number;
	live_bytes: number;
	buckets_counted: number;
	/** How long the earliest row of a stage has been due: 0 when not due yet, null when empty. */
	oldest_due_ms: { post: number | null; verify: number | null; release: number | null };
	/** Completed hours that had an event, newest first. */
	hours: UsageHour[];
	recount: RecountState;
	last_recount: UsageRecount | null;
}

/** One row of `GET /_admin/usage/buckets`. */
export interface BucketUsage {
	bucket_id: string;
	name: string;
	live_objects: number;
	live_bytes: number;
}

export interface BucketsPage {
	seeded: boolean;
	buckets: BucketUsage[];
	next_after: string | null;
}

/** One provider row of `GET /_admin/status` (identity is id and backbone only). */
export interface ProviderStatus {
	id: string;
	backbone: string;
	priority: number;
	enabled: boolean;
	release: boolean;
	max_conns: number;
	held: number;
	holders: number;
	failures: number;
	cooling: boolean;
	cooldown_until: number;
	healthy: boolean;
	reason: string | null;
}

/** The parts of `GET /_admin/status` the dashboard reads. */
export interface ServiceStatus {
	environment: string;
	maintenance: string;
	usage_counters: string;
	gc_mode: string;
	required_backbones: number | null;
	config_warnings: string[];
	last_dispatch_at: number | null;
	hot: {
		pinned_bytes: number;
		evictable_bytes: number;
		cap_bytes: number;
		low_watermark_bytes: number;
	};
	providers: ProviderStatus[];
}

/**
 * `GET /_admin/cost`: the cost meter's report, served as written. The service
 * does not define its shape beyond "JSON"; this is the shape the dashboard
 * reads (version 1, documented in the README). Every field is optional so a
 * partial report still shows what it has.
 */
export interface CostReport {
	generated_at: string | null;
	day: string | null;
	month_to_date_usd: number | null;
	yesterday_usd: number | null;
	run_rate_month_usd: number | null;
	projected_month_usd: number | null;
	list_month_to_date_usd: number | null;
	tb_ingested_month_to_date: number | null;
	usd_per_tb_ingested: number | null;
	usd_per_1000_extents: number | null;
	daily: CostDay[];
	lines: CostLine[];
}

export interface CostDay {
	date: string;
	usd: number;
	by_product: Partial<Record<CostProduct, number>>;
}

export const COST_PRODUCTS = ['workers', 'r2', 'd1', 'queues', 'other'] as const;
export type CostProduct = (typeof COST_PRODUCTS)[number];

export interface CostLine {
	name: string;
	usd: number | null;
	share: number | null;
}

/** One alert of the alert lane's state (its `alerts` table). */
export interface AlertRow {
	key: string;
	source: string;
	/** `page` (emailed) or `info` (digest only). */
	severity: string;
	title: string;
	detail: string;
	active: boolean;
	active_since: number | null;
	last_seen_at: number;
	resolved_at: number | null;
}

// ---------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------

export class ContractError extends Error {
	constructor(what: string) {
		super(`unexpected response shape: ${what}`);
		this.name = 'ContractError';
	}
}

type Obj = Record<string, unknown>;

function obj(v: unknown, what: string): Obj {
	if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new ContractError(what);
	return v as Obj;
}

function num(o: Obj, k: string, what: string): number {
	const v = o[k];
	if (typeof v !== 'number' || !Number.isFinite(v)) throw new ContractError(`${what}.${k}`);
	return v;
}

function numOr(o: Obj, k: string, fallback: number): number {
	const v = o[k];
	return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function optNum(o: Obj, k: string): number | null {
	const v = o[k];
	return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function bool(o: Obj, k: string, what: string): boolean {
	const v = o[k];
	if (typeof v !== 'boolean') throw new ContractError(`${what}.${k}`);
	return v;
}

function str(o: Obj, k: string, what: string): string {
	const v = o[k];
	if (typeof v !== 'string') throw new ContractError(`${what}.${k}`);
	return v;
}

function optStr(o: Obj, k: string): string | null {
	const v = o[k];
	return typeof v === 'string' ? v : null;
}

function arr(o: Obj, k: string, what: string): unknown[] {
	const v = o[k];
	if (!Array.isArray(v)) throw new ContractError(`${what}.${k}`);
	return v;
}

function parseHour(v: unknown, what: string): UsageHour {
	const o = obj(v, what);
	return {
		hour: num(o, 'hour', what),
		posts: num(o, 'posts', what),
		verifies: num(o, 'verifies', what),
		releases: num(o, 'releases', what),
		dead: num(o, 'dead', what),
		failures: num(o, 'failures', what)
	};
}

const COUNTER_FIELDS = [
	'extents_unreleased',
	'unreleased_bytes',
	'extents_released',
	'released_bytes',
	'extents_deleted',
	'outbox_post',
	'outbox_verify',
	'outbox_release',
	'outbox_done',
	'outbox_cancelled',
	'outbox_dead',
	'posts_total',
	'verifies_total',
	'releases_total',
	'dead_total',
	'failures_total'
] as const;

function parseCounters(v: unknown): UsageCounters {
	const o = obj(v, 'counters');
	const out = {
		seeded: bool(o, 'seeded', 'counters'),
		current: parseHour(o.current, 'counters.current')
	} as UsageCounters;
	for (const k of COUNTER_FIELDS) out[k] = num(o, k, 'counters');
	return out;
}

function parseRecount(v: unknown): UsageRecount | null {
	if (v === null || v === undefined) return null;
	const o = obj(v, 'last_recount');
	return {
		started_at: num(o, 'started_at', 'last_recount'),
		finished_at: num(o, 'finished_at', 'last_recount'),
		rows: num(o, 'rows', 'last_recount'),
		adopted: bool(o, 'adopted', 'last_recount'),
		drift: num(o, 'drift', 'last_recount'),
		detail: optStr(o, 'detail')
	};
}

function dueAge(o: Obj, k: string): number | null {
	if (!(k in o)) throw new ContractError(`oldest_due_ms.${k}`);
	const v = o[k];
	if (v === null) return null;
	if (typeof v !== 'number' || !Number.isFinite(v)) throw new ContractError(`oldest_due_ms.${k}`);
	return v;
}

export function parseOpsSnapshot(v: unknown): OpsSnapshot {
	const o = obj(v, 'ops-snapshot');
	const due = obj(o.oldest_due_ms, 'oldest_due_ms');
	const rc = obj(o.recount, 'recount');
	return {
		now: num(o, 'now', 'ops-snapshot'),
		seeded: bool(o, 'seeded', 'ops-snapshot'),
		counters: parseCounters(o.counters),
		live_objects: num(o, 'live_objects', 'ops-snapshot'),
		live_bytes: num(o, 'live_bytes', 'ops-snapshot'),
		buckets_counted: num(o, 'buckets_counted', 'ops-snapshot'),
		oldest_due_ms: {
			post: dueAge(due, 'post'),
			verify: dueAge(due, 'verify'),
			release: dueAge(due, 'release')
		},
		hours: arr(o, 'hours', 'ops-snapshot').map((h, i) => parseHour(h, `hours[${i}]`)),
		recount: {
			running: bool(rc, 'running', 'recount'),
			started_at: numOr(rc, 'started_at', 0),
			rows_seen: numOr(rc, 'rows_seen', 0),
			table: optStr(rc, 'table') ?? '',
			adopt: rc.adopt === true
		},
		last_recount: parseRecount(o.last_recount)
	};
}

export function parseBucketsPage(v: unknown): BucketsPage {
	const o = obj(v, 'usage/buckets');
	if (!('next_after' in o)) throw new ContractError('usage/buckets.next_after');
	const next = o.next_after;
	if (next !== null && typeof next !== 'string') {
		throw new ContractError('usage/buckets.next_after');
	}
	return {
		seeded: bool(o, 'seeded', 'usage/buckets'),
		buckets: arr(o, 'buckets', 'usage/buckets').map((b, i) => {
			const r = obj(b, `buckets[${i}]`);
			return {
				bucket_id: str(r, 'bucket_id', `buckets[${i}]`),
				name: str(r, 'name', `buckets[${i}]`),
				live_objects: num(r, 'live_objects', `buckets[${i}]`),
				live_bytes: num(r, 'live_bytes', `buckets[${i}]`)
			};
		}),
		next_after: typeof next === 'string' ? next : null
	};
}

export function parseStatus(v: unknown): ServiceStatus {
	const o = obj(v, 'status');
	const hot = obj(o.hot, 'status.hot');
	const warnings = arr(o, 'config_warnings', 'status');
	if (!warnings.every((w) => typeof w === 'string'))
		throw new ContractError('status.config_warnings');
	const dispatch = o.last_dispatch_at;
	if (
		dispatch !== null &&
		dispatch !== undefined &&
		(typeof dispatch !== 'number' || !Number.isFinite(dispatch))
	) {
		throw new ContractError('status.last_dispatch_at');
	}
	return {
		environment: str(o, 'environment', 'status'),
		maintenance: str(o, 'maintenance', 'status'),
		usage_counters: str(o, 'usage_counters', 'status'),
		gc_mode: str(o, 'gc_mode', 'status'),
		required_backbones: optNum(o, 'required_backbones'),
		config_warnings: warnings as string[],
		last_dispatch_at: typeof dispatch === 'number' ? dispatch : null,
		hot: {
			pinned_bytes: num(hot, 'pinned_bytes', 'status.hot'),
			evictable_bytes: num(hot, 'evictable_bytes', 'status.hot'),
			cap_bytes: num(hot, 'cap_bytes', 'status.hot'),
			low_watermark_bytes: num(hot, 'low_watermark_bytes', 'status.hot')
		},
		providers: arr(o, 'providers', 'status').map((p, i) => {
			const w = `providers[${i}]`;
			const r = obj(p, w);
			const reason = r.reason;
			if (reason !== null && reason !== undefined && typeof reason !== 'string')
				throw new ContractError(`${w}.reason`);
			return {
				id: str(r, 'id', w),
				backbone: str(r, 'backbone', w),
				priority: num(r, 'priority', w),
				enabled: bool(r, 'enabled', w),
				release: bool(r, 'release', w),
				max_conns: num(r, 'max_conns', w),
				held: num(r, 'held', w),
				holders: num(r, 'holders', w),
				failures: num(r, 'failures', w),
				cooling: bool(r, 'cooling', w),
				cooldown_until: num(r, 'cooldown_until', w),
				healthy: bool(r, 'healthy', w),
				reason: typeof reason === 'string' ? reason : null
			};
		})
	};
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseCostReport(v: unknown): CostReport {
	const o = obj(v, 'cost');
	const daily: CostDay[] = [];
	for (const d of Array.isArray(o.daily) ? o.daily : []) {
		if (d === null || typeof d !== 'object' || Array.isArray(d)) continue;
		const r = d as Obj;
		const date = optStr(r, 'date');
		const usd = optNum(r, 'usd');
		if (!date || !DATE_RE.test(date) || usd === null) continue;
		const by: Partial<Record<CostProduct, number>> = {};
		const bp = r.by_product;
		if (bp && typeof bp === 'object' && !Array.isArray(bp)) {
			for (const p of COST_PRODUCTS) {
				const n = optNum(bp as Obj, p);
				if (n !== null) by[p] = n;
			}
		}
		daily.push({ date, usd, by_product: by });
	}
	daily.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
	const lines: CostLine[] = [];
	for (const l of Array.isArray(o.lines) ? o.lines : []) {
		if (l === null || typeof l !== 'object' || Array.isArray(l)) continue;
		const name = optStr(l as Obj, 'name');
		if (!name) continue;
		lines.push({ name, usd: optNum(l as Obj, 'usd'), share: optNum(l as Obj, 'share') });
	}
	return {
		generated_at: optStr(o, 'generated_at'),
		day: optStr(o, 'day'),
		month_to_date_usd: optNum(o, 'month_to_date_usd'),
		yesterday_usd: optNum(o, 'yesterday_usd'),
		run_rate_month_usd: optNum(o, 'run_rate_month_usd'),
		projected_month_usd: optNum(o, 'projected_month_usd'),
		list_month_to_date_usd: optNum(o, 'list_month_to_date_usd'),
		tb_ingested_month_to_date: optNum(o, 'tb_ingested_month_to_date'),
		usd_per_tb_ingested: optNum(o, 'usd_per_tb_ingested'),
		usd_per_1000_extents: optNum(o, 'usd_per_1000_extents'),
		daily: daily.slice(-62),
		lines: lines.slice(0, 10)
	};
}
