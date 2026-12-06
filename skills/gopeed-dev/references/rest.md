# Integrate a client

Use the application's HTTP/configuration conventions. For JS and TS use `@gopeed/rest` and `@gopeed/types`. Other languages can use the version-matched [OpenAPI specification](https://github.com/GopeedLab/gopeed-js/blob/main/packages/gopeed-openapi/swagger.json).

```js
import Client from '@gopeed/rest';
const client = new Client({ host, token });
const id = await client.createTask({ req: { url } });
const tasks = await client.getTasks([], ['running']);
for (const task of tasks) {
  const status = await client.getTaskStatus(task.id);
  console.log(task.name, status.downloaded, status.total);
}
```

For raw HTTP, the default base is `http://127.0.0.1:9999`. Send the instance's token in `X-Api-Token`. Check the HTTP status and then the JSON envelope's `code`, `msg` and `data`. A create request posts `{"req":{"url":"…"}}` to `/api/v1/tasks` and returns the task ID in `data`. To show active tasks, query `/api/v1/tasks?status=running`. A batch uses `reqs` entries with `req` or `rid` and returns `{taskIds,parentId?}`.

Use a local HTTP fixture to check the action the user will perform, the headers and request body, the visible response, and an authentication or business error. Exercise the same action against the target instance when available and authorized.
