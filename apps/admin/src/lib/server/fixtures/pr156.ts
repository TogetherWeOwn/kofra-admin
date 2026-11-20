// Responses as the service's own tests for the dashboard read routes produce
// them (crates/velmora-bridge/tests/admin.rs in the service repository):
// `ops_snapshot_reads_the_counters`, `usage_buckets_pages_in_id_order`,
// `cost_serves_the_meter_report_or_says_there_is_none`. Values the tests
// assert are kept exactly; the rest are what the same state gives.

const NOW = 1_763_600_090_000;

/** One object driven to done, one waiting to be posted, 90 s later, `?hours=1`. */
export const opsSnapshotTwoObjects = {
	now: NOW,
	seeded: true,
	counters: {
		seeded: true,
		extents_unreleased: 1,
		unreleased_bytes: 2,
		extents_released: 1,
		released_bytes: 4096,
		extents_deleted: 0,
		outbox_post: 1,
		outbox_verify: 0,
		outbox_release: 0,
		outbox_done: 1,
		outbox_cancelled: 0,
		outbox_dead: 0,
		posts_total: 1,
		verifies_total: 1,
		releases_total: 1,
		dead_total: 0,
		failures_total: 0,
		current: {
			hour: Math.floor(NOW / 3_600_000),
			posts: 1,
			verifies: 1,
			releases: 1,
			dead: 0,
			failures: 0
		}
	},
	live_objects: 2,
	live_bytes: 4098,
	buckets_counted: 1,
	oldest_due_ms: { post: 90_000, verify: null, release: null },
	hours: [],
	recount: { running: false, started_at: 0, rows_seen: 0, table: 'extents', adopt: false },
	last_recount: null
};

/** A fresh catalogue: counters on, nothing stored. */
export const opsSnapshotEmpty = {
	...opsSnapshotTwoObjects,
	counters: {
		...opsSnapshotTwoObjects.counters,
		extents_unreleased: 0,
		unreleased_bytes: 0,
		extents_released: 0,
		released_bytes: 0,
		outbox_post: 0,
		outbox_done: 0,
		posts_total: 0,
		verifies_total: 0,
		releases_total: 0,
		current: {
			hour: Math.floor(NOW / 3_600_000),
			posts: 0,
			verifies: 0,
			releases: 0,
			dead: 0,
			failures: 0
		}
	},
	live_objects: 0,
	live_bytes: 0,
	buckets_counted: 0,
	oldest_due_ms: { post: null, verify: null, release: null }
};

/** Three buckets with one 8-byte object each, one page. */
export const bucketsThree = {
	seeded: true,
	buckets: [
		{ bucket_id: 'b0a1c2d3e4f5a6b7', name: 'bucket-a', live_objects: 1, live_bytes: 8 },
		{ bucket_id: 'b1a1c2d3e4f5a6b7', name: 'bucket-b', live_objects: 1, live_bytes: 8 },
		{ bucket_id: 'b2a1c2d3e4f5a6b7', name: 'bucket-c', live_objects: 1, live_bytes: 8 }
	],
	next_after: null
};

/** `?limit=2`: a full page names the next one. */
export const bucketsFirstOfTwo = {
	seeded: true,
	buckets: bucketsThree.buckets.slice(0, 2),
	next_after: 'b1a1c2d3e4f5a6b7'
};

/** While the counters are off the figures are marked stale. */
export const bucketsStale = {
	seeded: false,
	buckets: [{ bucket_id: 'b0a1c2d3e4f5a6b7', name: 'scratch', live_objects: 5, live_bytes: 50 }],
	next_after: null
};

/** The report the test writes to `ops/cost/latest.json`. */
export const costMinimal = { month_to_date_usd: 1.25, lines: [{ name: 'd1_rows_written' }] };

/** `GET /_admin/cost` without a report: 404 with this body. */
export const costNone = { error: 'NoCostReport', message: 'No cost report has been written.' };
