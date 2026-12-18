/**
 * The web vitals budget (REQ-039): one place to tune it. LCP and TBT are in milliseconds,
 * CLS has no unit.
 */
export const DEFAULT_BUDGET = { lcp: 2500, cls: 0.1, tbt: 200 } as const;

/**
 * Temporary limits for a view that misses the default budget today. Each is set above the
 * view's measured median, with headroom for CI's variance, and links the ticket that fixes
 * the view; delete it when that lands (docs/rules/testing.md, "Performance").
 */
export const VIEW_BUDGET_OVERRIDES: Partial<
	Record<string, Partial<Record<keyof typeof DEFAULT_BUDGET, number>>>
> = {};
