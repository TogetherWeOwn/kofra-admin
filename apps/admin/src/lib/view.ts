// View models the server sends to pages. Plain data only: no secrets, no
// object names, no upstream bodies.

export type Tone = 'good' | 'warning' | 'critical' | 'muted';

/** A section of a page: its data, when it was read, and whether it is stale. */
export type Section<T> =
	| { ok: true; data: T; asOf: number; stale: false }
	| { ok: false; error: string; data: T | null; asOf: number | null; stale: true };

export interface StageView {
	id: 'post' | 'verify' | 'release';
	label: string;
	/** Events in the last completed hour. */
	lastHour: number;
	/** Events so far this hour, scaled to a full hour. */
	pacePerHour: number | null;
	backlog: number;
	oldestMs: number | null;
	tone: Tone;
	toneWord: string;
	/** What the tone is measured against, as text. */
	target: string;
}

export interface HourPoint {
	hour: number;
	posts: number;
	verifies: number;
	releases: number;
	failures: number;
	dead: number;
}

export interface OpsView {
	now: number;
	seeded: boolean;
	liveObjects: number;
	liveBytes: number;
	/** Extents created so far (unreleased + released + deleted); rates come from two reads. */
	extentsCreated: number;
	unreleasedBytes: number;
	unreleasedExtents: number;
	stages: StageView[];
	errors: {
		failuresLastHour: number;
		deadLastHour: number;
		failuresThisHour: number;
		deadRows: number;
		tone: Tone;
		toneWord: string;
	};
	outbox: { stage: string; count: number }[];
	hours: HourPoint[];
	recount: {
		running: boolean;
		table: string;
		lastFinishedAt: number | null;
		lastDrift: number | null;
	};
}

export interface ProviderView {
	id: string;
	backbone: string;
	enabled: boolean;
	release: boolean;
	held: number;
	maxConns: number;
	failures: number;
	coolingUntil: number | null;
	tone: Tone;
	state: string;
	reason: string | null;
}

export interface StatusView {
	environment: string;
	maintenance: string;
	counters: string;
	warnings: string[];
	lastDispatchAt: number | null;
	requiredBackbones: number | null;
	hot: { pinned: number; evictable: number; cap: number; lowWatermark: number };
	providers: ProviderView[];
	backbonesHealthy: number;
	backbonesTotal: number;
}

export interface AlertItem {
	key: string;
	severity: 'page' | 'info';
	title: string;
	detail: string;
	source: string;
	active: boolean;
	activeSince: number | null;
	lastSeenAt: number;
	resolvedAt: number | null;
	/** `byYou`: acknowledged by the signed-in user. The email itself stays on the server. */
	ack: { byYou: boolean; at: number; note: string } | null;
	/** False when acknowledgements could not be read: `ack: null` then means unknown, not "no". */
	ackKnown: boolean;
}

export interface BucketView {
	id: string;
	name: string;
	objects: number;
	bytes: number;
}
