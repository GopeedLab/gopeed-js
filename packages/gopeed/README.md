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

## Media output

Use `gopeed.runtime.ffmpeg.convert` for one source and `merge` for separate video and audio sources. Both return a `ReadableStream<Uint8Array>`. For example, to save just the audio from a media URL as MP3, create a fresh conversion each time Gopeed opens the Blob.

```ts
function mp3URL(sourceURL: string) {
  const { blob, ffmpeg } = gopeed.runtime;
  if (typeof ffmpeg?.convert !== 'function') throw new MessageError('This Gopeed host cannot convert media.');
  return blob.createObjectURL(
    () => ffmpeg.convert({ input: { url: sourceURL }, output: { format: 'mp3', audio: { codec: 'mp3' } } }),
    { contentType: 'audio/mpeg' },
  );
}
```

Pass the resulting URL as the file's `req.url`. For MP4 or Matroska, `merge` can embed one SRT subtitle and chapter metadata. Check `supportsSubtitleInput` and `supportsChapters` for the features you use. See the [media examples](../../skills/gopeed-dev/references/media.md) for input callbacks, cancellation and output formats.

## Browser anchors and download options

With a host and browser extension supporting [browser anchors](https://github.com/GopeedLab/gopeed/pull/1723), add `"browser": { "anchors": [{ "id": "video", "urls": ["https://example.org/watch/*"], "mounts": [{ "selector": "#actions", "placement": "left" }], "title": "Download video" }] }` at manifest level. Order mounts by priority. The first usable rule wins. Omit the title for an icon-only button. Include an `onResolve` script with URL rules for your targets.

Only this extension’s matching `onResolve` scripts run on click. Use `ctx.req.browser?.anchor?.id` to identify the selected action. Pasted URLs have no anchor. The browser sets `fallback: false` to stop when this extension returns no files. Set `"cookies": true` only when this action needs the applicable same-origin Cookie. The User-Agent is independent of this flag.

Return per-file choices in `ctx.res.files[i].options` and optional batch preferences in `ctx.res.options`. Give each file its own `req` with default `extension.options`. In `onStart` and `onError`, read the saved choices from `ctx.task.meta.req.extension.options`. The browser and native picker share this format.

The [file callback API](https://github.com/GopeedLab/gopeed/blob/main/_docs/extension-download-options.md#文件选项回调) adds `onOptionsChange({ req, file, options })` alongside a file's `options`. The host runs it before showing the first preview and on subsequent edits. Return changed `name`, `size`, `thumbnail` or the complete currently visible `options` list. Only the active values are saved. The function stays in the extension runtime. See the [dynamic example](../../skills/gopeed-dev/references/anchors.md#preview-changes-to-a-file). Check the target host and SDK for support.

For global changes to a complete list, declare `res.onOptionsChange({ req, res, options })` and return a partial resource. [Resource previews](../../skills/gopeed-dev/references/anchors.md#preview-changes-to-a-resource) can add or remove files without persisting the global switch.

Set `file.thumbnail` to an HTTPS URL or a complete JPEG, PNG or WebP base64 data URL. Gopeed imposes no byte limit on individual covers or their combined size. Embedded images travel with the full result and use memory during decoding. For long lists, consider smaller images, HTTPS URLs or omitting `thumbnail`.

### Lazy directories and pagination

On a host implementing [#1804](https://github.com/GopeedLab/gopeed/pull/1804), choose either `files` or one root `loadFiles` callback. In this example the provider adapter `drive.list` returns a `FilePage` with direct children only.

```ts
import type { FilePage } from 'gopeed';

declare const drive: {
  open(url: string): Promise<{ id: string; name: string }>;
  list(id: string, cursor?: string): Promise<FilePage>;
};

gopeed.events.onResolve(async (ctx) => {
  const root = await drive.open(ctx.req.url);
  ctx.res = {
    name: root.name,
    initialLevel: 1,
    loadFiles: ({ folderId = root.id, cursor }) => drive.list(folderId, cursor),
  };
});
```

A page looks like `{ items: [{ name: 'photos', folderId: '42' }, { name: 'notes.txt', req: { url } }], nextCursor: '2' }`. Omit the cursor on the final page. Gopeed supplies the folder id and cursor on later calls and derives relative paths. Omit the root name for independent tasks. Checking a directory records the choice. Download triggers traversal of the remaining pages and subdirectories.

`res.options` can provide batch preferences for matching files. On compatible hosts, file callbacks can update their own previews. TypeScript excludes the resource-level `onOptionsChange` callback in lazy mode. In plain JavaScript, `loadFiles` takes priority and the host ignores that resource callback. See [examples for each listing strategy](../../skills/gopeed-dev/references/lazy-files.md).

### Persistent settings

Use `"type": "password"` for a persistent single-string credential. Read it through `gopeed.settings`. REST and MCP mask configured values. Keep this setting out of download options.

A host supporting [Gopeed #1723](https://github.com/GopeedLab/gopeed/pull/1723) accepts `multiple: true` on string or number settings with a list of options. Read `gopeed.settings` for persistent preferences. A language preference might be `["zh", "en"]` and numeric track IDs might be `[0, 2]`. Read the final choices for one download from `task.meta.req.extension.options`.
