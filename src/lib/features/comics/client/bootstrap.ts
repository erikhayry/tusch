import { isUnchangedBundledExample } from './bundled-examples';
import {
	localComicStorage,
	readComicSnapshot,
	serializeComicSnapshot,
	type ComicSnapshotStorage,
} from './comic-persistence';
import { comicStore, type ComicStoreState } from './comic-store.svelte';

export interface ComicBootstrapDeps {
	store: ComicStoreState;
	storage: ComicSnapshotStorage;
}

export function initializeComics({ store, storage }: ComicBootstrapDeps) {
	const snapshot = readComicSnapshot(storage.read());

	if (snapshot.status === 'invalid') {
		console.error(
			`Stored comics are invalid (${snapshot.reason}); keeping a copy and starting with an empty library`,
		);
		storage.preserveInvalid(snapshot.raw);
	}

	const stored = snapshot.status === 'loaded' ? snapshot.comics : [];
	const upgraded = snapshot.status === 'loaded' && snapshot.upgraded;
	// Visitors from before #326 have the bundled examples stored. An example they didn't
	// change is removed; one they edited is an ordinary comic from here on.
	const comics = stored.filter((comic) => !isUnchangedBundledExample(comic));
	store.replace(comics);

	// Save only when something changed: a fresh visit stores nothing until the user
	// makes a comic. Corrupt data is overwritten here, after its copy was kept aside, and
	// an older format is saved again in the current one.
	if (snapshot.status === 'invalid' || comics.length !== stored.length || upgraded) {
		try {
			storage.write(serializeComicSnapshot(comics));
		} catch (error) {
			console.error('Failed to save the comic library', error);
		}
	}
}

let bootstrapped = false;

export function bootstrapComics(): void {
	if (bootstrapped) {
		return;
	}
	bootstrapped = true;

	initializeComics({ store: comicStore, storage: localComicStorage });
}
