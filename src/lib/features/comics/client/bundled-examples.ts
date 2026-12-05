import { ComicSchema, type Comic } from '#lib/types/index.ts';

/**
 * The three examples the app used to seed (REQ-004, removed by #326). Only their ids
 * and fingerprints ship in the client bundle; the data stays in `src/examples/` for
 * the tests. A stored comic whose fingerprint matches is an unchanged example and is
 * removed on the first load; one the user edited no longer matches and stays.
 *
 * Regenerate the table when an example changes: fingerprint `ComicSchema.parse(example)`
 * with `comicFingerprint`. The "removed" e2e scenario (REQ-326-2) fails when it drifts.
 */
const BUNDLED_EXAMPLE_FINGERPRINTS = new Map<string, string>([
	['aaaaaaaa-0000-4000-8000-000000000001', '2cv2sg89pqv'],
	['bbbbbbbb-0000-4000-8000-000000000001', '22joa8sc4yb'],
	['cccccccc-0000-4000-8000-000000000001', '3q71nkjvkn'],
]);

/**
 * Code-unit order, not `localeCompare`: the fingerprint must be the same in every locale
 * and browser, or a bundled example would stop matching its table entry.
 */
function compareKeys(a: string, b: string): number {
	return a < b ? -1 : 1;
}

/** Object keys sorted at every level, so the fingerprint doesn't depend on key order. */
function canonicalJson(value: unknown): string {
	return JSON.stringify(value, (_key, nested: unknown) =>
		nested && typeof nested === 'object' && !Array.isArray(nested)
			? Object.fromEntries(
					Object.keys(nested)
						.sort(compareKeys)
						.map((key) => [key, (nested as Record<string, unknown>)[key]]),
				)
			: nested,
	);
}

/** cyrb53: a small 53-bit string hash. Only compares a stored comic with an example. */
function hash53(text: string): string {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let index = 0; index < text.length; index++) {
		const code = text.codePointAt(index) ?? 0;
		h1 = Math.imul(h1 ^ code, 2654435761);
		h2 = Math.imul(h2 ^ code, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** Fingerprint of a comic's content, as read from storage (after `ComicSchema` parsing). */
export function comicFingerprint(comic: Comic): string {
	return hash53(canonicalJson(ComicSchema.parse(comic)));
}

/** True when the comic is one of the bundled examples and still has its seeded content. */
export function isUnchangedBundledExample(comic: Comic): boolean {
	return BUNDLED_EXAMPLE_FINGERPRINTS.get(comic.id) === comicFingerprint(comic);
}
