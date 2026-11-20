import { defineConfig } from '@playwright/test';

// End-to-end tests run against the built Worker in the local Workers runtime
// (wrangler dev), so static-asset headers from _headers apply as in production.
// CI's e2e job sets KOFRA_E2E_PREBUILT=1 after downloading the build job's
// output, so it tests that build instead of making a second one.
//
// Two servers run the same build:
// - 4175 with DEV_AUTH=local, which skips the Access check for loopback hosts
//   only, so the pages can be tested;
// - 4176 without it, as deployed: every request must carry a valid Access token.
const prebuilt = process.env.KOFRA_E2E_PREBUILT === '1';
const build = prebuilt ? '' : 'pnpm run build && ';

export default defineConfig({
	testDir: 'e2e',
	forbidOnly: !!process.env.CI,
	// No retries: a flaky test must fail, never pass silently.
	retries: 0,
	// The two servers share one local runtime build; keep requests ordered.
	workers: 1,
	use: { baseURL: 'http://127.0.0.1:4175' },
	webServer: [
		{
			command: `${build}pnpm exec wrangler dev --port 4175 --inspector-port 9331 --persist-to .wrangler/e2e-dev --var DEV_AUTH:local`,
			url: 'http://127.0.0.1:4175',
			// Always start a fresh server, so a stale preview is never tested.
			reuseExistingServer: false,
			timeout: 120_000
		},
		{
			command:
				'pnpm exec wrangler dev --port 4176 --inspector-port 9332 --persist-to .wrangler/e2e-access',
			// Answers 403 when it is up: any response counts as ready.
			url: 'http://127.0.0.1:4176/robots.txt',
			reuseExistingServer: false,
			timeout: 120_000
		}
	]
});
