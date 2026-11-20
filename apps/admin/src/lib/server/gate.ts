// The Worker's own check of every request (design §4.2): Cloudflare Access
// guards the host, and the Worker verifies Access's signed token itself, so a
// request that reaches it some other way gets 403.

import { AccessDenied } from './access.js';
import type { AdminContext } from './context.js';

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

export type GateResult = { ok: true; actor: string; sub: string } | { ok: false; reason: string };

/**
 * `DEV_AUTH=local` is for the local Workers runtime (tests, `wrangler dev`)
 * and is honoured only when the request names a loopback host, so a deployed
 * Worker that somehow carried the flag would still demand Access.
 */
export async function checkRequest(request: Request, ctx: AdminContext): Promise<GateResult> {
	const url = new URL(request.url);
	if (ctx.devAuth && LOOPBACK.has(url.hostname))
		return { ok: true, actor: 'local-dev', sub: 'local-dev' };
	try {
		const claims = await ctx.verifyAccess(request.headers.get('cf-access-jwt-assertion'));
		return {
			ok: true,
			actor: claims.email.toLowerCase(),
			sub: typeof claims.sub === 'string' ? claims.sub : ''
		};
	} catch (e) {
		return { ok: false, reason: e instanceof AccessDenied ? e.reason : 'error' };
	}
}

export function forbidden(): Response {
	return new Response('Forbidden\n', {
		status: 403,
		headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }
	});
}
