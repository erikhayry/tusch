<script lang="ts">
	import Page from '#lib/components/page/Page.svelte';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import type { Data } from './+page';

	let { data }: { data: Data } = $props();
</script>

{#if data.comic}
	<Page title={m.rawComicTitle()}>
		<Textarea
			class="font-mono"
			aria-label={m.rawComicJson()}
			value={JSON.stringify(data.comic, null, 2)}
		/>
	</Page>
{/if}
