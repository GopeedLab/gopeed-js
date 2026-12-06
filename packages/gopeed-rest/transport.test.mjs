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
