// docs/rules/testing.md, "Performance": Lighthouse measures the app, so it runs alone (REQ-039).
import { expect } from '@playwright/test';
import { Given, Then, When } from '../../bdd';
import { VIEW_NAMES, type ViewName } from '../../views';
import { checkWebVitals, type WebVitalsViolation } from '../../webVitals/audit';

const TIMEOUT = 10 * 60_000;

/** What each audit found, per scenario. */
const audits = new Map<string, WebVitalsViolation[]>();

Given('the production build runs', ({ $test }) => {
	$test.skip(
		!process.env.CI && process.env.PLAYWRIGHT_WEB_VITALS !== '1',
		'Web vitals run in CI; set PLAYWRIGHT_WEB_VITALS=1 to run them locally',
	);
});

function viewsIn(list: string): ViewName[] {
	const names = list.split(/, | and /);
	for (const name of names) {
		expect(VIEW_NAMES).toContain(name);
	}
	return names as ViewName[];
}

When(
	/^Lighthouse audits (.+), (?:the median of (\d+) runs each|once), against (?:the budget|an LCP budget of (\d+) ms)$/,
	async ({ $testInfo }, views: string, runs: string | null, lcp: string | null) => {
		$testInfo.setTimeout(TIMEOUT);
		const violations = await checkWebVitals({
			views: viewsIn(views),
			// An unmatched group arrives empty, not undefined.
			runs: runs ? Number(runs) : 1,
			...(lcp ? { budget: { lcp: Number(lcp) } } : {}),
		});
		audits.set($testInfo.testId, violations);
	},
);

function auditOf(testId: string) {
	const violations = audits.get(testId);
	expect(violations, 'no audit ran').toBeDefined();
	return violations ?? [];
}

Then('no view misses its budget', ({ $testInfo }) => {
	expect(auditOf($testInfo.testId)).toEqual([]);
});

Then(
	'the audit fails, naming {string} and {string}',
	({ $testInfo }, view: string, metric: string) => {
		expect(auditOf($testInfo.testId)).toEqual([expect.objectContaining({ view, metric })]);
	},
);
