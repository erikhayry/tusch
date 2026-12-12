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

<!-- The insets (REQ-479-6, REQ-479-7) are padding here, outside the spacing below, so the
	     page's own padding stays the same without a notch. -->
<main
	class={cn(
		'mx-auto block max-w-[118.75rem] pt-[env(safe-area-inset-top)] pe-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] ps-[env(safe-area-inset-left)]',
		className,
	)}
>
	<div class="p-4 md:p-8">
		{#if showTitle}
			<h1>{title}</h1>
		{/if}
		{@render children()}
	</div>
</main>
