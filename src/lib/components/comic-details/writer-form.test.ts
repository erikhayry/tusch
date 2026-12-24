import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Component } from 'effect/ui';
import { Story } from 'effect/ui/testing';
import { SetWriter, SetWriterFailure } from '#lib/features/comics/client/set-writer.ts';
import { WriterFormMessage, WriterFormNoDeps } from './writer-form';

const form = () => Story.make(WriterFormNoDeps, { comicId: 'one', writer: 'Erik' });

describe('Writer in Cover and settings (#1030)', () => {
	it.effect('REQ-1030-1: Enter saves the name without its spaces, once', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(WriterFormMessage.Changed({ text: '  Sara ' }))
				.send(WriterFormMessage.Submitted())
				.expectExact(SetWriter)
				.keepPending(SetWriter);
			assert.deepStrictEqual(s.pending[0]?.command.args, { comicId: 'one', writer: 'Sara' });
			// Enter leaves the field too, which submits again.
			s.send(WriterFormMessage.Submitted());
			assert.lengthOf(s.pending, 1);
			s.resolve(SetWriter, Component.noop);
			assert.deepStrictEqual(s.model, { draft: null, saving: false, notSaved: false });
		}),
	);

	it.effect('the same name, and Escape, save nothing', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(WriterFormMessage.Changed({ text: 'Erik ' }))
				.send(WriterFormMessage.Submitted())
				.expectNone()
				.send(WriterFormMessage.Changed({ text: 'Sara' }))
				.send(WriterFormMessage.Cancelled())
				.expectNone();
			assert.isNull(s.model.draft);
		}),
	);

	it.effect('a write that fails keeps what was typed and says so', () =>
		Effect.gen(function* () {
			const s = yield* form();
			s.send(WriterFormMessage.Changed({ text: 'Sara' }))
				.send(WriterFormMessage.Submitted())
				.fail(SetWriter, new SetWriterFailure());
			assert.deepStrictEqual(s.model, { draft: 'Sara', saving: false, notSaved: true });
		}),
	);
});
