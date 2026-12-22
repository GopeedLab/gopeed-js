const { fork } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { createServer } = require('node:http');
const { join } = require('node:path');

function available() {
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false;
  try {
    return Boolean(require('@webviewjs/webview').getWebviewVersion());
  } catch {
    return false;
  }
}

// Each native window owns its GUI event loop and proxy configuration in a Node
// child. Operations can overlap even when two CLIs supply different gateways.
function openPage(params) {
  const child = fork(join(__dirname, 'page.cjs'), [], {
    stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    execArgv: [],
  });
  const pending = new Map();
  const streams = new Set();
  let closed = false;
  let seq = 0;
  const exited = once(child, 'close').catch(() => {});
  function emit(event, data) {
    for (const res of streams) {
      res.write(JSON.stringify({ event, data }) + '\n');
      if (event === 'closed') res.end();
    }
  }
  function finish(message) {
    if (!closed) emit('closed', { reason: 'host' });
    closed = true;
    for (const task of pending.values()) task.reject(new Error(message));
    pending.clear();
  }
  child.on('error', (error) => finish(error.message));
  child.on('exit', (code, signal) => finish('WebView process exited: ' + (signal || code)));
  child.on('message', (msg) => {
    if (msg.event) {
      emit(msg.event, msg.data);
      if (msg.event === 'closed') closed = true;
      return;
    }
    const task = pending.get(msg.id);
    if (!task) return;
    pending.delete(msg.id);
    if (msg.error) task.reject(new Error(msg.error));
    else task.resolve(msg.result);
  });
  function call(method, params) {
    if (!child.connected || closed) return Promise.reject(new Error('WebView page closed'));
    const id = ++seq;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      child.send({ id, method, params }, (err) => {
        if (err) {
          pending.delete(id);
          reject(err);
        }
      });
    });
  }
  return {
    profileId: params.profileId,
    ready: call('page.open', params),
    call,
    subscribe(res) {
      if (closed) throw new Error('WebView page closed');
      res.writeHead(200, { 'content-type': 'application/x-ndjson' });
      streams.add(res);
      res.on('close', () => streams.delete(res));
      res.write('{"ready":true}\n');
    },
    async dispose(reason = 'api') {
      if (!closed) emit('closed', { reason });
      closed = true;
      if (child.exitCode === null && child.signalCode === null) child.kill();
      await exited;
    },
  };
}

async function startWebviewRpc() {
  const sessions = new Map();
  const server = createServer(async (req, res) => {
    const pages = sessions.get(req.headers.authorization);
    if (!pages || req.method !== 'POST' || req.url !== '/webview') {
      res.writeHead(pages ? 404 : 401).end();
      return;
    }
    let code = 'INVALID_REQUEST';
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { method, params = {} } = JSON.parse(Buffer.concat(chunks).toString());
      let result = {};
      if (method === 'webview.isAvailable') {
        result = { available: available() };
      } else if (method === 'profile.remove') {
        for (const [id, page] of pages) {
          if (page.profileId === params.profileId) {
            pages.delete(id);
            await page.dispose();
          }
        }
      } else if (method === 'page.open') {
        code = 'UNAVAILABLE';
        const id = randomUUID();
        const page = openPage(params);
        pages.set(id, page);
        try {
          await page.ready;
          result = { pageId: id };
        } catch (error) {
          pages.delete(id);
          await page.dispose();
          throw error;
        }
      } else {
        code = 'PAGE_NOT_FOUND';
        const page = pages.get(params.pageId);
        if (!page) throw new Error('WebView page not found');
        if (method === 'page.events') return page.subscribe(res);
        if (method === 'page.close') {
          pages.delete(params.pageId);
          await page.dispose();
        } else {
          code = method === 'page.goto' ? 'NAVIGATION_FAILED' : 'EVALUATION_FAILED';
          result = await page.call(method, params);
        }
      }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ result: result ?? null, error: null }));
    } catch (error) {
      res.end(JSON.stringify({ result: null, error: { code, message: error.message } }));
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    session() {
      const token = randomUUID();
      const key = 'Bearer ' + token;
      const pages = new Map();
      sessions.set(key, pages);
      return {
        rpc: { network: 'tcp', address: '127.0.0.1:' + server.address().port, token },
        async dispose() {
          sessions.delete(key);
          await Promise.all(Array.from(pages.values(), (page) => page.dispose()));
        },
      };
    },
    async dispose() {
      const closing = new Promise((resolve) => server.close(resolve));
      server.closeAllConnections();
      await closing;
    },
  };
}
module.exports = { startWebviewRpc };
