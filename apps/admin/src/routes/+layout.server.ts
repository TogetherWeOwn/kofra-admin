import type { LayoutServerLoad } from './$types';
import { alertsSection, rawSnapshot, statusSection } from '#lib/server/loaders.js';

export const load: LayoutServerLoad = async ({ locals, depends }) => {
	depends('ops:live');
	const ctx = locals.ctx;
	const snap = await rawSnapshot(ctx);
	const [status, alerts] = await Promise.all([statusSection(ctx, snap), alertsSection(ctx)]);
	const active = alerts.data?.filter((a) => a.active) ?? [];
	return {
		mode: ctx.mode,
		actor: locals.actor,
		loadedAt: Date.now(),
		flags: {
			environment: status.data?.environment ?? null,
			maintenance: status.data?.maintenance ?? null,
			counters: snap.data ? (snap.data.seeded ? 'on' : 'off') : null,
			warnings: status.data?.warnings.length ?? 0
		},
		alertSummary: {
			ok: alerts.ok,
			active: active.length,
			unacked: active.filter((a) => !a.ack).length,
			pagesUnacked: active.filter((a) => !a.ack && a.severity === 'page').length
		}
	};
};
