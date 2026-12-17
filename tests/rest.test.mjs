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
  const preferences = { settings: { subs: ['zh', 'en'], tracks: [0, 2], empty: [] } };
  await client.getExtensions();
  await client.matchBrowserAnchors({ url: 'https://example.org/watch?p=1' });
  await client.updateExtensionSettings('example', preferences);
  await client.releaseResolve('r');
  await client.getTaskStatus('1');
  await client.triggerProtocolJob('bt', 'refresh');
  await client.getMirrorCandidates('github', { url: 'url' });
  await client.testWebhook({ url: 'callback' });
  await client.deleteTasks([], [], [], true);
  await assert.rejects(client.getTask('missing'), (e) => e instanceof ApiError && e.code === 2001);
  assert.deepEqual(received, [
    ['POST', '/api/v1/tasks/batch', body],
    ['GET', '/api/v1/extensions', null],
    ['POST', '/api/v1/extensions/anchors/match', { url: 'https://example.org/watch' }],
    ['PUT', '/api/v1/extensions/example/settings', preferences],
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
  assert.equal(operations.length, 32);
  assert.deepEqual(spec.paths['/api/v1/extensions/anchors/match'].post.tags, ['Extensions']);
  const schemas = spec.components.schemas;
  assert.deepEqual(schemas.MatchBrowserAnchors.required, ['url']);
  assert.deepEqual(Object.keys(schemas.MatchBrowserAnchors.properties), ['url']);
  assert.deepEqual(Object.keys(schemas.MatchedAnchor.properties).toSorted(), ['anchor', 'identity', 'title']);
  assert.equal(schemas.MatchedAnchor.properties.anchor.$ref, '#/components/schemas/AnchorButton');
  assert.equal(schemas.AnchorButton.properties.urls, undefined);
  assert.equal(schemas.AnchorButton.properties.tooltip.type, 'string');
  assert.equal(schemas.BrowserAnchor.properties.tooltip.type, 'string');
  assert.equal(schemas.AnchorButton.properties.showIcon.type, 'boolean');
  assert.equal(schemas.BrowserAnchor.properties.showIcon.type, 'boolean');
  assert.equal(schemas.AnchorButton.properties.style.type, 'string');
  assert.equal(schemas.BrowserAnchor.properties.style.type, 'string');
  assert.equal(schemas.AnchorButton.properties.excludeUrls, undefined);
  assert.equal(schemas.ExtensionScript.properties.anchors, undefined);
  assert.equal(schemas.Extension.properties.browser.$ref, '#/components/schemas/ExtensionBrowser');
  assert.equal(schemas.ExtensionBrowser.properties.anchors.items.$ref, '#/components/schemas/BrowserAnchor');
  assert.ok(schemas.BrowserAnchor.required.includes('urls'));
  assert.deepEqual(Object.keys(schemas.AnchorRef.properties), ['id']);
  assert.equal(schemas.BrowserAnchor.properties.urls.type, 'array');
  assert.ok(schemas.BrowserAnchor.required.includes('mounts'));
  assert.equal(schemas.BrowserAnchor.properties.mounts.items.$ref, '#/components/schemas/AnchorMount');
  assert.deepEqual(schemas.AnchorMount.properties.showOn.enum, ['always', 'hover']);
  assert.ok(schemas.AnchorMount.properties.placement.enum.includes('beforeend'));
  assert.equal(schemas.BrowserAnchor.properties.title.type, 'string');
  assert.equal(schemas.BrowserAnchor.properties.cookies.type, 'boolean');
  assert.ok(!schemas.BrowserAnchor.required.includes('cookies'));
  assert.deepEqual(schemas.AnchorRef.required, ['id']);
  assert.deepEqual(schemas.CreateResolve.required, ['req']);
  assert.equal(schemas.RequestExtension.properties.identity.type, 'string');
  assert.equal(schemas.CreateResolve.properties.anchor, undefined);
  assert.equal(schemas.RequestExtension.properties.fallback.type, 'boolean');
  assert.match(schemas.RequestExtension.properties.fallback.description, /Defaults to true/);
  assert.equal(schemas.Request.properties.browser.properties.anchor.$ref, '#/components/schemas/AnchorRef');
  assert.equal(
    schemas.RequestExtension.properties.options.additionalProperties.$ref,
    '#/components/schemas/DownloadValue',
  );
  assert.equal(schemas.FileInfo.properties.options.items.$ref, '#/components/schemas/DownloadSetting');
  for (const name of ['ExtensionSetting', 'DownloadSetting']) {
    assert.equal(schemas[name].properties.multiple.type, 'boolean');
  }
  assert.equal(schemas.FileInfo.properties.title, undefined);
  assert.equal(schemas.FileInfo.properties.name.type, 'string');
  assert.equal(schemas.ResolveResult.properties.previewId.type, 'string');
  for (const route of [
    'POST /api/v1/extensions/anchors/match',
    'POST /api/v1/resolve',
    'GET /api/v1/tasks/{id}/status',
    'DELETE /api/v1/resolve/{id}',
    'POST /api/v1/mirrors/{provider}/candidates',
    'POST /api/v1/webhook/test',
    'POST /api/v1/protocols/{protocol}/jobs/{name}/trigger',
  ])
    assert.ok(operations.includes(route), route);
});
