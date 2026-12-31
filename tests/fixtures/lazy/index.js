gopeed.events.onResolve((ctx) => {
  const seen = new Set();
  const options = [{ name: 'prefix', type: 'boolean', title: 'Prefix', value: false }];
  function file(name) {
    const body = new Blob([name]);
    return {
      name,
      size: body.size,
      req: { url: gopeed.runtime.blob.createObjectURL(body) },
      options,
      onOptionsChange({ options }) {
        return { name: options.prefix ? 'new-' + name : name, size: body.size };
      },
    };
  }

  ctx.res = {
    name: 'album',
    initialLevel: 1,
    options,
    async loadFiles({ folderId = 'root', cursor = '1' }) {
      const key = folderId + '/' + cursor;
      if (seen.has(key)) throw Error('Unexpected duplicate page ' + key);
      seen.add(key);
      console.log('Listing ' + key);
      if (ctx.req.url.endsWith('/whole')) {
        if (key === 'root/1') return { items: [], nextCursor: '2' };
        if (key === 'root/2')
          return {
            items: [
              {
                name: 'root.txt',
                req: { url: gopeed.runtime.blob.createObjectURL(new Blob(['duplicate'])) },
              },
            ],
          };
      }
      switch (key) {
        case 'root/1':
          return {
            items: [
              { name: 'photos', folderId: 'photos' },
              { name: 'other', folderId: 'unselected' },
            ],
            nextCursor: '2',
          };
        case 'root/2':
          return { items: [file('root.txt')] };
        case 'photos/1':
          return {
            items: [file('a.txt'), file('exclude.txt'), { name: 'trips', folderId: 'trips' }],
            nextCursor: '2',
          };
        case 'photos/2':
          return { items: [file('b.txt')], nextCursor: '3' };
        case 'photos/3':
          return { items: [file('c.txt')] };
        case 'trips/1':
          return { items: [], nextCursor: '2' };
        case 'trips/2':
          return { items: [file('nested.txt')], nextCursor: '3' };
        case 'trips/3':
          return { items: [file('nested2.txt')] };
        default:
          throw Error('Unexpected directory or page ' + key);
      }
    },
  };
});
