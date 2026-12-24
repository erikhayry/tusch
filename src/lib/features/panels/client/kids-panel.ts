// The writing on a kids comic's panel screen (docs/v2/ux-proposal.md, "Writing a panel"):
// local only, each change one domain command and one write.
import { Duration, Effect, Schema } from 'effect';
import { Command } from 'effect/ui';
import { Ids } from '#lib/client/ids.ts';
import { addCastCharacter } from '#lib/features/comics/client/character-commands.ts';
import { type ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import {
	insertPanel,
	setPanelCast,
	setPanelScene,
} from '#lib/features/comics/client/panel-commands.ts';
import { ComicsTag } from '#lib/features/comics/client/list-comics.ts';
import { CharacterInputSchema } from '#lib/features/comics/contracts/written-comic.ts';

/** The change wasn't kept: the comic or its panel is gone, or this browser refused the write. */
export class KidsPanelFailure extends Schema.TaggedError<KidsPanelFailure>()(
	'KidsPanelFailure',
	{},
) {}

/** How long typing pauses before the scene is kept, so a word count follows without a write per key. */
export const SCENE_PAUSE = Duration.millis(600);

/**
 * Keeps the scene as typed. `pause` waits for typing to stop first; a newer save replaces one
 * still waiting (`switch`), so only the latest words are written.
 */
export class SaveKidsScene extends Command.Service<SaveKidsScene>()('tusch/panels/SaveKidsScene', {
	args: {
		comicId: Schema.String,
		panelId: Schema.String,
		scene: Schema.String,
		pause: Schema.Boolean,
	},
	error: KidsPanelFailure,
	invalidates: () => [ComicsTag],
	mode: 'switch',
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, panelId, scene, pause }) =>
				Effect.gen(function* () {
					if (pause) {
						yield* Effect.sleep(SCENE_PAUSE);
					}
					yield* setPanelScene(comicId, panelId, scene.trim());
				}).pipe(
					Effect.mapError(() => new KidsPanelFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}

/** Keeps who is in the panel. */
export class SetPanelCast extends Command.Service<SetPanelCast>()('tusch/panels/SetPanelCast', {
	args: {
		comicId: Schema.String,
		panelId: Schema.String,
		characterIds: Schema.Array(Schema.String),
	},
	error: KidsPanelFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository>();
			return ({ comicId, panelId, characterIds }) =>
				setPanelCast(comicId, panelId, characterIds).pipe(
					Effect.mapError(() => new KidsPanelFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}

/** Adds a character the child wrote, who is in the panel they made it on. */
export class AddKidsCharacter extends Command.Service<AddKidsCharacter>()(
	'tusch/panels/AddKidsCharacter',
	{
		args: { comicId: Schema.String, panelId: Schema.String, input: CharacterInputSchema },
		error: KidsPanelFailure,
		invalidates: () => [ComicsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | Ids>();
			return ({ comicId, panelId, input }) =>
				Effect.gen(function* () {
					const id = yield* (yield* Ids).next;
					yield* addCastCharacter(comicId, panelId, { id, ...input, images: [] });
				}).pipe(
					Effect.mapError(() => new KidsPanelFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}

/** Adds an empty panel at the end, for the child to write, and answers with its id. */
export class AddKidsPanel extends Command.Service<AddKidsPanel>()('tusch/panels/AddKidsPanel', {
	args: { comicId: Schema.String, index: Schema.Int },
	success: Schema.String,
	error: KidsPanelFailure,
	invalidates: () => [ComicsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const services = yield* Effect.context<ComicRepository | Ids>();
			return ({ comicId, index }) =>
				Effect.gen(function* () {
					const id = yield* (yield* Ids).next;
					yield* insertPanel(
						comicId,
						{ id, editorialTitle: '', visualDescription: '', captions: [], dialogue: [] },
						index,
					);
					return id;
				}).pipe(
					Effect.mapError(() => new KidsPanelFailure()),
					Effect.provideContext(services),
				);
		}),
	);
}
