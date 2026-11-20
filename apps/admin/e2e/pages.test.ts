import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PAGES = [
	{ path: '/', h1: 'Overview' },
	{ path: '/alerts', h1: 'Alerts' },
	{ path: '/storage', h1: 'Storage' },
	{ path: '/cost', h1: 'Cost' }
];

/** Collects console errors and CSP violations while a page is used. */
function watch(page: Page) {
	const problems: string[] = [];
	page.on('console', (m) => {
		if (m.type() === 'error') problems.push(m.text());
	});
	page.on('pageerror', (e) => problems.push(e.message));
	return problems;
}

for (const scheme of ['light', 'dark'] as const) {
	for (const p of PAGES) {
		test(`${p.path} (${scheme}): no serious accessibility findings, no CSP violations`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme: scheme });
			const problems = watch(page);
			await page.goto(p.path);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(p.h1);
			// Wait for hydration so the client side is checked too.
			await page.waitForFunction(() => document.querySelector('[aria-live="polite"]') !== null);
			const result = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
				.analyze();
			const serious = result.violations.filter(
				(v) => v.impact === 'serious' || v.impact === 'critical'
			);
			expect(
				serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
				'serious or critical axe findings'
			).toEqual([]);
			expect(problems, 'console errors (CSP violations are reported here)').toEqual([]);
		});
	}
}

test('every page says the data is sample data', async ({ page }) => {
	for (const p of PAGES) {
		await page.goto(p.path);
		await expect(page.getByRole('note').filter({ hasText: 'Sample data.' })).toBeVisible();
	}
});

test('the navigation marks the current page', async ({ page }) => {
	await page.goto('/storage');
	const nav = page.getByRole('navigation', { name: 'Pages' });
	await expect(nav.getByRole('link', { name: 'Storage' })).toHaveAttribute('aria-current', 'page');
	await nav.getByRole('link', { name: /Cost/ }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cost');
	await expect(nav.getByRole('link', { name: /Cost/ })).toHaveAttribute('aria-current', 'page');
});

test('overview shows pipeline, providers, queues and alerts', async ({ page }) => {
	await page.goto('/');
	for (const stage of ['post', 'verify', 'release']) {
		await expect(page.locator(`[data-stage="${stage}"]`)).toContainText('Backlog');
	}
	await expect(page.getByRole('heading', { name: 'Providers' })).toBeVisible();
	await expect(page.getByRole('table').filter({ hasText: 'Outbox stage' })).toContainText('Verify');
	await expect(page.getByRole('heading', { name: 'Active alerts' })).toBeVisible();
	// Status is never colour alone: a word goes with every badge.
	await expect(page.locator('[data-stage="verify"] .badge')).toHaveText(/\w+/);
});

test('polls every 10 seconds and can be paused', async ({ page }) => {
	await page.clock.install();
	await page.goto('/');
	await page.waitForFunction(() => document.querySelector('[aria-live="polite"]') !== null);
	const poll = page.waitForRequest((r) => r.url().includes('__data.json'));
	await page.clock.runFor(10_500);
	await poll;
	await page.getByRole('button', { name: 'Pause updates' }).click();
	await expect(page.getByText('Updates paused')).toBeVisible();
	let polled = false;
	page.on('request', (r) => {
		if (r.url().includes('__data.json')) polled = true;
	});
	await page.clock.runFor(35_000);
	expect(polled).toBe(false);
	await page.getByRole('button', { name: 'Resume updates' }).click();
	const again = page.waitForRequest((r) => r.url().includes('__data.json'));
	await page.clock.runFor(10_500);
	await again;
});

test('a chart has a table view and can be read with the keyboard', async ({ page }) => {
	await page.goto('/cost');
	await page.waitForFunction(() => document.querySelector('[aria-live="polite"]') !== null);
	const fig = page.locator('figure').filter({ hasText: 'Cost per day' });
	await expect(fig.getByRole('table')).toBeHidden();
	await fig.getByRole('button', { name: 'Show table' }).click();
	await expect(fig.getByRole('table')).toBeVisible();
	await expect(fig.getByRole('columnheader', { name: 'Workers' })).toBeVisible();
	const plot = fig.getByRole('img');
	await plot.focus();
	await page.keyboard.press('ArrowLeft');
	await expect(fig.locator('.tip-title')).toHaveText(/\d+ \w{3}/);
});

test('an active alert can be acknowledged once, with a note', async ({ page }) => {
	await page.goto('/alerts');
	await page.waitForFunction(() => document.querySelector('[aria-live="polite"]') !== null);
	const item = page.locator('[data-alert="cron:dead-rows"]');
	await expect(item).toContainText('Acknowledged');
	await item.getByLabel('Note (optional)').fill('looking at it');
	await item.getByRole('button', { name: /Acknowledge/ }).click();
	await expect(page.getByRole('status')).toHaveText(/Acknowledged\.|already acknowledged/);
	await expect(item).toContainText('local-dev');
	await expect(item).toContainText('looking at it');
	await expect(item.getByRole('button', { name: /Acknowledge/ })).toHaveCount(0);
});

test('an acknowledgement for a run that is not active is refused', async ({ page, request }) => {
	await page.goto('/alerts');
	const res = await request.post('/alerts?/ack', {
		form: { key: 'cron:verify-backlog', since: '1', note: '' },
		headers: { origin: 'http://127.0.0.1:4175', 'x-sveltekit-action': 'true' }
	});
	const body = await res.json();
	expect(body.type).toBe('failure');
	expect(body.status).toBe(409);
});

test('the theme switch persists across a reload, rendered by the server', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await page.goto('/');
	await page.waitForFunction(() => document.querySelector('[aria-live="polite"]') !== null);
	await page.getByRole('button', { name: 'Theme' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('on a narrow screen the navigation opens from the menu button', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	await page.waitForFunction(() => document.querySelector('[aria-live="polite"]') !== null);
	const nav = page.getByRole('navigation', { name: 'Pages' });
	await expect(nav).toBeHidden();
	await page.getByRole('button', { name: 'Navigation' }).click();
	await expect(nav).toBeVisible();
});
