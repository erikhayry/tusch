<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Toggle } from '#lib/components/ui/toggle/index.js';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { AiNotificationKindEnum } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { readAssetDataUrl } from '#lib/client/assets/read-data-url.ts';
	import { scalePhoto } from '#lib/client/photo/scale-photo.ts';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { expectWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
	import { commitCreatedPanelImageVariant } from '#lib/features/panels/client/workflows/commit-created-panel-image-variant.ts';
	import { commitGeneratedPanelImage } from '#lib/features/panels/client/workflows/commit-generated-panel-image.ts';
	import {
		CHARACTER_REFERENCES_KEY,
		CREATE_PANEL_IMAGE_ACTION,
		EXISTING_IMAGE_VALUE_KEY,
		PHOTO_IMAGE_KEY,
		PhotoTypeSchema,
		type CharacterReference,
		type CreatePanelImageResult,
	} from '#lib/features/panels/contracts/createPanelImage.ts';
	import { withGlobalInstructions } from '#lib/features/settings/client/global-instructions.ts';
	import { enhanceAction, type SubmissionProgress } from '#lib/forms/enhance-action.ts';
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

	import Image from '../../image/Image.svelte';
	import ProgressDialog from '../../progressDialog/ProgressDialog.svelte';
	import { createProgressDialog } from '../../progressDialog/progress-dialog.svelte.ts';
	import type { CreatePanelImageFormProps } from './createPanelImageFormTypes';

	let {
		label,
		values,
		panelNumber,
		panelTitle,
		imageName,
		imageVariant = ImageVariantEnum.enum.portrait,
		characterReferences,
		baseImage,
		onSuccess,
		submitButton = $bindable(),
	}: CreatePanelImageFormProps & { submitButton?: HTMLButtonElement } = $props();
	// The library's Button defaults its ref to null, so it can't be bound to this optional prop
	// directly (Svelte rejects binding undefined to a prop with a default).
	let buttonRef: HTMLElement | null = $state(null);
	$effect(() => {
		submitButton = buttonRef instanceof HTMLButtonElement ? buttonRef : undefined;
	});
	const uid = $props.id();

	// The dialog shows while a request runs, in place of the global loader (REQ-301-1). Focus goes
	// back to the button that started the image, or the panel heading if that is gone (REQ-301-2).
	// The panel heading is the first heading in the panel's section, before the form.
	const dialog = createProgressDialog({
		starter: () => submitButton,
		fallback: (starter) =>
			starter
				?.closest('section.panel')
				?.querySelector<HTMLHeadingElement>('h1, h2, h3, h4, h5, h6') ?? undefined,
	});
	const progress: SubmissionProgress = dialog.progress;

	// Leaving the panel aborts its request in the browser, with no prompt (REQ-301-4).
	onDestroy(() => dialog.cancel());

	const variantsLabel = $derived(generatingVariantsLabel(values[IMAGE_FORMAT_VALUE_KEY]));

	const handleSubmit = withGlobalInstructions(
		enhanceAction<CreatePanelImageResult>(
			m.loadingCreatePanelImage(),
			async ({ data, update, showError }) => {
				expectWorkflow(
					await (baseImage
						? commitCreatedPanelImageVariant(workflowDeps, data)
						: commitGeneratedPanelImage(workflowDeps, data)),
				);
				// The image that succeeded is saved; say which one wasn't made (REQ-103-3).
				if (data.failedVariant) {
					showError(variantFailedMessage(data.failedVariant));
				}
				await update();
				// The references and the photo were used up by this image: start the next one with none.
				chosenReferences = {};
				clearPhoto();
				onSuccess?.();
			},
			{
				progress,
				notify: {
					kind: AiNotificationKindEnum.enum.panelImage,
					target: () => ({ comicId: values.comicId, panelId: values.panel.id }),
				},
			},
		),
	);

	// The preview keeps the orientation of the image it shows, at the same 2:3 or 3:2 box.
	const previewSize = $derived(
		imageVariant === ImageVariantEnum.enum.landscape
			? { width: 75, height: 50 }
			: { width: 50, height: 75 },
	);

	const referenceFieldName = (characterId: string) => `reference-${characterId}`;

	/** One reference per character, by crop id (REQ-100-2); pressing a toggle again clears it. */
	let chosenReferences = $state<Record<string, string | undefined>>({});

	function chosenOption(group: (typeof characterReferences)[number]) {
		const imageId = chosenReferences[group.characterId];
		return group.options.find((option) => option.imageId === imageId);
	}

	function toggleReference(characterId: string, imageId: string) {
		chosenReferences[characterId] = chosenReferences[characterId] === imageId ? undefined : imageId;
	}

	/**
	 * The radios only carry crop ids. The chosen full-body crops are read from
	 * OPFS here, so the request stays small however many options are offered.
	 */
	const prepareSubmit: SubmitFunction<CreatePanelImageResult> = async (input) => {
		try {
			// One entry per chosen character, so the prompt can say whose look each crop shows (REQ-412-1).
			const references: CharacterReference[] = [];
			for (const group of characterReferences) {
				const name = referenceFieldName(group.characterId);
				const chosenId = input.formData.get(name);
				input.formData.delete(name);
				const chosen = group.options.find(({ imageId }) => imageId === chosenId);
				if (chosen) {
					references.push({
						characterId: group.characterId,
						characterName: group.characterName,
						image: await readAssetDataUrl(workflowDeps.assets, chosen.full.src),
					});
				}
			}
			if (references.length > 0) {
				input.formData.append(CHARACTER_REFERENCES_KEY, JSON.stringify(references));
			}
			if (baseImage) {
				input.formData.append(
					EXISTING_IMAGE_VALUE_KEY,
					await readAssetDataUrl(workflowDeps.assets, baseImage),
				);
			}
		} catch {
			// A file this form names was deleted after it was drawn. Cancel rather than throw:
			// a rejection here is an uncaught error on the page.
			input.cancel();
			return;
		}
		if (photo) {
			input.formData.append(PHOTO_IMAGE_KEY, photo);
		}
		return handleSubmit(input);
	};

	const PHOTO_ACCEPT = PhotoTypeSchema.options.join(',');

	/** The scaled photo for the next request only (REQ-354); never stored. */
	let photo = $state<string | undefined>(undefined);
	let photoInvalid = $state(false);
	let photoInput: HTMLInputElement | null = $state(null);

	function clearPhoto() {
		photo = undefined;
		photoInvalid = false;
		// Empties the file input too, so the form holds no photo after it is removed or used.
		if (photoInput) {
			photoInput.value = '';
		}
	}

	async function attachPhoto() {
		const file = photoInput?.files?.[0];
		photo = undefined;
		photoInvalid = false;
		if (!file) {
			return;
		}

		const scaled = await scalePhoto(file);
		// The user may have picked another file or removed this one while it was scaled.
		if (photoInput?.files?.[0] !== file) {
			return;
		}
		if (scaled === undefined) {
			// Cleared first: clearPhoto() also resets the error flag.
			clearPhoto();
			photoInvalid = true;
			return;
		}
		photo = scaled;
	}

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

<!-- multipart: the reference images are large data URLs that urlencoding would inflate -->
<form
	method="POST"
	enctype="multipart/form-data"
	action={`?/${CREATE_PANEL_IMAGE_ACTION}`}
	use:enhance={prepareSubmit}
>
	{#each Object.entries(values) as entry (entry[0])}
		<input type="hidden" name={entry[0]} value={encodeFormValue(entry[1])} />
	{/each}

	{#if imageName}
		<img width={previewSize.width} height={previewSize.height} src={imageUrl} alt="" />
		<input type="hidden" name={IMAGE_VALUE_KEY} value={imageUrl} />
		<Field.Field orientation="horizontal" class="mt-3">
			<Checkbox id={INCLUDE_IMAGE_VALUE_KEY} name={INCLUDE_IMAGE_VALUE_KEY} />
			<Field.Label for={INCLUDE_IMAGE_VALUE_KEY}>{m.includeImage()}</Field.Label>
		</Field.Field>
	{/if}

	{#each characterReferences as group (group.characterId)}
		{@const chosen = chosenOption(group)}
		<Field.Set class="mt-3">
			<Field.Legend variant="label">
				{m.characterReference({ character: group.characterName })}
			</Field.Legend>
			<!-- The form reads this field, so the buttons below stay out of the submitted data. -->
			<input
				type="hidden"
				name={referenceFieldName(group.characterId)}
				value={chosen?.imageId ?? ''}
			/>
			{#if chosen}
				<Field.Description>{m.referencesSelected({ count: 1 })}</Field.Description>
			{/if}
			<div class="reference-row">
				{#each group.options as option (option.imageId)}
					<Toggle
						variant="outline"
						class="reference size-11 shrink-0 overflow-hidden p-0 data-[state=on]:border-3 data-[state=on]:border-foreground"
						pressed={chosen?.imageId === option.imageId}
						aria-label={m.characterReferenceOption({
							character: group.characterName,
							number: option.panelNumber,
						})}
						onPressedChange={() => toggleReference(group.characterId, option.imageId)}
					>
						<Image image={option.head} alt="" />
					</Toggle>
				{/each}
			</div>
		</Field.Set>
	{/each}

	<!-- Not on the "missing variant" form: it draws from the variant the panel already has (REQ-279-1). -->
	{#if !baseImage}
		<div class="photo">
			<!-- No name: the photo is appended in prepareSubmit, scaled, not as the picked file. -->
			<Field.Field>
				<Field.Label for="{uid}-photo">{m.attachPhoto()}</Field.Label>
				<Input
					id="{uid}-photo"
					type="file"
					accept={PHOTO_ACCEPT}
					bind:ref={photoInput}
					onchange={attachPhoto}
				/>
			</Field.Field>
			{#if photo}
				<img class="photo-preview" src={photo} alt={m.attachedPhotoAlt()} />
				<Button type="button" variant="outline" class="justify-self-start" onclick={clearPhoto}>
					{m.removePhoto()}
				</Button>
			{/if}
			{#if photoInvalid}
				<p class="photo-error" role="alert">{m.attachPhotoInvalid()}</p>
			{/if}
		</div>
	{/if}

	<Field.Field class="mt-3">
		<Field.Label for={INSTRUCTIONS_VALUE_KEY}>{m.instructions()}</Field.Label>
		<Textarea id={INSTRUCTIONS_VALUE_KEY} name={INSTRUCTIONS_VALUE_KEY} rows={5} />
	</Field.Field>

	<Button type="submit" class="mt-3" bind:ref={buttonRef}>{label}</Button>
</form>

<!-- Outside the form: its Cancel button must not submit it. -->
{#snippet panelSubtitle()}
	{m.panel({ number: panelNumber })}
	{#if panelTitle}
		<span aria-hidden="true">·</span>
		{panelTitle}
	{/if}
	<span aria-hidden="true">·</span>
	{variantsLabel}
{/snippet}
<ProgressDialog
	open={dialog.generation !== undefined}
	startedAt={dialog.generation?.startedAt ?? 0}
	title={m.generatingImageTitle()}
	progressLabel={m.generatingImageProgress()}
	note={m.generatingImageNote()}
	announcement={m.generatingImageAnnouncement()}
	subtitle={panelSubtitle}
	onCancel={() => dialog.cancel()}
/>

<style>
	/* A file input's own width doesn't shrink, so it is capped to the column (320 px, REQ-040). */
	.photo {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-2);
	}

	.photo-preview {
		justify-self: start;
		block-size: var(--control-min-size);
		inline-size: auto;
		object-fit: contain;
	}

	.photo-error {
		margin: 0;
		color: var(--color-danger);
	}

	/* Scrolls sideways inside its own box; the padding keeps focus rings from being cut off. */
	.reference-row {
		display: flex;
		gap: var(--space-2);
		overflow-x: auto;
		padding: var(--space-2);
	}

	:global(.reference img) {
		inline-size: 100%;
		block-size: 100%;
		object-fit: cover;
	}
</style>
