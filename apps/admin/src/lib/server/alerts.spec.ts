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
		expect(await store.ack(a, { requestId: 'req-1', actorSub: 'sub-1' })).toBe(true);
		expect(
			await store.ack({ ...a, note: 'again' }, { requestId: 'req-2', actorSub: 'sub-1' })
		).toBe(false);
		expect(await store.list(['cron:verify-backlog', 'other'])).toEqual([a]);
		const audit = db.raw
			.prepare(
				'SELECT actor, actor_sub, action, target, result, request_id FROM admin_audit ORDER BY id'
			)
			.all();
		expect(audit).toEqual([
			{
				actor: 'owner@example.com',
				actor_sub: 'sub-1',
				action: 'alert.ack',
				target: 'cron:verify-backlog@1000',
				result: 'ok',
				request_id: 'req-1'
			},
			{
				actor: 'owner@example.com',
				actor_sub: 'sub-1',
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
		expect(await store.ack(a, { requestId: 'r', actorSub: '' })).toBe(true);
		expect(await store.ack(a, { requestId: 'r', actorSub: '' })).toBe(false);
		expect(await store.list(['k'])).toEqual([a]);
	});
});

describe('operator database upgrade', () => {
	it('adds actor_sub to an audit table made by the first version', async () => {
		const db = sqliteD1();
		db.raw
			.exec(`CREATE TABLE admin_audit (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL,
			action TEXT NOT NULL, target TEXT NOT NULL, result TEXT NOT NULL, request_id TEXT NOT NULL)`);
		db.raw.exec(
			`INSERT INTO admin_audit (at, actor, action, target, result, request_id) VALUES (1, 'o', 'alert.ack', 't', 'ok', 'r0')`
		);
		const store = createD1AckStore(db);
		expect(
			await store.ack(
				{ alert_key: 'k', run_since: 1, acked_at: 2, acked_by: 'o', note: '' },
				{ requestId: 'r1', actorSub: 's1' }
			)
		).toBe(true);
		expect(
			db.raw.prepare('SELECT request_id, actor_sub FROM admin_audit ORDER BY id').all()
		).toEqual([
			{ request_id: 'r0', actor_sub: '' },
			{ request_id: 'r1', actor_sub: 's1' }
		]);
		// A second store (another isolate) finds the column and changes nothing.
		await createD1AckStore(db).list(['k']);
	});
});

describe('acknowledgement lookups', () => {
	it('stay under the 100-parameter limit per statement', async () => {
		const db = sqliteD1();
		const seen: number[] = [];
		const store = createD1AckStore({
			prepare: (sql) => {
				seen.push((sql.match(/\?\d+/g) ?? []).length);
				return db.prepare(sql);
			},
			batch: (st) => db.batch(st)
		});
		const keys = Array.from({ length: 150 }, (_, i) => `k${i}`);
		await store.ack(
			{ alert_key: 'k120', run_since: 1, acked_at: 2, acked_by: 'o', note: '' },
			{ requestId: 'r', actorSub: '' }
		);
		expect((await store.list(keys)).map((a) => a.alert_key)).toEqual(['k120']);
		expect(Math.max(...seen)).toBeLessThanOrEqual(100);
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
