/**
 * Every view, by name, with its address. Checks over every view take their list from here
 * (docs/rules/testing.md, "Accessibility"); #628 adds the views of a comic, which need one
 * made first.
 */
export const VIEWS = {
	library: '/',
	composer: '/new',
	settings: '/settings',
} as const;
