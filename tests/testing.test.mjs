import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { createTestHost } from '../packages/testing/dist/index.js';

const { zipSync } = createRequire(new URL('../packages/testing/package.json', import.meta.url))('fflate');
const setup = async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'gopeed test host '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(
    join(dir, 'manifest.json'),
    '{"name":"sample","title":"Sample","version":"1.0.0","scripts":[]}',
  );
  return dir;
};

const skip = process.platform === 'win32';
async function localHost(t, options = {}) {
  const dir = await setup(t);
  const binaryPath = join(dir, 'local cli');
  const log = join(dir, 'calls');
  await writeFile(
    binaryPath,
    `#!/usr/bin/env node
const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + '\\n');
console.error('diagnostic marker');
const lines = require('node:readline').createInterface({ input: process.stdin });
lines.on('line', (line) => {
  const request = JSON.parse(line);
  switch (request.path) {
    case '/api/v1/resolve?supportsLazyFiles=true': {
      const { url, extension } = request.data.req;
      if (extension.fallback !== false) return console.log(JSON.stringify({code: 1002, msg:'unexpected fallback'}));
      const files = url.endsWith('empty') ? [] : [{ name: 'a.txt', path: '../outside', req: { url }}];
      return console.log(JSON.stringify({ code: 0, data: { id: '', res: { files } } }));
    }
    case '/fail': return console.log(JSON.stringify({code: 1002, msg: 'test error'}));
    case '/exit': return process.exit(127);
    case '/invalid': return console.log('not JSON');
    case '/wait': return;
  }
  console.log(JSON.stringify({code: 0, data: request}));
});
`,
    { mode: 0o755 },
  );
  const host = await createTestHost({ extensionDir: dir, binaryPath, webview: false, ...options });
  t.after(() => host.dispose());
  return { host, dir, log, client: host.client };
}

test('one CLI process carries ordered SDK requests, labels and API errors', { skip }, async (t) => {
  const rpc = { network: 'tcp', address: '127.0.0.1:7499', token: 'fixture' };
  const { host, dir, client, log } = await localHost(t, {
    webview: rpc,
    proxy: 'http://localhost:7890',
    settings: { flag: false, x: 'two words', tracks: [0, 2], langs: ['en', 'zh,HK'] },
  });
  assert.equal(host.version, undefined);
  await assert.rejects(access(log), { code: 'ENOENT' });
  const req = { url: 'https://example.org', labels: { a: 'b\nc' } };
  const [first, , last] = await Promise.all([
    client.resolve({ req }),
    assert.rejects(client.request('GET', '/fail'), { kind: 'api', code: 1002, message: 'test error' }),
    client.loadFiles({ previewId: 'preview', folderId: 'folder' }),
  ]);
  assert.deepEqual(first, { method: 'POST', path: '/api/v1/resolve', data: { req } });
  assert.deepEqual(last, {
    method: 'POST',
    path: '/api/v1/resolve/files',
    data: { previewId: 'preview', folderId: 'folder' },
  });
  const args = JSON.parse(await readFile(log, 'utf8'));
  const output = args[args.indexOf('-D') + 1];
  assert.deepEqual(args, [
    'host',
    '--extension',
    dir,
    '-D',
    output,
    '--proxy',
    'http://localhost:7890',
    '--setting',
    'flag=false',
    '--setting',
    'x=two words',
    '--setting',
    'tracks=[0,2]',
    '--setting',
    'langs=["en","zh,HK"]',
    '--webview-provider',
    'rpc',
    '--webview-network',
    rpc.network,
    '--webview-address',
    rpc.address,
    '--webview-token',
    rpc.token,
  ]);
  const pending = assert.rejects(client.request('GET', '/wait'), /disposed/i);
  await Promise.all([host.dispose(), host.dispose(), pending]);
  await assert.rejects(access(dirname(output)), { code: 'ENOENT' });
  await assert.rejects(client.getInfo(), /disposed/i);
});

test('failed sessions reject queued requests without silently losing preview state', { skip }, async (t) => {
  for (const [path, expected] of [
    ['/invalid', /Invalid Gopeed host response/],
    ['/exit', /exited \(127\)[\s\S]*diagnostic marker/],
    ['/wait', { name: 'TimeoutError' }],
  ]) {
    const { host, client } = await localHost(t, path === '/wait' ? { timeoutMs: 100 } : {});
    await Promise.all([
      assert.rejects(client.request('GET', path), expected),
      assert.rejects(client.getInfo(), expected),
    ]);
    await host.dispose();
  }
  const controller = new AbortController();
  const { client } = await localHost(t, { signal: controller.signal });
  await client.getInfo();
  const pending = assert.rejects(client.request('GET', '/wait'), { name: 'AbortError' });
  controller.abort();
  await pending;
  await assert.rejects(client.getInfo(), { name: 'AbortError' });
});

test('download rejects an invalid selection or a path outside the test directory before creating tasks', {
  skip,
}, async (t) => {
  const { host } = await localHost(t);
  const result = await host.resolve('https://example.org');
  await assert.rejects(result.loadFiles(), /lazy resolve/);
  await assert.rejects(result.updateOptions({ batch: {}, files: [] }), /no dynamic options/);
  await assert.rejects(result.download({ selection: { root: true } }), /requires a lazy/);
  await assert.rejects(result.download(), /outside the output directory/);
  const empty = await host.resolve('https://example.org/empty');
  await assert.rejects(empty.download(), /No files selected/);
  await host.dispose();
  await assert.rejects(host.resolve('https://example.org'), /disposed/i);
});

test('exact and latest tags download only the platform ZIP and reuse cached binaries', async (t) => {
  const dir = await setup(t);
  const versions = ['v2.4.1', 'v2.4.2'];
  const binary = process.platform === 'win32' ? 'gopeed.exe' : 'gopeed';
  const os = { darwin: 'macos', linux: 'linux', win32: 'windows' }[process.platform];
  const arch = process.arch === 'x64' ? 'amd64' : process.arch;
  const urls = [];
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input);
    urls.push(url.href);
    if (url.hostname === 'api.github.com') return Response.json({ tag_name: versions[1] });
    const [, version, file] = url.pathname.match(/\/download\/(v[^/]+)\/([^/]+)$/);
    const folder = `gopeed-cli-${version}-${os}-${arch}`;
    const zip = `${folder}.zip`;
    assert.equal(file, zip);
    const entry = version === 'v9.9.9' ? 'wrong-entry' : `${folder}/${binary}`;
    return new Response(zipSync({ [entry]: Buffer.from('fixture executable') }));
  });
  const options = { extensionDir: dir, cacheDir: join(dir, 'cache'), version: versions[0] };
  const hosts = await Promise.all([createTestHost(options), createTestHost(options)]);
  assert.equal(urls.length, 1);
  for (const host of hosts) {
    assert.equal(host.version, versions[0]);
    await host.dispose();
  }
  const cached = await createTestHost(options);
  await cached.dispose();
  assert.equal(urls.length, 1);
  const latest = await createTestHost({ ...options, version: 'latest' });
  assert.equal(latest.version, versions[1]);
  await latest.dispose();
  assert.equal(urls.length, 3);
  await assert.rejects(createTestHost({ ...options, version: 'v9.9.9' }), /Missing .* in .*\.zip/);
  await assert.rejects(createTestHost({ ...options, version: '..' }), /exact Gopeed release/);
});
