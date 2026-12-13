<script lang="ts">
	import * as Field from '#lib/components/ui/field/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { notificationPermission } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { m } from '#lib/paraglide/messages.js';

	const id = $props.id();
	// Turned on here: it stays visible, on and locked, since only the browser can take the
	// permission back.
	let asked = $state(false);
	const on = $derived(notificationPermission.state === 'granted');
</script>

<!-- Shown only while an AI action runs. Permission is asked for here, on the user's click, never on load. -->
{#if notificationPermission.state === 'default' || (asked && on)}
	<Field.Field orientation="horizontal" class="w-auto justify-center">
		<Switch
			{id}
			checked={on}
			disabled={on}
			onCheckedChange={(checked) => {
				if (checked) {
					asked = true;
					void notificationPermission.request();
				}
			}}
		/>
		<Field.Label for={id}>{m.notifyWhenDone()}</Field.Label>
	</Field.Field>
{:else if notificationPermission.state === 'denied'}
	<p class="text-sm text-muted-foreground">{m.notificationsBlocked()}</p>
{/if}
