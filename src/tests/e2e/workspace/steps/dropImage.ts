// Dropping one's own picture on a panel's image (#1080), which the Upload button does by choosing.
import { expect } from '@playwright/test';
import { When } from '../../bdd';
import { openPanel, stored } from '../../panelImages';
import { pngFile } from '../../pictures';

When(
	'I open panel 1 and drop a PNG image on its image in the right panel',
	async ({ page, ctx }) => {
		const workspace = await openPanel(page, ctx, 1);
		ctx.panelBefore = (await stored(page, ctx)).panels[0];
		const calls: string[] = [];
		ctx.apiCalls = calls;
		page.on('request', (request) => {
			if (new URL(request.url()).pathname.startsWith('/api/')) {
				calls.push(request.url());
			}
		});
		const { name, mimeType, buffer } = await pngFile(page, 300, 400);
		// A real drop carries a DataTransfer with the file, as the Library's import does.
		const files = await page.evaluateHandle(
			({ name, mimeType, base64 }) => {
				const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
				const transfer = new DataTransfer();
				transfer.items.add(new File([bytes], name, { type: mimeType }));
				return transfer;
			},
			{ name, mimeType, base64: buffer.toString('base64') },
		);
		// The drop surface is the stage's body, around the picture and its buttons: the events
		// start on one inside it and bubble up, as a drop on the picture does.
		const target = workspace.upload;
		await target.dispatchEvent('dragenter', { dataTransfer: files });
		await target.dispatchEvent('dragover', { dataTransfer: files });
		await target.dispatchEvent('drop', { dataTransfer: files });
		// The picture is in the comic once its files are.
		await expect
			.poll(async () => (await stored(page, ctx)).panels[0]?.image)
			.not.toEqual(ctx.panelBefore?.image);
	},
);
