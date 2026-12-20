// The Library's ways to start (#787), and a comic file dropped on the Library (#726).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activePage, jsonFile } from '../../comicFile';
import { activate } from '../../keyboard';
import { LibraryPage } from '../pages/libraryPage';

When('I choose {string} from the ways to start', async ({ page }, item: string) => {
	await activate(page, new LibraryPage(page).wayToStart(item));
});

Then('the create page opens with its {string} tab chosen', async ({ page }, item: string) => {
	// A full comic is the composer's first tab, with no mode in the address.
	await expect(page).toHaveURL(/\/new(\?mode=(strip|written|kids))?$/);
	const modes = page.getByRole('tablist', { name: m.composerMode() });
	await expect(modes.getByRole('tab', { name: item, exact: true })).toHaveAttribute(
		'aria-selected',
		'true',
	);
});

// A drag has no keyboard path: the file is dropped as a browser hands it over.
When('I drop that file on my library', async ({ page, ctx }) => {
	const target = activePage(page, ctx);
	const library = new LibraryPage(target);
	if (new URL(target.url()).pathname !== '/') {
		await library.goto();
	}
	const { name, mimeType, buffer } = jsonFile(ctx.exported!.json, ctx.exported!.name);
	const files = await target.evaluateHandle(
		({ name, mimeType, text }) => {
			const transfer = new DataTransfer();
			transfer.items.add(new File([text], name, { type: mimeType }));
			return transfer;
		},
		{ name, mimeType, text: buffer.toString() },
	);
	const shelf = library.heading.locator('xpath=ancestor::main[1]');
	await shelf.dispatchEvent('dragenter', { dataTransfer: files });
	await shelf.dispatchEvent('dragover', { dataTransfer: files });
	await shelf.dispatchEvent('drop', { dataTransfer: files });
});
