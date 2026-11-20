import type { LayoutServerLoad } from './$types';
import { alertsSection, rawSnapshot, statusSection } from '#lib/server/loaders.js';
import { themeFrom } from '#lib/server/headers.js';

// No trailing-slash redirect: it would answer before the Access check runs.
export const trailingSlash = 'ignore';

export const load: LayoutServerLoad = async ({ locals, depends, cookies }) => {
	depends('ops:live');
	const ctx = locals.ctx;
	const snap = await rawSnapshot(ctx);
	const [status, alerts] = await Promise.all([
		statusSection(ctx, snap),
		alertsSection(ctx, locals.actor)
	]);
	// Counts only from a complete read: a failed read is "unknown", never 0.
	const active = alerts.ok ? alerts.data.filter((a) => a.active) : null;
	return {
		mode: ctx.mode,
		theme: themeFrom(cookies.get('theme')),
		loadedAt: Date.now(),
		flags: {
			environment: status.data?.environment ?? null,
			maintenance: status.data?.maintenance ?? null,
			counters: snap.data ? (snap.data.seeded ? 'on' : 'off') : null,
			warnings: status.data?.warnings.length ?? null,
			// Flags from an old read are marked, never shown as current.
			statusStale: !status.ok,
			statusAsOf: status.asOf
		},
		alertSummary: {
			active: active?.length ?? null,
			unacked: active ? active.filter((a) => !a.ack).length : null
		}
	};
};
