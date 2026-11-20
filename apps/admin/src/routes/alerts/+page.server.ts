import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { alertsSection } from '#lib/server/loaders.js';
import { forget } from '#lib/server/context.js';
import { KEY_MAX, NOTE_MAX } from '#lib/server/alerts.js';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('ops:live');
	return { alerts: await alertsSection(locals.ctx, locals.actor) };
};

export const actions: Actions = {
	/** Acknowledge the current run of an active alert, with an optional note. */
	ack: async ({ request, locals }) => {
		const form = await request.formData();
		const key = String(form.get('key') ?? '');
		const since = Number(form.get('since'));
		// Control characters become spaces: the note is shown as plain text only.
		const note = [...String(form.get('note') ?? '')]
			.map((c) => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 ? ' ' : c))
			.join('')
			.trim();
		if (!key || key.length > KEY_MAX || !Number.isSafeInteger(since)) {
			return fail(400, { key, error: 'The request did not name an alert.' });
		}
		if (note.length > NOTE_MAX)
			return fail(400, { key, error: `The note is longer than ${NOTE_MAX} characters.` });
		// Only an alert that is active now, in the run the page showed, can be acknowledged.
		const ctx = locals.ctx;
		let current;
		try {
			current = (await ctx.alerts.list(Date.now(), 0)).find((a) => a.key === key);
		} catch {
			return fail(503, { key, error: 'The alert state could not be read. Try again.' });
		}
		if (!current || !current.active || current.active_since !== since) {
			return fail(409, {
				key,
				error: 'This alert has changed since the page loaded. Reload and try again.'
			});
		}
		try {
			const added = await ctx.acks.ack(
				{ alert_key: key, run_since: since, acked_at: Date.now(), acked_by: locals.actor, note },
				{ requestId: locals.requestId, actorSub: locals.actorSub }
			);
			forget(`${ctx.mode}:alerts`);
			return { key, done: added ? 'Acknowledged.' : 'It was already acknowledged.' };
		} catch {
			return fail(503, { key, error: 'The acknowledgement could not be stored. Try again.' });
		}
	}
};
