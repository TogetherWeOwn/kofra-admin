// See https://svelte.dev/docs/kit/types#app.d.ts
import type { AdminContext } from '#lib/server/context.js';

declare global {
	namespace App {
		interface Locals {
			/** The verified Access email, or `local-dev` in the local runtime. */
			actor: string;
			/** The Access subject (stable user id). */
			actorSub: string;
			requestId: string;
			ctx: AdminContext;
		}
	}
}

export {};
