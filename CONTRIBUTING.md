# Contributing

## Prose style

Keep `README.md`, docs, changelogs, and PR descriptions in casual, plain English:

- Skip em dashes, emoji bullets, and bold-label-plus-colon lists.
- Use sentence case in headings.
- Avoid LLM filler words (`seamlessly`, `streamline`, `pivotal`, `crucial`, `delve`, `landscape`, `robust`, `at its core`, `"it's not just X, it's Y"`).
- State plainly what works today and what isn't built yet.

## Development checks

`dist/` is gitignored and built by esbuild. Add tests under `test/*.test.ts` when changing behavior, and run `npm run test:ci` before opening a PR or pushing to `main`.
