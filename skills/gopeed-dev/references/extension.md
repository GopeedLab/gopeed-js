# Build and install a Gopeed extension

Start with the target URL, expected filenames and the event that owns the change. Use `onResolve` to turn a page into files. Use `onStart` or `onError` and `task.meta.req` to change a download request. The installed `gopeed` declarations describe the host-provided global and the methods available to each event.

For new projects, run `pnpm create gopeed-ext album --template vanilla` for plain scripts, or use `--template rspack` for TypeScript or bundled npm dependencies. Enter the generated `gopeed-extension-album` directory. Its manifest already names the project. Set the URL match rule and point the script entry at the built file. Keep the project directory when installing in development mode.

Adapt the generated Node test to the user's sample. Run `pnpm install` and `pnpm test`. The Rspack template builds before testing. Use `createTestHost({ extensionDir, binaryPath })` for a local CLI or `version` for a particular release. Assert filenames, relative paths and relevant bytes. A successful HTTP fallback can otherwise look like a passing resolver. For Blob downloads pass the original URL to `host.download()` so resolution and download share a process.

## Connect to Gopeed over MCP

Use the target instance's existing MCP connection when available. To connect a desktop instance for the first time, open **Settings → Advanced → API**, enable **MCP** and apply the change. Start the service if stopped. In the MCP row, open **Setup guide**, choose the user's agent, and apply the generated connection configuration in that agent. For a web deployment, enable MCP in the Gopeed server configuration and use the address reachable from the agent.

Gopeed serves Streamable HTTP at `/mcp`. A local endpoint is typically `http://127.0.0.1:9999/mcp`. If the instance has an API token, configure the MCP client's `Authorization: Bearer <API_TOKEN>` header using that instance's token.

Discover the tools on that connection (`tools/list`). Look for `install_extension`, `get_extension` and `resolve_task`. If only task tools are listed, use a Gopeed build that includes the extension management tools and refresh the agent's tool list. Local CLI tests can run while the MCP connection is being set up.

## Install and verify the extension

Call `install_extension` with one source.

- `{"path":"/absolute/path/gopeed-extension-album"}` for a host-visible folder containing the manifest and built entry.
- `{"url":"https://example.org/team/extensions#album"}` for a Git repository containing loadable artifacts. A remote host needs a mount or a repository it can reach.

Use the returned identity with `get_extension` to verify the version and enabled state. Apply requested settings with `update_extension_settings` and enable the extension with `set_extension_enabled` when required. For a resolver, call `resolve_task` with `{"req":{"url":"<sample URL>"}}` on that same instance and compare the files with the user's expected result. For other events, exercise the relevant lifecycle on a test host. If installation is blocked, report the instance, missing tool or inaccessible source alongside the completed local checks. Publishing a private project or removing another installation requires its own authorization.
