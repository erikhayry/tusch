<script lang="ts">
	import { resolve } from '$app/paths';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { COMIC_INSTRUCTIONS_VALUE_KEY } from '#lib/features/comics/contracts/comicInstructions.ts';
	import { toCoverPrompt } from '#lib/features/comics/contracts/createCoverImage.ts';
	import { panelCountsLine, styleName } from '#lib/features/comics/client/comic-selectors.ts';
	import { boxLookStylesOf } from '#lib/components/panelBoxes/boxLooks.ts';
	import { toCreatePanelValues } from '#lib/features/panels/contracts/createPanel.ts';
	import { m } from '#lib/paraglide/messages.js';
	import {
		imageFormatOf,
		missingVariantFor,
		primaryVariant,
		storedVariants,
	} from '#lib/types/image-variants.ts';
	import type { ImageFormat, ImageVariant } from '#lib/types/index.ts';
	import { focusAfterUpdate } from '#lib/forms/focus-after-update.ts';
	import { DB_ITEM_TYPE, IMAGE_FORMAT_VALUE_KEY } from '#lib/utils/db/dbTypes.ts';
	import { pagesOf } from '#lib/types/comic-pages.ts';
	import MovePanelForm from '../forms/movePanelForm/MovePanelForm.svelte';
	import { moveDestinations } from '../forms/movePanelForm/moveDestinations.ts';
	import Character from '../charachter/Character.svelte';
	import CreateCoverImageForm from '../forms/createCoverImageForm/CreateCoverImageForm.svelte';
	import AddCharacterForm from '../forms/addCharacterForm/AddCharacterForm.svelte';
	import AddWrittenPanelForm from '../forms/addWrittenPanelForm/AddWrittenPanelForm.svelte';
	import CreatePanelForm from '../forms/createPanelForm/CreatePanelForm.svelte';
	import DeleteItemForm from '../forms/deleteItemForm/DeleteItemForm.svelte';
	import BoxLooksForm from '../forms/boxLooksForm/BoxLooksForm.svelte';
	import ImageFormatForm from '../forms/imageFormatForm/ImageFormatForm.svelte';
	import RemoveCoverVariantForm from '../forms/removeCoverVariantForm/RemoveCoverVariantForm.svelte';
	import RestoreCoverForm from '../forms/restoreCoverForm/RestoreCoverForm.svelte';
	import UploadCoverForm from '../forms/uploadCoverForm/UploadCoverForm.svelte';
	import Image from '../image/Image.svelte';
	import { AspectRatio } from '#lib/components/ui/aspect-ratio/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import PagesForm from '../forms/pagesForm/PagesForm.svelte';
	import PanelThumbnail from '../panel/PanelThumbnail.svelte';
	import Heading from '../relativeHeading/Heading.svelte';
	import Section from '../relativeHeading/Section.svelte';
	import Setting from '../setting/Setting.svelte';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import { type ComicProps } from './comicTypes';

	let { comic }: ComicProps = $props();

	const imageFormat = $derived(imageFormatOf(comic));
	const placedPages = $derived(pagesOf(comic));
	/** Each page's slots and side by panel, for the Pages card (REQ-593). */
	const pages = $derived(
		placedPages.map(({ number, layout, slots, side }) => ({
			number,
			layout,
			slots: slots.map((placed) =>
				placed ? { id: placed.panel.id, number: placed.index + 1 } : null,
			),
			side: side.map(({ panel, index }) => ({ id: panel.id, number: index + 1 })),
		})),
	);
	/** The panels on a page's side: not read, so their card says so (REQ-593-5). */
	const sidePanelIds = $derived(
		new Set(placedPages.flatMap(({ side }) => side.map(({ panel }) => panel.id))),
	);
	const primary = $derived(primaryVariant(comic.cover));
	/** The cover form's values; the instructions and the reference image come from the form. */
	function coverValues(format: ImageFormat) {
		return {
			comic: toCoverPrompt(comic),
			...(comic.customStyle === undefined ? {} : { customStyle: comic.customStyle }),
			...(comic.instructions === undefined
				? {}
				: { [COMIC_INSTRUCTIONS_VALUE_KEY]: comic.instructions }),
			[IMAGE_FORMAT_VALUE_KEY]: format,
		};
	}
	let generateButton = $state<HTMLButtonElement>();
	let addCoverButton = $state<HTMLButtonElement>();
	/** Set after the user uploads a cover; the status line says so until another change. */
	let coverUploaded = $state(false);
	/** The variant the format asks for that the cover lacks (REQ-280-1). */
	const missingVariant = $derived(
		comic.cover ? missingVariantFor(comic.cover, imageFormat) : undefined,
	);

	const VARIANT_LABELS: Record<ImageVariant, () => string> = {
		portrait: () => m.portraitImage(),
		landscape: () => m.landscapeImage(),
	};
	const CREATE_LABELS: Record<ImageVariant, () => string> = {
		portrait: () => m.createPortraitCover(),
		landscape: () => m.createLandscapeCover(),
	};
	const REMOVE_LABELS: Record<ImageVariant, () => string> = {
		portrait: () => m.removePortraitCover(),
		landscape: () => m.removeLandscapeCover(),
	};
</script>

<!--
	Five cards (four without characters, and no Pages card without panels), each a Section so its <h2> is one level under the
	page's <h1>. On wide screens the left column holds Cover and Comic settings, the right one
	Panels and Characters, since a comic is read cover first (#473). The cover column is first
	in the DOM too, not moved with order-*, so reading and Tab order follow what you see; below
	the breakpoint the columns stack in this same order.
-->
<div class="overview grid min-w-0 gap-4 md:grid-cols-[22rem_minmax(0,1fr)] md:items-start md:gap-6">
	<div class="column grid min-w-0 content-start gap-4">
		<Card.Root class="min-w-0">
			<Card.Content>
				<Section class="grid content-start gap-4">
					<Heading tabindex={-1} class="m-0">{m.cover()}</Heading>
					{#if comic.cover}
						{#each storedVariants(comic.cover) as { variant, asset } (variant)}
							<figure class="m-0 grid gap-1">
								<Image image={asset} alt={comic.cover.alt} fetchpriority="high" decoding="async" />
								<figcaption class="text-sm text-muted-foreground">
									{VARIANT_LABELS[variant]()}
								</figcaption>
							</figure>
						{/each}
						{#if missingVariant}
							<CreateCoverImageForm
								label={CREATE_LABELS[missingVariant]()}
								baseImage={primaryVariant(comic.cover)?.asset.src}
								values={coverValues(missingVariant)}
								onSuccess={() => focusAfterUpdate(() => generateButton)}
							/>
							<Separator />
						{/if}
						<!-- Regenerating keeps the cover it replaces as the restore point (REQ-413-3). -->
						<CreateCoverImageForm
							label={m.generateNewCover()}
							imageName={primary?.asset.src}
							imageVariant={primary?.variant}
							values={coverValues(imageFormat)}
							bind:submitButton={generateButton}
						/>
						<Separator />
						<!-- The cover's other actions belong together: one row that wraps. -->
						<div class="flex flex-wrap items-center gap-2">
							{#if storedVariants(comic.cover).length === 2}
								{#each storedVariants(comic.cover) as { variant } (variant)}
									<RemoveCoverVariantForm
										label={REMOVE_LABELS[variant]()}
										comicId={comic.id}
										{variant}
									/>
								{/each}
							{:else}
								<DeleteItemForm
									label={m.deleteCover()}
									values={{
										comicId: comic.id,
										type: DB_ITEM_TYPE.enum.coverImage,
									}}
									onSuccess={() => focusAfterUpdate(() => addCoverButton)}
								/>
							{/if}
							<UploadCoverForm comicId={comic.id} onSuccess={() => (coverUploaded = true)} />
							{#if comic.previousCover}
								<RestoreCoverForm
									comicId={comic.id}
									onSuccess={() => focusAfterUpdate(() => generateButton)}
								/>
							{/if}
						</div>
					{:else}
						<CreateCoverImageForm
							values={coverValues(imageFormat)}
							label={m.addCover()}
							bind:submitButton={addCoverButton}
						/>
						<Separator />
						<UploadCoverForm comicId={comic.id} onSuccess={() => (coverUploaded = true)} />
					{/if}
					<p role="status" class="m-0 text-sm text-muted-foreground">
						{coverUploaded ? m.imageUploaded() : ''}
					</p>
				</Section>
			</Card.Content>
		</Card.Root>

		<Card.Root class="min-w-0">
			<Card.Content>
				<Section class="grid content-start gap-4">
					<Heading class="m-0">{m.comicSettings()}</Heading>
					<ImageFormatForm comicId={comic.id} imageFormat={imageFormatOf(comic)} />
					<Separator />
					<BoxLooksForm comicId={comic.id} boxLooks={boxLookStylesOf(comic)} />
					<Separator />
					<dl class="m-0 [&_dd]:ms-0 [&_dd]:mb-4 [&_dt]:font-semibold">
						<dt>{m.comicStyle()}</dt>
						<dd>
							{styleName(comic.style)}
							{#if comic.customStyle}
								<p class="whitespace-pre-wrap">{comic.customStyle}</p>
							{/if}
						</dd>

						{#if comic.instructions}
							<dt>{m.comicSettingsInstructions()}</dt>
							<dd>
								<p class="whitespace-pre-wrap">{comic.instructions}</p>
							</dd>
						{/if}

						<dt>{m.source()}</dt>
						<dd>
							{#if comic.source}
								<a target="_blank" rel="external" href={comic.source}>{comic.source}</a>
							{/if}
							{#if comic.story}
								<p class="whitespace-pre-wrap">{comic.story}</p>
							{/if}
						</dd>
					</dl>

					{#if comic.setting}
						<Heading>{m.setting()}</Heading>
						<Setting setting={comic.setting} />
					{/if}
				</Section>
			</Card.Content>
		</Card.Root>
	</div>

	<div class="column grid min-w-0 content-start gap-4">
		<Card.Root class="min-w-0">
			<Card.Content>
				<Section>
					<Heading id="panels" tabindex={-1} class="mt-0">{m.panels()}</Heading>
					{#if comic.panels.length === 0}
						<!-- No strip and no hint: there is nothing to select or scroll to. -->
						<p class="mb-4 text-sm text-muted-foreground">{m.noPanelsYet()}</p>
						{#if comic.written}
							<AddWrittenPanelForm
								comicId={comic.id}
								index={0}
								label={m.addPanel()}
								iconOnly={false}
							/>
						{:else}
							<CreatePanelForm
								iconOnly={false}
								label={m.addPanel()}
								values={toCreatePanelValues(comic.id, comic.panels, 0)}
							/>
						{/if}
					{:else}
						<ul
							class="m-0 flex list-none snap-x snap-mandatory gap-4 overflow-x-auto p-2"
							aria-labelledby="panels"
						>
							{#each comic.panels as panel, index (panel)}
								{@const panelLine = panelCountsLine(panel)}
								<li
									class="flex min-w-0 shrink-0 basis-[9.375rem] snap-start flex-col gap-2 md:basis-[11.25rem]"
								>
									<a
										class="block overflow-hidden rounded-md bg-muted"
										href={resolve(localizedHref(`/comic/${comic.id}/${panel.id}`))}
										aria-label={panel.editorialTitle}
									>
										<AspectRatio
											ratio={3 / 4}
											class="flex items-center justify-center p-2 text-center [&_img]:size-full [&_img]:object-cover"
										>
											<PanelThumbnail {panel} />
										</AspectRatio>
									</a>
									<div class="flex flex-col items-start gap-1">
										<p class="m-0 font-semibold wrap-anywhere">
											<span class="text-muted-foreground">{index + 1}</span>
											{panel.editorialTitle}
										</p>
										{#if panelLine}
											<p class="m-0 text-sm text-muted-foreground">{panelLine}</p>
										{/if}
										{#if sidePanelIds.has(panel.id)}
											<p class="m-0 text-sm text-muted-foreground">{m.notOnAPage()}</p>
										{/if}
										<DeleteItemForm
											iconOnly
											listId="panels"
											label={m.deletePanel({ number: index + 1 })}
											values={{
												comicId: comic.id,
												panelId: panel.id,
												type: DB_ITEM_TYPE.enum.panels,
											}}
										/>
										<MovePanelForm
											comicId={comic.id}
											panelId={panel.id}
											number={index + 1}
											destinations={moveDestinations(placedPages, panel.id)}
										/>
									</div>
								</li>
							{/each}
						</ul>
						<!-- Only one hint is shown per width; the other is display: none, so it isn't read. -->
						<p class="mt-2 mb-0 text-sm text-muted-foreground md:hidden">
							{m.panelStripHintNarrow()}
						</p>
						<p class="mt-2 mb-0 hidden text-sm text-muted-foreground md:block">
							{m.panelStripHint()}
						</p>
					{/if}
				</Section>
			</Card.Content>
		</Card.Root>

		{#if comic.panels.length > 0}
			<Card.Root class="min-w-0">
				<Card.Content>
					<Section class="grid content-start gap-4">
						<Heading class="m-0">{m.pages()}</Heading>
						<PagesForm comicId={comic.id} {pages} />
					</Section>
				</Card.Content>
			</Card.Root>
		{/if}

		<!-- Omitted without characters, unless the user writes them: an empty card would only say there is nothing to show. -->
		{#if comic.written || comic.characters.length > 0}
			<Card.Root class="min-w-0">
				<Card.Content>
					<Section>
						<Heading id="characters" class="mt-0">{m.characters()}</Heading>
						{#if comic.written}
							<div class="mb-4">
								<AddCharacterForm comicId={comic.id} />
							</div>
						{/if}
						{#if comic.characters.length > 0}
							<ul
								aria-labelledby="characters"
								class="m-0 grid list-none gap-3 p-0 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))]"
							>
								<!-- Keyed by id: the store copies the character on every update, and an object key would remount the gallery and close its open crops. -->
								{#each comic.characters as character (character.id)}
									<li><Character {character} comicId={comic.id} /></li>
								{/each}
							</ul>
						{/if}
					</Section>
				</Card.Content>
			</Card.Root>
		{/if}
	</div>
</div>
