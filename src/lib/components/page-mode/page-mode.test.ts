import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component, Router } from 'effect/ui';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Story } from 'effect/ui/testing';
import { SetPageLayout } from '#lib/features/pages/client/page-commands.ts';
import { PagesFailure } from '#lib/features/pages/contracts/pages.ts';
import type { Comic } from '#lib/types/comic.ts';
import { PageModeMessage, PageModeNoDeps } from './page-mode';

const [comic] = JSON.parse(
	readFileSync(
		path.resolve(import.meta.dirname, '../../../tests/fixtures/comics-db-v2-examples.json'),
		'utf8',
	),
).comics as Comic[];

const make = () => Story.make(PageModeNoDeps, { title: 'Comic', comic: comic as Comic, page: 1 });

const attempt = { _tag: 'Navigate', href: '/comic/elsewhere', replace: false } as const;

describe('PageMode', () => {
	it.effect('REQ-594-3: a picked layout waits for Save, which writes it once', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(PageModeMessage.PickedLayout({ value: ['two-side-by-side'] })).expectExact();
			assert.strictEqual(s.model.draft, 'two-side-by-side');
			s.send(PageModeMessage.PressedSave()).expectExact(SetPageLayout);
			assert.deepStrictEqual(s.pending[0]?.command.args, {
				comicId: comic?.id,
				page: 0,
				layout: 'two-side-by-side',
			});
			// REQ-032: while it is written, another Save sends nothing.
			s.keepPending(SetPageLayout).send(PageModeMessage.PressedSave());
			assert.strictEqual(s.pending.length, 1);
			s.resolve(SetPageLayout, Component.noop);
			assert.isNull(s.model.draft);
			assert.isFalse(s.model.busy);
		}),
	);

	it.effect('REQ-594-3: Discard goes back to the saved layout, and a failed save says so', () =>
		Effect.gen(function* () {
			const s = yield* make();
			s.send(PageModeMessage.PickedLayout({ value: ['four-grid'] }))
				.send(PageModeMessage.PressedDiscard())
				.expectExact();
			assert.isNull(s.model.draft);
			// The saved layout again, or the pressed one released, leaves nothing to save.
			s.send(PageModeMessage.PickedLayout({ value: ['one'] }))
				.send(PageModeMessage.PickedLayout({ value: [] }))
				.send(PageModeMessage.PressedSave())
				.expectExact();
			assert.isNull(s.model.draft);
			s.send(PageModeMessage.PickedLayout({ value: ['four-grid'] }))
				.send(PageModeMessage.PressedSave())
				.fail(SetPageLayout, new PagesFailure());
			assert.isTrue(s.model.failed);
			assert.strictEqual(s.model.draft, 'four-grid');
		}),
	);

	it.effect('leaving with the layout unsaved saves it or drops it, then goes on', () =>
		Effect.gen(function* () {
			const saving = yield* make();
			saving
				.send(PageModeMessage.PickedLayout({ value: ['two-stacked'] }))
				.send(PageModeMessage.Leaving({ attempt }))
				.send(PageModeMessage.SavedAndLeft())
				.expectExact(SetPageLayout)
				.resolve(SetPageLayout, Component.noop)
				.expectExact(Router.Retry);
			assert.deepStrictEqual(saving.pending[0]?.command.args, { attempt });
			saving.resolve(Router.Retry, 'navigated');
			assert.isNull(saving.model.draft);

			const dropping = yield* make();
			dropping
				.send(PageModeMessage.PickedLayout({ value: ['two-stacked'] }))
				.send(PageModeMessage.Leaving({ attempt }))
				.send(PageModeMessage.DiscardedAndLeft())
				.expectExact(Router.Retry)
				.resolve(Router.Retry, 'navigated');
			assert.isNull(dropping.model.draft);

			const staying = yield* make();
			staying
				.send(PageModeMessage.PickedLayout({ value: ['two-stacked'] }))
				.send(PageModeMessage.Leaving({ attempt }))
				.send(PageModeMessage.Stayed())
				.expectExact();
			assert.strictEqual(staying.model.draft, 'two-stacked');
			assert.isNull(staying.model.leaving);
		}),
	);
});
