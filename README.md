# kofra-admin

Private. The owner's operations dashboard for Kofra: live operations, alerts, storage, cost, drills and the
admin audit log. It will run as its own Cloudflare Worker behind Cloudflare Access, owner only.

**Status:** MVP pages built: Overview (pipeline, providers, queues, errors, hot tier), Alerts (with acknowledge),
Storage (per bucket) and Cost. Data comes from sample data in the exact shapes of the service's admin read endpoints
until those are deployed; the live adapter is in place behind `DATA_SOURCE=live`. Pages, static assets and error
responses carry `X-Robots-Tag: noindex` (see `src/lib/noindex.ts` for the two framework responses that cannot).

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
pnpm run test:e2e   # Playwright + axe against the built app in the local Workers runtime
```

Before the first `test:e2e`, install the browser: `pnpm --filter @kofra/admin exec playwright install chromium`.

## Data sources

`DATA_SOURCE` selects where the figures come from. Everything is read on the server; the browser only calls this
app's own routes and never sees a token.

| `DATA_SOURCE`    | Reads                                                                                                                                                | Needs                                                                                                                                                                             |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mock` (default) | Generated sample data (`src/lib/server/mock.ts`), passed through the same parsers as live data. Every page says so.                                  | Nothing                                                                                                                                                                           |
| `live`           | `GET /_admin/ops-snapshot`, `/_admin/usage/buckets`, `/_admin/cost` and `/_admin/status` on the storage service, and the alert lane's `alerts` table | `STORAGE` service binding, `STORAGE_ADMIN_HOST` (the service's `ADMIN_HOST`), `ADMIN_READ_TOKEN` secret (the service's read-only admin token), `ALERTS_DB` D1 binding (read only) |

- Shapes: `src/lib/server/contract.ts`; fixtures from the service's own tests: `src/lib/server/fixtures/pr156.ts`.
- Refresh classes: snapshot, status and alerts 10 s; buckets 5 min; cost 10 min. The browser polls every 10 s while
  the tab is visible and polling is not paused. A failed read keeps the last good value and marks it stale.
- `/_admin/status` counts tables while the service's usage counters are off, so in live mode it is read only after a
  fresh snapshot says the counters are on.
- Ingest rates are the difference between two snapshots (the service keeps totals, not rates).

### Cost report (version 1)

`/_admin/cost` returns the cost meter's JSON as written. The dashboard reads these fields; each is optional and a
missing one shows as `–`:

```json
{
	"generated_at": "2026-11-20T00:41:00Z",
	"day": "2026-11-19",
	"month_to_date_usd": 19.13,
	"yesterday_usd": 6.39,
	"run_rate_month_usd": 157.88,
	"projected_month_usd": 36.93,
	"list_month_to_date_usd": 52.34,
	"tb_ingested_month_to_date": 3.424,
	"usd_per_tb_ingested": 5.59,
	"usd_per_1000_extents": 0.05,
	"daily": [
		{
			"date": "2026-11-19",
			"usd": 6.39,
			"by_product": { "workers": 3.1, "r2": 1.9, "d1": 0.7, "queues": 0.6, "other": 0.09 }
		}
	],
	"lines": [{ "name": "workers_cpu_ms", "usd": 15.13, "share": 0.92 }]
}
```

### Alerts and acknowledgements

Alert rules and firing state stay in the alert lane's database; this app reads them and keeps no copy. An
acknowledgement applies to the alert's current run (`active_since`), so an alert that fires again needs a new one.
Acknowledgements and an append-only audit row (time, Access email, action, target, result, request id) go to the
operator database (`OPS_DB` D1 binding; tables created on first use, see `OPS_SCHEMA`). Without `OPS_DB` they are
kept in memory, which is only for local runs.

## Access

Cloudflare Access guards the host, and the Worker checks Access's signed token on every request itself
(`src/lib/server/access.ts`: RS256 against the team's certs, `iss`, `aud`, `exp`, `nbf`, and the email against
`ALLOWED_EMAILS`). Anything else is 403. Settings: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ALLOWED_EMAILS` (secret).
`DEV_AUTH=local` skips the check for loopback hosts only; it is set by the local test runtime and never deployed.

The CSP (`src/lib/csp.ts`) allows no inline script, no other origin, and one inline style: SvelteKit's route
announcer, by its exact hash. Charts are SVG with attributes only.

## Deployment

No deploy workflow. A deploy builds, then patches the build's generated Wrangler config with the host (custom
domain), the Access settings and the bindings, which are kept outside this repository, and deploys that. Requirements:
Cloudflare Access on the host, owner emails only; `workers_dev` and `preview_urls` off.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## Licence

All rights reserved. No licence is granted.
