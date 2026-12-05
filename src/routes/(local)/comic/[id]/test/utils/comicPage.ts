import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { getImageFromOpenAiResponse } from '#lib/utils/ai/ai.ts';
import type { Locator, Page } from '@playwright/test';
import { CREATE_COVER_IMAGE_RESPONSE } from '../../../../../../tests/mock/openAi/openAiResponse';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';

export class ComicPage {
	readonly page: Page;
	readonly comic: Comic;
	readonly heading: Locator;
	readonly link: Locator;
	readonly notFound: Locator;
	readonly listItems: Locator;
	readonly initialNumberOfListItems: number;
	readonly deletePanelButton: Locator;
	readonly initialCoverImage: Locator;
	readonly deleteCoverButton: Locator;
	readonly removeLandscapeCoverButton: Locator;
	readonly addCoverButton: Locator;
	readonly newCoverImage: Locator;

	constructor(page: Page, comic: Comic) {
		this.page = page;
		this.comic = comic;
		this.heading = page.getByRole('heading', { name: this.comic.title, level: 1, exact: true });
		this.link = page.getByRole('link', { name: this.comic.panels[0].editorialTitle });
		this.notFound = page.getByRole('heading', { name: '404' });
		this.listItems = page.locator('ul[aria-labelledby="panels"] > li');
		this.initialNumberOfListItems = this.comic.panels.length;
		this.deletePanelButton = page.getByRole('button', { name: m.deletePanel({ number: 3 }) });
		this.initialCoverImage = page.getByRole('img', { name: this.comic.cover?.alt });
		this.newCoverImage = page.getByRole('img', {
			name: getImageFromOpenAiResponse(CREATE_COVER_IMAGE_RESPONSE).alt,
		});
		this.deleteCoverButton = page.getByRole('button', { name: m.deleteCover() });
		this.removeLandscapeCoverButton = page.getByRole('button', {
			name: m.removeLandscapeCover(),
			exact: true,
		});
		this.addCoverButton = page.getByRole('button', { name: m.addCover() });
	}

	async goto() {
		await gotoHydrated(this.page, `/comic/${this.comic.id}`);

		return this;
	}

	async gotoUnknownComic() {
		await gotoHydrated(this.page, `/comic/XXX`);

		return this;
	}
}
