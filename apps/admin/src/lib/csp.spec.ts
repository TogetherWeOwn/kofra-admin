import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ANNOUNCER_STYLE_HASH, CSP_DIRECTIVES } from './csp.js';

describe('content security policy', () => {
	it("allows exactly the route announcer's inline style, as SvelteKit ships it", () => {
		const kit = path.dirname(createRequire(import.meta.url).resolve('@sveltejs/kit/package.json'));
		const root = readFileSync(path.join(kit, 'src/runtime/components/root.svelte'), 'utf8');
		const style = /id="svelte-announcer"[^]*?style="([^"]*)"/.exec(root)?.[1];
		expect(style).toBeDefined();
		const hash = `sha256-${createHash('sha256').update(style!).digest('base64')}`;
		expect(hash).toBe(ANNOUNCER_STYLE_HASH);
	});
	it('allows no inline script and no other origin', () => {
		const all = Object.values(CSP_DIRECTIVES).flat() as string[];
		expect(all).not.toContain('unsafe-inline');
		expect(all).not.toContain('unsafe-eval');
		expect(all.filter((v) => /^https?:|\*/.test(v))).toEqual([]);
		expect(CSP_DIRECTIVES['frame-ancestors']).toEqual(['none']);
	});
});
