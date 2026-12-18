// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { Ids } from '#lib/client/ids.ts';
import type { Comic } from '#lib/types/comic.ts';
import { EmbeddedComic } from './embedded-comic';

const variant = (src: string) => ({ src, width: 512, height: 768 });

/** The app's own files: one bundled picture, the rest not there. */
const bundled = HttpClient.make((request) =>
	Effect.succeed(
		HttpClientResponse.fromWeb(
			request,
			request.url.endsWith('/examples/cover.webp')
				? new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/webp' } })
				: new Response(null, { status: 404 }),
		),
	),
);

const layer = EmbeddedComic.layer.pipe(
	Layer.provideMerge(
		AssetStore.layerMemory.pipe(
			Layer.provide(Layer.succeed(Ids, Ids.of({ next: Effect.succeed('stored.webp') }))),
		),
	),
	Layer.provide(Layer.succeed(HttpClient.HttpClient, bundled)),
);

const comic = (fields: Partial<Comic>): Comic =>
	({ id: 'c', title: 'T', style: 'manga', panels: [], characters: [], ...fields }) as Comic;

describe('EmbeddedComic', () => {
	it.effect('REQ-88-2: puts stored and bundled pictures in the comic as data URLs', () =>
		Effect.gen(function* () {
			const assets = yield* AssetStore;
			const name = yield* assets.put(new Blob([new Uint8Array([9])], { type: 'image/webp' }));
			const embedded = yield* (yield* EmbeddedComic).embed(
				comic({
					cover: { alt: 'Cover', portrait: variant('/examples/cover.webp') },
					panels: [
						{
							id: 'p1',
							editorialTitle: '',
							visualDescription: '',
							captions: [],
							dialogue: [],
							image: { alt: 'Panel', portrait: variant(name), landscape: variant(name) },
						},
					],
				}),
			);
			assert.strictEqual(embedded.cover?.portrait?.src, 'data:image/webp;base64,AQID');
			assert.strictEqual(embedded.panels[0]?.image?.portrait?.src, 'data:image/webp;base64,CQ==');
			assert.strictEqual(embedded.panels[0]?.image?.landscape?.src, 'data:image/webp;base64,CQ==');
		}).pipe(Effect.provide(layer)),
	);

	it.effect(
		'REQ-88-4: leaves out a picture whose files are lost, and keeps a variant that is there',
		() =>
			Effect.gen(function* () {
				const assets = yield* AssetStore;
				const name = yield* assets.put(new Blob([new Uint8Array([9])], { type: 'image/webp' }));
				const embedded = yield* (yield* EmbeddedComic).embed(
					comic({
						cover: { alt: 'Cover', portrait: variant('lost.webp') },
						panels: [
							{
								id: 'p1',
								editorialTitle: '',
								visualDescription: '',
								captions: [],
								dialogue: [],
								image: { alt: 'Panel', portrait: variant('lost.webp'), landscape: variant(name) },
							},
						],
					}),
				);
				assert.isUndefined(embedded.cover);
				assert.isUndefined(embedded.panels[0]?.image?.portrait);
				assert.strictEqual(
					embedded.panels[0]?.image?.landscape?.src,
					'data:image/webp;base64,CQ==',
				);
			}).pipe(Effect.provide(layer)),
	);
});
