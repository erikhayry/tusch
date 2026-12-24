// Importing a backup of the whole library (#290): its comics are read and added one by one, each
// with its own id and series, so bringing the same backup in twice adds nothing twice. A comic
// the library has is never replaced: a later version in the backup is added as a copy.
import { Effect, Ref, Schema, Stream } from 'effect';
import { ImportComicFailure } from '#lib/features/comics/contracts/comic-file.ts';
import {
	BACKUP_END,
	BackupHeadSchema,
	LIBRARY_BACKUP_VERSION,
	type RestoredBackup,
} from '#lib/features/comics/contracts/library-backup.ts';
import { addComic, restoreComic } from '../comic-commands';
import { ComicRepository } from '../comic-repository';
import { runAssetWorkflow } from './asset-workflow';
import { asCopy, readComicFile, storeImages } from './import-comic';

const damaged = () => new ImportComicFailure({ reason: 'damaged' });

const decodeHead = Schema.decodeUnknownEffect(Schema.fromJsonString(BackupHeadSchema));

/** How many comics the backup says it holds. */
const countOf = Effect.fn('countOf')(function* (head: string) {
	const { version, count } = yield* decodeHead(`${head}${BACKUP_END}`).pipe(
		Effect.mapError(damaged),
	);
	if (version > LIBRARY_BACKUP_VERSION) {
		return yield* new ImportComicFailure({ reason: 'newerVersion' });
	}
	return count;
});

/** Adds one comic of the backup, unless the library has it as late as this. */
const restoreOne = Effect.fn('restoreOne')(function* (text: string) {
	const comic = yield* readComicFile(text);
	const repository = yield* ComicRepository;
	const mine = (yield* repository.all).find(({ id }) => id === comic.id);
	if (mine !== undefined && (comic.editedAt ?? 0) <= (mine.editedAt ?? 0)) {
		return 'had' as const;
	}
	yield* runAssetWorkflow((stage) =>
		Effect.gen(function* () {
			const stored = yield* storeImages(comic, stage);
			yield* mine === undefined ? restoreComic(stored) : addComic(yield* asCopy(stored));
		}),
	);
	return 'added' as const;
});

const NOTHING_YET: RestoredBackup = { added: 0, had: 0, damaged: 0, full: false };

/** Reads the backup line by line and adds its comics, until the browser is out of space. */
export const restoreBackup = Effect.fn('restoreBackup')(function* (file: Blob) {
	const expected = yield* Ref.make<number | null>(null);
	const result = yield* Ref.make(NOTHING_YET);
	const count = (key: 'added' | 'had' | 'damaged') =>
		Ref.update(result, (now) => ({ ...now, [key]: now[key] + 1 })).pipe(Effect.as(true));

	yield* Stream.fromReadableStream({ evaluate: () => file.stream(), onError: damaged }).pipe(
		Stream.decodeText(),
		Stream.splitLines,
		Stream.runForEachWhile((line) =>
			Effect.gen(function* () {
				if ((yield* Ref.get(expected)) === null) {
					yield* Ref.set(expected, yield* countOf(line));
					return true;
				}
				if (line === BACKUP_END) {
					return false;
				}
				return yield* restoreOne(line.replace(/,$/, '')).pipe(
					Effect.flatMap(count),
					Effect.catchTag('ComicStorageError', () =>
						Effect.fail(new ImportComicFailure({ reason: 'noStorage' })),
					),
					Effect.catchTag('ImportComicFailure', ({ reason }) =>
						reason === 'noStorage'
							? Ref.update(result, (now) => ({ ...now, full: true })).pipe(Effect.as(false))
							: count('damaged'),
					),
				);
			}),
		),
	);

	const { added, had, damaged: unread, full } = yield* Ref.get(result);
	const missing = ((yield* Ref.get(expected)) ?? 0) - added - had - unread;
	return {
		added,
		had,
		damaged: unread + (full ? 0 : Math.max(0, missing)),
		full,
	} satisfies RestoredBackup;
});
