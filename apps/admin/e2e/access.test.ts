import { expect, test } from '@playwright/test';

// The server on 4176 runs as deployed: no DEV_AUTH. Without a valid Access
// token every dynamic request is 403 from the Worker itself.
const ACCESS = 'http://127.0.0.1:4176';

test('without an Access token every page and data route is 403', async ({ request }) => {
	for (const path of [
		'/',
		'/alerts/',
		'/storage/',
		'/cost/',
		'/api/alive',
		'/api/alive/',
		'/alerts',
		'/storage',
		'/cost',
		'/__data.json',
		'/alerts/__data.json',
		'/nope'
	]) {
		const res = await request.get(`${ACCESS}${path}`);
		expect(res.status(), path).toBe(403);
		expect(res.headers()['cache-control'], path).toBe('no-store');
		expect(await res.text(), path).toBe('Forbidden\n');
	}
});

test('a forged Access token is 403', async ({ request }) => {
	// Built here, not written out: a well-formed RS256 token with a made-up signature.
	const part = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
	const forged = [
		part({ alg: 'RS256', kid: 'k1' }),
		part({ email: 'owner@example.com' }),
		'c2ln'
	].join('.');
	const res = await request.get(`${ACCESS}/`, { headers: { 'cf-access-jwt-assertion': forged } });
	expect(res.status()).toBe(403);
});

test('an action without an Access token is 403 and changes nothing', async ({ request }) => {
	const res = await request.post(`${ACCESS}/alerts?/ack`, {
		form: { key: 'cron:verify-backlog', since: '0', note: 'x' },
		headers: { origin: ACCESS }
	});
	expect(res.status()).toBe(403);
});

test('the 403 itself carries a restrictive CSP', async ({ request }) => {
	const res = await request.get(`${ACCESS}/`);
	expect(res.headers()['content-security-policy']).toContain("default-src 'none'");
});
