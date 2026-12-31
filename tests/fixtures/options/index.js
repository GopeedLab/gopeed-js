gopeed.events.onResolve((ctx) => {
  const options = [{ name: 'prefix', type: 'boolean', title: 'Prefix', value: false }];
  function file(name) {
    const body = new Blob([name]);
    return { name, size: body.size, req: { url: gopeed.runtime.blob.createObjectURL(body) } };
  }
  if (ctx.req.url.endsWith('/static')) {
    ctx.res = {
      options: [{ ...options[0], value: true }],
      files: [
        {
          ...file('static.txt'),
          options: [...options, { name: 'track', type: 'number', title: 'Track', value: 0 }],
        },
      ],
    };
    return;
  }
  if (ctx.req.url.endsWith('/replace')) {
    ctx.res = {
      options,
      files: [file('a.txt')],
      onOptionsChange({ options }) {
        return {
          files: [
            {
              ...file(options.prefix ? 'replacement.txt' : 'a.txt'),
              options: [{ name: 'captions', type: 'boolean', title: 'Captions', value: false }],
            },
          ],
        };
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
        thumbnail: 'https://images.invalid/cover.png',
        options,
        onOptionsChange({ options }) {
          return options.prefix ? { name: 'new-a.txt', thumbnail: '' } : {};
        },
      },
    ],
  };
});
