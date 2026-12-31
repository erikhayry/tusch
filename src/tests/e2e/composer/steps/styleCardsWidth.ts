// The style cards at the widths between a phone and a desktop (#1090).

import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { ComposerPage } from '../pages/composerPage';

/** Each kind's tab, by the name a scenario gives it, with the address it opens on. */
const KINDS: Record<string, { address: string; group: (page: Page) => Locator }> = {
	'Full comic': { address: '/new', group: (page) => new ComposerPage(page).styleGroup },
	'Kids comic': {
		address: '/new?mode=kids',
		group: (page) => page.getByRole('radiogroup', { name: m.kidsPickStyle() }),
	},
	'New episode': {
		address: '/new?mode=episode',
		group: (page) => new ComposerPage(page).styleGroup,
	},
};

const kindNamed = (name: string) => {
	const kind = KINDS[name];
	if (!kind) {
		throw new Error(`No kind "${name}"`);
	}
	return kind;
};

When(
	'I open New comic on {string} on a {int} px wide screen',
	async ({ page, ctx }, name: string, width: number) => {
		const kind = kindNamed(name);
		ctx.widths = [width];
		ctx.styleKind = name;
		await page.setViewportSize({ width, height: 1024 });
		await gotoHydrated(page, kind.address);
		await expect(kind.group(page)).toBeVisible();
	},
);

Then(
	'each style card shows its picture and its name, and no word is broken across lines',
	async ({ page, ctx }) => {
		const cards = kindNamed(ctx.styleKind ?? '')
			.group(page)
			.getByRole('radio');
		expect(await cards.count()).toBeGreaterThan(0);
		const problems = await cards.evaluateAll((els) =>
			els.flatMap((card) => {
				const name = card.getAttribute('aria-label') ?? card.textContent?.trim().slice(0, 30);
				const picture = card.querySelector('img');
				const found: string[] = [];
				if (picture && picture.getBoundingClientRect().width < 40) {
					found.push(`${name}: picture is ${Math.round(picture.getBoundingClientRect().width)} px`);
				}
				const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					const text = node.textContent ?? '';
					for (const word of text.matchAll(/\S+/g)) {
						const range = document.createRange();
						range.setStart(node, word.index);
						range.setEnd(node, word.index + word[0].length);
						const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top / 4)));
						if (tops.size > 1) {
							found.push(`${name}: "${word[0]}" is broken across lines`);
						}
					}
				}
				return found;
			}),
		);
		expect(problems).toEqual([]);
	},
);
