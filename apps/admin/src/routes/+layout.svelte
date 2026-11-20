<script lang="ts">
	import '../app.css';
	import { browser } from '$app/env';
	import { invalidate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { timeUtc } from '#lib/format.js';
	import Icon from '#lib/components/Icon.svelte';
	import type { IconName } from '#lib/icons.js';

	let { data, children } = $props();

	/** Poll period (design §3: one owner, one tab, 10 s). */
	const POLL_MS = 10_000;

	const NAV: { href: '/' | '/alerts' | '/storage' | '/cost'; label: string; icon: IconName }[] = [
		{ href: '/', label: 'Overview', icon: 'layout-dashboard' },
		{ href: '/alerts', label: 'Alerts', icon: 'bell' },
		{ href: '/storage', label: 'Storage', icon: 'database' },
		{ href: '/cost', label: 'Cost', icon: 'receipt-text' }
	];

	let paused = $state(false);
	let hidden = $state(false);
	let menuOpen = $state(false);
	let theme = $state<'light' | 'dark' | 'system'>('system');
	let lastPollFailed = $state(false);

	// Poll while the tab is visible and not paused (WCAG 2.2.2: a way to pause).
	$effect(() => {
		if (!browser || paused || hidden) return;
		const timer = setInterval(async () => {
			try {
				await invalidate('ops:live');
				lastPollFailed = false;
			} catch {
				lastPollFailed = true;
			}
		}, POLL_MS);
		return () => clearInterval(timer);
	});

	$effect(() => {
		if (!browser) return;
		const onVis = () => {
			hidden = document.visibilityState === 'hidden';
			if (!hidden && !paused) invalidate('ops:live');
		};
		document.addEventListener('visibilitychange', onVis);
		const t = document.documentElement.dataset.theme;
		theme = t === 'light' || t === 'dark' ? t : 'system';
		return () => document.removeEventListener('visibilitychange', onVis);
	});

	function cycleTheme() {
		const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
		const shownDark = theme === 'dark' || (theme === 'system' && dark);
		theme = shownDark ? 'light' : 'dark';
		document.documentElement.dataset.theme = theme;
		document.cookie = `theme=${theme}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
	}

	// Announce only alert changes, never the poll itself.
	let announced = $state('');
	let lastCount: number | null = null;
	$effect(() => {
		const n = data.alertSummary.unacked;
		if (lastCount !== null && n !== lastCount) {
			announced =
				n === 0
					? 'No unacknowledged alerts.'
					: `${n} unacknowledged ${n === 1 ? 'alert' : 'alerts'}.`;
		}
		lastCount = n;
	});

	const current = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
</script>

<a class="skip" href="#main">Skip to content</a>
<div class="app">
	<aside class="side" class:is-open={menuOpen} id="side" aria-label="Admin navigation">
		<div class="side-top">
			<a class="logo" href={resolve('/')} aria-label="Kofra admin, overview">
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<rect x="2" y="2" width="20" height="20" rx="4" fill="#1f4fd1" /><path
						d="M8 6.5v11M8 12l6.5-5.5M10.2 10.2 15.5 17.5"
						stroke="#fff"
						stroke-width="2.2"
						fill="none"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				</svg><span>Kofra</span>
			</a>
			<span class="side-tag">Admin</span>
		</div>
		<nav aria-label="Pages">
			<ul>
				{#each NAV as item (item.href)}
					<li>
						<a
							href={resolve(item.href)}
							aria-current={current(item.href) ? 'page' : undefined}
							onclick={() => (menuOpen = false)}
						>
							<Icon name={item.icon} />{item.label}
							{#if item.href === '/alerts' && data.alertSummary.unacked > 0}
								<span class="nav-count">
									<Icon name="octagon-alert" />{data.alertSummary.unacked}<span class="sr">
										unacknowledged
									</span>
								</span>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
		</nav>
		<ul class="side-foot">
			<li>Signed in as <span class="mono">{data.actor}</span></li>
			<li>Data: {data.mode === 'mock' ? 'sample' : 'live'}</li>
		</ul>
	</aside>
	<div class="app-main">
		<header class="topbar">
			<button
				class="side-btn"
				type="button"
				aria-expanded={menuOpen}
				aria-controls="side"
				onclick={() => (menuOpen = !menuOpen)}
			>
				<Icon name="menu" /><span class="sr">Navigation</span>
			</button>
			<dl class="flags" aria-label="Service flags">
				<div>
					<dt>Environment</dt>
					<dd>{data.flags.environment ?? '–'}</dd>
				</div>
				<div>
					<dt>Maintenance</dt>
					<dd>{data.flags.maintenance ?? '–'}</dd>
				</div>
				<div>
					<dt>Usage counters</dt>
					<dd>{data.flags.counters ?? '–'}</dd>
				</div>
				<div>
					<dt>Config warnings</dt>
					<dd>{data.flags.warnings}</dd>
				</div>
			</dl>
			<div class="top-r">
				<span class="live" class:tone-warning={lastPollFailed}>
					<Icon name={paused || hidden ? 'clock' : 'activity'} />
					{#if paused}Updates paused{:else if lastPollFailed}Update failed{:else}Updated {timeUtc(
							data.loadedAt
						)}{/if}
				</span>
				<button
					class="icon-btn"
					type="button"
					aria-pressed={paused}
					onclick={() => (paused = !paused)}
				>
					<Icon name="refresh-cw" />{paused ? 'Resume updates' : 'Pause updates'}
				</button>
				<button class="icon-btn" type="button" onclick={cycleTheme}>
					<Icon name={theme === 'dark' ? 'sun' : 'moon'} /><span>Theme</span>
				</button>
			</div>
		</header>
		<main id="main" class="app-content" tabindex="-1">
			{#if data.mode === 'mock'}
				<p class="sample" role="note">
					<Icon name="info" /><span>
						<strong>Sample data.</strong> Every figure on these pages is generated. Live figures replace
						them when the service's read endpoints are deployed and this app's data source is switched
						to live.
					</span>
				</p>
			{/if}
			{@render children()}
		</main>
	</div>
</div>
<div class="sr" aria-live="polite" aria-atomic="true">{announced}</div>
