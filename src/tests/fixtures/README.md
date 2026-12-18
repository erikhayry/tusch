# Fixtures

Data that v1 saved, which v2 must still read (docs/rules/testing.md, "Build for real
usage"). Never edit one to make a test pass: a fixture that v2 can't read is a bug in v2.

- `v1-example-comics.json`: the three example comics v1 put in a new visitor's
  library, in v1's order (complete, no images, minimal). Their images are in
  `static/examples/`. Generated from v1's `src/examples/*.ts` when v1 was removed
  (#621).
- `comics-db-*.json`: `comics_db` snapshots in each format v1 read (#625):
  - `comics-db-v2.json`: version 2 with every field v1 could save (set pages with an
    empty slot and a side panel, both image variants, fixed crops with an undo step,
    replaced images, box looks, a group, a written strip).
  - `comics-db-v2-examples.json`: version 2 holding the example comics.
  - `comics-db-v1.json`: version 1, whose pages only name a layout.
  - `comics-db-unversioned.json`: before versions, `[id, comic]` pairs, with one image
    file stored as both variants.
- `comics-db-*.v1-read.json`: the comics v1's own `readComicSnapshot` returned for
  each snapshot, run from v1's code in git history (`e1d3de1e`). v1 accepted all four.
- `comic-file-v1.json`: a comic file as v1's "Export comic data" wrote it (#654): the
  `{ format: 'tusch-comic', version: 1, comic }` envelope around the complete comic in
  `comics-db-v2.json`, each image `src` replaced by a data URL, as v1's `buildComicData`
  did (`src/lib/client/export/export-comic-data.ts`, removed in `dc39337b4`). Every image is
  the same 1×1 WebP, so the file stays small.
