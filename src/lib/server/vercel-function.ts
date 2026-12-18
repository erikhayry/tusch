// The Vercel Function for every `/api` path. Wiring only: the API lives in src/lib/server.
// `scripts/vercel-output.mjs` bundles it with everything it imports. It stays out of
// `api/`: Vercel compiles a file there on its own, which can't resolve `#lib/…` and
// extensionless imports at run time, and routes only one path segment to `[...path]`.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handler } from './api/web-handler';
import { serveWithNode } from './node-adapter';

export default function serve(req: IncomingMessage, res: ServerResponse): Promise<void> {
	return serveWithNode(handler, req, res);
}
