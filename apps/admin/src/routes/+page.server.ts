import type { PageServerLoad } from './$types';
import { rawSnapshot, snapshotSection, statusSection, alertsSection } from '#lib/server/loaders.js';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('ops:live');
	const ctx = locals.ctx;
	const snap = await rawSnapshot(ctx);
	const [ops, status, alerts] = await Promise.all([
		snapshotSection(ctx),
		statusSection(ctx, snap),
		alertsSection(ctx, locals.actor)
	]);
	return {
		ops,
		status,
		alerts: { ...alerts, data: alerts.data?.filter((a) => a.active).slice(0, 5) ?? null }
	};
};
