<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { AiNotificationKindEnum } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { readAssetDataUrl } from '#lib/client/assets/read-data-url.ts';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
	import { fixCharacterCrop } from '#lib/features/panels/client/workflows/fix-character-crop.ts';
	import {
		FIX_CHARACTER_CROP_ACTION,
		type FixCharacterCropResult,
	} from '#lib/features/panels/contracts/fixCharacterCrop.ts';
	import { enhanceAction } from '#lib/forms/enhance-action.ts';
	import { encodeFormValue } from '#lib/forms/form-data.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { FixCharacterCropFormProps } from './fixCharacterCropFormTypes';

	let {
		label,
		values,
		imageAssetId,
		submitButton = $bindable(),
	}: FixCharacterCropFormProps & { submitButton?: HTMLButtonElement } = $props();
	// The library's Button defaults its ref to null, so it can't be bound to this optional prop
	// directly (Svelte rejects binding undefined to a prop with a default).
	let buttonRef: HTMLElement | null = $state(null);
	$effect(() => {
		submitButton = buttonRef instanceof HTMLButtonElement ? buttonRef : undefined;
	});

	const handleSubmit = enhanceAction<FixCharacterCropResult>(
		m.loadingFixCharacterCrop(),
		async ({ data, update }) => {
			expectWorkflow(await fixCharacterCrop(workflowDeps, data));
			await update();
		},
		{
			notify: {
				kind: AiNotificationKindEnum.enum.crop,
				target: () => ({ comicId: values.comicId, panelId: values.panelId }),
			},
		},
	);

	// The image is large, so it's read from OPFS here, not carried in the form values.
	const prepareSubmit: SubmitFunction<FixCharacterCropResult> = async (input) => {
		try {
			input.formData.append('image', await readAssetDataUrl(workflowDeps.assets, imageAssetId));
		} catch {
			// The image was deleted after this form was drawn. Cancel rather than throw:
			// a rejection here is an uncaught error on the page.
			input.cancel();
			return;
		}
		return handleSubmit(input);
	};
</script>

<!-- multipart: the panel image is a data URL, which urlencoding would inflate -->
<form
	method="POST"
	enctype="multipart/form-data"
	action={`?/${FIX_CHARACTER_CROP_ACTION}`}
	use:enhance={prepareSubmit}
>
	{#each Object.entries(values) as [name, value] (name)}
		{#if value !== undefined}
			<input type="hidden" {name} value={encodeFormValue(value)} />
		{/if}
	{/each}

	<Button type="submit" variant="outline" bind:ref={buttonRef}>{label}</Button>
</form>
