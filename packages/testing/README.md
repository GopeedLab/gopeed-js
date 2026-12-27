# @gopeed/testing

Run an extension against the Gopeed CLI from a Node.js test. Install the package with `pnpm add -D @gopeed/testing`. Build any bundled scripts referenced by your manifest before creating the host.

Each CLI resolve returns a complete listing. To test a multi-request lazy preview, use a compatible running host and the [REST client](../gopeed-rest/README.md#browse-a-large-folder).

```js
import assert from 'node:assert/strict';
import test from 'node:test';
import { createTestHost } from '@gopeed/testing';

test('resolves and saves the example file', async (t) => {
  const host = await createTestHost({ extensionDir: process.cwd() });
  t.after(() => host.dispose());

  const url = 'https://example.com/blob';
  const { res } = await host.resolve(url);
  assert.equal(res.files[0].name, 'hello.txt');

  const { files } = await host.download(url);
  assert.equal(files[0].relativePath, 'example/hello.txt');
});
```

## Choose the CLI

| Option on `createTestHost`                        | Behavior                                                                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `{ extensionDir }`                                | Uses the stable CLI tag recorded when the npm package was built. Read it from `host.version`.                                         |
| `{ extensionDir, version: 'vX.Y.Z' }`             | Select an exact published Gopeed tag that includes the CLI archives. Pass `'latest'` to look up the current release explicitly.       |
| `{ extensionDir, binaryPath: '/path/to/gopeed' }` | Uses the specified local executable. `host.version` is `undefined`. Creating the host never runs the executable to query its version. |

Remote selection downloads one platform archive on the first cache miss. The default cache is `~/.cache/gopeed/testing`, keyed by tag, OS and architecture. Set `cacheDir` to share a different cache across test runs.

## Operations and cleanup

- `resolve(url, options?)` returns the resource metadata. `download(url, options?)` resolves the original URL and saves all files in a single invocation, including files backed by Blob URLs. Both accept `labels` and extension `settings`.
- A download receipt contains `status` and `files`. Each file has an absolute `path`, its byte `size` and a portable `relativePath` when it lies inside the output directory. Supply `outputDir` to keep files after teardown.
- `eval(code)` and `evalFile(path)` evaluate JavaScript in the CLI runtime. Each call starts a separate CLI process.
- `timeoutMs` sets the host or operation timeout. Pass an `AbortSignal` as `signal` to cancel one call. `host.dispose()` stops active operations and the managed WebView service and removes temporary output.

## Proxy and WebView

Set `proxy` to an upstream URL on the host or a single call. The managed system WebView uses that invocation's proxy for navigation and subresources. Node starts an authenticated loopback RPC service when you create the host. Opening a page uses WKWebView on macOS, WebView2 on Windows or WebKitGTK on Linux. Linux WebView tests need a display or Xvfb.

```js
const host = await createTestHost({ extensionDir, proxy: 'http://127.0.0.1:7890' });
try {
  await host.resolve(url, { proxy: 'http://127.0.0.1:8080' });
} finally {
  await host.dispose();
}
```

Set `webview: false` for tests that run without a WebView. To connect an existing service, pass `webview: { network, address, token }` when creating the host or calling an operation. The network can be `'tcp'` or `'unix'`.

With a host supporting multi-select settings, pass arrays directly, for example `await host.resolve(url, { settings: { subs: ['zh', 'en'], tracks: [0, 2] } })`. Each array becomes one JSON-encoded `--setting` value.
