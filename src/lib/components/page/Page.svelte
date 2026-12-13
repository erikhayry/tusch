<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.js';
	import type { Snippet } from 'svelte';

	// A page that places its own <h1> (the viewer sets it over the cover) turns the default off.
	let {
		title,
		showTitle = true,
		class: className,
		children,
	}: { title: string; showTitle?: boolean; class?: string; children: Snippet } = $props();

	const documentTitle = $derived(title === m.tusch() ? title : `${title} · ${m.tusch()}`);
</script>

<svelte:head><title>{documentTitle}</title></svelte:head>

<!-- The page's padding (p-4 md:p-8) plus the notch or home bar (REQ-479-6, REQ-479-7). The insets
     go into the padding itself: an extra wrapper element would change the DOM every page relies on.
     The top has no inset: the sticky header already sits under the notch and is the same height
     as its padding, so the inset would count twice. -->
<main
	class={cn(
		'mx-auto block max-w-[118.75rem] pt-4 pe-[calc(1rem+env(safe-area-inset-right))] pb-[calc(1rem+env(safe-area-inset-bottom))] ps-[calc(1rem+env(safe-area-inset-left))] md:pt-8 md:pe-[calc(2rem+env(safe-area-inset-right))] md:pb-[calc(2rem+env(safe-area-inset-bottom))] md:ps-[calc(2rem+env(safe-area-inset-left))]',
		className,
	)}
>
	{#if showTitle}
		<h1>{title}</h1>
	{/if}
	{@render children()}
</main>
