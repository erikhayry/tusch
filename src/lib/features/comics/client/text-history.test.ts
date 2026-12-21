import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer, Ref } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic } from '#lib/types/comic.ts';
import { ComicRepository, restoreText } from './comic-commands';
import { ComicPersistence } from './comic-persistence';
import {
	EMPTY_HISTORY,
	liveHistory,
	nextStep,
	panelTextStep,
	recorded,
	titleStep,
} from './text-history';

const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as ReadonlyArray<Comic>;
const example = comic as Comic;
const [panel, other] = example.panels;
const panelId = panel?.id ?? '';
const edit = { _tag: 'Edit', kind: 'caption', index: 0, text: 'The harbour wakes.' } as const;

describe('text history (#808)', () => {
	it('a caption edit is one step, with the panel text before and after it', () => {
		const step = panelTextStep(example, panelId, edit);
		assert.strictEqual(step?.kind, 'caption');
		assert.deepStrictEqual(step?.before, {
			_tag: 'Panel',
			panelId,
			captions: panel?.captions ?? [],
			dialogue: panel?.dialogue ?? [],
			visualDescription: panel?.visualDescription ?? '',
		});
		assert.strictEqual(step?.after._tag === 'Panel' && step.after.captions[0], edit.text);
	});

	it('an edit that changes nothing, or names no text, makes no step', () => {
		const same = { ...edit, text: panel?.captions[0] ?? '' };
		assert.isNull(panelTextStep(example, panelId, same));
		assert.isNull(panelTextStep(example, panelId, { ...edit, index: 99 }));
		assert.isNull(panelTextStep(example, 'no-such-panel', edit));
	});

	it('Undo puts the "before" back and offers Redo; a new change ends Redo', () => {
		const step = titleStep('Old', 'New');
		const history = recorded(EMPTY_HISTORY, step);
		const undone = nextStep(history, example, 'undo');
		assert.deepStrictEqual(undone?.state, { _tag: 'Title', title: 'Old' });
		assert.deepStrictEqual(undone?.history, { undo: [], redo: [step] });
		const redone = undone && nextStep(undone.history, example, 'redo');
		assert.deepStrictEqual(redone?.state, { _tag: 'Title', title: 'New' });
		assert.deepStrictEqual(redone?.history, history);
		const changed = recorded(undone?.history ?? EMPTY_HISTORY, titleStep('Old', 'Other'));
		assert.lengthOf(changed.redo, 0);
		assert.isNull(nextStep(EMPTY_HISTORY, example, 'undo'));
	});

	it('deleting a panel drops the steps that change it; the others stay', () => {
		const step = panelTextStep(example, panelId, edit);
		const otherStep = other && panelTextStep(example, other.id, { ...edit, text: 'Elsewhere' });
		const history = recorded(recorded(EMPTY_HISTORY, step), otherStep ?? null);
		const without = { ...example, panels: example.panels.filter(({ id }) => id !== other?.id) };
		assert.deepStrictEqual(liveHistory(history, without).undo, step ? [step] : []);
	});

	it.effect('undoing a caption edit is one write that puts the panel text back', () =>
		Effect.gen(function* () {
			const writes = yield* Ref.make<ReadonlyArray<ReadonlyArray<Comic>>>([]);
			const changed = {
				...example,
				panels: example.panels.map((each) =>
					each.id === panelId ? { ...each, captions: ['The harbour wakes.'] } : each,
				),
			};
			const layer = ComicRepository.layer.pipe(
				Layer.provide(
					Layer.succeed(
						ComicPersistence,
						ComicPersistence.of({
							load: Effect.succeed([changed]),
							save: (comics) => Ref.update(writes, (saved) => [...saved, comics]),
						}),
					),
				),
			);
			const step = panelTextStep(example, panelId, edit);
			assert.isNotNull(step);
			yield* restoreText(example.id, step?.before ?? { _tag: 'Title', title: '' }).pipe(
				Effect.provide(layer),
			);
			const saved = yield* Ref.get(writes);
			assert.lengthOf(saved, 1);
			assert.deepStrictEqual(saved[0]?.[0]?.panels[0]?.captions, panel?.captions);
		}),
	);
});
