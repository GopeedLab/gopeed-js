import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export async function verifyInstall(binary, root, dir, manifest) {
  const dest = await mkdtemp(join(root, 'instance-'));
  const host = spawn(binary, [dest], { stdio: ['pipe', 'pipe', 'inherit'] });
  const exited = once(host, 'close');
  const lines = createInterface({ input: host.stdout });
  try {
    const [url] = await Promise.race([
      once(lines, 'line'),
      exited.then(([code]) => {
        throw new Error('MCP fixture exited: ' + code);
      }),
    ]);
    let id = 0;
    async function send(method, params) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }),
        signal: AbortSignal.timeout(15000),
      });
      assert.equal(response.status, 200);
      const { result, error } = await response.json();
      if (error) throw new Error(error.message);
      return result;
    }
    await send('initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'gopeed-dev-acceptance', version: '1' },
    });
    const tools = await send('tools/list', {});
    assert.ok(tools.tools.some((tool) => tool.name === 'install_extension'));
    async function call(name, args) {
      const result = await send('tools/call', { name, arguments: args });
      if (result.isError) throw new Error(JSON.stringify(result.content));
      return result.structuredContent;
    }
    const identity = await call('install_extension', { path: dir });
    const info = await call('get_extension', identity);
    assert.equal(info.name, manifest.name);
    assert.equal(info.version, manifest.version);
    assert.equal(info.enabled, true);
    const { res } = await call('resolve_task', { req: { url: 'https://example.com/blob' } });
    assert.equal(res.name, 'example');
    assert.deepEqual(
      res.files.map((file) => file.name),
      ['hello.txt'],
    );
    await call('uninstall_extension', identity);
  } finally {
    host.stdin.end();
    lines.close();
    await exited;
  }
}
