import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { ExportComic } from '#lib/features/comics/client/export-comic.ts';
import { RenameComic, RenameComicFailure } from '#lib/features/comics/client/rename-comic.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { DownloadComic } from '../reader/download-comic';
import { SaveSidePanels } from '#lib/features/settings/client/side-panels.ts';
import type { Selection } from './selection';
import { WorkspaceEvents, WorkspaceMessage, WorkspaceNoDeps } from './workspace';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = example as Comic;

const workspace = (selection: Selection = { _tag: 'Cover' }) =>
	Story.make(WorkspaceNoDeps, {
		title: comic.title,
		comic,
		selection,
		importedCopy: false,
		drawing: null,
		deletePage: null,
	}).pipe(
		Effect.map((s) =>
			s.shared(PreferencesNoDeps, { locale: 'en', theme: 'system' }).loaded('sidePanels', 'shown'),
		),
	);

describe('Workspace', () => {
	it.effect('saves a trimmed title (REQ-398-5)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.StartedEditingTitle())
				.resolve(HtmlCommand.Focus, { found: true })
				.send(WorkspaceMessage.ChangedTitle({ text: '  Moon landing  ' }))
				.send(WorkspaceMessage.SubmittedTitle())
				.expectExact(RenameComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic.id,
				title: 'Moon landing',
			});
			s.resolve(RenameComic, Component.noop).resolve(HtmlCommand.Focus, { found: true });
			assert.isFalse(s.model.editingTitle);
		}),
	);

	it.effect('refuses an empty title and keeps the field open (REQ-398-4)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.StartedEditingTitle())
				.resolve(HtmlCommand.Focus, { found: true })
				.send(WorkspaceMessage.ChangedTitle({ text: '   ' }))
				.send(WorkspaceMessage.SubmittedTitle())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.titleError, 'empty');
			assert.isTrue(s.model.editingTitle);
			// Typing again clears the mark.
			s.send(WorkspaceMessage.ChangedTitle({ text: 'M' }));
			assert.isNull(s.model.titleError);
		}),
	);

	it.effect('Cancel leaves the title as it was (REQ-398-3)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.StartedEditingTitle())
				.resolve(HtmlCommand.Focus, { found: true })
				.send(WorkspaceMessage.ChangedTitle({ text: 'Moon landing' }))
				.send(WorkspaceMessage.CancelledTitle())
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isFalse(s.model.editingTitle);
			assert.strictEqual(s.model.draftTitle, 'Moon landing');
		}),
	);

	it.effect('keeps the field open and says so when the title can\u2019t be saved', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.StartedEditingTitle())
				.resolve(HtmlCommand.Focus, { found: true })
				.send(WorkspaceMessage.ChangedTitle({ text: 'Moon landing' }))
				.send(WorkspaceMessage.SubmittedTitle())
				.fail(RenameComic, new RenameComicFailure());
			assert.strictEqual(s.model.titleError, 'notSaved');
			assert.isTrue(s.model.editingTitle);
		}),
	);

	it.effect('REQ-90-1: Export saves the backup and the file to read', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.OpenedShare())
				.send(WorkspaceMessage.PickedShare({ value: 'backup' }))
				.expectExact(ExportComic);
			assert.deepStrictEqual(s.pending[0]?.command.args, { title: comic.title, comic });
			assert.isFalse(s.model.shareOpen);
			s.resolve(ExportComic, Component.noop)
				.send(WorkspaceMessage.PickedShare({ value: 'file' }))
				.expectExact(DownloadComic)
				.resolve(DownloadComic, Component.noop);
		}),
	);

	it.effect('follows the breakpoint, where the canvas replaces the stage (#796)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			assert.isFalse(s.model.wide);
			s.send(WorkspaceMessage.ChangedWide({ wide: true }));
			assert.isTrue(s.model.wide);
			s.send(WorkspaceMessage.ChangedWide({ wide: false }));
			assert.isFalse(s.model.wide);
		}),
	);

	it.effect('Draw asks the App to focus the panel image (#795)', () =>
		Effect.gen(function* () {
			const s = yield* workspace({ _tag: 'Panel', panelId: comic.panels[0]?.id ?? '' });
			s.send(WorkspaceMessage.PressedDraw()).emitted(WorkspaceEvents.AskedDraw());
		}),
	);

	it.effect('Add panel opens the storyboard popup after the selected panel (#795)', () =>
		Effect.gen(function* () {
			const s = yield* workspace({ _tag: 'Panel', panelId: comic.panels[0]?.id ?? '' });
			s.send(WorkspaceMessage.PressedAddPanel()).send(WorkspaceMessage.PressedAddPanel());
			assert.deepStrictEqual(s.model.add, { index: 1, seq: 2 });
			assert.strictEqual(s.model.tab, 'pages');
		}),
	);

	it.effect('Add panel does nothing without a selected panel (#795)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.PressedAddPanel());
			assert.isNull(s.model.add);
		}),
	);

	it.effect('hiding the side panels shows at once and is stored, and shows them again (#795)', () =>
		Effect.gen(function* () {
			const s = yield* workspace();
			s.send(WorkspaceMessage.ToggledSidePanels()).expectExact(SaveSidePanels);
			assert.strictEqual(s.model.sidePanels, 'hidden');
			assert.deepStrictEqual(s.pending[0]?.command.args, { sidePanels: 'hidden' });
			s.resolve(SaveSidePanels, undefined)
				.send(WorkspaceMessage.ToggledSidePanels())
				.expectExact(SaveSidePanels);
			assert.strictEqual(s.model.sidePanels, 'shown');
			s.resolve(SaveSidePanels, undefined);
		}),
	);
});
