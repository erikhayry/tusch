// What a picture's own bytes say about it. Gemini draws PNG or JPEG as it likes, and gives no
// size, so both are read from the file rather than believed.

const TYPES = [
	['image/png', [0x89, 0x50, 0x4e, 0x47]],
	['image/jpeg', [0xff, 0xd8, 0xff]],
	['image/webp', [0x52, 0x49, 0x46, 0x46]],
] as const;

/** The type of a base64 picture, by how it starts; undefined for one it doesn't know. */
export function typeOfImage(base64: string) {
	const start = Buffer.from(base64.slice(0, 8), 'base64');
	return TYPES.find(([, bytes]) => bytes.every((byte, index) => start[index] === byte))?.[0];
}

/** The size in a JPEG's frame header: the first marker C0 to CF that isn't a table. */
function sizeOfJpeg(bytes: Buffer) {
	let at = 2;
	while (at + 9 <= bytes.length && bytes[at] === 0xff) {
		const marker = bytes.readUInt8(at + 1);
		if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
			return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
		}
		at += 2 + bytes.readUInt16BE(at + 2);
	}
	return undefined;
}

/** The size of a base64 PNG or JPEG in pixels; undefined for anything else. */
export function sizeOfImage(base64: string) {
	const type = typeOfImage(base64);
	const bytes = Buffer.from(base64, 'base64');
	if (type === 'image/png' && bytes.length >= 24) {
		return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
	}
	return type === 'image/jpeg' ? sizeOfJpeg(bytes) : undefined;
}
