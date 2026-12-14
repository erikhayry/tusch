<script lang="ts">
	import { resolve } from '$app/paths';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import DeleteItemForm from '#lib/components/forms/deleteItemForm/DeleteItemForm.svelte';
	import Image from '#lib/components/image/Image.svelte';
	import { AspectRatio } from '#lib/components/ui/aspect-ratio/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { comicMetaLine } from '#lib/features/comics/client/comic-selectors.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { primaryVariant } from '#lib/types/image-variants.ts';
	import { DB_ITEM_TYPE } from '#lib/utils/db/dbTypes.ts';
	import type { ComicCardProps } from './comicCardTypes.ts';

	let { comic, eager, listId }: ComicCardProps = $props();

	const cover = $derived(primaryVariant(comic.cover));
</script>

<Card.Root size="sm" class="h-full pt-0">
	<AspectRatio ratio={3 / 4} class="overflow-hidden bg-muted">
		{#if cover}
			<!-- The cover is decorative: the title and the Read and Edit links name the comic. -->
			<Image
				image={cover.asset}
				alt=""
				class="size-full object-cover"
				loading={eager ? 'eager' : 'lazy'}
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
			{listId}
			iconOnly
		/>
	</Card.Footer>
</Card.Root>
