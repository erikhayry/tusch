// Downloading the comic as one HTML file to read anywhere (REQ-88).
import { Effect, Layer, Schema } from 'effect';
import { Command } from 'effect/ui';
import { HtmlFiles, HtmlServer } from 'effect/ui/html';
import { EmbeddedComic } from '#lib/features/comics/client/embedded-comic.ts';
import { fileNameOf } from '#lib/features/comics/client/file-name.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { ComicSchema } from '#lib/types/comic.ts';
import { ComicFile } from './comic-file';
import { comicDocument } from './comic-document';

/**
 * Puts the comic's pictures in it, draws it as the Reader does and saves the document.
 * The browser never says whether the file was saved, so nothing comes back.
 */
export class DownloadComic extends Command.Service<DownloadComic>()('tusch/reader/DownloadComic', {
	args: { title: Schema.String, comic: ComicSchema },
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const embedded = yield* EmbeddedComic;
			return ({ title, comic }) =>
				Effect.gen(function* () {
					const inFile = yield* embedded.embed(comic);
					const { html } = yield* HtmlServer.renderToHtml(ComicFile, { title, comic: inFile });
					const document = comicDocument({ lang: getLocale(), title, body: html });
					yield* HtmlFiles.download(
						new File([document], fileNameOf(title, 'html'), { type: 'text/html' }),
					);
				}).pipe(embedded.withFiles);
		}),
	).pipe(Layer.provide(EmbeddedComic.layer));
}
