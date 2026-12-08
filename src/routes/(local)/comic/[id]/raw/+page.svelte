<script lang="ts">
	import Page from '#lib/components/page/Page.svelte';
	import { ScrollArea } from '#lib/components/ui/scroll-area/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { Data } from './+page';

	let { data }: { data: Data } = $props();
</script>

{#if data.comic}
	<Page title={m.rawComicTitle()}>
		<!-- shadcn-svelte has no code block: the JSON is a <pre> in a Scroll Area. The <pre> takes
		     focus, so a keyboard user can scroll it (REQ-037). -->
		<section aria-label={m.rawComicJson()}>
			<!-- Scrollable content must be focusable to be scrolled by keyboard (WCAG 2.1.1). -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<ScrollArea class="h-[70dvh] rounded-md border bg-muted" orientation="both">
				<pre class="m-0 p-4 font-mono text-sm" tabindex="0"><code
						>{JSON.stringify(data.comic, null, 2)}</code
					></pre>
			</ScrollArea>
		</section>
	</Page>
{/if}
