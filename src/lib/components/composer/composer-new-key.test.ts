// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Effect, Layer } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import { KeyValueStore } from 'effect/persistence';
import { Component, Router } from 'effect/ui';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { TestHost } from 'effect/ui/testing';
import { ComicsLive } from '#lib/client/layers.ts';
import { m } from '#lib/paraglide/messages.js';
import { AppRoute } from '#lib/routes.ts';
import { PreferencesLive, PreferencesNoDeps } from '../preferences/preferences';
import { Composer } from './composer';

const rejected = () =>
	Response.json(
		{ _tag: 'ProviderAuthError', code: 'provider_auth', message: 'no' },
		{ status: 401 },
	);

/** A key is saved, with no models, and the provider refuses it, for a style and for a comic. */
const ANSWERS: Record<string, () => Response> = {
	'GET /api/settings/status': () =>
		Response.json({ hasKey: true, provider: 'openai', textModel: null, imageModel: null }),
	'POST /api/comics/style': rejected,
	'POST /api/comics': rejected,
	'POST /api/settings/key': () => Response.json({ modelsSaved: false }),
	'GET /api/settings/models': () => Response.json({ text: ['writer'], image: ['artist'] }),
};

const server = HttpClient.make((request, url) => {
	const answer = ANSWERS[`${request.method} ${url.pathname}`];
	return Effect.succeed(
		HttpClientResponse.fromWeb(request, answer?.() ?? Response.json({}, { status: 404 })),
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
	Router.memory({ routes: AppRoute, url: '/new' }),
	ComicsLive,
).pipe(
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
				// Closing the dialog goes back to what was pressed: Generate style or Create comic.
				yield* play.click(button(m.later()));
				yield* play.expect(start).toBeFocused();
			}).pipe(Effect.scoped, Effect.provide(platform)),
		);
	}
});
