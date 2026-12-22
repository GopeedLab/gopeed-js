// One Node child owns one system WebView. Native GUI libraries require the main thread.
const { randomUUID } = require('node:crypto');

let app, window, view, options, gateway;
let navigated = false;
const scripts = [];
const evaluations = new Map();
const ipcName = 'gp' + randomUUID().replaceAll('-', '');
function send(event, data) {
  process.send?.({ event, data });
}
function createView() {
  const preload =
    `
    (() => {
      if (window !== window.top) return;
      const post = message => window[${JSON.stringify(ipcName)}].postMessage(JSON.stringify(message));
      document.addEventListener("DOMContentLoaded", () => post({type:"dom",url:location.href}), {once:true});
      for (const name of ["pushState","replaceState"]) {
        const original = history[name];
        history[name] = function(...args) {
          const result = original.apply(this,args);
          post({type:"url",url:location.href});
          return result;
        };
      }
      for (const name of ["hashchange","popstate"]) addEventListener(name, () => post({type:"url",url:location.href}));
    })();
  ` + scripts.join('\n;\n');
  view = window.createWebview({
    html: '<!doctype html><title></title>',
    preload,
    ipcName,
    incognito: true,
    userAgent: options.userAgent || undefined,
    enableDevtools: !!options.debug,
    enableDragRegionHelpers: false,
    newWindowHandler: () => false,
  });
  if (gateway && process.platform !== 'win32') require('./proxy.cjs').configureProxy(window, gateway);
  view.onIpcMessage((message) => {
    let data;
    try {
      data = JSON.parse(message.body.toString());
    } catch {
      return;
    }
    if (data.type === 'dom') view.emit('gopeed-dom', { url: data.url });
    if (data.type === 'url') send('url-changed', { url: data.url, sameDocument: true });
    if (data.type === 'result') {
      const done = evaluations.get(data.key);
      if (done) done(data);
    }
  });
  view.on('page-load-started', ({ url }) => send('url-changed', { url, sameDocument: false }));
  view.on('page-load-finished', ({ url }) => send('load', { url }));
}

function open(params) {
  options = params;
  if (params.proxyUrl) {
    gateway = new URL(params.proxyUrl);
    if (
      !['http:', 'socks5:'].includes(gateway.protocol) ||
      gateway.hostname !== '127.0.0.1' ||
      !gateway.port
    ) {
      throw new Error('Expected the loopback proxy gateway supplied by the Gopeed CLI');
    }
    if (process.platform === 'win32') {
      process.env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS =
        '--proxy-server=' +
        gateway.origin.replace(/^null$/, gateway.href) +
        ' --proxy-bypass-list=<-loopback>';
    }
  }
  const { Application } = require('@webviewjs/webview');
  app = new Application();
  window = app.createBrowserWindow({
    title: params.title || 'Gopeed extension test',
    visible: !params.headless,
    width: params.width || 1024,
    height: params.height || 768,
  });
  window.on('close', () => {
    send('closed', { reason: 'user' });
    process.exit(0);
  });
  createView();
  app.run();
}

async function goto(params) {
  navigated = true;
  const target = new URL(params.url).href;
  const signal = AbortSignal.timeout(params.timeoutMs || 30_000);
  const event = params.waitUntil === 'domcontentloaded' ? 'gopeed-dom' : 'page-load-finished';
  // Ignore the startup document's completion during the first navigation.
  const ready = new Promise((resolve, reject) => {
    const abort = () => {
      cleanup();
      reject(new Error('WebView navigation timed out: ' + target));
    };
    const complete = ({ url }) => {
      if ((!url || url === 'about:blank') && target !== 'about:blank') return;
      cleanup();
      resolve();
    };
    const cleanup = () => {
      view.off(event, complete);
      signal.removeEventListener('abort', abort);
    };
    signal.addEventListener('abort', abort, { once: true });
    view.on(event, complete);
    try {
      view.loadUrl(target);
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
  try {
    await ready;
  } catch (error) {
    send('load-error', { url: target, message: error.message });
    throw error;
  }
}

async function execute(expression, args = []) {
  const key = randomUUID();
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('WebView evaluation timed out')), 30_000);
      evaluations.set(key, (data) => (data.error ? reject(new Error(data.error)) : resolve(data.value)));
      const code = `(async() => {
        const notify = value => window[${JSON.stringify(ipcName)}].postMessage(JSON.stringify({...value,type:'result',key:${JSON.stringify(key)}}));
        try {
          const target = (0,eval)(${JSON.stringify(expression)});
          const value = await (typeof target === 'function' ? target(...${JSON.stringify(args)}) : target);
          notify({value:value ?? null});
        } catch(error) { notify({error:String(error)}); }
      })()`;
      view.evaluateScript(code);
    });
  } finally {
    clearTimeout(timer);
    evaluations.delete(key);
  }
}

async function dispatch(method, params) {
  switch (method) {
    case 'page.open':
      return open(params);
    case 'page.addInitScript':
      if (navigated)
        throw new Error('Register init scripts before the first navigation in the managed test WebView');
      scripts.push(params.script);
      view.dispose();
      createView();
      return;
    case 'page.goto':
      return goto(params);
    case 'page.execute':
      return execute(params.expression, params.args);
    case 'page.getCookies':
      return view.getCookies(view.url());
    case 'page.setCookie': {
      if (params.cookie.expires) throw new Error('The managed WebView binding supports session cookies');
      const cookie = { ...params.cookie };
      cookie.domain ||= new URL(view.url()).hostname;
      view.setCookie(cookie);
      return;
    }
    case 'page.deleteCookie':
      view.deleteCookie(
        params.cookie.name,
        params.cookie.domain || new URL(view.url()).hostname,
        params.cookie.path || '/',
      );
      return;
    case 'page.clearCookies':
      for (const cookie of view.getCookies()) view.deleteCookie(cookie.name, cookie.domain, cookie.path);
      return;
    default:
      throw new Error('Unknown WebView RPC method ' + method);
  }
}
process.on('message', async ({ id, method, params }) => {
  try {
    process.send?.({ id, result: await dispatch(method, params) });
  } catch (error) {
    process.send?.({ id, error: error.message });
  }
});
process.on('disconnect', () => process.exit(0));
