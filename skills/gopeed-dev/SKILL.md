---

name: gopeed-dev
description: Build or update Gopeed JavaScript download extensions, install and verify them through a connected Gopeed MCP server, or integrate applications and scripts with Gopeed's REST API. Use for requests such as parsing album links, sending URLs to Gopeed, or displaying download progress.
---

For code that runs inside Gopeed to recognize a URL, produce files or handle task events, follow [extension development](references/extension.md). For an application that sends requests to Gopeed, follow [REST integration](references/rest.md). A browser extension that sends the current tab to Gopeed uses the REST workflow. Combine both workflows when the application needs a new site resolver.

Use the existing project's language, dependencies and target host version. Base verification on the user's expected files or observable client behavior. Record which Gopeed instance or test host verified the result.
