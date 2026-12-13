<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { readAssetDataUrl } from '#lib/client/assets/read-data-url.ts';
	import { AiNotificationKindEnum } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
	import { commitCreatedCoverVariant } from '#lib/features/comics/client/workflows/commit-created-cover-variant.ts';
	import { commitGeneratedCover } from '#lib/features/comics/client/workflows/commit-generated-cover.ts';
	import {
		CREATE_COVER_IMAGE_ACTION,
		type CreateCoverImageResult,
	} from '#lib/features/comics/contracts/createCoverImage.ts';
	import { EXISTING_IMAGE_VALUE_KEY } from '#lib/features/panels/contracts/createPanelImage.ts';
	import { withGlobalInstructions } from '#lib/features/settings/client/global-instructions.ts';
	import { enhanceAction } from '#lib/forms/enhance-action.ts';
	import { encodeFormValue } from '#lib/forms/form-data.ts';
	import { generatingVariantsLabel } from '#lib/forms/generating-variants.ts';
	import { variantFailedMessage } from '#lib/forms/variant-failure.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { ImageVariantEnum } from '#lib/types/index.ts';
	import {
		IMAGE_FORMAT_VALUE_KEY,
		IMAGE_VALUE_KEY,
		INCLUDE_IMAGE_VALUE_KEY,
		INSTRUCTIONS_VALUE_KEY,
	} from '#lib/utils/db/dbTypes.ts';
	import { onDestroy } from 'svelte';
	import ProgressDialog from '../../progressDialog/ProgressDialog.svelte';
	import { createProgressDialog } from '../../progressDialog/progress-dialog.svelte.ts';
	import type { CreateCoverImageFormProps } from './createCoverImageFormTypes';

	let {
		label,
		values,
		baseImage,
		imageName,
		imageVariant = ImageVariantEnum.enum.portrait,
		onSuccess,
		submitButton = $bindable(),
	}: CreateCoverImageFormProps & { submitButton?: HTMLButtonElement } = $props();
	// The library's Button defaults its ref to null, so it can't be bound to this optional prop
	// directly (Svelte rejects binding undefined to a prop with a default).
	let buttonRef: HTMLElement | null = $state(null);
	$effect(() => {
		submitButton = buttonRef instanceof HTMLButtonElement ? buttonRef : undefined;
	});

	// Two cover forms can be on one page (a missing variant and "Generate new cover"), so each
	// instance gets its own ids for the label to point at.
	const uid = $props.id();
	const instructionsId = `${uid}-${INSTRUCTIONS_VALUE_KEY}`;
	const includeImageId = `${uid}-${INCLUDE_IMAGE_VALUE_KEY}`;

	// The dialog shows while a cover is made, in place of the global loader (REQ-414-1). Focus goes
	// back to the button that started it, or the cover heading once that button is gone (REQ-414-3).
	const dialog = createProgressDialog({
		starter: () => submitButton,
		fallback: (starter) =>
			starter?.closest('section')?.querySelector<HTMLHeadingElement>('h1, h2, h3, h4, h5, h6') ??
			undefined,
		failureTitle: () => m.generationFailedCoverTitle(),
	});

	// Leaving the comic page aborts the cover in the browser, with no prompt (REQ-414-6).
	onDestroy(() => dialog.cancel());

	const variantsLabel = $derived(generatingVariantsLabel(values[IMAGE_FORMAT_VALUE_KEY]));

	const handleSubmit = withGlobalInstructions(
		enhanceAction<CreateCoverImageResult>(
			m.generatingCoverTitle(),
			async ({ data, update, showError }) => {
				// A variant added next to the one the cover has keeps the restore point (REQ-413-3).
				expectWorkflow(
					await (baseImage
						? commitCreatedCoverVariant(workflowDeps, data)
						: commitGeneratedCover(workflowDeps, data)),
				);
				// The variant that succeeded is saved; say which one wasn't made (REQ-011).
				if (data.failedVariant) {
					showError(variantFailedMessage(data.failedVariant));
				}
				await update();
				onSuccess?.();
			},
			{
				progress: dialog.progress,
				notify: {
					kind: AiNotificationKindEnum.enum.cover,
					target: () => ({ comicId: values.comic.id }),
				},
			},
		),
	);

	/** The variant the cover has is sent as the reference, so the new one matches it (REQ-280-1). */
	const prepareSubmit: SubmitFunction<CreateCoverImageResult> = async (input) => {
		if (baseImage) {
			try {
				input.formData.append(
					EXISTING_IMAGE_VALUE_KEY,
					await readAssetDataUrl(workflowDeps.assets, baseImage),
				);
			} catch {
				// The base file was deleted after this form was drawn, so there is no variant to
				// match. Cancel rather than throw: a rejection here is an uncaught error on the page.
				input.cancel();
				return;
			}
		}
		return handleSubmit(input);
	};

	// The preview keeps the orientation of the image it shows, at the same 2:3 or 3:2 box.
	const previewSize = $derived(
		imageVariant === ImageVariantEnum.enum.landscape
			? { width: 75, height: 50 }
			: { width: 50, height: 75 },
	);

	let imageUrl = $state<string | null>(null);

	$effect(() => {
		if (imageName) {
			// The preview is only a picture of the image: a missing file shows none, not an error.
			readAssetDataUrl(workflowDeps.assets, imageName).then(
				(url) => {
					imageUrl = url;
				},
				() => {
					imageUrl = null;
				},
			);
		}
	});
</script>

<!-- multipart: the reference image is a large data URL, and urlencoding would inflate it -->
<form
	class="flex flex-col gap-3"
	method="POST"
	enctype="multipart/form-data"
	action={`?/${CREATE_COVER_IMAGE_ACTION}`}
	use:enhance={prepareSubmit}
>
	{#each Object.entries(values) as entry (entry[0])}
		<input type="hidden" name={entry[0]} value={encodeFormValue(entry[1])} />
	{/each}

	{#if imageName}
		<img
			class="self-start"
			width={previewSize.width}
			height={previewSize.height}
			src={imageUrl}
			alt=""
		/>
		<input type="hidden" name={IMAGE_VALUE_KEY} value={imageUrl} />
		<Field.Field orientation="horizontal">
			<Checkbox id={includeImageId} name={INCLUDE_IMAGE_VALUE_KEY} />
			<Field.Label for={includeImageId}>{m.includeImage()}</Field.Label>
		</Field.Field>
	{/if}

	<Field.Field>
		<Field.Label for={instructionsId}>{m.instructions()}</Field.Label>
		<Textarea id={instructionsId} name={INSTRUCTIONS_VALUE_KEY} rows={5} />
	</Field.Field>

	<Button type="submit" class="self-start" bind:ref={buttonRef}>{label}</Button>
</form>

<!-- Outside the form: its Cancel button must not submit it. -->
{#snippet variantsSubtitle()}
	{variantsLabel}
{/snippet}
<ProgressDialog
	open={dialog.open}
	startedAt={dialog.generation?.startedAt ?? 0}
	title={m.generatingCoverTitle()}
	progressLabel={m.generatingCoverProgress()}
	note={m.generatingCoverNote()}
	announcement={m.generatingCoverAnnouncement()}
	subtitle={variantsSubtitle}
	onCancel={() => dialog.cancel()}
	failure={dialog.failure}
	onRetry={() => dialog.retry()}
	onDismiss={() => dialog.dismiss()}
/>
