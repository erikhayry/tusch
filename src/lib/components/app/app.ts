import { Schema } from 'effect';
import { Component } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { ComicsLive } from '#lib/client/layers.ts';
import { Library } from '../library/library';

// The root, which holds the comics for the whole app. Routes and the shared shell come
// in #627; until then every address shows the Library.
export const App = Html.component({
	name: 'App',
	model: Schema.Struct({}),
	message: Schema.Never,
})
	.make({
		init: () => ({}),
		update: ($) => $.model,
		view: (h) => Library(h, {}),
	})
	.pipe(Component.provide(ComicsLive));
