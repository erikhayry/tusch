<script lang="ts" module>
	export const PanelTestId = 'panel-test-id';
</script>

<script lang="ts">
	import { Toggle } from '#lib/components/ui/toggle/index.js';
	import RectangleHorizontalIcon from '@lucide/svelte/icons/rectangle-horizontal';
	import RectangleVerticalIcon from '@lucide/svelte/icons/rectangle-vertical';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { focusAfterUpdate } from '#lib/forms/focus-after-update.ts';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import {
		getCharacterImageForPanel,
		getCharacterReferenceGroups,
		getCharacterName,
		getImageFormat,
		isWrittenComic,
	} from '#lib/features/comics/client/comic-selectors.ts';
	import { comicStore } from '#lib/features/comics/client/comic-store.svelte.ts';
	import { toCreatePanelImageValues } from '#lib/features/panels/contracts/createPanelImage.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { missingVariantFor, primaryVariant, storedVariants } from '#lib/types/image-variants.ts';
	import { ImageVariantEnum, type ImageVariant } from '#lib/types/index.ts';
	import { DB_ITEM_TYPE } from '#lib/utils/db/dbTypes.ts';
	import AddCaptionForm from '../forms/addCaptionForm/AddCaptionForm.svelte';
	import AddSpeechBubbleForm from '../forms/addSpeechBubbleForm/AddSpeechBubbleForm.svelte';
	import CreatePanelImageForm from '../forms/createPanelImageForm/CreatePanelImageForm.svelte';
	import EditSceneForm from '../forms/editSceneForm/EditSceneForm.svelte';
	import DeleteItemForm from '../forms/deleteItemForm/DeleteItemForm.svelte';
	import RemovePanelImageVariantForm from '../forms/removePanelImageVariantForm/RemovePanelImageVariantForm.svelte';
	import RestorePanelImageForm from '../forms/restorePanelImageForm/RestorePanelImageForm.svelte';
	import UploadPanelImageForm from '../forms/uploadPanelImageForm/UploadPanelImageForm.svelte';
	import Image from '../image/Image.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import Heading from '../relativeHeading/Heading.svelte';
	import Section from '../relativeHeading/Section.svelte';
	import FieldActions from './components/fieldActions/FieldActions.svelte';
	import { SEASON_LABELS, TIME_OF_DAY_LABELS } from '../setting/settingLabels.ts';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import { type PanelProps } from './panelTypes';

	let {
		number,
		totalNumberOfPanels,
		panel,
		comicId,
		style,
		customStyle,
		comicInstructions,
		characters,
		afterDeletePanelId,
	}: PanelProps = $props();

	const characterReferences = $derived(
		getCharacterReferenceGroups(comicStore.comics, comicId, panel.id),
	);
	const imageFormat = $derived(getImageFormat(comicStore.comics, comicId));
	// A written comic's scene is edited here and it has speech bubbles to add (REQ-524).
	const written = $derived(isWrittenComic(comicStore.comics, comicId));
	// A written panel may have no time, season or year: the badges show only what is there.
	const hasWhen = $derived(
		panel.timeOfDay !== undefined || panel.season !== undefined || panel.year !== undefined,
	);

	/**
	 * A one-format comic has a Portrait/Landscape switch (REQ-279-1). It starts on the
	 * format's variant and only changes which stored variant is shown; the format stays.
	 */
	let picked = $state<{ panelId: string; variant: ImageVariant }>();
	const formatVariant = $derived(imageFormat === 'both' ? undefined : imageFormat);
	const shownVariant = $derived(picked?.panelId === panel.id ? picked.variant : formatVariant);
	const visibleVariants = $derived(
		panel.image
			? storedVariants(panel.image).filter(
					({ variant }) => shownVariant === undefined || variant === shownVariant,
				)
			: [],
	);
	/** The variant the format (or the switch) asks for that the image lacks (REQ-279-1). */
	const missingVariant = $derived.by(() => {
		if (!panel.image) {
			return undefined;
		}
		if (shownVariant === undefined) {
			return missingVariantFor(panel.image, imageFormat);
		}
		return visibleVariants.length === 0 ? shownVariant : undefined;
	});

	const VARIANT_LABELS: Record<ImageVariant, () => string> = {
		portrait: () => m.portraitImage(),
		landscape: () => m.landscapeImage(),
	};
	const CREATE_LABELS: Record<ImageVariant, () => string> = {
		portrait: () => m.createPortraitImage(),
		landscape: () => m.createLandscapeImage(),
	};
	const REMOVE_LABELS: Record<ImageVariant, () => string> = {
		portrait: () => m.removePortraitImage(),
		landscape: () => m.removeLandscapeImage(),
	};

	let generateImageButton = $state<HTMLButtonElement>();
	let addImageButton = $state<HTMLButtonElement>();
	let createVariantButton = $state<HTMLButtonElement>();
	/** The panel whose image the user last uploaded; its status line says so until another change. */
	let uploadedPanelId = $state<string>();

	/**
	 * Deleting unmounts this panel's data before the form's callback runs, so the page
	 * it should open is read when the form is submitted.
	 */
	let deletedNextPanelId: string | undefined;
</script>

<Section class="panel" data-testId={PanelTestId}>
	<p class="m-0 text-muted-foreground">{m.panelOfTotal({ number, total: totalNumberOfPanels })}</p>
	<Heading tabindex={-1}>{panel.editorialTitle || m.panel({ number })}</Heading>

	<!-- Two columns from 48em (image, cards), one without an image or with one variant. Room
	     for the fixed Prev/Next bar below 48em. -->
	<div
		class={[
			'grid gap-6 pb-18 md:items-start md:pb-0',
			panel.image && visibleVariants.length !== 1 && 'md:grid-cols-2',
		]}
	>
		{#if panel.image}
			<!-- Portrait and landscape side by side from 48em: widths about 3:4. -->
			<div
				class={[
					'pictures grid gap-4 [&_img]:h-auto [&_img]:w-full',
					visibleVariants.length === 2 ? 'md:grid-cols-[3fr_4fr]' : 'max-w-80',
				]}
			>
				{#each visibleVariants as { variant, asset } (variant)}
					<figure class="m-0 min-w-0">
						<Image image={asset} alt={panel.image.alt} />
						<figcaption>{VARIANT_LABELS[variant]()}</figcaption>
					</figure>
				{/each}
			</div>
		{/if}

		<div class="grid min-w-0 content-start gap-6">
			<Card.Root size="sm">
				<Card.Content>
					<Section class="grid content-start gap-4">
						<Heading class="m-0">{m.scene()}</Heading>
						<p class="m-0">{panel.visualDescription}</p>
						{#if written}
							<EditSceneForm {comicId} panelId={panel.id} scene={panel.visualDescription} />
						{/if}
						{#if hasWhen}
							<p class="m-0 flex flex-wrap gap-2">
								{#if panel.timeOfDay}
									<Badge variant="outline">
										{m.timeOfDay()}: {TIME_OF_DAY_LABELS[panel.timeOfDay]()}
									</Badge>
								{/if}
								{#if panel.season}
									<Badge variant="outline">{m.season()}: {SEASON_LABELS[panel.season]()}</Badge>
								{/if}
								{#if panel.year}
									<Badge variant="outline">{m.year()}: {panel.year}</Badge>
								{/if}
							</p>
						{/if}
					</Section>
				</Card.Content>
			</Card.Root>

			<Card.Root size="sm">
				<Card.Content>
					<Section class="grid content-start gap-4">
						<Heading class="m-0">{m.generateImage()}</Heading>
						{#if panel.image === undefined}
							<CreatePanelImageForm
								panelNumber={number}
								panelTitle={panel.editorialTitle}
								label={m.addImage()}
								{characterReferences}
								values={toCreatePanelImageValues(
									comicId,
									panel,
									characters,
									style,
									imageFormat,
									customStyle,
									comicInstructions,
								)}
								bind:submitButton={addImageButton}
							/>
							<Separator />
							<UploadPanelImageForm
								{comicId}
								panelId={panel.id}
								onSuccess={() => (uploadedPanelId = panel.id)}
							/>
						{:else}
							{#if formatVariant}
								<div class="flex flex-wrap gap-2">
									{#each ImageVariantEnum.options as variant (variant)}
										<!-- An icon, not the word: the name is the label, and the word stays a caption. -->
										<Toggle
											variant="outline"
											aria-label={VARIANT_LABELS[variant]()}
											title={VARIANT_LABELS[variant]()}
											pressed={shownVariant === variant}
											onPressedChange={() => (picked = { panelId: panel.id, variant })}
										>
											{#if variant === ImageVariantEnum.enum.portrait}
												<RectangleVerticalIcon aria-hidden="true" />
											{:else}
												<RectangleHorizontalIcon aria-hidden="true" />
											{/if}
										</Toggle>
									{/each}
								</div>
							{/if}
							{#if missingVariant}
								<!-- While a variant is missing, only that variant is offered: the two forms
						     would both have an instructions field, and regenerating replaces both. -->
								<CreatePanelImageForm
									panelNumber={number}
									panelTitle={panel.editorialTitle}
									label={CREATE_LABELS[missingVariant]()}
									baseImage={primaryVariant(panel.image)?.asset.src}
									{characterReferences}
									values={toCreatePanelImageValues(
										comicId,
										panel,
										characters,
										style,
										missingVariant,
										customStyle,
										comicInstructions,
									)}
									bind:submitButton={createVariantButton}
									onSuccess={() => focusAfterUpdate(() => generateImageButton)}
								/>
							{:else}
								<CreatePanelImageForm
									panelNumber={number}
									panelTitle={panel.editorialTitle}
									label={m.generateNewImage()}
									imageName={primaryVariant(panel.image)?.asset.src}
									imageVariant={primaryVariant(panel.image)?.variant}
									{characterReferences}
									values={toCreatePanelImageValues(
										comicId,
										panel,
										characters,
										style,
										imageFormat,
										customStyle,
										comicInstructions,
									)}
									bind:submitButton={generateImageButton}
								/>
							{/if}
							<Separator />
							<div class="image-actions flex flex-wrap items-center gap-2">
								{#if storedVariants(panel.image).length === 2}
									{#each storedVariants(panel.image) as { variant } (variant)}
										<RemovePanelImageVariantForm
											label={REMOVE_LABELS[variant]()}
											{comicId}
											panelId={panel.id}
											{variant}
											onSuccess={() =>
												focusAfterUpdate(() => createVariantButton ?? generateImageButton)}
										/>
									{/each}
								{:else}
									<DeleteItemForm
										danger
										label={m.removeImage()}
										values={{ type: DB_ITEM_TYPE.enum.panelImage, comicId, panelId: panel.id }}
										onSuccess={() => focusAfterUpdate(() => addImageButton)}
									/>
								{/if}
								<UploadPanelImageForm
									{comicId}
									panelId={panel.id}
									onSuccess={() => (uploadedPanelId = panel.id)}
								/>
								{#if panel.previousImage}
									<RestorePanelImageForm
										{comicId}
										panelId={panel.id}
										onSuccess={() => focusAfterUpdate(() => generateImageButton)}
									/>
								{/if}
							</div>
						{/if}
						<!-- Always rendered, outside the branches: an upload moves the form to the other branch. -->
						<p role="status" class="m-0 text-sm text-muted-foreground">
							{uploadedPanelId === panel.id ? m.imageUploaded() : ''}
						</p>
					</Section>
				</Card.Content>
			</Card.Root>

			<Card.Root size="sm">
				<Card.Content>
					<Section class="grid content-start gap-4">
						<Heading id="panel-caption" tabindex={-1} class="m-0">{m.captions()}</Heading>
						<ul aria-labelledby="panel-caption" class="m-0 grid gap-2 ps-4">
							{#each panel.captions as caption, index (index)}
								<li>
									<FieldActions
										values={{
											type: DB_ITEM_TYPE.enum.captions,
											comicId,
											panelId: panel.id,
											index,
											value: caption,
										}}
										visibleText={caption}
										editActionLabel={m.editCaption}
										removeActionLabel={m.deleteCaption}
										listId="panel-caption"
										saveActionLabel={m.saveCaption}
									/>
								</li>
							{/each}
						</ul>
						<AddCaptionForm {comicId} panelId={panel.id} />
					</Section>
				</Card.Content>
			</Card.Root>

			<Card.Root size="sm">
				<Card.Content>
					<Section class="grid content-start gap-4">
						<Heading id="panel-dialogue" tabindex={-1} class="m-0">{m.dialogues()}</Heading>
						<!-- A row per line of dialogue: avatar and speaker, then the text and its actions. -->
						<ul class="m-0 grid list-none gap-2 p-0" aria-labelledby="panel-dialogue">
							{#each panel.dialogue as dialogue, index (dialogue)}
								<li class="flex flex-wrap items-center gap-2">
									<Image
										class="size-6 rounded-full object-cover md:size-7"
										image={getCharacterImageForPanel(
											comicStore.comics,
											comicId,
											panel.id,
											dialogue.characterId,
										)}
										alt={m.characterHead({
											name:
												getCharacterName(comicStore.comics, comicId, dialogue.characterId) ?? '',
										})}
									/>
									<p class="m-0 font-semibold text-chart-4">
										{getCharacterName(comicStore.comics, comicId, dialogue.characterId)}
									</p>
									<FieldActions
										values={{
											type: DB_ITEM_TYPE.enum.dialogue,
											comicId,
											panelId: panel.id,
											index,
											value: dialogue.text,
										}}
										visibleText={dialogue.text}
										editActionLabel={m.editDialogue}
										removeActionLabel={m.deleteDialogue}
										listId="panel-dialogue"
										saveActionLabel={m.saveDialogue}
									/>
								</li>
							{/each}
						</ul>
						{#if written && characters.length > 0}
							<AddSpeechBubbleForm {comicId} panelId={panel.id} {characters} />
						{/if}
					</Section>
				</Card.Content>
			</Card.Root>
		</div>
	</div>

	<!-- Submitting captures the target: the delete unmounts this page's data before onSuccess. -->
	<div class="flex justify-start" onsubmitcapture={() => (deletedNextPanelId = afterDeletePanelId)}>
		<DeleteItemForm
			danger
			label={m.deletePanel({ number })}
			values={{ type: DB_ITEM_TYPE.enum.panels, comicId, panelId: panel.id }}
			onSuccess={() => {
				void goto(
					deletedNextPanelId
						? resolve(localizedHref(`/comic/${comicId}/${deletedNextPanelId}`))
						: resolve(localizedHref(`/comic/${comicId}`)),
				);
			}}
		/>
	</div>
</Section>
