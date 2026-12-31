# @gopeed/types

TypeScript models for Gopeed tasks, resources, protocols, configuration and extensions. Install with `pnpm add @gopeed/types` to type application code that sends or receives Gopeed API data.

```ts
import type { CreateTaskWithRequest, TaskRuntimeStatus } from '@gopeed/types';

const request: CreateTaskWithRequest = { req: { url: 'https://example.com/file.zip' } };

function progress(status: TaskRuntimeStatus) {
  return { downloaded: status.downloaded, total: status.total, speed: status.speed };
}
```

`ResolveResult` covers both `CompleteResolveResult` and `LazyResolveResult`. Check `res.lazyFiles` to identify a lazy listing. Its `PreviewPage` contains `PreviewFolder` references and indexed `PreviewFile` requests. Use `LoadFilesInput` to browse and `LoadSelectionInput` to start or continue a selection. Extension callback types such as `LoadFiles` and `FilePage` are exported from `gopeed`.

Use `ConfigPatch` for partial edits, `HttpHeaderRule` for ordered HTTP defaults and `TaskError` for persisted failures. `ExtensionSetting` includes `PasswordSetting` for persistent credentials. Only `DownloadSetting` fields belong in file and resource previews.

The package also exports runtime values such as `RespCode.Ok`. Pair these models with the REST client to submit requests and read the results. [REST client](https://www.npmjs.com/package/@gopeed/rest)
