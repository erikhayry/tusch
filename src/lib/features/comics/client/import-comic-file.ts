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
import type { ComicRepository } from './comic-repository';
import { ComicsTag } from './list-comics';
import { importComic } from './workflows/import-comic';

/** Imports the file as a new comic; answers with its id once the library has it. */
export class ImportComic extends Command.Service<ImportComic>()('tusch/comics/ImportComic', {
	// A `File` isn't data to log or keep: `instanceOf`, never `Schema.File`.
	args: { file: Schema.instanceOf(File) },
	success: ImportedComicSchema,
	error: ImportComicFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library, its files and the id maker come from the root, captured once.
			const services = yield* Effect.context<AssetStore | ComicRepository | Ids>();
			return ({ file }) =>
				HtmlFiles.readAsText(file).pipe(
					Effect.mapError(() => new ImportComicFailure({ reason: 'notComicFile' })),
					Effect.flatMap(importComic),
					Effect.provideContext(services),
				);
		}),
	);
}
