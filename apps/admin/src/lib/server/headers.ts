// Response headers for every dynamic response (design §4.4, §4.5). The CSP
// itself comes from SvelteKit's `csp` option; static assets get theirs from
// the `_headers` file.

export const SECURITY_HEADERS: Record<string, string> = {
	'strict-transport-security': 'max-age=31536000; includeSubDomains',
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'no-referrer',
	'cross-origin-opener-policy': 'same-origin',
	'cross-origin-resource-policy': 'same-origin',
	'x-frame-options': 'DENY',
	'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
	'cache-control': 'no-store'
};

/** For responses SvelteKit gives no CSP (403s, data and action responses, the fallback error page). */
export const DEFAULT_CSP =
	"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

export type Theme = 'light' | 'dark' | 'system';

export function themeFrom(cookie: string | undefined): Theme {
	return cookie === 'light' || cookie === 'dark' ? cookie : 'system';
}
