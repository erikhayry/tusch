// The domain commands: each makes one copy-on-write change to the comics and exactly
// one persistence write of the snapshot (docs/rules/forms.md, "Domain command"). A
// later feature adds its command here, built on `ComicRepository.change`.
import { Clock, Context, Effect, Layer, Option, Ref, Schema, Semaphore, Struct } from 'effect';
import type {
	CharacterDescription,
	Character,
	CharacterImage,
	Comic,
	ComicPage,
	BoxLooks,
	ImageFormat,
	PageLayout,
	Panel,
	ResponsivePanelImage,
} from '#lib/types/comic.ts';
import { isPanelsComic } from '#lib/types/comic.ts';
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import type { LookChange } from '#lib/features/comics/contracts/character-look.ts';
import type { PanelTextChange } from '#lib/features/panels/contracts/panel-text.ts';
import type { TextState } from '#lib/features/comics/contracts/restore-text.ts';
import { ComicPersistence, type ComicStorageError } from './comic-persistence';
import {
	addPageIn,
	deletePageIn,
	fillSlotIn,
	insertPanelIn,
	layoutPageIn,
	movePanelIn,
	movePanelInOrder,
	putBackIn,
	neighbourOf,
	pagesOf,
	removePanelIn,
	withPages,
} from './comic-pages';

export class ComicNotFoundError extends Schema.TaggedError<ComicNotFoundError>()(
	'ComicNotFoundError',
	{ comicId: Schema.String },
) {}

export class PanelNotFoundError extends Schema.TaggedError<PanelNotFoundError>()(
	'PanelNotFoundError',
	{ comicId: Schema.String, panelId: Schema.String },
) {}

/** The panel has no image kept to restore. */
export class NoPreviousImageError extends Schema.TaggedError<NoPreviousImageError>()(
	'NoPreviousImageError',
	{ comicId: Schema.String, panelId: Schema.String },
) {}

/** The comic has no cover kept to restore. */
export class NoPreviousCoverError extends Schema.TaggedError<NoPreviousCoverError>()(
	'NoPreviousCoverError',
	{ comicId: Schema.String },
) {}

/** A new panel's place is outside the comic: the comic changed since it was asked for. */
export class PanelIndexError extends Schema.TaggedError<PanelIndexError>()('PanelIndexError', {
	comicId: Schema.String,
	index: Schema.Number,
}) {}

/** The caption or line an edit names isn't there any more. */
export class PanelTextNotFoundError extends Schema.TaggedError<PanelTextNotFoundError>()(
	'PanelTextNotFoundError',
	{ panelId: Schema.String, index: Schema.Number },
) {}

/** The character, or its crop, that a change names isn't there any more. */
export class CharacterImageNotFoundError extends Schema.TaggedError<CharacterImageNotFoundError>()(
	'CharacterImageNotFoundError',
	{ comicId: Schema.String, characterId: Schema.String, imageId: Schema.String },
) {}

/** The character a look change names isn't there, or its look is of the other kind. */
export class CharacterNotFoundError extends Schema.TaggedError<CharacterNotFoundError>()(
	'CharacterNotFoundError',
	{ comicId: Schema.String, characterId: Schema.String },
) {}

/** The crop has no earlier version to go back to. */
export class NoCropFixError extends Schema.TaggedError<NoCropFixError>()('NoCropFixError', {
	comicId: Schema.String,
	imageId: Schema.String,
}) {}

type Comics = ReadonlyArray<Comic>;

/** The comics in memory, loaded once, and the one way to change them. */
export class ComicRepository extends Context.Service<
	ComicRepository,
	{
		/** The comics, loaded from storage on first use (REQ-026 keeps corrupt data aside). */
		readonly all: Effect.Effect<Comics, ComicStorageError>;
		/**
		 * Runs `next` on the current comics, writes its result once and only then keeps it.
		 * Changes run one at a time, so none reads comics another is about to replace. When
		 * `next` fails, or the write does, the comics stay as they were.
		 */
		readonly change: <E>(
			next: (comics: Comics) => Effect.Effect<Comics, E>,
		) => Effect.Effect<void, E | ComicStorageError>;
	}
>()('tusch/comics/ComicRepository') {
	static readonly layer = Layer.effect(
		ComicRepository,
		Effect.gen(function* () {
			const persistence = yield* ComicPersistence;
			const loaded = yield* Ref.make(Option.none<Comics>());
			const lock = yield* Semaphore.make(1);

			const current = Effect.gen(function* () {
				const held = yield* Ref.get(loaded);
				if (Option.isSome(held)) {
					return held.value;
				}
				const comics = yield* persistence.load;
				yield* Ref.set(loaded, Option.some(comics));
				return comics;
			});

			const change = <E>(next: (comics: Comics) => Effect.Effect<Comics, E>) =>
				Effect.gen(function* () {
					const before = yield* current;
					const now = yield* Clock.currentTimeMillis;
					// A comic that is new or was changed is marked with the time, here where every
					// change is written, so no command has to (#969). One left as it was keeps its own.
					const comics = (yield* next(before)).map((comic) =>
						before.includes(comic) ? comic : { ...comic, editedAt: now },
					);
					yield* persistence.save(comics);
					yield* Ref.set(loaded, Option.some(comics));
				}).pipe(lock.withPermit);

			return ComicRepository.of({ all: lock.withPermit(current), change });
		}),
	);
}

/** Runs `change` on one comic, or fails when the library has no comic with that id. */
function changeComic<E>(comicId: string, change: (comic: Comic) => Effect.Effect<Comic, E>) {
	return Effect.gen(function* () {
		const repository = yield* ComicRepository;
		yield* repository.change((comics) =>
			Effect.gen(function* () {
				const comic = comics.find(({ id }) => id === comicId);
				if (!comic) {
					return yield* new ComicNotFoundError({ comicId });
				}
				const next = yield* change(comic);
				return comics.map((existing) => (existing.id === comicId ? next : existing));
			}),
		);
	});
}

/** Adds a comic to the library, or replaces the one with its id. */
export const addComic = Effect.fn('addComic')(function* (comic: Comic) {
	const repository = yield* ComicRepository;
	yield* repository.change((comics) =>
		Effect.succeed(
			comics.some(({ id }) => id === comic.id)
				? comics.map((existing) => (existing.id === comic.id ? comic : existing))
				: [...comics, comic],
		),
	);
});

/** Adds a character the user wrote to their comic, in one write (REQ-494-4). */
export const addCharacter = Effect.fn('addCharacter')(function* (
	comicId: string,
	character: Character,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.succeed({ ...comic, characters: [...comic.characters, character] }),
	);
});

/**
 * A character with the look the user changed (#697). Their own words replace the old ones; an
 * AI look takes the edited parts and keeps the rest, and its one-line summary is written from
 * them, so no image request is still told the old look. A change of the other kind is refused.
 */
export const withLook = (character: Character, change: LookChange): Character | null => {
	if (change._tag === 'Written') {
		return character.description === undefined ? { ...character, look: change.look } : null;
	}
	const before = character.description;
	if (before === undefined) {
		return null;
	}
	const { age, hair, eyes, build, top, bottom, footwear } = change.parts;
	const facialFeatures = {
		...before.facialFeatures,
		hairStyleAndColor: hair,
		eyeColorAndShape: eyes,
	};
	const defaultOutfit = { ...before.defaultOutfit, top, bottom, footwear };
	const wearing = [top, bottom, footwear, ...defaultOutfit.accessories].join(', ');
	return {
		...character,
		description: {
			...before,
			apparentAge: age,
			bodyType: build,
			facialFeatures,
			defaultOutfit,
			masterVisualPrompt: `${character.name}: ${age}, ${before.gender}, ${before.ethnicityOrSpecies}. Hair: ${hair}. Eyes: ${eyes}. Build: ${build}. Wearing ${wearing}.`,
		},
	};
};

/** Changes a character's look, in one write (#697). Later images are drawn from it. */
export const changeCharacterLook = Effect.fn('changeCharacterLook')(function* (
	comicId: string,
	characterId: string,
	change: LookChange,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const character = comic.characters.find(({ id }) => id === characterId);
			const changed = character === undefined ? null : withLook(character, change);
			if (changed === null) {
				return yield* new CharacterNotFoundError({ comicId, characterId });
			}
			return {
				...comic,
				characters: comic.characters.map((existing) =>
					existing.id === characterId ? changed : existing,
				),
			};
		}),
	);
});

export const deleteComic = Effect.fn('deleteComic')(function* (comicId: string) {
	const repository = yield* ComicRepository;
	yield* repository.change((comics) =>
		comics.some(({ id }) => id === comicId)
			? Effect.succeed(comics.filter(({ id }) => id !== comicId))
			: Effect.fail(new ComicNotFoundError({ comicId })),
	);
});

export const renameComic = Effect.fn('renameComic')(function* (comicId: string, title: string) {
	yield* changeComic(comicId, (comic) => Effect.succeed({ ...comic, title }));
});

/** Changes the variants a comic's images are made in from now on (REQ-103-1). */
export const setImageFormat = Effect.fn('setImageFormat')(function* (
	comicId: string,
	imageFormat: ImageFormat,
) {
	yield* changeComic(comicId, (comic) => Effect.succeed({ ...comic, imageFormat }));
});

/** Keeps the looks the user chose for captions and speech bubbles (REQ-498-4). */
export const setBoxLooks = Effect.fn('setBoxLooks')(function* (
	comicId: string,
	boxLooks: BoxLooks,
) {
	yield* changeComic(comicId, (comic) => Effect.succeed({ ...comic, boxLooks }));
});

/** Runs `change` on one panel of a comic: the base of every panel command. */
export const changePanel = Effect.fn('changePanel')(function* <E>(
	comicId: string,
	panelId: string,
	change: (panel: Panel) => Effect.Effect<Panel, E>,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const next = yield* change(panel);
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
			};
		}),
	);
});

/** A crop of one character from a new panel image (REQ-015). */
export type CharacterCrop = { readonly characterId: string; readonly image: CharacterImage };

/** A character whose look the request's instruction changed (REQ-412-2). */
export type CharacterLook = { readonly id: string; readonly description: CharacterDescription };

/**
 * Gives a panel its new image, the crops of its characters and the looks its instruction
 * changed, in one write (REQ-015, REQ-016, REQ-412-2). The image it replaces becomes the one
 * step of undo; the one before goes, and its crops with it. A look only changes a character
 * the AI described: one the user wrote keeps their words (REQ-524-7).
 */
export const setPanelImage = Effect.fn('setPanelImage')(function* (
	comicId: string,
	panelId: string,
	image: ResponsivePanelImage,
	crops: ReadonlyArray<CharacterCrop>,
	looks: ReadonlyArray<CharacterLook>,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const dropped = new Set(panel.previousImage?.cropIds ?? []);
			const next: Panel = {
				...Struct.omit(panel, ['previousImage']),
				image,
				imageCropIds: crops.map(({ image: crop }) => crop.id),
				...(panel.image && {
					previousImage: { image: panel.image, cropIds: panel.imageCropIds ?? [] },
				}),
			};
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
				characters: comic.characters.map((character) => {
					const look = looks.find(({ id }) => id === character.id);
					return {
						...character,
						...(look && character.description && { description: look.description }),
						images: [
							...character.images.filter(({ id }) => !dropped.has(id)),
							...crops
								.filter(({ characterId }) => characterId === character.id)
								.map(({ image: crop }) => crop),
						],
					};
				}),
			};
		}),
	);
});

/**
 * Gives a panel's image a variant it lacked, or takes one of two away (REQ-279-1,
 * REQ-279-2), in one write. Nothing becomes a step of undo: the other variant stays as it
 * was. `crops` is set when the variant the crops come from changed; they then replace the
 * crops of the panel's image (REQ-279-3).
 */
export const setPanelVariants = Effect.fn('setPanelVariants')(function* (
	comicId: string,
	panelId: string,
	image: ResponsivePanelImage,
	crops: ReadonlyArray<CharacterCrop> | null,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			if (crops === null) {
				return {
					...comic,
					panels: comic.panels.map((existing) =>
						existing.id === panelId ? { ...existing, image } : existing,
					),
				};
			}
			const dropped = new Set(panel.imageCropIds ?? []);
			const next: Panel = {
				...panel,
				image,
				imageCropIds: crops.map(({ image: crop }) => crop.id),
			};
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
				characters: comic.characters.map((character) => ({
					...character,
					images: [
						...character.images.filter(({ id }) => !dropped.has(id)),
						...crops
							.filter(({ characterId }) => characterId === character.id)
							.map(({ image: crop }) => crop),
					],
				})),
			};
		}),
	);
});

/**
 * Takes a panel's image away (REQ-017), with the one kept to restore and every crop made
 * from the panel: nothing is left to undo.
 */
export const removePanelImage = Effect.fn('removePanelImage')(function* (
	comicId: string,
	panelId: string,
) {
	yield* changeComic(comicId, (comic) =>
		comic.panels.some(({ id }) => id === panelId)
			? Effect.succeed({
					...comic,
					panels: comic.panels.map((panel) =>
						panel.id === panelId
							? Struct.omit(panel, ['image', 'imageCropIds', 'previousImage'])
							: panel,
					),
					characters: comic.characters.map((character) => ({
						...character,
						images: character.images.filter((image) => image.panelId !== panelId),
					})),
				})
			: Effect.fail(new PanelNotFoundError({ comicId, panelId })),
	);
});

/**
 * Brings a panel's previous image back with its crops (REQ-048, REQ-049). The image it
 * replaces goes, crops and all: there is one step of undo, and no redo.
 */
export const restorePanelImage = Effect.fn('restorePanelImage')(function* (
	comicId: string,
	panelId: string,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const previous = panel.previousImage;
			if (!previous) {
				return yield* new NoPreviousImageError({ comicId, panelId });
			}
			const dropped = new Set(panel.imageCropIds ?? []);
			const next: Panel = {
				...Struct.omit(panel, ['previousImage']),
				image: previous.image,
				imageCropIds: previous.cropIds,
			};
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
				characters: comic.characters.map((character) => ({
					...character,
					images: character.images.filter(({ id }) => !dropped.has(id)),
				})),
			};
		}),
	);
});

/**
 * Gives the comic a new cover, in one write (REQ-413-1). The cover it replaces becomes the
 * one step of undo; the one before goes (REQ-413-5).
 */
export const setCover = Effect.fn('setCover')(function* (
	comicId: string,
	cover: ResponsivePanelImage,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.succeed({
			...Struct.omit(comic, ['previousCover']),
			cover,
			...(comic.cover && { previousCover: comic.cover }),
		}),
	);
});

/**
 * Gives the cover a variant it lacked, or takes one of two away (REQ-280-1), in one write.
 * Nothing becomes a step of undo: the other variant stays as it was.
 */
export const setCoverVariants = Effect.fn('setCoverVariants')(function* (
	comicId: string,
	cover: ResponsivePanelImage,
) {
	yield* changeComic(comicId, (comic) => Effect.succeed({ ...comic, cover }));
});

/** Takes the cover away with the one kept to restore: nothing is left to undo (REQ-413-7). */
export const removeCover = Effect.fn('removeCover')(function* (comicId: string) {
	yield* changeComic(comicId, (comic) =>
		Effect.succeed(Struct.omit(comic, ['cover', 'previousCover'])),
	);
});

/** Brings the previous cover back; the one it replaces goes, with no redo (REQ-413-3). */
export const restoreCover = Effect.fn('restoreCover')(function* (comicId: string) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			if (!comic.previousCover) {
				return yield* new NoPreviousCoverError({ comicId });
			}
			return { ...Struct.omit(comic, ['previousCover']), cover: comic.previousCover };
		}),
	);
});

/** Keeps a kids comic's new cover and lets the previous one go, in one write (#758). */
export const keepCover = Effect.fn('keepCover')(function* (comicId: string) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			if (!comic.previousCover) {
				return yield* new NoPreviousCoverError({ comicId });
			}
			return Struct.omit(comic, ['previousCover']);
		}),
	);
});

/** `items` with the one at `index` replaced by `next`, removed (`null`), or moved `by`. */
const changeAt = <A>(
	items: ReadonlyArray<A>,
	index: number,
	next: { readonly to: A | null } | { readonly by: -1 | 1 },
): ReadonlyArray<A> | null => {
	const item = items[index];
	if (item === undefined) {
		return null;
	}
	if ('by' in next) {
		const target = index + next.by;
		const other = items[target];
		if (other === undefined) {
			return null;
		}
		return items.map((each, at) => (at === index ? other : at === target ? item : each));
	}
	return next.to === null
		? items.filter((_, at) => at !== index)
		: items.map((each, at) => (at === index ? (next.to as A) : each));
};

/** A panel with one edit to its captions or dialogue made, or `null` if it names none. */
export const applyPanelTextChange = (panel: Panel, change: PanelTextChange): Panel | null => {
	if (change._tag === 'AddCaption') {
		return { ...panel, captions: [...panel.captions, change.text] };
	}
	if (change._tag === 'AddLine') {
		const line = { characterId: change.characterId, text: change.text };
		return { ...panel, dialogue: [...panel.dialogue, line] };
	}
	if (change._tag === 'SetScene') {
		return { ...panel, visualDescription: change.text };
	}
	const { kind, index } = change;
	const text = change._tag === 'Edit' ? change.text : null;
	if (kind === 'caption') {
		const captions = changeAt(
			panel.captions,
			index,
			change._tag === 'Move' ? { by: change.by } : { to: text },
		);
		return captions && { ...panel, captions };
	}
	const line = panel.dialogue[index];
	const dialogue = changeAt(
		panel.dialogue,
		index,
		change._tag === 'Move'
			? { by: change.by }
			: { to: text === null || !line ? null : { ...line, text } },
	);
	return dialogue && { ...panel, dialogue };
};

/** Makes one edit to a panel's captions or dialogue, in one write (REQ-019, REQ-020). */
export const changePanelText = Effect.fn('changePanelText')(function* (
	comicId: string,
	panelId: string,
	change: PanelTextChange,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const next = applyPanelTextChange(panel, change);
			if (!next) {
				return yield* new PanelTextNotFoundError({
					panelId,
					index: 'index' in change ? change.index : -1,
				});
			}
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
			};
		}),
	);
});

/** Adds a panel at `index`; stored pages place it next to its neighbour (REQ-237-1, REQ-593-9). */
export const insertPanel = Effect.fn('insertPanel')(function* (
	comicId: string,
	panel: Panel,
	index: number,
	/** The empty slot it was added in, which it fills (page mode's "Add panel here"). */
	place?: PanelPlace,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			if (!Number.isInteger(index) || index < 0 || index > comic.panels.length) {
				return yield* new PanelIndexError({ comicId, index });
			}
			const added = {
				...comic,
				panels: [...comic.panels.slice(0, index), panel, ...comic.panels.slice(index)],
			};
			if (comic.pages === undefined) {
				return added;
			}
			const filled = place === undefined ? undefined : fillSlotIn(comic.pages, panel.id, place);
			return withPages(
				added,
				filled ??
					insertPanelIn(comic.pages, panel.id, neighbourOf(comic, index), isPanelsComic(comic)),
			);
		}),
	);
});

/**
 * Deletes a panel with its character crops, in one write; its slot on a stored page stays
 * empty (REQ-013, REQ-496-4). The asset workflow then deletes the files nothing refers to.
 */
export const deletePanel = Effect.fn('deletePanel')(function* (comicId: string, panelId: string) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			if (!comic.panels.some(({ id }) => id === panelId)) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const kept = { ...comic, panels: comic.panels.filter(({ id }) => id !== panelId) };
			const removed =
				comic.pages === undefined ? kept : withPages(kept, removePanelIn(comic.pages, panelId));
			return {
				...removed,
				characters: comic.characters.map((character) => ({
					...character,
					images: character.images.filter((image) => image.panelId !== panelId),
				})),
			};
		}),
	);
});

/** The pages can't change so: the place isn't there, or the page to delete holds a panel. */
export class PagesChangeError extends Schema.TaggedError<PagesChangeError>()('PagesChangeError', {
	comicId: Schema.String,
}) {}

/** Runs `change` on the comic's pages, storing them, in one write. */
const changePages = (
	comicId: string,
	change: (pages: ReadonlyArray<ComicPage>) => ReadonlyArray<ComicPage> | undefined,
) =>
	changeComic(comicId, (comic) => {
		const pages = change(pagesOf(comic));
		return pages === undefined
			? Effect.fail(new PagesChangeError({ comicId }))
			: Effect.succeed(withPages(comic, pages));
	});

/** Sorts ids by their text, the same way on every browser. */
const byText = (a: string, b: string) => a.localeCompare(b);

/** Both hold the same panels, wherever they are. */
const samePanelsOn = (a: ReadonlyArray<ComicPage>, b: ReadonlyArray<ComicPage>) => {
	const ids = (pages: ReadonlyArray<ComicPage>) =>
		pages
			.flatMap(({ slots, side }) => [...slots, ...side])
			.filter((id) => id !== null)
			.toSorted(byText);
	const [x, y] = [ids(a), ids(b)];
	return x.length === y.length && x.every((id, at) => id === y[at]);
};

/** Moves a panel to a slot or a tray; the panels' numbers follow their pages (REQ-593). */
export const movePanel = Effect.fn('movePanel')(function* (
	comicId: string,
	panelId: string,
	to: PanelPlace,
) {
	yield* changePages(comicId, (pages) => movePanelIn(pages, panelId, to));
});

/** Puts a panel at `index` in a Panels comic's order; its pages stay as they are (#896). */
export const reorderPanel = Effect.fn('reorderPanel')(function* (
	comicId: string,
	panelId: string,
	index: number,
) {
	yield* changePages(comicId, (pages) => movePanelInOrder(pages, panelId, index));
});

/** Puts a panel kept out of the comic back in, on its own page (#798). */
export const putPanelBack = Effect.fn('putPanelBack')(function* (comicId: string, panelId: string) {
	yield* changePages(comicId, (pages) => putBackIn(pages, panelId));
});

/** Adds an empty page at the end (REQ-593-7). */
export const addPage = Effect.fn('addPage')(function* (comicId: string) {
	yield* changePages(comicId, addPageIn);
});

/** Deletes an empty page (REQ-593-8). */
export const deletePage = Effect.fn('deletePage')(function* (comicId: string, page: number) {
	yield* changePages(comicId, (pages) => deletePageIn(pages, page));
});

/** Sets a page's layout, at once, in one write (REQ-594-3, #798). */
export const setPageLayout = Effect.fn('setPageLayout')(function* (
	comicId: string,
	page: number,
	layout: PageLayout,
) {
	yield* changePages(comicId, (pages) => layoutPageIn(pages, page, layout));
});

/** The head and full-body crops of one version of a character image (REQ-228-1). */
export type CharacterCrops = Pick<CharacterImage, 'head' | 'full' | 'boxes'>;

/** Runs `change` on one character image, or fails when the comic doesn't have it. */
const changeCharacterImage = (
	comicId: string,
	characterId: string,
	imageId: string,
	change: (image: CharacterImage) => Effect.Effect<CharacterImage, NoCropFixError>,
) =>
	changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const image = comic.characters
				.find(({ id }) => id === characterId)
				?.images.find(({ id }) => id === imageId);
			if (!image) {
				return yield* new CharacterImageNotFoundError({ comicId, characterId, imageId });
			}
			const next = yield* change(image);
			return {
				...comic,
				characters: comic.characters.map((character) =>
					character.id === characterId
						? {
								...character,
								images: character.images.map((each) => (each.id === imageId ? next : each)),
							}
						: character,
				),
			};
		}),
	);

/**
 * Gives a crop its fixed version (REQ-219-1). The version it replaces becomes the one step of
 * undo, and the one before that goes (REQ-219-2).
 */
export const setCharacterCrop = Effect.fn('setCharacterCrop')(function* (
	comicId: string,
	characterId: string,
	imageId: string,
	crops: CharacterCrops,
) {
	yield* changeCharacterImage(comicId, characterId, imageId, (image) =>
		Effect.succeed({
			id: image.id,
			panelId: image.panelId,
			...crops,
			previous: Struct.pick(image, ['head', 'full', 'boxes']),
		}),
	);
});

/** Brings back the crop's version before its last fix; there is no redo (REQ-219-2). */
export const undoCharacterCropFix = Effect.fn('undoCharacterCropFix')(function* (
	comicId: string,
	characterId: string,
	imageId: string,
) {
	yield* changeCharacterImage(comicId, characterId, imageId, (image) =>
		image.previous
			? Effect.succeed({ id: image.id, panelId: image.panelId, ...image.previous })
			: Effect.fail(new NoCropFixError({ comicId, imageId })),
	);
});

/** A panel image without `characterId` among those it places. */
const unplaced = (image: ResponsivePanelImage, characterId: string): ResponsivePanelImage => {
	const without = (variant: NonNullable<ResponsivePanelImage['portrait']>) =>
		variant.characters
			? { ...variant, characters: variant.characters.filter(({ id }) => id !== characterId) }
			: variant;
	return {
		...image,
		...(image.portrait && { portrait: without(image.portrait) }),
		...(image.landscape && { landscape: without(image.landscape) }),
	};
};

/**
 * Says a crop isn't the character (REQ-497): the character's crops from that panel go, and
 * the panel's image no longer places them, so the panel leaves their card, their lines show
 * no head, and it isn't offered as their reference.
 */
export const removeCharacterMark = Effect.fn('removeCharacterMark')(function* (
	comicId: string,
	characterId: string,
	imageId: string,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const image = comic.characters
				.find(({ id }) => id === characterId)
				?.images.find(({ id }) => id === imageId);
			if (!image) {
				return yield* new CharacterImageNotFoundError({ comicId, characterId, imageId });
			}
			const panelId = image.panelId;
			const gone = new Set(
				comic.characters
					.find(({ id }) => id === characterId)
					?.images.filter((each) => each.panelId === panelId)
					.map(({ id }) => id),
			);
			return {
				...comic,
				panels: comic.panels.map((panel) =>
					panel.id === panelId
						? {
								...panel,
								...(panel.image && { image: unplaced(panel.image, characterId) }),
								...(panel.imageCropIds && {
									imageCropIds: panel.imageCropIds.filter((id) => !gone.has(id)),
								}),
								...(panel.previousImage && {
									previousImage: {
										image: unplaced(panel.previousImage.image, characterId),
										cropIds: panel.previousImage.cropIds.filter((id) => !gone.has(id)),
									},
								}),
							}
						: panel,
				),
				characters: comic.characters.map((character) =>
					character.id === characterId
						? { ...character, images: character.images.filter(({ id }) => !gone.has(id)) }
						: character,
				),
			};
		}),
	);
});

/** A kids comic's scene as the child typed it, kept even when empty (#755). */
export const setPanelScene = Effect.fn('setPanelScene')(function* (
	comicId: string,
	panelId: string,
	scene: string,
) {
	yield* changePanel(comicId, panelId, (panel) =>
		Effect.succeed({ ...panel, visualDescription: scene }),
	);
});

/** Who is in a kids comic's panel: the characters its image is drawn with (#755). */
export const setPanelCast = Effect.fn('setPanelCast')(function* (
	comicId: string,
	panelId: string,
	characterIds: ReadonlyArray<string>,
) {
	yield* changePanel(comicId, panelId, (panel) => Effect.succeed({ ...panel, characterIds }));
});

/** A new character, added to the comic and to the panel it was made on, in one write (#755). */
export const addCastCharacter = Effect.fn('addCastCharacter')(function* (
	comicId: string,
	panelId: string,
	character: Character,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			if (!comic.panels.some(({ id }) => id === panelId)) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			return {
				...comic,
				characters: [...comic.characters, character],
				panels: comic.panels.map((panel) =>
					panel.id === panelId
						? { ...panel, characterIds: [...(panel.characterIds ?? []), character.id] }
						: panel,
				),
			};
		}),
	);
});

/** The panel has no image to approve. */
export class NoPanelImageError extends Schema.TaggedError<NoPanelImageError>()(
	'NoPanelImageError',
	{ comicId: Schema.String, panelId: Schema.String },
) {}

/** The file an approval names: the portrait, or the landscape of an image with no portrait. */
const approvable = (image: ResponsivePanelImage) => (image.portrait ?? image.landscape)?.src;

/**
 * Marks panels' images as approved by the user, in one write (#881): one from its check, or
 * with "Approve all" every portrait that waits (#882).
 */
export const approvePanelImages = Effect.fn('approvePanelImages')(function* (
	comicId: string,
	panelIds: ReadonlyArray<string>,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const approvals = new Map<string, Panel>();
			for (const panelId of panelIds) {
				const panel = comic.panels.find(({ id }) => id === panelId);
				if (!panel) {
					return yield* new PanelNotFoundError({ comicId, panelId });
				}
				const approved = panel.image && approvable(panel.image);
				if (!panel.image || approved === undefined) {
					return yield* new NoPanelImageError({ comicId, panelId });
				}
				approvals.set(panelId, { ...panel, image: { ...panel.image, approved } });
			}
			return {
				...comic,
				panels: comic.panels.map((existing) => approvals.get(existing.id) ?? existing),
			};
		}),
	);
});

/**
 * Keeps a panel's new image and lets the previous one go, crops and all, in one write: a kids
 * comic's "Keep the new one" after a redraw (#757).
 */
export const keepPanelImage = Effect.fn('keepPanelImage')(function* (
	comicId: string,
	panelId: string,
) {
	yield* changeComic(comicId, (comic) =>
		Effect.gen(function* () {
			const panel = comic.panels.find(({ id }) => id === panelId);
			if (!panel) {
				return yield* new PanelNotFoundError({ comicId, panelId });
			}
			const previous = panel.previousImage;
			if (!previous) {
				return yield* new NoPreviousImageError({ comicId, panelId });
			}
			const dropped = new Set(previous.cropIds);
			const next: Panel = Struct.omit(panel, ['previousImage']);
			return {
				...comic,
				panels: comic.panels.map((existing) => (existing.id === panelId ? next : existing)),
				characters: comic.characters.map((character) => ({
					...character,
					images: character.images.filter(({ id }) => !dropped.has(id)),
				})),
			};
		}),
	);
});

/**
 * Puts a panel's text, or the comic's title, back as a step of Undo or Redo had it, in one
 * write (#808). A panel that is gone fails, so its step is dropped.
 */
export const restoreText = Effect.fn('restoreText')(function* (comicId: string, state: TextState) {
	switch (state._tag) {
		case 'Title':
			return yield* renameComic(comicId, state.title);
		// The panels as they were placed: a panel added or deleted since makes the step fail.
		case 'Pages':
			return yield* changePages(comicId, (pages) =>
				samePanelsOn(pages, state.pages) ? state.pages : undefined,
			);
		// `null` was never chosen: the key goes, as before the first choice.
		case 'Looks':
			return yield* changeComic(comicId, (comic) =>
				Effect.succeed(
					state.boxLooks === null
						? Struct.omit(comic, ['boxLooks'])
						: { ...comic, boxLooks: state.boxLooks },
				),
			);
		case 'ImageFormat':
			return yield* changeComic(comicId, (comic) =>
				Effect.succeed(
					state.imageFormat === null
						? Struct.omit(comic, ['imageFormat'])
						: { ...comic, imageFormat: state.imageFormat },
				),
			);
	}
	const { captions, dialogue, visualDescription } = state;
	yield* changePanel(comicId, state.panelId, (panel) =>
		Effect.succeed({ ...panel, captions, dialogue, visualDescription }),
	);
});
