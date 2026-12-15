<script lang="ts">
	import { resolve } from '$app/paths';
	import {
		appearsInLabel,
		getCharacterGalleryImages,
		getComic,
		getPanelsWithCharachter,
	} from '#lib/features/comics/client/comic-selectors.ts';
	import { comicStore } from '#lib/features/comics/client/comic-store.svelte.ts';
	import { toCharacterPrompt } from '#lib/features/comics/contracts/prompts.ts';
	import { primaryVariant } from '#lib/types/image-variants.ts';
	import type { Crop, ImageAsset, Panel } from '#lib/types/index.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { tick } from 'svelte';
	import { buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import CreateCharacterImageForm from '../forms/createCharacterImageForm/CreateCharacterImageForm.svelte';
	import FixCharacterCropForm from '../forms/fixCharacterCropForm/FixCharacterCropForm.svelte';
	import RemoveCharacterMarkForm from '../forms/removeCharacterMarkForm/RemoveCharacterMarkForm.svelte';
	import UndoCharacterCropFixForm from '../forms/undoCharacterCropFixForm/UndoCharacterCropFixForm.svelte';
	import Image from '../image/Image.svelte';
	import Heading from '../relativeHeading/Heading.svelte';
	import Section from '../relativeHeading/Section.svelte';
	import { type CharacterProps } from './characterTypes';

	let { character, comicId }: CharacterProps = $props();
	let panels = $derived(getPanelsWithCharachter(comicStore.comics, comicId, character.id) ?? []);
	let comic = $derived(getComic(comicStore.comics, comicId));
	let gallery = $derived(getCharacterGalleryImages(comicStore.comics, comicId, character.id));

	type Tile =
		| { kind: 'stored'; number: number; entry: (typeof gallery)[number] }
		| { kind: 'missing'; number: number; panel: Panel; image: ImageAsset; crop: Crop };

	/**
	 * One tile per panel, in panel order: the stored crop, or (for a panel whose image places
	 * the character but has no stored crop yet) a placeholder with the action to make one.
	 */
	let tiles = $derived.by((): Tile[] => {
		const stored: Tile[] = gallery.map((entry) => ({
			kind: 'stored',
			number: entry.number,
			entry,
		}));
		const missing: Tile[] = panels.flatMap((panel) => {
			const image = primaryVariant(panel.image)?.asset;
			const crop = image?.characters?.find(({ id }) => id === character.id)?.head;
			const hasStored = character.images.some((stored) => stored.panelId === panel.id);
			const number = (comic?.panels.findIndex(({ id }) => id === panel.id) ?? 0) + 1;
			return image && crop && !hasStored ? [{ kind: 'missing', number, panel, image, crop }] : [];
		});
		return [...stored, ...missing].sort((a, b) => a.number - b.number);
	});

	let fixButtons = $state<Record<string, HTMLButtonElement | undefined>>({});
	let card = $state<HTMLDivElement | null>(null);
	let thumbnailList = $state<HTMLElement>();

	/**
	 * Undo removes its own button, which drops focus to <body>. Wait for the DOM to
	 * update, then focus the crop's "Fix crop" button, which stays in place.
	 */
	async function focusFixAfterUndo(characterImageId: string) {
		await tick();
		fixButtons[characterImageId]?.focus();
	}

	/**
	 * Removing a mark takes out the thumbnail its dialog opened from, which would drop focus to
	 * <body>. Focus the thumbnail that took its place (or the one before it), else the name.
	 */
	async function focusAfterMarkRemoved(removedIndex: number) {
		await tick();
		const buttons = thumbnailList?.querySelectorAll<HTMLButtonElement>('button') ?? [];
		const next = buttons[removedIndex] ?? buttons[removedIndex - 1];
		if (next) {
			next.focus();
			return;
		}
		card?.querySelector<HTMLElement>('[data-character-name]')?.focus();
	}

	// A crop box as a share of the panel image, so the marks scale with the shown picture.
	const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;
</script>

<Card.Root bind:ref={card} size="sm" class="h-full min-w-0">
	<Card.Content>
		<Section class="grid content-start gap-3">
			<div class="grid gap-1">
				<!-- Focusable in code only: focus lands here when the last mark is removed. -->
				<Heading class="m-0" tabindex={-1} data-character-name>{character.name}</Heading>
				<p class="m-0 text-sm text-muted-foreground">{appearsInLabel(panels.length)}</p>
				<!-- Only a character the user wrote has a look kept as typed (REQ-494). -->
				{#if character.look}
					<p class="m-0 whitespace-pre-wrap">{character.look}</p>
				{/if}
			</div>
			{#if tiles.length}
				<!-- Same-size thumbnails that wrap; each names its panel and opens the crop's dialog. -->
				<ul
					bind:this={thumbnailList}
					class="m-0 flex list-none flex-wrap gap-2 p-0"
					aria-label={m.characterPanels({ name: character.name })}
				>
					{#each tiles as tile, index (tile.kind === 'stored' ? tile.entry.id : tile.panel.id)}
						<li class="flex flex-col items-center gap-1">
							{#if tile.kind === 'stored'}
								{@const entry = tile.entry}
								{@const params = {
									name: character.name,
									number: entry.number,
									title: entry.panel.editorialTitle,
								}}
								{@const primary = primaryVariant(entry.panel.image)?.asset}
								{@const current =
									entry.boxes ?? primary?.characters?.find(({ id }) => id === character.id)}
								<Dialog.Root>
									<Dialog.Trigger
										aria-label={m.characterHeadAlt(params)}
										class="size-16 overflow-hidden rounded-md border bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none [&_img]:size-full [&_img]:object-cover"
									>
										<Image image={entry.head} alt="" />
									</Dialog.Trigger>
									<Dialog.Content
										showCloseButton={false}
										class="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
									>
										<Dialog.Header>
											<Dialog.Title>
												{m.characterCropTitle({ name: character.name, number: entry.number })}
											</Dialog.Title>
										</Dialog.Header>
										<div class="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
											{#if primary}
												<!-- The panel image with the character's head and full-body boxes on it. -->
												<div class="relative self-start [&_img]:h-auto [&_img]:w-full">
													<Image
														image={primary}
														alt={m.characterPanelImageAlt({ ...params, name: character.name })}
													/>
													{#if current}
														{#each [current.full, current.head] as box, index (index)}
															<!-- Inline position: it comes from the stored box, not from a design token. -->
															<span
																aria-hidden="true"
																class={[
																	'pointer-events-none absolute rounded-sm border-2',
																	index === 0 ? 'border-chart-3' : 'border-primary',
																]}
																style:left={percent(box.x, primary.width)}
																style:top={percent(box.y, primary.height)}
																style:width={percent(box.width, primary.width)}
																style:height={percent(box.height, primary.height)}
															></span>
														{/each}
													{/if}
												</div>
											{/if}
											<div class="grid content-start gap-2 [&_img]:h-auto [&_img]:max-w-full">
												<Image image={entry.full} alt={m.characterFullAlt(params)} />
											</div>
										</div>
										<a
											class="justify-self-start"
											href={resolve(localizedHref(`/comic/${comicId}/${entry.panel.id}`))}
										>
											{m.characterOpenPanel({
												number: entry.number,
												title: entry.panel.editorialTitle,
											})}
										</a>
										<Dialog.Footer class="flex-wrap">
											{#if primary}
												<FixCharacterCropForm
													bind:submitButton={fixButtons[entry.id]}
													label={m.fixCharacterCrop(params)}
													values={{
														comicId,
														panelId: entry.panel.id,
														characterId: character.id,
														characterImageId: entry.id,
														character: toCharacterPrompt(character),
														width: primary.width,
														height: primary.height,
														current: current && { head: current.head, full: current.full },
													}}
													imageAssetId={primary.src}
												/>
											{/if}
											<RemoveCharacterMarkForm
												label={m.thisIsNotCharacter({ name: character.name })}
												{comicId}
												panelId={entry.panel.id}
												characterId={character.id}
												onSuccess={() => focusAfterMarkRemoved(index)}
											/>
											{#if entry.canUndoFix}
												<UndoCharacterCropFixForm
													label={m.undoCharacterCropFix(params)}
													values={{
														comicId,
														characterId: character.id,
														characterImageId: entry.id,
													}}
													onSuccess={() => focusFixAfterUndo(entry.id)}
												/>
											{/if}
											<Dialog.Close class={buttonVariants({ variant: 'ghost' })}>
												{m.close()}
											</Dialog.Close>
										</Dialog.Footer>
									</Dialog.Content>
								</Dialog.Root>
							{:else}
								<!-- No stored crop for this panel yet: say so, and offer to make the preview. -->
								<div
									class="flex size-16 items-center justify-center rounded-md border border-dashed p-1 text-center text-xs text-muted-foreground"
								>
									{m.characterCropMissing()}
								</div>
								<CreateCharacterImageForm
									label={m.characterPreviewCrop({ name: character.name, number: tile.number })}
									values={{
										comicId,
										characterId: character.id,
										image: tile.image.src,
										crop: tile.crop,
									}}
								/>
							{/if}
							<span class="text-xs text-muted-foreground" aria-hidden="true">{tile.number}</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="m-0 text-sm">{m.characterNoImages()}</p>
			{/if}
		</Section>
	</Card.Content>
</Card.Root>
