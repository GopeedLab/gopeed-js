# Browser anchors and download options

Check the target Gopeed host, browser extension and SDK for [draft #1723](https://github.com/GopeedLab/gopeed/pull/1723) support. A resolver can offer download choices even without a browser button. Keep ordinary URL resolution working.

## Add browser buttons

Put page integration in the manifest's `browser` object. Each item in `browser.anchors` declares its own `urls` and optional `excludeUrls`. Include an `onResolve` script with URL rules for your actual targets in that same extension. Resolvers without buttons can omit `browser`. Inspect the real toolbar or card for stable selectors. Replace the fixture's patterns, selectors and media choices with site data.

```json
{
  "name": "lessons",
  "author": "demo",
  "title": "Lessons",
  "version": "1.0.0",
  "browser": {
    "anchors": [
      {
        "id": "clip",
        "mode": "options",
        "urls": ["https://example.org/watch/*"],
        "title": "Download video",
        "style": "height: 32px; padding: 0 12px; border-radius: 8px; background-color: #00aeec; color: #fff; border: none; font-weight: 500;",
        "mounts": [
          { "selector": "#actions", "placement": "left" },
          { "selector": ".legacy-toolbar", "placement": "beforeend", "showOn": "hover" }
        ]
      },
      {
        "id": "series",
        "mode": "picker",
        "urls": ["https://example.org/watch/*"],
        "title": "Download series",
        "mounts": [{ "selector": "#actions", "placement": "left" }]
      }
    ]
  },
  "scripts": [
    { "event": "onResolve", "entry": "index.js", "match": { "urls": ["https://example.org/watch/*"] } },
    { "event": "onStart", "entry": "index.js", "match": { "labels": ["demo@lessons"] } }
  ]
}
```

- The browser matches the page origin and path against enabled anchors without consulting resolver scripts. The browser handles selectors and placement. Read the full target from `ctx.req.url` at resolution time. See [browser integration](rest.md#browser-integration).
- Give each action a stable `id` unique across the extension. `title` is plain button text. Omit it for the Gopeed icon alone. On hover or keyboard focus the browser localizes the provider sentence and inserts the extension's manifest title verbatim. Keep the provider name out of the action text.
- Set `showIcon: false` alongside a non-blank `title` for a text-only button. The Gopeed icon is shown by default and whenever the title is blank. Use optional `tooltip` for plain hover and focus text. Blank or omitted restores the localized provider hint.
- Use an optional `style` string for button CSS declarations. Use `box-shadow: none` for flat toolbars and `--hover-color` for hover and focus text color. Supported properties include width, height, padding, gap, border, border-radius, solid background or background-color, color, font-size and font-weight. Use px for sizes. Set `--icon-color: currentColor` to follow text or use a color such as `#fff` for a monochrome logo. Omit it for the original logo. Set `--icon-size` to 12–64px. Omit it for Gopeed defaults. Selectors, positioning, external resources and !important are ignored.
- Each mount defaults to `showOn: "always"`. Use `showOn: "hover"` with a selector to reveal the button on pointer hover or keyboard focus within the matched element or button. On devices without hover it stays visible. For lists, use `all: true` and a corner placement on each card. Visibility does not change fallback priority.
- List one or more ordered positions in `mounts`. Each pairs a single CSS `selector` with its own `placement`, optional `offset` and `all`. Only the first rule with a visible, usable target wins. The browser rechecks priorities as the DOM changes. Keep the same ID and cookies declaration across layout variants. Use separate anchors for simultaneous actions. Use `>>>` to enter an open shadow root. The button and picker use their own closed shadow roots. Multiple providers can share a position.
- Use `beforebegin`, `afterbegin`, `beforeend` or `afterend` (default) for normal layout. Use `left`, `right`, `top` or `bottom` to float outside a target. A corner such as `top-right` sits inside the element or on the viewport if the final rule omits `selector`. A viewport rule cannot use `all` or an anchor `source`. Optional `offset` uses pixel coordinates `x` and `y`.
- For a list page set `urls` on the anchor, `all: true` on the card mount and e.g. `source: { closest: ".card", selector: "a", attribute: "href" }`. Read `href`, `src` or a `data-*` attribute. Page exclusions take precedence. On activation the browser sends the selected HTTP(S) link to Gopeed. Without `source` it uses the current page URL. The target URL or a declared label must match an `onResolve` rule in the extension that owns the button. Test unsupported targets as well.

## Share the resolver with the native picker

Clicking a button runs only its owner’s matching `onResolve` handlers, in manifest order. They share the request and result. The browser sets `fallback: false` so a miss or empty result returns an API error before any ordinary protocol request. Outside the browser, `identity` selects an extension and `fallback` independently controls protocol resolution. Omitting `fallback` allows the normal protocol resolver to run.

Use `ctx.req.browser?.anchor?.id` to identify the action. An ordinary resolve has no anchor. The listing page stays in the browser. Go fills missing browser anchors, extension identity, fallback and individual option keys on each file request. Explicit values win. The saved request retains this metadata on retry. Copy only the headers required by the download yourself. Save any long-lived selection in `req.extension.options`. The request label below lets the matching start handler recognize its own tasks. It is independent of the button caption.

```ts
gopeed.events.onResolve((ctx) => {
  const parts = ctx.req.browser?.anchor?.id === 'series' ? [1, 2] : [1];
  const quality = {
    name: 'quality',
    title: 'Quality',
    type: 'number' as const,
    required: true,
    options: [
      { label: '480p', value: 480 },
      { label: '360p', value: 360 },
    ],
  };
  ctx.res = {
    name: parts.length > 1 ? 'Lessons' : '',
    size: 0,
    range: false,
    options: parts.length > 1 ? [quality] : [],
    files: parts.map((part) => ({
      name: `lesson-${part}.mp4`,
      path: '',
      size: 0,
      options: [{ ...quality, value: 480 }],
      req: {
        url: ctx.req.url,
        rawUrl: ctx.req.url,
        labels: { [gopeed.info.identity]: String(part) },
        extension: { options: { quality: 480 } },
      },
    })),
  };
});

gopeed.events.onStart(({ task }) => {
  const req = task.meta.req;
  const part = req.labels?.[gopeed.info.identity];
  const quality = req.extension?.options?.quality;
  if (!part || (quality !== 480 && quality !== 360)) throw new Error('Unavailable lesson or quality');
  req.setUrl(`https://example.org/media/${part}.${quality}p.mp4`);
});
```

Each selectable file has an independent `req`. Put batch preferences in `res.options`. Match `name`, `type` and `multiple` with the corresponding file fields. A manual row choice wins, then a supported batch choice, then the file default. The static example above keeps its original file name for every quality.

Use a boolean for an inline switch, a single candidate list for a select menu, and `multiple: true` with string or number candidates for a multi-select dropdown. The picker keeps common controls beside each file and groups overflow under a count button. A field inside that menu still participates in validation and submission. A multi-select value is a homogeneous array. The entire batch selection must be available on a file for that file to follow it. A file can use [saved settings](extension.md#persistent-settings-and-per-download-choices) as defaults. Test a manual change on one file and verify that saved settings and other tasks stay unchanged.

## Preview changes to a resource

Use `res.options` for global controls. The initial tree comes from `onResolve`. On a global edit Gopeed calls `res.onOptionsChange({ req, res, options })` once with the resolve request, current resource and values keyed by name. A matching field on a file receives a compatible batch value unless overridden. A global-only field stays in the preview. No per-file callback is invoked automatically during a resource callback.

```js
ctx.res = {
  files: [video],
  options: [{ name: 'danmaku', title: '下载弹幕', type: 'boolean', value: false }],
  onOptionsChange({ options }) {
    return { files: options.danmaku ? [video, chatXml] : [video] };
  },
};
```

Give each file a stable, unique `key` when its path or name may change. Omit `files` to retain the current tree. Supply a complete, non-empty array to add, move or remove files. New rows start checked. Define each file's own request. Keep Blob preparation in `onStart` when the URL can be regenerated there. For bitrate-derived byte estimates set `sizeEstimated: true` with `size`, or use zero if unknown.

## Preview changes to a file

[Draft #1723](https://github.com/GopeedLab/gopeed/blob/codex/extension-download-options-rfc/_docs/extension-download-options.md#文件选项回调) defines an optional `file.onOptionsChange` in the object returned by `onResolve`. Check that the target SDK and host implement the callback protocol before using this example. Keep static settings when they suffice. No additional manifest event is needed.

For an audio-only switch and quality selector, the example below returns the fields that should be visible together. Pass an independent request. When `req.extension.options.audioOnly` is true, the start handler must deliver audio matching the previewed `.m4a` filename. Use the site's M4A source when available. Otherwise, see [media conversion](media.md) for extracting audio with `ffmpeg.convert` when the task starts. Keep media processing out of the preview callback.

```js
function lesson(part, req, quality) {
  return {
    name: `lesson-${part}.mp4`,
    path: '',
    size: 0,
    req: { ...req, extension: { options: { audioOnly: false, quality: 480 } } },
    options: [
      { name: 'audioOnly', title: 'Audio only', type: 'boolean', value: false },
      { ...quality, value: 480 },
    ],
    onOptionsChange({ file: { name, options }, options: values }) {
      const base = name.replace(/\.mp4$/, '');
      if (values.audioOnly) {
        return { name: `${base}.m4a`, options: options.filter((o) => o.name === 'audioOnly') };
      }
      return { name: `${base}.${values.quality}p.mp4` };
    },
  };
}
```

- The host runs the callback for the initial preview and for later edits affecting this file. Read `file.name`, `file.options` (declarations), `req` (file request), and `options` (values by name). Capture the actual tracks in the resolver closure when the site's quality identifiers differ from resolutions.
- Return only the changed `name`, `options`, `size` or `thumbnail`. Returning `options` replaces the entire visible list. Omitting it restores the full input for that edit. The host keeps hidden edits for a later switch back. Return values for the current row only. Keep requests and paths outside the callback.
- Only visible, valid values go into the final `req.extension.options`. Keep `false` and `0`. Set `opts.name` from the confirmed preview, preserving manual renames. `onStart` reads the saved choices after the preview is gone. Assigning to `task.meta.opts.name` there changes a copy.

- Set `file.thumbnail` to a public HTTPS image URL. If a site restricts embedding and the extension is authorized to access a preview, encode the image bytes as a complete data URL such as `data:image/webp;base64,${coverBase64}`. JPEG, PNG and WebP are supported. Gopeed sets no per-image or aggregate byte limit. Large inline covers increase transfer time and memory use across the host and picker. For large results, prefer smaller images or HTTPS URLs, or omit `thumbnail`. Omit unavailable covers. Never send request headers or credentials to the picker.
- Keep choice labels short for summaries. For HDR with a fixed resolution, show the track's actual resolution in its label and omit the ordinary quality field from the returned array. Avoid duplicating site rules in the picker.

- Store effective values in `req.extension.options` (strings, numbers, booleans or homogeneous string/number arrays, at most 64 KiB per request). Recheck availability at start and on retry. Keep download choices out of global extension settings.
- Leave `cookies` off for public downloads. If an action needs the signed-in session, set `"cookies": true` on that anchor alone. Only the selected extension’s matching resolvers can then read the applicable same-origin Cookie in `ctx.req.extra.header.Cookie`. Missing or false skips cookie lookup. The User-Agent is independent. In TypeScript narrow with `const extra = ctx.req.extra; const header = extra && 'header' in extra ? extra.header : undefined;`. Credentials copied into file requests persist on the chosen host after confirmation. Retain only what the authorized origin needs. Keep secrets out of labels, logs, picker data and unrelated media requests.

## Load one directory at a time

The [separate lazy directory proposal](https://github.com/GopeedLab/gopeed/pull/1804) lets a resolver return either `files` or `loadFiles`. Check host support first. Use `files` for a complete list. The lazy variant returns direct children and defers each nested listing until expansion.

```js
gopeed.events.onResolve(async (ctx) => {
  const root = await api.getRoot(ctx.req.url);
  ctx.res = { name: root.name, loadFiles: () => list(root.id) };
});

async function list(parentId) {
  const entries = await api.list(parentId);
  return entries.map((item) =>
    item.isDirectory
      ? { name: item.name, loadFiles: () => list(item.id) }
      : { name: item.name, req: { url: item.downloadUrl } },
  );
}
```

Supply the site's `api.getRoot` and `api.list`. Directory names and file names are single path components. Each file may carry `options` and `onOptionsChange`. The host manages one preview for the tree and keeps a stable file index for each loaded entry. Editing a setting updates the file without loading the directory again. Check a folder to enumerate its subtree. Verify that siblings remain untouched and relative paths survive task creation.

## Verify both paths

For the fixture, resolve a pasted link and expect one file. Trigger each button for the same URL and expect one or two files respectively. Install a second extension with the same button ID and overlapping URL patterns. Verify that each action runs its own extension, including when the other one could handle an unsupported URL. Show only the legacy toolbar, then add and remove the primary target. Verify one clip action moves between the two positions with the same ID. Check an icon-only button and cancellation without task creation. Apply 360p to both rows and override the second to 480p. Check that both static names stay unchanged and the saved requests carry the selected qualities. On hosts with the callback API, switch from 360p to audio only and back. Check the preview name, restoration of 360p, and omission of quality from the audio-only request. For client-side discovery and activation see [REST integration](rest.md#browser-integration).

## One click, one resolution

Choose `mode` per button. The default `direct` submits every resolved file with its default options in one batch, including nested paths. Missing required choices fall back to the picker. Use `options` for a compact single-file editor. Multiple initial files open the picker, but adding a sidecar from the editor keeps it compact. Use `picker` for explicit file selection even with one file.

For selections made on the website, separate extraction from label formatting. This example sends one JSON string containing every selected row.

```json
{
  "id": "selected",
  "mode": "direct",
  "urls": ["https://example.org/drive/*"],
  "mounts": [{ "selector": ".toolbar", "placement": "beforeend" }],
  "extract": {
    "items": {
      "scope": "document",
      "selector": ".row.selected",
      "all": true,
      "required": true,
      "fields": { "id": { "attribute": "data-id" }, "name": { "selector": ".title", "text": true } }
    }
  },
  "labels": { "items": "{{items}}" }
}
```

Rules default to the mount target or current row in nested fields. Use `closest` before `selector`. Choose exactly one of `attribute`, `text`, `fields` or `index`. Allowed attributes are href, src, title, id, name, aria-label and data-*. Missing required inputs disable the button. Values are read again on click. Templates use literal text and variable references only. JSON.parse(ctx.req.labels.items) recovers the array. Treat labels as untrusted, check selection counts on virtualized pages and reject ambiguous lookups. Only enumerate selected directories. Set task labels explicitly on each file request. Keep ordinary pasted URL handling independent of browser labels.

### Row position

```json
{
  "extract": {
    "position": { "closest": ".list", "selector": ":scope > .item", "index": true, "required": true }
  },
  "labels": { "row": "{{position}}" }
}
```

Use the nearest matching container and count only matching rows in DOM order. The target may be the row itself or a descendant. The first row sends `"0"`. A missing container or row yields an empty string. Both selectors are required. Do not combine index with `all: true` or document scope. Prefer stable IDs for sorted, paged or virtualized lists. Bilibili uses `data-key` as `labels.cid` and verifies it against the video's pages.
