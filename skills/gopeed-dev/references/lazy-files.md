# Lazy directories and paged file lists

Use the [#1804 contract](https://github.com/GopeedLab/gopeed/pull/1804) with a host and client that support lazy previews. Keep `ctx.res.files` for a complete list. For a large folder, implement **one** `ctx.res.loadFiles` callback. Gopeed calls it with `{}` for the first root page. A child directory supplies its own nonempty `folderId`. Gopeed passes that id back to the same callback on expansion.

## Choose the listing strategy

These examples use a cloud drive adapter. `drive.open(url)` returns the shared folder. `drive.list(id, options)` returns direct children in `entries` and optionally a string `nextCursor`. Adapt this mapper to the provider.

```js
function toEntry(item) {
  if (item.directory) return { name: item.name, folderId: item.id };
  return { name: item.name, size: item.size, req: { url: item.downloadUrl } };
}
```

Each name is one path component. Each file needs a complete independent request. Gopeed derives paths and assigns file indexes. Omit `name` on the root for independent tasks, or supply a group name. Keep provider state and the snapshot of the share inside the resolve handler.

### Directories only

Inside `onResolve`, use this form when the provider lists one whole directory per call.

```js
const root = await drive.open(ctx.req.url);
ctx.res = {
  async loadFiles({ folderId = root.id }) {
    const { entries } = await drive.list(folderId);
    return { items: entries.map(toEntry) };
  },
};
```

### Pages only

For a flat album, list just the requested slice. Omit `nextCursor` on the final page.

```js
const album = await drive.open(ctx.req.url);
ctx.res = {
  async loadFiles({ cursor }) {
    const page = await drive.list(album.id, { cursor, limit: 100 });
    return { items: page.entries.map(toEntry), nextCursor: page.nextCursor };
  },
};
```

### Directories with independent pages

```js
gopeed.events.onResolve(async (ctx) => {
  const root = await drive.open(ctx.req.url);
  ctx.res = {
    name: root.name,
    initialLevel: 1,
    async loadFiles({ folderId = root.id, cursor }) {
      const page = await drive.list(folderId, { cursor, limit: 100 });
      return { items: page.entries.map(toEntry), nextCursor: page.nextCursor };
    },
  };
});
```

- A folder can have children without a second page. A page can be empty and still have a cursor. Throw on listing failures so the client can retry the same page.
- The root is level zero. Omit `initialLevel` or use `1` for the first root page. At `2`, expand the first page of each directory discovered on that page. The client bounds concurrency. On complete lists this field only controls expansion.
- A provider returning 10,000 entries in one response still transfers that metadata. Reuse one snapshot and slice locally if the provider lacks pagination. Pin GitHub tree and raw file URLs to the same commit and reject truncated listings.
- For a browser button use [a picker anchor](anchors.md#add-browser-buttons) with `"mode": "picker"`. A pasted link should work without anchor metadata.
- Keep `files` and `loadFiles` mutually exclusive. Never supply `lazyFiles`, child callbacks, child paths or child expansion levels. The host produces the serialized preview.

## Options

On hosts implementing lazy option previews, `res.options` supplies batch defaults for matching fields, including newly discovered files. Explicit file overrides win. Use `file.onOptionsChange` for dynamic fields. A global callback that replaces the entire tree belongs to complete lists. TypeScript rejects `res.onOptionsChange` alongside `loadFiles`. In plain JS Gopeed gives the loader priority and ignores that resource callback, even if loading fails. Verify file callback support separately on early builds that only load plain requests.

## Client workflow

Use the [SDK client](rest.md) from a local test host or a connected application. Both expose the same methods. Keep all calls for one preview on that client.

1. Call `client.resolve({ req }, { supportsLazyFiles: true })`. This adds `?supportsLazyFiles=true` to `POST /api/v1/resolve`. A complete result can also have a `previewId`. Branch on `res.lazyFiles`. Render its `items` immediately, retaining the root's `nextCursor`.
2. For expansion or scrolling, call `client.loadFiles({ previewId, folderId, cursor })` at `POST /api/v1/resolve/files`. Omit the folder for root pages and the cursor for a first page. Use the host's opaque references for the same preview and directory. Keep requests in the trusted client. Key files by `index`, including zero.
3. Checking a folder records a rule. Newly loaded descendants inherit it unless overridden. Count loaded, selected files even under collapsed folders. Type filters affect loaded files only. Neither operation should fetch missing pages.
4. On Download, individual files already have their requests. For a directory or select-all, freeze the rules. Send `selection.root` (default false) and only exceptions as `folders: [{ folderId, selected }]` and `files: [{ index, selected }]`. Drain `POST /api/v1/resolve/selection` using the separate traversal cursor.

```js
async function collectSelected(client, previewId, selection) {
  const files = new Map();
  let step = await client.loadSelection({ previewId, selection });
  for (;;) {
    for (const file of step.files) files.set(file.index, file);
    if (!step.nextCursor) return [...files.values()];
    step = await client.loadSelection({ previewId, cursor: step.nextCursor });
  }
}
```

Keep the preview active while editing. Retry a failed step with the same request. Stop on cancel and ignore late responses. A new selection starts a new walk. Submit only after the entire selection resolves and validates. Preserve each original `req`, relative directory, final name and effective file options. Skip submission on cancellation, error or empty selection. Release the preview with `client.releasePreview(previewId)` on close or after creation. An expired preview requires a fresh resolve.

## Local test

Use the [local test host](extension.md#test-locally). For a fixture with a paged folder, inspect the first two pages and let the download helper finish the rest.

```js
const result = await host.resolve(url);
const { res } = result;
assert.ok(res.lazyFiles);
const { folderId } = res.lazyFiles.items[0];
assert.ok(folderId);
const first = await result.loadFiles({ folderId });
assert.ok(first.nextCursor);
const next = await result.loadFiles({ folderId, cursor: first.nextCursor });
assert.equal(next.items[0].name, expectedName);
const selection = { folders: [{ folderId, selected: true }] };
const { files } = await result.download({ selection });
assert.deepEqual(files.map((file) => file.relativePath).sort(), expectedPaths);
```

Use `result.updateOptions` for edits and `result.loadSelection` to assert selection steps independently. The helper begins a fresh walk from the supplied rules, creates tasks and releases the preview. Omit `selection` for the whole tree. For browse-only tests dispose the host.

## Verify the result

Test a share containing a 10,000-photo folder, a nested folder and an unrelated branch. Load two photo pages, select the folder, exclude one photo and collapse it. Counters should reflect only loaded files. Download should include the 9,999 selected photos and any selected descendants, leave the unrelated branch unread and create no duplicates on a page retry. Check the pasted URL and browser button separately.
