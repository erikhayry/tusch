import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { gotoHydrated } from '../../gotoHydrated';

/** A kids comic's panel screen, found by its steps' names (#755). */
export class KidsPanelPage {
	readonly heading: Locator;
	readonly scene: Locator;
	readonly cast: Locator;
	readonly speech: Locator;
	readonly draw: Locator;
	readonly drawHint: Locator;
	readonly words: Locator;
	readonly newPanel: Locator;
	readonly previousPanel: Locator;
	readonly nextPanel: Locator;
	readonly talk: Locator;
	readonly redraw: Locator;
	readonly keepNew: Locator;
	readonly goBack: Locator;
	readonly pictures: Locator;

	constructor(readonly page: Page) {
		const main = page.getByRole('main');
		this.heading = main.getByRole('heading', { level: 1 });
		this.scene = main.getByRole('textbox', { name: m.kidsStepScene(), exact: true });
		this.cast = main.getByRole('group', { name: m.kidsStepCast() });
		this.speech = main.getByRole('region', { name: m.kidsStepSpeech() });
		this.draw = main.getByRole('button', { name: m.kidsDrawPicture(), exact: true });
		this.drawHint = main.locator('#kids-draw-hint');
		this.words = main.getByText(/^Your story so far: /);
		this.newPanel = main.getByRole('button', { name: m.kidsNewPanel(), exact: true });
		this.previousPanel = main.getByRole('link', { name: m.kidsPreviousPanel(), exact: true });
		this.nextPanel = main.getByRole('link', { name: m.kidsNextPanel(), exact: true });
		this.talk = main.getByRole('textbox', { name: m.kidsTalkLabel(), exact: true });
		this.redraw = main.getByRole('button', { name: m.kidsRedraw(), exact: true });
		this.keepNew = main.getByRole('button', { name: m.kidsKeepNew(), exact: true });
		this.goBack = main.getByRole('button', { name: m.kidsGoBack(), exact: true });
		this.pictures = main.getByRole('figure');
	}

	async goto(address: string) {
		await gotoHydrated(this.page, address);
		await expect(this.scene).toBeVisible();
	}

	/** A tip chip under Talk to the AI. */
	tip(name: string) {
		return this.page
			.getByRole('main')
			.getByRole('group', { name: m.kidsTips() })
			.getByRole('button', { name, exact: true });
	}

	/** A character's toggle under "Who is in it". */
	castToggle(name: string) {
		return this.cast.getByRole('button', { name, exact: true });
	}
}
