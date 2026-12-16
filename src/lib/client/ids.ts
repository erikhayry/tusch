import { Context, Effect, Layer } from 'effect';

/** New ids for files and entities, as a service so tests can make them predictable. */
export class Ids extends Context.Service<Ids, { readonly next: Effect.Effect<string> }>()(
	'tusch/client/Ids',
) {
	static readonly layer = Layer.succeed(
		Ids,
		Ids.of({ next: Effect.sync(() => crypto.randomUUID()) }),
	);
}
