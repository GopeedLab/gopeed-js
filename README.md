# Gopeed JavaScript SDK

Build an extension that turns a webpage into downloadable files, or give an application a “Download with Gopeed” action. Extensions run JavaScript inside Gopeed. Applications use the REST client to create, monitor and manage tasks on a running instance.

The examples below use Node.js 22.12 or newer and pnpm. [Gopeed developer documentation](https://docs.gopeed.com/dev.html)

## Create an extension

Run `pnpm create gopeed-ext` to choose a name and template interactively. To generate a project in a script, supply both options.

```sh
pnpm create gopeed-ext album --template rspack
cd gopeed-extension-album
pnpm install
pnpm test
```

The name `album` becomes `gopeed-extension-album` in the directory, package and manifest. You can also pass `--name album`. Both templates include a resolver and a test that checks the filename and contents of a downloaded Blob.

| Template  | Edit                                                | Run                                                                                        |
| --------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `vanilla` | `index.js` and the URL match in `manifest.json`     | `pnpm test` runs the script directly in Gopeed.                                            |
| `rspack`  | `src/index.ts` and the URL match in `manifest.json` | `pnpm test` builds `dist/index.js` before testing. `pnpm check` runs Biome and TypeScript. |

Gopeed loads the script listed in the manifest when a URL matches. Handle the request in `gopeed.events.onResolve` and set `ctx.res` to the files you want Gopeed to download. [Example resolver](packages/create-gopeed-ext/templates/vanilla/index.js)

To try the extension in a running Gopeed instance, connect to its MCP endpoint and call `install_extension` with the absolute project `path` on the Gopeed host. Use the returned identity with `get_extension`, then call `resolve_task` with the URL in your manifest. For a Git installation, supply a repository `url` that contains the manifest and its script entries.

## Connect a REST client

Enable the API in the target Gopeed instance and install the client with `pnpm add @gopeed/rest`. Use the host and API token from that instance. The local default is `http://127.0.0.1:9999` with an empty token.

```js
import Client from '@gopeed/rest';

const client = new Client({ host: 'http://127.0.0.1:9999', token: '' });
const id = await client.createTask({ req: { url: 'https://example.com/file.zip' } });
const status = await client.getTaskStatus(id);
console.log(id, status.status, status.downloaded, status.total);
```

Use `@gopeed/types` for explicit request and response types. For other languages, use the OpenAPI specification. [REST client](packages/gopeed-rest/README.md) · [OpenAPI](packages/gopeed-openapi/swagger.json)

## Test with the Gopeed CLI

The generated project configures its host in `test/host-options.mjs`. Each operation starts a Gopeed CLI process. Pass the original URL to `download()` so the extension resolves the files and downloads all of them in one process, including temporary Blob URLs.

```js
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createTestHost } from '@gopeed/testing';

test('downloads the example extension file', async (t) => {
  const host = await createTestHost({ extensionDir: process.cwd() });
  t.after(() => host.dispose());

  const url = 'https://example.com/blob';
  const { res } = await host.resolve(url);
  assert.deepEqual(
    res.files.map((file) => file.name),
    ['hello.txt'],
  );

  const { files } = await host.download(url);
  assert.deepEqual(
    files.map((file) => file.relativePath),
    ['example/hello.txt'],
  );
  assert.equal(await readFile(files[0].path, 'utf8'), 'hello world');
});
```

The published testing package pins a CLI release at build time. On first use it downloads the ZIP for your OS and architecture and caches the executable. `host.version` returns the selected tag. Pass `version` for another release or `binaryPath` for a local CLI. Node starts a system WebView RPC service by default. Set `proxy` on the host to share one upstream proxy between the CLI and WebView, or override it on an individual call. [Testing options and examples](packages/testing/README.md)

## Develop with an agent

Install the repository's skill with `npx skills add GopeedLab/gopeed-js --skill gopeed-dev`. Ask your agent to “build an extension that resolves the files on this album page” or “add a Send to Gopeed action to my app.” Connect the agent to the target Gopeed MCP endpoint to install and verify an extension there. [gopeed-dev skill](skills/gopeed-dev/SKILL.md)

## Workspace development

Use Node.js 22.12 or newer and the pnpm version in `package.json`. Rslib builds the SDK libraries. The workspace build also regenerates the OpenAPI specification.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm check
pnpm test:types
pnpm test
pnpm run docs
```

| Package                                                   | Purpose                                                |
| --------------------------------------------------------- | ------------------------------------------------------ |
| [gopeed](packages/gopeed/README.md)                       | Extension runtime declarations and event types         |
| [@gopeed/types](packages/gopeed-types/README.md)          | REST request and response models                       |
| [@gopeed/rest](packages/gopeed-rest/README.md)            | REST client and transport                              |
| [@gopeed/rspack-plugin](packages/rspack-plugin/README.md) | Node module and global polyfills for extension bundles |
| [@gopeed/testing](packages/testing/README.md)             | Extension integration tests using the Gopeed CLI       |
| [create-gopeed-ext](packages/create-gopeed-ext/README.md) | Vanilla JS and Rspack project generator                |
