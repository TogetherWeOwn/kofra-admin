import { describe, expect, it } from 'vitest';
import {
	columnPath,
	endLabelsFit,
	labelEvery,
	linePath,
	nearestIndex,
	niceScale,
	truncate
} from './chart.js';

describe('chart geometry', () => {
	it('rounds the axis to clean steps', () => {
		expect(niceScale(1934)).toEqual({ max: 2000, ticks: [0, 500, 1000, 1500, 2000] });
		expect(niceScale(9.4).max).toBe(10);
		expect(niceScale(0)).toEqual({ max: 1, ticks: [0, 1] });
		expect(niceScale(Number.NaN).max).toBe(1);
		// Counts: whole-number ticks only.
		expect(niceScale(1, 4, true).ticks).toEqual([0, 1]);
		expect(niceScale(3, 4, true).ticks).toEqual([0, 1, 2, 3]);
	});
	it('thins x labels so they do not collide', () => {
		expect(labelEvery(48, 960, 52)).toBe(3);
		expect(labelEvery(5, 960)).toBe(1);
	});
	it('draws lines, columns and finds the nearest point', () => {
		expect(linePath([{ x: 0, y: 1 }, null, { x: 2, y: 3 }, { x: 4, y: 5 }])).toBe(
			'M0.0,1.0M2.0,3.0L4.0,5.0'
		);
		expect(columnPath(0, 0, 10, 0)).toBe('');
		expect(columnPath(0, 10, 10, 20)).toMatch(/^M0\.0,30\.0V14\.0Q/);
		expect(nearestIndex(55, 0, 100, 11)).toBe(6);
		expect(nearestIndex(-5, 0, 100, 11)).toBe(0);
	});
	it('shortens long labels with an ellipsis', () => {
		expect(truncate('drive-archive', 6)).toBe('drive…');
		expect(truncate('photos', 6)).toBe('photos');
	});
	it('drops end labels that would collide', () => {
		expect(endLabelsFit([10, 40, 80])).toBe(true);
		expect(endLabelsFit([10, 18, 80])).toBe(false);
	});
});
