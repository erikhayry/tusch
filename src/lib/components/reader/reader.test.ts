import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Reader } from './reader';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];

// Without images, so the scene draws no stored files.
const comic = {
	...(example as Comic),
	panels: (example as Comic).panels.map((panel) => ({ ...panel, image: undefined })),
	cover: undefined,
} as unknown as Comic;
describe('Reader', () => {
	it.effect('REQ-87-2: the title is its only h1, and each panel has its number as a heading', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Reader, { title: 'The title', comic });
			scene
				.expect(HtmlLocator.role('heading', { level: 1 }))
				.toHaveCount(1)
				.expect(HtmlLocator.role('heading', { level: 1, name: 'The title' }))
				.toExist()
				.expect(HtmlLocator.role('heading', { level: 2, name: m.panelNumber({ number: 1 }) }))
				.toExist()
				.expect(
					HtmlLocator.role('heading', {
						level: 2,
						name: m.panelNumber({ number: comic.panels.length }),
					}),
				)
				.toExist();
		}),
	);

	it.effect('links back to the comic and to the Library', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Reader, { title: 'The title', comic });
			scene
				.expect(HtmlLocator.role('link', { name: m.backToEditing() }))
				.toHaveAttribute('href', `/comic/${comic.id}`)
				.expect(HtmlLocator.role('link', { name: m.library() }))
				.toHaveAttribute('href', '/');
		}),
	);
});
