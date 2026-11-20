// Alerts: the alert lane keeps rules and firing state in its own database
// (one `alerts` row per key); the dashboard reads that state and never keeps
// a second copy. Acknowledgements and the audit trail are the dashboard's own
// rows, in its operator database.

import type { AlertRow } from './contract.js';

/** The subset of a D1 binding used here (a real binding satisfies it). */
export interface SqlDb {
	prepare(sql: string): SqlStatement;
	batch(statements: SqlStatement[]): Promise<unknown[]>;
}
export interface SqlStatement {
	bind(...values: (string | number | null)[]): SqlStatement;
	all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
	run(): Promise<unknown>;
}

export interface AlertsSource {
	kind: 'mock' | 'live';
	/** Active alerts and those resolved in the last `sinceMs`, at most 200. */
	list(now: number, sinceMs: number): Promise<AlertRow[]>;
}

/** Most rows one read returns; the alert table holds one row per key. */
export const ALERT_LIMIT = 200;

/** Reads the alert lane's `alerts` table: one indexed-size table, bounded read. */
export function createD1AlertsSource(db: SqlDb): AlertsSource {
	return {
		kind: 'live',
		async list(now, sinceMs) {
			const { results } = await db
				.prepare(
					'SELECT key, source, severity, title, detail, active, active_since, last_seen_at, resolved_at ' +
						'FROM alerts WHERE active = 1 OR resolved_at >= ?1 ' +
						'ORDER BY active DESC, last_seen_at DESC LIMIT ?2'
				)
				.bind(now - sinceMs, ALERT_LIMIT)
				.all<Record<string, unknown>>();
			return results.map(toAlert).filter((a): a is AlertRow => a !== null);
		}
	};
}

function toAlert(r: Record<string, unknown>): AlertRow | null {
	const s = (k: string) => (typeof r[k] === 'string' ? (r[k] as string) : null);
	const n = (k: string) =>
		typeof r[k] === 'number' && Number.isFinite(r[k]) ? (r[k] as number) : null;
	const key = s('key');
	const lastSeen = n('last_seen_at');
	if (!key || lastSeen === null) return null;
	return {
		key,
		source: s('source') ?? '',
		severity: s('severity') ?? 'info',
		title: s('title') ?? key,
		detail: s('detail') ?? '',
		active: r.active === 1 || r.active === true,
		active_since: n('active_since'),
		last_seen_at: lastSeen,
		resolved_at: n('resolved_at')
	};
}

// ---------------------------------------------------------------------------
// Acknowledgements and audit
// ---------------------------------------------------------------------------

export interface Ack {
	alert_key: string;
	/** The `active_since` of the run it acknowledges: a new run needs a new ack. */
	run_since: number;
	acked_at: number;
	acked_by: string;
	note: string;
}

export interface AckStore {
	list(keys: string[]): Promise<Ack[]>;
	/** Records an acknowledgement and its audit row together. False when one exists. */
	ack(a: Ack, audit: AuditContext): Promise<boolean>;
}

/** Who and which request, for the audit row. */
export interface AuditContext {
	requestId: string;
	/** The Access subject (stable user id), beside the email. */
	actorSub: string;
}

/** The operator database's tables. Applied once per isolate; additive only. */
export const OPS_SCHEMA = [
	`CREATE TABLE IF NOT EXISTS alert_ack (
		alert_key TEXT NOT NULL,
		run_since INTEGER NOT NULL,
		acked_at  INTEGER NOT NULL,
		acked_by  TEXT NOT NULL,
		note      TEXT NOT NULL,
		PRIMARY KEY (alert_key, run_since)
	) WITHOUT ROWID`,
	`CREATE TABLE IF NOT EXISTS admin_audit (
		id         INTEGER PRIMARY KEY,
		at         INTEGER NOT NULL,
		actor      TEXT NOT NULL,
		actor_sub  TEXT NOT NULL,
		action     TEXT NOT NULL,
		target     TEXT NOT NULL,
		result     TEXT NOT NULL,
		request_id TEXT NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS admin_audit_at ON admin_audit (at)`
];

export const NOTE_MAX = 500;
/** D1 allows at most 100 bound parameters in one statement. */
const IN_CHUNK = 100;
export const KEY_MAX = 200;

export function createD1AckStore(db: SqlDb): AckStore {
	let ready: Promise<void> | null = null;
	const ensure = () => {
		ready ??= db
			.batch(OPS_SCHEMA.map((sql) => db.prepare(sql)))
			.then(() => upgrade(db))
			.catch((e: unknown) => {
				ready = null;
				throw e;
			});
		return ready;
	};
	return {
		async list(keys) {
			if (keys.length === 0) return [];
			await ensure();
			const unique = [...new Set(keys)].slice(0, ALERT_LIMIT);
			const out: Ack[] = [];
			for (let i = 0; i < unique.length; i += IN_CHUNK) {
				const part = unique.slice(i, i + IN_CHUNK);
				const marks = part.map((_, j) => `?${j + 1}`).join(',');
				const { results } = await db
					.prepare(
						`SELECT alert_key, run_since, acked_at, acked_by, note FROM alert_ack WHERE alert_key IN (${marks})`
					)
					.bind(...part)
					.all<Ack>();
				out.push(...results);
			}
			return out;
		},
		async ack(a, audit) {
			await ensure();
			const target = `${a.alert_key}@${a.run_since}`;
			const res = (await db.batch([
				db
					.prepare(
						'INSERT INTO alert_ack (alert_key, run_since, acked_at, acked_by, note) VALUES (?1, ?2, ?3, ?4, ?5) ' +
							'ON CONFLICT (alert_key, run_since) DO NOTHING'
					)
					.bind(a.alert_key, a.run_since, a.acked_at, a.acked_by, a.note),
				db
					.prepare(
						'INSERT INTO admin_audit (at, actor, actor_sub, action, target, result, request_id) ' +
							"SELECT ?1, ?2, ?3, 'alert.ack', ?4, CASE WHEN changes() = 1 THEN 'ok' ELSE 'exists' END, ?5"
					)
					.bind(a.acked_at, a.acked_by, audit.actorSub, target, audit.requestId)
			])) as { meta?: { changes?: number } }[];
			return (res[0]?.meta?.changes ?? 0) === 1;
		}
	};
}

/** Additive upgrades of tables made by an earlier version (columns only ever added). */
async function upgrade(db: SqlDb): Promise<void> {
	const { results } = await db
		.prepare("SELECT name FROM pragma_table_info('admin_audit') WHERE name = 'actor_sub'")
		.all<{ name: string }>();
	if (results.length === 0) {
		await db.prepare("ALTER TABLE admin_audit ADD COLUMN actor_sub TEXT NOT NULL DEFAULT ''").run();
	}
}

/** For live mode without its operator database: every call fails, so nothing is acknowledged silently. */
export function createUnavailableAckStore(): AckStore {
	const fail = async (): Promise<never> => {
		throw new Error('operator database not bound');
	};
	return { list: fail, ack: fail };
}

/** In-memory store for sample-data runs only. Lost on restart; no audit row. */
export function createMemoryAckStore(): AckStore {
	const rows = new Map<string, Ack>();
	return {
		async list(keys) {
			const want = new Set(keys);
			return [...rows.values()].filter((r) => want.has(r.alert_key));
		},
		async ack(a) {
			const id = `${a.alert_key}\u0000${a.run_since}`;
			if (rows.has(id)) return false;
			rows.set(id, { ...a });
			return true;
		}
	};
}

export interface AlertView extends AlertRow {
	ack: Ack | null;
}

/** Joins alerts with the acknowledgement of their current run. */
export function withAcks(alerts: AlertRow[], acks: Ack[]): AlertView[] {
	const byRun = new Map(acks.map((a) => [`${a.alert_key}\u0000${a.run_since}`, a]));
	return alerts.map((a) => ({
		...a,
		ack:
			a.active && a.active_since !== null
				? (byRun.get(`${a.key}\u0000${a.active_since}`) ?? null)
				: null
	}));
}
