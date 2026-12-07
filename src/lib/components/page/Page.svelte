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

<main class={cn('mx-auto block max-w-[118.75rem] p-4 md:p-8', className)}>
	{#if showTitle}
		<h1>{title}</h1>
	{/if}
	{@render children()}
</main>
