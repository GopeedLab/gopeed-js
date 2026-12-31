# Gopeed JavaScript SDK

[![gopeed 的 npm 版本](https://img.shields.io/npm/v/gopeed?logo=npm&label=gopeed)](https://www.npmjs.com/package/gopeed)
[![@gopeed/rest 的 npm 版本](https://img.shields.io/npm/v/%40gopeed%2Frest?logo=npm&label=%40gopeed%2Frest)](https://www.npmjs.com/package/@gopeed/rest)
[![SDK CI](https://github.com/GopeedLab/gopeed-js/actions/workflows/sdk.yml/badge.svg)](https://github.com/GopeedLab/gopeed-js/actions/workflows/sdk.yml)

[English](README.md) · **简体中文**

Gopeed 的 JavaScript 开发套件，支持 REST API 接入和 Gopeed 扩展开发。

## REST 客户端

在 Gopeed 中启用 API，然后在你的应用里安装客户端。

```sh
npm install @gopeed/rest
```

下面的示例创建下载任务并读取一次进度。`createTask()` 返回任务 ID，保存这个 ID 就能在之后查询、暂停或继续该任务。

```js
import Client from '@gopeed/rest';

const client = new Client({ host: 'http://127.0.0.1:9999', token: '' });
const id = await client.createTask({
  req: { url: 'https://raw.githubusercontent.com/GopeedLab/gopeed/main/LICENSE' },
});

const { status, downloaded, total } = await client.getTaskStatus(id);
console.log(id, status, downloaded, total);
```

`new Client()` 默认使用示例中的本机地址和空令牌。如果实例启用了认证，请在 `token` 中传入它的 API 令牌。客户端自带 TypeScript 类型声明，可通过导出的 `ApiError` 处理 API 错误。[客户端文档](packages/gopeed-rest/README.md) · [OpenAPI 规范](packages/gopeed-openapi/swagger.json)

## 扩展开发

使用 Node.js 22.12 或更高版本和 pnpm 创建、测试扩展。运行 `pnpm create gopeed-ext` 可以交互选择名称和模板，也可以直接在命令中指定。

```sh
pnpm create gopeed-ext hello --template vanilla
cd gopeed-extension-hello
pnpm install
pnpm test
```

生成的目录名、清单中的扩展名和包名都是 `gopeed-extension-hello`。使用 Vanilla JS 模板时，URL 命中 `manifest.json` 中的规则，Gopeed 就会加载 `index.js`。在脚本里可以直接使用宿主提供的全局对象 `gopeed`。下面的解析器会为模板中的示例 URL 生成一个文本文件。

```js
gopeed.events.onResolve((ctx) => {
  const body = new Blob(['hello world']);
  const url = gopeed.runtime.blob.createObjectURL(body);
  ctx.res = {
    name: 'example',
    size: body.size,
    range: false,
    files: [{ name: 'hello.txt', path: '', size: body.size, req: { url } }],
  };
});
```

运行 `pnpm test` 会通过 Gopeed CLI 加载扩展，验证下载 `https://example.com/blob` 后得到的文件是 `example/hello.txt`，内容为 `hello world`。需要 TypeScript 或打包 npm 依赖时，创建项目时选择 `--template rspack` 即可。入口文件是 `src/index.ts`，`pnpm check` 运行 Biome 和类型检查，`pnpm test` 构建并测试打包后的扩展。[测试环境配置](packages/testing/README.md)

## 软件包

| 包名                                                      | 用途                                               |
| --------------------------------------------------------- | -------------------------------------------------- |
| [@gopeed/rest](packages/gopeed-rest/README.md)            | 通过 REST API 管理任务、配置和已安装的扩展         |
| [@gopeed/types](packages/gopeed-types/README.md)          | API 请求和响应的 TypeScript 类型                   |
| [gopeed](packages/gopeed/README.md)                       | 扩展运行时及事件的类型声明                         |
| [create-gopeed-ext](packages/create-gopeed-ext/README.md) | 创建 Vanilla JS 或 Rspack + Biome 扩展项目         |
| [@gopeed/testing](packages/testing/README.md)             | 用同一个本地 Gopeed CLI 进程测试解析、懒加载和下载 |
| [@gopeed/rspack-plugin](packages/rspack-plugin/README.md) | 为扩展打包提供 Node 模块和全局变量的垫片           |

## 配套 Skill

`gopeed-dev` 是 Gopeed SDK 的配套 Skill。[文件列表懒加载](skills/gopeed-dev/references/lazy-files.md) 用网盘举例，分别演示分层、分页和两者结合的写法。[REST 接入指南](skills/gopeed-dev/references/rest.md) 还介绍了局部更新配置、按域名设置 HTTP 请求头、读取任务失败原因和停止做种。

```sh
npx skills add GopeedLab/gopeed-js
```

安装后，可以让助手“写一个下载这个相册图片的 Gopeed 扩展”，或“给我的应用加一个用 Gopeed 下载的按钮”。要让助手安装并验证扩展，在 Gopeed 桌面端的「设置 → 高级 → API」中启用 MCP 并启动服务，再打开「接入指南」，将对应配置添加到助手。[查看 Skill](skills/gopeed-dev/SKILL.md)

## 参与开发

使用 `package.json` 指定的 pnpm 版本，在仓库根目录运行 `pnpm install --frozen-lockfile` 和 `pnpm build`。提交前运行 `pnpm check`、`pnpm test:types` 和 `pnpm test`。运行 `pnpm run docs` 可以生成 API 参考文档。
