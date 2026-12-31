gopeed.events.onResolve((ctx) => {
  const options = [{ name: 'prefix', type: 'boolean', title: 'Prefix', value: false }];
  function file(name) {
    const body = new Blob([name]);
    return { name, size: body.size, req: { url: gopeed.runtime.blob.createObjectURL(body) } };
  }
  if (ctx.req.url.endsWith('/replace')) {
    ctx.res = {
      options,
      files: [file('a.txt')],
      onOptionsChange({ options }) {
        return { files: [file(options.prefix ? 'replacement.txt' : 'a.txt')] };
      },
    };
    return;
  }
  ctx.res = {
    name: 'album',
    options,
    files: [
      {
        ...file('a.txt'),
        options,
        onOptionsChange({ options }) {
          return { name: options.prefix ? 'new-a.txt' : 'a.txt' };
        },
      },
    ],
  };
});
