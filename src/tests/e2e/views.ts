/**
 * Every view, by name, with its address. The checks over every view take their list from
 * here (docs/rules/testing.md, "Accessibility"), so a new view is checked from its first
 * PR. The views of a comic come in with the workspace (#637): until then a comic opens a
 * stand-in that lists its panels.
 */
export const VIEWS = {
	library: '/',
	composer: '/new',
	settings: '/settings',
	notFound: '/nowhere',
} as const;

export type ViewName = keyof typeof VIEWS;

export const VIEW_NAMES = Object.keys(VIEWS) as ViewName[];
