import { assert, describe, it } from '@effect/vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic, Panel } from '#lib/types/comic.ts';
import { inkingAfter, inkingFrom } from './inking';

const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as [Comic];
const [first, second] = comic.panels as unknown as [Panel, Panel];
const PANEL = first.id;

/** The comic once panel 1 has a new picture. */
const redrawn: Comic = {
	...comic,
	panels: comic.panels.map((panel) =>
		panel.id === PANEL
			? { ...panel, image: { alt: '', portrait: { src: 'new.webp', width: 2, height: 3 } } }
			: panel,
	),
};

describe('inking a new image (#824)', () => {
	const running = inkingFrom(comic, PANEL);

	it('REQ-824-2: a drawing that ends with a new picture is inked', () => {
		const saved = inkingAfter(running, redrawn, PANEL, false);
		assert.isNull(saved.inked);
		const ended = inkingAfter(saved, redrawn, null, false);
		assert.strictEqual(ended.inked?.panelId, PANEL);
		assert.isNull(ended.drawn);
		// Another change of the comic leaves it playing.
		assert.strictEqual(inkingAfter(ended, redrawn, null, false).inked?.panelId, PANEL);
	});

	it('REQ-824-4: a drawing that fails or is cancelled is not', () => {
		assert.deepStrictEqual(inkingAfter(running, comic, null, false), { drawn: null, inked: null });
	});

	it('REQ-824-3: choosing something else, or drawing the panel again, ends it', () => {
		const ended = inkingAfter(running, redrawn, null, false);
		assert.isNull(inkingAfter(ended, redrawn, null, true).inked);
		assert.isNull(inkingAfter(ended, redrawn, PANEL, false).inked);
		// The next panel in a run of drawings doesn't.
		assert.strictEqual(inkingAfter(ended, redrawn, second.id, false).inked?.panelId, PANEL);
	});
});
