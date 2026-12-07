import type { Comic } from '#lib/types/index.ts';
import type { Page } from '@playwright/test';
import { createBdd, test as base } from 'playwright-bdd';

/** A finished Bombadil run (steps/explore.ts): its exit code, output and trace file. */
type Exploration = { code: number | null; output: string; trace: string };

/** What one step leaves for the next within a scenario. */
export type Ctx = {
	comic?: Comic;
	exploration?: Exploration;
	/** Bodies of the create-panel-image requests sent so far (steps/attachPhoto.ts). */
	requestBodies?: string[];
	/** Size in bytes of the photo file the user attached. */
	photoSize?: number;
	/** The page the last "I open it" step landed on, for the steps that read it. */
	opened?: Page;
	/** The body of the create-panel-image request the last step sent, and the crop it chose. */
	panelImageRequest?: { body: string; reference?: { characterId: string; full: string } };
	/** A page other than the test's own, e.g. a downloaded comic opened offline. */
	reader?: Page;
	/** Each page a step landed on (language.ts): its path and `<html lang>`. */
	landed?: { path: string; lang: string | null }[];
	/** The crop files of a panel image, read before it is removed (panelImage.ts). */
	cropFiles?: string[];
	/** Whether each page of "the colour scheme follows my system" was dark in a light, then a dark scheme. */
	schemes?: { light: boolean; dark: boolean }[];
	/** Whether the page was dark when the theme menu opened. */
	darkBefore?: boolean;
	/** Whether a downloaded file had a "Theme" button. */
	hasThemeMenu?: boolean;
	/** Lets a held AI request through (steps/cover.ts). */
	release?: () => void;
	/** The held requests the browser aborted, and the confirm prompts it showed. */
	aborted?: string[];
	prompts?: string[];
	/** The comic's stored cover, as stored, before the first generation and after each one. */
	covers?: unknown[];
	/** Body of the last create-cover-image request. */
	coverRequest?: string;
	/** Requests a step made fail (steps/progressErrors.ts): their bodies, and the error they show. */
	failed?: { bodies: string[]; message: string };
	/** What the user typed to start a generation, to see it sent again (steps/progressErrors.ts). */
	typedText?: string;
	/** A panel's stored image before a generation, to see it kept (steps/progressErrors.ts). */
	panelImage?: unknown;
};

/** The `test` every scenario runs with; playwright-bdd's generated tests import it. */
export const test = base.extend<{ ctx: Ctx }>({
	// Playwright reads the fixtures a fixture needs from this pattern; `ctx` needs none.
	// eslint-disable-next-line no-empty-pattern
	ctx: async ({}, use) => {
		await use({});
	},
});

export const { Given, When, Then } = createBdd(test);

/** The comic an earlier step made; a step that needs it fails clearly without it. */
export function comicFrom(ctx: Ctx): Comic {
	if (!ctx.comic) {
		throw new Error('No comic yet: start the scenario with "Given I made a comic …"');
	}
	return ctx.comic;
}
