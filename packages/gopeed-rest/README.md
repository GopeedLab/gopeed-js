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

To integrate an existing transport, pass `new Client({ transport })`. The function receives `{ method, path, data }` and returns a promise for Gopeed's `{ code, msg, data }` response. A nonzero API code raises the exported `ApiError`, which exposes the server's `code` and `msg`. [OpenAPI specification](https://github.com/GopeedLab/gopeed-js/blob/main/packages/gopeed-openapi/swagger.json)
