// Lighthouse audits of the production build against the budget (REQ-039,
// docs/rules/testing.md, "Performance").
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { Schema } from 'effect';
import { ARTICLE, createComic } from '../createdComic';
import { comicIds, viewPath } from '../everyView';
import { ofComic, type ViewName } from '../views';
import { DEFAULT_BUDGET, VIEW_BUDGET_OVERRIDES } from './budget';

const run = promisify(execFile);

const BASE_URL = 'http://localhost:4173';
const LHCI_BIN = join(process.cwd(), 'node_modules', '.bin', 'lhci');

const METRICS = ['lcp', 'cls', 'tbt'] as const;
type WebVitalMetric = (typeof METRICS)[number];

/**
 * A comic of 100 panels, the most the composer makes (#813): audited only here, so the views
 * checked everywhere else don't each make one.
 */
const LONG_COMIC = 'longComic';
export type AuditView = ViewName | typeof LONG_COMIC;
export const LONG_COMIC_WORDS = { 'a 100-panel comic': LONG_COMIC } as const;

export type WebVitalsBudget = Partial<Record<WebVitalMetric, number>>;
export type WebVitalsViolation = {
	readonly view: AuditView;
	readonly metric: WebVitalMetric;
	readonly value: number;
	readonly limit: number;
};

// Only the audits read from a Lighthouse result.
const AUDIT_IDS: Record<WebVitalMetric, string> = {
	lcp: 'largest-contentful-paint',
	cls: 'cumulative-layout-shift',
	tbt: 'total-blocking-time',
};

const LighthouseResultSchema = Schema.Struct({
	audits: Schema.Record(
		Schema.String,
		Schema.Struct({ numericValue: Schema.optional(Schema.Number) }),
	),
});
type LighthouseResult = typeof LighthouseResultSchema.Type;

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/**
 * A Chromium profile holding a comic made through the UI, as a user makes one, and the
 * addresses of the views. Lighthouse starts each run in a fresh profile and clears the
 * origin's storage, so a comic made in Playwright's own browser isn't there: this makes it
 * once, in the Chromium Lighthouse runs, and each run gets a copy that keeps its storage.
 * With no service worker and the HTTP cache cleared, every run still loads cold.
 */
async function prepareProfile(dir: string, views: AuditView[]) {
	const context = await chromium.launchPersistentContext(dir, {
		baseURL: BASE_URL,
		executablePath: chromium.executablePath(),
		serviceWorkers: 'block',
	});
	try {
		const page = context.pages()[0] ?? (await context.newPage());
		await comicIds(page);
		const paths = new Map<AuditView, string>();
		for (const view of views) {
			paths.set(
				view,
				view === LONG_COMIC
					? new URL(await createComic(page, { source: ARTICLE, panels: '100' })).pathname
					: await viewPath(page, view),
			);
		}
		await (await context.newCDPSession(page)).send('Network.clearBrowserCache');
		return paths;
	} finally {
		await context.close();
	}
}

/** One Lighthouse run of `path`, in a copy of `profile` when the view shows a comic. */
async function lighthouse(view: AuditView, path: string, profile: string | undefined) {
	// lhci writes its results to ./.lighthouseci in its working directory.
	const dir = await mkdtemp(join(tmpdir(), 'lhci-'));
	try {
		// The CI container runs as root, where Chromium refuses to start sandboxed. /dev/shm
		// is tiny in containers; without this Chromium can stall before its first paint.
		const flags = ['--no-sandbox', '--headless=new', '--disable-dev-shm-usage', '--disable-gpu'];
		const storage: string[] = [];
		if (profile) {
			const copy = join(dir, 'profile');
			await cp(profile, copy, { recursive: true });
			// Chromium takes the last --user-data-dir, so this wins over chrome-launcher's own.
			flags.push(`--user-data-dir=${copy}`);
			storage.push('--settings.disableStorageReset=true');
		}
		await run(
			LHCI_BIN,
			[
				'collect',
				`--url=${BASE_URL}${path}`,
				'--numberOfRuns=1',
				'--settings.preset=desktop',
				`--settings.chromeFlags=${flags.join(' ')}`,
				...storage,
			],
			{ cwd: dir, env: { ...process.env, CHROME_PATH: chromium.executablePath() } },
		);
		const outDir = join(dir, '.lighthouseci');
		const [file, ...rest] = (await readdir(outDir)).filter((f) => /^lhr-.*\.json$/.test(f));
		if (!file || rest.length > 0) {
			throw new Error(`Expected one Lighthouse result for ${view}, got ${rest.length + 1}`);
		}
		return Schema.decodeUnknownSync(LighthouseResultSchema)(
			JSON.parse(await readFile(join(outDir, file), 'utf8')),
		);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

async function auditView(view: AuditView, path: string, runs: number, profile?: string) {
	const results: LighthouseResult[] = [];
	// One after another: parallel runs skew each other.
	for (let i = 0; i < runs; i++) {
		results.push(await lighthouse(view, path, profile));
	}
	const value = (metric: WebVitalMetric) =>
		median(
			results.map((result) => {
				const numeric = result.audits[AUDIT_IDS[metric]]?.numericValue;
				if (numeric === undefined) {
					throw new Error(`Lighthouse reported no ${metric} for ${view}`);
				}
				return numeric;
			}),
		);
	return { lcp: value('lcp'), cls: value('cls'), tbt: value('tbt') };
}

/**
 * Audits the views on the preview server with Lighthouse (`@lhci/cli`, desktop preset) and
 * returns every metric whose median is over its budget. Views run one after another.
 */
export async function checkWebVitals(options: {
	readonly views: AuditView[];
	/** Lighthouse runs per view; the median is compared with the budget. */
	readonly runs: number;
	/** Single limits that win over the budget, so a test can force a failure. */
	readonly budget?: WebVitalsBudget;
}): Promise<WebVitalsViolation[]> {
	const violations: WebVitalsViolation[] = [];
	const profile = await mkdtemp(join(tmpdir(), 'lhci-profile-'));
	try {
		const paths = await prepareProfile(profile, options.views);
		for (const view of options.views) {
			const budget = { ...DEFAULT_BUDGET, ...VIEW_BUDGET_OVERRIDES[view], ...options.budget };
			const medians = await auditView(
				view,
				paths.get(view) ?? '/',
				options.runs,
				view === LONG_COMIC || ofComic(view) ? profile : undefined,
			);
			// In the job's log, so a view that creeps towards a limit shows before it fails (#1035).
			console.log(
				`Web vitals of ${view}: ${METRICS.map((metric) => `${metric} ${Number(medians[metric].toFixed(3))} of ${budget[metric]}`).join(', ')}`,
			);
			for (const metric of METRICS) {
				if (medians[metric] > budget[metric]) {
					violations.push({ view, metric, value: medians[metric], limit: budget[metric] });
				}
			}
		}
	} finally {
		await rm(profile, { recursive: true, force: true });
	}
	return violations;
}
