import { browser } from '$app/env';
import { ComicSchema, type Comic } from '#lib/types/index.ts';
import { StoredComicSchema } from '#lib/types/comic-pages.ts';
import { ComicEntriesSchema, STORAGE } from '#lib/utils/db/dbTypes.ts';
import z from 'zod';

/** Version 2 stores each page's slots and side (REQ-593); version 1 is read through `StoredComicSchema`. */
export const COMIC_SNAPSHOT_VERSION = 2;
const INVALID_SNAPSHOT_KEY = `${STORAGE.COMICS}_invalid`;

export const ComicSnapshotSchema = z.object({
	version: z.literal(COMIC_SNAPSHOT_VERSION),
	comics: z.array(ComicSchema),
});
export type ComicSnapshot = z.infer<typeof ComicSnapshotSchema>;

const LegacySnapshotSchema = z.object({
	version: z.literal(1),
	comics: z.array(StoredComicSchema),
});

export type ComicSnapshotRead =
	| { status: 'missing' }
	/** `upgraded`: saved in an older format, so the caller writes it again in the current one. */
	| { status: 'loaded'; comics: Comic[]; upgraded: boolean }
	| { status: 'invalid'; reason: string; raw: string };

export interface ComicSnapshotStorage {
	read(): string | null;
	write(serialized: string): void;
	preserveInvalid(raw: string): void;
}

export function readComicSnapshot(raw: string | null): ComicSnapshotRead {
	if (raw === null) {
		return { status: 'missing' };
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { status: 'invalid', reason: 'corrupt JSON', raw };
	}

	// Legacy format before versioning: an array of [id, comic] tuples.
	if (Array.isArray(parsed)) {
		const legacy = ComicEntriesSchema.safeParse(parsed);
		if (!legacy.success) {
			return { status: 'invalid', reason: 'invalid legacy comics', raw };
		}

		return { status: 'loaded', comics: legacy.data.map(([, comic]) => comic), upgraded: true };
	}

	const version =
		typeof parsed === 'object' && parsed !== null && 'version' in parsed
			? parsed.version
			: undefined;
	if (version === 1) {
		const legacy = LegacySnapshotSchema.safeParse(parsed);
		if (!legacy.success) {
			return { status: 'invalid', reason: 'invalid comics', raw };
		}

		return { status: 'loaded', comics: legacy.data.comics, upgraded: true };
	}
	if (version !== COMIC_SNAPSHOT_VERSION) {
		return { status: 'invalid', reason: `unsupported version ${String(version)}`, raw };
	}

	const snapshot = ComicSnapshotSchema.safeParse(parsed);
	if (!snapshot.success) {
		return { status: 'invalid', reason: 'invalid comics', raw };
	}

	return { status: 'loaded', comics: snapshot.data.comics, upgraded: false };
}

export function serializeComicSnapshot(comics: Comic[]): string {
	const snapshot: ComicSnapshot = ComicSnapshotSchema.parse({
		version: COMIC_SNAPSHOT_VERSION,
		comics,
	});

	return JSON.stringify(snapshot);
}

// Storage is browser-only. On the server the store lives in memory and nothing is written.
export const localComicStorage: ComicSnapshotStorage = {
	read: () => (browser ? localStorage.getItem(STORAGE.COMICS) : null),
	write: (serialized) => {
		if (browser) {
			localStorage.setItem(STORAGE.COMICS, serialized);
		}
	},
	preserveInvalid: (raw) => {
		if (browser) {
			localStorage.setItem(INVALID_SNAPSHOT_KEY, raw);
		}
	},
};
