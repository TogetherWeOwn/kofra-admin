// Chart geometry shared by the line and column charts. Pure functions.

/** A rounded axis maximum and its ticks: 0 and four clean steps. */
export function niceScale(
	max: number,
	steps = 4,
	integer = false
): { max: number; ticks: number[] } {
	if (!Number.isFinite(max) || max <= 0) return { max: 1, ticks: [0, 1] };
	const raw = max / steps;
	const mag = 10 ** Math.floor(Math.log10(raw));
	const norm = raw / mag;
	let step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
	// Counts get whole-number ticks only (no "0.3 failures").
	if (integer) step = Math.max(1, Math.ceil(step));
	const top = step * Math.ceil(max / step - 1e-9);
	const ticks: number[] = [];
	for (let v = 0; v <= top + step / 2; v += step) ticks.push(+v.toPrecision(12));
	return { max: top, ticks };
}

/** Show every k-th x label so labels at least `minGap` px apart never collide. */
export function labelEvery(count: number, width: number, minGap = 48): number {
	if (count <= 1 || width <= 0) return 1;
	return Math.max(1, Math.ceil((count * minGap) / width));
}

/** SVG path through points; gaps (null) start a new segment. */
export function linePath(points: ({ x: number; y: number } | null)[]): string {
	let d = '';
	let pen = false;
	for (const p of points) {
		if (!p) {
			pen = false;
			continue;
		}
		d += `${pen ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
		pen = true;
	}
	return d;
}

/** A column from the baseline with a rounded data end (radius r) and a square base. */
export function columnPath(x: number, y: number, w: number, h: number, r = 4): string {
	if (h <= 0 || w <= 0) return '';
	const rr = Math.min(r, w / 2, h);
	return (
		`M${x.toFixed(1)},${(y + h).toFixed(1)}` +
		`V${(y + rr).toFixed(1)}` +
		`Q${x.toFixed(1)},${y.toFixed(1)} ${(x + rr).toFixed(1)},${y.toFixed(1)}` +
		`H${(x + w - rr).toFixed(1)}` +
		`Q${(x + w).toFixed(1)},${y.toFixed(1)} ${(x + w).toFixed(1)},${(y + rr).toFixed(1)}` +
		`V${(y + h).toFixed(1)}Z`
	);
}

/** Index of the point nearest to `px` along n evenly spread points from x0 to x1. */
export function nearestIndex(px: number, x0: number, x1: number, n: number): number {
	if (n <= 1) return 0;
	const t = (px - x0) / (x1 - x0);
	return Math.max(0, Math.min(n - 1, Math.round(t * (n - 1))));
}

/** End labels are drawn only when no two are closer than `minGap` px; otherwise the legend carries identity. */
export function endLabelsFit(ys: number[], minGap = 14): boolean {
	const s = [...ys].sort((a, b) => a - b);
	for (let i = 1; i < s.length; i++) if (s[i]! - s[i - 1]! < minGap) return false;
	return true;
}

/** Shortens a label to `max` characters with an ellipsis; the full text stays in the table and tooltip. */
export function truncate(label: string, max: number): string {
	if (max < 2 || label.length <= max) return label;
	return `${label.slice(0, max - 1)}…`;
}
