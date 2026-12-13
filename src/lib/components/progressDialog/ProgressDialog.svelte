<script lang="ts">
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import InfoIcon from '@lucide/svelte/icons/info';
	import * as Alert from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Collapsible from '#lib/components/ui/collapsible/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Progress } from '#lib/components/ui/progress/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import NotifyWhenDone from '#lib/components/notifyWhenDone/NotifyWhenDone.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { Snippet } from 'svelte';
	import { type ProgressDialogProps } from './progressDialogTypes';

	let {
		open,
		startedAt,
		title,
		progressLabel,
		note,
		announcement,
		subtitle,
		onCancel,
		failure,
		onRetry,
		onDismiss,
	}: ProgressDialogProps & { subtitle?: Snippet } = $props();

	let retryButton = $state<HTMLButtonElement | null>(null);
	let now = $state(Date.now());

	// A failure takes focus on "Try again": the error is read first, and Enter sends the form again.
	$effect(() => {
		if (failure) {
			retryButton?.focus();
		}
	});

	$effect(() => {
		if (!open) {
			return;
		}
		now = Date.now();
		const interval = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(interval);
	});

	const elapsed = $derived(Math.max(0, Math.floor((now - startedAt) / 1000)));
	const clock = $derived(`${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`);
</script>

<!-- Controlled: only the submission opens and closes it. While it generates, Escape and a click
     outside would throw away a paid image, so Cancel generation is the only exit (REQ-301-2). Once
     it has failed there is nothing to lose, so Escape closes it like Close (REQ-447-4). The
     library's dialog traps focus; focus goes back to the starter from createProgressDialog. -->
<!-- Mounted only while open: the form that owns it can be replaced the moment the image is in,
     and a dialog still playing its exit animation would outlive it. -->
{#if open}
	<Dialog.Root
		open
		onOpenChange={(isOpen) => {
			if (!isOpen) {
				onDismiss();
			}
		}}
	>
		<Dialog.Content
			showCloseButton={false}
			escapeKeydownBehavior={failure ? 'close' : 'ignore'}
			interactOutsideBehavior="ignore"
			onOpenAutoFocus={(event) => {
				if (failure) {
					event.preventDefault();
				}
			}}
			onCloseAutoFocus={(event) => event.preventDefault()}
			class="justify-items-center text-center sm:max-w-sm"
		>
			{#if failure}
				<Dialog.Header class="items-center">
					<Dialog.Title class="font-heading text-2xl tracking-wide">{failure.title}</Dialog.Title>
				</Dialog.Header>
				<!-- The only live text of a failure: the message is read once, the title by the dialog's name. -->
				<Alert.Root variant="destructive" role="alert" class="text-left">
					<CircleAlertIcon aria-hidden="true" />
					<Alert.Description>
						<p>{failure.message}</p>
						{#if failure.details}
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
									<p class="font-mono text-xs wrap-anywhere">{failure.details}</p>
								</Collapsible.Content>
							</Collapsible.Root>
						{/if}
					</Alert.Description>
				</Alert.Root>
				<div class="grid w-full grid-cols-2 gap-2">
					<Button type="button" bind:ref={retryButton} onclick={onRetry}>{m.tryAgain()}</Button>
					<Button type="button" variant="outline" onclick={onDismiss}>{m.closeDialog()}</Button>
				</div>
			{:else}
				<!-- Reduced motion: a slower turn that still shows work is running (REQ-301-6). -->
				<Spinner
					aria-hidden="true"
					role="presentation"
					class="size-8 text-primary motion-reduce:[animation-duration:2.4s]"
				/>
				<Dialog.Header class="items-center">
					<Dialog.Title class="font-heading text-2xl tracking-wide">{title}</Dialog.Title>
					{#if subtitle}
						<Dialog.Description>{@render subtitle()}</Dialog.Description>
					{/if}
				</Dialog.Header>
				<!-- The only live text in the dialog; the timer below is deliberately outside any live region. -->
				<p class="sr-only" role="status">{open ? announcement : ''}</p>
				<div class="grid justify-items-center gap-1">
					<div class="text-4xl font-bold tabular-nums" role="timer">{clock}</div>
					<p class="text-xs uppercase text-muted-foreground">{m.generatingImageElapsed()}</p>
				</div>
				<!-- No value: an indeterminate bar, since the AI gives no progress. -->
				<Progress value={null} aria-label={progressLabel} />
				<Alert.Root class="text-left">
					<InfoIcon aria-hidden="true" />
					<Alert.Description>{note}</Alert.Description>
				</Alert.Root>
				<NotifyWhenDone />
				<Button type="button" variant="destructive" class="w-full" onclick={onCancel}>
					{m.cancelGeneration()}
				</Button>
			{/if}
		</Dialog.Content>
	</Dialog.Root>
{/if}
