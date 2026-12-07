# Testing

## What to test

- **Proof is not a permanent test.** Every fix needs proof in the PR: a repro, a temporary test, or before/after captures. Zero new tests is a valid outcome for a narrow fix.
- **Keep bar.** Commit a new test only when it catches a realistic regression that types, lint and existing tests miss, and the owner would be misled or locked out by it, or it guards the Access check, the CSP, stale and missing data handling, or the audit log.
- **Leave out:** copy, spacing and chart styling, trivial formatting, mock-call mirrors, and dev tooling.
- **Extend before you add.** Add a row to an existing table before writing a new test; test at the lowest layer that fails on `main`.

## Suites

- Unit tests: Vitest, `apps/admin/src/**/*.spec.ts`, run with `vp run test`. Live and mock data go through the same parsers, so parser and derivation tests use the storage service's own fixtures (`apps/admin/src/lib/server/fixtures/pr156.ts`).
- End-to-end: Playwright with axe, `apps/admin/e2e/*.test.ts`, run with `vp run --filter @kofra/admin test:e2e`. It runs against the built Worker in the local Workers runtime (`wrangler dev`), so static-asset headers from `_headers` apply as in production. One server has `DEV_AUTH=local` so the pages can be tested; the other runs as deployed, so every request must carry a valid Access token.
- No retries: a flaky test must fail, never pass silently.
