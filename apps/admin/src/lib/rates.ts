// Rates from two reads of monotonic totals, kept in the browser between polls.
// The service keeps totals, not rates; the difference over the poll window is
// the rate. Nothing is shown until two reads are far enough apart.

export interface Sample {
	at: number;
	values: Record<string, number>;
}

/** Shortest window that gives a rate, and the longest kept. */
export const MIN_WINDOW_MS = 20_000;
export const MAX_WINDOW_MS = 5 * 60_000;

/** Adds a sample (ignoring repeats and clock steps back) and drops old ones. */
export function addSample(samples: Sample[], s: Sample): Sample[] {
	const last = samples.at(-1);
	if (last && s.at <= last.at) return samples;
	return [...samples, s].filter((x) => s.at - x.at <= MAX_WINDOW_MS);
}

/** Per-minute rate of `name` over the kept window, or null. A total that fell (a recount, a restart) gives null. */
export function perMinute(samples: Sample[], name: string): number | null {
	const first = samples[0];
	const last = samples.at(-1);
	if (!first || !last) return null;
	const dt = last.at - first.at;
	if (dt < MIN_WINDOW_MS) return null;
	const a = first.values[name];
	const b = last.values[name];
	if (a === undefined || b === undefined) return null;
	const d = b - a;
	if (d < 0) return null;
	return (d / dt) * 60_000;
}

/** Signed per-minute change (for figures that can fall, like stored bytes). */
export function changePerMinute(samples: Sample[], name: string): number | null {
	const first = samples[0];
	const last = samples.at(-1);
	if (!first || !last) return null;
	const dt = last.at - first.at;
	if (dt < MIN_WINDOW_MS) return null;
	const a = first.values[name];
	const b = last.values[name];
	if (a === undefined || b === undefined) return null;
	return ((b - a) / dt) * 60_000;
}
