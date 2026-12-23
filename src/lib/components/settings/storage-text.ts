// What Settings says about the storage used (#1031).
import type { StorageUse } from '#lib/features/comics/client/storage-use.ts';
import { m } from '#lib/paraglide/messages.js';
import { getLocale } from '#lib/paraglide/runtime.js';

const MB = 1_000_000;
const GB = 1000 * MB;

/** In whole megabytes, or gigabytes with one decimal, as phones and computers show sizes. */
function sizeText(bytes: number): string {
	const [value, unit] =
		Math.round(bytes / MB) < 1000 ? [bytes / MB, 'megabyte'] : [bytes / GB, 'gigabyte'];
	return new Intl.NumberFormat(getLocale(), {
		style: 'unit',
		unit,
		maximumFractionDigits: unit === 'gigabyte' && value < 100 ? 1 : 0,
	}).format(value);
}

/** The total, with what the browser allows when it says. */
export function storageText({ used, allowed }: StorageUse): string {
	if (used === 0) {
		return m.storageEmpty();
	}
	const size = used < MB ? m.storageUnderOne({ size: sizeText(MB) }) : sizeText(used);
	return allowed === null
		? m.storageUsed({ size })
		: m.storageUsedOf({ size, allowed: sizeText(allowed) });
}
