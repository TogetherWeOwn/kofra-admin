// Per-isolate wiring: which data source, the alert stores, the Access check,
// and a small cache so a 10-second poll never reads the service more often
// than its refresh class allows.

import { createAccessVerifier, parseEmails, type AccessVerifier } from './access.js';
import {
	createD1AckStore,
	createD1AlertsSource,
	createMemoryAckStore,
	createUnavailableAckStore,
	type AckStore,
	type AlertsSource,
	type SqlDb
} from './alerts.js';
import { createMockSource, mockAlerts } from './mock.js';
import { createLiveSource, UpstreamError, type Fetcher, type OpsSource } from './source.js';
import { ContractError } from './contract.js';
import type { Section } from '#lib/view.js';

/** Bindings and settings. Secrets are read here and never sent to a page. */
export interface AdminEnv {
	/** `mock` (default) or `live`. */
	DATA_SOURCE?: string;
	ACCESS_TEAM_DOMAIN?: string;
	ACCESS_AUD?: string;
	/** Secret: comma-separated owner emails. */
	ALLOWED_EMAILS?: string;
	/** `local` skips the Access check, honoured only for requests to a loopback host. */
	DEV_AUTH?: string;
	/** Service binding to the storage service (live mode). */
	STORAGE?: Fetcher;
	/** The service's `ADMIN_HOST` (live mode). */
	STORAGE_ADMIN_HOST?: string;
	/** Secret: the service's `ADMIN_READ_TOKEN` (live mode). */
	ADMIN_READ_TOKEN?: string;
	/** The alert lane's database, read only (live mode). */
	ALERTS_DB?: SqlDb;
	/** The dashboard's own operator database: acknowledgements and audit. */
	OPS_DB?: SqlDb;
}

export interface AdminContext {
	mode: 'mock' | 'live';
	source: OpsSource;
	alerts: AlertsSource;
	acks: AckStore;
	verifyAccess: AccessVerifier;
	devAuth: boolean;
}

/** A source that refuses every read: live mode without its configuration. */
function unconfigured(what: string): OpsSource {
	const fail = async (): Promise<never> => {
		throw new UpstreamError(what, null, 'not-configured');
	};
	return { kind: 'live', opsSnapshot: fail, status: fail, buckets: fail, cost: fail };
}

const contexts = new WeakMap<object, AdminContext>();

export function contextFor(env: AdminEnv): AdminContext {
	const hit = contexts.get(env);
	if (hit) return hit;
	const mode = env.DATA_SOURCE === 'live' ? 'live' : 'mock';
	let source: OpsSource;
	let alerts: AlertsSource;
	if (mode === 'live') {
		try {
			if (!env.STORAGE) throw new Error('no STORAGE binding');
			source = createLiveSource({
				fetcher: env.STORAGE,
				adminHost: env.STORAGE_ADMIN_HOST ?? '',
				readToken: env.ADMIN_READ_TOKEN ?? ''
			});
		} catch {
			source = unconfigured('storage');
		}
		alerts = env.ALERTS_DB
			? createD1AlertsSource(env.ALERTS_DB)
			: {
					kind: 'live',
					list: async () => {
						throw new UpstreamError('alerts', null, 'not-configured');
					}
				};
	} else {
		source = createMockSource();
		alerts = {
			kind: 'mock',
			// The same history window the live reader applies.
			list: async (now, sinceMs) =>
				mockAlerts(now).filter((a) => a.active || (a.resolved_at ?? 0) >= now - sinceMs)
		};
	}
	const ctx: AdminContext = {
		mode,
		source,
		alerts,
		acks: env.OPS_DB
			? createD1AckStore(env.OPS_DB)
			: mode === 'mock'
				? createMemoryAckStore()
				: createUnavailableAckStore(),
		verifyAccess: createAccessVerifier({
			teamDomain: env.ACCESS_TEAM_DOMAIN,
			aud: env.ACCESS_AUD,
			allowedEmails: parseEmails(env.ALLOWED_EMAILS)
		}),
		devAuth: env.DEV_AUTH === 'local'
	};
	contexts.set(env, ctx);
	return ctx;
}

// ---------------------------------------------------------------------------
// Cache with last-good values
// ---------------------------------------------------------------------------

interface Entry {
	at: number;
	value: unknown;
}

const fresh = new Map<string, Entry>();
const lastGoodEntries = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

/** Refresh classes (design §3): seconds a value is served before it is read again. */
export const TTL = {
	snapshot: 10_000,
	status: 10_000,
	alerts: 10_000,
	buckets: 5 * 60_000,
	cost: 10 * 60_000
} as const;

/** Error text safe to show: a route and a code, never an upstream body. */
export function describe(e: unknown): string {
	if (e instanceof UpstreamError) return e.message;
	if (e instanceof ContractError) return e.message;
	return 'internal error';
}

export async function cached<T>(
	key: string,
	ttlMs: number,
	load: () => Promise<T>,
	now: () => number = Date.now
): Promise<Section<T>> {
	const hit = fresh.get(key);
	if (hit && now() - hit.at < ttlMs)
		return { ok: true, data: hit.value as T, asOf: hit.at, stale: false };
	let p = inflight.get(key) as Promise<T> | undefined;
	if (!p) {
		p = load();
		inflight.set(key, p);
		p.finally(() => inflight.delete(key)).catch(() => {});
	}
	try {
		const value = await p;
		const at = now();
		const entry = { at, value };
		fresh.set(key, entry);
		lastGoodEntries.set(key, entry);
		return { ok: true, data: value, asOf: at, stale: false };
	} catch (e) {
		const prev = lastGoodEntries.get(key);
		return {
			ok: false,
			error: describe(e),
			data: (prev?.value as T | undefined) ?? null,
			asOf: prev?.at ?? null,
			stale: true
		};
	}
}

/** The last value read without error for a key, and when. */
export function lastGood<T>(key: string): { at: number; value: T } | null {
	const e = lastGoodEntries.get(key);
	return e ? { at: e.at, value: e.value as T } : null;
}

/** Drops cached values (tests; after an action that changes a value). */
export function forget(prefix = ''): void {
	for (const k of [...fresh.keys()]) if (k.startsWith(prefix)) fresh.delete(k);
	if (!prefix) lastGoodEntries.clear();
}
