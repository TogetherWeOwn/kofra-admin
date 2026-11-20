import { describe, expect, it } from 'vitest';
import { bytes, compact, duration, int, shortDate, timeUtc, usd } from './format.js';

describe('formatting', () => {
	it('writes sizes in binary units', () => {
		expect(bytes(0)).toBe('0 B');
		expect(bytes(1536)).toBe('1.50 KiB');
		expect(bytes(5.3 * 1024 ** 4)).toBe('5.30 TiB');
		expect(bytes(-2048)).toBe('−2.00 KiB');
		expect(bytes(null)).toBe('–');
		expect(bytes(1_048_575)).toBe('1.00 MiB');
	});
	it('writes counts, money and durations', () => {
		expect(int(1234567)).toBe('1,234,567');
		expect(compact(12_900)).toBe('13K');
		expect(compact(1500)).toBe('1.5K');
		expect(compact(999_950)).toBe('1M');
		expect(compact(0.25)).toBe('0.25');
		expect([0, 0.0025, 0.005, 0.0075, 0.01].map(compact)).toEqual([
			'0',
			'0.0025',
			'0.005',
			'0.0075',
			'0.01'
		]);
		expect(usd(1234.5)).toBe('$1,234.50');
		expect(duration(90_000)).toBe('1 min');
		expect(duration(7 * 3_600_000 + 21 * 60_000)).toBe('7 h 21 min');
		expect(duration(50 * 3_600_000)).toBe('2 d 2 h');
		expect(timeUtc(Date.UTC(2026, 10, 20, 9, 5, 7))).toBe('09:05:07 UTC');
		expect(shortDate('2026-11-09')).toBe('9 Nov');
	});
});
