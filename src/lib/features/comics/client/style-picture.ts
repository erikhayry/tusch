/**
 * The example picture of a custom style, as an object URL (REQ-602-1). A new URL per picture, so a
 * regenerated picture is a new image; the caller revokes the URL when it's replaced. The picture is
 * not stored with the comic, so it lives only as long as the form.
 */
export function stylePictureUrl(base64: string): string {
	return URL.createObjectURL(base64ToBlob(base64, 'image/webp'));
}

/** The picture the server sent as base64, as a blob for OPFS (REQ-604-1). */
export function base64ToBlob(base64: string, type: string): Blob {
	const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
	return new Blob([bytes], { type });
}
