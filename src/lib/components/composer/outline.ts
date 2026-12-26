// The outline while the user changes it in New comic (#885): pure moves on its rows.
import { Schema } from 'effect';
import {
	OUTLINE_LINE_MAX_LENGTH,
	OUTLINE_PAGES_MAX,
	type OutlinePage,
	OutlinePanelsSchema,
} from '#lib/features/comics/contracts/story-outline.ts';

/** A page of the outline on screen: `id` keeps its row while it moves; its line may be empty. */
export const OutlineRowSchema = Schema.Struct({
	id: Schema.Number,
	line: Schema.String,
	panels: OutlinePanelsSchema,
});
export type OutlineRow = typeof OutlineRowSchema.Type;
type Rows = ReadonlyArray<OutlineRow>;

export const rowsOf = (pages: ReadonlyArray<OutlinePage>): OutlineRow[] =>
	pages.map((page, id) => ({ id, ...page }));

/** A new page goes last, with two panels and no line yet; a full outline takes no more. */
export const addRow = (rows: Rows): Rows =>
	rows.length >= OUTLINE_PAGES_MAX
		? rows
		: [...rows, { id: Math.max(-1, ...rows.map(({ id }) => id)) + 1, line: '', panels: 2 }];

export const canAddRow = (rows: Rows) => rows.length < OUTLINE_PAGES_MAX;

export const changeRow = (rows: Rows, id: number, change: Partial<Omit<OutlineRow, 'id'>>): Rows =>
	rows.map((row) => (row.id === id ? { ...row, ...change } : row));

/** The last page stays: an outline has at least one. */
export const deleteRow = (rows: Rows, id: number): Rows =>
	rows.length <= 1 ? rows : rows.filter((row) => row.id !== id);

/** Moves a page one place up (`by` -1) or down (1); at an end it stays. */
export const moveRow = (rows: Rows, id: number, by: -1 | 1): Rows => {
	const from = rows.findIndex((row) => row.id === id);
	const to = from + by;
	const moved = rows[from];
	const other = rows[to];
	if (moved === undefined || other === undefined) {
		return rows;
	}
	const swapped = [...rows];
	swapped[from] = other;
	swapped[to] = moved;
	return swapped;
};

/** The outline as the comic's request takes it: the pages that have a line, each cut to its longest. */
export const outlineFrom = (rows: Rows): OutlinePage[] =>
	rows
		.map(({ line, panels }) => ({
			line: line.trim().slice(0, OUTLINE_LINE_MAX_LENGTH).trim(),
			panels,
		}))
		.filter(({ line }) => line !== '');
