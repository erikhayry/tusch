import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { KeepPanelImage } from '#lib/features/panels/client/keep-panel-image.ts';
import { RestorePanelImage } from '#lib/features/panels/client/restore-panel-image.ts';
import { COVER_ID, type Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { Component } from 'effect/ui';
import { PanelImageEvents, PanelImageMessage } from './panel-image/model';
import { PanelImageNoDeps } from './panel-image';
import { withStarter } from './panel-image/kids-stage';

const english = { locale: 'en', theme: 'system', provider: 'openai', ai: true } as const;
const MIRA = 'aaaaaaaa-0000-4000-8000-000000000003';
const CAT = 'aaaaaaaa-0000-4000-8000-000000000004';
const PANEL = 'aaaaaaaa-0000-4000-8000-000000000002';

const kidsComic = (scene: string): Comic => ({
	id: 'aaaaaaaa-0000-4000-8000-000000000001',
	title: 'The Brave Cat',
	style: 'crayon',
	imageFormat: 'portrait',
	written: true,
	kids: true,
	panels: [
		{
			id: PANEL,
			editorialTitle: '',
			visualDescription: scene,
			captions: [],
			dialogue: [],
			characterIds: [MIRA, CAT],
		},
	],
	characters: [
		{
			id: MIRA,
			name: 'Mira',
			look: 'Curly red hair',
			images: [
				{
					id: 'aaaaaaaa-0000-4000-8000-0000000000c1',
					panelId: PANEL,
					head: { src: 'a.webp', width: 10, height: 10 },
					full: { src: 'b.webp', width: 10, height: 20 },
				},
				{
					id: 'aaaaaaaa-0000-4000-8000-0000000000c2',
					panelId: PANEL,
					head: { src: 'c.webp', width: 10, height: 10 },
					full: { src: 'd.webp', width: 10, height: 20 },
				},
			],
		},
		{ id: CAT, name: 'Cat', look: 'A black cat', images: [] },
	],
});

const stage = (comic: Comic) =>
	Story.make(PanelImageNoDeps, { comic, panelId: PANEL }).pipe(
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, english)
				.loaded('loop', { askBeforeDrawing: false, checkAfterDrawing: false }),
		),
	);

describe('PanelImage in a kids comic', () => {
	it.effect('REQ-755-2: Draw my picture sends nothing before the scene has 5 words', () =>
		Effect.gen(function* () {
			const s = yield* stage(kidsComic('The cat climbs up'));
			s.send(PanelImageMessage.RequestedDrawing()).expectNone();
			assert.isNull(s.model.request);
		}),
	);

	it.effect(
		"REQ-755-3, REQ-032: draws once from the child's words, with each character's latest crop",
		() =>
			Effect.gen(function* () {
				const s = yield* stage(kidsComic('The cat climbs the tall tree'));
				s.send(PanelImageMessage.RequestedDrawing())
					.expectExact(CreatePanelImage)
					.emitted(PanelImageEvents.Drawing({ panelId: PANEL }));
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					request: {
						comicId: 'aaaaaaaa-0000-4000-8000-000000000001',
						panelId: PANEL,
						instructions: '',
						useCurrentImage: false,
						variant: null,
						photos: [],
						references: [{ characterId: MIRA, imageId: 'aaaaaaaa-0000-4000-8000-0000000000c2' }],
					},
				});
				s.keepPending(CreatePanelImage).send(PanelImageMessage.RequestedDrawing());
				assert.strictEqual(s.pending.length, 1);
				s.resolve(CreatePanelImage, { failedVariant: null }).emitted(
					PanelImageEvents.Drawing({ panelId: null }),
				);
				// Focus goes to the new picture.
				s.resolve(HtmlCommand.Focus, { found: true });
			}),
	);
});

const picture = (src: string) => ({ alt: src, portrait: { src, width: 2, height: 3 } });
const drawn = (previous = false): Comic => {
	const comic = kidsComic('The cat climbs the tall tree');
	return {
		...comic,
		panels: comic.panels.map((panel) => ({
			...panel,
			image: picture('new.webp'),
			...(previous && { previousImage: { image: picture('old.webp'), cropIds: [] } }),
		})),
	};
};

describe('Talk to the AI (#757)', () => {
	it('REQ-757-2: a tip starts a sentence after what is typed, for the child to finish', () => {
		assert.strictEqual(withStarter('', 'Make the'), 'Make the ');
		assert.strictEqual(withStarter('Hello', 'Move the'), 'Hello Move the ');
		assert.strictEqual(withStarter('Hello ', 'Move the'), 'Hello Move the ');
	});

	it.effect('REQ-757-1: Redraw sends nothing until the child says something', () =>
		Effect.gen(function* () {
			const s = yield* stage(drawn());
			s.send(PanelImageMessage.ChangedTalk({ text: '   ' }))
				.send(PanelImageMessage.RequestedRedraw())
				.expectNone();
		}),
	);

	it.effect(
		'REQ-757-1, REQ-032: redraws once from the current picture, and keeps what was asked',
		() =>
			Effect.gen(function* () {
				const s = yield* stage(drawn());
				s.send(PanelImageMessage.ChangedTalk({ text: ' Make the cat orange ' }))
					.send(PanelImageMessage.RequestedRedraw())
					.expectExact(CreatePanelImage)
					.emitted(PanelImageEvents.Drawing({ panelId: PANEL }));
				const { request } = s.pending[0]?.command.args as {
					request: { instructions: string; useCurrentImage: boolean };
				};
				assert.strictEqual(request.instructions, 'Make the cat orange');
				assert.isTrue(request.useCurrentImage);
				assert.strictEqual(s.model.asked[PANEL], 'Make the cat orange');
				assert.strictEqual(s.model.talk[PANEL], '');
				s.keepPending(CreatePanelImage).send(PanelImageMessage.RequestedRedraw());
				assert.strictEqual(s.pending.length, 1);
				// No toast: the two pictures are shown to choose from.
				s.resolve(CreatePanelImage, { failedVariant: null })
					.emitted(PanelImageEvents.Drawing({ panelId: null }))
					.resolve(HtmlCommand.Focus, { found: true });
				assert.isNull(s.model.offered);
			}),
	);

	it.effect('REQ-757-5: Close after a failure puts the words back in the field', () =>
		Effect.gen(function* () {
			const s = yield* stage(drawn());
			s.send(PanelImageMessage.ChangedTalk({ text: 'Make it night' }))
				.send(PanelImageMessage.RequestedRedraw())
				.emitted(PanelImageEvents.Drawing({ panelId: PANEL }))
				.fail(CreatePanelImage, new GenerationFailure({ reason: 'refused', details: null }))
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.send(PanelImageMessage.ClosedFailure())
				.expectExact(HtmlCommand.Focus);
			assert.strictEqual(s.model.talk[PANEL], 'Make it night');
			assert.isNull(s.model.request);
			s.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('REQ-757-3: Keep the new one keeps it, then focus goes to the field', () =>
		Effect.gen(function* () {
			const s = yield* stage(drawn(true));
			s.send(PanelImageMessage.PressedKeep({ panelId: PANEL }))
				.expectExact(KeepPanelImage)
				.keepPending(KeepPanelImage)
				.send(PanelImageMessage.PressedKeep({ panelId: PANEL }));
			assert.strictEqual(s.pending.length, 1);
			s.resolve(KeepPanelImage, Component.noop).expectExact(HtmlCommand.Focus);
			s.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.keeping);
		}),
	);

	it.effect('REQ-757-4: Go back to the last one restores it, then focus goes to the field', () =>
		Effect.gen(function* () {
			const s = yield* stage(drawn(true));
			s.send(PanelImageMessage.PressedRestore({ panelId: PANEL })).expectExact(RestorePanelImage);
			s.resolve(RestorePanelImage, Component.noop).expectExact(HtmlCommand.Focus);
			s.resolve(HtmlCommand.Focus, { found: true });
		}),
	);
});

describe('the kids cover (#758)', () => {
	const coverStage = (comic: Comic) =>
		Story.make(PanelImageNoDeps, { comic, panelId: COVER_ID }).pipe(
			Effect.map((s) =>
				s
					.shared(PreferencesNoDeps, english)
					.loaded('loop', { askBeforeDrawing: false, checkAfterDrawing: false }),
			),
		);

	it.effect('REQ-758-2, REQ-032: Draw my cover asks once, with no instruction', () =>
		Effect.gen(function* () {
			const s = yield* coverStage(kidsComic(''));
			s.send(PanelImageMessage.RequestedDrawing())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: COVER_ID }));
			const { request } = s.pending[0]?.command.args as {
				request: { panelId: string; instructions: string; useCurrentImage: boolean };
			};
			assert.strictEqual(request.panelId, COVER_ID);
			assert.strictEqual(request.instructions, '');
			assert.isFalse(request.useCurrentImage);
			s.keepPending(CreatePanelImage).send(PanelImageMessage.RequestedDrawing());
			assert.strictEqual(s.pending.length, 1);
			s.fail(
				CreatePanelImage,
				new GenerationFailure({ reason: 'provider', details: null }),
			).emitted(PanelImageEvents.Drawing({ panelId: null }));
		}),
	);

	it.effect('REQ-758-3: a drawn cover is redrawn from itself with what the child said', () =>
		Effect.gen(function* () {
			const s = yield* coverStage({ ...kidsComic(''), cover: picture('cover.webp') });
			s.send(PanelImageMessage.ChangedTalk({ text: 'Make the sky pink' }))
				.send(PanelImageMessage.RequestedRedraw())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: COVER_ID }));
			const { request } = s.pending[0]?.command.args as {
				request: { instructions: string; useCurrentImage: boolean; references: unknown[] };
			};
			assert.strictEqual(request.instructions, 'Make the sky pink');
			assert.isTrue(request.useCurrentImage);
			assert.deepStrictEqual(request.references, []);
			s.fail(
				CreatePanelImage,
				new GenerationFailure({ reason: 'provider', details: null }),
			).emitted(PanelImageEvents.Drawing({ panelId: null }));
		}),
	);
});
