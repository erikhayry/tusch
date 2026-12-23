// Captions and speech bubbles in the Reader take the comic's box looks (REQ-482-1, REQ-498,
// REQ-540): one table drives the stage, the Reader and the downloaded file
// (docs/rules/styling.md, "Box looks").
import { expect, type Locator, type Page } from '@playwright/test';
import { Then, type Ctx } from '../../bdd';
import { activePage } from '../../comicFile';
import { comicOf } from '../../panelImages';
import { ReaderPage } from '../pages/readerPage';
import { tokenColour } from '../reading';

/** The colour role each colour word in a scenario stands for, with its text pair. */
const COLOURS = {
	yellow: ['--comic-yellow', '--on-comic-yellow'],
	white: ['--comic-white', '--on-comic-white'],
	cream: ['--comic-cream', '--on-comic-cream'],
	cyan: ['--comic-cyan', '--on-comic-cyan'],
	dark: ['--comic-dark', '--on-comic-dark'],
} as const;
type ColourWord = keyof typeof COLOURS;

const BORDERS = {
	'thick border': '--comic-border-thick',
	'thin border': '--comic-border-thin',
} as const;

/** A look's shape, or the corners a user set in px (#786). */
type Shape = 'square' | 'rounded' | 'oval' | number;

/** A look as a scenario words it, e.g. "white ovals, thick border, bold capitals". */
type Look = {
	readonly shape: Shape;
	readonly border: keyof typeof BORDERS | 'no border';
	readonly italic: boolean;
	readonly capitals: boolean;
	readonly bold: boolean;
};

function lookIn(words: string): Look {
	const border = (['thick border', 'thin border', 'no border'] as const).find((phrase) =>
		words.includes(phrase),
	);
	expect(border, `a border in "${words}"`).toBeDefined();
	const corners = /(\d+) px corners/.exec(words);
	return {
		shape: corners
			? Number(corners[1])
			: words.includes('oval')
				? 'oval'
				: words.includes('rounded')
					? 'rounded'
					: 'square',
		border: border!,
		italic: words.includes('italic'),
		capitals: words.includes('capital'),
		bold: words.includes('bold'),
	};
}

/** A width token as the browser computes it, in pixels. */
const tokenWidth = (page: Page, token: string) =>
	page.evaluate((name) => {
		const probe = document.body.appendChild(document.createElement('div'));
		probe.style.borderTop = `var(${name}) solid`;
		const width = parseFloat(getComputedStyle(probe).borderTopWidth);
		probe.remove();
		return width;
	}, token);

/** A CSS colour as the browser computes it, so a hex code compares with `rgb()`. */
const cssColour = (page: Page, colour: string) =>
	page.evaluate((value) => {
		const probe = document.body.appendChild(document.createElement('div'));
		probe.style.color = value;
		const computed = getComputedStyle(probe).color;
		probe.remove();
		return computed;
	}, colour);

/** What a box looks like, as the browser draws it. */
const drawn = (box: Locator) =>
	box.evaluate((element) => {
		const style = getComputedStyle(element);
		const { width, height } = element.getBoundingClientRect();
		const radius = parseFloat(style.borderTopLeftRadius);
		return {
			background: style.backgroundColor,
			color: style.color,
			border: parseFloat(style.borderTopWidth),
			radius,
			half: Math.min(width, height) / 2,
			italic: style.fontStyle === 'italic',
			capitals: style.textTransform === 'uppercase',
			// The bold token is 650, a semibold that reads as bold.
			bold: Number(style.fontWeight) >= 600,
		};
	});

async function expectShape(page: Page, box: Locator, look: Look) {
	await expect(box).toBeVisible();
	const actual = await drawn(box);
	const border = look.border === 'no border' ? 0 : await tokenWidth(page, BORDERS[look.border]);
	expect(actual.border, 'border width').toBe(border);
	if (typeof look.shape === 'number') {
		expect(actual.radius, 'corners set by the user').toBe(look.shape);
	} else if (look.shape === 'square') {
		expect(actual.radius, 'square corners').toBe(0);
	} else if (look.shape === 'rounded') {
		expect(actual.radius, 'rounded corners').toBeGreaterThan(0);
		expect(actual.radius, 'rounded, not an oval').toBeLessThan(actual.half - 0.5);
	} else {
		expect(actual.radius, 'an oval').toBeGreaterThanOrEqual(actual.half - 0.5);
	}
	expect(actual.italic, 'italic').toBe(look.italic);
	expect(actual.capitals, 'capital letters').toBe(look.capitals);
	expect(actual.bold, 'bold').toBe(look.bold);
	return actual;
}

const readerOf = (page: Page, ctx: Ctx) => new ReaderPage(page, comicOf(ctx));

const boxesNamed = (reader: ReaderPage, which: string) =>
	(which === 'captions' ? reader.captions() : reader.speech()).first();

/** Checks a box drawn in a colour word's look, e.g. "white" and "ovals, thick border, bold". */
export async function expectWordLook(page: Page, box: Locator, word: string, rest: string) {
	expect(Object.keys(COLOURS), `the colour "${word}"`).toContain(word);
	const [background, text] = COLOURS[word as ColourWord];
	const actual = await expectShape(page, box, lookIn(rest));
	expect(actual.background, 'background').toBe(await tokenColour(page, background));
	expect(actual.color, 'text colour').toBe(await cssColour(page, `var(${text})`));
}

/** Checks a box in a user's own colour, which stays the same in dark mode (REQ-540). */
export async function expectOwnColourLook(page: Page, box: Locator, hex: string, rest: string) {
	const actual = await expectShape(page, box, lookIn(rest));
	expect(actual.background, 'background').toBe(await cssColour(page, hex));
	const text = rest.includes('black text') ? '#000000' : '#ffffff';
	expect(actual.color, 'text colour').toBe(await cssColour(page, text));
}

// `[a-z]+` keeps these apart from the own-colour steps, whose colour is a quoted code.
Then(
	/^its (captions|speech bubbles) are ([a-z]+) (.+)$/,
	async ({ page, ctx }, which: string, word: string, rest: string) => {
		await expectWordLook(page, boxesNamed(readerOf(page, ctx), which), word, rest);
	},
);

Then(
	/^its (captions|speech bubbles) are "(#[0-9A-Fa-f]{6})" (.+)$/,
	async ({ page, ctx }, which: string, hex: string, rest: string) => {
		await expectOwnColourLook(page, boxesNamed(readerOf(page, ctx), which), hex, rest);
	},
);

Then('the title is a light box with dark text', async ({ page, ctx }) => {
	// The Noir caption's colours swapped (REQ-498-5): its light text becomes the background.
	const actual = await drawn(readerOf(page, ctx).title);
	expect(actual.background, 'background').toBe(await tokenColour(page, '--on-comic-dark'));
	expect(actual.color, 'text colour').toBe(await cssColour(page, 'var(--comic-dark)'));
});

// The title in the caption look's colours swapped, with the user's own colour (REQ-540-5).
Then('the title is a black box with {string} text', async ({ page, ctx }, colour: string) => {
	const actual = await drawn(readerOf(page, ctx).title);
	expect(actual.background, 'background').toBe(await cssColour(page, 'black'));
	expect(actual.color, 'text colour').toBe(await cssColour(page, colour));
});

// Corner radius (#786)

/** A box's top-left radius as drawn, in px. */
const radiusOf = async (box: Locator) => {
	await expect(box).toBeVisible();
	return box.evaluate((element) => parseFloat(getComputedStyle(element).borderTopLeftRadius));
};

/** The Reader of the comic, in the other browser after an import, else in this one. */
const shownReader = (page: Page, ctx: Ctx) => new ReaderPage(activePage(page, ctx), comicOf(ctx));

Then(
	/^its (?:printed )?(captions|speech bubbles) have (\d+) px corners$/,
	async ({ page, ctx }, which: string, px: string) => {
		const box = boxesNamed(shownReader(page, ctx), which);
		await expect.poll(() => radiusOf(box), 'corners set by the user').toBe(Number(px));
	},
);

Then('its captions and its title box have {int} px corners', async ({ page, ctx }, px: number) => {
	const reader = readerOf(page, ctx);
	expect(await radiusOf(reader.captions().first()), 'caption corners').toBe(px);
	expect(await radiusOf(reader.title), 'title box corners').toBe(px);
});
