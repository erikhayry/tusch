// Photos sent along, uploads, and restoring or removing an image.
import { assert, describe, it } from '@effect/vitest';
import { Effect, Struct } from 'effect';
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
import { PanelImageEvents, PanelImageMessage } from './panel-image/model';
import { PanelImageNoDeps } from './panel-image';
import { SettleDrawing } from './panel-image/focus';
import { comic, english, first, second, settled, stage } from './panel-image/stage-story';

describe('PanelImage photos, uploads and restoring', () => {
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
				.emitted(PanelImageEvents.ShowedTab({ tab: 'landscape' }))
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

	it.effect('a replacement offers to restore, once, and focus goes to Generate', () =>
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
