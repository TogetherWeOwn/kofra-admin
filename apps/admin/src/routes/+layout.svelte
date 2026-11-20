<script lang="ts">
	import '../app.css';
	import { browser } from '$app/env';
	import { invalidate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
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
	/** Why the last poll did not update the page, or null. */
	let pollProblem = $state<string | null>(null);
	let stopped = $state(false);

	let inFlight = $state(false);
	/** Set once the browser has taken over: polling can only run after this. */
	let hydrated = $state(false);
	onMount(() => {
		hydrated = true;
	});

	/**
	 * True while the owner is typing an acknowledgement note (focus in a note
	 * with text). A draft left behind does not stop updates: the field keeps
	 * its text across reloads; only a reload that fails could lose it.
	 */
	function typing(): boolean {
		const el = document.activeElement;
		return el instanceof HTMLInputElement && el.name === 'note' && el.value !== '';
	}

	/**
	 * One poll: probe first, reload data only when the probe is fine. A failed
	 * reload of data would make the framework replace the page (an error page,
	 * or a full reload into an offline or sign-in page); the probe keeps the
	 * last figures on screen, each with its own "as of" time, and says why.
	 * One poll at a time; a poll that finds itself paused or stopped after an
	 * await changes nothing.
	 */
	async function poll() {
		if (inFlight || typing()) return;
		if (!navigator.onLine) {
			pollProblem = 'Offline';
			return;
		}
		inFlight = true;
		try {
			let res: Response;
			try {
				res = await fetch(resolve('/api/alive'), {
					redirect: 'manual',
					cache: 'no-store',
					signal: AbortSignal.timeout(8000)
				});
			} catch {
				pollProblem = 'Update failed';
				return;
			}
			if (paused || stopped) return;
			if (res.type === 'opaqueredirect' || res.status === 401) {
				// The Access session has ended: polling cannot recover without a sign-in.
				pollProblem = 'Signed out: reload the page';
				stopped = true;
				return;
			}
			if (res.status === 403) {
				// The Worker's own check failed (for example its certs fetch): try again next time.
				pollProblem = 'Access check failed: retrying';
				return;
			}
			if (!res.ok) {
				pollProblem = 'Update failed';
				return;
			}
			await invalidate('ops:live');
			pollProblem = null;
		} finally {
			inFlight = false;
		}
	}

	// Poll while the tab is visible and not paused (WCAG 2.2.2: a way to pause).
	$effect(() => {
		if (!browser || paused || hidden || stopped) return;
		const timer = setInterval(poll, POLL_MS);
		return () => clearInterval(timer);
	});

	$effect(() => {
		if (!browser) return;
		hidden = document.visibilityState === 'hidden';
		const onVis = () => {
			hidden = document.visibilityState === 'hidden';
			if (!hidden && !paused && !stopped) poll();
		};
		document.addEventListener('visibilitychange', onVis);
		return () => document.removeEventListener('visibilitychange', onVis);
	});

	// The theme shown: the stored choice, else the system's (known only in the browser).
	let systemDark = $state(false);
	// Starts from the server's (cookie) value once; later polls never undo the switch.
	let choice = $state<'light' | 'dark' | 'system'>(untrack(() => data.theme));
	$effect(() => {
		if (!browser) return;
		const mq = window.matchMedia('(prefers-color-scheme: dark)');
		systemDark = mq.matches;
		const on = () => (systemDark = mq.matches);
		mq.addEventListener('change', on);
		return () => mq.removeEventListener('change', on);
	});
	const shownDark = $derived(choice === 'dark' || (choice === 'system' && systemDark));

	function switchTheme() {
		choice = shownDark ? 'light' : 'dark';
		document.documentElement.dataset.theme = choice;
		document.cookie = `theme=${choice}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
	}

	// Announce only alert changes, never the poll itself; an unknown count is never announced.
	let announced = $state('');
	let lastCount: number | null = null;
	$effect(() => {
		const n = data.alertSummary.unacked;
		if (n === null) return;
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
	<aside class="side" id="side" aria-label="Admin navigation">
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
						<a href={resolve(item.href)} aria-current={current(item.href) ? 'page' : undefined}>
							<Icon name={item.icon} />{item.label}
							{#if item.href === '/alerts' && data.alertSummary.unacked === null}
								<span class="nav-count tone-muted">
									?<span class="sr"> alert count unknown</span>
								</span>
							{:else if item.href === '/alerts' && (data.alertSummary.unacked ?? 0) > 0}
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
			<li>Signed in with Cloudflare Access</li>
			<li>Data: {data.mode === 'mock' ? 'sample' : 'live'}</li>
		</ul>
	</aside>
	<div class="app-main">
		<header class="topbar">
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
					<dd>{data.flags.warnings ?? '–'}</dd>
				</div>
				{#if data.flags.statusStale}
					<div class="tone-warning">
						<dt><Icon name="triangle-alert" /><span class="sr">Warning</span></dt>
						<dd>
							{data.flags.statusAsOf
								? `Flags as of ${timeUtc(data.flags.statusAsOf)}, not current`
								: 'Flags not available'}
						</dd>
					</div>
				{/if}
			</dl>
			<div class="top-r">
				<span
					class="live"
					class:tone-warning={pollProblem !== null}
					data-poll={!hydrated ? 'off' : inFlight ? 'busy' : 'idle'}
				>
					<Icon name={paused || hidden || stopped ? 'clock' : 'activity'} />
					{#if paused}Updates paused{:else if pollProblem}{pollProblem}{:else if page.error}Not
						updated{:else}Updated
						{timeUtc(data.loadedAt)}{/if}
				</span>
				<button
					class="icon-btn"
					type="button"
					aria-pressed={paused}
					onclick={() => (paused = !paused)}
				>
					<Icon name="refresh-cw" />Pause updates
				</button>
				<button class="icon-btn" type="button" onclick={switchTheme}>
					<Icon name={shownDark ? 'sun' : 'moon'} />{shownDark
						? 'Switch to light theme'
						: 'Switch to dark theme'}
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
<!-- Poll trouble is announced once, when it starts or changes (WCAG 4.1.3). -->
<div class="sr" role="status">{pollProblem ?? ''}</div>
