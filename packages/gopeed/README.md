# gopeed

Type declarations for the JavaScript global that Gopeed provides to extensions. Install with `pnpm add -D gopeed` and include `"types": ["gopeed"]` in your TypeScript compiler options.

```ts
gopeed.events.onResolve((ctx) => {
  const url = gopeed.runtime.blob.createObjectURL(new Blob(['hello']));
  ctx.res = {
    name: 'example',
    size: 5,
    range: false,
    files: [{ name: 'hello.txt', path: '', size: 5, req: { url } }],
  };
});
```

Register the event, URL match and script entry in your extension's `manifest.json`. Use `onResolve` to produce files and `task.meta.req` in `onStart` or `onError` to change an active request. The global also exposes settings, storage, logging and runtime services such as Blob URLs and WebView pages. [Extension development guide](https://docs.gopeed.com/dev.html)
