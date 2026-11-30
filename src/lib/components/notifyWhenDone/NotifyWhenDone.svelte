<script lang="ts">
	import { notificationPermission } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';
</script>

<!-- Shown only while an AI action runs. Permission is asked for here, on the user's click, never on load. -->
{#if notificationPermission.state === 'default'}
	<button type="button" class="notify" onclick={() => notificationPermission.request()}>
		{m.notifyWhenDone()}
	</button>
{:else if notificationPermission.state === 'denied'}
	<p class="blocked">{m.notificationsBlocked()}</p>
{/if}

<style>
	.notify {
		inline-size: 100%;
		min-block-size: var(--control-min-size);
		font-size: var(--font-size-small);
	}

	.blocked {
		margin: 0;
		font-size: var(--font-size-small);
		color: var(--color-muted);
	}
</style>
