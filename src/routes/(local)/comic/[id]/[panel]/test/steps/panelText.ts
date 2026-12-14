import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../../tests/e2e/bdd';
import { storedComic } from '../../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../../../../tests/e2e/keyboard';
import { PanelPage } from '../utils/panelPage';

type Kind = 'captions' | 'lines';

/** The stored texts of the panel's captions or dialogue lines. */
async function storedTexts(page: Page, comic: Comic, panelId: string, kind: Kind) {
	const panel = (await storedComic(page, comic.id)).panels.find(({ id }) => id === panelId);
	return kind === 'captions'
		? (panel?.captions ?? [])
		: (panel?.dialogue ?? []).map(({ text }) => text);
}

const newCaptionField = (page: Page) => page.getByRole('textbox', { name: m.newCaption() });
const quoted = (text: string) => /"(.+)"/.exec(text)?.[1] ?? '';

When(
	/^I open panel (\d+) and (add the caption ".+"|change its first (?:caption|line) to ".+"|remove its first (?:caption|line))$/,
	async ({ page, ctx }, number: number, action: string) => {
		const comic = comicFrom(ctx);
		const panel = comic.panels[Number(number) - 1];
		if (!panel) {
			throw new Error(`comic ${comic.id} has no panel ${number}`);
		}
		ctx.panelId = panel.id;
		ctx.textsBefore = {
			captions: await storedTexts(page, comic, panel.id, 'captions'),
			lines: await storedTexts(page, comic, panel.id, 'lines'),
		};
		// Removing the first one must leave something to tell it apart from removing every one.
		expect(ctx.textsBefore.captions.length).toBeGreaterThanOrEqual(2);
		expect(ctx.textsBefore.lines.length).toBeGreaterThanOrEqual(2);
		await gotoHydrated(page, `/comic/${comic.id}/${panel.id}`);
		const panelPage = new PanelPage(page);
		if (action.startsWith('add the caption')) {
			await typeInto(page, newCaptionField(page), quoted(action));
			await activate(page, page.getByRole('button', { name: m.addCaption() }));
		} else if (action.startsWith('change its first caption')) {
			await panelPage.editCaption(quoted(action));
		} else if (action.startsWith('change its first line')) {
			await panelPage.editDialogue(quoted(action));
		} else if (action.endsWith('caption')) {
			await panelPage.removeCaption();
		} else {
			await panelPage.removeDialogue();
		}
	},
);

Then(
	/^panel \d+ has the (captions|lines) it had, (with ".+" added at the end|with the first one now ".+"|without the first one)(, and the new caption field is empty)?, also after a reload$/,
	async ({ page, ctx }, kind: Kind, change: string, emptyField: string | undefined) => {
		const comic = comicFrom(ctx);
		const before = ctx.textsBefore?.[kind] ?? [];
		const expected = change.startsWith('without')
			? before.slice(1)
			: change.endsWith('added at the end')
				? [...before, quoted(change)]
				: [quoted(change), ...before.slice(1)];
		const changed = change.startsWith('without') ? before[0] : quoted(change);
		// Submitting clears the new caption field; a reload would clear it anyway.
		if (emptyField) {
			await expect(newCaptionField(page)).toHaveValue('');
		}
		for (const reload of [false, true]) {
			if (reload) {
				await page.reload();
			}
			await expect.poll(() => storedTexts(page, comic, ctx.panelId ?? '', kind)).toEqual(expected);
			const shown = page.getByText(changed ?? '', { exact: kind === 'captions' });
			if (change.startsWith('without')) {
				await expect(shown).toBeHidden();
			} else {
				await expect(shown.first()).toBeVisible();
			}
		}
	},
);
