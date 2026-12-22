import { assert, describe, it } from '@effect/vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Comic } from '#lib/types/comic.ts';
import { storyCheckInput, storyFixes } from './check-story';
import { stepsInPlace } from './text-history';

const [example] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as ReadonlyArray<Comic>;
const comic = example as Comic;
const [first, second] = comic.panels;
const [speaker] = comic.characters;
const said = { problem: 'Panel 1 never says where we are.', why: 'Where?', fix: 'Add a caption' };

describe('the story check\u2019s fixes (#886)', () => {
	it('the check reads the panels in order, each line with its speaker\u2019s name', () => {
		const input = storyCheckInput({ ...comic, instructions: 'Keep it short.' });
		assert.strictEqual(input.title, comic.title);
		assert.deepStrictEqual(
			input.characters,
			comic.characters.map(({ name }) => name),
		);
		assert.strictEqual(input.panels.length, comic.panels.length);
		assert.strictEqual(input.panels[0]?.scene, first?.visualDescription);
		assert.isTrue(
			input.panels.every(({ dialogue }) =>
				dialogue.every((line) => input.characters.includes(line.speaker)),
			),
		);
		assert.strictEqual(input.instructions, 'Keep it short.');
		// The example comic was made with none.
		assert.isFalse('instructions' in storyCheckInput(comic));
	});

	it('a fix is the step that gives its panel the new text, and leaves the rest as it is', () => {
		const [fix] = storyFixes(comic, [{ ...said, panel: 2, text: { captions: ['Lunde, 1931.'] } }]);
		assert.strictEqual(fix?.step.kind, 'caption');
		assert.deepStrictEqual(fix?.step.after, {
			_tag: 'Panel',
			panelId: second?.id,
			captions: ['Lunde, 1931.'],
			dialogue: second?.dialogue,
			visualDescription: second?.visualDescription,
		});
		assert.strictEqual(
			fix?.step.before._tag === 'Panel' && fix.step.before.captions,
			second?.captions,
		);
		assert.strictEqual(fix?.fix, said.fix);
	});

	it('a line names its speaker, and a scene is the panel\u2019s description', () => {
		const fixes = storyFixes(comic, [
			{ ...said, panel: 1, text: { dialogue: [{ speaker: speaker?.name ?? '', text: 'Now!' }] } },
			{ ...said, panel: 1, text: { scene: 'A road at dawn.' } },
		]);
		assert.deepStrictEqual(
			fixes.map(({ step }) => step.kind),
			['line', 'scene'],
		);
		const [line, scene] = fixes.map(({ step }) => step.after);
		assert.deepStrictEqual(line?._tag === 'Panel' && line.dialogue, [
			{ characterId: speaker?.id, text: 'Now!' },
		]);
		assert.strictEqual(scene?._tag === 'Panel' && scene.visualDescription, 'A road at dawn.');
	});

	it('a check of a panel or a speaker the comic lacks, or one that changes nothing, is left out', () => {
		const fixes = storyFixes(comic, [
			{ ...said, panel: 999, text: { captions: ['x'] } },
			{ ...said, panel: 0, text: { captions: ['x'] } },
			{ ...said, panel: 1, text: { dialogue: [{ speaker: 'Nobody here', text: 'Hi' }] } },
			{ ...said, panel: 1, text: { captions: first?.captions ?? [] } },
			{ ...said, panel: 1, text: {} },
		]);
		assert.deepStrictEqual(fixes, []);
	});

	it('only the fixes still in the comic can be undone', () => {
		const [fix] = storyFixes(comic, [{ ...said, panel: 1, text: { captions: ['Lunde, 1931.'] } }]);
		const steps = fix ? [fix.step] : [];
		assert.deepStrictEqual(stepsInPlace(steps, comic), []);
		const fixed = {
			...comic,
			panels: comic.panels.map((panel, at) =>
				at === 0 ? { ...panel, captions: ['Lunde, 1931.'] } : panel,
			),
		};
		assert.deepStrictEqual(stepsInPlace(steps, fixed), steps);
	});
});
