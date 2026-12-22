---

name: gopeed-dev
description: Build or update Gopeed JavaScript download extensions, install and verify them through a connected Gopeed MCP server, or integrate applications and scripts with Gopeed's REST API. Use for requests such as parsing album links, sending URLs to Gopeed, or displaying download progress.
---

For code that runs inside Gopeed to recognize a URL, produce files or handle task events, follow [extension development](references/extension.md). For an application that sends requests to Gopeed, follow [REST integration](references/rest.md). A browser extension that sends the current tab to Gopeed uses the REST workflow. Combine both workflows when the application needs a new site resolver.

When the user wants to install or verify an extension in a running instance, reuse the agent's Gopeed MCP connection. For first-time setup or missing extension tools, follow [Connect to Gopeed over MCP](references/extension.md#connect-to-gopeed-over-mcp). REST clients connect directly to the instance's REST API.

Use the existing project's language, dependencies and target host version. Base verification on the user's expected files or observable client behavior. Record which Gopeed instance or test host verified the result.
