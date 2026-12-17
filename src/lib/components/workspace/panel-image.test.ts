import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Component } from 'effect/ui';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { CreatePanelImage } from '#lib/features/panels/client/create-panel-image.ts';
import { PreparePhoto, PreparePhotoFailure } from '#lib/features/panels/client/prepare-photo.ts';
import { RemovePanelVariant } from '#lib/features/panels/client/remove-panel-variant.ts';
import {
	UploadPanelImage,
	UploadPanelImageFailure,
} from '#lib/features/panels/client/upload-panel-image.ts';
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
						photo: null,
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
					photo: null,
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
					photo: null,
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

	const PHOTO = 'data:image/webp;base64,UklGRg==';
	/** The request a drawer with nothing typed sends, with this photo. */
	const sent = (photo: string | null) => ({
		request: {
			comicId: comic?.id,
			panelId: first?.id,
			instructions: '',
			useCurrentImage: false,
			variant: null,
			photo,
		},
	});
	/** The image comes, and focus goes to it. */
	const drawn = (s: Effect.Success<ReturnType<typeof stage>>) =>
		s
			.resolve(CreatePanelImage, { failedVariant: null })
			.emitted(PanelImageEvents.Drawing({ panelId: null }))
			.resolve(HtmlCommand.Focus, { found: true });
	const file = () => new File(['png'], 'photo.png', { type: 'image/png' });

	it.effect('REQ-354-2: an attached photo is scaled, shown and sent with the request', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.PickedPhoto({ file: file() }))
				.expectExact(PreparePhoto);
			assert.strictEqual(s.model.drawer?.photoState, 'preparing');
			// A submit while the photo is being prepared waits for it.
			s.keepPending(PreparePhoto).send(PanelImageMessage.Submitted());
			assert.isNull(s.model.request);
			s.resolve(PreparePhoto, { dataUrl: PHOTO });
			assert.strictEqual(s.model.drawer?.photo, PHOTO);
			s.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }));
			assert.deepStrictEqual(s.pending[0]?.command.args, sent(PHOTO));
			drawn(s);
		}),
	);

	it.effect('REQ-354-9: the photo is still attached when the request fails', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.PickedPhoto({ file: file() }))
				.resolve(PreparePhoto, { dataUrl: PHOTO })
				.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }))
				.fail(CreatePanelImage, new GenerationFailure({ reason: 'provider', details: null }))
				.emitted(PanelImageEvents.Drawing({ panelId: null }))
				.send(PanelImageMessage.ClosedFailure())
				.resolve(HtmlCommand.Focus, { found: true });
			assert.strictEqual(s.model.drawer?.photo, PHOTO);
		}),
	);

	it.effect('REQ-354-3: a removed photo is not sent, and focus goes back to Attach', () =>
		Effect.gen(function* () {
			const s = yield* stage();
			s.send(PanelImageMessage.ToggledDrawer())
				.send(PanelImageMessage.PickedPhoto({ file: file() }))
				.resolve(PreparePhoto, { dataUrl: PHOTO })
				.send(PanelImageMessage.RemovedPhoto())
				.resolve(HtmlCommand.Focus, { found: true })
				.send(PanelImageMessage.Submitted())
				.expectExact(CreatePanelImage)
				.emitted(PanelImageEvents.Drawing({ panelId: first?.id ?? '' }));
			assert.deepStrictEqual(s.pending[0]?.command.args, sent(null));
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
			s.send(PanelImageMessage.PickedPhoto({ file: file() })).fail(
				PreparePhoto,
				new PreparePhotoFailure(),
			);
			assert.deepStrictEqual(
				[s.model.drawer?.photo, s.model.drawer?.photoState],
				[null, 'refused'],
			);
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
			s.resolve(UploadPanelImage, 'landscape').resolve(HtmlCommand.Focus, { found: true });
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
});
