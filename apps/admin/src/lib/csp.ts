// Content Security Policy (design §4.5). SvelteKit adds the hash of its own
// inline start-up script to `script-src` (mode `hash`).
//
// One inline style exists that we do not write: the route announcer's
// `style` attribute in SvelteKit's root component. It is allowed by its exact
// hash only ('unsafe-hashes' applies to that one value); `src/lib/csp.spec.ts`
// fails when a SvelteKit upgrade changes it. The same rules are also in the
// app's stylesheet, so the announcer stays hidden either way.

export const ANNOUNCER_STYLE_HASH = 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo=';

export const CSP_DIRECTIVES = {
	'default-src': ['none'],
	'script-src': ['self'],
	'style-src': ['self', 'unsafe-hashes', ANNOUNCER_STYLE_HASH],
	'img-src': ['self', 'data:'],
	'font-src': ['self'],
	'connect-src': ['self'],
	'form-action': ['self'],
	'manifest-src': ['self'],
	'base-uri': ['none'],
	'frame-ancestors': ['none']
} as const;
