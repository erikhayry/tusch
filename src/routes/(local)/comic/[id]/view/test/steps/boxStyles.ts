import { expect, type Locator, type Page } from '@playwright/test';
import { comicFrom, Then } from '../../../../../../../tests/e2e/bdd';

/** The theme variable each colour word in a scenario stands for (REQ-482). */
const COLOURS = {
	yellow: '--secondary',
	white: '--card',
	cream: '--muted',
	cyan: '--accent',
	dark: '--secondary-foreground',
} as const;

const BORDER_WIDTHS = { 'thick border': 3, 'thin border': 1, 'no border': 0 } as const;

type Look = {
	colour: keyof typeof COLOURS;
	shape: 'square' | 'rounded' | 'oval';
	border: number;
	italic: boolean;
	uppercase: boolean;
	bold: boolean;
};

/** Reads a scenario's description, e.g. "white ovals, thick border, bold capitals". */
function parseLook(description: string): Look {
	const colour = Object.keys(COLOURS).find((word) => description.startsWith(`${word} `));
	const border = Object.entries(BORDER_WIDTHS).find(([phrase]) => description.includes(phrase));
	if (!colour || !border) {
		throw new Error(`Can't read the look "${description}"`);
	}
	return {
		colour: colour as Look['colour'],
		shape: description.includes('ovals')
			? 'oval'
			: description.includes('rounded')
				? 'rounded'
				: 'square',
		border: border[1],
		italic: description.includes('italic'),
		uppercase: description.includes('capital'),
		bold: description.includes('bold'),
	};
}

/** The theme's colour as the browser computes it, so `oklch()` values compare as strings. */
const cssColour = (page: Page, value: string, property: 'backgroundColor' | 'color') =>
	page.evaluate(
		([colour, prop]) => {
			const probe = document.body.appendChild(document.createElement('div'));
			probe.style.setProperty(prop === 'color' ? 'color' : 'background-color', colour);
			const value = getComputedStyle(probe)[prop as 'color'];
			probe.remove();
			return value;
		},
		[value, property] as const,
	);

const themeColour = (page: Page, variable: string, property: 'backgroundColor' | 'color') =>
	cssColour(page, `var(${variable})`, property);

/** The box's own look: the reader draws it on a card inside the list item, the file on the item. */
function boxLook(item: Locator) {
	return item.evaluate((li) => {
		const box = li.querySelector('[data-slot="card"]') ?? li;
		const style = getComputedStyle(box);
		const { width, height } = box.getBoundingClientRect();
		const radius = style.borderTopLeftRadius;
		const half = Math.min(width, height) / 2;
		return {
			background: style.backgroundColor,
			color: style.color,
			border: parseFloat(style.borderTopWidth),
			radius: radius.endsWith('%')
				? (parseFloat(radius) / 100) * Math.min(width, height)
				: parseFloat(radius),
			half,
			italic: style.fontStyle === 'italic',
			uppercase: style.textTransform === 'uppercase',
			weight: Number(style.fontWeight),
		};
	});
}

async function expectLook(page: Page, item: Locator, description: string) {
	const look = parseLook(description);
	await expect(item).toBeVisible();
	const actual = await boxLook(item);
	expect(actual.background, 'background').toBe(
		await themeColour(page, COLOURS[look.colour], 'backgroundColor'),
	);
	if (look.colour === 'dark') {
		// The title box's colours: the caption's, swapped.
		expect(actual.color, 'text colour').toBe(await themeColour(page, '--secondary', 'color'));
	}
	expect(actual.border, 'border width').toBe(look.border);
	if (look.shape === 'square') {
		expect(actual.radius, 'radius').toBe(0);
	} else if (look.shape === 'rounded') {
		expect(actual.radius, 'radius').toBeGreaterThan(0);
		expect(actual.radius, 'radius').toBeLessThan(actual.half - 0.5);
	} else {
		expect(actual.radius, 'radius').toBeGreaterThanOrEqual(actual.half - 0.5);
	}
	expect(actual.italic, 'italic').toBe(look.italic);
	expect(actual.uppercase, 'capital letters').toBe(look.uppercase);
	expect(actual.weight >= 700, 'bold').toBe(look.bold);
}

/** A look with the user's own colour (REQ-540): the text is black or white, by contrast. */
async function expectOwnColourLook(page: Page, item: Locator, hex: string, rest: string) {
	await expect(item).toBeVisible();
	const actual = await boxLook(item);
	expect(actual.background, 'background').toBe(await cssColour(page, hex, 'backgroundColor'));
	const text = rest.includes('black text') ? '#000' : '#fff';
	expect(actual.color, 'text colour').toBe(await cssColour(page, text, 'color'));
	expect(actual.border, 'border width').toBe(rest.includes('thick border') ? 3 : 1);
	const shape = rest.includes('ovals') ? 'oval' : 'square';
	if (shape === 'square') {
		expect(actual.radius, 'radius').toBe(0);
	} else {
		expect(actual.radius, 'radius').toBeGreaterThanOrEqual(actual.half - 0.5);
	}
}

/** The reader's page: the downloaded file once one is open, else the viewer. */
const readerOf = (page: Page, reader?: Page) => reader ?? page;

/** A speech bubble holds the speaker's name in `<strong>`; a caption doesn't. */
const items = (page: Page) => page.getByRole('main').getByRole('listitem');

// `[a-z]+` keeps these apart from the own-colour steps, whose colour is a quoted code.
Then(/^its captions are ([a-z]+) (.+)$/, async ({ page, ctx }, word: string, rest: string) => {
	comicFrom(ctx);
	const reader = readerOf(page, ctx.reader);
	await expectLook(
		reader,
		items(reader)
			.filter({ hasNot: reader.locator('strong') })
			.first(),
		`${word} ${rest}`,
	);
});

Then(
	/^its speech bubbles are ([a-z]+) (.+)$/,
	async ({ page, ctx }, word: string, rest: string) => {
		comicFrom(ctx);
		const reader = readerOf(page, ctx.reader);
		await expectLook(
			reader,
			items(reader)
				.filter({ has: reader.locator('strong') })
				.first(),
			`${word} ${rest}`,
		);
	},
);

Then('the title is a light box with dark text', async ({ page, ctx }) => {
	comicFrom(ctx);
	const reader = readerOf(page, ctx.reader);
	const title = reader.getByRole('heading', { level: 1 });
	await expect(title).toBeVisible();
	// The caption's colours swapped (REQ-283-5): the Noir caption is dark on light text.
	const actual = await title.evaluate((heading) => {
		const style = getComputedStyle(heading);
		return { background: style.backgroundColor, color: style.color };
	});
	expect(actual.background, 'background').toBe(
		await themeColour(reader, '--secondary', 'backgroundColor'),
	);
	expect(actual.color, 'text colour').toBe(
		await themeColour(reader, '--secondary-foreground', 'color'),
	);
});

Then(
	/^its (captions|speech bubbles) are "(#[0-9A-Fa-f]{6})" (.+)$/,
	async ({ page, ctx }, which: string, hex: string, rest: string) => {
		comicFrom(ctx);
		const reader = readerOf(page, ctx.reader);
		const withName = items(reader).filter(
			which === 'captions'
				? { hasNot: reader.locator('strong') }
				: { has: reader.locator('strong') },
		);
		await expectOwnColourLook(reader, withName.first(), hex, rest);
	},
);

Then('the title is a black box with {string} text', async ({ page, ctx }, hex: string) => {
	comicFrom(ctx);
	const reader = readerOf(page, ctx.reader);
	const title = reader.getByRole('heading', { level: 1 });
	await expect(title).toBeVisible();
	// The caption's own colour and its black text, swapped (REQ-283-5).
	const actual = await title.evaluate((heading) => {
		const style = getComputedStyle(heading);
		return { background: style.backgroundColor, color: style.color };
	});
	expect(actual.background, 'background').toBe(await cssColour(reader, '#000', 'backgroundColor'));
	expect(actual.color, 'text colour').toBe(await cssColour(reader, hex, 'color'));
});
