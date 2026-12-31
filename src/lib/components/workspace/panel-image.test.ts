import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { RemovePanelImage } from '#lib/features/panels/client/remove-panel-image.ts';
import type { Comic } from '#lib/types/comic.ts';
import { OfferRestore } from '../restore-toast/restore-toast';
import { PanelImageEvents, PanelImageMessage } from './panel-image/model';
import { SettleDrawing } from './panel-image/focus';
import { comic, first, second, settled, stage } from './panel-image/stage-story';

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
						useCurrentImage: true,
						variant: null,
						photos: [],
						references: [],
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
			// Panel 2 is shown, so focus stays there and panel 1's image is announced instead (#804).
			s.resolve(CreatePanelImage, { failedVariant: null })
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.resolve(OfferRestore, Component.noop)
				.resolve(SettleDrawing, settled(true));
			assert.strictEqual(s.model.ready, 1);
		}),
	);

	it.effect(
		'a drawing that ends with focus elsewhere leaves it there and is announced (#804)',
		() =>
			Effect.gen(function* () {
				const s = yield* stage();
				s.send(PanelImageMessage.ToggledDrawer())
					.send(PanelImageMessage.Submitted())
					.expectExact(CreatePanelImage)
					.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }))
					.keepPending(CreatePanelImage);
				// Redraw stays focusable while it draws, and opens nothing (#804).
				s.send(PanelImageMessage.ToggledDrawer());
				assert.strictEqual(s.model.drawer, null);
				s.resolve(CreatePanelImage, { failedVariant: null })
					.emitted(PanelImageEvents.Drawing({ panelId: null }))
					.resolve(OfferRestore, Component.noop)
					.resolve(SettleDrawing, settled(false));
				assert.strictEqual(s.pending.length, 0);
				assert.strictEqual(s.model.ready, 1);
			}),
	);

	it.effect("the editor's Draw opens the Redraw box, once per press (#802)", () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.props({ comic: comic as Comic, panelId: first?.id ?? '', focusControls: 1 });
			// Redraw current starts on for a panel with an image, and Close goes back to the bar.
			assert.deepStrictEqual(
				[s.model.drawer?.panelId, s.model.drawer?.opener, s.model.drawer?.useCurrentImage],
				[first?.id, 'editor-draw', true],
			);
			s.send(PanelImageMessage.ClosedDrawer());
			s.props({ comic: comic as Comic, panelId: second?.id ?? '', focusControls: 1 });
			assert.isNull(s.model.drawer);
			assert.strictEqual(s.pending.length, 0);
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

	it.effect('a press outside shuts the box and moves focus nowhere (#966)', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer());
			// Enter on another panel's link is such a press: Redraw taking focus a moment later
			// would move it from where the user has tabbed on to.
			s.send(PanelImageMessage.PressedOutside());
			assert.isNull(s.model.drawer);
			assert.strictEqual(s.pending.length, 0);
		}),
	);

	it.effect('Close shuts the box, which the right panel\u2019s Redraw opened (#802)', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer());
			assert.strictEqual(s.model.drawer?.opener, 'panel-image-redraw');
			// The Popover gives focus back to that button, and the box focuses it again once its
			// actions are drawn anew, as a phone's sheet would otherwise take it (#810).
			s.send(PanelImageMessage.ClosedDrawer());
			assert.isNull(s.model.drawer);
			s.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.pending.length, 0);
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
					useCurrentImage: true,
					variant: null,
					photos: [],
					references: [],
				},
			});
			assert.strictEqual(s.model.runs, 2);
			s.fail(CreatePanelImage, new GenerationFailure({ reason: 'connection', details: null }))
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.send(PanelImageMessage.ClosedFailure())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.request);
			// Close opens the drawer again with what was asked.
			assert.strictEqual(s.model.drawer?.instructions, 'Rain');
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
				.resolve(OfferRestore, Component.noop)
				.resolve(SettleDrawing, settled(true))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(s.model.partial, { panelId: first?.id, variant: 'landscape' });
			assert.strictEqual(s.model.tab, 'portrait');
			// The partial card's Try again sends this.
			s.send(PanelImageMessage.CreatedVariant({ variant: 'landscape' }))
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }))
				.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' }));
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				request: {
					comicId: comic?.id,
					panelId: first?.id,
					instructions: '',
					useCurrentImage: false,
					variant: 'landscape',
					photos: [],
					references: [],
				},
			});
			assert.isNull(s.model.partial);
			assert.strictEqual(s.model.tab, 'landscape');
			s.resolve(CreatePanelImage, { failedVariant: null })
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.resolve(SettleDrawing, settled(true))
				.resolve(HtmlCommand.Focus, { found: true });
		}),
	);

	it.effect('Remove this version asks first and removes once', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.PickedVariant({ variant: 'landscape' }))
				.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' }))
				.send(PanelImageMessage.AskedRemove({ variant: 'landscape' }))
				.expectExact();
			assert.deepStrictEqual(s.model.removing, {
				panelId: first?.id,
				variant: 'landscape',
				confirmed: false,
			});
			s.send(PanelImageMessage.ConfirmedRemove()).expectExact(RemovePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: first?.id,
				variant: 'landscape',
			});
			s.keepPending(RemovePanelImage).send(PanelImageMessage.ConfirmedRemove());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(RemovePanelImage, Component.noop)
				.emitted(PanelImageEvents.ShowedTab({ tab: 'portrait' }))
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.removing);
			assert.strictEqual(s.model.tab, 'portrait');
		}),
	);

	it.effect('Cancel in the dialog removes nothing and goes back to the button', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.AskedRemove({ variant: null }))
				.send(PanelImageMessage.CancelledRemove())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.removing);
		}),
	);
});
