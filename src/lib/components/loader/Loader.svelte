<script lang="ts" module>
	export const loaderTestId = 'loader-test-id';
</script>

<script lang="ts">
	import NotifyWhenDone from '#lib/components/notifyWhenDone/NotifyWhenDone.svelte';
	import { Progress } from '#lib/components/ui/progress/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { m } from '#lib/paraglide/messages.js';
	import { globalLoading } from '#lib/utils/states/loading.svelte.ts';

	const labelId = $props.id();
</script>

<div data-testId={loaderTestId} class="mx-auto w-full max-w-[118.75rem] px-4 text-sm md:px-6">
	<!-- Only the label and "Done" are announced; the ticking seconds stay outside the live region. -->
	<div aria-live="polite" role="status" class="text-muted-foreground">
		{#if globalLoading.isLoading}
			<span id={labelId}>{globalLoading.label}</span>
		{:else if globalLoading.succeeded}
			<span class="sr-only">{m.done()}</span>
		{/if}
	</div>
	<!-- A named landmark (satisfies axe `region`), rendered only while running. Not a live region, so the ticking seconds are never announced. -->
	{#if globalLoading.isLoading}
		<section aria-labelledby={labelId} class="flex flex-col gap-2 pt-2 pb-4 text-muted-foreground">
			<div class="flex items-center gap-2">
				<Spinner aria-hidden="true" role="presentation" class="text-primary" />
				<!-- No value: an indeterminate bar, since the AI gives no progress. -->
				<Progress value={null} aria-labelledby={labelId} class="flex-1" />
				<span class="tabular-nums">
					{m.elapsedSeconds({ seconds: globalLoading.elapsedSeconds })}
				</span>
			</div>
			{#if globalLoading.notifiable}
				<NotifyWhenDone />
			{/if}
		</section>
	{/if}
</div>
