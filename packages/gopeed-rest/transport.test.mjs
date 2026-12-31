import assert from 'node:assert/strict';
import test from 'node:test';
import Client, { ApiError } from './dist/index.js';

test('named and raw calls use the same transport and preserve repeated keys', async () => {
  const requests = [];
  const client = new Client({
    transport: async (request) => {
      requests.push(request);
      return { code: 0, data: 'ok', msg: '' };
    },
  });
  await client.getTasks(['a', 'b']);
  await client.installExtension({ url: 'test' });
  assert.equal(await client.request('DELETE', '/api/v1/resolve/id'), 'ok');
  assert.equal(requests[0].path, '/api/v1/tasks?id=a&id=b');
  assert.deepEqual(requests[1].data, { url: 'test' });
});

test('application errors keep their Gopeed code', async () => {
  const client = new Client({ transport: async () => ({ code: 2001, msg: 'missing', data: null }) });
  await assert.rejects(
    client.getTask('missing'),
    (error) => error instanceof ApiError && error.code === 2001 && error.kind === 'api',
  );
});

test('read installed extensions, resolve one anchor and submit only selected file requests', async () => {
  const calls = [];
  const identity = 'demo@video';
  const anchor = {
    id: 'watch',
    title: 'Download video',
    mounts: [{ selector: '#actions', placement: 'left' }],
    cookies: true,
  };
  const url = 'https://example.org/watch/1';
  const header = { Cookie: 'example=fixture', 'User-Agent': 'Fixture' };
  const req = { url, rawUrl: url, labels: { video: '1' }, extension: { options: { quality: 480 } } };
  const thumbnail = `data:image/jpeg;base64,${Buffer.alloc(3 * 1024 * 1024, 0xff).toString('base64')}`;
  const data = [
    [{ identity, title: 'Video', browser: { anchors: [anchor] } }],
    { id: '', res: { files: [{ name: '1.mp4', req, thumbnail }, { name: '2.mp4' }] } },
    { taskIds: ['one'] },
  ];
  const client = new Client({
    transport: async (request) => {
      calls.push(request);
      return { code: 0, data: data.shift(), msg: '' };
    },
  });
  const [script] = await client.getExtensions();
  assert.equal(script.browser.anchors[0].cookies, true);
  const { res } = await client.resolve({
    req: {
      url,
      extension: { identity: script.identity, fallback: false },
      browser: { anchor: { id: script.browser.anchors[0].id } },
      extra: { header },
    },
  });
  assert.equal(res.files[0].thumbnail, thumbnail);
  const selected = { ...res.files[0].req, extension: { options: { quality: 360, subtitles: false } } };
  const result = await client.createTaskBatch({ reqs: [{ req: selected }] });
  assert.deepEqual(result.taskIds, ['one']);
  assert.deepEqual(calls, [
    { method: 'GET', path: '/api/v1/extensions', data: undefined },
    {
      method: 'POST',
      path: '/api/v1/resolve',
      data: {
        req: {
          url,
          extension: { identity, fallback: false },
          browser: { anchor: { id: 'watch' } },
          extra: { header },
        },
      },
    },
    { method: 'POST', path: '/api/v1/tasks/batch', data: { reqs: [{ req: selected }] } },
  ]);
});

test('list installed extensions and send a source link with its query to resolve', async () => {
  const calls = [];
  const client = new Client({
    transport: async (request) => {
      calls.push(request);
      return { code: 0, data: [], msg: '' };
    },
  });
  await client.getExtensions();
  const target = 'https://video.example.org/watch/1';
  const req = { url: target + '?v=123#part' };
  const row = {
    req: { ...req, extension: { identity: 'video', fallback: false }, browser: { anchor: { id: 'row' } } },
  };
  await assert.rejects(client.resolve({ req: { ...row.req, extension: undefined } }), TypeError);
  await client.resolve(row);
  await client.resolve({ req: { ...req, extension: { identity: row.req.extension.identity } } });
  await client.resolve({ req: { ...req, extension: { fallback: true } } });
  assert.deepEqual(calls, [
    { method: 'GET', path: '/api/v1/extensions', data: undefined },
    { method: 'POST', path: '/api/v1/resolve', data: row },
    {
      method: 'POST',
      path: '/api/v1/resolve',
      data: { req: { ...req, extension: { identity: row.req.extension.identity } } },
    },
    { method: 'POST', path: '/api/v1/resolve', data: { req: { ...req, extension: { fallback: true } } } },
  ]);
});

test('update file previews and release independently from the resolve ID', async () => {
  const calls = [];
  const client = new Client({
    transport: async (request) => {
      calls.push(request);
      return { code: 0, data: { files: [] }, msg: '' };
    },
  });
  const input = {
    previewId: 'a/b',
    batch: { quality: 480 },
    files: [{ index: 0, overrides: { audioOnly: false, subs: [] } }],
  };
  assert.deepEqual(await client.updateResolveOptions(input), { files: [] });
  await client.releasePreview(input.previewId);
  assert.deepEqual(calls, [
    { method: 'POST', path: '/api/v1/resolve/options', data: input },
    { method: 'DELETE', path: '/api/v1/resolve/preview/a%2Fb', data: undefined },
  ]);
});

test('opt in on resolve, browse one page, then walk checked folders at download time', async () => {
  const calls = [];
  const request = { req: { url: 'https://example.org/album' } };
  const folder = { name: 'photos', folderId: 'd1' };
  const file = { name: 'a.jpg', index: 0, path: 'photos', req: { url: 'https://example.org/a.jpg' } };
  const full = { id: 'r', res: { files: [] } };
  const root = { items: [folder], nextCursor: 'root-2' };
  const results = [
    full,
    full,
    { id: '', previewId: 'p', res: { files: null, lazyFiles: root } },
    { items: [file], nextCursor: 'child-2' },
    { items: [] },
    { items: [] },
    { files: [], nextCursor: 'selection-2' },
    { files: [file] },
    null,
  ];
  const client = new Client({
    transport: async (request) => {
      calls.push(request);
      return { code: 0, data: results.shift(), msg: '' };
    },
  });
  assert.deepEqual(await client.resolve(request, { supportsLazyFiles: false }), full);
  const options = { supportsLazyFiles: true };
  assert.deepEqual(await client.resolve(request, options), full);
  const { previewId, res } = await client.resolve(request, options);
  const { folderId } = res.lazyFiles.items[0];
  const page = await client.loadFiles({ previewId, folderId });
  assert.equal(page.items[0].index, 0);
  await client.loadFiles({ previewId, folderId, cursor: page.nextCursor });
  await client.loadFiles({ previewId, cursor: res.lazyFiles.nextCursor });
  const selection = {
    root: true,
    folders: [{ folderId, selected: false }],
    files: [{ index: 0, selected: true }],
  };
  const step = await client.loadSelection({ previewId, selection });
  assert.deepEqual(step.files, []);
  const last = await client.loadSelection({ previewId, cursor: step.nextCursor });
  assert.deepEqual(last, { files: [file] });
  await client.releasePreview(previewId);
  const base = '/api/v1/resolve';
  assert.deepEqual(
    calls.map(({ method, path, data }) => [method, path, data]),
    [
      ['POST', base, request],
      ['POST', base + '?supportsLazyFiles=true', request],
      ['POST', base + '?supportsLazyFiles=true', request],
      ['POST', base + '/files', { previewId, folderId }],
      ['POST', base + '/files', { previewId, folderId, cursor: 'child-2' }],
      ['POST', base + '/files', { previewId, cursor: 'root-2' }],
      ['POST', base + '/selection', { previewId, selection }],
      ['POST', base + '/selection', { previewId, cursor: 'selection-2' }],
      ['DELETE', base + '/preview/p', undefined],
    ],
  );
});

test('reject invalid preview shapes and preserve host errors when loading pages', async () => {
  const request = { req: { url: 'https://example.org/album' } };
  const lazyFiles = { items: [] };
  for (const data of [
    { id: '', res: { lazyFiles } },
    { id: '', previewId: 'p', res: { lazyFiles, files: [] } },
    { id: '', previewId: 'p', res: { lazyFiles: {} } },
    { id: '', res: {} },
  ]) {
    const client = new Client({ transport: async () => ({ code: 0, msg: '', data }) });
    await assert.rejects(client.resolve(request, { supportsLazyFiles: true }), ApiError);
  }
  const client = new Client({ transport: async () => ({ code: 2001, msg: 'preview expired' }) });
  await assert.rejects(client.loadFiles({ previewId: 'p' }), (e) => e instanceof ApiError && e.code === 2001);
  await assert.rejects(client.loadSelection({ previewId: 'p', cursor: 's' }), /preview expired/);
});
