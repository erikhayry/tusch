# Tusch

Tusch turns a source article into a comic using OpenAI or Google Gemini. It is local-first: comics
are kept in the browser (`localStorage` and OPFS), and the server only proxies AI
generation.

Tusch v2 is built on [Effect](https://effect.website) and Effect UI: a static
client plus one Effect `HttpApi` on a Vercel Function. The spec is in `docs/v2/`,
and the rules are in `docs/rules/`. Comics saved by v1 open in v2 as they were.

## Using it

1. In Settings, choose OpenAI or Google, save your own key and choose the two models. The key stays on
   the server, in a cookie the page can't read.
2. Make a comic from an article or a story: a full comic, a quick strip, or one you
   write yourself.
3. Edit it in the workspace (panel images, text, the cast, the cover and its pages),
   read it in the Reader, and download, print or export it.

The app works offline once installed, except for the AI.

## Developing

```sh
pnpm install
pnpm run dev        # the app, with the API on /api
pnpm run check      # typecheck, Effect language service, Effect tests
pnpm run lint
pnpm run test:e2e   # scenarios against a production build, AI mocked
```

`CLAUDE.md` lists every command.
