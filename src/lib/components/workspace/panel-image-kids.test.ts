import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { PanelImageEvents, PanelImageMessage, PanelImageNoDeps } from './panel-image';

const english = { locale: 'en', theme: 'system' } as const;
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
		Effect.map((s) => s.shared(PreferencesNoDeps, english)),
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
						photo: null,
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
