# Integrate a client

Use the application's HTTP/configuration conventions. For JS and TS use `@gopeed/rest` and `@gopeed/types`. Other languages can use the version-matched [OpenAPI specification](https://github.com/GopeedLab/gopeed-js/blob/main/packages/gopeed-openapi/swagger.json).

For a complete list, resolve the URL first so matching extensions run. For a lazy-capable client, start with [directory listings](#directory-listings). Use the application's picker for `selectFiles`. Return the selected zero-based indexes in the original `res.files` order, or an empty array on cancel.

```js
import Client from '@gopeed/rest';
const client = new Client({ host, token });
const { id, res } = await client.resolve({ req: { url } });
const selectedIndexes = await selectFiles(res.files);
if (!selectedIndexes.length) {
  if (id) await client.releaseResolve(id);
} else if (id) {
  const opts = res.files.length > 1 ? { selectFiles: selectedIndexes } : {};
  await client.createTask({ rid: id, opts });
} else {
  const reqs = selectedIndexes.map((index) => {
    const file = res.files[index];
    if (!file?.req) throw new Error('Missing resolved file request');
    return { req: file.req, opts: { name: file.name } };
  });
  await client.createTaskBatch({ reqs });
}
const tasks = await client.getTasks([], ['running']);
for (const task of tasks) {
  const status = await client.getTaskStatus(task.id);
  console.log(task.name, status.downloaded, status.total);
}
```

Keep every field of each selected `file.req`, including labels and `extra: null`. Two files can have the same URL and different labels. Submitting a newly constructed URL to `createTask` bypasses extension resolution. Use that only for an intentional direct download.

For raw HTTP, the default base is `http://127.0.0.1:9999`. Send the instance's token in `X-Api-Token`. Check the HTTP status and then the JSON envelope's `code`, `msg` and `data`. Post `{"req":{"url":"…"}}` to `/api/v1/resolve`. Use `POST /api/v1/tasks` for one task or `POST /api/v1/tasks/batch` for a batch of `reqs`. A batch returns `{taskIds,parentId?}`. To show active tasks, query `/api/v1/tasks?status=running`.

## Browser integration

Use `client.getExtensions()` to read installed extensions. Match enabled `browser.anchors` URL rules locally. Cache only the provider metadata and button declarations per service. Never cache settings or credentials. On click, reconnect, refresh the list and check the current page before reading cookies or resolving.

On activation, refresh the page match and verify the provider, action and live tab before accessing credentials. For a `source` link, reread the target from the DOM. Call `client.resolve({ req: { url, extension: { identity, fallback: false }, browser: { anchor: { id: anchor.id } }, extra: { header } } })` (`POST /api/v1/resolve`). Send the full target including its query parameters. The page address is only used for matching.

`identity` selects an enabled extension. Setting `fallback: false` prevents a protocol request after a miss or empty result. Without `identity`, all matching extensions still run. The default `fallback: true` permits ordinary protocol resolution (e.g. HTTP). It never selects another extension. A parser error or invalid action still fails. For example, `client.resolve({ req: { ...req, extension: { ...req.extension, identity } } })` restricts the extension stage and allows ordinary fallback. The top-level `id` remains a resolve ID.

Only an anchor that declares `cookies: true` may request applicable cookies on a same-origin target and trusted connection. The selected extension alone receives these headers during resolution. Its matching `onResolve` scripts run in manifest order. If the extension is disabled or has no matching result, surface the error without retrying a general resolve.

Keep credentials and the original requests in the browser background. Give the picker display data and row indexes. On confirmation, call `createTaskBatch` with one entry per checked file. Preserve each original `req`, write effective selections to `req.extension.options`, and set `opts.name` to the confirmed name. Check existing tasks before retrying an interrupted submission.

### Preview edits

Use `client.updateResolveOptions(input)` and `client.releasePreview(previewId)` with the [preview endpoints](https://github.com/GopeedLab/gopeed/blob/main/_docs/extension-download-options.md#预览更新协议) only on hosts that support them. Static results need no callback round trip. The temporary `previewId` is independent of a task creation `rid`. Keep it with the current connection and picker.

- For edits, send `POST /api/v1/resolve/options` with `{ previewId, batch, files: [{ index, overrides }] }`. Send the current batch and per-row overrides together for affected rows. Functions stay in Gopeed.
- On a batch edit send all row overrides. If `data.res` is present, replace the tree and its requests. Transfer checks and overrides with `data.previousIndexes[newIndex]` (`-1` for new rows). Never forward requests to page scripts.
- Otherwise match `data.files` to stable indexes. Apply only current responses. Use the returned `name`, `options`, `size` and optional `thumbnail`. Preserve hidden drafts independently. Block submission while a selected row has a pending change or error.
- Call `DELETE /api/v1/resolve/preview/{previewId}` on close or after creation. If the preview expired, resolve again.

Use a local HTTP fixture to check the action the user will perform, the headers and request body, the visible response, and an authentication or business error. Exercise the same action against the target instance when available and authorized.

## Directory listings

Opt in with `client.resolve({ req }, { supportsLazyFiles: true })` on a compatible host. A normal call still expects complete files. See [lazy files](lazy-files.md#client-workflow) for the first page, `loadFiles`, `loadSelection`, previews and cleanup. Preserve the browser anchor and extension identity in the request when resolving a button.

## Update settings safely

Use `client.patchConfig(patch)` (`PATCH /api/v1/config`) for targeted edits on hosts with [partial updates](https://github.com/GopeedLab/gopeed/pull/1872). The host merges objects against the latest config and preserves explicit `false`, `0` and empty strings. Nested `null` removes a member. Each `protocolConfig` value must be an object. Top-level nulls are invalid.

```js
await client.patchConfig({ archive: { autoExtract: true }, extra: { obsolete: null } });
```

Arrays are replaced in full. When editing one HTTP header rule, preserve the other rules and their order. A rule has `{ pattern: '*.example.org', headers: { 'X-Source': 'app' } }`. Later matches win by case-insensitive header name. Explicit request headers take precedence. Only new HTTP(S) requests use changes. Use `httpHeaderRules: []` only to clear the rules.

For manifest passwords, see [persistent settings](extension.md#persistent-settings-and-per-download-choices). Do not copy masked credentials into a download request.

## Inspect a failure or stop seeding

Use `client.getTask(id)` to read an optional persisted `error.code` and `error.detail`. Keep untrusted error details out of logs that might expose credentials. Use `client.finishTask(id)` (`PUT /api/v1/tasks/{id}/finish`) to stop seeding a completed torrent. The task keeps its files, counters and done state. Repeating the call is safe. Unfinished tasks and unsupported protocols return errors.

## Multi-select preferences

On hosts supporting [Gopeed #1723](https://github.com/GopeedLab/gopeed/pull/1723), `updateExtensionSettings(identity, { settings: { subs: ['zh', 'en'], tracks: [0, 2] } })` updates only those persistent keys. Check each field's `multiple` and `options` before sending an array. Preserve number types, omit unrelated settings and use `[]` to clear optional selections. A single download uses `req.extension.options` and leaves persistent settings untouched.
