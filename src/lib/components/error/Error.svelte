<script lang="ts" module>
	export const errorTestId = 'error-test-id';
</script>

<script lang="ts">
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Collapsible from '#lib/components/ui/collapsible/index.js';
	import { m } from '#lib/paraglide/messages.js';

	import { globalError } from '#lib/utils/states/error.svelte.ts';
</script>

<!-- The live region stays rendered while empty: a live region must be in the accessibility
     tree before its content changes for the change to be announced. -->
<div
	data-testId={errorTestId}
	aria-live="polite"
	role="status"
	class="mx-auto w-full max-w-[118.75rem] px-4 md:px-6"
>
	{#if globalError.error.isError}
		<!-- role="none": the surrounding status region announces it, once. -->
		<Alert.Root variant="destructive" role="none" class="my-4">
			<CircleAlertIcon aria-hidden="true" />
			<Alert.Title>{m.error()}</Alert.Title>
			<Alert.Description>
				<p>{globalError.error.message}</p>
				{#if globalError.error.details}
					<Collapsible.Root>
						<Collapsible.Trigger>
							{#snippet child({ props })}
								<Button {...props} variant="link" class="group h-auto px-0 text-destructive">
									{m.showDetails()}
									<ChevronDownIcon
										aria-hidden="true"
										class="transition-transform group-data-[state=open]:rotate-180"
									/>
								</Button>
							{/snippet}
						</Collapsible.Trigger>
						<Collapsible.Content>
							<p class="font-mono text-xs wrap-anywhere">{globalError.error.details}</p>
						</Collapsible.Content>
					</Collapsible.Root>
				{/if}
			</Alert.Description>
		</Alert.Root>
	{/if}
</div>
