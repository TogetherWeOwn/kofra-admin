import { describe, expect, it } from 'vitest';
import { cached, contextFor, forget } from './context.js';
import { UpstreamError } from './source.js';

describe('cache with last-good values', () => {
	it('serves within the refresh class, then reads again', async () => {
		forget();
		let t = 0;
		let reads = 0;
		const load = async () => ++reads;
		expect(await cached('k', 10_000, load, () => t)).toMatchObject({ ok: true, data: 1 });
		t = 9_999;
		expect((await cached('k', 10_000, load, () => t)).data).toBe(1);
		t = 10_000;
		expect((await cached('k', 10_000, load, () => t)).data).toBe(2);
	});
	it('marks the last good value stale when a read fails, with a safe message', async () => {
		forget();
		let t = 0;
		await cached(
			's',
			10,
			async () => 'good',
			() => t
		);
		t = 100;
		const s = await cached(
			's',
			10,
			async () => {
				throw new UpstreamError('ops-snapshot', 503, 'SlowDown');
			},
			() => t
		);
		expect(s).toEqual({
			ok: false,
			error: 'ops-snapshot: 503 SlowDown',
			data: 'good',
			asOf: 0,
			stale: true
		});
		const other = await cached('n', 10, async () => {
			throw new Error('token abc in a stack');
		});
		expect(other).toMatchObject({ ok: false, error: 'internal error', data: null });
	});
	it('joins concurrent reads of one key', async () => {
		forget();
		let reads = 0;
		const load = () => new Promise<number>((r) => setTimeout(() => r(++reads), 5));
		const [a, b] = await Promise.all([cached('c', 1000, load), cached('c', 1000, load)]);
		expect([a.data, b.data, reads]).toEqual([1, 1, 1]);
	});
});

describe('data source selection', () => {
	it('uses sample data unless live is asked for', () => {
		expect(contextFor({}).mode).toBe('mock');
		expect(contextFor({ DATA_SOURCE: 'something' }).mode).toBe('mock');
	});
	it('in live mode without its configuration, refuses reads instead of falling back to samples', async () => {
		const ctx = contextFor({ DATA_SOURCE: 'live' });
		expect(ctx.mode).toBe('live');
		await expect(ctx.source.opsSnapshot(1)).rejects.toMatchObject({ code: 'not-configured' });
		await expect(ctx.alerts.list(0, 0)).rejects.toMatchObject({ code: 'not-configured' });
		// Without its operator database an acknowledgement fails; it is never kept in memory only.
		await expect(
			ctx.acks.ack(
				{ alert_key: 'k', run_since: 1, acked_at: 1, acked_by: 'o', note: '' },
				{ requestId: 'r', actorSub: '' }
			)
		).rejects.toThrow();
	});
	it('in sample mode keeps acknowledgements in memory', async () => {
		const ctx = contextFor({ DATA_SOURCE: 'mock' });
		expect(
			await ctx.acks.ack(
				{ alert_key: 'k', run_since: 1, acked_at: 1, acked_by: 'o', note: '' },
				{ requestId: 'r', actorSub: '' }
			)
		).toBe(true);
	});
});
