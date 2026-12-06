# Gopeed JavaScript SDK

Create an extension interactively with `pnpm create gopeed-ext`, or supply its name and template.

```sh
pnpm create gopeed-ext album --template rspack
cd gopeed-extension-album
pnpm install
pnpm test
```

Choose `vanilla` for plain JavaScript or `rspack` for TypeScript, Rspack and Biome. The generated test resolves a URL and downloads a Blob using Gopeed. The manifest, project folder and npm package share the chosen name.

| Package                         | Purpose                                                |
| ------------------------------- | ------------------------------------------------------ |
| `gopeed`                        | Extension host globals and event types                 |
| `@gopeed/types`, `@gopeed/rest` | REST models and HTTP client                            |
| `@gopeed/rspack-plugin`         | Node module and global polyfills for Rspack extensions |
| `@gopeed/testing`               | Run resolve, download and eval against the Gopeed CLI  |
| `create-gopeed-ext`             | Generate a Vanilla JS or Rspack project                |

`createTestHost({ extensionDir })` selects the exact Gopeed release recorded in the published testing package. On first use it downloads and caches the CLI for the platform. Set `version` to an exact tag or explicitly to `'latest'`. Set `binaryPath` to use a local executable offline. The selected tag is available as `host.version` and is undefined for a local binary. Each operation runs a separate CLI process. Pass the original URL to `download()` and register `host.dispose()` for teardown. Set `proxy` when creating a host to route extension requests, resolution and downloads through an upstream proxy. Node starts a local WebView RPC service when the host is created. Opening a page uses the system WebView and routes navigation and subresources through the same CLI proxy. A call can override the host proxy. Pass `webview: { network, address, token }` to use an existing WebView RPC service for the host or for one operation.

The repository distributes the [gopeed-dev skill](skills/gopeed-dev/SKILL.md). Install it using `npx skills add GopeedLab/gopeed-js --skill gopeed-dev`. Ask your agent to build an album resolver or add a “send to Gopeed” action to your application. For extension installation connect the agent to the target instance's MCP endpoint.

Develop with Node 22.12+ and the pnpm version in package.json. Run `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm test:types`, `pnpm check` and `pnpm test`. See [migration notes](MIGRATION.md).
