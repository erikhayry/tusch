// Editing a panel's captions and dialogue in the inspector, and its setting chips (REQ-019,
// REQ-020, REQ-022, REQ-225-1, REQ-225-2, REQ-225-3, REQ-423-2, REQ-495-1, REQ-495-2).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { gotoHydrated } from '../../gotoHydrated';
import { comicOf, makeImage, openPanel, stored } from '../../panelImages';
import { WorkspacePage } from '../pages/workspacePage';

type Kind = 'caption' | 'line';

const t = (message: () => string) => message();

/** The inspector's Panel tab, with what each text's row offers. */
export class PanelTextPart {
	constructor(private readonly page: Page) {}

	get region() {
		return new WorkspacePage(this.page).inspector;
	}

	heading(kind: Kind) {
		return this.region.getByRole('heading', {
			name: kind === 'caption' ? t(m.captions) : t(m.dialogue),
			exact: true,
		});
	}

	list(kind: Kind) {
		return this.region.getByRole('list', {
			name: kind === 'caption' ? t(m.captions) : t(m.dialogue),
			exact: true,
		});
	}

	/** The texts shown, in order; a line shows its speaker first. */
	async texts(kind: Kind) {
		const list = this.list(kind);
		return (await list.count()) === 0 ? [] : list.getByRole('listitem').allInnerTexts();
	}

	button(kind: Kind, button: 'edit' | 'delete', number: number) {
		const name =
			kind === 'caption'
				? button === 'edit'
					? m.editCaption({ number })
					: m.deleteCaption({ number })
				: button === 'edit'
					? m.editLine({ number })
					: m.deleteLine({ number });
		return this.region.getByRole('button', { name, exact: true });
	}

	get newCaption() {
		return this.region.getByLabel(t(m.newCaption), { exact: true });
	}

	async remove(kind: Kind, number: number) {
		await activate(this.page, this.button(kind, 'delete', number));
	}

	async edit(kind: Kind, number: number, text: string) {
		await activate(this.page, this.button(kind, 'edit', number));
		const field = this.region.getByLabel(
			kind === 'caption' ? m.captionNumber({ number }) : m.lineNumber({ number }),
			{ exact: true },
		);
		await expect(field).toBeFocused();
		await typeInto(this.page, field, text);
		await this.page.keyboard.press('Enter');
		// The editor moves focus back to the Edit button once the edit is kept (REQ-225), a
		// moment after Enter: wait for it, so the next key isn't pulled back there (#904).
		await expect(this.button(kind, 'edit', number)).toBeFocused();
	}

	async add(text: string) {
		await typeInto(this.page, this.newCaption, text);
		await this.page.keyboard.press('Enter');
	}
}

/** Panel `number` as stored, kept so a Then can compare what changed. */
async function remember(page: Page, ctx: Ctx, number: number) {
	const panel = (await stored(page, ctx)).panels[number - 1] as Panel;
	ctx.panelText = { captions: panel.captions, lines: panel.dialogue.map(({ text }) => text) };
	return new PanelTextPart(page);
}

When(
	/^I open panel (\d+) and (add the caption|change its first caption to|remove its first caption|change its first line to|remove its first line) ?(?:"([^"]*)")?$/,
	async ({ page, ctx }, panel: string, action: string, text: string | null) => {
		const number = Number(panel);
		await openPanel(page, ctx, number);
		const part = await remember(page, ctx, number);
		const kind: Kind = action.includes('line') ? 'line' : 'caption';
		if (action === 'add the caption') {
			await part.add(text ?? '');
		} else if (action.startsWith('change')) {
			await part.edit(kind, 1, text ?? '');
		} else {
			await part.remove(kind, 1);
		}
	},
);

Then(
	/^panel (\d+) has the (captions|lines) it had, (with "[^"]*" added at the end, and the new caption field is empty|with the first one now "[^"]*"|without the first one), also after a reload$/,
	async ({ page, ctx }, panel: string, which: string, change: string) => {
		const quoted = /"([^"]*)"/.exec(change)?.[1] ?? null;
		const added = change.includes('added at the end') ? quoted : null;
		const first = change.includes('first one now') ? quoted : null;
		const kind: Kind = which === 'lines' ? 'line' : 'caption';
		const before = kind === 'caption' ? ctx.panelText!.captions : ctx.panelText!.lines;
		const expected =
			added !== null
				? [...before, added]
				: first !== null
					? [first, ...before.slice(1)]
					: before.slice(1);
		const part = new PanelTextPart(page);
		if (change.includes('field is empty')) {
			await expect(part.newCaption).toHaveValue('');
		}
		const index = Number(panel) - 1;
		const storedTexts = async () => {
			const stored_ = (await stored(page, ctx)).panels[index];
			return kind === 'caption' ? stored_?.captions : stored_?.dialogue.map(({ text }) => text);
		};
		await expect.poll(storedTexts).toEqual(expected);
		await page.reload();
		await expect(page.locator('html[data-hydrated]')).toBeAttached();
		const shown = () => part.texts(kind);
		// A line shows its speaker's name before its text.
		await expect
			.poll(async () => (await shown()).map((row) => row.replace(/\s+/g, ' ')))
			.toEqual(expected.map((text) => expect.stringContaining(text)));
	},
);

// REQ-022

When(
	'I rename it to {string} and add the caption {string} to panel {int}',
	async ({ page, ctx }, title: string, caption: string, number: number) => {
		const workspace = new WorkspacePage(page);
		await workspace.rename(title);
		await expect(workspace.title).toHaveText(title);
		await openPanel(page, ctx, number);
		await new PanelTextPart(page).add(caption);
		await expect(new PanelTextPart(page).list('caption')).toContainText(caption);
	},
);

Then(
	"the comic is titled {string} and panel {int} shows {string}, read from my browser's storage",
	async ({ page, ctx }, title: string, number: number, caption: string) => {
		await expect(new WorkspacePage(page).title).toHaveText(title);
		await openPanel(page, ctx, number);
		await expect(new PanelTextPart(page).list('caption')).toContainText(caption);
		const comic = await stored(page, ctx);
		expect(comic.title).toBe(title);
		expect(comic.panels[number - 1]?.captions).toContain(caption);
	},
);

// REQ-225-1, REQ-225-2, REQ-225-3

When(
	/^I delete (caption|dialogue line) (\d+) of panel (\d+)$/,
	async ({ page, ctx }, which: string, line: string, panel: string) => {
		await openPanel(page, ctx, Number(panel));
		await new PanelTextPart(page).remove(which === 'caption' ? 'caption' : 'line', Number(line));
	},
);

Then(
	/^focus is on the Delete button of (caption|dialogue line) (\d+)$/,
	async ({ page }, which: string, line: string) => {
		const kind: Kind = which === 'caption' ? 'caption' : 'line';
		await expect(new PanelTextPart(page).button(kind, 'delete', Number(line))).toBeFocused();
	},
);

Then(/^focus is on the (Captions|Dialogue) heading$/, async ({ page }, which: string) => {
	await expect(
		new PanelTextPart(page).heading(which === 'Captions' ? 'caption' : 'line'),
	).toBeFocused();
});

// REQ-423-2

/**
 * Removes every caption, every line or both of panel 1 in the inspector, one by one. The panel
 * is opened once for all of it: opening it again for each kind loaded the comic and walked the
 * page by Tab twice, which took the scenario close to its time limit on a busy runner (#951).
 */
export async function removeAllText(page: Page, ctx: Ctx, ...kinds: ReadonlyArray<Kind>) {
	await openPanel(page, ctx, 1);
	const part = new PanelTextPart(page);
	for (const kind of kinds) {
		while ((await part.texts(kind)).length > 0) {
			const left = (await part.texts(kind)).length;
			await part.remove(kind, 1);
			await expect.poll(async () => (await part.texts(kind)).length).toBe(left - 1);
		}
	}
}

Given('its first panel has no captions or speech', async ({ page, ctx }) => {
	await removeAllText(page, ctx, 'caption', 'line');
	const panel = (await stored(page, ctx)).panels[0];
	expect([panel?.captions, panel?.dialogue]).toEqual([[], []]);
});

When('I add an image to that panel', async ({ page, ctx }) => {
	await makeImage(page, ctx, 1);
});

Then(
	'the image request still asks to keep the top-left quarter and the bottom band clear',
	async ({ page }) => {
		// The mock draws no image for a request without that rule (testing.md, "AI is always mocked").
		await expect(new WorkspacePage(page).image).toBeVisible();
	},
);

// REQ-495-1, REQ-495-2

When('I open its first panel', async ({ page, ctx }) => {
	// In the language the scenario chose, so the storyboard's names match.
	await gotoHydrated(page, comicOf(ctx));
	await new WorkspacePage(page, ctx.locale).openPanel(1);
});

Then(
	'its setting chips include {string} and {string}, named {string} and {string}',
	async ({ page, ctx }, time: string, season: string, timeName: string, seasonName: string) => {
		const region = new WorkspacePage(page, ctx.locale).inspector;
		// Each chip is a term and its value, the definition right after it.
		const valueOf = (name: string) =>
			region
				.getByRole('term')
				.filter({ hasText: new RegExp(`^${name}$`) })
				.locator('xpath=following-sibling::dd[1]');
		await expect(valueOf(timeName)).toHaveText(time);
		await expect(valueOf(seasonName)).toHaveText(season);
	},
);
