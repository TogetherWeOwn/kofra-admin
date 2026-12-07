# Architecture

Kofra Admin is one SvelteKit app (`apps/admin`) built with `@sveltejs/adapter-cloudflare` and deployed as its own Cloudflare Worker. Pages are server-rendered and all data is read on the server; the browser only calls this app's own routes and never sees a token.

## Trust boundary

Cloudflare Access guards the host, and the Worker checks Access's signed token on every request itself (`apps/admin/src/lib/server/access.ts`: RS256 against the team's certs, `iss`, `aud`, `exp`, `nbf`, and the email against `ALLOWED_EMAILS`). Anything else is 403. Settings: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ALLOWED_EMAILS` (secret). `DEV_AUTH=local` skips the check for loopback hosts only; it is set by the local test runtime and never deployed.

The CSP (`apps/admin/src/lib/csp.ts`) allows no inline script, no other origin, and one inline style: SvelteKit's route announcer, by its exact hash. Charts are SVG with attributes only. Pages, static assets and error responses carry `X-Robots-Tag: noindex` (see `apps/admin/src/lib/noindex.ts` for the two framework responses that cannot).

## Data

- Shapes: `apps/admin/src/lib/server/contract.ts`; fixtures from the storage service's own tests: `apps/admin/src/lib/server/fixtures/pr156.ts`.
- Refresh classes: snapshot, status and alerts 10 s; buckets 5 min; cost 10 min. The browser polls every 10 s while the tab is visible and polling is not paused. A failed read keeps the last good value and marks it stale.
- `/_admin/status` counts tables while the service's usage counters are off, so in live mode it is read only after a fresh snapshot says the counters are on.
- Ingest rates are the difference between two snapshots (the service keeps totals, not rates).
- `/_admin/cost` returns the cost meter's JSON as written; every field the dashboard reads is optional and a missing one shows as `–`.

## Alerts and acknowledgements

Alert rules and firing state stay in the alert lane's database; this app reads them and keeps no copy. An acknowledgement applies to the alert's current run (`active_since`), so an alert that fires again needs a new one. Acknowledgements and an append-only audit row (time, Access email, action, target, result, request id) go to the operator database (`OPS_DB` D1 binding; tables created on first use, see `OPS_SCHEMA`). Without `OPS_DB` they are kept in memory, which is only for local runs.

## Deployment

`apps/admin/wrangler.jsonc` holds no account-specific value. `node scripts/deploy.ts staging|production` (run by `release.yml`) builds, then patches the build's generated Wrangler config with the host (custom domain), the Access settings and the bindings, and deploys that. The values live on the GitHub environment of the same name, never in this repository:

- Variables: `ADMIN_WORKER` (Worker name), `ADMIN_HOST`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `DATA_SOURCE` and `OPS_DB_ID`; with `DATA_SOURCE=live` also `STORAGE_SERVICE`, `STORAGE_ADMIN_HOST` and `ALERTS_DB_ID`.
- Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `ALLOWED_EMAILS`; with `DATA_SOURCE=live` also `ADMIN_READ_TOKEN`.

The script stops before building and names any that are missing. `--dry-run` checks the patched config without uploading. Requirements: Cloudflare Access on the host, owner emails only; `workers_dev` and `preview_urls` off (the script forces both).

## Shared UI

Shared components and tokens will come from `@kofra/ui` and `@kofra/tokens` in the public `kofra-web` repository.
