// The outline of a comic before its panels are written (#885): one line per page, with its
// number of panels. The AI proposes it, the user changes it, and the comic follows it.
import { Schema } from 'effect';
import type { ComicPage, PageLayout } from '#lib/types/comic.ts';

/** How many panels a page of the outline may have, each with the layout it gets. */
export const OUTLINE_LAYOUTS = {
	1: 'one',
	2: 'two-side-by-side',
	4: 'four-grid',
} as const satisfies Record<number, PageLayout>;

export const OutlinePanelsSchema = Schema.Literals([1, 2, 4]);
export type OutlinePanels = typeof OutlinePanelsSchema.Type;

/** The most pages an outline has, and how long a page's line may be. */
export const OUTLINE_PAGES_MAX = 20;
export const OUTLINE_LINE_MAX_LENGTH = 300;

export const OutlinePageSchema = Schema.Struct({
	line: Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(OUTLINE_LINE_MAX_LENGTH)),
	panels: OutlinePanelsSchema,
});
export type OutlinePage = typeof OutlinePageSchema.Type;

/** The outline a comic is written from: at least one page. */
export const StoryOutlineSchema = Schema.Array(OutlinePageSchema).check(
	Schema.isMinLength(1),
	Schema.isMaxLength(OUTLINE_PAGES_MAX),
);
export type StoryOutline = typeof StoryOutlineSchema.Type;

/** `pages` is empty when the AI gave no outline: the comic is then written at once. */
export const StoryOutlineResultSchema = Schema.Struct({ pages: Schema.Array(OutlinePageSchema) });
export type StoryOutlineResult = typeof StoryOutlineResultSchema.Type;

/** The panel count nearest to what the model said, among those a page may have. */
const panelsOf = (count: number): OutlinePanels => {
	if (count <= 1) {
		return 1;
	}
	return count === 2 ? 2 : 4;
};

/**
 * The pages worth showing, whatever the model returned: those with a line, each cut to its
 * longest, with a panel count a page may have, and no more pages than an outline has.
 */
export const outlineOf = (
	pages: ReadonlyArray<{ readonly line: string; readonly panels: number }>,
): OutlinePage[] =>
	pages
		.map(({ line, panels }) => ({
			line: line.trim().slice(0, OUTLINE_LINE_MAX_LENGTH).trim(),
			panels: panelsOf(panels),
		}))
		.filter(({ line }) => line !== '')
		.slice(0, OUTLINE_PAGES_MAX);

/** How many panels an outline's pages have together. */
export const outlinePanels = (outline: StoryOutline) =>
	outline.reduce((sum, { panels }) => sum + panels, 0);

/**
 * The pages an outline gives a comic (#885): each page's layout by its count, filled with the
 * panels in order. Panels the model wrote beyond the outline get a page each, and a page it
 * wrote too few for keeps empty places.
 */
export const pagesFromOutline = (
	outline: StoryOutline,
	panelIds: ReadonlyArray<string>,
): ComicPage[] => {
	let next = 0;
	const pages = outline.map(({ panels }): ComicPage => {
		const slots = Array.from({ length: panels }, (_, at) => panelIds[next + at] ?? null);
		next += panels;
		return { layout: OUTLINE_LAYOUTS[panels], slots, side: [] };
	});
	return [
		...pages.filter(({ slots }) => slots.some((id) => id !== null)),
		...panelIds.slice(next).map((id): ComicPage => ({ layout: 'one', slots: [id], side: [] })),
	];
};
