import { describe, expect, it } from 'vitest';
import { createMockSource, mockAlerts, mockBuckets, mockCost, mockOpsSnapshot } from './mock.js';

const T = Date.UTC(2026, 10, 20, 14, 30, 0);

describe('sample data', () => {
	it('keeps totals monotonic as time passes', () => {
		const a = mockOpsSnapshot(T, 48);
		const b = mockOpsSnapshot(T + 60_000, 48);
		for (const k of [
			'posts_total',
			'verifies_total',
			'releases_total',
			'failures_total'
		] as const) {
			expect(b.counters[k]).toBeGreaterThanOrEqual(a.counters[k]);
		}
		const created = (s: typeof a) =>
			s.counters.extents_unreleased + s.counters.extents_released + s.counters.extents_deleted;
		expect(created(b)).toBeGreaterThanOrEqual(created(a));
		expect(a.hours).toHaveLength(48);
		expect(a.hours[0]!.hour).toBe(Math.floor(T / 3_600_000) - 1);
	});
	it('pages buckets in id order and adds up to the snapshot', () => {
		const first = mockBuckets(T, '', 3);
		expect(first.buckets).toHaveLength(3);
		expect(first.next_after).toBe(first.buckets[2]!.bucket_id);
		const rest = mockBuckets(T, first.next_after!, 200);
		expect(rest.next_after).toBeNull();
		const all = [...first.buckets, ...rest.buckets];
		const ids = all.map((b) => b.bucket_id);
		expect([...ids].sort()).toEqual(ids);
		const sum = all.reduce((s, b) => s + b.live_bytes, 0);
		expect(Math.abs(sum - mockOpsSnapshot(T, 0).live_bytes)).toBeLessThan(10);
	});
	it('gives a cost report for the days of the month so far', () => {
		const r = mockCost(T);
		expect(r.daily).toHaveLength(19);
		expect(r.month_to_date_usd).toBeCloseTo(
			r.daily.reduce((s, d) => s + d.usd, 0),
			1
		);
	});
	it('keeps alert run starts stable across polls and midnight, so an acknowledgement sticks', () => {
		const beforeMidnight = Date.UTC(2026, 10, 20, 23, 58);
		const a = mockAlerts(beforeMidnight).filter(
			(x) => x.active && x.key !== 'cron:provider-cooling:p2'
		);
		const b = mockAlerts(beforeMidnight + 5 * 60_000).filter((x) => x.active);
		for (const x of a) {
			const y = b.find((r) => r.key === x.key);
			if (y) expect(y.active_since).toBe(x.active_since);
		}
	});
	it('is a source', async () => {
		const s = createMockSource(() => T);
		expect(s.kind).toBe('mock');
		expect((await s.cost())?.daily.length).toBe(19);
		expect((await s.status()).providers.length).toBeGreaterThan(0);
	});
});
