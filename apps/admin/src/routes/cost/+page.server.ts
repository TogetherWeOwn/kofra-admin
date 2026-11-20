import type { PageServerLoad } from './$types';
import { costSection } from '#lib/server/loaders.js';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('ops:live');
	return { cost: await costSection(locals.ctx) };
};
