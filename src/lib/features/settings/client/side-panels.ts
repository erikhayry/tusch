import { Effect, Layer, Option, Schema } from 'effect';
import { KeyValueStore } from 'effect/persistence';
import { Command, Query } from 'effect/ui';
import { SIDE_PANELS_STORAGE_KEY, SidePanelsSchema } from '../contracts/side-panels';

const SidePanelsTag = Query.Tag('sidePanels');

/** Whether the editor's side panels are hidden. Unreadable storage reads as shown (#795). */
export class GetSidePanels extends Query.Service<GetSidePanels>()('tusch/settings/GetSidePanels', {
	success: SidePanelsSchema,
	staleTime: 'Infinity',
	tags: [SidePanelsTag],
}) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			const read = store.get(SIDE_PANELS_STORAGE_KEY).pipe(
				Effect.map((stored) =>
					Option.getOrElse(
						Schema.decodeUnknownOption(SidePanelsSchema)(stored),
						() => 'shown' as const,
					),
				),
				Effect.orElseSucceed(() => 'shown' as const),
			);
			return () => read;
		}),
	);
}

/**
 * Keeps the choice for the next visit. Blocked storage is no error: the choice still holds
 * on screen, since the editor shows it from its own state until the page closes.
 */
export class SaveSidePanels extends Command.Service<SaveSidePanels>()(
	'tusch/settings/SaveSidePanels',
	{
		args: { sidePanels: SidePanelsSchema },
		success: Schema.Void,
		invalidates: () => [SidePanelsTag],
	},
) {
	static readonly layer = this.toLayer(
		Effect.gen(function* () {
			const store = yield* KeyValueStore.KeyValueStore;
			return ({ sidePanels }) =>
				store.set(SIDE_PANELS_STORAGE_KEY, sidePanels).pipe(Effect.orElseSucceed(() => undefined));
		}),
	);
}

export const SidePanelsLive = Layer.mergeAll(GetSidePanels.layer, SaveSidePanels.layer);
