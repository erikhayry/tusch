import { Layer } from 'effect';
import { HttpRouter, HttpServer } from 'effect/http';
import { ServerLive } from '../layers';

// Built once per instance: the Vercel Function, `vite dev` and `vite preview` all
// serve this handler (docs/rules/architecture.md, "Server and deployment").
export const { handler } = HttpRouter.toWebHandler(
	ServerLive.pipe(Layer.provide(HttpServer.layerServices)),
);
