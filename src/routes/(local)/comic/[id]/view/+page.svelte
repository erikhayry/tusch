<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import type { ClassValue } from 'clsx';
	import { comicFileName } from '#lib/client/export/comic-html.ts';
	import { downloadComicHtml } from '#lib/client/export/download-comic.ts';
	import PanelPicture from '#lib/components/image/PanelPicture.svelte';
	import { cellShape, PAGE_CLASSES } from '#lib/components/comicPages/pageLayoutClasses.ts';
	import { boxLooksOf } from '#lib/components/panelBoxes/boxLooks.ts';
	import {
		titleColourClasses,
		titleColourStyle,
	} from '#lib/components/panelBoxes/boxLookClasses.ts';
	import PanelBoxes from '#lib/components/panelBoxes/PanelBoxes.svelte';
	import Page from '#lib/components/page/Page.svelte';
	import Heading from '#lib/components/relativeHeading/Heading.svelte';
	import ThemeMenu from '#lib/components/themeMenu/ThemeMenu.svelte';
	import Section from '#lib/components/relativeHeading/Section.svelte';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { pagesOf } from '#lib/types/comic-pages.ts';
	import { imageFormatOf, isPhoneShaped } from '#lib/types/image-variants.ts';
	import { ComicLayoutEnum, type Panel } from '#lib/types/index.ts';
	import type { Data } from '../+page';

	let { data }: { data: Data } = $props();
	const title = $derived(data.comic.title.trim() || m.untitledComic());
	const fileName = $derived(comicFileName(data.comic.title));
	const countText = $derived(
		data.comic.panels.length === 1
			? m.panelCountOne()
			: m.panelCount({ count: data.comic.panels.length }),
	);
	const imageFormat = $derived(imageFormatOf(data.comic));
	const looks = $derived(boxLooksOf(data.comic));
	/** A page with no panel in a cell is left out; its cells would only be blank (REQ-593-12). */
	const pages = $derived(
		pagesOf(data.comic).filter(({ slots }) => slots.some((placed) => placed !== null)),
	);
	const isStrip = $derived(data.comic.layout === ComicLayoutEnum.enum.strip);
	const editUrl = $derived(resolve(localizedHref(`/comic/${data.comic.id}`)));
	const viewUrl = $derived(resolve(localizedHref(`/comic/${data.comic.id}/view`)));

	// The file is built (its images are read first) on click, so the link stays a link
	// with `download` and no form or button (REQ-87-3). Both "Download comic" links use it.
	/** A panel without an image: a frame in a theme colour, cycled by panel index. */
	const TONES = ['bg-chart-1', 'bg-chart-3', 'bg-chart-5'];

	/** Printed (REQ-89-2), placeholders are outlined frames with no fill. */
	const FRAME_PRINT = 'print:border-3 print:border-foreground print:bg-transparent';

	/**
	 * A picture is full width and nearly screen-tall, cropped to fill; the cover has the same
	 * shape as a panel (REQ-459). Mirrored in comic-document.css.
	 */
	const PICTURE_BOX =
		'relative mb-2 h-[90dvh] w-full overflow-hidden [&_img]:size-full [&_img]:object-cover [&_picture]:block [&_picture]:h-full';
	/** On a landscape screen a portrait-only picture is a centred phone-shaped box (REQ-417). */
	const PHONE_BOX = 'landscape:mx-auto landscape:aspect-9/16 landscape:w-auto';
	/**
	 * A quick strip's panel: a portrait box, the same height in every cell of the row
	 * (REQ-585-1). Mirrored in comic-document.css.
	 */
	const STRIP_BOX =
		'relative w-full aspect-3/4 overflow-hidden [&_img]:size-full [&_img]:object-cover [&_picture]:block [&_picture]:h-full';

	function downloadComic(event: MouseEvent) {
		event.preventDefault();
		void downloadComicHtml(data.comic);
	}
</script>

{#snippet panelPicture(
	panel: Panel,
	index: number,
	boxClasses: ClassValue,
	portraitOnScreen?: boolean,
)}
	{@const speech = panel.dialogue.map((line) => ({
		speaker: data.comic.characters.find(({ id }) => id === line.characterId)?.name,
		text: line.text,
	}))}
	<div class={['picture', boxClasses]}>
		{#if panel.image}
			<PanelPicture image={panel.image} alt={panel.image.alt} {portraitOnScreen} />
		{:else}
			<div
				class={['absolute inset-0', TONES[index % TONES.length], FRAME_PRINT]}
				aria-hidden="true"
			></div>
		{/if}
		<PanelBoxes captions={panel.captions} dialogue={speech} overlay={true} {looks} />
	</div>
{/snippet}

<!-- Printed (REQ-89): light paper whatever the scheme (the theme's dark values are screen-only),
     the boxes keep their colours with "background graphics" off, and the screen chrome is hidden. -->
<div class="reader print:scheme-light print:[print-color-adjust:exact]">
	<header
		class="sticky top-0 z-10 border-b bg-background pt-[env(safe-area-inset-top)] ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] print:hidden"
	>
		<div class="mx-auto flex max-w-[70rem] items-center gap-2 px-4 py-2">
			<!-- Below 48em the icons stand alone; their names come from aria-label. -->
			<Button variant="ghost" href={editUrl} aria-label={m.backToEditing()}>
				<ArrowLeftIcon aria-hidden="true" />
				<span class="hidden md:inline">{m.backToEditing()}</span>
			</Button>
			<p class="m-0 min-w-0 flex-auto truncate font-semibold">{title}</p>
			<Button
				variant="ghost"
				href={viewUrl}
				download={fileName}
				aria-label={m.downloadComic()}
				onclick={downloadComic}
			>
				<DownloadIcon aria-hidden="true" />
				<span class="hidden md:inline">{m.downloadComic()}</span>
			</Button>
			<ThemeMenu />
		</div>
	</header>

	<Page {title} showTitle={false} class="max-w-[70rem]">
		{#if isStrip}
			<!-- A quick strip has no cover: its title sits above one row of panels, in reading order.
			     The row wraps on a phone (REQ-585-2); on a wide screen and in print every panel is
			     in one row, the row stays on the first printed page (REQ-585-1, REQ-585-4). -->
			<h1
				class={[
					'mb-4 w-fit max-w-full border-3 border-foreground p-2 font-heading text-2xl wrap-anywhere',
					titleColourClasses(looks.caption),
				]}
				style={titleColourStyle(looks.caption)}
			>
				{title}
			</h1>
			<div
				class="grid grid-cols-2 gap-2 md:grid-flow-col md:auto-cols-fr md:grid-cols-none print:grid-flow-col print:auto-cols-fr print:grid-cols-none"
			>
				{#each data.comic.panels as panel, index (panel.id)}
					<Section class="break-inside-avoid">
						<Heading class="sr-only">{m.panel({ number: index + 1 })}</Heading>
						{@render panelPicture(panel, index, STRIP_BOX, true)}
					</Section>
				{/each}
			</div>
		{:else}
			<!-- The title is an inverted caption over the cover, placed over a frame when there is no
			     cover. The cover has a panel's shape, so printed it is as tall as a viewer panel
			     (REQ-89-1). -->
			<div
				class={[
					'cover break-inside-avoid',
					PICTURE_BOX,
					isPhoneShaped(data.comic.cover, imageFormat) && PHONE_BOX,
				]}
			>
				{#if data.comic.cover}
					<PanelPicture image={data.comic.cover} alt={data.comic.cover.alt} />
				{:else}
					<div class={['absolute inset-0 bg-chart-4', FRAME_PRINT]} aria-hidden="true"></div>
				{/if}
				<!-- The caption's colours swapped (REQ-283-5); inset by the same space on both sides. -->
				<h1
					class={[
						'absolute start-2 top-2 m-0 w-fit max-w-[calc(100%-1rem)] border-3 border-foreground p-2 font-heading text-2xl wrap-anywhere',
						titleColourClasses(looks.caption),
					]}
					style={titleColourStyle(looks.caption)}
				>
					{title}
				</h1>
			</div>

			<!-- A page is one printed page (REQ-89-1). Its panels share it in the layout the user chose
			     (REQ-496-5, REQ-496-7); on a phone they stack, one per screen (REQ-496-6). A one-panel
			     page breaks before its section, as before; a grid breaks before the grid. The side of a
			     page is not read (REQ-593-1). -->
			{#each pages as comicPage (comicPage.number)}
				<div
					class={[
						'break-inside-avoid',
						comicPage.layout !== 'one' && 'print:break-before-page',
						PAGE_CLASSES[comicPage.layout],
					]}
				>
					{#each comicPage.slots as placed, slot (slot)}
						{@const shape = cellShape(comicPage.layout, slot)}
						{#if placed}
							<Section
								class={['break-inside-avoid', shape?.span, !shape && 'print:break-before-page']}
							>
								<Heading class="sr-only">{m.panel({ number: placed.index + 1 })}</Heading>
								<!-- Full width, almost full height; the gap below shows the next panel. On a landscape
								     screen a portrait-only panel is a centred phone-shaped box (REQ-417); mirrored in
								     comic-document.css. A grid cell takes its shape instead. -->
								{@render panelPicture(
									placed.panel,
									placed.index,
									[
										PICTURE_BOX,
										shape
											? shape.classes
											: isPhoneShaped(placed.panel.image, imageFormat) && PHONE_BOX,
									],
									shape?.portraitOnScreen,
								)}
							</Section>
						{:else}
							<!-- An empty cell keeps its place in the grid and prints blank (REQ-593-1). -->
							<div
								class={['break-inside-avoid', shape?.span, shape?.classes]}
								aria-hidden="true"
							></div>
						{/if}
					{/each}
				</div>
			{/each}
		{/if}

		<div class="mt-8 mb-6 grid gap-4 text-center">
			<div class="flex flex-wrap justify-center gap-2 font-heading text-2xl">
				<span>{m.theEnd()}</span>
				<span aria-hidden="true">·</span>
				<span>{countText}</span>
			</div>
			<ul class="m-0 flex list-none flex-wrap justify-center gap-2 p-0 print:hidden">
				<li>
					<Button variant="link" href={editUrl}>
						<ArrowLeftIcon aria-hidden="true" />
						{m.backToEditing()}
					</Button>
				</li>
				<li>
					<Button variant="link" href={viewUrl} download={fileName} onclick={downloadComic}>
						<DownloadIcon aria-hidden="true" />
						{m.downloadComic()}
					</Button>
				</li>
				<li>
					<Button variant="link" href={resolve(localizedHref('/'))}>{m.allComics()}</Button>
				</li>
			</ul>
		</div>
	</Page>
</div>
