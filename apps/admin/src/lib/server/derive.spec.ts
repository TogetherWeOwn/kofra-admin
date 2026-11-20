import { describe, expect, it } from 'vitest';
import { alertItems, fillHours, opsView, statusView } from './derive.js';
import { parseOpsSnapshot, parseStatus } from './contract.js';
import * as fx from './fixtures/pr156.js';

const H = 3_600_000;

describe('overview figures', () => {
	it('fills hours without events with zeros, oldest first', () => {
		const cur = 500_000;
		const snap = parseOpsSnapshot({
			...fx.opsSnapshotTwoObjects,
			now: cur * H + 600_000,
			counters: {
				...fx.opsSnapshotTwoObjects.counters,
				current: { hour: cur, posts: 0, verifies: 0, releases: 0, dead: 0, failures: 0 }
			},
			hours: [
				{ hour: cur - 1, posts: 5, verifies: 4, releases: 3, dead: 0, failures: 1 },
				{ hour: cur - 3, posts: 2, verifies: 2, releases: 2, dead: 1, failures: 0 }
			]
		});
		const h = fillHours(snap, 4);
		expect(h.map((x) => x.hour)).toEqual([cur - 4, cur - 3, cur - 2, cur - 1]);
		expect(h.map((x) => x.posts)).toEqual([0, 2, 0, 5]);
	});
	it('rates the stages against their limits', () => {
		const base = parseOpsSnapshot(fx.opsSnapshotTwoObjects);
		const at = (post: number | null, verify: number | null) =>
			opsView({ ...base, oldest_due_ms: { post, verify, release: null } });
		expect(at(90_000, null).stages.map((s) => s.tone)).toEqual(['good', 'muted', 'muted']);
		expect(at(2 * H, 2 * H).stages.map((s) => s.tone)).toEqual(['warning', 'warning', 'muted']);
		expect(at(7 * H, 13 * H).stages.map((s) => s.tone)).toEqual(['critical', 'critical', 'muted']);
		const v = at(90_000, null);
		expect(v.stages[0]!.backlog).toBe(1);
		expect(v.stages[1]!.toneWord).toBe('Empty');
		expect(v.extentsCreated).toBe(2);
	});
	it('flags dead rows as critical', () => {
		const base = parseOpsSnapshot(fx.opsSnapshotTwoObjects);
		const v = opsView({ ...base, counters: { ...base.counters, outbox_dead: 3 } });
		expect(v.errors).toMatchObject({ deadRows: 3, tone: 'critical', toneWord: '3 dead' });
	});
});

describe('providers', () => {
	it('names the state and counts healthy backbones', () => {
		const now = 1_000_000;
		const v = statusView(
			parseStatus({
				providers: [
					{ id: 'p1', backbone: 'a', enabled: true, healthy: true },
					{
						id: 'p2',
						backbone: 'b',
						enabled: true,
						healthy: true,
						cooling: true,
						cooldown_until: now + 60_000,
						reason: 'timeout'
					},
					{ id: 'p3', backbone: 'b', enabled: false },
					{ id: 'p4', backbone: 'c', enabled: true, healthy: false, reason: 'auth' },
					// A cool-down that has passed is not cooling.
					{
						id: 'p5',
						backbone: 'c',
						enabled: true,
						healthy: true,
						cooling: true,
						cooldown_until: now - 1
					}
				]
			}),
			now
		);
		expect(v.providers.map((p) => p.state)).toEqual([
			'Healthy',
			'Cooling',
			'Disabled',
			'Unhealthy',
			'Healthy'
		]);
		expect([v.backbonesHealthy, v.backbonesTotal]).toEqual([2, 3]);
	});
});

describe('alerts', () => {
	it('lists unacknowledged pages first, resolved last', () => {
		const row = (key: string, over: object) => ({
			key,
			source: 'cron',
			severity: 'page',
			title: key,
			detail: '',
			active: true,
			active_since: 100,
			last_seen_at: 200,
			resolved_at: null,
			ack: null,
			...over
		});
		const items = alertItems([
			row('resolved', { active: false, active_since: null, resolved_at: 300 }),
			row('info', { severity: 'info' }),
			row('acked', {
				ack: { alert_key: 'acked', run_since: 100, acked_at: 1, acked_by: 'o@x', note: '' }
			}),
			row('page', {})
		]);
		expect(items.map((i) => i.key)).toEqual(['page', 'info', 'acked', 'resolved']);
	});
});
