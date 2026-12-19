import { expect, type Locator, type Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { m } from '#lib/paraglide/messages.js';
import type { ImageFormat } from '#lib/types/comic.ts';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo, typeInto } from '../../keyboard';
import { VIEWS } from '../../views';

type Message = (inputs: object, options: { locale: Locale }) => string;

/** The image formats, by the names the scenarios use. */
export const FORMAT_NAMES: Record<ImageFormat, Message> = {
	both: m.imageFormatBoth,
	portrait: m.imageFormatPortrait,
	landscape: m.imageFormatLandscape,
};

/** What a scenario fills in; left out, a field keeps what it holds. */
export type ComicFields = {
	/** Quick strip; left out, the composer stays on Full comic. */
	readonly mode?: 'strip' | 'written';
	/** Write my own's title (REQ-494). */
	readonly title?: string;
	/** A new episode's story: Continue the story, or a New story (REQ-499-4, REQ-499-5). */
	readonly storyKind?: 'continue' | 'new';
	readonly source?: string;
	readonly panels?: string;
	readonly format?: ImageFormat;
	readonly instructions?: string;
	/** A style, by the name its card shows. */
	readonly style?: string;
	/** The Custom card's description; Custom is chosen first unless `style` names a card. */
	readonly customStyle?: string;
};

/** The composer, found by its controls' names in the language it is shown in. */
export class ComposerPage {
	/** Full comic and Quick strip (REQ-583-1). */
	readonly modes: Locator;
	readonly quickStrip: Locator;
	readonly writeMyOwn: Locator;
	readonly kidsComic: Locator;
	readonly newEpisode: Locator;
	readonly title: Locator;
	readonly storyGroup: Locator;
	readonly form: Locator;
	readonly source: Locator;
	readonly styleGroup: Locator;
	readonly custom: Locator;
	readonly customStyle: Locator;
	readonly customStyleCount: Locator;
	readonly generateStyle: Locator;
	readonly saveStyle: Locator;
	readonly moreOptions: Locator;
	readonly panelCount: Locator;
	readonly formatGroup: Locator;
	readonly instructions: Locator;
	readonly submit: Locator;

	constructor(
		readonly page: Page,
		readonly locale: Locale = 'en',
	) {
		const t = this.t.bind(this);
		this.modes = page.getByRole('tablist', { name: t(m.composerMode) });
		this.quickStrip = this.modes.getByRole('tab', { name: t(m.quickStrip), exact: true });
		this.writeMyOwn = this.modes.getByRole('tab', { name: t(m.writeMyOwn), exact: true });
		this.kidsComic = this.modes.getByRole('tab', { name: t(m.kidsComic), exact: true });
		this.newEpisode = this.modes.getByRole('tab', { name: t(m.newEpisode), exact: true });
		this.storyGroup = page.getByRole('radiogroup', { name: t(m.storyKind) });
		this.title = page.getByLabel(t(m.titleLabel), { exact: true });
		this.form = page.getByRole('main').locator('form');
		this.source = page.getByLabel(t(m.source), { exact: true });
		this.styleGroup = page.getByRole('radiogroup', { name: t(m.comicStyles) });
		this.custom = this.styleGroup.getByRole('radio', { name: t(m.styleCustomName), exact: true });
		this.customStyle = page.getByLabel(t(m.describeYourStyle), { exact: true });
		this.customStyleCount = page.locator('#composer-custom-style-count');
		this.generateStyle = page.getByRole('button', {
			name: new RegExp(`^(${t(m.generateStyle)}|${t(m.generateStyleAgain)})$`),
		});
		this.saveStyle = page.getByRole('button', { name: t(m.saveStyle), exact: true });
		this.moreOptions = page.getByRole('button', { name: t(m.moreOptions), exact: true });
		this.panelCount = page.getByLabel(t(m.createComicPanelCount), { exact: true });
		this.formatGroup = page.getByRole('radiogroup', { name: t(m.imageFormat) });
		this.instructions = page.getByLabel(t(m.comicInstructionsLabel), { exact: true });
		this.submit = page.getByRole('button', { name: t(m.createComicSubmit), exact: true });
	}

	/** A message in the language the composer is shown in. */
	t(message: Message, inputs: object = {}) {
		return message(inputs, { locale: this.locale });
	}

	async goto() {
		await gotoHydrated(this.page, VIEWS.composer);
		await expect(this.submit).toBeVisible();
	}

	async openMoreOptions() {
		if ((await this.moreOptions.getAttribute('aria-expanded')) !== 'true') {
			await activate(this.page, this.moreOptions);
		}
		await expect(this.moreOptions).toHaveAttribute('aria-expanded', 'true');
	}

	/** Types into a field; a long text is pasted, as a user would. */
	async enter(field: Locator, text: string) {
		if (text.length > 200) {
			await typeInto(this.page, field, '');
			await this.page.keyboard.insertText(text);
		} else {
			await typeInto(this.page, field, text);
		}
	}

	/** Picks an image format: Tab reaches the chosen one, the arrows move and pick. */
	async chooseFormat(format: ImageFormat) {
		const target = this.formatGroup.getByRole('radio', { name: this.t(FORMAT_NAMES[format]) });
		await tabTo(this.page, this.formatGroup.locator('[role="radio"][aria-checked="true"]'));
		for (let step = 0; step < 3 && (await target.getAttribute('aria-checked')) !== 'true'; step++) {
			await this.page.keyboard.press('ArrowRight');
		}
		await expect(target).toHaveAttribute('aria-checked', 'true');
	}

	/** Picks a new episode's story: Tab reaches the chosen one, the arrows move and pick. */
	async chooseStoryKind(kind: 'continue' | 'new') {
		const name = this.t(kind === 'continue' ? m.continueStory : m.newStory);
		const target = this.storyGroup.getByRole('radio', { name });
		await tabTo(this.page, this.storyGroup.locator('[role="radio"][aria-checked="true"]'));
		for (let step = 0; step < 2 && (await target.getAttribute('aria-checked')) !== 'true'; step++) {
			await this.page.keyboard.press('ArrowRight');
		}
		await expect(target).toHaveAttribute('aria-checked', 'true');
	}

	/** Picks a style: Tab reaches the chosen card, the arrows move and pick. */
	async chooseStyle(name: string, group: Locator = this.styleGroup) {
		const target = group.getByRole('radio', { name });
		await tabTo(this.page, group.locator('[role="radio"][aria-checked="true"]'));
		const count = await group.getByRole('radio').count();
		for (
			let step = 0;
			step < count && (await target.getAttribute('aria-checked')) !== 'true';
			step++
		) {
			await this.page.keyboard.press('ArrowRight');
		}
		await expect(target).toHaveAttribute('aria-checked', 'true');
	}

	/** Picks a mode's tab: Tab reaches the chosen one, the arrows move, Enter picks. */
	async chooseMode(mode: 'strip' | 'written' | 'kids') {
		const target = { strip: this.quickStrip, written: this.writeMyOwn, kids: this.kidsComic }[mode];
		await tabTo(this.page, this.modes.locator('[role="tab"][aria-selected="true"]'));
		const count = await this.modes.getByRole('tab').count();
		for (let step = 0; step < count; step++) {
			if (await target.evaluate((tab) => tab === document.activeElement)) {
				break;
			}
			await this.page.keyboard.press('ArrowRight');
		}
		await expect(target).toBeFocused();
		if ((await target.getAttribute('aria-selected')) !== 'true') {
			await this.page.keyboard.press('Enter');
		}
		await expect(target).toHaveAttribute('aria-selected', 'true');
	}

	async fill(fields: ComicFields) {
		if (fields.mode !== undefined) {
			await this.chooseMode(fields.mode);
		}
		if (fields.title !== undefined) {
			await typeInto(this.page, this.title, fields.title);
		}
		if (fields.storyKind !== undefined) {
			await this.chooseStoryKind(fields.storyKind);
		}
		if (fields.source !== undefined) {
			await this.enter(this.source, fields.source);
		}
		if (fields.style !== undefined || fields.customStyle !== undefined) {
			await this.chooseStyle(fields.style ?? this.t(m.styleCustomName));
		}
		if (fields.customStyle !== undefined) {
			await this.enter(this.customStyle, fields.customStyle);
		}
		// Write my own shows the image format on its own, with no More options.
		if (
			fields.mode !== 'written' &&
			(fields.panels !== undefined || fields.format || fields.instructions !== undefined)
		) {
			await this.openMoreOptions();
		}
		if (fields.panels !== undefined) {
			await typeInto(this.page, this.panelCount, fields.panels);
		}
		if (fields.format) {
			await this.chooseFormat(fields.format);
		}
		if (fields.instructions !== undefined) {
			await this.enter(this.instructions, fields.instructions);
		}
	}

	/** Types words into "Describe your style" and presses Generate style; it doesn't wait. */
	async startStyle(words: string) {
		if ((await this.custom.getAttribute('aria-checked')) !== 'true') {
			await this.chooseStyle(this.t(m.styleCustomName));
		}
		await this.enter(this.customStyle, words);
		await activate(this.page, this.generateStyle);
	}

	/** Generates a style from `words` and waits for its description. */
	async makeStyle(words: string) {
		await this.startStyle(words);
		await expect(this.generateStyle).toHaveText(this.t(m.generateStyleAgain));
		await expect(this.customStyle).not.toHaveValue(words);
	}

	async create() {
		await activate(this.page, this.submit);
	}
}
