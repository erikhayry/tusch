import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';

/** The Library, found by its controls' names. */
export class LibraryPage {
	readonly heading: Locator;
	readonly emptyMessage: Locator;
	readonly tiles: Locator;
	/** The Library's side panel, its banner in the header's place (#787). */
	readonly side: Locator;
	readonly dialog: Locator;

	constructor(readonly page: Page) {
		this.heading = page.getByRole('heading', { level: 1, name: m.yourComics() });
		this.emptyMessage = page.getByRole('main').getByText(m.emptyLibrary(), { exact: true });
		// The shelf: the first list after the ways to start, which are a list of their own (#787).
		this.tiles = page
			.getByRole('main')
			.getByRole('list')
			.and(page.locator(`:not([aria-label="${m.waysToStart()}"])`))
			.first()
			.getByRole('listitem');
		this.side = page.getByRole('banner');
		this.dialog = page.getByRole('alertdialog');
	}

	/** The side panel's Import, in the scenario's language (REQ-495-3). */
	importButton(locale: 'en' | 'sv-se' = 'en') {
		return this.side.getByRole('button', { name: m.importComic({}, { locale }), exact: true });
	}

	/** The side panel's filters, a radio group named "Show" (#788). */
	get filters() {
		return this.side.getByRole('radiogroup', { name: m.libraryFilters() });
	}

	/** A filter by its label; its name ends in its count. */
	filter(label: string) {
		const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		return this.filters.getByRole('radio', { name: new RegExp(`^${escaped} \\d+$`) });
	}

	/** A way to start a comic, a card above the comics, by its title. */
	wayToStart(title: string) {
		return this.page
			.getByRole('list', { name: m.waysToStart() })
			.getByRole('link', { name: new RegExp(`^${title} `) });
	}

	async goto() {
		await gotoHydrated(this.page, '/');
	}

	/** Every comic's Read link, in a single tile or an open series. */
	get readLinks() {
		return this.page
			.getByRole('main')
			.getByRole('link', { name: new RegExp(`^${m.readComic({ title: '' })}`) });
	}

	/** A series' stacked tile, by its first comic's title (REQ-533-1). */
	series(title: string) {
		return this.tiles.filter({ has: this.openSeriesButton(title) });
	}

	openSeriesButton(title: string) {
		return this.page.getByRole('button', { name: m.openSeriesOf({ title }), exact: true });
	}

	/** Every series on the shelf, by its Open series buttons. */
	get seriesButtons() {
		return this.page
			.getByRole('main')
			.getByRole('button', { name: new RegExp(`^${m.openSeriesOf({ title: '' })}`) });
	}

	/** Opens a series by keyboard, unless it is open, and returns its list of episodes. */
	async openSeries(title: string) {
		const button = this.openSeriesButton(title);
		if ((await button.getAttribute('aria-expanded')) !== 'true') {
			await activate(this.page, button);
		}
		await expect(button).toHaveAttribute('aria-expanded', 'true');
		return this.page.getByRole('list', { name: title, exact: true });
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
