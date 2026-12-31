# @gopeed/rest

Create and manage downloads, inspect their progress and manage extensions through Gopeed's REST API. Install the client with `pnpm add @gopeed/rest` and enable the API on the target Gopeed instance.

```js
import Client from '@gopeed/rest';

const client = new Client({ host: 'http://127.0.0.1:9999', token: '' });
const id = await client.createTask({ req: { url: 'https://example.com/file.zip' } });
const { status, downloaded, total } = await client.getTaskStatus(id);
console.log(id, status, downloaded, total);
```

`new Client()` uses the local address and empty token shown above. For an authenticated instance, supply its API token. The HTTP transport sends it in the `X-Api-Token` header.

Use `createTaskBatch({ reqs: [{ req: { url } }] })` to create multiple tasks. It returns `taskIds` and an optional `parentId` for a group. Call `request(method, path, { query, data })` to access an endpoint directly.

Use `client.getExtensions()` to read installed extensions. Match enabled `browser.anchors` URL rules locally. Cache only the provider metadata and button declarations per service. Never cache settings or credentials. On click, reconnect, refresh the list and check the current page before reading cookies or resolving.

Refresh the page match at activation. Call `resolve({ req: { url, extension: { identity, fallback: false }, browser: { anchor: { id: anchor.id } }, extra: { header } } })` with the full target URL. Only the button owner resolves the link. `fallback: false` makes an empty extension result an API error. Outside the browser, `resolve({ req: { ...req, extension: { ...req.extension, identity } } })` defaults to `fallback: true`. If that extension has no result, Gopeed tries the normal protocol resolver (e.g. HTTP). It never hands the link to a different extension. Omit `identity` for the normal extension chain. Send a same-origin Cookie only if the clicked button explicitly requests it. Keep headers in the browser background. Preview the final `res.files` and submit the checked requests through `createTaskBatch`.

[Gopeed #1723](https://github.com/GopeedLab/gopeed/blob/main/_docs/extension-download-options.md#预览更新协议) defines a `previewId` for interactive results. When the host supports this API, use `client.updateResolveOptions(input)` (`POST /api/v1/resolve/options`) with the current batch and affected rows to refresh the preview. Apply the latest valid row data and submit the confirmed `opts.name` with active `req.extension.options`. Release via `client.releasePreview(previewId)` (`DELETE /api/v1/resolve/preview/{previewId}`). No function crosses the transport. See the [client workflow](../../skills/gopeed-dev/references/rest.md#preview-edits).

## Browse a large folder

On a host supporting [lazy previews](https://github.com/GopeedLab/gopeed/pull/1804), pass `{ supportsLazyFiles: true }` as the second argument. This sends a query flag. The default `resolve({ req })` still expects a complete list.

```js
const result = await client.resolve({ req: { url } }, { supportsLazyFiles: true });
const { previewId, res } = result;
if (res.lazyFiles && previewId) {
  // Render the first root page immediately. Call load on expansion or scroll.
  const load = (folderId, cursor) => client.loadFiles({ previewId, folderId, cursor });
  try {
    const selection = await pickTree(res.lazyFiles, load, res.initialLevel ?? 1);
    if (selection) {
      let page = await client.loadSelection({ previewId, selection });
      const files = new Map();
      for (;;) {
        for (const file of page.files) files.set(file.index, file);
        if (!page.nextCursor) break;
        page = await client.loadSelection({ previewId, cursor: page.nextCursor });
      }
      if (files.size) await confirmFiles([...files.values()], result);
    }
  } finally {
    await client.releasePreview(previewId);
  }
} else {
  await pickCompleteList(result);
}
```

The UI supplies `pickTree`, `confirmFiles` and `pickCompleteList`. Keep the full resolve result when a complete list needs a task `rid`. Return `null` on cancel or a selection such as `{ root: true, files: [{ index: 0, selected: false }] }` on Download. Directory cursors and selection cursors are independent. See [selection and cleanup](../../skills/gopeed-dev/references/lazy-files.md#client-workflow).

## Tasks and settings

Use `client.finishTask(id)` to stop seeding a completed torrent and keep its files. For failures, inspect `(await client.getTask(id)).error` for the code and original detail.

Use `client.patchConfig({ archive: { autoExtract: true } })` to edit only the supplied fields. Nested objects merge, nested null deletes a member and arrays replace the existing list. Preserve unrelated rules when updating `httpHeaderRules`. See [REST settings](../../skills/gopeed-dev/references/rest.md#update-settings-safely). For a password setting, extension reads return the mask `********`. Omit unchanged credentials.

## Custom transport

To integrate an existing transport, pass `new Client({ transport })`. The function receives `{ method, path, data }` and returns a promise for Gopeed's `{ code, msg, data }` response. A nonzero API code raises the exported `ApiError`, which exposes the server's `code` and `msg`. [OpenAPI specification](https://github.com/GopeedLab/gopeed-js/blob/main/packages/gopeed-openapi/swagger.json)
