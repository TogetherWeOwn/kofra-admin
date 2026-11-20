// Where the dashboard's figures come from: the sample adapter, or the
// service's admin read endpoints (behind DATA_SOURCE=live).

import type { BucketsPage, CostReport, OpsSnapshot, ServiceStatus } from './contract.js';
import { parseBucketsPage, parseCostReport, parseOpsSnapshot, parseStatus } from './contract.js';

export interface OpsSource {
	kind: 'mock' | 'live';
	opsSnapshot(hours: number): Promise<OpsSnapshot>;
	/** Read only once the counters are on: before that it counts tables. */
	status(): Promise<ServiceStatus>;
	buckets(after: string, limit: number): Promise<BucketsPage>;
	/** `null` when no cost report has been written yet. */
	cost(): Promise<CostReport | null>;
}

export class UpstreamError extends Error {
	constructor(
		readonly route: string,
		readonly status: number | null,
		readonly code: string
	) {
		super(`${route}: ${status ?? 'no response'} ${code}`);
		this.name = 'UpstreamError';
	}
}

/** Something that can send a request: a service binding or `fetch`. */
export interface Fetcher {
	fetch(input: Request): Promise<Response>;
}

export interface LiveSourceOptions {
	/** The service binding to the storage service (preferred), or plain fetch. */
	fetcher: Fetcher;
	/** The host name the service's `ADMIN_HOST` names; requests are sent to it. */
	adminHost: string;
	/** The read-only admin token (a Worker secret). Never leaves the server. */
	readToken: string;
	timeoutMs?: number;
}

// The service compares its ADMIN_HOST with the request's host name; one label is allowed.
const HOST_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/;
/** Rejects names the URL parser rewrites (e.g. `2130706433` or `127.1` become 127.0.0.1). */
function sameHost(h: string): boolean {
	try {
		return new URL(`https://${h}/`).hostname === h;
	} catch {
		return false;
	}
}

/** Largest response body read from the service. */
const MAX_BODY = 512 * 1024;

/** Reads a body up to MAX_BODY bytes, counting as it reads; a timeout mid-body is a fault, not a crash. */
async function readCapped(route: string, res: Response): Promise<string> {
	const declared = Number(res.headers.get('content-length') ?? '0');
	if (declared > MAX_BODY) {
		await res.body?.cancel().catch(() => {});
		throw new UpstreamError(route, res.status, 'too-large');
	}
	if (!res.body) return '';
	const reader = res.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > MAX_BODY) {
				await reader.cancel().catch(() => {});
				throw new UpstreamError(route, res.status, 'too-large');
			}
			chunks.push(value);
		}
	} catch (e) {
		if (e instanceof UpstreamError) throw e;
		throw new UpstreamError(route, res.status, 'body-failed');
	}
	const all = new Uint8Array(size);
	let at = 0;
	for (const c of chunks) {
		all.set(c, at);
		at += c.byteLength;
	}
	return new TextDecoder().decode(all);
}

export function createLiveSource(opts: LiveSourceOptions): OpsSource {
	if (opts.adminHost.length > 253 || !HOST_RE.test(opts.adminHost) || !sameHost(opts.adminHost)) {
		throw new Error('live source: admin host is not a host name');
	}
	if (!opts.readToken) throw new Error('live source: no read token');
	const timeoutMs = opts.timeoutMs ?? 5000;

	async function get(route: string, query = ''): Promise<{ status: number; body: unknown }> {
		const url = `https://${opts.adminHost}/_admin/${route}${query}`;
		const req = new Request(url, {
			method: 'GET',
			headers: { authorization: `Bearer ${opts.readToken}`, accept: 'application/json' },
			redirect: 'manual',
			signal: AbortSignal.timeout(timeoutMs)
		});
		let res: Response;
		try {
			res = await opts.fetcher.fetch(req);
		} catch {
			throw new UpstreamError(route, null, 'unreachable');
		}
		const text = await readCapped(route, res);
		let body: unknown = null;
		try {
			body = JSON.parse(text);
		} catch {
			// Not JSON: only the status is kept, never the text.
		}
		return { status: res.status, body };
	}

	function fail(route: string, status: number, body: unknown): never {
		const raw = body && typeof body === 'object' ? (body as { error?: unknown }).error : undefined;
		// Only a plain error code is kept (the service's are like `NoCostReport`).
		const code =
			typeof raw === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(raw) ? raw : 'error';
		throw new UpstreamError(route, status, code);
	}

	return {
		kind: 'live',
		async opsSnapshot(hours) {
			const h = Math.max(1, Math.min(168, Math.floor(hours)));
			const r = await get('ops-snapshot', `?hours=${h}`);
			if (r.status !== 200) fail('ops-snapshot', r.status, r.body);
			return parseOpsSnapshot(r.body);
		},
		async status() {
			const r = await get('status');
			if (r.status !== 200) fail('status', r.status, r.body);
			return parseStatus(r.body);
		},
		async buckets(after, limit) {
			if (!/^[A-Za-z0-9_-]{0,128}$/.test(after))
				throw new UpstreamError('usage/buckets', null, 'bad-cursor');
			const q = new URLSearchParams({ limit: String(Math.max(1, Math.min(200, limit))) });
			if (after) q.set('after', after);
			const r = await get('usage/buckets', `?${q}`);
			if (r.status !== 200) fail('usage/buckets', r.status, r.body);
			return parseBucketsPage(r.body);
		},
		async cost() {
			const r = await get('cost');
			// Only the service's own "no report" answer means none; a 404 for
			// a wrong admin host or route is a fault.
			if (r.status === 404 && (r.body as { error?: unknown } | null)?.error === 'NoCostReport') {
				return null;
			}
			if (r.status !== 200) fail('cost', r.status, r.body);
			return parseCostReport(r.body);
		}
	};
}
