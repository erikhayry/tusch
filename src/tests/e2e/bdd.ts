import { createBdd, test as base } from 'playwright-bdd';
import type { Comic } from '#lib/types/comic.ts';

/** What one step leaves for the next within a scenario; issues add fields as steps need them. */
export type Ctx = {
	/** The views "I open each view" opened, by their name in the views registry. */
	views?: string[];
	/** What a check over every view found, by view: an empty list is a pass. */
	findings?: Record<string, string[]>;
	/** What each Tab walk found, by view (REQ-037, REQ-038). */
	walk?: { unreached: Record<string, string[]>; unmarked: Record<string, string[]> };
	/** The answers a scenario got from the API, by path. */
	answers?: { path: string; method: string; status: number; json: boolean; listed: boolean }[];
	/** The key a scenario typed on Settings. */
	key?: string;
	/** The Settings group a scenario last chose in, for "I choose … there". */
	group?: 'Language' | 'Appearance';
	/** The comic "a script made a comic through the generation API" made. */
	comic?: Comic;
};

/** The `test` every scenario runs with; playwright-bdd's generated tests import it. */
export const test = base.extend<{ ctx: Ctx }>({
	// Playwright reads the fixtures a fixture needs from this pattern; `ctx` needs none.
	// eslint-disable-next-line no-empty-pattern
	ctx: async ({}, use) => {
		await use({});
	},
});

// Steps import these, never playwright-bdd itself, so they get the fixtures above.
export const { Given, When, Then } = createBdd(test);
