# Development

## First checkout

Requires Node 24 and the Vite+ CLI (`vp`). `vp` runs the pnpm version pinned in `package.json`.

```sh
vp i                                   # install
vp run dev                             # the admin app with Vite, on mock data
vp check                               # format and lint
vp run typecheck                       # wrangler types, svelte-kit sync, svelte-check
vp run test                            # unit tests (Vitest) and the repo's own tests
vp run build                           # production build
vp run --filter @kofra/admin test:e2e  # Playwright + axe against the built app in the local Workers runtime
```

Before the first `test:e2e`, install the browser: `vp exec --filter @kofra/admin playwright install chromium`.

CI runs the same commands: `vp check`, `vp run typecheck`, `vp run build`, the unit tests and the Playwright suite.

## Data sources

`DATA_SOURCE` selects where the figures come from. Everything is read on the server; the browser only calls this app's own routes and never sees a token.

- `mock` (default): generated sample data (`apps/admin/src/lib/server/mock.ts`), passed through the same parsers as live data. Every page says so. Needs nothing.
- `live`: `GET /_admin/ops-snapshot`, `/_admin/usage/buckets`, `/_admin/cost` and `/_admin/status` on the storage service, and the alert lane's `alerts` table. Needs the `STORAGE` service binding, `STORAGE_ADMIN_HOST` (the service's `ADMIN_HOST`), the `ADMIN_READ_TOKEN` secret (the service's read-only admin token) and the `ALERTS_DB` D1 binding (read only).

Local secrets go in `apps/admin/.dev.vars`, which is gitignored. Never commit `.env` or `.dev.vars` files, or production configuration values.

## Ports

`vp run dev` serves the app on a port derived from the worktree path and prints it; `vp run --filter @kofra/admin dev` alone uses 5173. The e2e suite starts `wrangler dev` on 4175 (with `DEV_AUTH=local`) and 4176 (without it, as deployed), with inspector ports 9331 and 9332.

## Dev container

`.devcontainer/` installs Node 24, the GitHub CLI and `vp`, then runs `vp i` and installs Playwright's Chromium. Open the repository in a codespace or with the Dev Containers extension, then run `vp run dev`.
