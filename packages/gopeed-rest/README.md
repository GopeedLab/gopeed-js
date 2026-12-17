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

Use `matchBrowserAnchors({ url })` to find [browser buttons](https://github.com/GopeedLab/gopeed/pull/1723). The selected Gopeed server receives the page origin and full path before a click, even in remote mode. The SDK drops query parameters and fragments. Each match contains the button provider's `identity`, `title` and a single `anchor`. Use `getExtensions()` for management.

Refresh the page match at activation. Call `resolve({ req: { url, extension: { identity, fallback: false }, browser: { anchor: { id: anchor.id } }, extra: { header } } })` with the full target URL. Only the button owner resolves the link. `fallback: false` makes an empty extension result an API error. Outside the browser, `resolve({ req: { ...req, extension: { ...req.extension, identity } } })` defaults to `fallback: true`. If that extension has no result, Gopeed tries the normal protocol resolver (e.g. HTTP). It never hands the link to a different extension. Omit `identity` for the normal extension chain. Send a same-origin Cookie only if the clicked button explicitly requests it. Keep headers in the browser background. Preview the final `res.files` and submit the checked requests through `createTaskBatch`.

[Draft #1723](https://github.com/GopeedLab/gopeed/blob/codex/extension-download-options-rfc/_docs/extension-download-options.md#预览更新协议) defines a `previewId` for interactive results. When the host supports this API, use `client.updateResolveOptions(input)` (`POST /api/v1/resolve/options`) with the current batch and affected rows to refresh the preview. Apply the latest valid row data and submit the confirmed `opts.name` with active `req.extension.options`. Release via `client.releasePreview(previewId)` (`DELETE /api/v1/resolve/preview/{previewId}`). No function crosses the transport. See the [client workflow](../../skills/gopeed-dev/references/rest.md#preview-edits-in-draft-1723).

To integrate an existing transport, pass `new Client({ transport })`. The function receives `{ method, path, data }` and returns a promise for Gopeed's `{ code, msg, data }` response. A nonzero API code raises the exported `ApiError`, which exposes the server's `code` and `msg`. [OpenAPI specification](https://github.com/GopeedLab/gopeed-js/blob/main/packages/gopeed-openapi/swagger.json)
