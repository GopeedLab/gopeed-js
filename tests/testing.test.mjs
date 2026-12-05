import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

test('local binary runs only on demand and separates receipts, diagnostics and cancellation', {
  skip: process.platform === 'win32',
}, async (t) => {
  const dir = await setup(t);
  const binaryPath = join(dir, 'local cli');
  const log = join(dir, 'calls');
  await writeFile(
    binaryPath,
    `#!/usr/bin/env node
const fs=require('fs');
const args=process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)},JSON.stringify(args)+'\\n');
console.error('diagnostic marker');
if(args.includes('fail')){console.log(JSON.stringify({status:'failed',error:'test error'}));process.exitCode=1;}
else if(args.includes('missing-runtime')){console.error('error while loading shared libraries: libwebkit2gtk-4.1.so.0');process.exitCode=127;}
else if(args.includes('invalid'))console.log('not JSON');
else if(args.includes('wait'))setTimeout(()=>{},30000);
else console.log(JSON.stringify(args));
`,
    { mode: 0o755 },
  );
  const host = await createTestHost({ extensionDir: dir, binaryPath, webview: false });
  t.after(() => host.dispose());
  assert.equal(host.version, undefined);
  await assert.rejects(access(log), { code: 'ENOENT' });
  const args = await host.resolve('https://example.org', {
    settings: { flag: false, x: 'two words' },
    labels: { a: 'b' },
  });
  assert.deepEqual(args, [
    'resolve',
    '--format',
    'json',
    '--extension',
    dir,
    '--label',
    'a=b',
    '--setting',
    'flag=false',
    '--setting',
    'x=two words',
    'https://example.org',
  ]);
  const rpc = { network: 'tcp', address: '127.0.0.1:7499', token: 'fixture' };
  const rpcArgs = await host.eval('probe', { webview: rpc });
  assert.deepEqual(rpcArgs.slice(4, -2), [
    '--webview-provider',
    'rpc',
    '--webview-network',
    rpc.network,
    '--webview-address',
    rpc.address,
    '--webview-token',
    rpc.token,
  ]);
  await assert.rejects(host.eval('fail'), /test error[\s\S]*diagnostic marker/);
  await assert.rejects(host.eval('missing-runtime'), {
    message:
      'Gopeed CLI exited 127\ndiagnostic marker\nerror while loading shared libraries: libwebkit2gtk-4.1.so.0',
  });
  await assert.rejects(host.eval('invalid'), /Invalid Gopeed CLI JSON/);
  await assert.rejects(host.eval('wait', { timeoutMs: 25 }), { name: 'TimeoutError' });
  const controller = new AbortController();
  const pending = host.eval('wait', { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  const pendingEval = assert.rejects(host.eval('wait'), /disposed/i);
  const results = await Promise.all([host.download('x'), host.download('x')]);
  const dirs = results.map((args) => args[args.indexOf('-D') + 1]);
  assert.notEqual(...dirs);
  await host.dispose();
  await pendingEval;
  for (const path of dirs) await assert.rejects(access(path), { code: 'ENOENT' });
  await assert.rejects(host.resolve('x'), /disposed/i);
});

test('exact and latest tags select verified, reusable platform binaries', async (t) => {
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
    const bytes = zipSync({ [`${folder}/${binary}`]: Buffer.from('fixture executable') });
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (file === 'gopeed-cli-checksums.txt')
      return new Response((version === 'v9.9.9' ? '0'.repeat(64) : digest) + '  ' + zip + '\n');
    assert.equal(file, zip);
    return new Response(bytes);
  });
  const options = { extensionDir: dir, cacheDir: join(dir, 'cache'), version: versions[0] };
  const hosts = await Promise.all([createTestHost(options), createTestHost(options)]);
  assert.equal(urls.length, 2);
  for (const host of hosts) {
    assert.equal(host.version, versions[0]);
    await host.dispose();
  }
  const cached = await createTestHost(options);
  await cached.dispose();
  assert.equal(urls.length, 2);
  const latest = await createTestHost({ ...options, version: 'latest' });
  assert.equal(latest.version, versions[1]);
  await latest.dispose();
  assert.equal(urls.length, 5);
  await assert.rejects(createTestHost({ ...options, version: 'v9.9.9' }), /SHA-256 mismatch/);
  await assert.rejects(createTestHost({ ...options, version: '..' }), /exact Gopeed release/);
});
