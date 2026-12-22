# @gopeed/types

TypeScript models for Gopeed tasks, resources, protocols, configuration and extensions. Install with `pnpm add @gopeed/types` to type application code that sends or receives Gopeed API data.

```ts
import type { CreateTaskWithRequest, TaskRuntimeStatus } from '@gopeed/types';

const request: CreateTaskWithRequest = { req: { url: 'https://example.com/file.zip' } };

function progress(status: TaskRuntimeStatus) {
  return { downloaded: status.downloaded, total: status.total, speed: status.speed };
}
```

The package also exports runtime values such as `RespCode.Ok`. Pair these models with the REST client to submit requests and read the results. [REST client](https://www.npmjs.com/package/@gopeed/rest)
