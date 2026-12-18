import { assert, describe, it } from '@effect/vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { COVER_ID, type Comic } from '#lib/types/comic.ts';
import {
	inspectorTabOf,
	kindOf,
	openingSelection,
	panelImageTarget,
	panelPlace,
	selectionKey,
	tabFor,
} from './selection';

const [complete] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const comic = complete as Comic;

describe('workspace selection', () => {
	it('opens a quick strip on its first panel, and other comics on the cover (#723)', () => {
		const [first] = comic.panels;
		assert.deepStrictEqual(openingSelection({ ...comic, layout: 'strip' }), {
			_tag: 'Panel',
			panelId: first?.id ?? '',
		});
		assert.deepStrictEqual(openingSelection({ ...comic, layout: 'strip', panels: [] }), {
			_tag: 'Cover',
		});
		assert.deepStrictEqual(openingSelection(comic), { _tag: 'Cover' });
	});

	it('makes the image of the selected panel or the cover, and of nothing else (#738)', () => {
		const [first] = comic.panels;
		const panelId = first?.id ?? '';
		assert.strictEqual(panelImageTarget(comic, { _tag: 'Panel', panelId }), panelId);
		assert.isNull(panelImageTarget(comic, { _tag: 'Panel', panelId: 'gone' }));
		assert.strictEqual(panelImageTarget(comic, { _tag: 'Cover' }), COVER_ID);
		// A strip has no cover to make (REQ-583).
		assert.isNull(panelImageTarget({ ...comic, layout: 'strip' }, { _tag: 'Cover' }));
		assert.isNull(panelImageTarget(comic, { _tag: 'Character', characterId: 'any' }));
	});

	it('places a panel in reading order with its neighbours (REQ-298-2)', () => {
		const [first, second, third] = comic.panels;
		if (!first || !second || !third) {
			return assert.fail('The example comic has three panels');
		}
		assert.deepStrictEqual(panelPlace(comic, second.id), {
			panel: second,
			number: 2,
			total: 3,
			previous: first,
			next: third,
		});
		assert.isNull(panelPlace(comic, first.id)?.previous);
		assert.isNull(panelPlace(comic, third.id)?.next);
		assert.isNull(panelPlace(comic, 'missing'));
	});

	it('opens the Cast tab for a character, the Panel tab for a panel, Pages for the cover', () => {
		assert.strictEqual(tabFor({ _tag: 'Character', characterId: 'a' }), 'cast');
		assert.strictEqual(tabFor({ _tag: 'Panel', panelId: 'a' }), 'panel');
		assert.strictEqual(tabFor({ _tag: 'Cover' }), 'pages');
	});

	it('REQ-650-1: a wide inspector shows its Panel tab for Pages', () => {
		assert.strictEqual(inspectorTabOf('pages'), 'panel');
		assert.strictEqual(inspectorTabOf('panel'), 'panel');
		assert.strictEqual(inspectorTabOf('cast'), 'cast');
	});

	it('tells selections apart', () => {
		assert.notStrictEqual(
			selectionKey({ _tag: 'Panel', panelId: 'a' }),
			selectionKey({ _tag: 'Character', characterId: 'a' }),
		);
		assert.strictEqual(selectionKey({ _tag: 'Cover' }), selectionKey({ _tag: 'Cover' }));
	});

	it('names the kind of comic', () => {
		assert.strictEqual(kindOf(comic), 'generated');
		assert.strictEqual(kindOf({ ...comic, layout: 'strip' }), 'strip');
		assert.strictEqual(kindOf({ ...comic, written: true }), 'written');
	});
});
