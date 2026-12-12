<script lang="ts">
	import CreateComicForm from '#lib/components/forms/createComicForm/CreateComicForm.svelte';
	import Page from '#lib/components/page/Page.svelte';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { Button } from '#lib/components/ui/button/index.js';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { resolve } from '$app/paths';
	import type { Data } from './+page';

	let { data }: { data: Data } = $props();
</script>

<!-- The back link sits above the heading, so the page places its own <h1> (Page's default would come first). -->
<Page title={m.createNewComic()} showTitle={false}>
	<Button href={resolve(localizedHref('/'))} variant="ghost" class="mb-4 -ms-2.5">
		<ArrowLeftIcon aria-hidden="true" />
		{m.backToComics()}
	</Button>
	<h1>{m.createNewComic()}</h1>
	<CreateComicForm source={data.source} />
</Page>
