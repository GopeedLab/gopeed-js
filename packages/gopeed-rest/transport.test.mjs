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

test('match a page path, resolve one anchor and submit only selected file requests', async () => {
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
    [{ identity, title: 'Video', anchor }],
    { id: '', res: { files: [{ name: '1.mp4', req, thumbnail }, { name: '2.mp4' }] } },
    { taskIds: ['one'] },
  ];
  const client = new Client({
    transport: async (request) => {
      calls.push(request);
      return { code: 0, data: data.shift(), msg: '' };
    },
  });
  const [script] = await client.matchBrowserAnchors({ url: url + '?p=3#video' });
  assert.equal(script.anchor.cookies, true);
  const { res } = await client.resolve({
    req: {
      url,
      extension: { identity: script.identity, fallback: false },
      browser: { anchor: { id: script.anchor.id } },
      extra: { header },
    },
  });
  assert.equal(res.files[0].thumbnail, thumbnail);
  const selected = { ...res.files[0].req, extension: { options: { quality: 360, subtitles: false } } };
  const result = await client.createTaskBatch({ reqs: [{ req: selected }] });
  assert.deepEqual(result.taskIds, ['one']);
  assert.deepEqual(calls, [
    { method: 'POST', path: '/api/v1/extensions/anchors/match', data: { url } },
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

test('match only the page and send a source link with its query to resolve', async () => {
  const calls = [];
  const client = new Client({
    transport: async (request) => {
      calls.push(request);
      return { code: 0, data: [], msg: '' };
    },
  });
  const url = 'https://example.org:8443/list/a%2Fb/';
  const target = 'https://video.example.org/watch/1';
  await client.matchBrowserAnchors({
    url: url + '?token=test',
    target: target + '?v=123#part',
    header: { Cookie: 'private' },
  });
  await assert.rejects(client.matchBrowserAnchors({ url: 'file:///tmp/test' }), TypeError);
  await assert.rejects(client.matchBrowserAnchors({ url: 'https://user:pass@example.org/watch' }), TypeError);
  const req = { url: target + '?v=123#part' };
  const row = {
    req: { ...req, extension: { identity: 'video', fallback: false }, browser: { anchor: { id: 'row' } } },
  };
  await assert.rejects(client.resolve({ req: { ...row.req, extension: undefined } }), TypeError);
  await client.resolve(row);
  await client.resolve({ req: { ...req, extension: { identity: row.req.extension.identity } } });
  await client.resolve({ req: { ...req, extension: { fallback: true } } });
  assert.deepEqual(calls, [
    { method: 'POST', path: '/api/v1/extensions/anchors/match', data: { url } },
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
