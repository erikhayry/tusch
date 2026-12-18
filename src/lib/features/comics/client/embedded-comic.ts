// A comic whose pictures are in it: every image the Reader shows becomes a data URL, so the
// downloaded file needs no request (REQ-88-2). A file the browser lost is left out (REQ-88-4).
import { Context, Effect, Layer, Option, Struct } from 'effect';
import { Base64 } from 'effect/encoding';
import { HttpClient } from 'effect/http';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import type { Comic, Panel, ResponsivePanelImage } from '#lib/types/comic.ts';

type Variant = NonNullable<ResponsivePanelImage['portrait']>;

const dataUrl = (type: string, bytes: Uint8Array) =>
	`data:${type === '' ? 'image/webp' : type};base64,${Base64.encode(bytes)}`;

export class EmbeddedComic extends Context.Service<
	EmbeddedComic,
	{
		readonly embed: (comic: Comic) => Effect.Effect<Comic>;
		/** One image file as a data URL; none when the browser lost it (REQ-90-3). */
		readonly dataUrl: (src: string) => Effect.Effect<Option.Option<string>>;
		/** Gives `effect` the image files, so a view drawn off screen can read them. */
		readonly withFiles: <A, E, R>(
			effect: Effect.Effect<A, E, R>,
		) => Effect.Effect<A, E, Exclude<R, AssetStore>>;
	}
>()('tusch/comics/EmbeddedComic') {
	static readonly layer = Layer.effect(
		EmbeddedComic,
		Effect.gen(function* () {
			const assets = yield* AssetStore;
			const http = yield* HttpClient.HttpClient;

			/** A stored file from OPFS; a bundled one (a name starting with `/`) from the app. */
			/** A stored file from OPFS; a bundled one (a name starting with `/`) from the app. */
			const read = (src: string): Effect.Effect<string, unknown> =>
				src.startsWith('/')
					? Effect.gen(function* () {
							const response = yield* HttpClient.filterStatusOk(http).get(src);
							const buffer = yield* response.arrayBuffer;
							return dataUrl(response.headers['content-type'] ?? '', new Uint8Array(buffer));
						})
					: Effect.gen(function* () {
							const blob = yield* assets.read(src);
							const buffer = yield* Effect.tryPromise(() => blob.arrayBuffer());
							return dataUrl(blob.type, new Uint8Array(buffer));
						});

			const variant = (image: Variant | undefined): Effect.Effect<Option.Option<Variant>> =>
				image === undefined
					? Effect.succeedNone
					: read(image.src).pipe(
							Effect.map((src): Option.Option<Variant> => Option.some({ ...image, src })),
							Effect.orElseSucceed(() => Option.none<Variant>()),
						);

			/** The picture with its files in it; without the variants whose file is lost. */
			const picture = (image: ResponsivePanelImage | undefined) =>
				image === undefined
					? Effect.succeed(undefined)
					: Effect.map(
							Effect.all([variant(image.portrait), variant(image.landscape)], {
								concurrency: 'unbounded',
							}),
							([portrait, landscape]): ResponsivePanelImage | undefined =>
								Option.isNone(portrait) && Option.isNone(landscape)
									? undefined
									: {
											alt: image.alt,
											...(Option.isSome(portrait) ? { portrait: portrait.value } : {}),
											...(Option.isSome(landscape) ? { landscape: landscape.value } : {}),
										},
						);

			const withImage = <T extends { readonly image?: ResponsivePanelImage }>(
				item: T,
				image: ResponsivePanelImage | undefined,
			): T => {
				const rest = Struct.omit(item, ['image']);
				return (image === undefined ? rest : { ...rest, image }) as T;
			};

			return EmbeddedComic.of({
				dataUrl: (src) =>
					read(src).pipe(
						Effect.map(Option.some),
						Effect.orElseSucceed(() => Option.none<string>()),
					),
				withFiles: (effect) => Effect.provideService(effect, AssetStore, assets),
				embed: Effect.fn('EmbeddedComic.embed')(function* (comic: Comic): Effect.fn.Return<Comic> {
					const [cover, images] = yield* Effect.all(
						[
							picture(comic.cover),
							Effect.forEach(comic.panels, ({ image }) => picture(image), {
								concurrency: 'unbounded',
							}),
						],
						{ concurrency: 'unbounded' },
					);
					const panels = comic.panels.map((panel: Panel, index) => withImage(panel, images[index]));
					const rest = Struct.omit(comic, ['cover']);
					const embedded: Comic =
						cover === undefined ? { ...rest, panels } : { ...rest, cover, panels };
					return embedded;
				}),
			});
		}),
	);
}
