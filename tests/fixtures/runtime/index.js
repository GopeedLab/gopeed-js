gopeed.events.onResolve(async (ctx) => {
  const { target } = ctx.req.labels || {};
  let name;
  if (ctx.req.url.endsWith('/fetch')) {
    name = await (await fetch(target)).text();
  } else if (!gopeed.runtime.webview.isAvailable()) {
    name = 'unavailable';
  } else {
    const page = await gopeed.runtime.webview.open({ headless: true });
    try {
      await page.goto(target, { timeoutMs: 15000 });
      name = await page.execute(() => document.title);
    } finally {
      await page.close();
    }
  }
  ctx.res = { name, files: [{ name: 'result.txt', req: { url: target } }] };
});
