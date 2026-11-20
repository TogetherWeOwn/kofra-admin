import { describe, expect, it } from 'vitest';
import { checkRequest, forbidden } from './gate.js';
import { contextFor, type AdminEnv } from './context.js';

const env = (over: Partial<AdminEnv> = {}): AdminEnv => ({ ...over });

describe('request gate', () => {
	it('refuses a request without an Access token, with the reason only', async () => {
		const r = await checkRequest(
			new Request('https://admin-staging.example.test/'),
			contextFor(env())
		);
		expect(r).toEqual({ ok: false, reason: 'not-configured' });
	});
	it('honours DEV_AUTH=local only on a loopback host', async () => {
		const ctx = contextFor(env({ DEV_AUTH: 'local' }));
		for (const host of ['127.0.0.1:4175', 'localhost:5173', '[::1]:4175']) {
			expect(await checkRequest(new Request(`http://${host}/`), ctx)).toEqual({
				ok: true,
				actor: 'local-dev'
			});
		}
		for (const host of [
			'admin-staging.example.test',
			'127.0.0.1.example.test',
			'localhost.example.test'
		]) {
			const r = await checkRequest(new Request(`https://${host}/`), ctx);
			expect(r.ok).toBe(false);
		}
	});
	it('does not skip the check on loopback without the flag', async () => {
		const r = await checkRequest(
			new Request('http://127.0.0.1:4175/'),
			contextFor(env({ DEV_AUTH: 'yes' }))
		);
		expect(r.ok).toBe(false);
	});
	it('answers 403, not cacheable', async () => {
		const res = forbidden();
		expect(res.status).toBe(403);
		expect(res.headers.get('cache-control')).toBe('no-store');
	});
});
