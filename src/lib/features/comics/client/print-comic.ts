// Printing the comic, or saving it as a PDF, through the browser's own dialog (REQ-89).
import { Effect } from 'effect';
import { Command } from 'effect/ui';

/** Opens the browser's print dialog on the page shown: the Reader prints its comic. */
export class PrintComic extends Command.Service<PrintComic>()('tusch/comics/PrintComic', {
	args: {},
}) {
	static readonly layer = this.toLayer(Effect.succeed(() => Effect.sync(() => window.print())));
}
