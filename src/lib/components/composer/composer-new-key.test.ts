// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { KeyValueStore } from 'effect/persistence';
import { Component, Router } from 'effect/ui';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { TestHost } from 'effect/ui/testing';
import { AssetStore } from '#lib/client/assets/asset-store.ts';
import { ImageCrop } from '#lib/client/crop.ts';
import { Ids } from '#lib/client/ids.ts';
import { ComicPersistence } from '#lib/features/comics/client/comic-persistence.ts';
import { ComicRepository } from '#lib/features/comics/client/comic-repository.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { PreferencesLive, PreferencesNoDeps } from '../preferences/preferences';
import { Composer } from './composer';

const REJECTED = {
	status: 401,
	body: { _tag: 'ProviderAuthError', code: 'provider_auth', message: 'no' },
};

/** A key is saved, with no models, and the provider refuses it, for a style and for a comic. */
const ANSWERS: Record<string, { status: number; body: unknown }> = {
	'GET /api/settings/status': {
		status: 200,
		body: { hasKey: true, provider: 'openai', textModel: null, imageModel: null },
	},
	'POST /api/comics/style': REJECTED,
	'POST /api/comics': REJECTED,
	'POST /api/settings/key': { status: 200, body: { modelsSaved: false } },
	'GET /api/settings/models': { status: 200, body: { text: ['writer'], image: ['artist'] } },
};

const server = HttpClient.make((request, url) => {
	const answer = ANSWERS[`${request.method} ${url.pathname}`];
	return Effect.succeed(
		HttpClientResponse.fromWeb(
			request,
			Response.json(answer?.body ?? {}, { status: answer?.status ?? 404 }),
		),
	);
});

const Hosted = Composer.pipe(
	Component.provide([
		{
			provider: PreferencesNoDeps,
			props: () => ({
				locale: 'en' as const,
				theme: 'system' as const,
				provider: 'openai' as const,
				ai: true,
			}),
		},
	]),
	Component.provide(PreferencesLive),
);

const platform = Layer.mergeAll(
	TestHost.layer(),
	Router.memory({ routes: AppRoute, initial: '/new' }),
	ComicRepository.layer.pipe(Layer.provide(ComicPersistence.layer)),
	AssetStore.layerMemory,
	ImageCrop.layer,
).pipe(
	Layer.provideMerge(Ids.layer),
	Layer.provideMerge(KeyValueStore.layerMemory),
	Layer.provideMerge(Layer.succeed(HttpClient.HttpClient, server)),
);

const button = (name: string | RegExp) => HtmlLocator.role('button', { name });

const newComic = HtmlPlay.make(Hosted, {
	title: 'New comic',
	mode: 'full',
	episodeOf: null,
	picking: false,
	choices: [],
	returnTo: { _tag: 'Library', params: {}, search: {} },
});

/** What the user typed, and what they press to make the AI fail. */
const FAILURES = [
	{
		name: "a custom style's failure",
		field: HtmlLocator.label(m.describeYourStyle()),
		typed: 'Soft watercolour with thick outlines',
		card: HtmlLocator.role('radio', { name: new RegExp(m.styleCustomName()) }),
		start: button(new RegExp(m.generateStyle())),
	},
	{
		name: "the comic's failure",
		field: HtmlLocator.label(m.source()),
		typed: 'https://example.com/article',
		card: null,
		start: button(new RegExp(m.createComicSubmit())),
	},
];

// Choosing models in Settings would close New comic, and with it what the user typed (#1056).
describe('A new key in New comic with no models chosen (REQ-1056-6)', () => {
	for (const { name, field, typed, card, start } of FAILURES) {
		it.effect(`asks for the models over New comic, which keeps what was typed: ${name}`, () =>
			Effect.gen(function* () {
				const play = yield* newComic;
				if (card !== null) {
					yield* play.click(card);
				}
				yield* play.type(field, typed);
				yield* play.click(start);
				const key = m.newKeyLabel({ provider: m.providerOpenAi() });
				yield* play.type(HtmlLocator.label(key), 'sk-new');
				yield* play.click(button(m.saveKeyAndRetry()));
				yield* play.expect(HtmlLocator.role('dialog', { name: m.modelsDialogTitle() })).toExist();
				yield* play.expect(HtmlLocator.role('link', { name: m.settings() })).toBeAbsent();
				yield* play.expect(field).toHaveValue(typed);
			}).pipe(Effect.scoped, Effect.provide(platform)),
		);
	}
});
