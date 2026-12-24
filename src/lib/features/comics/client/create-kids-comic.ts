// Starting a kids comic: no AI and no key, one domain command and one write
// (docs/v2/ux-proposal.md, "Starting a kids comic"; docs/rules/forms.md).
import { Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { Ids } from '#lib/client/ids.ts';
import {
	type KidsComicInput,
	KidsComicInputSchema,
} from '#lib/features/comics/contracts/kids-comic.ts';
import { addComic } from './comic-commands';
import { type ComicRepository } from './comic-repository';
import { ComicsTag } from './list-comics';

/**
 * Makes a portrait kids comic with the child's characters and one empty panel, in one write,
 * and answers with both ids.
 */
export const createKidsComic = Effect.fn('createKidsComic')(function* (input: KidsComicInput) {
	const ids = yield* Ids;
	const comicId = yield* ids.next;
	const panelId = yield* ids.next;
	const characters = yield* Effect.forEach(input.characters, ({ name, look }) =>
		Effect.map(ids.next, (id) => ({ id, name, look, images: [] })),
	);
	yield* addComic({
		id: comicId,
		title: input.title,
		style: input.style,
		imageFormat: 'portrait',
		written: true,
		kids: true,
		// The child writes the first panel's scene on the panel screen.
		panels: [
			{ id: panelId, editorialTitle: '', visualDescription: '', captions: [], dialogue: [] },
		],
		characters,
	});
	return { comicId, panelId };
});

/** The comic couldn't be kept: this browser refused the write. */
export class CreateKidsComicFailure extends Schema.TaggedError<CreateKidsComicFailure>()(
	'CreateKidsComicFailure',
	{},
) {}

/** Starts a kids comic, and answers once the library has it: Start writing opens its panel. */
export class CreateKidsComic extends Command.Service<CreateKidsComic>()(
	'tusch/comics/CreateKidsComic',
	{
		args: { input: KidsComicInputSchema },
		success: Schema.Struct({ comicId: Schema.String, panelId: Schema.String }),
		error: CreateKidsComicFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			// The library and the id maker come from the root, captured once.
			const services = yield* Effect.context<ComicRepository | Ids>();
			return ({ input }) =>
				createKidsComic(input).pipe(
					Effect.mapError(() => new CreateKidsComicFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
