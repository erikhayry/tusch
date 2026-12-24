// "Back up all comics" in Settings (#290): every comic with its images in one .json file, which
// the Library's Import reads. The user keeps it in Google Drive, iCloud Drive or any folder.
import { DateTime, Effect, Layer, Schema } from 'effect';
import { Command } from 'effect/ui';
import { HtmlFiles } from 'effect/ui/html';
import { BACKUP_END, backupHead } from '#lib/features/comics/contracts/library-backup.ts';
import type { Comic } from '#lib/types/comic.ts';
import { ComicRepository } from './comic-repository';
import { EmbeddedComic } from './embedded-comic';
import { comicData } from './export-comic';

/** The library couldn't be read, so there is no file. */
export class BackUpLibraryFailure extends Schema.TaggedError<BackUpLibraryFailure>()(
	'BackUpLibraryFailure',
	{},
) {}

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** Named by the day where the user is, so a folder of backups sorts by date. */
const backupName = (date: Date) =>
	`Tusch backup ${date.getFullYear()}-${twoDigits(date.getMonth() + 1)}-${twoDigits(date.getDate())}.json`;

/**
 * The backup of `comics`. One comic at a time, each handed to the browser as a Blob, so the
 * images of a large library are never all in memory as text.
 */
export const backupFile = Effect.fn('backupFile')(function* (
	comics: ReadonlyArray<Comic>,
	dataUrl: Parameters<typeof comicData>[1],
) {
	const lines = yield* Effect.forEach(comics, (comic, index) =>
		Effect.map(
			comicData(comic, dataUrl),
			(data) => new Blob([JSON.stringify(data), index === comics.length - 1 ? '\n' : ',\n']),
		),
	);
	return new File(
		[backupHead(comics.length), ...lines, BACKUP_END],
		backupName(yield* DateTime.nowAsDate),
		{ type: 'application/json' },
	);
});

export class BackUpLibrary extends Command.Service<BackUpLibrary>()('tusch/comics/BackUpLibrary', {
	args: {},
	error: BackUpLibraryFailure,
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const embedded = yield* EmbeddedComic;
			const repository = yield* ComicRepository;
			return () =>
				Effect.gen(function* () {
					const comics = yield* repository.all;
					yield* HtmlFiles.download(yield* backupFile(comics, embedded.dataUrl));
				}).pipe(Effect.mapError(() => new BackUpLibraryFailure()));
		}),
	).pipe(Layer.provide(EmbeddedComic.layer));
}
