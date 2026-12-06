# Testing

## What to test

TODO(owner): the keep bar for new tests, and what is not worth testing.

## Suites

- Unit tests: Vitest, `apps/admin/src/**/*.spec.ts`, run with `vp run test`. Live and mock data go through the same parsers, so parser and derivation tests use the storage service's own fixtures (`apps/admin/src/lib/server/fixtures/pr156.ts`).
- End-to-end: Playwright with axe, `apps/admin/e2e/*.test.ts`, run with `vp run --filter @kofra/admin test:e2e`. It runs against the built Worker in the local Workers runtime (`wrangler dev`), so static-asset headers from `_headers` apply as in production. One server has `DEV_AUTH=local` so the pages can be tested; the other runs as deployed, so every request must carry a valid Access token.
- No retries: a flaky test must fail, never pass silently.
