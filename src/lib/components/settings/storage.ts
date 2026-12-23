import { Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Component } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { GetStorageUse } from '#lib/features/comics/client/storage-use.ts';
import { m } from '#lib/paraglide/messages.js';
import { PreferencesNoDeps } from '../preferences/preferences';
import styles from './settings.module.css';
import { storageText } from './storage-text';

/** "Storage" in Settings (#1031): how much the comics take in this browser. */
export const StorageNoDeps = Html.component({
	name: 'Storage',
	model: Schema.Struct({}),
	message: Schema.Never,
	queries: { use: { query: GetStorageUse, args: () => ({}) } },
	// Only so a language switch redraws it (REQ-294-3).
	reads: { preferences: PreferencesNoDeps },
}).make({
	init: () => ({}),
	update: ($) => $.model,
	view: (h) =>
		h.p.class(styles.hint).children(
			AsyncResult.match(h.queries.use, {
				onInitial: () => m.storageCounting(),
				onFailure: () => m.storageUnknown(),
				onSuccess: ({ value }) => storageText(value),
			}),
		),
});

export const Storage = StorageNoDeps.pipe(Component.provide(GetStorageUse.layer));
