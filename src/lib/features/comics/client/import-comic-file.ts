// Import from the Library: a chosen or dropped comic file is read, then added as a copy
// (docs/v2/ux-proposal.md, "Import"). Each refusal comes back as its reason (REQ-493).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { HtmlFiles } from 'effect/ui/html';
import type { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { Ids } from '#lib/client/ids.ts';
import {
	ImportComicFailure,
	ImportedComicSchema,
} from '#lib/features/comics/contracts/comic-file.ts';
import {
	BACKUP_START,
	RestoredBackupSchema,
} from '#lib/features/comics/contracts/library-backup.ts';
import type { ComicRepository } from './comic-repository';
import { ComicsTag } from './list-comics';
import { importComic } from './workflows/import-comic';
import { restoreBackup } from './workflows/restore-backup';

const unreadable = () => new ImportComicFailure({ reason: 'notComicFile' });

/**
 * Imports the file as a new comic and answers with its id once the library has it, or adds the
 * comics of a backup and answers with how many (#290).
 */
export class ImportComic extends Command.Service<ImportComic>()('tusch/comics/ImportComic', {
	// A `File` isn't data to log or keep: `instanceOf`, never `Schema.File`.
	args: { file: Schema.instanceOf(File) },
	success: Schema.Union([ImportedComicSchema, RestoredBackupSchema]),
	error: ImportComicFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library, its files and the id maker come from the root, captured once.
			const services = yield* Effect.context<AssetStore | ComicRepository | Ids>();
			return ({ file }) =>
				Effect.gen(function* () {
					const start = yield* HtmlFiles.readAsText(file.slice(0, BACKUP_START.length)).pipe(
						Effect.mapError(unreadable),
					);
					return start === BACKUP_START
						? yield* restoreBackup(file)
						: yield* HtmlFiles.readAsText(file).pipe(
								Effect.mapError(unreadable),
								Effect.flatMap(importComic),
							);
				}).pipe(Effect.provideContext(services));
		}),
	);
}
