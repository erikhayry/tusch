import { createBdd, test as base } from 'playwright-bdd';

/** What one step leaves for the next within a scenario; issues add fields as steps need them. */
type Ctx = {
	/** The views "I open each view" opened, by their name in the views registry. */
	views?: string[];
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
