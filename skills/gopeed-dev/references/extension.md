# Build and install a Gopeed extension

Start with the target URL, expected filenames and the event that owns the change. Use `onResolve` to turn a page into files. Use `onStart` or `onError` and `task.meta.req` to change a download request. The installed `gopeed` declarations describe the host-provided global and the methods available to each event.

For new projects, run `pnpm create gopeed-ext album --template vanilla` for plain scripts, or use `--template rspack` for TypeScript or bundled npm dependencies. Enter the generated `gopeed-extension-album` directory. Its manifest already names the project. Set the URL match rule and point the script entry at the built file. Keep the project directory when installing in development mode.

For directories or pagination, see [lazy file lists](lazy-files.md). For page buttons, resource replacement, file previews or static choices, use [browser anchors and download options](anchors.md). Ordinary CLI and MCP resolution exercise the pasted-URL branch. Test browser activation separately.

## Test locally

Adapt the generated Node test to the user's sample. Run `pnpm install` and `pnpm test`. The Rspack template builds before testing. Use a Gopeed CLI with `gopeed host` support. Pass `binaryPath` for a local build or `version` for a compatible release. Each host uses one real kernel over standard input and output. It can test the entire flow without a running app.

```js
const host = await createTestHost({ extensionDir, binaryPath, webview: false });
t.after(() => host.dispose());
const result = await host.resolve(url);
assert.equal(result.res.files[0].name, expectedName);
const { files } = await result.download();
assert.equal(files[0].relativePath, expectedPath);
```

Keep the resolved object for downloading so Blob URLs and callbacks stay valid. Protocol fallback is off by default so a missed extension match fails. Supply settings and proxy on the host, labels on the request. Use the default WebView for page navigation. Assert saved bytes and task state with `host.client.getTasks()`. For a directory or paged result follow the [lazy test example](lazy-files.md#local-test).

For generated audio or video, see [media conversion, subtitles and chapters](media.md). Test the actual output because a successful resolve only creates the Blob URL.

## Persistent settings and per-download choices

For a saved credential, declare a single manifest field such as `{ "name": "token", "title": "Access token", "type": "password" }`. The extension reads the actual string via `gopeed.settings.token`. REST and MCP return `********` for a configured password. Omit unchanged keys when updating settings. The mask preserves the old value. Keep passwords out of logs, labels, per-download fields and example values.

Check the target host for [multi-select support in Gopeed #1723](https://github.com/GopeedLab/gopeed/pull/1723). A manifest setting and a file option use the same `type`, `options`, `multiple`, `required` and `value` fields. Use a boolean for a switch. For several languages or tracks, use a string or number with declared candidates and `multiple: true`.

```json
{
  "settings": [
    {
      "name": "subs",
      "title": "Subtitles",
      "type": "string",
      "multiple": true,
      "value": ["zh", "en"],
      "options": [{ "label": "中文", "value": "zh" }, { "label": "English", "value": "en" }]
    }
  ]
}
```

Read `gopeed.settings.subs` as an array. To use it as a file default, filter it against that file’s available tracks and assign a new array to the corresponding file option. Only the effective choice for the current task belongs in `task.meta.req.extension.options.subs`. A download must leave saved preferences intact. See [download options](anchors.md).

For a settings update, send distinct declared values as a JSON array, such as `{"settings":{"subs":["zh","en"],"tracks":[0,2]}}`. Keep numeric IDs numeric. An empty array clears an optional selection. A required selection needs at least one choice when saved. Omit unrelated keys. The testing package accepts arrays directly in `resolve(url, { settings })`. In the CLI, pass a JSON array as one argument, for example `--setting 'subs=["zh","en"]'`.

## Connect to Gopeed over MCP

Use the target instance's existing MCP connection when available. To connect a desktop instance for the first time, open **Settings → Advanced → API**, enable **MCP** and apply the change. Start the service if stopped. In the MCP row, open **Setup guide**, choose the user's agent, and apply the generated connection configuration in that agent. For a web deployment, enable MCP in the Gopeed server configuration and use the address reachable from the agent.

Gopeed serves Streamable HTTP at `/mcp`. A local endpoint is typically `http://127.0.0.1:9999/mcp`. If the instance has an API token, configure the MCP client's `Authorization: Bearer <API_TOKEN>` header using that instance's token.

Discover the tools on that connection (`tools/list`). Look for `install_extension`, `get_extension` and `resolve_task`. If only task tools are listed, use a Gopeed build that includes the extension management tools and refresh the agent's tool list. Local CLI tests can run while the MCP connection is being set up.

## Install and verify the extension

Call `install_extension` with one source.

- `{"path":"/absolute/path/gopeed-extension-album"}` for a host-visible folder containing the manifest and built entry.
- `{"url":"https://example.org/team/extensions#album"}` for a Git repository containing loadable artifacts. A remote host needs a mount or a repository it can reach.

Use the returned identity with `get_extension` to verify the version and enabled state. Apply requested settings with `update_extension_settings` and enable the extension with `set_extension_enabled` when required. For a resolver, call `resolve_task` with `{"req":{"url":"<sample URL>"}}` on that same instance and compare the files with the user's expected result. For other events, exercise the relevant lifecycle on a test host. If installation is blocked, report the instance, missing tool or inaccessible source alongside the completed local checks. Publishing a private project or removing another installation requires its own authorization.

## Download resolved files over MCP

For a lazy-only resolver, verify through a client supporting the [preview session](lazy-files.md#client-workflow). For complete results, when a download is requested, call `resolve_task` first so matching extensions can run. Inspect its result before calling `create_task`.

- With a nonempty `id`, pass it as `rid`. For a multi-file BitTorrent resource, put the selected original zero-based indexes from `res.files` in `opts.selectFiles`.
- With an empty or absent ID, call `create_task` once per selected independent file with `{ req: file.req, opts: { name: file.name } }`. Preserve the full request, including `extra: null` and any labels. Two files with the same URL may rely on different labels in `onStart`. Rebuilding the request from its URL loses that distinction and skips resolution.
