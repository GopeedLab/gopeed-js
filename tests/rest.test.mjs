import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import test from 'node:test';
import Client, { ApiError } from '../packages/gopeed-rest/dist/index.js';

test('client and published OpenAPI agree on extension, task and protocol operations', async (t) => {
  const received = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    received.push([req.method, req.url, chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null]);
    assert.equal(req.headers['x-api-token'], 'fixture');
    const data = req.url.endsWith('/batch') ? { taskIds: ['1', '2'], parentId: 'g' } : null;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify(
        req.url.endsWith('/missing') ? { code: 2001, msg: 'absent' } : { code: 0, msg: '', data },
      ),
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const client = new Client({ host: 'http://127.0.0.1:' + server.address().port, token: 'fixture' });
  const body = {
    reqs: [{ rid: 'r' }, { req: { url: 'https://example.org' }, opts: { size: 12 } }],
    group: true,
    groupName: 'album',
  };
  assert.deepEqual(await client.createTaskBatch(body), { taskIds: ['1', '2'], parentId: 'g' });
  await client.releaseResolve('r');
  await client.getTaskStatus('1');
  await client.triggerProtocolJob('bt', 'refresh');
  await client.getMirrorCandidates('github', { url: 'url' });
  await client.testWebhook({ url: 'callback' });
  await client.deleteTasks([], [], [], true);
  await assert.rejects(client.getTask('missing'), (e) => e instanceof ApiError && e.code === 2001);
  assert.deepEqual(received, [
    ['POST', '/api/v1/tasks/batch', body],
    ['DELETE', '/api/v1/resolve/r', null],
    ['GET', '/api/v1/tasks/1/status', null],
    ['POST', '/api/v1/protocols/bt/jobs/refresh/trigger', null],
    ['POST', '/api/v1/mirrors/github/candidates', { url: 'url' }],
    ['POST', '/api/v1/webhook/test', { url: 'callback' }],
    ['DELETE', '/api/v1/tasks?force=true', null],
    ['GET', '/api/v1/tasks/missing', null],
  ]);
  const spec = JSON.parse(
    await readFile(new URL('../packages/gopeed-openapi/swagger.json', import.meta.url)),
  );
  const operations = Object.entries(spec.paths).flatMap(([path, obj]) =>
    Object.keys(obj).map((method) => method.toUpperCase() + ' ' + path),
  );
  assert.equal(operations.length, 29);
  for (const route of [
    'GET /api/v1/tasks/{id}/status',
    'DELETE /api/v1/resolve/{id}',
    'POST /api/v1/mirrors/{provider}/candidates',
    'POST /api/v1/webhook/test',
    'POST /api/v1/protocols/{protocol}/jobs/{name}/trigger',
  ])
    assert.ok(operations.includes(route), route);
});
