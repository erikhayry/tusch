import { expect, type Locator, type Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { m } from '#lib/paraglide/messages.js';
import { activate } from '../../keyboard';

type Message = (inputs: object, options: { locale: Locale }) => string;

/** A comic's workspace, found by its regions' names in the language it is shown in. */
export class WorkspacePage {
	readonly title: Locator;
	readonly storyboard: Locator;
	/** The storyboard's panel slots, in reading order. */
	readonly panels: Locator;
	readonly cover: Locator;
	/** The storyboard's cast strip. */
	readonly characters: Locator;
	readonly stage: Locator;
	readonly inspector: Locator;
	readonly editTitle: Locator;
	readonly titleField: Locator;
	readonly read: Locator;
	readonly previous: Locator;
	readonly next: Locator;

	constructor(
		readonly page: Page,
		readonly locale: Locale = 'en',
	) {
		const t = (message: Message, inputs: object = {}) => message(inputs, { locale });
		this.title = page.getByRole('heading', { level: 1 });
		this.storyboard = page.getByRole('navigation', { name: t(m.storyboard) });
		const panelName = m.panelNumber({ number: 0 }, { locale }).replace('0', '\\d+');
		this.panels = this.storyboard.getByRole('link', { name: new RegExp(`^${panelName}$`) });
		this.cover = this.storyboard.getByRole('link', { name: t(m.cover), exact: true });
		this.characters = this.storyboard
			.getByRole('list', { name: t(m.inspectorCast) })
			.getByRole('link');
		this.stage = page.getByRole('main').getByRole('region').first();
		this.inspector = page.getByRole('region', { name: t(m.inspector) });
		this.editTitle = page.getByRole('button', { name: t(m.editTitle), exact: true });
		this.titleField = page.getByLabel(t(m.titleLabel), { exact: true });
		this.read = page.getByRole('main').getByRole('link', { name: t(m.read), exact: true });
		this.previous = page.getByRole('link', { name: t(m.previousPanel), exact: true });
		this.next = page.getByRole('link', { name: t(m.nextPanel), exact: true });
	}

	/** Edits the title in place and saves it with Enter (REQ-398). */
	async rename(title: string) {
		await activate(this.page, this.editTitle);
		await expect(this.titleField).toBeFocused();
		await this.page.keyboard.press('ControlOrMeta+A');
		await this.page.keyboard.press('Backspace');
		if (title !== '') {
			await this.page.keyboard.insertText(title);
		}
		await this.page.keyboard.press('Enter');
	}

	/** Opens a slot of the storyboard by keyboard. */
	async open(slot: Locator) {
		await activate(this.page, slot);
	}
}
