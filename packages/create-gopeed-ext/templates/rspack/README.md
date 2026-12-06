# Gopeed extension

This project resolves `https://example.com/blob` into `example/hello.txt`. Edit the resolver in `src/index.ts` and its URL match in `manifest.json`. Rspack writes the manifest entry to `dist/index.js`.

## Build and test

With Node.js 22.12 or newer and pnpm, run the following from this directory.

```sh
pnpm install
pnpm check
pnpm test
```

`pnpm check` runs Biome and TypeScript. `pnpm test` creates a production bundle and checks the resolved filename and downloaded bytes with the Gopeed CLI. Use `pnpm build` for a production build or `pnpm watch` to rebuild on edit. The Rspack config includes the Gopeed Node polyfills.

The testing package downloads and caches its pinned CLI on first use. Set `binaryPath`, `version` or `proxy` in `test/host-options.mjs` to configure your environment. Adapt `test/extension.test.mjs` to check your extension's output.

To install the built project in a running Gopeed instance, pass the absolute directory containing `manifest.json` to its MCP tool `install_extension` as `path`. Call `get_extension` with the returned identity, then run `resolve_task` with your sample URL. The directory and built entry must be accessible to the Gopeed process.
