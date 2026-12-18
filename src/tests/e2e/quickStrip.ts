import type { Page } from '@playwright/test';
import { createComic } from './createdComic';

/** A story long enough for the composer, for the strips made "from a story". */
export const STRIP_STORY =
	'A lighthouse keeper finds a message in a bottle. It leads her to a hidden cove at dawn.';

/**
 * Makes a quick strip through the composer's Quick strip tab, as a user does (REQ-583). The
 * workspace opens once every panel image was made or failed, so it returns the strip's address
 * with its images saved.
 */
export function makeQuickStrip(page: Page, source: string, style?: string) {
	return createComic(page, { mode: 'strip', source, ...(style !== undefined && { style }) });
}
