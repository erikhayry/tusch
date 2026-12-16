import { Schema } from 'effect';
import { Head } from 'effect/ui';
import { Html } from 'effect/ui/html';

/**
 * A screen that is only its title for now: the composer, Settings, the workspace, page
 * mode and the Reader each get their content in their own issue (#627 builds the
 * addresses). Each calls this in its own module, so the lazy ones stay in their chunks.
 */
export const placeholder = <const Name extends string>(name: Name) =>
	Html.component({
		name,
		props: Schema.Struct({ title: Schema.String }),
		model: Schema.Struct({}),
		message: Schema.Never,
	}).make({
		init: () => ({}),
		update: ($) => $.model,
		head: ($) => [Head.title($.props.title)],
		view: (h) => h.h1(h.props.title),
	});
