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
	import { onDestroy } from 'svelte';
	import ProgressDialog from '#lib/components/progressDialog/ProgressDialog.svelte';
	import { createProgressDialog } from '#lib/components/progressDialog/progress-dialog.svelte.ts';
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

	// The dialog opens over the crop dialog this form sits in; focus goes back to Fix crop (REQ-449-4).
	const dialog = createProgressDialog({
		starter: () => submitButton,
		failureTitle: () => m.generationFailedCropTitle(),
	});

	// Leaving the comic page aborts the crop fix in the browser, as the cover does (REQ-414-6).
	onDestroy(() => dialog.cancel());

	const handleSubmit = enhanceAction<FixCharacterCropResult>(
		m.fixingCropTitle(),
		async ({ data, update }) => {
			expectWorkflow(await fixCharacterCrop(workflowDeps, data));
			await update();
		},
		{
			progress: dialog.progress,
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

<!-- Outside the form: the dialog's Cancel button must not submit it. -->
<ProgressDialog
	open={dialog.open}
	startedAt={dialog.generation?.startedAt ?? 0}
	title={m.fixingCropTitle()}
	progressLabel={m.fixingCropProgress()}
	note={m.quickGenerationNote()}
	announcement={m.fixingCropAnnouncement()}
	onCancel={() => dialog.cancel()}
	failure={dialog.failure}
	onRetry={() => dialog.retry()}
	onDismiss={() => dialog.dismiss()}
/>
