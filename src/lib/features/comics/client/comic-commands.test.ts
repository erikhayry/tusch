import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Ref, Schema, Struct } from 'effect';
import { TestClock } from 'effect/testing';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { type Comic, ComicSchema, type ResponsivePanelImage } from '#lib/types/comic.ts';
import {
	ComicRepository,
	addCastCharacter,
	addCharacter,
	addComic,
	changePanelText,
	removeCharacterMark,
	setCharacterCrop,
	undoCharacterCropFix,
	changePanel,
	deleteComic,
	deletePanel,
	insertPanel,
	keepCover,
	approvePanelImages,
	keepPanelImage,
	renameComic,
	setBoxLooks,
	setPanelCast,
	setPanelScene,
	removeCover,
	restoreCover,
	setCover,
	setCoverVariants,
} from './comic-commands';
import { ComicPersistence, ComicStorageError } from './comic-persistence';

const EXAMPLES: ReadonlyArray<Comic> = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics;
const [first, second] = EXAMPLES;
const firstId = first?.id ?? '';
const firstPanelId = first?.panels[0]?.id ?? '';

/** A stored library that counts its reads and writes, and can refuse to write. */
function storage(options: { failWrites?: boolean; comics?: ReadonlyArray<Comic> } = {}) {
	return Effect.gen(function* () {
		const loads = yield* Ref.make(0);
		const writes = yield* Ref.make<ReadonlyArray<ReadonlyArray<Comic>>>([]);
		const persistence = ComicPersistence.of({
			load: Effect.as(
				Ref.update(loads, (n) => n + 1),
				options.comics ?? EXAMPLES,
			),
			save: (comics) =>
				options.failWrites
					? Effect.fail(new ComicStorageError({ operation: 'write' }))
					: Ref.update(writes, (saved) => [...saved, comics]),
		});
		const layer = ComicRepository.layer.pipe(
			Layer.provide(Layer.succeed(ComicPersistence, persistence)),
		);
		return { loads, writes, layer };
	});
}

const allComics = Effect.flatMap(ComicRepository, (repository) => repository.all);

describe('domain commands', () => {
	it.effect('loads the stored comics once, however many commands run', () =>
		Effect.gen(function* () {
			const { loads, layer } = yield* storage();
			yield* Effect.gen(function* () {
				yield* allComics;
				yield* renameComic(firstId, 'One');
				yield* renameComic(firstId, 'Two');
			}).pipe(Effect.provide(layer));
			assert.strictEqual(yield* Ref.get(loads), 1);
		}),
	);

	it.effect('a rename writes once and leaves the other comics as they were', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const comics = yield* Effect.gen(function* () {
				yield* renameComic(firstId, 'A new title');
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			const saved = yield* Ref.get(writes);
			assert.lengthOf(saved, 1);
			assert.strictEqual(saved[0], comics);
			assert.strictEqual(comics[0]?.title, 'A new title');
			// Copy-on-write: the stored comic is untouched, and the others are the same objects.
			assert.notStrictEqual(first?.title, 'A new title');
			assert.strictEqual(comics[1], second);
		}),
	);

	it.effect('REQ-969-1: a change marks its comic with the time, and no other', () =>
		Effect.gen(function* () {
			const { layer } = yield* storage();
			yield* TestClock.adjust('5 seconds');
			const comics = yield* Effect.gen(function* () {
				yield* renameComic(firstId, 'A new title');
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.strictEqual(comics[0]?.editedAt, 5000);
			assert.isUndefined(comics[1]?.editedAt);
		}),
	);

	it.effect('adding a comic writes once; adding it again replaces it', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const made = { ...EXAMPLES[2], id: 'eeeeeeee-0000-4000-8000-000000000001' } as Comic;
			const comics = yield* Effect.gen(function* () {
				yield* addComic(made);
				yield* addComic({ ...made, title: 'Changed' });
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 2);
			assert.lengthOf(comics, EXAMPLES.length + 1);
			assert.strictEqual(comics.at(-1)?.title, 'Changed');
			// Only the comic added is marked as changed (#969).
			assert.strictEqual(comics.at(-1)?.editedAt, 0);
			assert.isTrue(comics.slice(0, -1).every(({ editedAt }) => editedAt === undefined));
		}),
	);

	it.effect('deleting a comic writes once', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const comics = yield* Effect.gen(function* () {
				yield* deleteComic(firstId);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.isFalse(comics.some(({ id }) => id === firstId));
			// The comics left are as they were, so none is marked as changed (#969).
			assert.isTrue(comics.every(({ editedAt }) => editedAt === undefined));
		}),
	);

	it.effect('REQ-494-4: a character the user wrote is kept as typed, in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const comics = yield* Effect.gen(function* () {
				yield* addCharacter(firstId, { id: 'mira', name: 'Mira', look: 'Red coat', images: [] });
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(comics[0]?.characters.at(-1), {
				id: 'mira',
				name: 'Mira',
				look: 'Red coat',
				images: [],
			});
		}),
	);

	it.effect(
		'REQ-755-1, REQ-755-4: a kids panel keeps its scene, even empty, and who is in it',
		() =>
			Effect.gen(function* () {
				const { writes, layer } = yield* storage();
				const panel = yield* Effect.gen(function* () {
					yield* setPanelScene(firstId, firstPanelId, '');
					yield* setPanelCast(firstId, firstPanelId, ['mira']);
					return (yield* allComics)[0]?.panels[0];
				}).pipe(Effect.provide(layer));
				assert.lengthOf(yield* Ref.get(writes), 2);
				assert.strictEqual(panel?.visualDescription, '');
				assert.deepStrictEqual(panel?.characterIds, ['mira']);
			}),
	);

	it.effect('REQ-755-4: a new character joins the comic and the panel, in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const rex = { id: 'rex', name: 'Rex', look: 'A green dragon', images: [] };
			const comic = yield* Effect.gen(function* () {
				yield* addCastCharacter(firstId, firstPanelId, rex);
				return (yield* allComics)[0];
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(comic?.characters.at(-1), rex);
			assert.deepStrictEqual(comic?.panels[0]?.characterIds, ['rex']);
			const missing = yield* addCastCharacter(firstId, 'no-such-panel', rex).pipe(
				Effect.provide(layer),
				Effect.flip,
			);
			assert.strictEqual(missing._tag, 'PanelNotFoundError');
		}),
	);

	it.effect('REQ-524-4, REQ-524-5: a line goes last, and the scene is replaced', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const speaker = first?.characters[0]?.id ?? '';
			const comics = yield* Effect.gen(function* () {
				yield* changePanelText(firstId, firstPanelId, {
					_tag: 'AddLine',
					characterId: speaker,
					text: 'Look!',
				});
				yield* changePanelText(firstId, firstPanelId, { _tag: 'SetScene', text: 'A map' });
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 2);
			const panel = comics[0]?.panels[0];
			assert.deepStrictEqual(panel?.dialogue.at(-1), { characterId: speaker, text: 'Look!' });
			assert.strictEqual(panel?.visualDescription, 'A map');
		}),
	);

	it.effect('a panel change writes once and changes only that panel', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const comics = yield* Effect.gen(function* () {
				yield* changePanel(firstId, firstPanelId, (panel) =>
					Effect.succeed({ ...panel, captions: ['Changed'] }),
				);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(comics[0]?.panels[0]?.captions, ['Changed']);
			assert.strictEqual(comics[0]?.panels[1], first?.panels[1]);
		}),
	);

	it.effect.each([
		['deleting a missing comic', deleteComic('missing'), 'ComicNotFoundError'],
		['renaming a missing comic', renameComic('missing', 'x'), 'ComicNotFoundError'],
		[
			'changing a missing panel',
			changePanel(firstId, 'missing', (panel) => Effect.succeed(panel)),
			'PanelNotFoundError',
		],
	] as const)('%s fails by tag and writes nothing', ([, command, tag]) =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const error = yield* Effect.flip(command).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, tag);
			assert.lengthOf(yield* Ref.get(writes), 0);
		}),
	);

	it.effect('when the write fails, the comics stay as they were', () =>
		Effect.gen(function* () {
			const { layer } = yield* storage({ failWrites: true });
			const { error, comics } = yield* Effect.gen(function* () {
				const error = yield* Effect.flip(renameComic(firstId, 'Lost'));
				return { error, comics: yield* allComics };
			}).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'ComicStorageError');
			assert.strictEqual(comics, EXAMPLES);
		}),
	);

	it.effect('REQ-237-1: a new panel goes at its place in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const panel = { ...(first?.panels[0] as Comic['panels'][number]), id: 'new-panel' };
			const comics = yield* Effect.gen(function* () {
				yield* insertPanel(firstId, panel, 1);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			const ids = comics.find(({ id }) => id === firstId)?.panels.map(({ id }) => id);
			assert.deepStrictEqual(ids, [
				firstPanelId,
				'new-panel',
				...(first?.panels.slice(1).map(({ id }) => id) ?? []),
			]);
			assert.strictEqual((yield* Ref.get(writes)).length, 1);
		}),
	);

	it.effect('a new panel outside the comic is refused, and nothing is written', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const panel = { ...(first?.panels[0] as Comic['panels'][number]), id: 'new-panel' };
			const error = yield* insertPanel(firstId, panel, 99).pipe(Effect.flip, Effect.provide(layer));
			assert.strictEqual(error._tag, 'PanelIndexError');
			assert.strictEqual((yield* Ref.get(writes)).length, 0);
		}),
	);

	it.effect('REQ-013: deleting a panel drops it and its crops in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const comics = yield* Effect.gen(function* () {
				yield* deletePanel(firstId, firstPanelId);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			const comic = comics.find(({ id }) => id === firstId);
			assert.isFalse(comic?.panels.some(({ id }) => id === firstPanelId));
			assert.isFalse(
				comic?.characters.some(({ images }) =>
					images.some(({ panelId }) => panelId === firstPanelId),
				),
			);
			assert.strictEqual((yield* Ref.get(writes)).length, 1);
		}),
	);

	// A character crop of the first panel, as a generated image leaves it, for the crop commands.
	const CROP_ID = 'aaaaaaaa-0000-4000-8000-0000000000f1';
	const withCrop = (() => {
		const comic = first as Comic;
		const [character] = comic.characters;
		const panel = comic.panels[0];
		return Schema.decodeUnknownSync(ComicSchema)({
			...comic,
			panels: comic.panels.map((each) =>
				each.id === panel?.id ? { ...each, imageCropIds: [CROP_ID] } : each,
			),
			characters: comic.characters.map((each) =>
				each.id === character?.id
					? {
							...each,
							images: [
								{
									id: CROP_ID,
									panelId: panel?.id,
									head: { src: 'head-1.webp', width: 10, height: 12 },
									full: { src: 'full-1.webp', width: 40, height: 90 },
								},
							],
						}
					: each,
			),
		});
	})();
	const characterId = withCrop.characters[0]?.id ?? '';
	const cropsOf = (comics: ReadonlyArray<Comic>) =>
		comics.find(({ id }) => id === firstId)?.characters.find(({ id }) => id === characterId)
			?.images ?? [];
	const FIXED = {
		head: { src: 'head-2.webp', width: 8, height: 9 },
		full: { src: 'full-2.webp', width: 30, height: 80 },
		boxes: {
			head: { x: 1, y: 2, width: 8, height: 9 },
			full: { x: 0, y: 0, width: 30, height: 80 },
		},
	};

	it.effect(
		'REQ-219-1: a crop fix keeps the version it replaced as one undo step, in one write',
		() =>
			Effect.gen(function* () {
				const { writes, layer } = yield* storage({ comics: [withCrop] });
				const comics = yield* Effect.gen(function* () {
					yield* setCharacterCrop(firstId, characterId, CROP_ID, FIXED);
					yield* setCharacterCrop(firstId, characterId, CROP_ID, {
						...FIXED,
						head: { ...FIXED.head, src: 'head-3.webp' },
					});
					return yield* allComics;
				}).pipe(Effect.provide(layer));
				const [crop] = cropsOf(comics);
				assert.strictEqual(crop?.head.src, 'head-3.webp');
				// Only the last fix can be undone: the original is gone (REQ-219-2).
				assert.strictEqual(crop?.previous?.head.src, 'head-2.webp');
				assert.strictEqual((yield* Ref.get(writes)).length, 2);
			}),
	);

	it.effect('REQ-219-2: undoing a fix brings back the version before it, with no undo left', () =>
		Effect.gen(function* () {
			const { layer } = yield* storage({ comics: [withCrop] });
			const result = yield* Effect.gen(function* () {
				yield* setCharacterCrop(firstId, characterId, CROP_ID, FIXED);
				yield* undoCharacterCropFix(firstId, characterId, CROP_ID);
				const comics = yield* allComics;
				const again = yield* Effect.flip(undoCharacterCropFix(firstId, characterId, CROP_ID));
				return { comics, again };
			}).pipe(Effect.provide(layer));
			const [crop] = cropsOf(result.comics);
			assert.strictEqual(crop?.head.src, 'head-1.webp');
			assert.isUndefined(crop?.previous);
			assert.isUndefined(crop?.boxes);
			assert.strictEqual(result.again._tag, 'NoCropFixError');
		}),
	);

	it.effect('a crop command for a crop the comic lacks is refused, and nothing is written', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage({ comics: [withCrop] });
			const error = yield* Effect.flip(
				setCharacterCrop(firstId, characterId, firstPanelId, FIXED),
			).pipe(Effect.provide(layer));
			assert.strictEqual(error._tag, 'CharacterImageNotFoundError');
			assert.deepStrictEqual(yield* Ref.get(writes), []);
		}),
	);

	it.effect('REQ-497-2: "Not this character" drops the crop and the placement in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage({ comics: [withCrop] });
			const comics = yield* Effect.gen(function* () {
				yield* removeCharacterMark(firstId, characterId, CROP_ID);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.deepStrictEqual(cropsOf(comics), []);
			const panel = comics.find(({ id }) => id === firstId)?.panels[0];
			assert.deepStrictEqual(panel?.imageCropIds, []);
			for (const variant of [panel?.image?.portrait, panel?.image?.landscape]) {
				assert.isFalse(variant?.characters?.some(({ id }) => id === characterId) ?? false);
			}
			// The other characters it places stay.
			assert.isTrue((panel?.image?.portrait?.characters?.length ?? 0) > 0);
			assert.strictEqual((yield* Ref.get(writes)).length, 1);
		}),
	);
});

describe('the cover (REQ-413)', () => {
	const cover = (src: string) => ({ alt: 'Cover', portrait: { src, width: 2, height: 3 } });
	const run = <A, E>(effect: Effect.Effect<A, E, ComicRepository>) =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const result = yield* Effect.result(
				Effect.gen(function* () {
					yield* effect;
					return (yield* allComics).find(({ id }) => id === firstId);
				}).pipe(Effect.provide(layer)),
			);
			return { result, writes: (yield* Ref.get(writes)).length };
		});

	it.effect('REQ-413-5: a new cover keeps only the one it replaced to restore, in one write', () =>
		Effect.gen(function* () {
			const { result, writes } = yield* run(
				Effect.gen(function* () {
					yield* setCover(firstId, cover('a.webp'));
					yield* setCover(firstId, cover('b.webp'));
				}),
			);
			assert.strictEqual(writes, 2);
			assert.isTrue(result._tag === 'Success');
			if (result._tag === 'Success') {
				assert.deepStrictEqual(result.success?.cover, cover('b.webp'));
				assert.deepStrictEqual(result.success?.previousCover, cover('a.webp'));
			}
		}),
	);

	it.effect('REQ-413-3: restore brings the previous cover back and keeps nothing to restore', () =>
		Effect.gen(function* () {
			const { result } = yield* run(
				Effect.gen(function* () {
					yield* setCover(firstId, cover('a.webp'));
					yield* setCover(firstId, cover('b.webp'));
					yield* restoreCover(firstId);
				}),
			);
			assert.isTrue(result._tag === 'Success');
			if (result._tag === 'Success') {
				assert.deepStrictEqual(result.success?.cover, cover('a.webp'));
				assert.isUndefined(result.success?.previousCover);
			}
		}),
	);

	it.effect('REQ-413-6: a cover never replaced has nothing to restore', () =>
		Effect.gen(function* () {
			const { result, writes } = yield* run(
				Effect.gen(function* () {
					yield* removeCover(firstId);
					yield* restoreCover(firstId);
				}),
			);
			assert.strictEqual(writes, 1);
			assert.isTrue(result._tag === 'Failure' && result.failure._tag === 'NoPreviousCoverError');
		}),
	);

	it.effect('REQ-413-7: deleting the cover drops the previous one too', () =>
		Effect.gen(function* () {
			const { result } = yield* run(
				Effect.gen(function* () {
					yield* setCover(firstId, cover('b.webp'));
					yield* removeCover(firstId);
				}),
			);
			assert.isTrue(result._tag === 'Success');
			if (result._tag === 'Success') {
				assert.isUndefined(result.success?.cover);
				assert.isUndefined(result.success?.previousCover);
			}
		}),
	);

	it.effect('REQ-280-1: a variant change keeps the step of undo as it was', () =>
		Effect.gen(function* () {
			const { result } = yield* run(
				Effect.gen(function* () {
					yield* setCover(firstId, cover('a.webp'));
					yield* setCover(firstId, cover('b.webp'));
					yield* setCoverVariants(firstId, {
						...cover('b.webp'),
						landscape: { src: 'c.webp', width: 3, height: 2 },
					});
				}),
			);
			assert.isTrue(result._tag === 'Success');
			if (result._tag === 'Success') {
				assert.strictEqual(result.success?.cover?.landscape?.src, 'c.webp');
				assert.deepStrictEqual(result.success?.previousCover, cover('a.webp'));
			}
		}),
	);
});

describe('setBoxLooks (REQ-498-4)', () => {
	it.effect('keeps the chosen looks in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const boxLooks = { caption: 'noir', speech: 'manga', captionColour: '#FFB3C6' } as const;
			const comics = yield* Effect.gen(function* () {
				yield* setBoxLooks(firstId, boxLooks);
				return yield* allComics;
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(comics[0]?.boxLooks, boxLooks);
		}),
	);
});

describe('keepPanelImage (#757)', () => {
	const frame = (src: string) => ({ src, width: 2, height: 3 });
	const image = { alt: 'new', portrait: frame('new.webp') };
	const old = { alt: 'old', portrait: frame('old.webp') };
	const redrawn = (comic: Comic | undefined): Comic =>
		({
			...comic,
			panels: comic?.panels.map((panel, index) =>
				index === 0 ? { ...panel, image, previousImage: { image: old, cropIds: [] } } : panel,
			),
		}) as Comic;

	it.effect('keeps the new picture and lets the last one go, in one write', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage({ comics: [redrawn(first)] });
			const panel = yield* Effect.gen(function* () {
				yield* keepPanelImage(firstId, firstPanelId);
				return (yield* allComics)[0]?.panels[0];
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(panel?.image, image);
			assert.isUndefined(panel?.previousImage);
		}),
	);

	it.effect('a panel with no last picture is refused, and nothing is written', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const error = yield* keepPanelImage(firstId, firstPanelId).pipe(
				Effect.flip,
				Effect.provide(layer),
			);
			assert.strictEqual(error._tag, 'NoPreviousImageError');
			assert.lengthOf(yield* Ref.get(writes), 0);
		}),
	);
});

describe('approvePanelImages (#881)', () => {
	const frame = (src: string) => ({ src, width: 2, height: 3 });
	const withImage = (comic: Comic | undefined, image: ResponsivePanelImage): Comic =>
		({
			...comic,
			panels: comic?.panels.map((panel, index) => (index === 0 ? { ...panel, image } : panel)),
		}) as Comic;

	const approves = (image: ResponsivePanelImage, file: string) =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage({ comics: [withImage(first, image)] });
			const panel = yield* Effect.gen(function* () {
				yield* approvePanelImages(firstId, [firstPanelId]);
				return (yield* allComics)[0]?.panels[0];
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(panel?.image, { ...image, approved: file });
		});

	it.effect('names the portrait as the approved picture, in one write', () =>
		approves({ alt: 'a', portrait: frame('p.webp'), landscape: frame('l.webp') }, 'p.webp'),
	);

	it.effect('names the landscape when the image has no portrait', () =>
		approves({ alt: 'a', landscape: frame('l.webp') }, 'l.webp'),
	);

	it.effect('REQ-882-8: approves several panels in one write', () =>
		Effect.gen(function* () {
			const image = { alt: 'a', portrait: frame('p.webp') };
			const comic = {
				...first,
				panels: first?.panels.map((panel) => ({ ...panel, image })),
			} as Comic;
			const ids = comic.panels.slice(0, 2).map(({ id }) => id);
			const { writes, layer } = yield* storage({ comics: [comic] });
			const panels = yield* Effect.gen(function* () {
				yield* approvePanelImages(firstId, ids);
				return (yield* allComics)[0]?.panels ?? [];
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(
				panels.map((panel) => panel.image?.approved),
				panels.map((_, index) => (index < 2 ? 'p.webp' : undefined)),
			);
		}),
	);

	it.effect('a panel with no image is refused, and nothing is written', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage({
				comics: [
					{
						...first,
						panels: first?.panels.map((panel) => Struct.omit(panel, ['image'])),
					} as Comic,
				],
			});
			const error = yield* approvePanelImages(firstId, [firstPanelId]).pipe(
				Effect.flip,
				Effect.provide(layer),
			);
			assert.strictEqual(error._tag, 'NoPanelImageError');
			assert.lengthOf(yield* Ref.get(writes), 0);
		}),
	);
});

describe('keepCover (#758)', () => {
	const cover = (src: string) => ({ alt: src, portrait: { src, width: 2, height: 3 } });

	it.effect('keeps the new cover and lets the last one go, in one write', () =>
		Effect.gen(function* () {
			const redrawn = {
				...first,
				cover: cover('new.webp'),
				previousCover: cover('old.webp'),
			} as Comic;
			const { writes, layer } = yield* storage({ comics: [redrawn] });
			const comic = yield* Effect.gen(function* () {
				yield* keepCover(firstId);
				return (yield* allComics)[0];
			}).pipe(Effect.provide(layer));
			assert.lengthOf(yield* Ref.get(writes), 1);
			assert.deepStrictEqual(comic?.cover, cover('new.webp'));
			assert.isUndefined(comic?.previousCover);
		}),
	);

	it.effect('a cover never redrawn is refused, and nothing is written', () =>
		Effect.gen(function* () {
			const plain = Struct.omit(first as Comic, ['previousCover']);
			const { writes, layer } = yield* storage({ comics: [plain] });
			const error = yield* keepCover(firstId).pipe(Effect.flip, Effect.provide(layer));
			assert.strictEqual(error._tag, 'NoPreviousCoverError');
			assert.lengthOf(yield* Ref.get(writes), 0);
		}),
	);
});
