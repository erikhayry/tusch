<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import { invalidateAll } from '$app/navigation';
	import { enhance } from '$app/forms';
	import { setPages } from '#lib/features/comics/client/set-pages.ts';
	import {
		getSetPagesValues,
		PAGE_LAYOUT_VALUE_KEY,
	} from '#lib/features/comics/contracts/setPages.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { PageLayoutEnum } from '#lib/types/index.ts';
	import { PAGE_LAYOUT_LABELS, pageHoldsText } from './pageLabels';
	import type { PagesFormProps } from './pagesFormTypes';

	let { comicId, pages }: PagesFormProps = $props();
	const uid = $props.id();

	// The page's load reads the store, so it runs again to show which panels each page holds now.
	const handleSubmit = enhanceLocalCommand(getSetPagesValues, setPages, {
		onSuccess: () => void invalidateAll(),
	});
</script>

<form class="flex flex-col gap-3" method="POST" use:enhance={handleSubmit}>
	<input type="hidden" name="comicId" value={comicId} />
	<Field.Description id="{uid}-hint">{m.pagesHint()}</Field.Description>
	{#each pages as page (page.number)}
		<Field.Field>
			<Field.Label for="{uid}-page-{page.number}">
				{m.pageLayout({ page: page.number })}
			</Field.Label>
			<NativeSelect.Root
				id="{uid}-page-{page.number}"
				name={PAGE_LAYOUT_VALUE_KEY}
				value={page.layout}
				aria-describedby="{uid}-hint {uid}-page-{page.number}-holds"
			>
				{#each PageLayoutEnum.options as layout (layout)}
					<NativeSelect.Option value={layout}>{PAGE_LAYOUT_LABELS[layout]()}</NativeSelect.Option>
				{/each}
			</NativeSelect.Root>
			<Field.Description id="{uid}-page-{page.number}-holds">
				{pageHoldsText(page.panelNumbers)}
			</Field.Description>
		</Field.Field>
	{/each}
	<Button type="submit" class="self-start">{m.savePages()}</Button>
</form>
