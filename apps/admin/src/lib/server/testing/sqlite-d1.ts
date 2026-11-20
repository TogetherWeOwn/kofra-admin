// A small D1 look-alike over node:sqlite, enough for the operator database
// code: prepare/bind/all/run and batch in one transaction.

import { DatabaseSync } from 'node:sqlite';
import type { SqlDb, SqlStatement } from '../alerts.js';

type Value = string | number | null;

class Stmt implements SqlStatement {
	constructor(
		readonly db: DatabaseSync,
		readonly sql: string,
		readonly values: Value[] = []
	) {}
	bind(...values: Value[]): SqlStatement {
		return new Stmt(this.db, this.sql, values);
	}
	// D1 numbers its parameters ?1..?n; node:sqlite accepts the same.
	async all<T>(): Promise<{ results: T[] }> {
		return { results: this.db.prepare(this.sql).all(...this.values) as T[] };
	}
	async run(): Promise<{ meta: { changes: number } }> {
		return this.exec();
	}
	exec(): { meta: { changes: number } } {
		const r = this.db.prepare(this.sql).run(...this.values);
		return { meta: { changes: Number(r.changes) } };
	}
}

export function sqliteD1(): SqlDb & { raw: DatabaseSync } {
	const db = new DatabaseSync(':memory:');
	return {
		raw: db,
		prepare: (sql) => new Stmt(db, sql),
		async batch(statements) {
			db.exec('BEGIN');
			try {
				const out = statements.map((s) => (s as Stmt).exec());
				db.exec('COMMIT');
				return out;
			} catch (e) {
				db.exec('ROLLBACK');
				throw e;
			}
		}
	};
}
