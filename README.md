# Gopeed JavaScript SDK

[![gopeed on npm](https://img.shields.io/npm/v/gopeed?logo=npm&label=gopeed)](https://www.npmjs.com/package/gopeed)
[![@gopeed/rest on npm](https://img.shields.io/npm/v/%40gopeed%2Frest?logo=npm&label=%40gopeed%2Frest)](https://www.npmjs.com/package/@gopeed/rest)
[![SDK CI](https://github.com/GopeedLab/gopeed-js/actions/workflows/sdk.yml/badge.svg)](https://github.com/GopeedLab/gopeed-js/actions/workflows/sdk.yml)

**English** · [简体中文](README_zh-CN.md)

The Gopeed JavaScript SDK for REST API integration and extension development.

## REST client

Enable the API in Gopeed, then install the client in your application.

```sh
npm install @gopeed/rest
```

This example sends a file to Gopeed and reads the first progress snapshot. `createTask()` returns a task ID you can keep to query, pause or resume the download later.

```js
import Client from '@gopeed/rest';

const client = new Client({ host: 'http://127.0.0.1:9999', token: '' });
const id = await client.createTask({
  req: { url: 'https://raw.githubusercontent.com/GopeedLab/gopeed/main/LICENSE' },
});

const { status, downloaded, total } = await client.getTaskStatus(id);
console.log(id, status, downloaded, total);
```

`new Client()` uses the local address and empty token shown above. For an authenticated instance, pass its API token. The client includes TypeScript declarations and exports `ApiError` for handling API errors. [Client reference](packages/gopeed-rest/README.md) · [OpenAPI specification](packages/gopeed-openapi/swagger.json)

## Extension development

Use Node.js 22.12+ and pnpm to scaffold and test an extension. Run `pnpm create gopeed-ext` for the interactive prompt, or supply the name and template directly.

```sh
pnpm create gopeed-ext hello --template vanilla
cd gopeed-extension-hello
pnpm install
pnpm test
```

The generator uses `gopeed-extension-hello` for the directory, manifest and package name. In the Vanilla JS template, Gopeed loads `index.js` when a URL matches a rule in `manifest.json`. Inside the handler, the host provides the `gopeed` global. For example, this resolver turns the template URL into a text file.

```js
gopeed.events.onResolve((ctx) => {
  const body = new Blob(['hello world']);
  const url = gopeed.runtime.blob.createObjectURL(body);
  ctx.res = {
    name: 'example',
    size: body.size,
    range: false,
    files: [{ name: 'hello.txt', path: '', size: body.size, req: { url } }],
  };
});
```

`pnpm test` runs the extension with the Gopeed CLI and verifies that downloading `https://example.com/blob` produces `example/hello.txt` containing `hello world`. To use TypeScript or bundle npm dependencies, choose `--template rspack`. Edit `src/index.ts`, run `pnpm check` for Biome and TypeScript, and run `pnpm test` to build and test the bundle. [Test host options](packages/testing/README.md)

## Packages

| Package                                                   | What it provides                                                                  |
| --------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [@gopeed/rest](packages/gopeed-rest/README.md)            | REST client for tasks, configuration and installed extensions                     |
| [@gopeed/types](packages/gopeed-types/README.md)          | TypeScript models for API requests and responses                                  |
| [gopeed](packages/gopeed/README.md)                       | Type declarations for the extension runtime and its events                        |
| [create-gopeed-ext](packages/create-gopeed-ext/README.md) | Project generator for Vanilla JS or Rspack with Biome                             |
| [@gopeed/testing](packages/testing/README.md)             | A CLI-backed test host for resolving URLs, checking downloads and running scripts |
| [@gopeed/rspack-plugin](packages/rspack-plugin/README.md) | Node module and global polyfills for extension bundles                            |

## Companion Skill

See [lazy file lists](skills/gopeed-dev/references/lazy-files.md) to browse a repository or cloud drive by directory and page. The [REST workflow](skills/gopeed-dev/references/rest.md) covers configuration patches, HTTP header rules, task failures and stopping seeding.

`gopeed-dev` is the Gopeed SDK’s companion skill for extension development and REST API integration. See [browser anchors and per-file options](skills/gopeed-dev/references/anchors.md) for a resolver that offers different actions on one page and shares a quality picker with the native app.

```sh
npx skills add GopeedLab/gopeed-js
```

Once installed, ask your agent to “Build a Gopeed extension that downloads the images on this album page” or “Add a Download with Gopeed button to my app.” To let the agent install and verify extensions, enable MCP in the Gopeed desktop app under **Settings → Advanced → API**, start the service, and add the configuration from **Setup guide** to your agent. [View the skill](skills/gopeed-dev/SKILL.md)

## Contributing

Use the pnpm version in `package.json`. From the repository root, run `pnpm install --frozen-lockfile`, then `pnpm build`. Run `pnpm check`, `pnpm test:types` and `pnpm test` before submitting a change. Generate the API reference with `pnpm run docs`.
