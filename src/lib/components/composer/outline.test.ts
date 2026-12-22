import { assert, describe, it } from '@effect/vitest';
import {
	OUTLINE_LINE_MAX_LENGTH,
	OUTLINE_PAGES_MAX,
	outlineOf,
} from '#lib/features/comics/contracts/story-outline.ts';
import { addRow, canAddRow, changeRow, deleteRow, moveRow, outlineFrom, rowsOf } from './outline';

const ROWS = rowsOf([
	{ line: 'One', panels: 2 },
	{ line: 'Two', panels: 1 },
	{ line: 'Three', panels: 4 },
]);
const order = (rows: ReadonlyArray<{ readonly line: string }>) => rows.map(({ line }) => line);

describe('the outline\u2019s rows (#885)', () => {
	it('a page moves one place, and stays at an end', () => {
		assert.deepStrictEqual(order(moveRow(ROWS, 2, -1)), ['One', 'Three', 'Two']);
		assert.deepStrictEqual(order(moveRow(ROWS, 0, 1)), ['Two', 'One', 'Three']);
		assert.strictEqual(moveRow(ROWS, 0, -1), ROWS);
		assert.strictEqual(moveRow(ROWS, 2, 1), ROWS);
		assert.strictEqual(moveRow(ROWS, 9, 1), ROWS);
	});

	it('a page is deleted, but never the last one', () => {
		assert.deepStrictEqual(order(deleteRow(ROWS, 1)), ['One', 'Three']);
		const one = rowsOf([{ line: 'One', panels: 2 }]);
		assert.strictEqual(deleteRow(one, 0), one);
	});

	it('a new page goes last with an id of its own, until the outline is full', () => {
		const added = addRow(deleteRow(ROWS, 2));
		assert.deepStrictEqual(added.at(-1), { id: 2, line: '', panels: 2 });
		assert.deepStrictEqual(addRow(ROWS).at(-1), { id: 3, line: '', panels: 2 });
		const full = rowsOf(
			Array.from({ length: OUTLINE_PAGES_MAX }, () => ({ line: 'x', panels: 1 as const })),
		);
		assert.isFalse(canAddRow(full));
		assert.strictEqual(addRow(full), full);
	});

	it('the request gets the pages that have a line, trimmed and cut', () => {
		const long = 'a'.repeat(OUTLINE_LINE_MAX_LENGTH + 10);
		const rows = changeRow(changeRow(ROWS, 0, { line: '  ' }), 1, { line: ` ${long} `, panels: 4 });
		assert.deepStrictEqual(outlineFrom(rows), [
			{ line: 'a'.repeat(OUTLINE_LINE_MAX_LENGTH), panels: 4 },
			{ line: 'Three', panels: 4 },
		]);
	});

	it('whatever the model returned becomes pages a comic can have', () => {
		assert.deepStrictEqual(
			outlineOf([
				{ line: ' One ', panels: 0 },
				{ line: '', panels: 2 },
				{ line: 'Two', panels: 3 },
				{ line: 'Three', panels: 9 },
				{ line: 'Four', panels: 2 },
			]),
			[
				{ line: 'One', panels: 1 },
				{ line: 'Two', panels: 4 },
				{ line: 'Three', panels: 4 },
				{ line: 'Four', panels: 2 },
			],
		);
		const many = Array.from({ length: OUTLINE_PAGES_MAX + 5 }, () => ({ line: 'x', panels: 1 }));
		assert.strictEqual(outlineOf(many).length, OUTLINE_PAGES_MAX);
	});
});
