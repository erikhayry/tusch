import { expect, type Locator, type Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { m } from '#lib/paraglide/messages.js';
import type { ComicMode } from '#lib/types/comic.ts';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo, typeInto } from '../../keyboard';
import { VIEWS } from '../../views';

type Message = (inputs: object, options: { locale: Locale }) => string;

/** The two modes, by the names the composer gives them (#895). */
const MODE_NAMES: Record<ComicMode, Message> = {
	portrait: m.comicModePanels,
	both: m.comicModePages,
};

/** A mode, by the name a scenario gives it. */
export const modeNamed = (name: string): ComicMode => {
	const mode = (Object.keys(MODE_NAMES) as ComicMode[]).find(
		(each) => MODE_NAMES[each]({}, { locale: 'en' }) === name,
	);
	if (!mode) {
		throw new Error(`No format "${name}"`);
	}
	return mode;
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
	readonly format?: ComicMode;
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
	/** New comic, a dialog over the library (#789). */
	readonly dialog: Locator;
	readonly form: Locator;
	readonly source: Locator;
	readonly styleGroup: Locator;
	readonly custom: Locator;
	readonly customStyle: Locator;
	readonly customStyleCount: Locator;
	readonly generateStyle: Locator;
	readonly saveStyle: Locator;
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
		this.quickStrip = this.kind(t(m.quickStrip));
		this.writeMyOwn = this.kind(t(m.writeMyOwn));
		this.kidsComic = this.kind(t(m.kidsComic));
		this.newEpisode = this.kind(t(m.newEpisode));
		this.storyGroup = page.getByRole('radiogroup', { name: t(m.storyKind) });
		this.dialog = page.getByRole('dialog', { name: t(m.newComic) });
		// Inside the dialog: a comic under it has a Title and an Image format of its own (#806).
		this.title = this.dialog.getByLabel(t(m.titleLabel), { exact: true });
		// The kids form stays mounted, hidden, under the other kinds (#792).
		this.form = this.dialog.locator('form').filter({ visible: true });
		this.source = page.getByLabel(t(m.source), { exact: true });
		this.styleGroup = page.getByRole('radiogroup', { name: t(m.comicStyles) });
		this.custom = this.styleGroup.getByRole('radio', { name: t(m.styleCustomName), exact: true });
		this.customStyle = page.getByLabel(t(m.describeYourStyle), { exact: true });
		this.customStyleCount = page.locator('#composer-custom-style-count');
		this.generateStyle = page.getByRole('button', {
			name: new RegExp(`^(${t(m.generateStyle)}|${t(m.generateStyleAgain)})$`),
		});
		this.saveStyle = page.getByRole('button', { name: t(m.saveStyle), exact: true });
		this.panelCount = page.getByLabel(t(m.createComicPanelCount), { exact: true });
		this.formatGroup = this.dialog.getByRole('radiogroup', { name: t(m.comicMode) });
		this.instructions = page.getByLabel(t(m.comicInstructionsLabel), { exact: true });
		this.submit = page.getByRole('button', { name: t(m.createComicSubmit), exact: true });
	}

	/** A kind's tab: named by the kind, then, from the breakpoint, its hint (#789). */
	kind(name: string) {
		const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		return this.modes.getByRole('tab', { name: new RegExp(`^${escaped}( |$)`) });
	}

	/** A message in the language the composer is shown in. */
	t(message: Message, inputs: object = {}) {
		return message(inputs, { locale: this.locale });
	}

	async goto() {
		await gotoHydrated(this.page, VIEWS.composer);
		await expect(this.submit).toBeVisible();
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

	/** Picks Panels or Pages: Tab reaches the chosen one, the arrows move and pick. */
	async chooseFormat(format: ComicMode) {
		const target = this.formatGroup.getByRole('radio', { name: this.t(MODE_NAMES[format]) });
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
	async chooseMode(mode: 'full' | 'strip' | 'written' | 'kids') {
		const target = {
			full: this.kind(this.t(m.fullComic)),
			strip: this.quickStrip,
			written: this.writeMyOwn,
			kids: this.kidsComic,
		}[mode];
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
