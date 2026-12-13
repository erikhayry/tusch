<script module lang="ts">
	export const comicsListId = 'comics';
</script>

<script lang="ts">
	import { resolve } from '$app/paths';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import DeleteItemForm from '#lib/components/forms/deleteItemForm/DeleteItemForm.svelte';
	import ImportComicForm from '#lib/components/forms/importComicForm/ImportComicForm.svelte';
	import LoginForm from '#lib/components/forms/loginForm/LoginForm.svelte';
	import Image from '#lib/components/image/Image.svelte';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { AspectRatio } from '#lib/components/ui/aspect-ratio/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import Page from '#lib/components/page/Page.svelte';
	import Heading from '#lib/components/relativeHeading/Heading.svelte';
	import Section from '#lib/components/relativeHeading/Section.svelte';
	import { comicMetaLine } from '#lib/features/comics/client/comic-selectors.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { primaryVariant } from '#lib/types/image-variants.ts';
	import { DB_ITEM_TYPE } from '#lib/utils/db/dbTypes.ts';
	import type { Props } from './+page.ts';

	// The first four covers in the grid load eagerly; the rest lazily, so the first paint
	// isn't held up by covers below the fold (REQ-039, REQ-235-3).
	const EAGER_COVERS = 4;

	let { data }: { data: Props } = $props();

	const eagerCoverIds = $derived(
		new Set(
			data.comics
				.filter((comic) => primaryVariant(comic.cover))
				.slice(0, EAGER_COVERS)
				.map((comic) => comic.id),
		),
	);
</script>

<!-- The page's heading is "Your comics", so the app name isn't printed as a second h1. The
     document title stays "Tusch". -->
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

	<Section>
		<div class="mb-4 flex flex-wrap items-center gap-2">
			<h1 id={comicsListId} class="m-0">{m.yourComics()}</h1>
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
		<ul
			class="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(13.75rem,1fr))] gap-4 p-0"
			aria-labelledby={comicsListId}
		>
			{#each data.comics as comic (comic.id)}
				{@const cover = primaryVariant(comic.cover)}
				<li class="min-w-0">
					<Card.Root size="sm" class="h-full pt-0">
						<AspectRatio ratio={3 / 4} class="overflow-hidden bg-muted">
							{#if cover}
								<!-- The cover is decorative: the title and the Read and Edit links name the comic. -->
								<Image
									image={cover.asset}
									alt=""
									class="size-full object-cover"
									loading={eagerCoverIds.has(comic.id) ? 'eager' : 'lazy'}
									decoding="async"
								/>
							{:else}
								<span
									class="flex size-full items-center justify-center p-2 text-center text-muted-foreground"
								>
									{m.noCoverYet()}
								</span>
							{/if}
						</AspectRatio>
						<Card.Header>
							<Card.Title class="font-sans font-semibold wrap-anywhere">{comic.title}</Card.Title>
							<Card.Description>{comicMetaLine(comic)}</Card.Description>
						</Card.Header>
						<Card.Footer class="mt-auto flex flex-wrap gap-2">
							<Button
								variant="outline"
								href={resolve(localizedHref(`/comic/${comic.id}/view`))}
								aria-label={m.readComic({ title: comic.title })}
							>
								{m.read()}
							</Button>
							<Button
								variant="outline"
								href={resolve(localizedHref(`/comic/${comic.id}`))}
								aria-label={m.editComic({ title: comic.title })}
							>
								{m.edit()}
							</Button>
							<DeleteItemForm
								values={{
									comicId: comic.id,
									type: DB_ITEM_TYPE.enum.comics,
								}}
								label={m.deleteComic({ title: comic.title })}
								iconOnly
							/>
						</Card.Footer>
					</Card.Root>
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
	</Section>
</Page>
