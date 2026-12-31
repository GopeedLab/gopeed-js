import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';

import { verifyDownloadLifecycle } from '../tests/fixtures/download-lifecycle.mjs';
import { verifyLazyFiles } from '../tests/fixtures/lazy-files.mjs';
import { verifyInstall } from '../tests/fixtures/mcp-client.mjs';
import { verifyOptions } from '../tests/fixtures/options.mjs';
import { runtimeExtension, verifyWebviewProxy } from '../tests/fixtures/webview-proxy.mjs';

const { values } = parseArgs({
  options: { packages: { type: 'string' }, binary: { type: 'string' }, mcpBinary: { type: 'string' } },
});
const archives = resolve(values.packages);
const root = await mkdtemp(join(tmpdir(), 'gopeed-sdk-consumer-'));
const cli = values.binary && resolve(values.binary);
const absoluteMcp = values.mcpBinary && resolve(values.mcpBinary);
const pkg = async (path) => JSON.parse(await readFile(path, 'utf8'));
const { version } = await pkg(new URL('../package.json', import.meta.url));
const names = [
  '@gopeed/rest',
  '@gopeed/types',
  '@gopeed/rspack-plugin',
  '@gopeed/testing',
  'gopeed',
  'create-gopeed-ext',
];
const overrides = Object.fromEntries(
  names.map((name) => [
    name,
    'file:' + join(archives, name.replace('@', '').replace('/', '-') + '-' + version + '.tgz'),
  ]),
);
const execute = promisify(execFile);
async function run(cmd, args, cwd = root) {
  try {
    return (await execute(cmd, args, { cwd, maxBuffer: 16 * 1024 * 1024 })).stdout;
  } catch (error) {
    console.error(error.stdout, error.stderr);
    throw error;
  }
}
try {
  await writeFile(
    join(root, 'package.json'),
    JSON.stringify({ private: true, dependencies: overrides, pnpm: { overrides } }),
  );
  await run('pnpm', ['install', '--ignore-workspace', '--ignore-scripts']);
  const fromConsumer = await import(pathToFileURL(join(root, 'node_modules/@gopeed/testing/dist/index.js')));
  await run('node', [
    '--input-type=module',
    '-e',
    "import {RespCode} from '@gopeed/types'; import Client,{Client as Named} from '@gopeed/rest'; if(RespCode.Ok!==0||Client!==Named)process.exit(1)",
  ]);
  await run('node', [
    '-e',
    "if(require('@gopeed/types').RespCode.Ok!==0||typeof require('@gopeed/rest').Client!=='function')process.exit(1)",
  ]);
  await verifyDownloadLifecycle(fromConsumer.createTestHost, cli);
  await verifyOptions(fromConsumer.createTestHost, cli);
  await verifyLazyFiles(fromConsumer.createTestHost, cli, root);
  for (const template of ['vanilla', 'rspack']) {
    const folder = 'gopeed-extension-' + template;
    const dir = join(root, folder);
    await run('node', [
      join(root, 'node_modules/create-gopeed-ext/index.js'),
      template,
      '--template',
      template,
    ]);
    const manifest = await pkg(join(dir, 'manifest.json'));
    assert.equal(manifest.name, folder);
    assert.match(await readFile(join(dir, 'README.md'), 'utf8'), /pnpm test/);
    const project = await pkg(join(dir, 'package.json'));
    assert.equal(project.name, folder);
    project.pnpm = { overrides };
    await writeFile(join(dir, 'package.json'), JSON.stringify(project));
    await run('pnpm', ['install', '--ignore-workspace'], dir);
    if (template === 'rspack') await run('pnpm', ['run', 'check'], dir);
    if (cli)
      await writeFile(
        join(dir, 'test/host-options.mjs'),
        `export const hostOptions={extensionDir:process.cwd(),binaryPath:${JSON.stringify(cli)}};`,
      );

    await run('pnpm', ['test'], dir);
    if (values.mcpBinary) await verifyInstall(absoluteMcp, root, dir, manifest);
    const host = await fromConsumer.createTestHost({ extensionDir: dir, binaryPath: cli });
    try {
      const { version: binaryVersion } = await host.client.getInfo();
      if (!cli) {
        const expected = (await pkg(new URL('../packages/testing/package.json', import.meta.url)))
          .hostVersion;
        assert.ok(expected);
        assert.equal(host.version, expected);
        assert.equal(binaryVersion.replace(/^v/, ''), expected.slice(1));
        assert.equal(
          (await pkg(join(root, 'node_modules/@gopeed/testing/package.json'))).hostVersion,
          expected,
        );
      }
      if (template === 'rspack') {
        await verifyPlugin(dir, fromConsumer);
        await verifyProxy(fromConsumer);
        await verifyWebviewProxy(fromConsumer.createTestHost, cli);
      }
    } finally {
      await host.dispose();
    }
    console.log('Verified packed ' + template + ' template');
  }
} finally {
  await rm(root, { recursive: true, force: true });
}

async function verifyProxy(suite) {
  const upstream = createServer((request, response) => {
    assert.equal(request.url, 'http://proxy-test.invalid/file.txt');
    response.end('from test proxy');
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  try {
    const host = await suite.createTestHost({
      extensionDir: runtimeExtension,
      binaryPath: cli,
      proxy: 'http://127.0.0.1:' + upstream.address().port,
    });
    try {
      const url = 'http://proxy-test.invalid/file.txt';
      const fetched = await host.resolve({ url: 'https://runtime.invalid/fetch', labels: { target: url } });
      assert.equal(fetched.res.name, 'from test proxy');
      const result = await host.resolve({ url, extension: { fallback: true } });
      assert.equal(result.res.files[0].name, 'file.txt');
      const receipt = await result.download();
      assert.equal(await readFile(receipt.files[0].path, 'utf8'), 'from test proxy');
    } finally {
      await host.dispose();
    }
  } finally {
    upstream.closeAllConnections();
    await new Promise((done) => upstream.close(done));
  }
}

async function verifyPlugin(dir, suite) {
  const requests = [];
  const handleRequest = async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push([req.method, req.url, req.headers['x-probe'], Buffer.concat(chunks).toString()]);
    res.writeHead(201);
    res.end('http-响应');
  };
  const server = createServer(handleRequest);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  // Go on Linux reads SSL_CERT_FILE. Give the test process its own CA for the loopback TLS fixture.
  let secure;
  const previousCert = process.env.SSL_CERT_FILE;
  try {
    if (process.platform === 'linux') {
      const key = join(root, 'fixture.key');
      const cert = join(root, 'fixture.crt');
      await run('openssl', [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=IP:127.0.0.1',
        '-keyout',
        key,
        '-out',
        cert,
      ]);
      secure = createSecureServer({ key: await readFile(key), cert: await readFile(cert) }, handleRequest);
      secure.listen(0, '127.0.0.1');
      await once(secure, 'listening');
      process.env.SSL_CERT_FILE = cert;
    }
    await cp(new URL('../tests/fixtures/polyfills.js', import.meta.url), join(dir, 'src/index.ts'));
    const labels = { port: String(server.address().port) };
    for (const mode of ['development', 'production']) {
      await run('pnpm', ['exec', 'rspack', 'build', '--mode', mode], dir);
      // Each build has a different entry script. Load it into its own Gopeed runtime.
      const host = await suite.createTestHost({ extensionDir: dir, binaryPath: cli, webview: false });
      try {
        const url = 'https://example.com/blob';
        const result = await host.resolve({ url, labels });
        assert.equal(result.res.name, 'polyfill-proof');
        assert.equal(
          (await host.resolve({ url, labels: { ...labels, control: 'yes' } })).res.name,
          'negative-control',
        );
        if (secure)
          assert.equal(
            (await host.resolve({ url, labels: { port: String(secure.address().port), secure: 'yes' } })).res
              .name,
            'polyfill-proof',
          );
        const { files } = await result.download();
        assert.deepEqual(
          files.map((file) => file.relativePath),
          ['polyfill-proof/result.txt'],
        );
        assert.equal(await readFile(files[0].path, 'utf8'), 'verified:文件');
      } finally {
        await host.dispose();
      }
    }
    assert.deepEqual(
      requests,
      Array.from({ length: secure ? 6 : 4 }, () => ['POST', '/probe', 'polyfill', 'request-é']),
    );
  } finally {
    if (previousCert === undefined) delete process.env.SSL_CERT_FILE;
    else process.env.SSL_CERT_FILE = previousCert;
    if (secure) {
      secure.closeAllConnections();
      await new Promise((done) => secure.close(done));
    }
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
}
