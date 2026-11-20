// Turns the service's responses into what the pages show. Pure functions.

import type { OpsSnapshot, ServiceStatus, UsageHour } from './contract.js';
import type { AlertView } from './alerts.js';
import type {
	AlertItem,
	HourPoint,
	OpsView,
	ProviderView,
	StageView,
	StatusView,
	Tone
} from '#lib/view.js';

const HOUR = 3_600_000;

/** Thresholds for the oldest waiting row of each stage (service levels §2.3, alert lane). */
export const STAGE_LIMITS = {
	post: { warnMs: 1 * HOUR, critMs: 6 * HOUR, target: 'Oldest waiting ≤ 6 h' },
	verify: { warnMs: 1 * HOUR, critMs: 12 * HOUR, target: 'Lag ≤ 1 h; alert at 12 h' },
	release: { warnMs: 6 * HOUR, critMs: 24 * HOUR, target: 'Oldest waiting ≤ 24 h' }
} as const;

export const TONE_WORD: Record<Tone, string> = {
	good: 'OK',
	warning: 'Late',
	critical: 'Over limit',
	muted: 'Idle'
};

function stageTone(oldestMs: number | null, warnMs: number, critMs: number): Tone {
	if (oldestMs === null) return 'muted';
	if (oldestMs > critMs) return 'critical';
	if (oldestMs > warnMs) return 'warning';
	return 'good';
}

/**
 * The hour under way: by the snapshot's clock, or the service's current hour
 * when it rolled between reading the clock and the counters.
 */
function clockHour(snap: OpsSnapshot): number {
	return Math.max(Math.floor(snap.now / HOUR), snap.counters.current.hour);
}

/**
 * The hour under way by the clock, and what has happened in it so far. The
 * service files its `current` hour only when the next event arrives, so after
 * a quiet spell `current` is an older, finished hour: it is then history and
 * nothing has happened this hour yet.
 */
export function thisHour(snap: OpsSnapshot): UsageHour {
	const nowHour = clockHour(snap);
	const c = snap.counters.current;
	return c.hour === nowHour
		? c
		: { hour: nowHour, posts: 0, verifies: 0, releases: 0, dead: 0, failures: 0 };
}

/** The last `count` completed hours, oldest first, zero-filled (an hour without events has no row). */
export function fillHours(snap: OpsSnapshot, count: number): HourPoint[] {
	const current = clockHour(snap);
	const byHour = new Map(snap.hours.map((h) => [h.hour, h]));
	// A finished hour the service still holds as its `current` one.
	const held = snap.counters.current;
	if (held.hour > 0 && held.hour < current && !byHour.has(held.hour)) byHour.set(held.hour, held);
	const out: HourPoint[] = [];
	for (let h = current - count; h < current; h++) {
		const r = byHour.get(h);
		out.push({
			hour: h,
			posts: r?.posts ?? 0,
			verifies: r?.verifies ?? 0,
			releases: r?.releases ?? 0,
			failures: r?.failures ?? 0,
			dead: r?.dead ?? 0
		});
	}
	return out;
}

export function opsView(snap: OpsSnapshot, hours = 48): OpsView {
	const c = snap.counters;
	const filled = fillHours(snap, hours);
	const last = filled.at(-1);
	const now = thisHour(snap);
	// Fraction of the current hour elapsed; a pace is shown only after 5 min.
	const elapsed = (snap.now - now.hour * HOUR) / HOUR;
	const pace = (n: number) => (elapsed >= 5 / 60 && elapsed <= 1 ? Math.round(n / elapsed) : null);

	const stage = (
		id: StageView['id'],
		label: string,
		lastHour: number,
		current: number,
		backlog: number,
		oldestMs: number | null
	): StageView => {
		const lim = STAGE_LIMITS[id];
		const tone = stageTone(oldestMs, lim.warnMs, lim.critMs);
		return {
			id,
			label,
			lastHour,
			pacePerHour: pace(current),
			backlog,
			oldestMs,
			tone,
			toneWord: backlog === 0 && oldestMs === null ? 'Empty' : TONE_WORD[tone],
			target: lim.target
		};
	};

	const deadRows = c.outbox_dead;
	const errTone: Tone = deadRows > 0 ? 'critical' : (last?.failures ?? 0) > 0 ? 'warning' : 'good';
	return {
		now: snap.now,
		seeded: snap.seeded,
		liveObjects: snap.live_objects,
		liveBytes: snap.live_bytes,
		extentsCreated: c.extents_unreleased + c.extents_released + c.extents_deleted,
		unreleasedBytes: c.unreleased_bytes,
		unreleasedExtents: c.extents_unreleased,
		stages: [
			stage('post', 'Post', last?.posts ?? 0, now.posts, c.outbox_post, snap.oldest_due_ms.post),
			stage(
				'verify',
				'Verify',
				last?.verifies ?? 0,
				now.verifies,
				c.outbox_verify,
				snap.oldest_due_ms.verify
			),
			stage(
				'release',
				'Release',
				last?.releases ?? 0,
				now.releases,
				c.outbox_release,
				snap.oldest_due_ms.release
			)
		],
		errors: {
			failuresLastHour: last?.failures ?? 0,
			deadLastHour: last?.dead ?? 0,
			failuresThisHour: now.failures,
			deadRows,
			tone: errTone,
			toneWord: deadRows > 0 ? `${deadRows} dead` : errTone === 'warning' ? 'Retrying' : 'OK'
		},
		outbox: [
			{ stage: 'Post', count: c.outbox_post },
			{ stage: 'Verify', count: c.outbox_verify },
			{ stage: 'Release', count: c.outbox_release },
			{ stage: 'Dead', count: c.outbox_dead }
		],
		hours: filled,
		recount: {
			running: snap.recount.running,
			table: snap.recount.table,
			lastFinishedAt: snap.last_recount?.finished_at ?? null,
			lastDrift: snap.last_recount?.drift ?? null
		}
	};
}

export function statusView(s: ServiceStatus, now: number): StatusView {
	const providers: ProviderView[] = s.providers.map((p) => {
		const cooling = p.cooling && p.cooldown_until > now;
		const tone: Tone = !p.enabled ? 'muted' : cooling || !p.healthy ? 'critical' : 'good';
		const state = !p.enabled
			? 'Disabled'
			: cooling
				? 'Cooling'
				: !p.healthy
					? 'Unhealthy'
					: 'Healthy';
		return {
			id: p.id,
			backbone: p.backbone,
			enabled: p.enabled,
			release: p.release,
			held: p.held,
			maxConns: p.max_conns,
			failures: p.failures,
			coolingUntil: cooling ? p.cooldown_until : null,
			tone,
			state,
			reason: p.reason
		};
	});
	const backbones = new Map<string, boolean>();
	for (const p of providers) {
		if (!p.enabled) continue;
		backbones.set(p.backbone, (backbones.get(p.backbone) ?? false) || p.tone === 'good');
	}
	return {
		environment: s.environment,
		maintenance: s.maintenance,
		counters: s.usage_counters,
		warnings: s.config_warnings,
		lastDispatchAt: s.last_dispatch_at,
		requiredBackbones: s.required_backbones,
		hot: {
			pinned: s.hot.pinned_bytes,
			evictable: s.hot.evictable_bytes,
			cap: s.hot.cap_bytes,
			lowWatermark: s.hot.low_watermark_bytes
		},
		providers,
		backbonesHealthy: [...backbones.values()].filter(Boolean).length,
		backbonesTotal: backbones.size
	};
}

export function alertItems(alerts: AlertView[], actor: string, ackKnown = true): AlertItem[] {
	return alerts
		.map((a) => ({
			key: a.key,
			severity: a.severity === 'page' ? ('page' as const) : ('info' as const),
			title: a.title,
			detail: a.detail,
			source: a.source,
			active: a.active,
			activeSince: a.active_since,
			lastSeenAt: a.last_seen_at,
			resolvedAt: a.resolved_at,
			ack: a.ack ? { byYou: a.ack.acked_by === actor, at: a.ack.acked_at, note: a.ack.note } : null,
			ackKnown
		}))
		.sort((x, y) => {
			// Active first; unacknowledged pages before the rest; newest first.
			const rank = (a: AlertItem) =>
				(a.active ? 0 : 4) + (a.ack ? 2 : 0) + (a.severity === 'page' ? 0 : 1);
			return rank(x) - rank(y) || (y.activeSince ?? y.lastSeenAt) - (x.activeSince ?? x.lastSeenAt);
		});
}
