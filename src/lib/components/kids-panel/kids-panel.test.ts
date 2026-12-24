import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component, Router } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { ChangePanelText } from '#lib/features/panels/client/change-panel-text.ts';
import {
	AddKidsCharacter,
	AddKidsPanel,
	SaveKidsScene,
	SetPanelCast,
} from '#lib/features/panels/client/kids-panel.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { KidsPanelMessage, withScene } from './kids-panel/model';
import { KidsPanelNoDeps } from './kids-panel';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
const COMIC = 'aaaaaaaa-0000-4000-8000-000000000001';
const PANEL = 'aaaaaaaa-0000-4000-8000-000000000002';
const MIRA = 'aaaaaaaa-0000-4000-8000-000000000003';
const CAT = 'aaaaaaaa-0000-4000-8000-000000000004';

const comic: Comic = {
	id: COMIC,
	title: 'The Brave Cat',
	style: 'crayon',
	imageFormat: 'portrait',
	written: true,
	kids: true,
	panels: [
		{
			id: PANEL,
			editorialTitle: '',
			visualDescription: 'The cat climbs',
			captions: [],
			dialogue: [],
			characterIds: [CAT],
		},
	],
	characters: [
		{ id: MIRA, name: 'Mira', look: 'Curly red hair', images: [] },
		{ id: CAT, name: 'Cat', look: 'A black cat', images: [] },
	],
};

const screen = () =>
	Story.make(KidsPanelNoDeps, { title: 'The Brave Cat', comic, panelId: PANEL }).pipe(
		Effect.map((s) => s.shared(PreferencesNoDeps, english)),
	);

describe('KidsPanel', () => {
	it('counts the scene as typed, before it is kept', () => {
		assert.strictEqual(
			withScene(comic, PANEL, 'A new scene').panels[0]?.visualDescription,
			'A new scene',
		);
	});

	it.effect('REQ-755-1: keeps the scene after a pause, and at once when the field is left', () =>
		Effect.gen(function* () {
			const s = yield* screen();
			assert.strictEqual(s.model.scene, 'The cat climbs');
			s.send(KidsPanelMessage.ChangedScene({ text: 'The cat climbs the tree' })).expectExact(
				SaveKidsScene,
			);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: COMIC,
				panelId: PANEL,
				scene: 'The cat climbs the tree',
				pause: true,
			});
			s.keepPending(SaveKidsScene).send(KidsPanelMessage.LeftScene());
			assert.deepStrictEqual(s.pending.at(-1)?.command.args, {
				comicId: COMIC,
				panelId: PANEL,
				scene: 'The cat climbs the tree',
				pause: false,
			});
			// The save still waiting was replaced (`switch`): only the latest words are written.
			s.resolve(SaveKidsScene, Component.noop);
		}),
	);

	it.effect('REQ-755-4: a toggle puts a character in the panel or takes them out', () =>
		Effect.gen(function* () {
			const s = yield* screen();
			s.send(KidsPanelMessage.ToggledCast({ characterId: MIRA, pressed: true })).expectExact(
				SetPanelCast,
			);
			assert.deepStrictEqual(
				(s.pending[0]?.command.args as { characterIds: unknown }).characterIds,
				[CAT, MIRA],
			);
			s.resolve(SetPanelCast, Component.noop);
			s.send(KidsPanelMessage.ToggledCast({ characterId: CAT, pressed: false })).expectExact(
				SetPanelCast,
			);
			assert.deepStrictEqual(
				(s.pending[0]?.command.args as { characterIds: unknown }).characterIds,
				[],
			);
			s.resolve(SetPanelCast, Component.noop);
		}),
	);

	it.effect('REQ-755-4: a new character needs a name and a look', () =>
		Effect.gen(function* () {
			const s = yield* screen();
			s.send(KidsPanelMessage.OpenedNewCharacter()).expectExact(HtmlCommand.Focus);
			s.resolve(HtmlCommand.Focus, { found: true });
			s.send(KidsPanelMessage.SubmittedCharacter()).expectExact(HtmlCommand.Focus);
			s.resolve(HtmlCommand.Focus, { found: true });
			assert.isTrue(s.model.newCharacter?.checked);
			s.send(KidsPanelMessage.ChangedCharacterName({ text: 'Rex' }))
				.send(KidsPanelMessage.ChangedCharacterLook({ text: 'A green dragon' }))
				.send(KidsPanelMessage.SubmittedCharacter())
				.expectExact(AddKidsCharacter);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: COMIC,
				panelId: PANEL,
				input: { name: 'Rex', look: 'A green dragon' },
			});
			s.resolve(AddKidsCharacter, Component.noop).resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.newCharacter);
		}),
	);

	it.effect(
		'REQ-755-5: speech is said by a character in the panel, and empty words are refused',
		() =>
			Effect.gen(function* () {
				const s = yield* screen();
				s.send(KidsPanelMessage.OpenedNewText({ kind: 'line' })).expectExact(HtmlCommand.Focus);
				s.resolve(HtmlCommand.Focus, { found: true });
				assert.strictEqual(s.model.newText?.characterId, CAT);
				s.send(KidsPanelMessage.SubmittedNewText()).expectExact(HtmlCommand.Focus);
				s.resolve(HtmlCommand.Focus, { found: true });
				assert.isTrue(s.model.newText?.empty);
				s.send(KidsPanelMessage.ChangedNewText({ text: ' Hold on! ' }))
					.send(KidsPanelMessage.SubmittedNewText())
					.expectExact(ChangePanelText);
				assert.deepStrictEqual((s.pending[0]?.command.args as { change: unknown }).change, {
					_tag: 'AddLine',
					characterId: CAT,
					text: 'Hold on!',
				});
				s.resolve(ChangePanelText, Component.noop).resolve(HtmlCommand.Focus, { found: true });
			}),
	);

	it.effect('REQ-755-6, REQ-032: New panel adds one after this panel and opens it', () =>
		Effect.gen(function* () {
			const s = yield* screen();
			s.send(KidsPanelMessage.RequestedNewPanel()).expectExact(AddKidsPanel);
			assert.deepStrictEqual(s.pending[0]?.command.args, { comicId: COMIC, index: 1 });
			s.keepPending(AddKidsPanel).send(KidsPanelMessage.RequestedNewPanel());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(AddKidsPanel, 'aaaaaaaa-0000-4000-8000-000000000009');
			s.resolve(Router.Push, 'navigated');
		}),
	);
});
