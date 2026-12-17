import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HtmlCommand } from 'effect/ui/html';
import { Story } from 'effect/ui/testing';
import { GenerationFailure } from '#lib/features/comics/client/generation-failure.ts';
import { CreatePanel } from '#lib/features/panels/client/create-panel.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import { StoryboardMessage, StoryboardNoDeps } from './storyboard';

const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];
const english = { locale: 'en', theme: 'system' } as const;

const make = () =>
	Story.make(StoryboardNoDeps, {
		comic: comic as Comic,
		selection: { _tag: 'Cover' },
		drawing: null,
		focus: null,
	}).pipe(Effect.map((s) => s.shared(PreferencesNoDeps, english)));

describe('Storyboard', () => {
	it.effect('REQ-445-2: the instruction goes with the request, once, at its place', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.OpenedAdd({ index: 1 }))
				.send(StoryboardMessage.ChangedInstruction({ text: 'The cat steals the map' }))
				.send(StoryboardMessage.SubmittedAdd())
				.expectExact(CreatePanel);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				index: 1,
				instruction: 'The cat steals the map',
			});
			// REQ-032: while it runs, the buttons open nothing and a repeat sends nothing.
			s.keepPending(CreatePanel)
				.send(StoryboardMessage.OpenedAdd({ index: 0 }))
				.send(StoryboardMessage.SubmittedAdd());
			assert.isNull(s.model.adding);
			assert.strictEqual(s.pending.length, 1);
			s.resolve(CreatePanel, { panelId: 'new' }).resolve(HtmlCommand.Focus, { found: true });
			assert.isNull(s.model.request);
		}),
	);

	it.effect('REQ-449-3: Close after a failure opens the popup again with the instruction', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.OpenedAdd({ index: 1 }))
				.send(StoryboardMessage.ChangedInstruction({ text: 'Again' }))
				.send(StoryboardMessage.SubmittedAdd())
				.fail(CreatePanel, new GenerationFailure({ reason: 'provider', details: null }));
			assert.strictEqual(s.model.request?.failure?.reason, 'provider');
			s.send(StoryboardMessage.ClosedFailure()).expectExact();
			assert.deepStrictEqual(s.model.adding, { index: 1, instruction: 'Again' });
			assert.isNull(s.model.request);
		}),
	);

	it.effect('REQ-445-6: a new popup starts empty', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.OpenedAdd({ index: 1 }))
				.send(StoryboardMessage.ChangedInstruction({ text: 'Kept?' }))
				.send(StoryboardMessage.ClosedAdd())
				.send(StoryboardMessage.OpenedAdd({ index: 2 }));
			assert.deepStrictEqual(s.model.adding, { index: 2, instruction: '' });
		}),
	);

	it.effect('Cancel stops the request and gives focus back to the add button', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(StoryboardMessage.OpenedAdd({ index: 1 }))
				.send(StoryboardMessage.SubmittedAdd())
				.keepPending(CreatePanel)
				.send(StoryboardMessage.Cancelled());
			assert.isNull(s.model.request);
			s.resolve(HtmlCommand.Focus, { found: true });
		}),
	);
});
