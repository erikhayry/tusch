# Fixtures

Data that v1 saved, which v2 must still read (docs/rules/testing.md, "Build for real
usage").

- `v1-example-comics.json`: the three example comics v1 put in a new visitor's
  library, in v1's order (complete, no images, minimal). Their images are in
  `static/examples/`. Generated from v1's `src/examples/*.ts` when v1 was removed
  (#621).
