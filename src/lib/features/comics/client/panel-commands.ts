// The domain commands on a panel: its scene, its cast and its text, and adding or deleting one.
import { Effect, Schema } from 'effect';
import type { Panel } from '#lib/types/comic.ts';
import { isPanelsComic } from '#lib/types/comic.ts';
import type { PanelPlace } from '#lib/features/pages/contracts/pages.ts';
import type { PanelTextChange } from '#lib/features/panels/contracts/panel-text.ts';
import { fillSlotIn, insertPanelIn, neighbourOf, removePanelIn, withPages } from './comic-pages';
import { PanelNotFoundError, changeComic } from './comic-repository';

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
		const swapped = [...items];
		swapped[index] = other;
		swapped[target] = item;
		return swapped;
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
 * empty (REQ-323-5, REQ-496-4). The asset workflow then deletes the files nothing refers to.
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
