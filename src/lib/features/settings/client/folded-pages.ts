import { Effect, Layer, Option, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { Command, Query } from 'effect/ui';
import { FOLDED_PAGES_STORAGE_KEY, FoldedPagesSchema } from '../contracts/folded-pages';

const FoldedPagesTag = Query.Tag('foldedPages');

type FoldedPages = typeof FoldedPagesSchema.Type;

/** Every comic's folded pages; storage that is blocked or doesn't decode reads as none folded. */
const readAll = Effect.gen(function* () {
	const store = KeyValueStore.toSchemaStore(yield* KeyValueStore.KeyValueStore, FoldedPagesSchema);
	return yield* store.get(FOLDED_PAGES_STORAGE_KEY).pipe(
		Effect.map(Option.getOrElse((): FoldedPages => ({}))),
		Effect.orElseSucceed((): FoldedPages => ({})),
	);
});

/** The pages of a comic folded shut in the Pages list: none until the user folds one (#892). */
export class GetFoldedPages extends Query.Service<GetFoldedPages>()(
	'tusch/settings/GetFoldedPages',
	{
		args: { comicId: Schema.String },
		success: Schema.Array(Schema.Int),
		staleTime: 'Infinity',
		tags: [FoldedPagesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			return ({ comicId }) =>
				readAll.pipe(
					Effect.map((all) => all[comicId] ?? []),
					Effect.provideService(KeyValueStore.KeyValueStore, store),
				);
		}),
	);
}

/**
 * Keeps a comic's folded pages for the next visit; a comic with none is left out. Blocked
 * storage is no error: the list still shows the fold from its own state until the page closes.
 */
export class SaveFoldedPages extends Command.Service<SaveFoldedPages>()(
	'tusch/settings/SaveFoldedPages',
	{
		args: { comicId: Schema.String, pages: Schema.Array(Schema.Int) },
		success: Schema.Void,
		invalidates: () => [FoldedPagesTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const kv = yield* KeyValueStore.KeyValueStore;
			const store = KeyValueStore.toSchemaStore(kv, FoldedPagesSchema);
			return ({ comicId, pages }) =>
				readAll.pipe(
					Effect.flatMap((all) => {
						const others = Object.fromEntries(Object.entries(all).filter(([id]) => id !== comicId));
						return store.set(
							FOLDED_PAGES_STORAGE_KEY,
							pages.length === 0 ? others : { ...others, [comicId]: pages },
						);
					}),
					Effect.provideService(KeyValueStore.KeyValueStore, kv),
					Effect.orElseSucceed(() => undefined),
				);
		}),
	);
}

export const FoldedPagesLive = Layer.mergeAll(GetFoldedPages.layer, SaveFoldedPages.layer);
