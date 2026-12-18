# Tusch

Tusch turns a source article into a comic using OpenAI. It is local-first: comics
are kept in the browser (`localStorage` and OPFS), and the server only proxies AI
generation.

v2 is being rebuilt on [Effect](https://effect.website) and Effect UI: a static
client plus one Effect `HttpApi` on a Vercel Function. The spec is in `docs/v2/`,
and the rules are in `docs/rules/`.

## Developing

```sh
pnpm install
pnpm run dev        # the app, with the API on /api
pnpm run check      # typecheck, Effect language service, Effect tests
pnpm run lint
pnpm run test:e2e   # scenarios against a production build, AI mocked
```

`CLAUDE.md` lists every command.
