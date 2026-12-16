// The Vercel Function for every `/api` path. Wiring only: the API lives in src/lib/server.
import { handler } from '../src/lib/server/api/web-handler';

// Vercel passes its own second argument, which is not the handler's Effect context.
const serve = (request: Request) => handler(request);

export const GET = serve;
export const POST = serve;
