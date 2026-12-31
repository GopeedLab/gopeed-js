# @gopeed/testing

Install with `pnpm add -D @gopeed/testing` and build the scripts referenced by your extension manifest. Each test host starts one local `gopeed host` process on the first request. Its [SDK client](../gopeed-rest/README.md) sends requests through stdin and reads results from stdout. The process keeps extension callbacks, preview handles and Blob URLs alive across requests. No desktop app or HTTP API server is required.

## Resolve and download

```js
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createTestHost } from '@gopeed/testing';

test('resolves and saves the example file', async (t) => {
  const host = await createTestHost({ extensionDir: process.cwd(), webview: false });
  t.after(() => host.dispose());

  const result = await host.resolve('https://example.com/blob');
  assert.ok(result.res.files);
  assert.equal(result.res.files[0].name, 'hello.txt');

  const { files } = await result.download();
  assert.equal(files[0].relativePath, 'example/hello.txt');
  assert.equal(await readFile(files[0].path, 'utf8'), 'hello world');
});
```

`host.resolve(url)` supports both complete and lazy lists. A missed extension match fails by default. To set labels or allow protocol fallback, pass a request such as `host.resolve({ url, labels, extension: { fallback: true } })`.

Each result owns its preview. Use `result.updateOptions({ batch, files })` to inspect changes before downloading. For complete lists, read `result.res` again after an edit. A global edit can replace the list. For a complete list, include each affected file in `files` with its current overrides. A resource callback can replace the list even when `files` is empty. For lazy lists, a batch applies to unread pages too. Only errors on selected files block download. A batch-only edit retries failed lazy rows using the new batch defaults. See the [file options test](../../tests/fixtures/options.mjs).

## Test a paged directory

This example uses the [offline gallery fixture](../../tests/fixtures/lazy) as the extension directory. It has three pages of photos, an unopened subfolder and an unrelated folder that fails if read. Run assertions on the exact values returned by the Gopeed API.

```js
test('downloads the selected subtree', async (t) => {
  const host = await createTestHost({ extensionDir: process.cwd(), webview: false });
  t.after(() => host.dispose());
  const result = await host.resolve('https://gallery.invalid/share');
  const { res } = result;
  assert.ok(res.lazyFiles);
  const photos = res.lazyFiles.items.find((item) => item.name === 'photos');
  assert.ok(photos?.folderId);
  const folderId = photos.folderId;

  const first = await result.loadFiles({ folderId });
  assert.ok(first.nextCursor);
  const second = await result.loadFiles({ folderId, cursor: first.nextCursor });
  assert.equal(second.items[0].name, 'b.txt');

  const selection = {
    folders: [{ folderId, selected: true }],
    files: [{ index: first.items[1].index, selected: false }],
  };
  const firstStep = await result.loadSelection({ selection });
  assert.ok(firstStep.nextCursor);
  const { files, taskIds } = await result.download({ selection });
  assert.equal((await host.client.getTasks(taskIds)).length, 5);
  assert.equal(files.length, 5);
  assert.ok(files.some((file) => file.relativePath === 'album/photos/trips/nested.txt'));
});
```

- `result.loadFiles({ folderId, cursor })` reads a single directory page. Omit the folder ID for the root. Pages are snapshots. Read a page again to see edits.
- `result.loadSelection({ selection })` walks the selected tree one step at a time without creating tasks. Continue with `{ cursor: step.nextCursor }` even if a step contains no files. Keep this cursor separate from the directory cursor. See the [integration test](../../tests/fixtures/lazy-files.mjs).
- `result.download({ selection, outputDir })` starts a fresh selection walk, reusing cached pages and including unread descendants. Omit `selection` for the whole tree. Complete lists download all files.
- An empty or invalid selection can be corrected and retried. Once submission starts, download consumes the result and releases its handles even on failure. The receipt contains `status`, `taskIds` and `files`. Each file has an absolute `path`, a slash-separated `relativePath` and a byte `size`. Pass `outputDir` to keep files after teardown. The helper preserves folder paths and creates independent file tasks. To test parent task groups use `host.client.createTaskBatch` with `group: true`. Dispose the host to release browse-only results.
- `host.client` exposes the standard SDK for task queries and custom requests. A direct `host.client.resolve()` returns the raw API response. Manage those handles through the client.

## Migrating tests

Replace `host.download(url)` with `const result = await host.resolve(url)` followed by `await result.download()`. Move settings and proxy configuration to `createTestHost`. Exercise scripts through a manifest and extension events. The test host no longer exposes `eval` or `evalFile`.

## Choose the CLI

Use a Gopeed build that supports `gopeed host`. Before a compatible release, pass `binaryPath` pointing to a local build.

| Option on `createTestHost`                        | Behavior                                                                                                          |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `{ extensionDir }`                                | Uses the CLI tag pinned at npm build time. Read it from `host.version`.                                           |
| `{ extensionDir, version: 'vX.Y.Z' }`             | Select an exact release with CLI archives. Pass `'latest'` to look up the latest stable tag explicitly.           |
| `{ extensionDir, binaryPath: '/path/to/gopeed' }` | Uses a local executable. `host.version` is `undefined`. Call `host.client.getInfo()` to query the running binary. |

Remote selection downloads one platform archive on the first cache miss. The default cache is `~/.cache/gopeed/testing`, keyed by tag, OS and architecture. Set `cacheDir` to use a different directory.

## Configure the host

```js
const host = await createTestHost({
  extensionDir,
  proxy: 'http://127.0.0.1:7890',
  settings: { subs: ['zh', 'en'], tracks: [0, 2] },
  timeoutMs: 60_000,
});
```

- Set `settings`, `proxy` and `webview` once per host. Create a new host for another configuration or a rebuilt extension.
- By default the SDK provides an authenticated loopback WebView bridge. It uses WKWebView on macOS, WebView2 on Windows or WebKitGTK on Linux. Linux WebView tests need a display or Xvfb. Set `webview: false` to disable the bridge, or supply `webview: { network, address, token }` for an existing provider. The network can be `'tcp'` or `'unix'`.
- `timeoutMs` defaults to 60 seconds per request and bounds the download helper's traversal and polling. If a download times out while polling or a file fails, the helper asks Gopeed to pause the remaining tasks from that download. Other downloads are unaffected. An aborted host `signal`, a transport request timeout or a broken pipe ends the session. API errors leave it available for subsequent assertions.
- Always call `await host.dispose()`. It stops the CLI and any managed WebView, then removes temporary state and downloads.
