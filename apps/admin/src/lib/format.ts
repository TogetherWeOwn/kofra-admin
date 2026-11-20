// Number and time formatting. Binary units for sizes (the service's limits are
// binary), UTC times, units always written.

const BYTE_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'] as const;

export function bytes(n: number | null | undefined, digits = 2): string {
	if (n === null || n === undefined || !Number.isFinite(n)) return '–';
	const sign = n < 0 ? '−' : '';
	let v = Math.abs(n);
	let i = 0;
	while (v >= 1024 && i < BYTE_UNITS.length - 1) {
		v /= 1024;
		i++;
	}
	const places = (x: number) =>
		i === 0 ? 0 : x >= 100 ? 0 : x >= 10 ? Math.min(1, digits) : digits;
	// Round first, then promote: 1,048,575 B is "1.00 MiB", not "1024 KiB".
	let text = v.toFixed(places(v));
	if (Number(text) >= 1024 && i < BYTE_UNITS.length - 1) {
		v /= 1024;
		i++;
		text = v.toFixed(places(v));
	}
	return `${sign}${text} ${BYTE_UNITS[i]}`;
}

const intFmt = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

export function int(n: number | null | undefined): string {
	if (n === null || n === undefined || !Number.isFinite(n)) return '–';
	return intFmt.format(n).replace('-', '−');
}

/** 1,284 / 12.9K / 4.2M for axis ticks and compact tiles. */
export function compact(n: number): string {
	const a = Math.abs(n);
	if (a >= 1e6) return `${trim((n / 1e6).toFixed(a >= 1e7 ? 0 : 1))}M`;
	if (a >= 1e3) {
		const k = trim((n / 1e3).toFixed(a >= 1e4 ? 0 : 1));
		// Round first, then promote: 999,950 is "1M", not "1000K".
		return Math.abs(Number(k)) >= 1000 ? `${trim((n / 1e6).toFixed(1))}M` : `${k}K`;
	}
	if (a > 0 && a < 1) return String(+n.toPrecision(2));
	if (a < 10 && a % 1 !== 0) return trim(n.toFixed(1));
	return n.toFixed(0);
}

function trim(s: string): string {
	return s.replace(/\.0$/, '');
}

export function usd(n: number | null | undefined, digits = 2): string {
	if (n === null || n === undefined || !Number.isFinite(n)) return '–';
	const s = Math.abs(n)
		.toFixed(digits)
		.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
	return `${n < 0 ? '−' : ''}$${s}`;
}

/** A duration in ms as "4 min", "7 h 12 min", "3 d 2 h". */
export function duration(ms: number | null | undefined): string {
	if (ms === null || ms === undefined || !Number.isFinite(ms)) return '–';
	const s = Math.max(0, Math.round(ms / 1000));
	if (s < 60) return `${s} s`;
	const m = Math.floor(s / 60);
	if (m < 60) return `${m} min`;
	const h = Math.floor(m / 60);
	if (h < 48) return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
	const d = Math.floor(h / 24);
	return h % 24 ? `${d} d ${h % 24} h` : `${d} d`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "14:05:09 UTC". */
export function timeUtc(ms: number | null | undefined): string {
	if (ms === null || ms === undefined || !Number.isFinite(ms)) return '–';
	const d = new Date(ms);
	return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "19 Nov 14:05 UTC". */
export function dateTimeUtc(ms: number | null | undefined): string {
	if (ms === null || ms === undefined || !Number.isFinite(ms)) return '–';
	const d = new Date(ms);
	return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

/** "19 Nov" from "2026-11-19". */
export function shortDate(iso: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	if (!m) return iso;
	return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}`;
}

/** "14:00" for an hour number (UnixMs / 3.6e6). */
export function hourLabel(hour: number): string {
	return `${pad(new Date(hour * 3_600_000).getUTCHours())}:00`;
}

export function percent(n: number | null | undefined, digits = 0): string {
	if (n === null || n === undefined || !Number.isFinite(n)) return '–';
	return `${(n * 100).toFixed(digits)} %`;
}
