import {
	CharacterBoxesSchema,
	CreatedImageSchema,
	CreateImageSchema,
	CreatePanelSchema,
	InitialComicSchema,
	type CharacterBoxes,
	type CreatedImage,
	type CreateImage,
	type CreatePanel,
	type InitialComic,
	type StyleDescription,
	StyleDescriptionSchema,
	type OpenAiOutput,
} from './aiTypes';

function getOutputText(response: OpenAiOutput): string | undefined {
	const content = response.output.find((item) => item.type === 'message')?.content;

	return content?.find(({ type }) => type === 'output_text')?.text;
}

function parseOutputText(response: OpenAiOutput): unknown | undefined {
	const text = getOutputText(response);

	return text ? JSON.parse(text).data : undefined;
}

export function getComicFromOpenAiResponse(response: OpenAiOutput): InitialComic {
	const output = parseOutputText(response);

	return InitialComicSchema.parse(output);
}

function getImageData(response: OpenAiOutput): CreateImage {
	const output = parseOutputText(response);

	return CreateImageSchema.parse(output);
}

function getImageResult(response: OpenAiOutput): string | undefined {
	return response.output.find((item) => item.type === 'image_generation_call')?.result;
}

export function hasImage(response: OpenAiOutput): boolean {
	return Boolean(getImageResult(response));
}

export function getImageFromOpenAiResponse(response: OpenAiOutput): CreatedImage {
	const src = getImageResult(response);

	return CreatedImageSchema.parse({ src, ...getImageData(response) });
}

export function getPanelFromOpenAiResponse(response: OpenAiOutput): CreatePanel {
	const output = parseOutputText(response);

	return CreatePanelSchema.parse(output);
}

export function getStyleDescriptionFromOpenAiResponse(response: OpenAiOutput): StyleDescription {
	return StyleDescriptionSchema.parse(parseOutputText(response));
}

export function getCharacterBoxesFromOpenAiResponse(response: OpenAiOutput): CharacterBoxes {
	const output = parseOutputText(response);

	return CharacterBoxesSchema.parse(output);
}
