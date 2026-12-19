// A kids comic, started through the kids composer as a child would (#754).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { ComposerPage } from './composer/pages/composerPage';
import { activate, typeInto } from './keyboard';

/** The kids composer's form, found by its questions. */
export class KidsComposerPage {
	readonly composer: ComposerPage;
	readonly title: Locator;
	readonly styleGroup: Locator;
	readonly characters: Locator;
	readonly addCharacter: Locator;
	readonly startWriting: Locator;

	constructor(readonly page: Page) {
		this.composer = new ComposerPage(page);
		this.title = page.getByLabel(m.kidsTitleLabel(), { exact: true });
		this.styleGroup = page.getByRole('radiogroup', { name: m.kidsPickStyle() });
		this.characters = page.getByRole('region', { name: m.kidsCharacters() });
		this.addCharacter = page.getByRole('button', { name: m.kidsAddCharacter(), exact: true });
		this.startWriting = page.getByRole('button', { name: m.kidsStartWriting(), exact: true });
	}

	/** Opens the composer on its Kids comic tab. */
	async open() {
		await this.composer.goto();
		await this.composer.chooseMode('kids');
		await expect(this.title).toBeVisible();
	}

	/** A character's fields, by its number from 1. */
	character(number: number) {
		const group = this.page.getByRole('group', { name: m.kidsCharacterNumber({ number }) });
		return {
			group,
			name: group.getByLabel(m.characterName(), { exact: true }),
			look: group.getByLabel(m.kidsCharacterLook(), { exact: true }),
		};
	}
}

export type KidsCharacter = { readonly name: string; readonly look: string };

/** A kids comic with two characters, for scenarios that need one to write in. */
export const KIDS_COMIC = {
	title: 'The Brave Cat',
	characters: [
		{ name: 'Mira', look: 'A girl with curly red hair and a yellow raincoat' },
		{ name: 'Cat', look: 'A small black cat with a white tail' },
	],
} as const;

/** Starts a kids comic and waits until its first panel's address opens; no key is needed. */
export async function startKidsComic(
	page: Page,
	fields: {
		readonly title: string;
		readonly style?: string;
		readonly characters: ReadonlyArray<KidsCharacter>;
	},
) {
	const kids = new KidsComposerPage(page);
	await kids.open();
	await typeInto(page, kids.title, fields.title);
	if (fields.style !== undefined) {
		await kids.composer.chooseStyle(fields.style, kids.styleGroup);
	}
	for (const [index, character] of fields.characters.entries()) {
		if (index > 0) {
			await activate(page, kids.addCharacter);
		}
		const row = kids.character(index + 1);
		await typeInto(page, row.name, character.name);
		await typeInto(page, row.look, character.look);
	}
	await activate(page, kids.startWriting);
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}\/panel\/[0-9a-f-]{36}$/);
	return page.url();
}

/** A kids comic's own address, from the panel address starting one ends on (#758). */
export const kidsComicAddress = (url: string) =>
	new URL(url).pathname.replace(/\/panel\/[^/]+$/, '');
