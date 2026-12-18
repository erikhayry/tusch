import { readFileSync } from 'node:fs';
import path from 'node:path';
import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Locator, Story } from 'effect/ui/testing';
import { PrintComic } from '#lib/features/comics/client/print-comic.ts';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { ExportComic } from '#lib/features/comics/client/export-comic.ts';
import { DownloadComic } from './download-comic';
import { Reader, ReaderMessage, ReaderNoDeps } from './reader';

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
const bar = HtmlLocator.role('banner');

describe('Reader', () => {
	it.effect('links back to the comic and to the Library', () =>
		Effect.gen(function* () {
			const scene = yield* HtmlScene.make(Reader, { title: 'The title', comic });
			scene
				.expect(Locator.inside(bar, HtmlLocator.role('link', { name: m.backToEditing() })))
				.toHaveAttribute('href', `/comic/${comic.id}`)
				.expect(Locator.inside(bar, HtmlLocator.role('link', { name: m.library() })))
				.toHaveAttribute('href', '/');
		}),
	);

	it.effect(
		'REQ-299-2: the end card says "The end", counts the panels and repeats the actions',
		() =>
			Effect.gen(function* () {
				const scene = yield* HtmlScene.make(Reader, { title: 'The title', comic });
				scene
					.expect(HtmlLocator.role('region', { name: m.theEnd() }))
					.toExist()
					.expect(Locator.text(m.panelCountMany({ count: comic.panels.length })))
					.toExist()
					.expect(HtmlLocator.role('link', { name: m.backToEditing() }))
					.toHaveCount(2)
					.expect(HtmlLocator.role('button', { name: m.download() }))
					.toHaveCount(2)
					.expect(HtmlLocator.role('link', { name: m.library() }))
					.toHaveCount(2)
					// The bar is the Reader's own banner, with no navigation (REQ-299-1).
					.expect(HtmlLocator.role('banner'))
					.toHaveCount(1)
					.expect(HtmlLocator.role('navigation'))
					.toHaveCount(0);
			}),
	);

	it.effect('REQ-299-1: the bar fades as the page scrolls down and comes back on the way up', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(ReaderNoDeps, { title: 'The title', comic });
			s.send(ReaderMessage.Scrolled({ top: 400 }));
			assert.isTrue(s.model.barHidden);
			// A nudge smaller than a step changes nothing.
			s.send(ReaderMessage.Scrolled({ top: 396 }));
			assert.isTrue(s.model.barHidden);
			s.send(ReaderMessage.Scrolled({ top: 300 }));
			assert.isFalse(s.model.barHidden);
			s.send(ReaderMessage.Scrolled({ top: 800 })).send(ReaderMessage.Tapped());
			assert.isFalse(s.model.barHidden);
		}),
	);

	it.effect('REQ-299-1: the bar comes back on focus and stays while it holds focus', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(ReaderNoDeps, { title: 'The title', comic });
			s.send(ReaderMessage.Scrolled({ top: 400 })).send(
				ReaderMessage.FocusedBar({ within: false }),
			);
			assert.isFalse(s.model.barHidden);
			s.send(ReaderMessage.Scrolled({ top: 900 }));
			assert.isFalse(s.model.barHidden);
			// Moving between its own actions keeps it; leaving it lets it fade again.
			s.send(ReaderMessage.LeftBar({ within: true })).send(ReaderMessage.Scrolled({ top: 1400 }));
			assert.isFalse(s.model.barHidden);
			s.send(ReaderMessage.LeftBar({ within: false })).send(ReaderMessage.Scrolled({ top: 1900 }));
			assert.isTrue(s.model.barHidden);
		}),
	);

	it.effect('Download offers print, which opens the print dialog and closes the menu', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(ReaderNoDeps, { title: 'The title', comic });
			s.send(ReaderMessage.OpenedDownload({ place: 'end' }));
			assert.strictEqual(s.model.downloadOpen, 'end');
			// An open menu keeps the bar.
			s.send(ReaderMessage.Scrolled({ top: 400 }));
			assert.isFalse(s.model.barHidden);
			s.send(ReaderMessage.PickedDownload({ value: 'print' })).expectExact(PrintComic);
			assert.isNull(s.model.downloadOpen);
			s.resolve(PrintComic, Component.noop);
		}),
	);

	it.effect('REQ-88-1: "Download to read anywhere" saves the comic as the Reader shows it', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(ReaderNoDeps, { title: 'The title', comic });
			s.send(ReaderMessage.OpenedDownload({ place: 'bar' }))
				.send(ReaderMessage.PickedDownload({ value: 'file' }))
				.expectExact(DownloadComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, { title: 'The title', comic });
			assert.isNull(s.model.downloadOpen);
			s.resolve(DownloadComic, Component.noop);
		}),
	);

	it.effect('REQ-90-1: "Back up or move to another browser" exports the comic data', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(ReaderNoDeps, { title: 'The title', comic });
			s.send(ReaderMessage.OpenedDownload({ place: 'end' }))
				.send(ReaderMessage.PickedDownload({ value: 'backup' }))
				.expectExact(ExportComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, { title: 'The title', comic });
			assert.isNull(s.model.downloadOpen);
			s.resolve(ExportComic, Component.noop);
		}),
	);
});
