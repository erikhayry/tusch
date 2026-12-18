import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';

/** The Library, found by its controls' names. */
export class LibraryPage {
	readonly heading: Locator;
	readonly emptyMessage: Locator;
	readonly tiles: Locator;
	readonly newComic: Locator;
	readonly dialog: Locator;

	constructor(readonly page: Page) {
		this.heading = page.getByRole('heading', { level: 1, name: m.yourComics() });
		this.emptyMessage = page.getByRole('main').getByText(m.emptyLibrary(), { exact: true });
		this.tiles = page.getByRole('main').getByRole('list').first().getByRole('listitem');
		this.newComic = page.getByRole('main').getByRole('link', { name: m.newComic(), exact: true });
		this.dialog = page.getByRole('alertdialog');
	}

	async goto() {
		await gotoHydrated(this.page, '/');
	}

	/** The tile whose heading is `title`. */
	tile(title: string) {
		return this.tiles.filter({
			has: this.page.getByRole('heading', { level: 2, name: title, exact: true }),
		});
	}

	read(title: string) {
		return this.page.getByRole('link', { name: m.readComic({ title }), exact: true });
	}

	edit(title: string) {
		return this.page.getByRole('link', { name: m.editComic({ title }), exact: true });
	}

	menuButton(title: string) {
		return this.page.getByRole('button', { name: m.moreForComic({ title }), exact: true });
	}

	/** A tile's menu button: the only button on a tile. */
	menuButtonOf(tile: Locator) {
		return tile.getByRole('button');
	}

	/** Opens the tile's menu by keyboard and picks Delete, which opens the dialog. */
	async chooseDelete(tile: Locator) {
		await activate(this.page, this.menuButtonOf(tile));
		const item = this.page.getByRole('menuitem', { name: m.deleteAction(), exact: true });
		await expect(item).toBeVisible();
		for (let step = 0; step < 3 && (await item.getAttribute('data-highlighted')) === null; step++) {
			await this.page.keyboard.press('ArrowDown');
		}
		await this.page.keyboard.press('Enter');
		await expect(this.dialog).toBeVisible();
	}

	/** Deletes the tile's comic, confirming in the dialog. */
	async delete(tile: Locator) {
		const before = await this.tiles.count();
		await this.chooseDelete(tile);
		await activate(this.page, this.dialog.getByRole('button', { name: m.deleteComicConfirm() }));
		await expect(this.dialog).toHaveCount(0);
		await expect(this.tiles).toHaveCount(before - 1);
	}
}
