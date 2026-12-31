import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { runtimeExtension } from './webview-proxy.mjs';

export async function verifyDownloadLifecycle(createTestHost, binaryPath) {
  // Keep responses open until the CLI pauses the task or the test closes the host.
  const server = createServer((_, res) => {
    res.writeHead(200, { 'Content-Length': 6, 'Content-Type': 'text/plain' });
    res.write('a');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const options = { extensionDir: runtimeExtension, webview: false, binaryPath };
  const request = { url: base + '/slow.txt', extension: { fallback: true } };
  try {
    const host = await createTestHost({ ...options, timeoutMs: 2000 });
    try {
      const result = await host.resolve(request);
      const independent = await host.client.createTask({ req: { url: base + '/independent.txt' } });
      await assert.rejects(result.download(), { name: 'TimeoutError' });
      const tasks = await host.client.getTasks();
      assert.equal(tasks.length, 2);
      assert.equal(tasks.find((task) => task.id === independent).status, 'running');
      assert.equal(tasks.find((task) => task.id !== independent).status, 'pause');
    } finally {
      await host.dispose();
    }
    const failing = await createTestHost({ ...options, timeoutMs: 3000 });
    try {
      const result = await failing.resolve({ ...request, labels: { failStart: 'true' } });
      const release = failing.client.releaseResolve.bind(failing.client);
      let released = false;
      failing.client.releaseResolve = async (id) => {
        await release(id);
        released = true;
        throw Error('secondary cleanup failure');
      };
      await assert.rejects(result.download(), /intentional start failure/);
      assert.ok(released);
      assert.equal((await failing.client.getTasks())[0].status, 'error');
    } finally {
      await failing.dispose();
    }
    for (const mode of ['abort', 'dispose']) {
      const controller = new AbortController();
      const host = await createTestHost({ ...options, signal: controller.signal });
      try {
        const result = await host.resolve(request);
        const started = once(server, 'request', { signal: AbortSignal.timeout(10_000) });
        const pending = assert.rejects(
          result.download(),
          mode === 'abort' ? { name: 'AbortError' } : /disposed/,
        );
        await started;
        if (mode === 'abort') controller.abort();
        else await host.dispose();
        await pending;
      } finally {
        await host.dispose();
      }
    }
  } finally {
    server.closeAllConnections();
    server.close();
  }
  console.log('Verified timeout isolation, abort and disposal during real downloads');
}
