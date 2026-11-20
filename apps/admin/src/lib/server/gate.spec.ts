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
				actor: 'local-dev',
				sub: 'local-dev'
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

describe('request gate with Access configured', async () => {
	const { createAccessVerifier } = await import('./access.js');
	const { AUD, EMAIL, NOW, TEAM, makeIssuer } = await import('./testing/issuer.js');
	const issuer = await makeIssuer();
	const ctx = {
		devAuth: false,
		verifyAccess: createAccessVerifier({
			teamDomain: TEAM,
			aud: AUD,
			allowedEmails: [EMAIL],
			fetchCerts: issuer.fetchCerts,
			now: () => NOW
		})
	} as unknown as Parameters<typeof checkRequest>[1];
	const req = (token?: string) =>
		new Request('https://admin-staging.example.test/', {
			headers: token ? { 'cf-access-jwt-assertion': token } : {}
		});

	it('lets a valid token through with its email and subject', async () => {
		expect(await checkRequest(req(await issuer.token({ sub: 'user-1' })), ctx)).toEqual({
			ok: true,
			actor: EMAIL,
			sub: 'user-1'
		});
	});
	it('refuses no header, another key, another audience and another email for their own reasons', async () => {
		const other = await makeIssuer('k1');
		expect(await checkRequest(req(), ctx)).toEqual({ ok: false, reason: 'missing' });
		expect(await checkRequest(req(await other.token()), ctx)).toEqual({
			ok: false,
			reason: 'signature'
		});
		expect(await checkRequest(req(await issuer.token({ aud: ['b'.repeat(64)] })), ctx)).toEqual({
			ok: false,
			reason: 'aud'
		});
		expect(await checkRequest(req(await issuer.token({ email: 'x@example.com' })), ctx)).toEqual({
			ok: false,
			reason: 'email'
		});
	});
});
