import { assert, describe, it } from '@effect/vitest';
import { Effect, Struct } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { PreparePhoto, PreparePhotoFailure } from '#lib/features/panels/client/prepare-photo.ts';
import {
	RestorePanelImage,
	RestorePanelImageFailure,
} from '#lib/features/panels/client/restore-panel-image.ts';
import { RemovePanelImage } from '#lib/features/panels/client/remove-panel-image.ts';
import {
	UploadPanelImage,
	UploadPanelImageFailure,
} from '#lib/features/panels/client/upload-panel-image.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { OfferRestore } from '../restore-toast/restore-toast';
import {
	PanelImageEvents,
	PanelImageMessage,
	PanelImageNoDeps,
	SettleDrawing,
} from './panel-image';

const english = { locale: 'en', theme: 'system', provider: 'openai' } as const;
const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const [first, second] = comic?.panels ?? [];

/** How a drawing of panel 1 ended: `still` says focus was where the drawing left it (#804). */
const settled = (still: boolean) =>
	PanelImageMessage.SettledDrawing({ panelId: first?.id ?? '', still });

const stage = (panelId = first?.id ?? '') =>
	Story.make(PanelImageNoDeps, { comic: comic as Comic, panelId }).pipe(
		// "Ask before drawing" off: these draw at once; panel-image-questions.test.ts has it on.
		Effect.map((s) =>
			s
				.shared(PreferencesNoDeps, english)
				.loaded('loop', { askBeforeDrawing: false, checkAfterDrawing: false }),
		),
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
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }));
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

	it.effect('Remove this version asks first and removes once (REQ-279-2)', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.PickedVariant({ variant: 'landscape' }))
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
			s.resolve(RemovePanelImage, Component.noop).resolve(HtmlCommand.Focus, { found: true });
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

	const PHOTO = 'data:image/webp;base64,UklGRg==';
	/** The request a drawer with nothing typed sends, with these photos. */
	const sent = (photos: ReadonlyArray<string>) => ({
		request: {
			comicId: comic?.id,
			panelId: first?.id,
			instructions: '',
			useCurrentImage: true,
			variant: null,
			photos,
			references: [],
		},
	});
	/** The image comes, and focus goes to it. */
	const drawn = (s: Effect.Success<ReturnType<typeof stage>>) =>
		s
			.resolve(CreatePanelImage, { failedVariant: null })
			.emitted(PanelImageEvents.Drawing({ panelId: null }))
			.resolve(OfferRestore, Component.noop)
			.resolve(SettleDrawing, settled(true))
			.resolve(HtmlCommand.Focus, { found: true });
	const file = () => new File(['png'], 'photo.png', { type: 'image/png' });

	it.effect('REQ-354-2: an attached photo is scaled, shown and sent with the request', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.PickedPhoto({ files: [file()] }))
				.expectExact(PreparePhoto);
			assert.strictEqual(s.model.drawer?.photoState, 'preparing');
			// A submit while the photo is being prepared waits for it.
			s.keepPending(PreparePhoto).send(PanelImageMessage.Submitted());
			assert.isNull(s.model.request);
			s.resolve(PreparePhoto, { dataUrls: [PHOTO] });
			assert.deepStrictEqual(s.model.drawer?.photos, [PHOTO]);
			s.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }));
			assert.deepStrictEqual(s.pending[0]?.command.args, sent([PHOTO]));
			drawn(s);
		}),
	);

	it.effect('REQ-551-1: a pick takes only the room left, so no more than 4 photos go', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.PickedPhoto({ files: [file(), file(), file()] }))
				.resolve(PreparePhoto, { dataUrls: [PHOTO, PHOTO, PHOTO] })
				.send(PanelImageMessage.PickedPhoto({ files: [file(), file(), file(), file()] }))
				.expectExact(PreparePhoto);
			assert.lengthOf((s.pending[0]?.command.args as { files: File[] }).files, 1);
			s.resolve(PreparePhoto, { dataUrls: [PHOTO] });
			assert.lengthOf(s.model.drawer?.photos ?? [], 4);
		}),
	);

	it.effect('REQ-354-9: the photo is still attached when the request fails', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.PickedPhoto({ files: [file()] }))
				.resolve(PreparePhoto, { dataUrls: [PHOTO] })
				.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }))
				.fail(CreatePanelImage, new GenerationFailure({ reason: 'provider', details: null }))
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.send(PanelImageMessage.ClosedFailure())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual(s.model.drawer?.photos, [PHOTO]);
		}),
	);

	it.effect('REQ-354-3: a removed photo is not sent, and focus goes back to Attach', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.PickedPhoto({ files: [file()] }))
				.resolve(PreparePhoto, { dataUrls: [PHOTO] })
				.send(PanelImageMessage.RemovedPhoto({ index: 0 }))
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }));
			assert.deepStrictEqual(s.pending[0]?.command.args, sent([]));
			drawn(s);
		}),
	);

	it.effect('REQ-354-7: a file that is no picture is refused and nothing is attached', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.RejectedPhoto())
				.expectExact();
			assert.strictEqual(s.model.drawer?.photoState, 'refused');
			s.send(PanelImageMessage.PickedPhoto({ files: [file()] })).fail(
				PreparePhoto,
				new PreparePhotoFailure(),
			);
			assert.deepStrictEqual([s.model.drawer?.photos, s.model.drawer?.photoState], [[], 'refused']);
		}),
	);

	it.effect('REQ-584-1: an upload runs once, then the stage shows its shape', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.PickedUpload({ file: file() })).expectExact(UploadPanelImage);
			assert.deepStrictEqual(Object.keys(s.pending[0]?.command.args ?? {}).sort(), [
				'comicId',
				'file',
				'panelId',
			]);
			s.keepPending(UploadPanelImage).send(PanelImageMessage.PickedUpload({ file: file() }));
			assert.strictEqual(s.pending.length, 1);
			s.resolve(UploadPanelImage, 'landscape')
				.resolve(OfferRestore, Component.noop)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual([s.model.uploading, s.model.tab], [null, 'landscape']);
		}),
	);

	it.effect('REQ-584-7: a refused or unreadable upload says so on its panel', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.RejectedUpload()).expectExact();
			assert.deepStrictEqual(s.model.uploadError, { panelId: first?.id, reason: 'unreadable' });
			s.send(PanelImageMessage.PickedUpload({ file: file() })).fail(
				UploadPanelImage,
				new UploadPanelImageFailure({ reason: 'storage' }),
			);
			assert.deepStrictEqual(s.model.uploadError, { panelId: first?.id, reason: 'storage' });
		}),
	);

	const image = { alt: 'A fox', portrait: { src: 'old.webp', width: 1024, height: 1536 } };
	/** The stage on a first panel that has `image`, and so has one to replace. */
	const drawnStage = () =>
		Story.make(PanelImageNoDeps, {
			comic: {
				...(comic as Comic),
				panels: (comic?.panels ?? []).map((panel) => ({ ...panel, image })),
			},
			panelId: first?.id ?? '',
		}).pipe(
			Effect.map((s) =>
				s
					.shared(PreferencesNoDeps, english)
					.loaded('loop', { askBeforeDrawing: false, checkAfterDrawing: false }),
			),
		);
	/** An upload that replaces the image, and the offer to restore it. */
	const replaced = (s: Effect.Success<ReturnType<typeof stage>>) =>
		s
			.send(PanelImageMessage.PickedUpload({ file: file() }))
			.resolve(UploadPanelImage, 'portrait')
			.resolve(OfferRestore, Component.noop)
			.resolve(HtmlCommand.Focus, { found: true });

	it.effect('REQ-048: a replacement offers to restore, once, and focus goes to Generate', () =>
		Effect.gen(function* () {
			const s = yield* drawnStage();
			replaced(s);
			assert.strictEqual(s.model.offered, first?.id);
			const restore = PanelImageMessage.PressedRestore({ panelId: first?.id ?? '' });
			s.send(restore).resolve(OfferRestore, Component.noop).expectExact(RestorePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: first?.id,
			});
			s.keepPending(RestorePanelImage).send(restore);
			assert.strictEqual(s.pending.length, 1);
			s.resolve(RestorePanelImage, Component.noop).resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual([s.model.restoring, s.model.offered], [null, null]);
		}),
	);

	it.effect('a first image offers nothing to restore', () =>
		Effect.gen(function* () {
			const s = yield* Story.make(PanelImageNoDeps, {
				comic: {
					...(comic as Comic),
					panels: (comic?.panels ?? []).map((panel) => Struct.omit(panel, ['image'])),
				},
				panelId: first?.id ?? '',
			}).pipe(
				Effect.map((made) =>
					made
						.shared(PreferencesNoDeps, english)
						.loaded('loop', { askBeforeDrawing: false, checkAfterDrawing: false }),
				),
			);
			s.send(PanelImageMessage.PickedUpload({ file: file() }))
				.resolve(UploadPanelImage, 'portrait')
				.resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.offered);
		}),
	);

	it.effect('a restore from another panel leaves focus where it is, and a failure says so', () =>
		Effect.gen(function* () {
			const s = yield* drawnStage();
			const restore = PanelImageMessage.PressedRestore({ panelId: second?.id ?? '' });
			s.send(restore).resolve(RestorePanelImage, Component.noop).expectExact();
			s.send(restore).fail(RestorePanelImage, new RestorePanelImageFailure());
			assert.deepStrictEqual(s.model.changeFailed, { panelId: second?.id, change: 'restore' });
		}),
	);

	it.effect('REQ-176-2: removing the image withdraws the offer, and focus goes to Add Image', () =>
		Effect.gen(function* () {
			const s = yield* drawnStage();
			replaced(s)
				.send(PanelImageMessage.AskedRemove({ variant: null }))
				.send(PanelImageMessage.ConfirmedRemove())
				.expectExact(RemovePanelImage);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				panelId: first?.id,
				variant: null,
			});
			s.resolve(RemovePanelImage, Component.noop)
				.resolve(OfferRestore, Component.noop)
				.resolve(HtmlCommand.Focus, { found: true });
			assert.deepStrictEqual([s.model.removing, s.model.offered], [null, null]);
		}),
	);
});
