import { assert, describe, it } from '@effect/vitest';
import { Effect, Ref, Schema } from 'effect';
import { TestClock } from 'effect/testing';
import { type Comic, ComicSchema } from '#lib/types/comic.ts';
import {
	addCastCharacter,
	addCharacter,
	removeCharacterMark,
	setCharacterCrop,
	undoCharacterCropFix,
} from './character-commands';
import {
	addComic,
	deleteComic,
	renameComic,
	restoreText,
	setBoxLooks,
	setWriter,
} from './comic-commands';
import {
	changePanelText,
	changePanel,
	deletePanel,
	insertPanel,
	setPanelCast,
	setPanelScene,
} from './panel-commands';
import {
	EXAMPLES,
	allComics,
	first,
	firstId,
	firstPanelId,
	second,
	storage,
} from './stored-library.fixture';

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

	it.effect('REQ-1030-4: an empty writer takes the key away; Undo puts the name back', () =>
		Effect.gen(function* () {
			const { writes, layer } = yield* storage();
			const writers = yield* Effect.gen(function* () {
				const seen: Array<string | undefined> = [];
				for (const change of [
					setWriter(firstId, 'Erik'),
					setWriter(firstId, ''),
					restoreText(firstId, { _tag: 'Writer', writer: 'Erik' }),
				]) {
					yield* change;
					seen.push((yield* allComics)[0]?.writer);
				}
				return seen;
			}).pipe(Effect.provide(layer));
			assert.deepStrictEqual(writers, ['Erik', undefined, 'Erik']);
			assert.lengthOf(yield* Ref.get(writes), 3);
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

	it.effect('REQ-323-5: deleting a panel drops it and its crops in one write', () =>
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
