import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { RenameComic, RenameComicFailure } from '#lib/features/comics/client/rename-comic.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { WorkspaceMessage, WorkspaceNoDeps } from './workspace';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = example as Comic;

const workspace = () =>
	Story.make(WorkspaceNoDeps, { title: comic.title, comic, selection: { _tag: 'Cover' } }).pipe(
		Effect.map((s) => s.shared(PreferencesNoDeps, { locale: 'en', theme: 'system' })),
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
});
