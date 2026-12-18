import { readFileSync } from 'node:fs';
import path from 'node:path';

type StoredExample = { id: string; title: string; [field: string]: unknown };

/** The comics v1's snapshot held with its examples (src/tests/fixtures/README.md). */
const EXAMPLES = (
	JSON.parse(
		readFileSync(
			path.resolve(import.meta.dirname, '../fixtures/comics-db-v2-examples.json'),
			'utf8',
		),
	) as { comics: StoredExample[] }
).comics;

/** v1's three example comics as a visitor stored them, the first renamed if `renamed` is set. */
export const storedExamples = (renamed?: string): StoredExample[] =>
	EXAMPLES.map((comic, index) =>
		index === 0 && renamed !== undefined ? { ...comic, title: renamed } : comic,
	);
