# create-gopeed-ext

Generate a Gopeed extension with a manifest, working resolver and integration test. Use Node.js 22.12 or newer and pnpm.

```sh
pnpm create gopeed-ext
```

The prompt asks for an extension name and a template. Provide both to run unattended.

```sh
pnpm create gopeed-ext album --template rspack
cd gopeed-extension-album
pnpm install
pnpm test
```

Use `--template vanilla` for a plain JavaScript entry or `--template rspack` for TypeScript, Rspack and Biome. The name can also be given as `--name album`. The generator uses `gopeed-extension-album` for the project directory, npm package and manifest. Each project includes a README with its development commands.
