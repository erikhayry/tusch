import { Context, Effect, Layer } from 'effect';

/** New ids for the comics and panels the server makes; a service so tests can fix them. */
export class ServerIds extends Context.Service<
	ServerIds,
	{ readonly next: Effect.Effect<string> }
>()('tusch/server/Ids') {
	static readonly layer = Layer.succeed(
		ServerIds,
		ServerIds.of({ next: Effect.sync(() => crypto.randomUUID()) }),
	);
}
