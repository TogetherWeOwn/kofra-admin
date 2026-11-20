import { describe, expect, it } from 'vitest';
import { stackable } from './cost.js';

describe('cost by product', () => {
	it('stacks only when every day adds up', () => {
		expect(stackable([{ usd: 2, by_product: { workers: 1, r2: 1 } }])).toBe(true);
		// A day without a breakdown, or with a partial one, would be understated.
		expect(
			stackable([
				{ usd: 2, by_product: { workers: 1, r2: 1 } },
				{ usd: 3, by_product: {} }
			])
		).toBe(false);
		expect(stackable([{ usd: 2, by_product: { workers: 1 } }])).toBe(false);
		expect(stackable([])).toBe(false);
	});
});
