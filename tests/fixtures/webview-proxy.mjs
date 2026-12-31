import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';

export const runtimeExtension = fileURLToPath(new URL('./runtime/', import.meta.url));

export async function verifyWebviewProxy(createTestHost, binaryPath) {
  const name = 'gopeed-webview-proxy.invalid';
  const seen = new Set();
  function serve(req, res) {
    const path = new URL(req.url, 'http://' + name).pathname;
    seen.add(path);
    if (path === '/index.html') {
      res.setHeader('Content-Type', 'text/html');
      res.end('<title>waiting</title><script src="/title.js"></script>');
    } else if (path === '/title.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.end('document.title = "loaded through the proxy"');
    } else {
      res.end('downloaded through the proxy');
    }
  }
  const origin = createServer(serve);
  const proxy = createServer((req, res) => {
    if (new URL(req.url).hostname !== name) return res.writeHead(404).end();
    serve(req, res);
  });
  const tunnels = new Set();
  proxy.on('connect', (req, socket, head) => {
    if (req.url !== name + ':80') return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    const upstream = connect(origin.address().port, '127.0.0.1', () => {
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    for (const stream of [upstream, socket]) {
      tunnels.add(stream);
      stream.on('error', () => stream.destroy());
      stream.on('close', () => {
        tunnels.delete(stream);
        socket.destroy();
        upstream.destroy();
      });
    }
  });
  origin.listen(0, '127.0.0.1');
  await once(origin, 'listening');
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  let host;
  try {
    const options = {
      extensionDir: runtimeExtension,
      binaryPath,
      proxy: 'http://127.0.0.1:' + proxy.address().port,
    };
    const url = 'http://' + name;
    const req = { url: 'https://runtime.invalid/page', labels: { target: url + '/index.html' } };
    host = await createTestHost({ ...options, webview: false });
    assert.equal((await host.resolve(req)).res.name, 'unavailable');
    await host.dispose();

    host = await createTestHost(options);
    const result = await host.resolve({ url: url + '/file.txt', extension: { fallback: true } });
    const receipt = await result.download();
    assert.equal(await readFile(receipt.files[0].path, 'utf8'), 'downloaded through the proxy');
    assert.equal((await host.resolve(req)).res.name, 'loaded through the proxy');
    for (const path of ['/file.txt', '/index.html', '/title.js']) assert.ok(seen.has(path), path);
  } finally {
    await host?.dispose();
    for (const socket of tunnels) socket.destroy();
    await Promise.all(
      [proxy, origin].map((server) => {
        const closed = new Promise((resolve) => server.close(resolve));
        server.closeAllConnections();
        return closed;
      }),
    );
  }
}
