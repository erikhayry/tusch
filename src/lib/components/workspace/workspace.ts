import { Schema } from 'effect';
import { Head } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { m } from '#lib/paraglide/messages.js';
import { ComicSchema } from '#lib/types/comic.ts';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './workspace.module.css';

/**
 * The comic's workspace, for now its title, its characters and its panels, so a comic made in the composer
 * opens somewhere. The workspace issue (#637) replaces it with the stage and inspector.
 */
export const Workspace = Html.component({
	name: 'Workspace',
	props: Schema.Struct({ title: Schema.String, comic: ComicSchema }),
	model: Schema.Struct({}),
	message: Schema.Never,
	// Read only so a language switch redraws it in the new language (REQ-444-2).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({}),
	update: ($) => $.model,
	head: ($) => [Head.title($.props.title)],
	view: (h) =>
		h.div
			.class(styles.root)
			.children(
				h.h1.class(styles.title).children(h.props.title),
				h.section
					.attr('aria-labelledby', 'workspace-characters')
					.children(
						h.h2
							.class(styles.heading)
							.attr('id', 'workspace-characters')
							.children(m.workspaceCharacters()),
						h.ul
							.class(styles.list)
							.children(
								h.props.comic.characters.map((character) =>
									h.li.key(character.id).children(character.name),
								),
							),
					),
				h.section
					.attr('aria-labelledby', 'workspace-panels')
					.children(
						h.h2.class(styles.heading).attr('id', 'workspace-panels').children(m.workspacePanels()),
						h.ol
							.class(styles.list)
							.children(
								h.props.comic.panels.map((panel, index) =>
									h.li
										.key(panel.id)
										.children(m.workspacePanel({ n: index + 1, title: panel.editorialTitle })),
								),
							),
					),
			),
});
