import { describe, expect, it } from 'vitest';
import { forget, type AdminContext } from './context.js';
import { statusSection } from './loaders.js';
import { UpstreamError, type OpsSource } from './source.js';
import * as fx from './fixtures/pr156.js';
import { parseOpsSnapshot, parseStatus } from './contract.js';

function live(snapshotOk: boolean, statusReads: { n: number }): AdminContext {
	const source: OpsSource = {
		kind: 'live',
		opsSnapshot: async () => {
			if (!snapshotOk) throw new UpstreamError('ops-snapshot', 503, 'SlowDown');
			return parseOpsSnapshot(fx.opsSnapshotTwoObjects);
		},
		status: async () => {
			statusReads.n++;
			return parseStatus(fx.statusCountersOn);
		},
		buckets: async () => {
			throw new Error('unused');
		},
		cost: async () => null
	};
	return { mode: 'live', source } as unknown as AdminContext;
}

describe('status in live mode', () => {
	it('is read only with a fresh snapshot that says the counters are on', async () => {
		forget();
		const reads = { n: 0 };
		const off = parseOpsSnapshot({ ...fx.opsSnapshotTwoObjects, seeded: false });
		const s = await statusSection(live(true, reads), {
			ok: true,
			data: off,
			asOf: 1,
			stale: false
		});
		expect(s.ok).toBe(false);
		expect(reads.n).toBe(0);
	});
	it('keeps the last status, marked stale, when the snapshot fails', async () => {
		forget();
		const reads = { n: 0 };
		const ok = await statusSection(live(true, reads));
		expect(ok.ok).toBe(true);
		const failed = await statusSection(live(false, reads), {
			ok: false,
			error: 'x',
			data: null,
			asOf: null,
			stale: true
		});
		expect(failed).toMatchObject({ ok: false, stale: true });
		expect(failed.data?.providers[0]?.id).toBe('p1');
		expect(reads.n).toBe(1);
	});
});

describe('alerts without their acknowledgements', () => {
	it('mark the acknowledgement as unknown, not "no"', async () => {
		forget();
		const { alertsSection } = await import('./loaders.js');
		const ctx = {
			mode: 'live',
			alerts: {
				kind: 'live',
				list: async () => [
					{
						key: 'k',
						source: 'cron',
						severity: 'page',
						title: 't',
						detail: '',
						active: true,
						active_since: 1,
						last_seen_at: 2,
						resolved_at: null
					}
				]
			},
			acks: {
				list: async () => {
					throw new Error('db down');
				}
			}
		} as unknown as AdminContext;
		const s = await alertsSection(ctx, 'o@x');
		expect(s.ok).toBe(false);
		expect(s.data?.[0]).toMatchObject({ ack: null, ackKnown: false });
	});
});
