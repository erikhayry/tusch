<script module lang="ts">
	export const comicsListId = 'comics';
</script>

<script lang="ts">
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import ComicCard from '#lib/components/comicCard/ComicCard.svelte';
	import ImportComicForm from '#lib/components/forms/importComicForm/ImportComicForm.svelte';
	import LoginForm from '#lib/components/forms/loginForm/LoginForm.svelte';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { resolve } from '$app/paths';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import Page from '#lib/components/page/Page.svelte';
	import Heading from '#lib/components/relativeHeading/Heading.svelte';
	import Section from '#lib/components/relativeHeading/Section.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import { primaryVariant } from '#lib/types/image-variants.ts';
	import type { Props } from './+page.ts';

	// The first four covers in the grid load eagerly; the rest lazily, so the first paint
	// isn't held up by covers below the fold (REQ-039, REQ-235-3). Groups come first on the page.
	const EAGER_COVERS = 4;

	let { data }: { data: Props } = $props();

	const eagerCoverIds = $derived(
		new Set(
			[...data.groups.flatMap(({ comics }) => comics), ...data.singles]
				.filter((comic) => primaryVariant(comic.cover))
				.slice(0, EAGER_COVERS)
				.map((comic) => comic.id),
		),
	);

	const gridClass =
		'm-0 grid list-none grid-cols-[repeat(auto-fill,minmax(13.75rem,1fr))] gap-4 p-0';
</script>

<!-- The page's heading is "Your comics", so the app name isn't printed as a second h1. The
     document title stays "Tusch". The groups are sections of their own, not inside this block,
     so their headings are h2 (REQ-533). -->
<Page title={m.tusch()} showTitle={false}>
	{#if data.showWelcome}
		<Card.Root class="mb-6">
			<Card.Content>
				<Section>
					<Heading class="mt-0">{m.welcomeHeading()}</Heading>
					<p>{m.welcomeSentence()}</p>
					<LoginForm hasKey={data.hasKey} />
				</Section>
			</Card.Content>
		</Card.Root>
	{/if}

	<div>
		<div class="mb-4 flex flex-wrap items-center gap-2">
			<h1 id={comicsListId} tabindex="-1" class="m-0">{m.yourComics()}</h1>
			<Badge variant="secondary">{data.comics.length}</Badge>
			<ImportComicForm />
		</div>
		{#if data.comics.length === 0}
			<Empty.Root class="mb-4 border p-6">
				<Empty.Header>
					<Empty.Title>{m.emptyLibrary()}</Empty.Title>
				</Empty.Header>
			</Empty.Root>
		{/if}
		{#each data.groups as group, index (index)}
			{@const first = group.comics[0]}
			<Section class="mb-8">
				<div class="mb-4 flex flex-wrap items-center gap-2">
					<Heading class="m-0 font-sans wrap-anywhere">{first?.title}</Heading>
					<Badge variant="secondary">{m.comicGroupCount({ count: group.comics.length })}</Badge>
				</div>
				<ul class={gridClass} aria-label={m.comicGroupLabel({ title: first?.title ?? '' })}>
					{#each group.comics as comic (comic.id)}
						<li class="min-w-0">
							<ComicCard {comic} eager={eagerCoverIds.has(comic.id)} listId={comicsListId} />
						</li>
					{/each}
				</ul>
			</Section>
		{/each}
		<ul class={gridClass} aria-labelledby={comicsListId}>
			{#each data.singles as comic (comic.id)}
				<li class="min-w-0">
					<ComicCard {comic} eager={eagerCoverIds.has(comic.id)} listId={comicsListId} />
				</li>
			{/each}
			<li class="min-w-0">
				<a
					class="flex h-full min-h-40 flex-col justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-foreground no-underline hover:bg-muted"
					href={resolve(localizedHref('/comic/create'))}
				>
					<span class="flex items-center gap-2 font-semibold underline">
						<PlusIcon aria-hidden="true" class="size-4" />
						{m.createNewComic()}
					</span>
					<span class="text-sm text-muted-foreground">{m.createComicTileHint()}</span>
				</a>
			</li>
		</ul>
	</div>
</Page>
