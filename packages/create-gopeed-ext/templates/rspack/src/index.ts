gopeed.events.onResolve((ctx) => {
  const url = gopeed.runtime.blob.createObjectURL(new Blob(['hello world']));
  ctx.res = {
    name: 'example',
    size: 11,
    range: false,
    files: [{ name: 'hello.txt', size: 11, path: '', req: { url } }],
  };
});
