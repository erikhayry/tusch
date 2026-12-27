import { assert, describe, it } from '@effect/vitest';
import { Effect, Struct } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { applyPanelTextChange } from '#lib/features/comics/client/panel-commands.ts';
import {
	ChangePanelText,
	ChangePanelTextFailure,
} from '#lib/features/panels/client/change-panel-text.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { SuggestTexts } from '#lib/features/panels/client/suggest-texts.ts';
import type { Comic, Panel } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { panelTextStep } from '#lib/features/comics/client/text-history.ts';
import type { PanelTextChange } from '#lib/features/panels/contracts/panel-text.ts';
import { focusAfter } from './panel-text/focus';
import { PanelTextEvents, PanelTextMessage } from './panel-text/model';
import { PanelTextNoDeps } from './panel-text';
import { settingOf } from './setting';

const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
const panel = comic?.panels.find(({ captions }) => captions.length > 1) as Panel;
const [hero] = comic?.characters ?? [];
const withLines: Panel = {
	...panel,
	dialogue: ['One', 'Two', 'Three'].map((text) => ({ characterId: hero?.id ?? '', text })),
};

describe('editing a panel text (REQ-019, REQ-020)', () => {
	it('adds, edits, moves and removes a caption, and refuses one that is not there', () => {
		const [first = '', second = ''] = panel.captions;
		const added = applyPanelTextChange(panel, { _tag: 'AddCaption', text: 'END' });
		assert.deepStrictEqual(added?.captions, [...panel.captions, 'END']);
		const edited = applyPanelTextChange(panel, {
			_tag: 'Edit',
			kind: 'caption',
			index: 0,
			text: 'NEW',
		});
		assert.deepStrictEqual(edited?.captions.slice(0, 2), ['NEW', second]);
		const moved = applyPanelTextChange(panel, { _tag: 'Move', kind: 'caption', index: 0, by: 1 });
		assert.deepStrictEqual(moved?.captions.slice(0, 2), [second, first]);
		const removed = applyPanelTextChange(panel, { _tag: 'Remove', kind: 'caption', index: 0 });
		assert.deepStrictEqual(removed?.captions, panel.captions.slice(1));
		assert.isNull(applyPanelTextChange(panel, { _tag: 'Move', kind: 'caption', index: 0, by: -1 }));
		assert.isNull(applyPanelTextChange(panel, { _tag: 'Remove', kind: 'caption', index: 99 }));
	});

	it('edits a line and keeps its speaker', () => {
		const edited = applyPanelTextChange(withLines, {
			_tag: 'Edit',
			kind: 'line',
			index: 1,
			text: 'New',
		});
		assert.deepStrictEqual(edited?.dialogue[1], { characterId: hero?.id, text: 'New' });
		assert.deepStrictEqual(edited?.captions, panel.captions);
	});
});

describe('focus after an edit (REQ-225)', () => {
	const remove = (index: number) => ({ _tag: 'Remove', kind: 'caption', index }) as const;
	it('REQ-225-1: a removed caption gives its place to the next one', () => {
		assert.deepStrictEqual(focusAfter(3, remove(0)), {
			_tag: 'Button',
			kind: 'caption',
			button: 'delete',
			index: 0,
		});
	});
	it('REQ-225-2: the last one gives it to the one before, and the only one to the heading', () => {
		assert.deepStrictEqual(focusAfter(2, remove(1)), {
			_tag: 'Button',
			kind: 'caption',
			button: 'delete',
			index: 0,
		});
		assert.deepStrictEqual(focusAfter(1, remove(0)), { _tag: 'Heading', kind: 'caption' });
	});
	it('a moved text keeps its button where it still has one', () => {
		const move = (index: number, by: -1 | 1) =>
			focusAfter(3, { _tag: 'Move', kind: 'line', index, by });
		assert.deepStrictEqual(move(1, -1), { _tag: 'Button', kind: 'line', button: 'down', index: 0 });
		assert.deepStrictEqual(move(0, 1), { _tag: 'Button', kind: 'line', button: 'down', index: 1 });
		assert.deepStrictEqual(move(1, 1), { _tag: 'Button', kind: 'line', button: 'up', index: 2 });
	});
});

describe('the setting chips (REQ-495)', () => {
	it('names each part the panel has, and leaves out the rest', () => {
		const chips = settingOf({ ...panel, year: 1931, timeOfDay: 'morning', season: 'spring' });
		const shown = chips.map(({ label, value }) => [label(), value()]);
		assert.deepInclude(shown, ['Time of day', 'Morning']);
		assert.deepInclude(shown, ['Season', 'Spring']);
		assert.deepInclude(shown, ['Year', '1931']);
		const bare = Struct.omit(panel, ['year', 'timeOfDay', 'season', 'place']);
		assert.deepStrictEqual(settingOf(bare), []);
	});
});

describe('PanelText', () => {
	const shown: Comic = { ...(comic as Comic), panels: [withLines] };
	/** What a kept change tells the editor: its step of Undo, from the comic before it (#808). */
	const changed = (change: PanelTextChange, from: Comic = shown) => {
		const step = panelTextStep(from, panel.id, change);
		if (step === null) {
			throw new Error('The change makes no step');
		}
		return PanelTextEvents.Changed({ step });
	};
	const make = () =>
		Story.make(PanelTextNoDeps, {
			comic: shown,
			panelId: panel.id,
		}).pipe(Effect.map((s) => s.shared(PreferencesNoDeps, english)));

	it.effect('REQ-019: a new caption is kept once, and its field empties', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(PanelTextMessage.SubmittedNewCaption()).expectExact();
			assert.isTrue(s.model.newCaptionEmpty);
			s.send(PanelTextMessage.ChangedNewCaption({ text: '  END  ' }))
				.send(PanelTextMessage.SubmittedNewCaption())
				.expectExact(ChangePanelText);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: panel.id,
				change: { _tag: 'AddCaption', text: 'END' },
			});
			s.keepPending(ChangePanelText).send(PanelTextMessage.SubmittedNewCaption());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(ChangePanelText, Component.noop).emitted(
				changed({ _tag: 'AddCaption', text: 'END' }),
			);
			assert.deepStrictEqual([s.model.newCaption, s.model.saving], ['', false]);
		}),
	);

	it.effect('REQ-020: an edit is refused empty, kept trimmed, and focus goes back to Edit', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(PanelTextMessage.StartedEdit({ kind: 'line', index: 1 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelTextMessage.ChangedEdit({ text: ' ' }))
				.send(PanelTextMessage.SubmittedEdit())
				.expectExact();
			assert.isTrue(s.model.editing?.empty);
			s.send(PanelTextMessage.ChangedEdit({ text: 'New ' }))
				.send(PanelTextMessage.SubmittedEdit())
				.expectExact(ChangePanelText);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: panel.id,
				change: { _tag: 'Edit', kind: 'line', index: 1, text: 'New' },
			});
			s.resolve(ChangePanelText, Component.noop)
				.emitted(changed({ _tag: 'Edit', kind: 'line', index: 1, text: 'New' }))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.editing);
		}),
	);

	it.effect('REQ-524-5: a written scene is refused empty, kept trimmed, focus stays (#801)', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(PanelTextNoDeps, {
				comic: { ...(comic as Comic), written: true, panels: [withLines] },
				panelId: panel.id,
			}).pipe(Effect.map((story) => story.shared(PreferencesNoDeps, english)));
			// The field holds the stored scene until it is changed: nothing to save yet.
			assert.strictEqual(s.model.scene, null);
			s.send(PanelTextMessage.ChangedScene({ text: '  ' })).send(PanelTextMessage.SubmittedScene());
			assert.isTrue(s.model.scene?.empty);
			s.send(PanelTextMessage.ChangedScene({ text: ' Mira hides the map ' }))
				.send(PanelTextMessage.SubmittedScene())
				.expectExact(ChangePanelText);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: panel.id,
				change: { _tag: 'SetScene', text: 'Mira hides the map' },
			});
			s.resolve(ChangePanelText, Component.noop)
				.emitted(
					changed({ _tag: 'SetScene', text: 'Mira hides the map' }, { ...shown, written: true }),
				)
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.scene);
		}),
	);

	it.effect('a change that is not kept says so, and the next one clears it', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(PanelTextMessage.Removed({ kind: 'line', index: 0 })).fail(
				ChangePanelText,
				new ChangePanelTextFailure(),
			);
			assert.isTrue(s.model.failed);
			s.send(PanelTextMessage.Moved({ kind: 'line', index: 0, by: 1 })).expectExact(
				ChangePanelText,
			);
			assert.isFalse(s.model.failed);
			s.resolve(ChangePanelText, Component.noop)
				.emitted(changed({ _tag: 'Move', kind: 'line', index: 0, by: 1 }))
				.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	const SUGGESTED = [
		{ text: 'Go.', note: 'Shorter' },
		{ text: ' On we go. ', note: 'Warmer' },
		{ text: '   ', note: 'Empty' },
	];
	const suggestFor = (place: { kind: 'caption' | 'line' | 'scene'; index: number }) =>
		Effect.map(make(), (s) => {
			s.send(PanelTextMessage.PressedSuggest(place)).expectExact(SuggestTexts);
			return s;
		});

	it.effect('REQ-887-1: Suggest asks once, and focus goes to the first of what came', () =>
		Effect.gen(function* () {
			const s = yield* suggestFor({ kind: 'line', index: 1 });
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: panel.id,
				place: { kind: 'line', index: 1 },
			});
			assert.isTrue(s.model.suggesting?.asking);
			// A second press, on this text or another, asks nothing while the first is out.
			s.keepPending(SuggestTexts).send(
				PanelTextMessage.PressedSuggest({ kind: 'caption', index: 0 }),
			);
			assert.strictEqual(s.pending.length, 1);
			s.resolve(SuggestTexts, SUGGESTED)
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(s.model.suggesting, {
				place: { kind: 'line', index: 1 },
				asking: false,
				suggestions: SUGGESTED,
				failure: null,
			});
		}),
	);

	it.effect('REQ-887-2: a picked one is kept like an edit, trimmed, with its step of Undo', () =>
		Effect.gen(function* () {
			const s = yield* suggestFor({ kind: 'line', index: 1 });
			s.resolve(SuggestTexts, SUGGESTED).resolve(HtmlCommand.Focus, { found: true });
			// One with no text is never kept.
			s.send(PanelTextMessage.PickedSuggestion({ at: 2 })).expectExact();
			s.send(PanelTextMessage.PickedSuggestion({ at: 1 })).expectExact(ChangePanelText);
			const change = { _tag: 'Edit', kind: 'line', index: 1, text: 'On we go.' } as const;
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: panel.id,
				change,
			});
			assert.isNull(s.model.suggesting);
			s.resolve(ChangePanelText, Component.noop)
				.emitted(changed(change))
				.expectExact(HtmlCommand.Focus)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isFalse(s.model.saving);
		}),
	);

	it.effect('REQ-887-4: a picked scene replaces the scene', () =>
		Effect.gen(function* () {
			const s = yield* suggestFor({ kind: 'scene', index: 0 });
			s.resolve(SuggestTexts, SUGGESTED)
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelTextMessage.PickedSuggestion({ at: 0 }))
				.expectExact(ChangePanelText);
			const change = { _tag: 'SetScene', text: 'Go.' } as const;
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: panel.id,
				change,
			});
			s.resolve(ChangePanelText, Component.noop)
				.emitted(changed(change))
				.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('REQ-887-5: none, or a failure, says so and leaves the text as it is', () =>
		Effect.gen(function* () {
			const s = yield* suggestFor({ kind: 'caption', index: 0 });
			s.resolve(SuggestTexts, []).expectExact();
			assert.deepStrictEqual(
				[s.model.suggesting?.asking, s.model.suggesting?.suggestions, s.model.suggesting?.failure],
				[false, [], null],
			);
			// Asking again is one more request.
			s.send(PanelTextMessage.PressedSuggest({ kind: 'caption', index: 0 }))
				.fail(SuggestTexts, new GenerationFailure({ reason: 'rateLimited', details: null }))
				.expectExact();
			assert.strictEqual(s.model.suggesting?.failure, 'rateLimited');
			assert.isFalse(s.model.suggesting?.asking);
		}),
	);

	it.effect('a new key asks about the same text again, with focus on Suggest (REQ-1056-4)', () =>
		Effect.gen(function* () {
			const s = yield* suggestFor({ kind: 'line', index: 1 });
			s.fail(SuggestTexts, new GenerationFailure({ reason: 'notSetUp', details: null }))
				.send(PanelTextMessage.SavedNewKey())
				.expectExact(SuggestTexts, HtmlCommand.Focus);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: panel.id,
				place: { kind: 'line', index: 1 },
			});
			assert.deepStrictEqual(
				[s.model.suggesting?.asking, s.model.suggesting?.failure],
				[true, null],
			);
			s.resolve(HtmlCommand.Focus, { found: true }).resolve(SuggestTexts, []);
		}),
	);

	it.effect('REQ-887-6: Close and Cancel put the list away, and focus goes back to Suggest', () =>
		Effect.gen(function* () {
			const s = yield* suggestFor({ kind: 'caption', index: 0 });
			// Cancel while it is asked: the answer never comes.
			s.keepPending(SuggestTexts).send(PanelTextMessage.ClosedSuggestions());
			assert.isNull(s.model.suggesting);
			s.resolve(HtmlCommand.Focus, { found: true }).expectExact();
			// A text that moves or goes takes its list along.
			s.send(PanelTextMessage.PressedSuggest({ kind: 'line', index: 0 }))
				.resolve(SuggestTexts, SUGGESTED)
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelTextMessage.Removed({ kind: 'line', index: 0 }));
			assert.isNull(s.model.suggesting);
			s.resolve(ChangePanelText, Component.noop)
				.emitted(changed({ _tag: 'Remove', kind: 'line', index: 0 }))
				.resolve(HtmlCommand.Focus, { found: true });
		}),
	);
});
