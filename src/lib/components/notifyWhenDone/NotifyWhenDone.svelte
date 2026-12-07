<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { notificationPermission } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
</script>

<!-- Shown only while an AI action runs. Permission is asked for here, on the user's click, never on load. -->
{#if notificationPermission.state === 'default'}
	<Button
		type="button"
		variant="outline"
		class="w-full"
		onclick={() => notificationPermission.request()}
	>
		{m.notifyWhenDone()}
	</Button>
{:else if notificationPermission.state === 'denied'}
	<p class="blocked">{m.notificationsBlocked()}</p>
{/if}

<style>
	.blocked {
		margin: 0;
		font-size: var(--font-size-small);
		color: var(--color-muted);
	}
</style>
