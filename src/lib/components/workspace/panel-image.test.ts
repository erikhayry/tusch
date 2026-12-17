import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { RemovePanelVariant } from '#lib/features/panels/client/remove-panel-variant.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { PanelImageEvents, PanelImageMessage, PanelImageNoDeps } from './panel-image';

const english = { locale: 'en', theme: 'system' } as const;
const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const [first, second] = comic?.panels ?? [];

const stage = (panelId = first?.id ?? '') =>
	Story.make(PanelImageNoDeps, { comic: comic as Comic, panelId }).pipe(
		Effect.map((s) => s.shared(PreferencesNoDeps, english)),
	);

describe('PanelImage', () => {
	it.effect(
		'sends the drawer\u2019s instructions once, however often it is submitted (REQ-032)',
		() =>
			Effect.gen(function* () {
				const s = yield* stage();
				s.send(PanelImageMessage.ToggledDrawer())
					.send(PanelImageMessage.ChangedInstructions({ text: 'A rainy night' }))
					.send(PanelImageMessage.Submitted())
					.expectExact(CreatePanelImage)
					.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }));
				assert.deepStrictEqual(s.pending[0]?.command.args, {
					request: {
						comicId: comic?.id,
						panelId: first?.id,
						instructions: 'A rainy night',
						useCurrentImage: false,
						variant: null,
					},
				});
				s.keepPending(CreatePanelImage).send(PanelImageMessage.Submitted());
				assert.strictEqual(s.pending.length, 1);
				assert.strictEqual(s.model.runs, 1);
				s.fail(
					CreatePanelImage,
					new GenerationFailure({ reason: 'connection', details: null }),
				).emitted(PanelImageEvents.Drawing({ panelId: null }));
			}),
	);

	it.effect('another panel can\u2019t open the drawer while one is drawn (REQ-468-4)', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }))
				.keepPending(CreatePanelImage);
			s.props({ comic: comic as Comic, panelId: second?.id ?? '' })
				.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.Submitted());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(CreatePanelImage, { failedVariant: null }).emitted(
				PanelImageEvents.Drawing({ panelId: null }),
			);
		}),
	);

	it.effect('Cancel stops the request and gives focus back to Generate (REQ-301-3)', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }))
				.keepPending(CreatePanelImage)
				.send(PanelImageMessage.Cancelled())
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.request);
		}),
	);

	it.effect('a failure keeps what was asked, and Try again sends it again (REQ-447-2)', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.ChangedInstructions({ text: 'Rain' }))
				.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }))
				.fail(CreatePanelImage, new GenerationFailure({ reason: 'noImage', details: 'no image' }))
				.emitted(PanelImageEvents.Drawing({ panelId: null }));
			assert.deepStrictEqual(s.model.request?.failure, { reason: 'noImage', details: 'no image' });
			s.send(PanelImageMessage.TriedAgain())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }));
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				request: {
					comicId: comic?.id,
					panelId: first?.id,
					instructions: 'Rain',
					useCurrentImage: false,
					variant: null,
				},
			});
			assert.strictEqual(s.model.runs, 2);
			s.fail(CreatePanelImage, new GenerationFailure({ reason: 'connection', details: null }))
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.send(PanelImageMessage.ClosedFailure())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.request);
		}),
	);

	it.effect('a variant that didn\u2019t come is offered again, and made alone (REQ-103-3)', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }))
				.resolve(CreatePanelImage, { failedVariant: 'landscape' })
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(s.model.partial, { panelId: first?.id, variant: 'landscape' });
			assert.strictEqual(s.model.tab, 'portrait');
			// The partial card's Try again sends this.
			s.send(PanelImageMessage.CreatedVariant({ variant: 'landscape' }))
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }));
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				request: {
					comicId: comic?.id,
					panelId: first?.id,
					instructions: '',
					useCurrentImage: false,
					variant: 'landscape',
				},
			});
			assert.isNull(s.model.partial);
			assert.strictEqual(s.model.tab, 'landscape');
			s.resolve(CreatePanelImage, { failedVariant: null })
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('Remove this version asks first and removes once (REQ-279-2)', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.PickedVariant({ variant: 'landscape' }))
				.send(PanelImageMessage.AskedRemoveVariant())
				.expectExact();
			assert.deepStrictEqual(s.model.removing, {
				panelId: first?.id,
				variant: 'landscape',
				confirmed: false,
			});
			s.send(PanelImageMessage.ConfirmedRemove()).expectExact(RemovePanelVariant);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: first?.id,
				variant: 'landscape',
			});
			s.keepPending(RemovePanelVariant).send(PanelImageMessage.ConfirmedRemove());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(RemovePanelVariant, Component.noop).resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.removing);
			assert.strictEqual(s.model.tab, 'portrait');
		}),
	);

	it.effect('Cancel in the dialog removes nothing and goes back to the button', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.AskedRemoveVariant())
				.send(PanelImageMessage.CancelledRemove())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.removing);
		}),
	);
});
