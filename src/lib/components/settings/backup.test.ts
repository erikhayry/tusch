import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { Story } from 'effect/ui/testing';
import {
	BackUpLibrary,
	BackUpLibraryFailure,
} from '#lib/features/comics/client/back-up-library.ts';
import { EXAMPLES } from '#lib/features/comics/client/stored-library.fixture.ts';
import { BackupMessage, BackupNoDeps } from './backup';

const backup = (comics = EXAMPLES) =>
	Story.make(BackupNoDeps, {}).pipe(Effect.map((s) => s.loaded('comics', comics)));

describe('Backup in Settings (#290)', () => {
	it.effect('REQ-290-1: makes one file at a time, and says when it fails', () =>
		Effect.gen(function* () {
			const s = yield* backup();
			s.send(BackupMessage.PressedBackUp())
				.expectExact(BackUpLibrary)
				.keepPending(BackUpLibrary)
				.send(BackupMessage.PressedBackUp());
			assert.strictEqual(s.pending.length, 1);
			s.fail(BackUpLibrary, new BackUpLibraryFailure());
			assert.deepStrictEqual(s.model, { running: false, failed: true });
		}),
	);

	it.effect('REQ-290-6: does nothing while there is no comic', () =>
		Effect.gen(function* () {
			const s = yield* backup([]);
			s.send(BackupMessage.PressedBackUp()).expectNone();
		}),
	);
});
