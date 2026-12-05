import { execFile } from 'node:child_process';
import { cp, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { z } from 'zod';
import { createCompleteComic } from '../createdComic';
import { showsComic, viewPath, type ViewName } from '../views';
import { DEFAULT_BUDGET, VIEW_BUDGET_OVERRIDES } from './budget';

const run = promisify(execFile);

const BASE_URL = 'http://localhost:4173';
const LHCI_BIN = join(process.cwd(), 'node_modules', '.bin', 'lhci');

export const WebVitalMetricSchema = z.enum(['lcp', 'cls', 'tbt']);
export const WebVitalsBudgetSchema = z.partialRecord(WebVitalMetricSchema, z.number());
export const WebVitalsViolationSchema = z.object({
	view: z.string(),
	metric: WebVitalMetricSchema,
	value: z.number(),
	limit: z.number(),
});

export type WebVitalsBudget = z.infer<typeof WebVitalsBudgetSchema>;
export type WebVitalsViolation = z.infer<typeof WebVitalsViolationSchema>;
type WebVitalMetric = z.infer<typeof WebVitalMetricSchema>;

export type WebVitalsOptions = {
	/** Views to audit, by `VIEW_NAMES` name. */
	views: ViewName[];
	/** Lighthouse runs per view; the median is compared with the budget. */
	runs: number;
	/** Overrides single limits of the default budget (see `budget.ts`). */
	budget?: WebVitalsBudget;
};

// Only the audits we read from a Lighthouse result.
const AUDIT_IDS: Record<WebVitalMetric, string> = {
	lcp: 'largest-contentful-paint',
	cls: 'cumulative-layout-shift',
	tbt: 'total-blocking-time',
};

const LighthouseResultSchema = z.object({
	audits: z.record(z.string(), z.object({ numericValue: z.number().optional() })),
});

function median(values: number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * A Chromium profile holding a complete comic made through the UI, as a user makes one.
 * Lighthouse starts each run in a fresh profile and clears the origin's storage, so a
 * comic made in Playwright's own browser isn't there. This makes it once, in the same
 * Chromium Lighthouse runs; each run then gets a copy and keeps its storage. Without a
 * service worker and with the HTTP cache cleared, every run still loads cold.
 */
async function prepareProfile(dir: string) {
	const context = await chromium.launchPersistentContext(dir, {
		baseURL: BASE_URL,
		executablePath: chromium.executablePath(),
		serviceWorkers: 'block',
	});
	try {
		const page = context.pages()[0] ?? (await context.newPage());
		const comic = await createCompleteComic(page);
		await (await context.newCDPSession(page)).send('Network.clearBrowserCache');
		return comic;
	} finally {
		await context.close();
	}
}

/** One Lighthouse run of `path`, in a copy of `profile` when the view shows a comic. */
async function lighthouse(view: ViewName, path: string, profile: string | undefined) {
	// lhci writes its results to ./.lighthouseci in the working directory.
	const dir = await mkdtemp(join(tmpdir(), 'lhci-'));
	try {
		// The CI container runs as root, where Chromium refuses to start sandboxed.
		// /dev/shm is tiny in containers; without this Chromium can stall before first paint.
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
		return LighthouseResultSchema.parse(JSON.parse(await readFile(join(outDir, file), 'utf8')));
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

async function auditView(
	view: ViewName,
	path: string,
	runs: number,
	profile: string | undefined,
): Promise<Record<WebVitalMetric, number>> {
	const results: z.infer<typeof LighthouseResultSchema>[] = [];
	// One after another: parallel runs skew each other.
	for (let i = 0; i < runs; i++) {
		results.push(await lighthouse(view, path, profile));
	}
	const value = (metric: WebVitalMetric) =>
		median(
			results.map((r) => {
				const numeric = r.audits[AUDIT_IDS[metric]]?.numericValue;
				if (numeric === undefined) {
					throw new Error(`Lighthouse reported no ${metric} for ${view}`);
				}
				return numeric;
			}),
		);
	return { lcp: value('lcp'), cls: value('cls'), tbt: value('tbt') };
}

/**
 * Audits the views on the preview server (port 4173) with Lighthouse
 * (`@lhci/cli`, desktop preset) and returns every metric whose median exceeds
 * its budget. Views run one after another: parallel audits skew each other.
 */
export async function checkWebVitals(options: WebVitalsOptions): Promise<WebVitalsViolation[]> {
	const violations: WebVitalsViolation[] = [];
	const profile = await mkdtemp(join(tmpdir(), 'lhci-profile-'));
	try {
		// Only made when a view shows a comic; one comic serves every such view.
		let comic: Awaited<ReturnType<typeof prepareProfile>> | undefined;
		for (const view of options.views) {
			if (showsComic(view)) {
				comic ??= await prepareProfile(profile);
			}
			const path = viewPath(view, comic);
			// An explicit budget wins over the per-view overrides, so tests can force a failure.
			const budget = { ...DEFAULT_BUDGET, ...VIEW_BUDGET_OVERRIDES[view], ...options.budget };
			const medians = await auditView(
				view,
				path,
				options.runs,
				showsComic(view) ? profile : undefined,
			);
			for (const metric of WebVitalMetricSchema.options) {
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
