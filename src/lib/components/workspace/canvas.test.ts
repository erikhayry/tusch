import { describe, it } from '@effect/vitest';
import { Effect, Schema } from 'effect';
import { Html } from 'effect/ui/html';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Locator } from 'effect/ui/testing';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { m } from '#lib/paraglide/messages.js';
import { ComicSchema, type Comic } from '#lib/types/comic.ts';
import { canvasView, RevealOnCanvas } from './canvas';
import { SelectionSchema } from './selection';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = example as Comic;
const [first, second] = comic.panels;

/** A host that draws the canvas alone, as the workspace does from 48em. */
const Host = Html.component({
	name: 'CanvasHost',
	props: Schema.Struct({ comic: ComicSchema, selection: SelectionSchema }),
	model: Schema.Struct({}),
	message: Schema.Never,
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) =>
		canvasView(h, { comic: h.props.comic, selection: h.props.selection, revealPage: null }),
});

const link = (name: string) => HtmlLocator.role('link', { name });

describe('canvas (#796)', () => {
	it.effect('draws the cover, then each page labelled with its layout, and its panels', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Host, { comic, selection: { _tag: 'Cover' } });
			scene
				.expect(HtmlLocator.role('group', { name: m.canvasLabel() }))
				.toHaveCount(1)
				.expect(link(m.cover()))
				.toHaveAttribute('aria-current', 'true')
				.expect(
					HtmlLocator.role('group', { name: m.pageLabel({ number: 1, layout: m.layoutOne() }) }),
				)
				.toHaveCount(1)
				.expect(link(m.panelNumber({ number: 1 })))
				.toHaveAttribute('href', `/comic/${comic.id}/panel/${first?.id}`);
		}),
	);

	it.effect('marks only the selected panel as current', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Host, {
				comic,
				selection: { _tag: 'Panel', panelId: second?.id ?? '' },
			});
			scene
				.expect(link(m.panelNumber({ number: 2 })))
				.toHaveAttribute('aria-current', 'true')
				.expect(link(m.panelNumber({ number: 1 })))
				.toHaveAttribute('aria-current', false)
				// The selected panel is brought into view as it is drawn.
				.expectMount(RevealOnCanvas());
		}),
	);

	it.effect('names an empty slot, and a strip has no cover', () =>
		Effect.gen(function* () {
			const strip: Comic = {
				...comic,
				layout: 'strip',
				pages: [{ layout: 'two-side-by-side', slots: [first?.id ?? null, null], side: [] }],
			} as Comic;
			const scene = yield* HtmlScene.make(Host, { comic: strip, selection: { _tag: 'Cover' } });
			scene
				.expect(Locator.text(m.emptySlot()))
				.toHaveText(m.emptySlot())
				.expect(link(m.cover()))
				.toBeAbsent();
		}),
	);
});
