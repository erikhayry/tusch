import { m } from '#lib/paraglide/messages.js';
import { CharacterPromptSchema } from '#lib/features/comics/contracts/prompts.ts';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import z from 'zod';
import { storedComic } from '../../../../../../../tests/e2e/createdComic';
import { typeInto } from '../../../../../../../tests/e2e/keyboard';
import { chooseReference, gotoPanel, submitAndCaptureBody } from './characterReferences';

const MULTIPART_PART = /name="([^"]+)"\r\n(?:[^\r\n]+\r\n)*\r\n([\s\S]*?)\r\n--/g;

/** The text fields of a multipart form body, one entry per part. */
export function formParts(body: string): { name: string; value: string }[] {
	return [...body.matchAll(MULTIPART_PART)].map(([, name = '', value = '']) => ({ name, value }));
}

/** The characters (with descriptions) the form sent, as the AI prompt is built from them. */
export function sentCharacters(body: string) {
	const field = formParts(body).find(({ name }) => name === 'characters');
	expect(field, 'the request has a characters field').toBeDefined();
	return z.array(CharacterPromptSchema).parse(JSON.parse(field?.value ?? '[]'));
}

/** A character's description as one string, to look for words in it. */
export function describe(character: { description?: unknown }) {
	return JSON.stringify(character.description);
}

/** The id of the one character whose stored description differs from `before`. */
export function changedCharacterId(before: Comic, after: Comic) {
	const changed = after.characters.filter(
		(character) =>
			JSON.stringify(character.description) !==
			JSON.stringify(before.characters.find(({ id }) => id === character.id)?.description),
	);
	expect(changed, 'the image changed a character description').not.toEqual([]);
	return changed[0]?.id ?? '';
}

/** Open a panel, optionally pick a reference and type an instruction, then press "add image". */
export async function makePanelImage(
	page: Page,
	comicId: string,
	panelId: string,
	{ instruction, reference }: { instruction?: string; reference?: { name: string; panel: number } },
) {
	await gotoPanel(page, comicId, panelId);
	if (reference) {
		await chooseReference(page, reference.name, reference.panel);
	}
	if (instruction) {
		await typeInto(page, page.getByRole('textbox', { name: m.instructions() }), instruction);
	}
	return submitAndCaptureBody(page, page.getByRole('button', { name: m.addImage() }));
}

/** Wait until the panel's image is shown and saved, so the stored comic is final. */
export async function expectImageSaved(page: Page, comicId: string, panelId: string) {
	await expect(page.getByRole('img', { name: 'mock alt text' }).first()).toBeVisible();
	await expect
		.poll(
			async () => (await storedComic(page, comicId)).panels.find(({ id }) => id === panelId)?.image,
		)
		.toBeDefined();
}
