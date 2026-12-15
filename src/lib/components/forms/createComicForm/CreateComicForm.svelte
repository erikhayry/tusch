<script lang="ts" module>
	export const createComicFormTestId = 'createcomicform-test-id';
</script>

<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import * as NativeSelect from '#lib/components/ui/native-select/index.js';
	import * as RadioGroup from '#lib/components/ui/radio-group/index.js';
	import { onDestroy, onMount, tick } from 'svelte';
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	import { localizedHref } from '#lib/components/header/header-navigation.ts';
	import { describedBy } from '#lib/forms/described-by.ts';
	import ProgressDialog from '#lib/components/progressDialog/ProgressDialog.svelte';
	import { createProgressDialog } from '#lib/components/progressDialog/progress-dialog.svelte.ts';
	import Section from '#lib/components/relativeHeading/Section.svelte';
	import { AiNotificationKindEnum } from '#lib/client/notifications/ai-notifications.svelte.ts';
	import { workflowDeps } from '#lib/client/workflow-deps.ts';
	import { withGroupOf } from '#lib/features/comics/client/comic-selectors.ts';
	import { createWrittenComic } from '#lib/features/comics/client/create-written-comic.ts';
	import { stylePictureUrl } from '#lib/features/comics/client/style-picture.ts';
	import { deleteStyle, saveStyle } from '#lib/features/comics/client/workflows/save-style.ts';
	import { readSavedStyles, type SavedStyle } from '#lib/features/comics/client/saved-styles.ts';
	import {
		explainGenerateStyleError,
		GENERATE_STYLE_ACTION,
		STYLE_WORDS_VALUE_KEY,
		type GenerateStyleResult,
	} from '#lib/features/comics/contracts/generateStyle.ts';
	import {
		DELETE_STYLE_ID_VALUE_KEY,
		getDeleteStyleValues,
		getSaveStyleValues,
		SAVE_STYLE_DESCRIPTION_VALUE_KEY,
		SAVE_STYLE_NAME_VALUE_KEY,
		SAVE_STYLE_PICTURE_VALUE_KEY,
	} from '#lib/features/comics/contracts/savedStyles.ts';
	import ConfirmRemoval from '../confirmRemoval/ConfirmRemoval.svelte';
	import { expectWorkflow } from '#lib/features/comics/client/workflows/asset-workflow.ts';
	import { commitGeneratedComic } from '#lib/features/comics/client/workflows/commit-generated-comic.ts';
	import { commitQuickStrip } from '#lib/features/comics/client/workflows/commit-quick-strip.ts';
	import {
		CREATE_COMIC_ACTION,
		explainComicInstructionsError,
		explainCustomStyleError,
		PANEL_COUNT_MAX,
		PANEL_COUNT_MIN,
		PREVIOUS_CHARACTERS_VALUE_KEY,
		PREVIOUS_PANELS_VALUE_KEY,
		STORY_KIND_VALUE_KEY,
		LAYOUT_VALUE_KEY,
		STORY_MAX_LENGTH,
		StoryKindEnum,
		type CreateComicResult,
		type StoryKind,
	} from '#lib/features/comics/contracts/createComic.ts';
	import { toCharacterPrompt, toPanelPrompt } from '#lib/features/comics/contracts/prompts.ts';
	import { encodeFormValue } from '#lib/forms/form-data.ts';
	import { COMIC_INSTRUCTIONS_VALUE_KEY } from '#lib/features/comics/contracts/comicInstructions.ts';
	import { IMAGE_FORMAT_LABELS } from '#lib/components/forms/imageFormatForm/imageFormatLabels.ts';
	import type { CreateComicFormProps } from './createComicFormTypes';
	import { withGlobalInstructions } from '#lib/features/settings/client/global-instructions.ts';
	import { enhanceAction } from '#lib/forms/enhance-action.ts';
	import { enhanceLocalCommand } from '#lib/forms/enhance-local-command.ts';
	import {
		ComicStartEnum,
		explainWrittenComicTitleError,
		getWrittenComicValues,
		TITLE_VALUE_KEY,
		type ComicStart,
	} from '#lib/features/comics/contracts/createWrittenComic.ts';
	import type { FieldMessages } from '#lib/forms/form-failure.ts';
	import { variantFailedMessage } from '#lib/forms/variant-failure.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import {
		COMIC_INSTRUCTIONS_MAX_LENGTH,
		ComicLayoutEnum,
		ComicStyleEnum,
		CUSTOM_STYLE_MAX_LENGTH,
		ImageFormatEnum,
		type ComicStyle,
		type ImageFormat,
		type PresetComicStyle,
	} from '#lib/types/index.ts';
	import { IMAGE_FORMAT_VALUE_KEY } from '#lib/utils/db/dbTypes.ts';

	/** Card copy by style id: a new style fails to compile until it has copy. */
	const STYLE_COPY: Record<ComicStyle, { name: () => string; description: () => string }> = {
		[ComicStyleEnum.enum.anime]: {
			name: () => m.styleAnime(),
			description: () => m.styleAnimeDescription(),
		},
		[ComicStyleEnum.enum['classic-marvel']]: {
			name: () => m.styleClassicMarvel(),
			description: () => m.styleClassicMarvelDescription(),
		},
		[ComicStyleEnum.enum['franco-belgian']]: {
			name: () => m.styleFrancoBelgian(),
			description: () => m.styleFrancoBelgianDescription(),
		},
		[ComicStyleEnum.enum.manga]: {
			name: () => m.styleManga(),
			description: () => m.styleMangaDescription(),
		},
		[ComicStyleEnum.enum.noir]: {
			name: () => m.styleNoir(),
			description: () => m.styleNoirDescription(),
		},
		[ComicStyleEnum.enum['newspaper-strip']]: {
			name: () => m.styleNewspaperStrip(),
			description: () => m.styleNewspaperStripDescription(),
		},
		[ComicStyleEnum.enum.watercolour]: {
			name: () => m.styleWatercolour(),
			description: () => m.styleWatercolourDescription(),
		},
		[ComicStyleEnum.enum.webtoon]: {
			name: () => m.styleWebtoon(),
			description: () => m.styleWebtoonDescription(),
		},
		[ComicStyleEnum.enum['pop-art']]: {
			name: () => m.stylePopArt(),
			description: () => m.stylePopArtDescription(),
		},
		[ComicStyleEnum.enum['ukiyo-e']]: {
			name: () => m.styleUkiyoE(),
			description: () => m.styleUkiyoEDescription(),
		},
		[ComicStyleEnum.enum['pencil-sketch']]: {
			name: () => m.stylePencilSketch(),
			description: () => m.stylePencilSketchDescription(),
		},
		[ComicStyleEnum.enum.linocut]: {
			name: () => m.styleLinocut(),
			description: () => m.styleLinocutDescription(),
		},
		[ComicStyleEnum.enum.engraving]: {
			name: () => m.styleEngraving(),
			description: () => m.styleEngravingDescription(),
		},
		[ComicStyleEnum.enum['pixel-art']]: {
			name: () => m.stylePixelArt(),
			description: () => m.stylePixelArtDescription(),
		},
		[ComicStyleEnum.enum['art-nouveau']]: {
			name: () => m.styleArtNouveau(),
			description: () => m.styleArtNouveauDescription(),
		},
		[ComicStyleEnum.enum.risograph]: {
			name: () => m.styleRisograph(),
			description: () => m.styleRisographDescription(),
		},
		[ComicStyleEnum.enum.crayon]: {
			name: () => m.styleCrayon(),
			description: () => m.styleCrayonDescription(),
		},
		[ComicStyleEnum.enum.graffiti]: {
			name: () => m.styleGraffiti(),
			description: () => m.styleGraffitiDescription(),
		},
		[ComicStyleEnum.enum['stained-glass']]: {
			name: () => m.styleStainedGlass(),
			description: () => m.styleStainedGlassDescription(),
		},
		[ComicStyleEnum.enum.custom]: {
			name: () => m.styleCustom(),
			description: () => m.styleCustomDescription(),
		},
	};

	/** Copy by story kind: the choice's name and the hint under it (REQ-499-4). */
	const STORY_KIND_COPY: Record<StoryKind, { name: () => string; hint: () => string }> = {
		[StoryKindEnum.enum.continue]: {
			name: () => m.createComicContinueStory(),
			hint: () => m.createComicContinueStoryHint(),
		},
		[StoryKindEnum.enum.new]: {
			name: () => m.createComicNewStory(),
			hint: () => m.createComicNewStoryHint(),
		},
	};

	/** Copy by start: the choice's name and the hint under it (REQ-494-1, REQ-583-1). */
	const START_COPY: Record<ComicStart, { name: () => string; hint: () => string }> = {
		[ComicStartEnum.enum.article]: {
			name: () => m.createComicFromSource(),
			hint: () => m.createComicFromSourceHint(),
		},
		[ComicStartEnum.enum.written]: {
			name: () => m.createComicWriteYourself(),
			hint: () => m.createComicWriteYourselfHint(),
		},
		[ComicStartEnum.enum.quick]: {
			name: () => m.createComicQuickStrip(),
			hint: () => m.createComicQuickStripHint(),
		},
	};

	/** Swatch image by preset id: a new preset fails to compile until it has one (Custom has none). */
	const SWATCH_SRC: Record<PresetComicStyle, string> = {
		anime: '/styles/anime.webp',
		'classic-marvel': '/styles/classic-marvel.webp',
		'franco-belgian': '/styles/franco-belgian.webp',
		manga: '/styles/manga.webp',
		noir: '/styles/noir.webp',
		'newspaper-strip': '/styles/newspaper-strip.webp',
		watercolour: '/styles/watercolour.webp',
		webtoon: '/styles/webtoon.webp',
		'pop-art': '/styles/pop-art.webp',
		'ukiyo-e': '/styles/ukiyo-e.webp',
		'pencil-sketch': '/styles/pencil-sketch.webp',
		linocut: '/styles/linocut.webp',
		engraving: '/styles/engraving.webp',
		'pixel-art': '/styles/pixel-art.webp',
		'art-nouveau': '/styles/art-nouveau.webp',
		risograph: '/styles/risograph.webp',
		crayon: '/styles/crayon.webp',
		graffiti: '/styles/graffiti.webp',
		'stained-glass': '/styles/stained-glass.webp',
	};

	let { source }: CreateComicFormProps = $props();

	// The earlier comic's characters always carry over; its panels only while the story continues.
	const sourceTitle = $derived(source?.title.trim() || m.untitledComic());
	const previousCharacters = $derived(source?.characters.map(toCharacterPrompt) ?? []);
	const previousPanels = $derived(source?.panels.map(toPanelPrompt) ?? []);

	// Counts UTF-16 code units, as the contract's `max` does, so the counter and the
	// rejection agree. Grouped by locale ("10 000" in sv-se, "10,000" in en).
	let story = $state('');
	const numbers = new Intl.NumberFormat(getLocale());
	const storyOver = $derived(story.length > STORY_MAX_LENGTH);

	// Portrait only by default (REQ-416-1): a new comic makes one image per panel and cover.
	// A comic made from an earlier one starts with that comic's style and format (REQ-499-2).
	// A comic saved without a format is `both` (REQ-103-1).
	// svelte-ignore state_referenced_locally
	let imageFormat = $state<ImageFormat>(
		source ? (source.imageFormat ?? ImageFormatEnum.enum.both) : ImageFormatEnum.enum.portrait,
	);
	// The card chosen: a preset, Custom, or a saved style (`savedStyleValue`).
	// svelte-ignore state_referenced_locally
	let styleChoice = $state<string>(source?.style ?? ComicStyleEnum.enum.anime);
	// svelte-ignore state_referenced_locally
	let customStyle = $state(source?.customStyle ?? '');
	// The example picture of a Custom style, as an object URL: made from the words, kept in this form only (REQ-602-1).
	let stylePicture = $state<string | undefined>();
	// The same picture as the server sent it (base64), and the name made with it: what "Save style" keeps (REQ-604-1).
	let stylePictureBase64 = $state<string | undefined>();
	let styleName = $state<string | undefined>();
	// Shown when the description was made but its picture wasn't (REQ-602-6).
	let stylePictureFailed = $state(false);
	// Once a description exists the button says "Generate again" (REQ-602-3), and "Save style" shows (REQ-604-2).
	let styleGenerated = $state(false);
	let styleGenerating = $state(false);
	// Saved styles are read from storage; each card's picture is an object URL, like the Custom picture.
	let savedStyles = $state<SavedStyle[]>(readSavedStyles());
	let savedPictures = $state<Record<string, string>>({});
	let deleteOpen = $state(false);
	// The saved card chosen, if any. It posts as Custom with its own description, so a comic made in it
	// keeps the words even after the style is deleted (REQ-604-3).
	const savedChosen = $derived(
		savedStyles.find((saved) => savedStyleValue(saved.id) === styleChoice),
	);
	const postedStyle = $derived(savedChosen ? ComicStyleEnum.enum.custom : styleChoice);
	// Each picture is an object URL: released when a new one replaces it, and when the form goes.
	onDestroy(() => {
		if (stylePicture) {
			URL.revokeObjectURL(stylePicture);
		}
		for (const url of Object.values(savedPictures)) {
			URL.revokeObjectURL(url);
		}
	});
	// Continuing is the default for a new comic from an earlier one (REQ-499-4).
	let storyKind = $state<StoryKind>(StoryKindEnum.enum.continue);
	// Writing the comic yourself (REQ-494) is offered for a new comic too, and for one made from an
	// earlier comic (REQ-581): it then starts with that comic's characters.
	let start = $state<ComicStart>(ComicStartEnum.enum.article);
	const writing = $derived(start === ComicStartEnum.enum.written);
	// A quick strip (REQ-583) asks only for the source and the style: no instructions, count or format.
	// It starts a new comic only, so a comic made from an earlier one doesn't offer it.
	const quick = $derived(!source && start === ComicStartEnum.enum.quick);
	const startOptions = $derived(
		source
			? ComicStartEnum.options.filter((kind) => kind !== ComicStartEnum.enum.quick)
			: ComicStartEnum.options,
	);
	// A strip is drawn in the newspaper style, unless the user picks another one after it.
	function chooseStart(next: string) {
		const kind = ComicStartEnum.safeParse(next);
		if (!kind.success) {
			return;
		}
		start = kind.data;
		if (kind.data === ComicStartEnum.enum.quick) {
			styleChoice = ComicStyleEnum.enum['newspaper-strip'];
		}
	}
	let title = $state('');
	let titleError = $state<string | undefined>();
	const customStyleOver = $derived(customStyle.length > CUSTOM_STYLE_MAX_LENGTH);
	let customStyleError = $state<string | undefined>();
	let instructions = $state('');
	const instructionsOver = $derived(instructions.length > COMIC_INSTRUCTIONS_MAX_LENGTH);
	let instructionsError = $state<string | undefined>();
	// The messages of the fields the server rejected; each one is shown next to its field.
	let fieldErrors = $state<FieldMessages>({});
	let submitButton: HTMLElement | null = $state(null);
	// Shown in place of the global loader while the comic is made (REQ-375-1). Focus returns to
	// the submit button when it closes; leaving the page does not cancel the request.
	const dialog = createProgressDialog({
		starter: () => submitButton ?? undefined,
		failureTitle: () => m.generationFailedComicTitle(),
	});

	const submit = withGlobalInstructions(
		enhanceAction<CreateComicResult>(
			m.loadingCreateComic(),
			async ({ data, showError }) => {
				const comic = withGroupOf(data.comic, source);
				// A quick strip's images are made after the comic is saved; its page then says which are missing.
				if (comic.layout === ComicLayoutEnum.enum.strip) {
					const missingImages = await commitQuickStrip(workflowDeps, comic);
					await goto(resolve(localizedHref(`/comic/${comic.id}`)), {
						state: { quickStripImagesFailed: missingImages > 0 },
					});
					return;
				}
				expectWorkflow(await commitGeneratedComic(workflowDeps, comic));
				// The comic is saved with the cover variant that was made (REQ-011).
				if (data.failedVariant) {
					showError(variantFailedMessage(data.failedVariant));
				}
				await goto(resolve(localizedHref(`/comic/${data.comic.id}`)));
			},
			{
				onFieldErrors: (messages) => {
					fieldErrors = messages;
				},
				progress: dialog.progress,
				notify: {
					kind: AiNotificationKindEnum.enum.comic,
					target: (data) => ({ comicId: data?.comic.id }),
				},
			},
		),
	);

	// A comic the user writes is made in the browser: no request, no key (REQ-494).
	const writtenSubmit = enhanceLocalCommand(getWrittenComicValues, (values) => {
		const comic = createWrittenComic(values, source);
		void goto(resolve(localizedHref(`/comic/${comic.id}`)));
	});

	function savedStyleValue(id: string): string {
		return `saved-${id}`;
	}

	function cardId(value: string): string {
		return `style-${value}`;
	}

	// The description, picture and name are kept until the style is saved or the Custom card is cleared.
	const generate = enhanceAction<GenerateStyleResult>(
		m.generatingStyle(),
		({ data }) => {
			customStyle = data.description;
			customStyleError = undefined;
			styleGenerated = true;
			styleName = data.name;
			stylePictureBase64 = data.picture;
			stylePictureFailed = data.picture === undefined;
			if (stylePicture) {
				URL.revokeObjectURL(stylePicture);
			}
			stylePicture = data.picture === undefined ? undefined : stylePictureUrl(data.picture);
		},
		{
			onFieldErrors: (messages) => {
				customStyleError = messages[STYLE_WORDS_VALUE_KEY];
			},
		},
	);

	// Empty words post nothing: the browser answers at once, as the description check does (REQ-602-2).
	const generateSubmit: SubmitFunction<GenerateStyleResult> = (input) => {
		customStyleError = explainGenerateStyleError(input.formData);
		if (customStyleError) {
			input.cancel();
			return;
		}
		styleGenerating = true;
		const handleResult = generate(input);
		if (typeof handleResult !== 'function') {
			styleGenerating = false;
			return;
		}
		return async (callback) => {
			styleGenerating = false;
			await handleResult(callback);
		};
	};

	/** Reads a saved card's picture from OPFS once; a missing one leaves its frame empty. */
	async function loadPicture(style: SavedStyle) {
		if (!style.picture) {
			return;
		}
		try {
			const url = await workflowDeps.assets.readUrl(style.picture);
			savedPictures = { ...savedPictures, [style.id]: url };
		} catch {
			// No picture to show: the card keeps its empty frame.
		}
	}
	// The saved cards' pictures are read once the page is up, as the stored styles are.
	onMount(() => {
		for (const style of savedStyles) {
			void loadPicture(style);
		}
	});

	/** Empties the Custom card: no words, no picture, no name, and nothing to save. */
	function clearCustomStyle() {
		customStyle = '';
		customStyleError = undefined;
		styleGenerated = false;
		styleName = undefined;
		stylePictureBase64 = undefined;
		stylePictureFailed = false;
		if (stylePicture) {
			URL.revokeObjectURL(stylePicture);
			stylePicture = undefined;
		}
	}

	/**
	 * Focus moves to a card when the button that had it goes (Save, Delete), so the keyboard
	 * keeps its place in the group.
	 */
	async function focusCard(value: string) {
		await tick();
		document.getElementById(cardId(value))?.focus();
	}

	// Local only: the picture is written to OPFS and the card to storage, with no request (REQ-604-1).
	const saveSubmit = enhanceLocalCommand(getSaveStyleValues, async (values) => {
		const saved = await saveStyle(workflowDeps, values);
		savedStyles = readSavedStyles();
		void loadPicture(saved);
		clearCustomStyle();
		styleChoice = savedStyleValue(saved.id);
		await focusCard(styleChoice);
	});

	// Local only: removes the card and its picture; comics made in the style keep their own copy (REQ-604-4).
	const deleteSubmit = enhanceLocalCommand(getDeleteStyleValues, async ({ id }) => {
		const cleanup = await deleteStyle(workflowDeps, id);
		if (!cleanup.ok) {
			console.warn('Could not remove the style picture', cleanup.failed);
		}
		const url = savedPictures[id];
		if (url) {
			URL.revokeObjectURL(url);
		}
		savedPictures = Object.fromEntries(Object.entries(savedPictures).filter(([key]) => key !== id));
		savedStyles = readSavedStyles();
		styleChoice = ComicStyleEnum.enum.anime;
		await focusCard(styleChoice);
	});

	// The description is checked here, before the request, so an invalid one posts nothing (REQ-97-2).
	const handleSubmit: SubmitFunction<CreateComicResult> = (input) => {
		customStyleError = explainCustomStyleError(input.formData);
		if (writing) {
			titleError = explainWrittenComicTitleError(input.formData);
			if (titleError || customStyleError) {
				input.cancel();
				return;
			}

			return writtenSubmit(input);
		}

		instructionsError = explainComicInstructionsError(input.formData);
		if (customStyleError || instructionsError) {
			input.cancel();
			return;
		}

		return submit(input);
	};
</script>

<Section data-testId={createComicFormTestId}>
	<p class="text-muted-foreground">
		{m.createComicIntro()}
		<!-- The longer intro line only fits beside the wide layout's heading width. -->
		<span class="hidden md:inline">{m.createComicIntroMore()}</span>
	</p>
	<!-- overflow-visible: the sticky footer needs a card that isn't a scroll container. -->
	<Card.Root class="overflow-visible">
		<Card.Content>
			<form method="post" action={`?/${CREATE_COMIC_ACTION}`} use:enhance={handleSubmit}>
				<!-- A comic written by hand takes the earlier comic's characters in the browser, so none are posted. -->
				{#if source && !writing}
					<input
						type="hidden"
						name={PREVIOUS_CHARACTERS_VALUE_KEY}
						value={encodeFormValue(previousCharacters)}
					/>
					<!-- Only while the story continues: a new story gets none of the earlier comic's panels. -->
					{#if storyKind === StoryKindEnum.enum.continue}
						<input
							type="hidden"
							name={PREVIOUS_PANELS_VALUE_KEY}
							value={encodeFormValue(previousPanels)}
						/>
					{/if}
				{/if}
				{#if quick}
					<input type="hidden" name={LAYOUT_VALUE_KEY} value={ComicLayoutEnum.enum.strip} />
				{/if}
				<Field.Group>
					<Field.Set>
						<Field.Legend variant="label" id="create-comic-start-legend">
							{m.createComicStartLabel()}
						</Field.Legend>
						<RadioGroup.Root
							value={start}
							onValueChange={chooseStart}
							aria-labelledby="create-comic-start-legend"
							class="grid grid-cols-1 gap-2"
						>
							{#each startOptions as kind (kind)}
								<Field.Field orientation="horizontal">
									<RadioGroup.Item
										value={kind}
										id={`create-comic-start-${kind}`}
										aria-labelledby={`create-comic-start-name-${kind}`}
										aria-describedby={`create-comic-start-hint-${kind}`}
									/>
									<Field.Content>
										<Field.Title id={`create-comic-start-name-${kind}`}>
											{START_COPY[kind].name()}
										</Field.Title>
										<Field.Description id={`create-comic-start-hint-${kind}`}>
											{START_COPY[kind].hint()}
										</Field.Description>
									</Field.Content>
								</Field.Field>
							{/each}
						</RadioGroup.Root>
					</Field.Set>
					{#if source}
						<p class="m-0 font-medium">{m.createComicCharactersFrom({ title: sourceTitle })}</p>
					{/if}
					{#if writing}
						<Field.Field>
							<Field.Label for="create-comic-title">{m.titleLabel()}</Field.Label>
							<Input
								id="create-comic-title"
								type="text"
								name={TITLE_VALUE_KEY}
								required
								bind:value={title}
								oninput={() => (titleError = undefined)}
								aria-invalid={titleError ? 'true' : undefined}
								aria-describedby={describedBy([], 'create-comic-title-error', titleError)}
							/>
							<Field.Error id="create-comic-title-error" errors={[{ message: titleError }]} />
						</Field.Field>
					{/if}
					<!-- Article fields: the AI reads them, so a comic written by hand has none (REQ-494). -->
					{#if !writing}
						{#if source}
							<Field.Set>
								<Field.Legend variant="label" id="create-comic-story-kind-legend">
									{m.createComicStoryKind()}
								</Field.Legend>
								<RadioGroup.Root
									name={STORY_KIND_VALUE_KEY}
									bind:value={storyKind}
									aria-labelledby="create-comic-story-kind-legend"
									class="grid grid-cols-1 gap-2"
								>
									{#each StoryKindEnum.options as kind (kind)}
										<Field.Field orientation="horizontal">
											<RadioGroup.Item
												value={kind}
												id={`create-comic-story-kind-${kind}`}
												aria-labelledby={`create-comic-story-kind-name-${kind}`}
												aria-describedby={`create-comic-story-kind-hint-${kind}`}
											/>
											<Field.Content>
												<Field.Title id={`create-comic-story-kind-name-${kind}`}>
													{STORY_KIND_COPY[kind].name()}
												</Field.Title>
												<Field.Description id={`create-comic-story-kind-hint-${kind}`}>
													{STORY_KIND_COPY[kind].hint()}
												</Field.Description>
											</Field.Content>
										</Field.Field>
									{/each}
								</RadioGroup.Root>
							</Field.Set>
						{/if}
						<Field.Field>
							<Field.Label for="create-comic-url">
								{m.urlToSource()}
								<span class="font-normal text-muted-foreground">{m.optional()}</span>
							</Field.Label>
							<Input
								id="create-comic-url"
								type="text"
								name="url"
								aria-invalid={fieldErrors.url ? 'true' : undefined}
								aria-describedby={describedBy(
									['create-comic-url-hint'],
									'create-comic-url-error',
									fieldErrors.url,
								)}
								placeholder={m.sourceUrlPlaceholder()}
							/>
							<Field.Description id="create-comic-url-hint">
								{m.createComicUrlHint()}
							</Field.Description>
							<Field.Error id="create-comic-url-error" errors={[{ message: fieldErrors.url }]} />
						</Field.Field>
						<Field.Separator>{m.createComicOr()}</Field.Separator>
						<Field.Field>
							<div class="flex flex-wrap items-baseline justify-between gap-2">
								<Field.Label for="create-comic-story">
									{m.yourStory()}
									<span class="font-normal text-muted-foreground">{m.optional()}</span>
								</Field.Label>
								<!-- Not a live region: it follows typing, and the field's label is what gets announced. -->
								<Field.Description
									id="create-comic-story-count"
									class={storyOver ? 'text-destructive' : undefined}
								>
									{m.createComicStoryCount({
										count: numbers.format(story.length),
										max: numbers.format(STORY_MAX_LENGTH),
									})}
								</Field.Description>
							</div>
							<Textarea
								id="create-comic-story"
								name="story"
								rows={6}
								bind:value={story}
								aria-invalid={fieldErrors.story ? 'true' : undefined}
								aria-describedby={describedBy(
									['create-comic-story-hint', 'create-comic-story-count'],
									'create-comic-story-error',
									fieldErrors.story,
								)}
							/>
							<Field.Description id="create-comic-story-hint">
								{m.createComicStoryHint()}
							</Field.Description>
							<Field.Error
								id="create-comic-story-error"
								errors={[{ message: fieldErrors.story }]}
							/>
						</Field.Field>
						{#if !quick}
							<Field.Field>
								<div class="flex flex-wrap items-baseline justify-between gap-2">
									<Field.Label for="create-comic-instructions">
										{m.createComicInstructionsLabel()}
									</Field.Label>
									<!-- Counts like the story's counter (REQ-372-1); the field's label is what gets announced. -->
									<Field.Description
										id="create-comic-instructions-count"
										class={instructionsOver ? 'text-destructive' : undefined}
									>
										{m.createComicStoryCount({
											count: numbers.format(instructions.length),
											max: numbers.format(COMIC_INSTRUCTIONS_MAX_LENGTH),
										})}
									</Field.Description>
								</div>
								<Textarea
									id="create-comic-instructions"
									name={COMIC_INSTRUCTIONS_VALUE_KEY}
									rows={3}
									bind:value={instructions}
									oninput={() => (instructionsError = undefined)}
									aria-invalid={instructionsError ? 'true' : undefined}
									aria-describedby={describedBy(
										['create-comic-instructions-count'],
										'create-comic-instructions-error',
										instructionsError,
									)}
								/>
								<Field.Error
									id="create-comic-instructions-error"
									errors={[{ message: instructionsError }]}
								/>
							</Field.Field>
							<Field.Field>
								<Field.Label for="create-comic-panel-count">
									{m.createComicPanelCount()}
									<span class="font-normal text-muted-foreground">{m.optional()}</span>
								</Field.Label>
								<Input
									id="create-comic-panel-count"
									type="number"
									name="panelCount"
									min={PANEL_COUNT_MIN}
									max={PANEL_COUNT_MAX}
									step="1"
									aria-invalid={fieldErrors.panelCount ? 'true' : undefined}
									aria-describedby={describedBy(
										['create-comic-panel-count-hint'],
										'create-comic-panel-count-error',
										fieldErrors.panelCount,
									)}
								/>
								<Field.Description id="create-comic-panel-count-hint">
									{m.createComicPanelCountHint()}
								</Field.Description>
								<Field.Error
									id="create-comic-panel-count-error"
									errors={[{ message: fieldErrors.panelCount }]}
								/>
							</Field.Field>
						{/if}
					{/if}
					{#if !quick}
						<Field.Field>
							<Field.Label for="create-comic-image-format">{m.imageFormat()}</Field.Label>
							<NativeSelect.Root
								id="create-comic-image-format"
								class="w-full"
								name={IMAGE_FORMAT_VALUE_KEY}
								bind:value={imageFormat}
								aria-invalid={fieldErrors[IMAGE_FORMAT_VALUE_KEY] ? 'true' : undefined}
								aria-describedby={describedBy(
									['create-comic-image-format-hint'],
									'create-comic-image-format-error',
									fieldErrors[IMAGE_FORMAT_VALUE_KEY],
								)}
							>
								{#each ImageFormatEnum.options as format (format)}
									<NativeSelect.Option value={format}>
										{IMAGE_FORMAT_LABELS[format]()}
									</NativeSelect.Option>
								{/each}
							</NativeSelect.Root>
							<Field.Description id="create-comic-image-format-hint">
								{m.createComicImageFormatHint()}
							</Field.Description>
							<Field.Error
								id="create-comic-image-format-error"
								errors={[{ message: fieldErrors[IMAGE_FORMAT_VALUE_KEY] }]}
							/>
						</Field.Field>
					{/if}
					<Field.Set>
						<Field.Legend id="create-comic-styles-legend">{m.comicStyles()}</Field.Legend>
						<!-- Choice cards (shadcn-svelte Field + RadioGroup): the whole card selects the style. -->
						<!-- No name: the posted style is the hidden field below, since a saved card posts as Custom. -->
						<RadioGroup.Root
							required
							aria-labelledby="create-comic-styles-legend"
							bind:value={styleChoice}
							class="grid grid-cols-1 gap-2 md:grid-cols-3"
						>
							{#each ComicStyleEnum.options as id (id)}
								{#if id === ComicStyleEnum.enum.custom}
									<!-- Saved styles come after the presets and before Custom (REQ-604-1). -->
									{#each savedStyles as saved (saved.id)}
										<Field.Label
											for={cardId(savedStyleValue(saved.id))}
											class="w-full flex-col items-stretch overflow-hidden"
										>
											{#if savedPictures[saved.id]}
												<img
													class="aspect-4/3 h-auto w-full max-w-none object-cover"
													src={savedPictures[saved.id]}
													alt=""
													width="640"
													height="480"
												/>
											{:else}
												<span class="aspect-4/3 w-full border bg-muted" aria-hidden="true"></span>
											{/if}
											<Field.Field orientation="horizontal">
												<RadioGroup.Item
													value={savedStyleValue(saved.id)}
													id={cardId(savedStyleValue(saved.id))}
													aria-labelledby={`saved-style-name-${saved.id}`}
													aria-describedby={`saved-style-description-${saved.id}`}
												/>
												<Field.Content>
													<Field.Title id={`saved-style-name-${saved.id}`}>
														{saved.name}
													</Field.Title>
													<Field.Description id={`saved-style-description-${saved.id}`}>
														{saved.description}
													</Field.Description>
												</Field.Content>
											</Field.Field>
										</Field.Label>
									{/each}
								{/if}
								<Field.Label
									for={`style-${id}`}
									class="w-full flex-col items-stretch overflow-hidden"
								>
									<!-- Decorative and outside the radio's name, so the name stays the style's name. -->
									{#if id === ComicStyleEnum.enum.custom}
										{#if stylePicture}
											<!-- Decorative: the card's name is what a screen reader announces, so the alt text is empty. -->
											<img
												class="aspect-4/3 h-auto w-full max-w-none object-cover"
												src={stylePicture}
												alt=""
												width="640"
												height="480"
											/>
										{:else}
											<span class="aspect-4/3 w-full border bg-muted" aria-hidden="true"></span>
										{/if}
									{:else}
										<!-- 640 × 480 is the size of every swatch file; the 4:3 ratio reserves the box before it loads. -->
										<img
											class="aspect-4/3 h-auto w-full max-w-none object-cover"
											src={SWATCH_SRC[id]}
											alt=""
											width="640"
											height="480"
											loading="lazy"
										/>
									{/if}
									<Field.Field orientation="horizontal">
										<RadioGroup.Item
											value={id}
											id={`style-${id}`}
											aria-labelledby={`style-name-${id}`}
											aria-describedby={`style-description-${id}`}
										/>
										<Field.Content>
											<Field.Title id={`style-name-${id}`}>{STYLE_COPY[id].name()}</Field.Title>
											<Field.Description id={`style-description-${id}`}>
												{STYLE_COPY[id].description()}
											</Field.Description>
										</Field.Content>
									</Field.Field>
								</Field.Label>
							{/each}
						</RadioGroup.Root>
					</Field.Set>
					{#if savedChosen}
						<!-- Removal asks first. The trigger sits here; its confirm button submits the delete form by id. -->
						<ConfirmRemoval
							label={m.deleteStyle()}
							formId="delete-style-form"
							bind:open={deleteOpen}
						/>
					{/if}
					<!-- Only while Custom is checked, so a preset comic sends no description (REQ-97-1). -->
					{#if styleChoice === ComicStyleEnum.enum.custom}
						<Field.Field>
							<div class="flex flex-wrap items-baseline justify-between gap-2">
								<Field.Label for="create-comic-custom-style">{m.customStyleLabel()}</Field.Label>
								<!-- Counts like the story's counter (REQ-307-1); the field's label is what gets announced. -->
								<Field.Description
									id="create-comic-custom-style-count"
									class={customStyleOver ? 'text-destructive' : undefined}
								>
									{m.createComicStoryCount({
										count: numbers.format(customStyle.length),
										max: numbers.format(CUSTOM_STYLE_MAX_LENGTH),
									})}
								</Field.Description>
							</div>
							<Textarea
								id="create-comic-custom-style"
								name="customStyle"
								rows={4}
								required
								bind:value={customStyle}
								oninput={() => (customStyleError = undefined)}
								aria-invalid={customStyleError ? 'true' : undefined}
								aria-describedby={customStyleError
									? 'create-comic-custom-style-count create-comic-custom-style-error'
									: 'create-comic-custom-style-count'}
							/>
							{#if customStyleError}
								<Field.Error id="create-comic-custom-style-error">{customStyleError}</Field.Error>
							{/if}
							<!-- Its own form, by id: a button inside the comic's form would become its default button, so Enter in a field would generate. -->
							<Button
								type="submit"
								form="generate-style-form"
								variant="outline"
								class="self-start"
								disabled={styleGenerating}
							>
								{#if styleGenerating}
									{m.generatingStyle()}
								{:else if styleGenerated}
									{m.generateStyleAgain()}
								{:else}
									{m.generateStyle()}
								{/if}
							</Button>
							{#if styleGenerated}
								<!-- Its own form, by id, like Generate: the words and picture it keeps are hidden fields there. -->
								<Button type="submit" form="save-style-form" variant="outline" class="self-start">
									{m.saveStyle()}
								</Button>
							{/if}
							{#if stylePictureFailed}
								<Field.Error id="create-comic-style-picture-error">
									{m.stylePictureFailed()}
								</Field.Error>
							{/if}
						</Field.Field>
					{/if}
					<input type="hidden" name="style" value={postedStyle} />
					{#if savedChosen}
						<input type="hidden" name="customStyle" value={savedChosen.description} />
					{/if}
				</Field.Group>
				{#if !writing}
					<p class="mt-6 mb-0 text-sm text-muted-foreground">
						<span>{m.createComicNeedsKey()}</span> ·
						<a href={resolve(localizedHref('/settings'))}>{m.settings()}</a>
					</p>
				{/if}
				<!-- The footer row stays in reach on a phone: it sticks to the bottom of the viewport.
				     The bar reaches the card's edges and the screen's bottom edge (its padding is the
				     home bar's inset), so the page does not show through below the buttons.
				     data-sticky-footer gives the page room below a focused control (app.css). -->
				<div
					data-sticky-footer
					class="sticky bottom-0 -mx-(--card-spacing) mt-6 bg-card px-(--card-spacing) pb-[env(safe-area-inset-bottom)] md:static md:mx-0 md:px-0 md:pb-0"
				>
					<div class="flex flex-wrap items-center justify-between gap-4 border-t py-4">
						<Button href={resolve(localizedHref('/'))} variant="ghost">{m.cancel()}</Button>
						<Button type="submit" bind:ref={submitButton}>{m.createComicSubmit()}</Button>
					</div>
				</div>
			</form>
			<!-- Local only: no request, so no action. The picture is a hidden field, as the words are. -->
			<form id="save-style-form" class="hidden" method="POST" use:enhance={saveSubmit}>
				<input type="hidden" name={SAVE_STYLE_NAME_VALUE_KEY} value={styleName ?? ''} />
				<input type="hidden" name={SAVE_STYLE_DESCRIPTION_VALUE_KEY} value={customStyle} />
				<input type="hidden" name={SAVE_STYLE_PICTURE_VALUE_KEY} value={stylePictureBase64 ?? ''} />
			</form>
			<!-- Its own form, not nested: the button above submits it by id. Its only field is the words, so the browser checks nothing. -->
			<form
				id="generate-style-form"
				class="hidden"
				method="post"
				action={`?/${GENERATE_STYLE_ACTION}`}
				use:enhance={generateSubmit}
			>
				<input type="hidden" name={STYLE_WORDS_VALUE_KEY} value={customStyle} />
			</form>
			<!-- Its confirm button submits it by id (ConfirmRemoval). Closed as it submits, like DeleteItemForm. -->
			<form
				id="delete-style-form"
				class="hidden"
				method="POST"
				use:enhance={deleteSubmit}
				onsubmit={() => (deleteOpen = false)}
			>
				<input type="hidden" name={DELETE_STYLE_ID_VALUE_KEY} value={savedChosen?.id ?? ''} />
			</form>
		</Card.Content>
	</Card.Root>
	<!-- Outside the form: its Cancel button must not submit it. -->
	<ProgressDialog
		open={dialog.open}
		startedAt={dialog.generation?.startedAt ?? 0}
		title={m.creatingComicTitle()}
		progressLabel={m.creatingComicProgress()}
		note={m.creatingComicNote()}
		announcement={m.creatingComicAnnouncement()}
		onCancel={() => dialog.cancel()}
		failure={dialog.failure}
		onRetry={() => dialog.retry()}
		onDismiss={() => dialog.dismiss()}
	/>
</Section>
