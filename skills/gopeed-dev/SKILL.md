---

name: gopeed-dev
description: Build or update Gopeed JavaScript download extensions, convert or merge media with Gopeed's FFmpeg runtime, add browser buttons, lazy directory listings, pagination and per-file options, install and verify extensions over MCP, or integrate clients with Gopeed's REST API.
---

- For a site resolver, task event or persistent extension settings (including multi-select), follow [extension development](references/extension.md).
- For a cloud drive, repository tree, paged album or `loadFiles`, follow [lazy directories and paged file lists](references/lazy-files.md). Use one root loader and defer selected directory traversal until Download.
- For audio extraction, transcoding, merging separate tracks, SRT subtitles or chapters, use the [media runtime](references/media.md). Check the target Gopeed host's capabilities before choosing an output.
- For manifest-level `browser.anchors`, a dynamic DOM target or global file-list changes or a choice such as quality or subtitles in the browser or native file tree, read [browser anchors and download options](references/anchors.md). Check host and SDK support before using the file-level `onOptionsChange` callback for live previews.
- For task controls, partial configuration updates or a client calling Gopeed directly, follow [REST integration](references/rest.md). Combine the two sides when testing a resolver through a client.

For local extension tests, use `@gopeed/testing` with one CLI host per test. Resolve once with `const result = await host.resolve(url)`, assert on `result.res` and save files with `result.download()`. See [local testing](references/extension.md#test-locally).

When the user wants to install or verify an extension in a running instance, reuse the agent's Gopeed MCP connection. For first-time setup or missing extension tools, follow [Connect to Gopeed over MCP](references/extension.md#connect-to-gopeed-over-mcp). REST clients connect directly to the instance's REST API.

Use the existing project's language, dependencies and target host version. Base verification on the user's expected files or observable client behavior. Record which Gopeed instance or test host verified the result.
