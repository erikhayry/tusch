<script lang="ts">
	import { resolve } from '$app/paths';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { comicStore } from '#lib/features/comics/client/comic-store.svelte.ts';
	import { isWrittenComic } from '#lib/features/comics/client/comic-selectors.ts';
	import { toCreatePanelValues } from '#lib/features/panels/contracts/createPanel.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { primaryVariant } from '#lib/types/image-variants.ts';
	import { MediaQuery } from 'svelte/reactivity';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import BookOpenIcon from '@lucide/svelte/icons/book-open';
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import { AspectRatio } from '#lib/components/ui/aspect-ratio/index.js';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import Breadcrumb from '../breadcrumb/Breadcrumb.svelte';
	import Heading from '../relativeHeading/Heading.svelte';
	import Image from '../image/Image.svelte';
	import AddWrittenPanelForm from '../forms/addWrittenPanelForm/AddWrittenPanelForm.svelte';
	import CreatePanelForm from '../forms/createPanelForm/CreatePanelForm.svelte';
	import Panel from '../panel/Panel.svelte';
	import Section from '../relativeHeading/Section.svelte';
	import { type PanelsProps } from './panelsTypes';

	let {
		panels,
		comicId,
		comicTitle,
		current,
		style,
		customStyle,
		comicInstructions,
		characters,
	}: PanelsProps = $props();

	// Matches the project's one breakpoint (styling.md). Read in script because the
	// Prev/Next text differs by width: the glyph alone from 48em, the word below it.
	const wide = new MediaQuery('min-width: 48em');

	// A panel the user wrote is added with its scene, not by the AI (REQ-524-1).
	const written = $derived(isWrittenComic(comicStore.comics, comicId));

	/** Prev and Next: pinned to the bottom below 48em, in the row from 48em. The bar's background
	 * reaches the screen's bottom edge: it is pinned at 0 and padded by the home bar's inset, so
	 * the 44 px row stays above the bar (the height grows by the inset). */
	const STEP = buttonVariants({
		variant: 'ghost',
		class:
			'fixed bottom-0 z-20 h-[calc(2.75rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] rounded-none border-t no-underline bg-background md:static md:h-9 md:pb-0 md:rounded-md md:border-0 md:bg-transparent',
	});

	// A "+" sits at the middle of the thumbnail, not the card (which has its "Panel N" label
	// below it). The thumbnail's top is 1 px border + p-1 (4 px) below the card's top, and it is
	// 118 px wide at 2/3 ratio, so 88.5 px tall; the 36 px button is then moved up by half its size.
	const PLUS_ALIGNMENT = 'self-start mt-[4.71875rem]';
	// The row's gap-2 (8 px) only sits between two cards. Each "+" gets 8 px on its inner side,
	// so it is as far from the image before it as from the image after it (card padding: 5 px).
	const PLUS_BEFORE = `${PLUS_ALIGNMENT} me-2`;
	const PLUS_AFTER = `${PLUS_ALIGNMENT} ms-2`;

	let cardList: HTMLOListElement | undefined = $state();

	const previous = $derived(current.index > 0 ? panels[current.index - 1] : undefined);
	const next = $derived(current.index < panels.length - 1 ? panels[current.index + 1] : undefined);

	function panelHref(panelId: string) {
		return resolve(localizedHref(`/comic/${comicId}/${panelId}`));
	}

	// Removing this panel leaves the previous one, else the next one, else the comic.
	const afterDeletePanelId = $derived(previous?.id ?? next?.id);

	// Browsers don't scroll a focused element that is already partly visible, so a card
	// cut off at an edge would stay cut off when reached with Tab.
	function revealFocused(event: FocusEvent) {
		if (event.target instanceof HTMLElement) {
			event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		}
	}

	$effect(() => {
		// Reading the index makes the effect run again when the user moves to another panel.
		const currentCard = cardList?.children.item(current.index);
		// `nearest` keeps the page from jumping; only the list scrolls sideways.
		currentCard?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	});
</script>

{#snippet prevLabel()}
	{#if wide.current}
		<ChevronLeftIcon aria-hidden="true" /><span class="sr-only">{m.previousPanel()}</span>
	{:else}
		<ArrowLeftIcon aria-hidden="true" />
		{m.previousPanel()}
	{/if}
{/snippet}

{#snippet insertPanelForm(index: number, label: string, className: string)}
	{#if written}
		<AddWrittenPanelForm {comicId} {index} {label} class={className} />
	{:else}
		<CreatePanelForm
			class={className}
			values={toCreatePanelValues(comicId, panels, index, comicInstructions)}
			{label}
		/>
	{/if}
{/snippet}

{#snippet nextLabel()}
	{#if wide.current}
		<ChevronRightIcon aria-hidden="true" /><span class="sr-only">{m.nextPanel()}</span>
	{:else}
		{m.nextPanel()}
		<ArrowRightIcon aria-hidden="true" />
	{/if}
{/snippet}

<Section>
	<!-- Names the list. Visually hidden: the page keeps a heading level between the title and the panel. -->
	<Heading id="panels-heading" class="sr-only">{m.panels()}</Heading>
	<!-- Below 48em the bar and the list stay just under the sticky header (--header-height, set in
	     Header.svelte) while the panel scrolls under them. -->
	<div
		class="sticky top-[var(--header-height)] z-10 flex flex-col gap-2 bg-background py-2 md:static md:bg-transparent md:py-0"
	>
		<div class="flex min-w-0 items-center gap-4">
			<Button
				variant="ghost"
				size="icon"
				class="md:hidden"
				href={resolve(localizedHref(`/comic/${comicId}`))}
				aria-label={m.backToComic()}
			>
				<ArrowLeftIcon aria-hidden="true" />
			</Button>
			<div class="hidden min-w-0 md:block">
				<Breadcrumb {comicId} {comicTitle} panelNumber={current.index + 1} />
			</div>
			<Button
				variant="outline"
				class="ms-auto"
				href={resolve(localizedHref(`/comic/${comicId}/view`))}
				aria-label={m.readThisComic()}
			>
				<BookOpenIcon aria-hidden="true" />
				{m.read()}
			</Button>
		</div>

		<!-- Prev and Next sit at the two ends of the list; below 48em they are pinned to the bottom
		     of the viewport, out of the row. -->
		<div class="flex min-w-0 items-stretch gap-2 md:items-center">
			{#if previous}
				<a
					class={[STEP, 'start-[env(safe-area-inset-left)] text-foreground']}
					href={panelHref(previous.id)}
					aria-label={m.previousPanel()}
				>
					{@render prevLabel()}
				</a>
			{:else}
				<span
					class={[STEP, 'start-[env(safe-area-inset-left)] text-muted-foreground']}
					aria-disabled="true"
				>
					{@render prevLabel()}
				</span>
			{/if}

			<!-- One row that scrolls inside its own box. The padding keeps the focus ring from being
			     clipped; scroll-padding scrolls a card that is only partly visible at an edge. -->
			<ol
				class="m-0 flex min-w-0 flex-auto scroll-px-8 list-none items-stretch gap-2 overflow-x-auto p-2"
				aria-labelledby="panels-heading"
				bind:this={cardList}
				onfocusin={revealFocused}
			>
				{#each panels as panel, index (panel.id)}
					<li class="flex min-w-0 flex-none items-stretch">
						<!-- "Before panel 1" comes first; each card is followed by "after panel N". -->
						{#if index === 0}
							{@render insertPanelForm(0, m.addPanelBefore({ number: 1 }), PLUS_BEFORE)}
						{/if}
						<!-- A ring, not a thicker border, marks the current card, so every thumbnail keeps
						     its size. -->
						<a
							class="flex w-32 flex-none flex-col gap-1 rounded-md border p-1 text-sm text-foreground no-underline aria-[current=page]:border-foreground aria-[current=page]:ring-1 aria-[current=page]:ring-foreground"
							href={panelHref(panel.id)}
							aria-current={index === current.index ? 'page' : undefined}
						>
							<AspectRatio
								ratio={2 / 3}
								class="overflow-hidden rounded-md bg-muted [&_img]:size-full [&_img]:object-cover"
							>
								{#if panel.image}
									<!-- The title names the link, so the image is decorative. -->
									<Image
										image={primaryVariant(panel.image)?.asset}
										alt=""
										loading="lazy"
										decoding="async"
									/>
								{:else}
									<span class="block size-full" aria-hidden="true"></span>
								{/if}
							</AspectRatio>
							{m.panel({ number: index + 1 })}{panel.editorialTitle
								? ` ${panel.editorialTitle}`
								: ''}
						</a>
						{@render insertPanelForm(index + 1, m.addPanelAfter({ number: index + 1 }), PLUS_AFTER)}
					</li>
				{/each}
			</ol>

			{#if next}
				<a
					class={[STEP, 'end-[env(safe-area-inset-right)] text-foreground']}
					href={panelHref(next.id)}
					aria-label={m.nextPanel()}
				>
					{@render nextLabel()}
				</a>
			{:else}
				<span
					class={[STEP, 'end-[env(safe-area-inset-right)] text-muted-foreground']}
					aria-disabled="true"
				>
					{@render nextLabel()}
				</span>
			{/if}
		</div>
	</div>

	<Panel
		panel={current.panel}
		{comicId}
		totalNumberOfPanels={panels.length}
		number={current.index + 1}
		{style}
		{customStyle}
		{comicInstructions}
		{characters}
		{afterDeletePanelId}
	/>
</Section>
