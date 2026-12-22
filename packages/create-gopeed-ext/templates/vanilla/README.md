# Gopeed extension

This project resolves `https://example.com/blob` into a file named `example/hello.txt`. Gopeed loads `index.js` directly. Edit the resolver there and change the URL match in `manifest.json` to match your source.

## Run the test

With Node.js 22.12 or newer and pnpm, run the following from this directory.

```sh
pnpm install
pnpm test
```

The test in `test/extension.test.mjs` checks the resolved name and the downloaded bytes. The testing package downloads and caches its pinned CLI the first time you use it. Set `binaryPath`, `version` or `proxy` in `test/host-options.mjs` to configure your test environment.

To install in a running Gopeed instance, pass this directory's absolute path to its MCP tool `install_extension` as `path`. Call `get_extension` with the returned identity, then run `resolve_task` with your sample URL. The directory must be accessible to the Gopeed process.
