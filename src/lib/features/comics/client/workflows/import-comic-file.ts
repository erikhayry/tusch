import { m } from '#lib/paraglide/messages.js';
import type {
	Comic,
	CharacterImage,
	ImageAsset,
	Panel,
	ResponsivePanelImage,
} from '#lib/types/index.ts';
import { base64ToBlob } from '#lib/utils/storage/utils/base64ToBlob.ts';
import {
	COMIC_EXPORT_FORMAT,
	COMIC_EXPORT_VERSION,
	ComicExportSchema,
} from '../../contracts/comicExport.ts';
import { ImportFailureCodes, type ImportFailureCode } from '../../contracts/importComic.ts';
import { CommandFailureCodes, type ComicCommands } from '../comic-commands';
import type { CleanupResult } from '#lib/client/assets/asset-store.ts';
import {
	runAssetWorkflow,
	type AssetWorkflowDeps,
	type Stage,
	type WorkflowFailure,
} from './asset-workflow';

export interface ImportComicDeps extends AssetWorkflowDeps {
	commands: Pick<ComicCommands, 'addComic'>;
	createId: () => string;
}

export type ImportFailure = {
	ok: false;
	code: ImportFailureCode | WorkflowFailure['code'];
	message: string;
	rollback?: CleanupResult;
};
export type ImportComicResult =
	{ ok: true; comicId: string; cleanup: CleanupResult } | ImportFailure;

const FAILURE_MESSAGES = {
	[ImportFailureCodes['not-comic-file']]: () => m.importNotComicFile(),
	[ImportFailureCodes['damaged-file']]: () => m.importDamagedFile(),
	[ImportFailureCodes['newer-version']]: () => m.importNewerVersion(),
} satisfies Record<ImportFailureCode, () => string>;

function refused(code: ImportFailureCode): ImportFailure {
	return { ok: false, code, message: FAILURE_MESSAGES[code]() };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Only `data:` URLs with base64 content are images the file can carry (the export writes them). */
function isReadableDataUrl(src: string): boolean {
	return /^data:[^,]*;base64,/.test(src) && base64Decodes(src);
}

function base64Decodes(src: string): boolean {
	try {
		base64ToBlob(src);
		return true;
	} catch {
		return false;
	}
}

/** Checks in the order the user can act on: the format, then the version, then the content. */
async function readComicFile(file: Blob): Promise<{ ok: true; comic: Comic } | ImportFailure> {
	let json: unknown;
	try {
		json = JSON.parse(await file.text());
	} catch {
		return refused(ImportFailureCodes['not-comic-file']);
	}
	if (!isRecord(json) || json.format !== COMIC_EXPORT_FORMAT) {
		return refused(ImportFailureCodes['not-comic-file']);
	}
	if (typeof json.version === 'number' && json.version > COMIC_EXPORT_VERSION) {
		return refused(ImportFailureCodes['newer-version']);
	}

	const parsed = ComicExportSchema.safeParse(json);
	if (!parsed.success) {
		return refused(ImportFailureCodes['damaged-file']);
	}
	return { ok: true, comic: parsed.data.comic };
}

type SourceMap = (src: string) => Promise<string>;

async function mapAsset<T extends ImageAsset>(map: SourceMap, asset: T): Promise<T> {
	return { ...asset, src: await map(asset.src) };
}

async function mapOptionalAsset<T extends ImageAsset>(
	map: SourceMap,
	asset: T | undefined,
): Promise<T | undefined> {
	return asset ? mapAsset(map, asset) : undefined;
}

async function mapImage(
	map: SourceMap,
	image: ResponsivePanelImage,
): Promise<ResponsivePanelImage> {
	return {
		...image,
		portrait: await mapOptionalAsset(map, image.portrait),
		landscape: await mapOptionalAsset(map, image.landscape),
	};
}

async function mapOptionalImage(
	map: SourceMap,
	image: ResponsivePanelImage | undefined,
): Promise<ResponsivePanelImage | undefined> {
	return image ? mapImage(map, image) : undefined;
}

async function mapCharacterImage(map: SourceMap, image: CharacterImage): Promise<CharacterImage> {
	const crops = async (current: Pick<CharacterImage, 'head' | 'full'>) => ({
		head: await mapAsset(map, current.head),
		full: await mapAsset(map, current.full),
	});
	return {
		...image,
		...(await crops(image)),
		previous: image.previous ? await crops(image.previous) : undefined,
	};
}

async function mapPanel(map: SourceMap, panel: Panel): Promise<Panel> {
	return {
		...panel,
		image: await mapOptionalImage(map, panel.image),
		previousImage: panel.previousImage
			? { ...panel.previousImage, image: await mapImage(map, panel.previousImage.image) }
			: undefined,
	};
}

/** Every image of the comic, with `map` applied to each file's `src`; the rest is kept as it is. */
async function mapComicImages(comic: Comic, map: SourceMap): Promise<Comic> {
	const cover = await mapOptionalImage(map, comic.cover);
	const previousCover = await mapOptionalImage(map, comic.previousCover);
	const panels = [];
	for (const panel of comic.panels) {
		panels.push(await mapPanel(map, panel));
	}
	const characters = [];
	for (const character of comic.characters) {
		const images = [];
		for (const image of character.images) {
			images.push(await mapCharacterImage(map, image));
		}
		characters.push({ ...character, images });
	}
	return { ...comic, cover, previousCover, panels, characters };
}

/**
 * Gives every panel a new id and points its character images and its pages at the new ids.
 * Other ids (characters, crops) stay: they only have to be unique within the comic.
 */
function withNewPanelIds(comic: Comic, createId: () => string): Comic {
	const panelIds = new Map(comic.panels.map((panel) => [panel.id, createId()]));
	const renewed = (panelId: string) => panelIds.get(panelId) ?? panelId;

	return {
		...comic,
		panels: comic.panels.map((panel) => ({ ...panel, id: renewed(panel.id) })),
		pages: comic.pages?.map((page) => ({
			...page,
			slots: page.slots.map((slot) => (slot === null ? null : renewed(slot))),
			side: page.side.map(renewed),
		})),
		characters: comic.characters.map((character) => ({
			...character,
			images: character.images.map((image) => ({ ...image, panelId: renewed(image.panelId) })),
		})),
	};
}

function isQuotaExceeded(error: unknown): boolean {
	return (
		typeof error === 'object' &&
		error !== null &&
		'name' in error &&
		error.name === 'QuotaExceededError'
	);
}

/**
 * Adds the comic in a file as a new copy: a new comic id and new stored images, so
 * deleting either copy never removes the other's files. Nothing is saved when the file is refused.
 */
export async function importComicFile(
	deps: ImportComicDeps,
	file: Blob,
): Promise<ImportComicResult> {
	const read = await readComicFile(file);
	if (!read.ok) {
		return read;
	}

	const sources: string[] = [];
	await mapComicImages(read.comic, async (src) => {
		sources.push(src);
		return src;
	});
	if (!sources.every(isReadableDataUrl)) {
		return refused(ImportFailureCodes['damaged-file']);
	}

	const comicId = deps.createId();
	const result = await runAssetWorkflow(deps, async (stage: Stage) => {
		let staged: Comic;
		try {
			staged = await mapComicImages(read.comic, (src) => stage(base64ToBlob(src)));
		} catch (error) {
			if (isQuotaExceeded(error)) {
				return {
					ok: false,
					code: CommandFailureCodes['storage-failed'],
					message: m.importNoStorage(),
				};
			}
			throw error;
		}

		// An imported comic stands alone: the link to the group it came from is dropped (REQ-533).
		const copy = { ...withNewPanelIds(staged, deps.createId), id: comicId, groupId: undefined };
		return () => deps.commands.addComic(copy);
	});

	return result.ok ? { ...result, comicId } : result;
}
