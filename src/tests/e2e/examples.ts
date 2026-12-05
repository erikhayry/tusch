import type { Comic } from '#lib/types/index.ts';
import type { Page } from '@playwright/test';
import { EXAMPLES } from '../../examples/examples';

/**
 * The bundled examples by shape: A is complete (cover, images, two characters with
 * crops), B has no cover and no panel images, C is minimal (one panel). The app no
 * longer seeds them (#326); they are fixture data for what returning visitors still
 * have stored, seeded with `seedComics`. Only the tests the guard in
 * createdComic.e2e.ts allows read them; every other test makes its comics through the UI.
 */
function exampleAt(index: number): Comic {
	const example = EXAMPLES[index];
	if (!example) {
		throw new Error(`EXAMPLES must hold 3 comics (A, B, C); index ${index} is missing`);
	}
	return example;
}

const EXAMPLE_COMPLETE = exampleAt(0);

/** A stored example the user changed is an ordinary comic: the app keeps it. */
export const EXAMPLE_KEPT = { ...EXAMPLE_COMPLETE, title: 'An example I renamed' };

/** The three bundled examples as a returning visitor stored them, A renamed when asked. */
export function storedExamples(renamedTitle?: string): Comic[] {
	return EXAMPLES.map((example, index) =>
		index === 0 && renamedTitle ? { ...example, title: renamedTitle } : example,
	);
}

/**
 * Store comics before the next page load, as the state of a returning visit. Applied
 * once per tab: a later reload must keep what the app saved since.
 */
export async function seedComics(page: Page, comics: readonly unknown[]) {
	await page.addInitScript((seeded) => {
		if (sessionStorage.getItem('seeded-comics')) {
			return;
		}
		sessionStorage.setItem('seeded-comics', '1');
		localStorage.setItem('comics_db', JSON.stringify({ version: 1, comics: seeded }));
	}, comics);
}

// Only REQ-004's scenario, which #326 removes, reads these.
export const exampleTitles = () => [0, 1, 2].map((index) => exampleAt(index).title);
