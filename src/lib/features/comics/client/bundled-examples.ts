// v1 put three example comics in a new visitor's library (REQ-004, removed by #326). A
// returning visitor may still have them stored: an example they didn't change is dropped
// on load, and one they changed is an ordinary comic (REQ-326-2, REQ-326-3). Only the ids
// and fingerprints ship; the comics stay in `src/tests/fixtures/` for the tests.
import type { Comic } from '#lib/types/comic.ts';

/**
 * Each example's fingerprint as v2 decodes it from v1's snapshot, the same as v1's own. `bundled-examples.test.ts`
 * computes them from the fixture, so a change to decoding that alters an example fails there.
 */
const EXAMPLE_FINGERPRINTS: ReadonlyMap<string, string> = new Map([
	['aaaaaaaa-0000-4000-8000-000000000001', '2cv2sg89pqv'],
	['bbbbbbbb-0000-4000-8000-000000000001', '22joa8sc4yb'],
	['cccccccc-0000-4000-8000-000000000001', '3q71nkjvkn'],
]);

/**
 * Code-unit order, not `localeCompare`: the fingerprint must be the same in every locale
 * and browser, or an example would stop matching its entry.
 */
const compareKeys = (a: string, b: string) => (a < b ? -1 : 1);

/** Object keys sorted at every level, so the fingerprint doesn't depend on key order. */
const canonicalJson = (value: unknown) =>
	JSON.stringify(value, (_key, nested: unknown) =>
		nested && typeof nested === 'object' && !Array.isArray(nested)
			? Object.fromEntries(
					Object.keys(nested)
						.sort(compareKeys)
						.map((key) => [key, (nested as Record<string, unknown>)[key]]),
				)
			: nested,
	);

/** cyrb53, a small 53-bit string hash: it only tells an example from a changed copy. */
function hash53(text: string): string {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let index = 0; index < text.length; index++) {
		const code = text.charCodeAt(index);
		h1 = Math.imul(h1 ^ code, 2654435761);
		h2 = Math.imul(h2 ^ code, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** A comic's fingerprint, from its content as decoded. */
export const comicFingerprint = (comic: Comic) => hash53(canonicalJson(comic));

/** Whether the comic is one of v1's examples, still as it was seeded. */
export const isUnchangedExample = (comic: Comic) =>
	EXAMPLE_FINGERPRINTS.get(comic.id) === comicFingerprint(comic);
