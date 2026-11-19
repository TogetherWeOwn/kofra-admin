# kofra-admin

Private. The owner's operations dashboard for Kofra: live operations, alerts, storage, cost, drills and the
admin audit log. It will run as its own Cloudflare Worker behind Cloudflare Access, owner only.

**Status:** foundations only. `apps/admin` serves an unstyled placeholder page. Pages, static assets and
error responses carry `X-Robots-Tag: noindex` (see `src/lib/noindex.ts` for the two framework responses that
cannot). Nothing is deployed.

## Layout

| Path         | Package        | What it is                                         |
| ------------ | -------------- | -------------------------------------------------- |
| `apps/admin` | `@kofra/admin` | Admin app; server-rendered, all data on the server |

Stack: SvelteKit 3, Svelte 5 (runes), TypeScript (strict), Vite, `@sveltejs/adapter-cloudflare` on Cloudflare
Workers. Tests use Vitest and Playwright. Linting uses ESLint, Prettier and svelte-check. Shared components
and tokens will come from `@kofra/ui` and `@kofra/tokens` in the public `kofra-web` repository.

## Development

Requires Node 24 (see `.node-version`) and pnpm 10.

```sh
pnpm install
pnpm --filter @kofra/admin dev   # run the app with Vite

pnpm run lint       # prettier --check and eslint
pnpm run format     # prettier --write
pnpm run check      # wrangler types, svelte-kit sync, svelte-check
pnpm run test:unit  # vitest
pnpm run build      # production build
pnpm run test:e2e   # Playwright smoke test against the built app in the local Workers runtime
```

Before the first `test:e2e`, install the browser: `pnpm --filter @kofra/admin exec playwright install chromium`.

## Deployment

Not enabled. The Worker name in `apps/admin/wrangler.jsonc` is a placeholder and there is no deploy
workflow. Before any deploy: Cloudflare Access on the admin host, the Worker's own Access JWT check,
and `workers_dev` / `preview_urls` kept off.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## Licence

All rights reserved. No licence is granted.
