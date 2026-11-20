import type { PageServerLoad } from './$types';
import {
	bucketsSection,
	rawSnapshot,
	snapshotSection,
	statusSection
} from '#lib/server/loaders.js';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('ops:live');
	const ctx = locals.ctx;
	const snap = await rawSnapshot(ctx);
	const [buckets, ops, status] = await Promise.all([
		bucketsSection(ctx),
		snapshotSection(ctx),
		statusSection(ctx, snap)
	]);
	return { buckets, ops, status };
};
