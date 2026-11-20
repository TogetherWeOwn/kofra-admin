import { env } from 'cloudflare:workers';
import type { Handle } from '@sveltejs/kit/hooks';
import { sequence } from '@sveltejs/kit/hooks';
import { noindex } from '#lib/noindex.js';
import { contextFor, type AdminEnv } from '#lib/server/context.js';
import { checkRequest, forbidden } from '#lib/server/gate.js';
import { DEFAULT_CSP, SECURITY_HEADERS, themeFrom } from '#lib/server/headers.js';

const gate: Handle = async ({ event, resolve }) => {
	const ctx = contextFor(env as unknown as AdminEnv);
	const result = await checkRequest(event.request, ctx);
	if (!result.ok) {
		// The reason only: never the token or a claim.
		console.log(JSON.stringify({ event: 'access-denied', reason: result.reason }));
		return forbidden();
	}
	event.locals.actor = result.actor;
	event.locals.actorSub = result.sub;
	event.locals.requestId = event.request.headers.get('cf-ray') ?? crypto.randomUUID();
	event.locals.ctx = ctx;
	const theme = themeFrom(event.cookies.get('theme'));
	return resolve(event, {
		transformPageChunk: ({ html }) =>
			html.replace('%kofra.theme%', theme === 'system' ? '' : ` data-theme="${theme}"`)
	});
};

const headers: Handle = async ({ event, resolve }) => {
	const response = await resolve(event);
	for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
		if (!response.headers.has(k)) response.headers.set(k, v);
	}
	if (!response.headers.has('content-security-policy')) {
		response.headers.set('content-security-policy', DEFAULT_CSP);
	}
	return response;
};

export const handle = sequence(noindex, headers, gate);
