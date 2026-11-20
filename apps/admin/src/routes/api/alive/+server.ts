import type { RequestHandler } from './$types';

// No trailing-slash redirect ahead of the Access check.
export const trailingSlash = 'ignore';

/**
 * A tiny probe the poll calls before it reloads data. It runs behind the same
 * Access check as every page, so a failed or redirected probe means the
 * network is down or the Access session has ended, and the poll keeps the
 * page as it is instead of letting the reload replace it.
 */
export const GET: RequestHandler = () =>
	new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
