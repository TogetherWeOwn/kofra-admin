import { describe, expect, it } from 'vitest';
import { createLiveSource, UpstreamError, type Fetcher } from './source.js';
import * as fx from './fixtures/pr156.js';

const TOKEN = 'read-token-for-tests-read-token-for-tests';
const HOST = 'admin.storage.example.test';

function fake(handler: (req: Request) => Response | Promise<Response>) {
	const calls: Request[] = [];
	const fetcher: Fetcher = {
		async fetch(req) {
			calls.push(req);
			return handler(req);
		}
	};
	return {
		calls,
		source: createLiveSource({ fetcher, adminHost: HOST, readToken: TOKEN, timeoutMs: 1000 })
	};
}

describe('live source', () => {
	it('sends a GET with the read token to the admin host and parses the snapshot', async () => {
		const { calls, source } = fake(() => Response.json(fx.opsSnapshotTwoObjects));
		const s = await source.opsSnapshot(48);
		expect(s.live_objects).toBe(2);
		const req = calls[0]!;
		expect(req.method).toBe('GET');
		expect(req.url).toBe(`https://${HOST}/_admin/ops-snapshot?hours=48`);
		expect(req.headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
	});
	it('clamps hours and the page size, and checks the cursor', async () => {
		const { calls, source } = fake((req) =>
			Response.json(req.url.includes('ops-snapshot') ? fx.opsSnapshotTwoObjects : fx.bucketsThree)
		);
		await source.opsSnapshot(10_000);
		await source.buckets('b1a1c2d3e4f5a6b7', 5000);
		expect(calls.map((c) => c.url)).toEqual([
			`https://${HOST}/_admin/ops-snapshot?hours=168`,
			`https://${HOST}/_admin/usage/buckets?limit=200&after=b1a1c2d3e4f5a6b7`
		]);
		await expect(source.buckets('../x', 10)).rejects.toBeInstanceOf(UpstreamError);
		expect(calls).toHaveLength(2);
	});
	it('reads "no report" as null and any other 404 as a fault', async () => {
		const none = fake(() => Response.json(fx.costNone, { status: 404 }));
		expect(await none.source.cost()).toBeNull();
		const hidden = fake(() =>
			Response.json({ error: 'NotFound', message: 'Not found.' }, { status: 404 })
		);
		await expect(hidden.source.cost()).rejects.toMatchObject({ status: 404, code: 'NotFound' });
		const ok = fake(() => Response.json(fx.costMinimal));
		expect((await ok.source.cost())?.month_to_date_usd).toBe(1.25);
	});
	it('reports a refusal by status and code, never the body or the token', async () => {
		const { source } = fake(
			() => new Response(`<html>secret page ${TOKEN}</html>`, { status: 403 })
		);
		const err = await source.status().catch((e: unknown) => e);
		expect(err).toBeInstanceOf(UpstreamError);
		expect(String((err as Error).message)).not.toContain(TOKEN);
		expect(String((err as Error).message)).not.toContain('secret page');
		expect((err as UpstreamError).code).toBe('error');
	});
	it('fails closed on an unreachable service and on an oversized body', async () => {
		const down = fake(() => {
			throw new Error('connection refused');
		});
		await expect(down.source.opsSnapshot(1)).rejects.toMatchObject({ code: 'unreachable' });
		const big = fake(() => new Response('x'.repeat(600 * 1024)));
		await expect(big.source.cost()).rejects.toMatchObject({ code: 'too-large' });
		// No Content-Length: the cap is counted while reading, and reading stops there.
		let pulled = 0;
		const endless = new ReadableStream<Uint8Array>({
			pull(c) {
				pulled++;
				c.enqueue(new Uint8Array(64 * 1024));
			}
		});
		const streamed = fake(() => new Response(endless));
		await expect(streamed.source.cost()).rejects.toMatchObject({ code: 'too-large' });
		expect(pulled).toBeLessThan(20);
		// A body that breaks off is a fault with a code, not an internal error.
		const broken = new ReadableStream<Uint8Array>({
			pull(c) {
				c.error(new Error('reset'));
			}
		});
		await expect(fake(() => new Response(broken)).source.cost()).rejects.toMatchObject({
			code: 'body-failed'
		});
	});
	it('keeps only a plain error code from the service', async () => {
		const { source } = fake(() => Response.json({ error: '<script>x</script>' }, { status: 500 }));
		await expect(source.status()).rejects.toMatchObject({ code: 'error' });
	});
	it('refuses to start without a host or a token', () => {
		const fetcher: Fetcher = { fetch: async () => new Response() };
		expect(() =>
			createLiveSource({ fetcher, adminHost: 'not a host', readToken: TOKEN })
		).toThrow();
		expect(() => createLiveSource({ fetcher, adminHost: HOST, readToken: '' })).toThrow();
		// One label is a host name too (the service compares ADMIN_HOST with the Host header).
		expect(() =>
			createLiveSource({ fetcher, adminHost: 'storage', readToken: TOKEN })
		).not.toThrow();
		// Names the URL parser rewrites to an address are refused.
		for (const h of ['2130706433', '127.1', '0x7f000001']) {
			expect(() => createLiveSource({ fetcher, adminHost: h, readToken: TOKEN }), h).toThrow();
		}
	});
});
