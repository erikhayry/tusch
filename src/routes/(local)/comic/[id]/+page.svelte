<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { comicFileName } from '#lib/client/export/comic-html.ts';
	import { exportComicData } from '#lib/client/export/export-comic-data.ts';
	import Comic from '#lib/components/comic/Comic.svelte';
	import EditTitleForm from '#lib/components/forms/editTitleForm/EditTitleForm.svelte';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import Page from '#lib/components/page/Page.svelte';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import BookOpenIcon from '@lucide/svelte/icons/book-open';
	import UserPlusIcon from '@lucide/svelte/icons/user-plus';
	import DownloadIcon from '@lucide/svelte/icons/download';
	import { Button } from '#lib/components/ui/button/index.js';
	import { comicCountsLine } from '#lib/features/comics/client/comic-selectors.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { Data } from './+page';

	let { data }: { data: Data } = $props();

	const title = $derived(data.comic.title.trim() || m.untitledComic());
	const exportFileName = $derived(comicFileName(data.comic.title, 'json'));

	// The file is built (its images are read first) on click, so the link stays a link
	// with `download` and no form or button, like "Download comic" on the viewer.
	function exportComic(event: MouseEvent) {
		event.preventDefault();
		void exportComicData(data.comic);
	}
</script>

<!-- The top row places Back before the <h1> and View comic after it, so the page owns its <h1>. -->
<Page {title} showTitle={false}>
	{#if data.comic}
		<div class="mb-6 flex flex-wrap items-start gap-x-6 gap-y-4">
			<Button variant="outline" href={resolve(localizedHref('/'))}>
				<ArrowLeftIcon aria-hidden="true" />
				{m.back()}
			</Button>
			<!-- The count line sits close under the title; Edit title keeps a clear gap from both. -->
			<div class="flex min-w-0 flex-[1_1_13.75rem] flex-col items-start gap-1">
				<h1 class="m-0 wrap-anywhere">{title}</h1>
				<p class="m-0 text-sm text-muted-foreground">{comicCountsLine(data.comic)}</p>
				<div class="mt-2">
					<EditTitleForm comicId={data.comic.id} title={data.comic.title} />
				</div>
			</div>
			<div class="flex flex-wrap gap-2">
				<Button variant="outline" href={resolve(localizedHref(`/comic/${data.comic.id}/view`))}>
					<BookOpenIcon aria-hidden="true" />
					{m.viewComic()}
				</Button>
				<Button
					variant="outline"
					href={resolve(localizedHref(`/comic/create?from=${data.comic.id}`))}
				>
					<UserPlusIcon aria-hidden="true" />
					{m.newComicWithCharacters()}
				</Button>
				<Button
					variant="outline"
					href={resolve(localizedHref(`/comic/${data.comic.id}`))}
					download={exportFileName}
					onclick={exportComic}
				>
					<DownloadIcon aria-hidden="true" />
					{m.exportComicData()}
				</Button>
			</div>
		</div>
		{#if page.state.quickStripImagesFailed}
			<Alert.Root class="mb-6">
				<Alert.Description>{m.quickStripImagesFailed()}</Alert.Description>
			</Alert.Root>
		{/if}
		<Comic comic={data.comic} />
	{/if}
</Page>
