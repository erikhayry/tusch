<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import ConfigForm from '#lib/components/forms/configForm/ConfigForm.svelte';
	import GlobalInstructionsForm from '#lib/components/forms/globalInstructionsForm/GlobalInstructionsForm.svelte';
	import LoginForm from '#lib/components/forms/loginForm/LoginForm.svelte';
	import Page from '#lib/components/page/Page.svelte';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import Heading from '#lib/components/relativeHeading/Heading.svelte';
	import Section from '#lib/components/relativeHeading/Section.svelte';
	import { m } from '#lib/paraglide/messages.js';
	import type { Props } from './+page';

	let { data }: { data: Props } = $props();
	const { config, hasKey, ...models } = $derived(data);
</script>

<Page title={m.settings()}>
	<!-- One column that can shrink below its content: the library's Textarea sizes to what is
	     typed (field-sizing: content), which would otherwise widen the page at 320 px. -->
	<div class="grid max-w-180 grid-cols-[minmax(0,1fr)] gap-6">
		<Card.Root>
			<Card.Content>
				<Section>
					<div class="flex flex-wrap items-center gap-2">
						<Heading class="m-0">{m.keyCardTitle()}</Heading>
						<Badge variant={hasKey ? 'secondary' : 'outline'}>
							{hasKey ? m.keyBadgeSaved() : m.keyBadgeMissing()}
						</Badge>
					</div>
					<!-- A saved key changes the model lists and the hints, which come from the page load. -->
					<LoginForm {hasKey} onSaved={refreshAll} />
				</Section>
			</Card.Content>
		</Card.Root>
		<Card.Root>
			<Card.Content>
				<ConfigForm {models} {config} {hasKey} />
			</Card.Content>
		</Card.Root>
		<Card.Root>
			<Card.Content>
				<GlobalInstructionsForm />
			</Card.Content>
		</Card.Root>
		<Button href={resolve(localizedHref('/'))} variant="outline" class="justify-self-start">
			<ArrowLeftIcon aria-hidden="true" />
			{m.back()}
		</Button>
	</div>
</Page>
