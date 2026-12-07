# Building IR Capture from Source (Mozilla AMO Reviewer Guide)

This extension is written in TypeScript and bundled with `esbuild` (without minification or obfuscation).

## Prerequisites

- Linux, macOS, or Windows
- Node.js `22.x` LTS (verified with `node v22.22.0` and `npm 10+`)
- `zip` CLI utility (for `npm run package`)

## Reproducing the Extension Build

Run the following commands from the extracted source root:

```bash
npm ci
npm run test:ci
```

`npm run test:ci` runs `tsc --noEmit`, runs the Node unit test suite, builds the unminified JavaScript files into `dist/`, and packages:

- `release/ir-capture-firefox-v0.1.0.zip` (exact match for the uploaded Firefox AMO add-on)
- `release/ir-capture-chromium-v0.1.0.zip` (Chromium / Edge manifest variant)
