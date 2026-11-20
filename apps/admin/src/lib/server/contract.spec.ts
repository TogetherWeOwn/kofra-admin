import { describe, expect, it } from 'vitest';
import {
	ContractError,
	parseBucketsPage,
	parseCostReport,
	parseOpsSnapshot,
	parseStatus
} from './contract.js';
import * as fx from './fixtures/pr156.js';

describe('ops-snapshot', () => {
	it('reads the shape the service tests produce', () => {
		const s = parseOpsSnapshot(fx.opsSnapshotTwoObjects);
		expect(s.seeded).toBe(true);
		expect(s.live_objects).toBe(2);
		expect(s.counters.outbox_post).toBe(1);
		expect(s.counters.outbox_done).toBe(1);
		expect(s.oldest_due_ms).toEqual({ post: 90_000, verify: null, release: null });
		expect(s.last_recount).toBeNull();
		expect(parseOpsSnapshot(fx.opsSnapshotEmpty).oldest_due_ms).toEqual({
			post: null,
			verify: null,
			release: null
		});
	});
	it('refuses a body that is not the snapshot', () => {
		expect(() => parseOpsSnapshot({ error: 'NotFound' })).toThrow(ContractError);
		expect(() =>
			parseOpsSnapshot({ ...fx.opsSnapshotTwoObjects, counters: { seeded: true } })
		).toThrow(ContractError);
		expect(() =>
			parseOpsSnapshot({
				...fx.opsSnapshotTwoObjects,
				oldest_due_ms: { post: 'soon', verify: null, release: null }
			})
		).toThrow(ContractError);
		expect(() => parseOpsSnapshot(null)).toThrow(ContractError);
	});
	it('keeps a finished recount', () => {
		const s = parseOpsSnapshot({
			...fx.opsSnapshotTwoObjects,
			last_recount: {
				started_at: 1,
				finished_at: 2,
				rows: 18,
				adopted: true,
				drift: 0,
				detail: null
			}
		});
		expect(s.last_recount).toEqual({
			started_at: 1,
			finished_at: 2,
			rows: 18,
			adopted: true,
			drift: 0,
			detail: null
		});
	});
});

describe('usage/buckets', () => {
	it('reads pages and the stale flag', () => {
		expect(parseBucketsPage(fx.bucketsThree).buckets.map((b) => b.name)).toEqual([
			'bucket-a',
			'bucket-b',
			'bucket-c'
		]);
		expect(parseBucketsPage(fx.bucketsFirstOfTwo).next_after).toBe('b1a1c2d3e4f5a6b7');
		expect(parseBucketsPage(fx.bucketsStale).seeded).toBe(false);
		expect(parseBucketsPage({ seeded: true, buckets: [], next_after: null }).buckets).toEqual([]);
	});
	it('refuses a malformed page', () => {
		expect(() => parseBucketsPage({ seeded: true, buckets: [{ bucket_id: 1 }] })).toThrow(
			ContractError
		);
		expect(() => parseBucketsPage({ seeded: true, buckets: [], next_after: 5 })).toThrow(
			ContractError
		);
	});
});

describe('cost report', () => {
	it('reads the minimal report the service test writes', () => {
		const r = parseCostReport(fx.costMinimal);
		expect(r.month_to_date_usd).toBe(1.25);
		expect(r.lines).toEqual([{ name: 'd1_rows_written', usd: null, share: null }]);
		expect(r.daily).toEqual([]);
		expect(r.projected_month_usd).toBeNull();
	});
	it('keeps valid days in date order and drops broken ones', () => {
		const r = parseCostReport({
			daily: [
				{ date: '2026-11-02', usd: 2, by_product: { workers: 1, r2: 1, bogus: 9 } },
				{ date: '2026-11-01', usd: 1 },
				{ date: 'yesterday', usd: 3 },
				{ date: '2026-11-03', usd: 'x' },
				null
			]
		});
		expect(r.daily.map((d) => d.date)).toEqual(['2026-11-01', '2026-11-02']);
		expect(r.daily[1]?.by_product).toEqual({ workers: 1, r2: 1 });
	});
	it('refuses a non-object', () => {
		expect(() => parseCostReport([1, 2])).toThrow(ContractError);
	});
});

describe('status', () => {
	it('reads providers by id and backbone only', () => {
		const s = parseStatus({
			environment: 'prod',
			maintenance: 'off',
			usage_counters: 'on',
			hot: { pinned_bytes: 1, evictable_bytes: 2, cap_bytes: 3, low_watermark_bytes: 2 },
			providers: [
				{
					id: 'p1',
					backbone: 'b',
					enabled: true,
					healthy: false,
					reason: 'auth',
					cooling: true,
					cooldown_until: 9
				}
			]
		});
		expect(s.providers[0]).toMatchObject({
			id: 'p1',
			backbone: 'b',
			healthy: false,
			reason: 'auth',
			cooling: true
		});
		expect(s.hot.cap_bytes).toBe(3);
		expect(Object.keys(s.providers[0]!)).not.toContain('host');
	});
});
