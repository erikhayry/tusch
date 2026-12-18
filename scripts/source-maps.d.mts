// Types for scripts/source-maps.mjs, which runs in plain Node at build time.
export declare const uploadsSourceMaps: (env?: Record<string, string | undefined>) => boolean;

export declare function uploadSourceMaps(
	dirs: ReadonlyArray<string>,
	options?: {
		readonly env?: Record<string, string | undefined>;
		readonly run?: (...args: string[]) => Promise<unknown>;
	},
): Promise<'skipped' | 'uploaded' | 'failed'>;
