<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import * as Breadcrumb from '#lib/components/ui/breadcrumb/index.js';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { BreadcrumbProps } from './breadcrumb-props.ts';

	type Crumb = { label: string; href?: Path };

	let { comicId, comicTitle, panelNumber }: BreadcrumbProps = $props();

	const title = $derived(comicTitle.trim() || m.untitledComic());

	// The last crumb is the current page.
	const items = $derived.by<Crumb[]>(() => {
		const comics: Crumb = { label: m.comics(), href: localizedHref('/') };
		if (panelNumber === undefined) {
			return [comics, { label: title }];
		}
		return [
			comics,
			{ label: title, href: localizedHref(`/comic/${comicId}`) },
			{ label: m.panel({ number: panelNumber }) },
		];
	});
</script>

<!-- One line: a long title shrinks and ends in an ellipsis; the full text stays in the DOM. -->
<Breadcrumb.Root aria-label={m.breadcrumb()}>
	<Breadcrumb.List class="flex-nowrap">
		{#each items as item, index (index)}
			{#if item.href}
				<Breadcrumb.Item class="min-w-0">
					<!-- At least 24 px tall: a target size the panel page checks (REQ-323-6). -->
					<Breadcrumb.Link href={resolve(item.href)} class="block min-h-6 truncate leading-6">
						{item.label}
					</Breadcrumb.Link>
				</Breadcrumb.Item>
				<Breadcrumb.Separator />
			{:else}
				<Breadcrumb.Item class="min-w-0">
					<Breadcrumb.Page class="truncate font-semibold">{item.label}</Breadcrumb.Page>
				</Breadcrumb.Item>
			{/if}
		{/each}
	</Breadcrumb.List>
</Breadcrumb.Root>
