<script lang="ts">
	import { resolve } from '$app/paths';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import {
		PREVIEW_PAGE_CLASSES,
		previewCellClasses,
	} from '#lib/components/comicPages/pageLayoutClasses.ts';
	import PanelThumbnail from '#lib/components/panel/PanelThumbnail.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { panelCountsLine } from '#lib/features/comics/client/comic-selectors.ts';
	import { setPages } from '#lib/features/comics/client/set-pages.ts';
	import {
		getSetPagesValues,
		PAGE_LAYOUT_VALUE_KEY,
	} from '#lib/features/comics/contracts/setPages.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { LAYOUTS_PER_FORMAT, PageLayoutEnum } from '#lib/types/index.ts';
	import { DB_ITEM_TYPE } from '#lib/utils/db/dbTypes.ts';
	import AddPageForm from '../addPageForm/AddPageForm.svelte';
	import DeleteItemForm from '../deleteItemForm/DeleteItemForm.svelte';
	import MovePanelForm from '../movePanelForm/MovePanelForm.svelte';
	import { moveDestinations } from '../movePanelForm/moveDestinations.ts';
	import { PAGE_LAYOUT_LABELS } from './pageLabels';
	import { pageRows } from './pageRows.ts';
	import type { PagesFormProps } from './pagesFormTypes';

	let { comicId, pages, imageFormat }: PagesFormProps = $props();
	const uid = $props.id();
	const saveId = `${uid}-save`;

	// The layout selects are outside this form and point at it with `form`: a page's delete form
	// sits in the page, and a form can't hold another form.
	// The page's load reads the store, so it runs again to show the panels each page holds now.
	const handleSubmit = enhanceLocalCommand(getSetPagesValues, setPages, {
		onSuccess: () => void invalidateAll(),
	});

	const isEmpty = (page: PagesFormProps['pages'][number]) =>
		page.side.length === 0 && page.slots.every((slot) => slot === null);

	const panelHref = (id: string) => resolve(localizedHref(`/comic/${comicId}/${id}`));

	/** A page keeps its layout after the format changes, so it stays offered (REQ-595-2). */
	const fits = (page: PagesFormProps['pages'][number]) =>
		LAYOUTS_PER_FORMAT[imageFormat].includes(page.layout);
	const offeredLayouts = (page: PagesFormProps['pages'][number]) =>
		PageLayoutEnum.options.filter(
			(layout) => layout === page.layout || LAYOUTS_PER_FORMAT[imageFormat].includes(layout),
		);
	const noteId = (page: PagesFormProps['pages'][number]) => `${uid}-page-${page.number}-note`;
</script>

<div class="flex flex-col gap-3">
	<Field.Description id="{uid}-hint">{m.pagesHint()}</Field.Description>
	{#each pages as page (page.number)}
		<Field.Field>
			<Field.Label for="{uid}-page-{page.number}">
				{m.pageLayout({ page: page.number })}
			</Field.Label>
			<NativeSelect.Root
				id="{uid}-page-{page.number}"
				name={PAGE_LAYOUT_VALUE_KEY}
				form={saveId}
				value={page.layout}
				aria-describedby={fits(page) ? `${uid}-hint` : `${uid}-hint ${noteId(page)}`}
			>
				{#each offeredLayouts(page) as layout (layout)}
					<NativeSelect.Option value={layout}>{PAGE_LAYOUT_LABELS[layout]()}</NativeSelect.Option>
				{/each}
			</NativeSelect.Root>
			{#if !fits(page)}
				<Field.Description id={noteId(page)}>{m.pageLayoutDoesNotFit()}</Field.Description>
			{/if}
			<!-- The page's grid, small: a thumbnail links to its panel, an empty cell says so. -->
			<ol class={['m-0 w-full max-w-48 list-none p-0', PREVIEW_PAGE_CLASSES[page.layout]]}>
				{#each page.slots as slot, index (index)}
					<li
						class={[
							'relative flex items-center justify-center overflow-hidden rounded-md bg-muted',
							previewCellClasses(page.layout, index),
						]}
					>
						{#if slot}
							<a
								class="absolute inset-0 flex items-center justify-center p-1 text-center [&_img]:size-full [&_img]:object-cover"
								href={panelHref(slot.panel.id)}
								aria-label={slot.panel.editorialTitle}
							>
								<PanelThumbnail panel={slot.panel} />
							</a>
						{:else}
							<span class="text-sm text-muted-foreground">{m.emptySlot()}</span>
						{/if}
					</li>
				{/each}
			</ol>
			<!-- One row per panel: its number, title and counts, and the actions on the panel. -->
			<ul class="m-0 grid list-none gap-3 p-0">
				{#each pageRows(page) as { placed, onSide } (placed.panel.id)}
					{@const panelLine = panelCountsLine(placed.panel)}
					<li class="flex min-w-0 flex-col items-start gap-2">
						<p class="m-0 font-semibold wrap-anywhere">
							<span class="text-muted-foreground">{placed.index + 1}</span>
							{placed.panel.editorialTitle}
						</p>
						{#if panelLine}
							<p class="m-0 text-sm text-muted-foreground">{panelLine}</p>
						{/if}
						{#if onSide}
							<p class="m-0 text-sm text-muted-foreground">{m.notOnAPage()}</p>
						{/if}
						<DeleteItemForm
							iconOnly
							listId="pages"
							label={m.deletePanel({ number: placed.index + 1 })}
							values={{
								comicId,
								panelId: placed.panel.id,
								type: DB_ITEM_TYPE.enum.panels,
							}}
						/>
						<MovePanelForm
							{comicId}
							panelId={placed.panel.id}
							number={placed.index + 1}
							destinations={moveDestinations(pages, placed.panel.id)}
						/>
					</li>
				{/each}
			</ul>
			{#if isEmpty(page)}
				<div>
					<DeleteItemForm
						label={m.deletePage({ page: page.number })}
						values={{ comicId, pageNumber: page.number, type: DB_ITEM_TYPE.enum.pages }}
						danger
					/>
				</div>
			{/if}
		</Field.Field>
	{/each}
	<form
		id={saveId}
		class="flex flex-wrap items-center gap-2"
		method="POST"
		use:enhance={handleSubmit}
	>
		<input type="hidden" name="comicId" value={comicId} />
		<Button type="submit">{m.savePages()}</Button>
	</form>
	<AddPageForm {comicId} />
</div>
