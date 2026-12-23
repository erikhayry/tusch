import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { BackUpLibrary } from '#lib/features/comics/client/back-up-library.ts';
import { ListComics } from '#lib/features/comics/client/list-comics.ts';
import { m } from '#lib/paraglide/messages.js';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './settings.module.css';
import kit from '../kit/controls.module.css';

export const BackupMessage = UiSchema.TaggedEnum({
	PressedBackUp: {},
	BackedUp: {},
	Failed: {},
});

/**
 * "Backup" in Settings (#290): every comic in one file, for the user to keep where they like.
 * The Library's Import brings it back. The App provides the comics.
 */
export const BackupNoDeps = Html.component({
	name: 'Backup',
	model: Schema.Struct({
		/** The file is being made, so another press does nothing (REQ-032). */
		running: Schema.Boolean,
		failed: Schema.Boolean,
	}),
	message: BackupMessage,
	queries: { comics: { query: ListComics, args: () => ({}) } },
	// Only so a language switch redraws it (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({ running: false, failed: false }),
	update: {
		PressedBackUp: ($) => {
			const { comics } = $.queries;
			if ($.model.running || !AsyncResult.isSuccess(comics) || comics.value.length === 0) {
				return $.model;
			}
			return $.evolve({ running: true, failed: false }).run(
				BackUpLibrary.make({}).pipe(
					Command.match({
						onSuccess: () => BackupMessage.BackedUp(),
						onFailure: () => BackupMessage.Failed(),
					}),
				),
			);
		},
		BackedUp: ($) => $.evolve({ running: false }),
		Failed: ($) => $.evolve({ running: false, failed: true }),
	},
	view: (h, { running, failed }) => {
		const { comics } = h.queries;
		const empty = AsyncResult.isSuccess(comics) && comics.value.length === 0;
		return h.div.class(styles.form).children(
			h.p
				.class(styles.hint)
				.attr('id', 'settings-backup-hint')
				.children(empty ? m.backUpLibraryEmpty() : m.backUpLibraryHint()),
			h.div.class(styles.action).children(
				// Dimmed, yet it can be focused, so the reason is read (as Create comic is).
				h.button
					.class(kit.button)
					.attrs({
						type: 'button',
						'aria-describedby': 'settings-backup-hint',
						'aria-disabled': empty || running ? 'true' : undefined,
					})
					.on('click', BackupMessage.PressedBackUp())
					.children(m.backUpLibrary()),
				h.p
					.class(styles.hint)
					.attr('role', 'status')
					.children(running ? m.backingUpLibrary() : ''),
			),
			failed
				? h.p.class(styles.error).attr('role', 'alert').children(m.libraryNotBackedUp())
				: null,
		);
	},
});

export const Backup = BackupNoDeps.pipe(Component.provide(BackUpLibrary.layer));
