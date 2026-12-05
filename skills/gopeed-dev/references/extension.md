# Build and install a Gopeed extension

Start with the target URL, expected filenames and the event that owns the change. Use `onResolve` to turn a page into files. Use `onStart` or `onError` and `task.meta.req` to change a download request. The installed `gopeed` declarations describe the host-provided global and the methods available to each event.

For new projects, run `pnpm create gopeed-ext album --template vanilla` for plain scripts, or use `--template rspack` for TypeScript or bundled npm dependencies. Enter the generated `gopeed-extension-album` directory. Its manifest already names the project. Set the URL match rule and point the script entry at the built file. Keep the project directory when installing in development mode.

Adapt the generated Node test to the user's sample. Run `pnpm install` and `pnpm test`. The Rspack template builds before testing. Use `createTestHost({ extensionDir, binaryPath })` for a local CLI or `version` for a particular release. Assert filenames, relative paths and relevant bytes. A successful HTTP fallback can otherwise look like a passing resolver. For Blob downloads pass the original URL to `host.download()` so resolution and download share a process.

When delivering to the user's connected Gopeed, discover its MCP tools. Call `install_extension` with one of:

- `{"path":"/absolute/path/gopeed-extension-album"}` for a host-visible folder containing the manifest and built entry.
- `{"url":"https://example.org/team/extensions#album"}` for a Git repository containing loadable artifacts. A remote host needs a mount or a repository it can reach.

Use the returned identity with `get_extension` to verify the version and enabled state. Apply requested settings with `update_extension_settings` and enable the extension with `set_extension_enabled` when required. For a resolver, call `resolve_task` with `{"req":{"url":"<sample URL>"}}` on that same instance and compare the files with the user's expected result. For other events, exercise the relevant lifecycle on a test host. If installation is blocked, report the instance, missing tool or inaccessible source alongside the completed local checks. Publishing a private project or removing another installation requires its own authorization.
