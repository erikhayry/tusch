// Only the panels on a page are read (REQ-593-12, REQ-593-13).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then } from '../../bdd';
import { comicOf } from '../../panelImages';
import { ReaderPage } from '../pages/readerPage';

Then(
	'it shows the panels that were {int} and {int}, one page each, and no empty page',
	async ({ page, ctx }, first: number, second: number) => {
		const before = ctx.before as string[] | undefined;
		expect(before, 'the panels were recorded before the move').toBeDefined();
		const comic = ctx.comic!;
		const textOf = (id: string) => {
			const panel = comic.panels.find((each) => each.id === id)!;
			return [...panel.captions, ...panel.dialogue.map(({ text }) => text)];
		};
		const reader = new ReaderPage(page, comicOf(ctx));
		// Each panel keeps its number in the comic, so the sections are taken in order.
		await expect(reader.panelHeadings).toHaveCount(2);
		await expect(reader.endCard).toContainText(m.panelCountMany({ count: 2 }));
		const shownNumbers = (await reader.panelHeadings.allInnerTexts()).map((name) =>
			Number(/\d+/.exec(name)?.[0]),
		);
		for (const [index, number] of [first, second].entries()) {
			const section = reader.panelSection(shownNumbers[index]!);
			for (const text of textOf(before![number - 1]!)) {
				await expect(section.getByText(text, { exact: false }).first()).toBeVisible();
			}
		}
		// The panel left off the pages shows nowhere.
		const shown = [first, second];
		const left = before!.find((_, index) => !shown.includes(index + 1))!;
		for (const text of textOf(left)) {
			await expect(reader.main.getByText(text, { exact: false })).toHaveCount(0);
		}
	},
);
