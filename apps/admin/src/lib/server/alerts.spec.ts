import { describe, expect, it } from 'vitest';
import {
	createD1AckStore,
	createD1AlertsSource,
	createMemoryAckStore,
	withAcks
} from './alerts.js';
import { sqliteD1 } from './testing/sqlite-d1.js';
import type { AlertRow } from './contract.js';

const alert = (over: Partial<AlertRow> = {}): AlertRow => ({
	key: 'cron:verify-backlog',
	source: 'cron',
	severity: 'page',
	title: 'Verify backlog',
	detail: '',
	active: true,
	active_since: 1000,
	last_seen_at: 2000,
	resolved_at: null,
	...over
});

describe('acknowledgements in the operator database', () => {
	it('records an ack once, with its audit row, and finds it again', async () => {
		const db = sqliteD1();
		const store = createD1AckStore(db);
		const a = {
			alert_key: 'cron:verify-backlog',
			run_since: 1000,
			acked_at: 5000,
			acked_by: 'owner@example.com',
			note: 'looking'
		};
		expect(await store.ack(a, 'req-1')).toBe(true);
		expect(await store.ack({ ...a, note: 'again' }, 'req-2')).toBe(false);
		expect(await store.list(['cron:verify-backlog', 'other'])).toEqual([a]);
		const audit = db.raw
			.prepare('SELECT actor, action, target, result, request_id FROM admin_audit ORDER BY id')
			.all();
		expect(audit).toEqual([
			{
				actor: 'owner@example.com',
				action: 'alert.ack',
				target: 'cron:verify-backlog@1000',
				result: 'ok',
				request_id: 'req-1'
			},
			{
				actor: 'owner@example.com',
				action: 'alert.ack',
				target: 'cron:verify-backlog@1000',
				result: 'exists',
				request_id: 'req-2'
			}
		]);
	});
	it('applies to the run it names only: a new run needs a new ack', () => {
		const ack = {
			alert_key: 'cron:verify-backlog',
			run_since: 1000,
			acked_at: 1,
			acked_by: 'o',
			note: ''
		};
		expect(withAcks([alert()], [ack])[0]!.ack).toEqual(ack);
		expect(withAcks([alert({ active_since: 9000 })], [ack])[0]!.ack).toBeNull();
		expect(withAcks([alert({ active: false, active_since: null })], [ack])[0]!.ack).toBeNull();
	});
	it('has an in-memory twin for local runs', async () => {
		const store = createMemoryAckStore();
		const a = { alert_key: 'k', run_since: 1, acked_at: 2, acked_by: 'o', note: '' };
		expect(await store.ack(a, 'r')).toBe(true);
		expect(await store.ack(a, 'r')).toBe(false);
		expect(await store.list(['k'])).toEqual([a]);
	});
});

describe('alert lane reader', () => {
	it('reads active and recently resolved alerts, bounded', async () => {
		const db = sqliteD1();
		db.raw
			.exec(`CREATE TABLE alerts (key TEXT PRIMARY KEY, source TEXT NOT NULL, severity TEXT NOT NULL, title TEXT NOT NULL,
			detail TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0, active_since INTEGER, last_seen_at INTEGER NOT NULL,
			last_sent_at INTEGER, seen_unsent INTEGER NOT NULL DEFAULT 0, sent_in_run INTEGER NOT NULL DEFAULT 0, resolved_at INTEGER) WITHOUT ROWID`);
		const ins = db.raw.prepare(
			'INSERT INTO alerts (key, source, severity, title, detail, active, active_since, last_seen_at, resolved_at) VALUES (?,?,?,?,?,?,?,?,?)'
		);
		ins.run('a', 'cron', 'page', 'A', 'd', 1, 100, 500, null);
		ins.run('old', 'cron', 'page', 'Old', 'd', 0, null, 50, 60);
		ins.run('recent', 'host', 'info', 'Recent', 'd', 0, null, 900, 950);
		const rows = await createD1AlertsSource(db).list(1000, 100);
		expect(rows.map((r) => [r.key, r.active])).toEqual([
			['a', true],
			['recent', false]
		]);
	});
});
