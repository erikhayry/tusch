import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { pipeline } from 'node:stream/promises';

type WebHandler = (request: Request) => Promise<Response>;

function toRequest(req: IncomingMessage): Request {
	const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
	const headers = new Headers();
	for (const [name, value] of Object.entries(req.headers)) {
		for (const one of Array.isArray(value) ? value : [value]) {
			if (one !== undefined) {
				headers.append(name, one);
			}
		}
	}
	const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
	return new Request(url, {
		method: req.method ?? 'GET',
		headers,
		...(hasBody && { body: Readable.toWeb(req) as ReadableStream, duplex: 'half' }),
	});
}

/**
 * Serves a web handler from Node's `http` server, so `vite dev` and `vite preview`
 * run the same handler as the Vercel Function.
 */
export async function serveWithNode(
	handler: WebHandler,
	req: IncomingMessage,
	res: ServerResponse,
): Promise<void> {
	const response = await handler(toRequest(req));
	res.statusCode = response.status;
	response.headers.forEach((value, name) => {
		if (name !== 'set-cookie') {
			res.setHeader(name, value);
		}
	});
	// Several cookies can't share one header line.
	const cookies = response.headers.getSetCookie();
	if (cookies.length > 0) {
		res.setHeader('set-cookie', cookies);
	}
	if (response.body) {
		await pipeline(Readable.fromWeb(response.body as NodeReadableStream), res);
	} else {
		res.end();
	}
}
