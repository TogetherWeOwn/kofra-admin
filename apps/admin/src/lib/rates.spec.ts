import { describe, expect, it } from 'vitest';
import { addSample, changePerMinute, MAX_WINDOW_MS, perMinute, type Sample } from './rates.js';

const s = (at: number, v: number): Sample => ({ at, values: { x: v } });

describe('rates from totals', () => {
	it('needs two reads at least 20 s apart', () => {
		let w = addSample([], s(0, 100));
		expect(perMinute(w, 'x')).toBeNull();
		w = addSample(w, s(10_000, 110));
		expect(perMinute(w, 'x')).toBeNull();
		w = addSample(w, s(30_000, 130));
		expect(perMinute(w, 'x')).toBe(60);
	});
	it('ignores repeats and old reads, and gives no rate for a total that fell', () => {
		let w = addSample([], s(0, 100));
		w = addSample(w, s(0, 999));
		expect(w).toHaveLength(1);
		w = addSample(w, s(MAX_WINDOW_MS + 1, 50));
		expect(w).toHaveLength(1);
		const fell = [s(0, 100), s(60_000, 40)];
		expect(perMinute(fell, 'x')).toBeNull();
		expect(changePerMinute(fell, 'x')).toBe(-60);
	});
});
