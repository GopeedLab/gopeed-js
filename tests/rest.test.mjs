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
  await client.updateExtensionSettings('example', preferences);
  await client.releaseResolve('r');
  await client.getTaskStatus('1');
  await client.triggerProtocolJob('bt', 'refresh');
  await client.getMirrorCandidates('github', { url: 'url' });
  const patch = {
    maxRunning: 0,
    api: { mcpEnable: false },
    proxy: { host: null },
    extra: { history: [] },
    httpHeaderRules: [{ pattern: 'example.org', headers: { 'X-Example': '1' } }],
  };
  await client.patchConfig(patch);
  await client.finishTask('bt/1');
  await client.testWebhook({ url: 'callback' });
  await client.deleteTasks([], [], [], true);
  await assert.rejects(client.getTask('missing'), (e) => e instanceof ApiError && e.code === 2001);
  assert.deepEqual(received, [
    ['POST', '/api/v1/tasks/batch', body],
    ['GET', '/api/v1/extensions', null],
    ['PUT', '/api/v1/extensions/example/settings', preferences],
    ['DELETE', '/api/v1/resolve/r', null],
    ['GET', '/api/v1/tasks/1/status', null],
    ['POST', '/api/v1/protocols/bt/jobs/refresh/trigger', null],
    ['POST', '/api/v1/mirrors/github/candidates', { url: 'url' }],
    ['PATCH', '/api/v1/config', patch],
    ['PUT', '/api/v1/tasks/bt%2F1/finish', null],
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
  assert.equal(operations.length, 35);
  const schemas = spec.components.schemas;
  assert.equal(schemas.BrowserAnchor.properties.tooltip.type, 'string');
  assert.equal(schemas.BrowserAnchor.properties.showIcon.type, 'boolean');
  assert.equal(schemas.BrowserAnchor.properties.style.type, 'string');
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
  const variants = (schema) => schema.anyOf.map((variant) => variant.$ref.split('/').at(-1));
  assert.deepEqual(variants(schemas.ExtensionSetting), ['DownloadSetting', 'PasswordSetting']);
  assert.equal(schemas.DownloadSetting.properties.multiple.type, 'boolean');
  assert.deepEqual(schemas.PasswordSetting.properties.type.enum, ['password']);
  assert.ok(!schemas.DownloadSettingType.enum.includes('password'));
  assert.equal(schemas.Task.properties.error.$ref, '#/components/schemas/TaskError');
  assert.equal(schemas.ConfigPatch.properties.proxy.properties.host.nullable, true);
  assert.equal(schemas.ConfigPatch.properties.api.required, undefined);
  assert.equal(
    schemas.ConfigPatch.properties.httpHeaderRules.items.$ref,
    '#/components/schemas/HttpHeaderRule',
  );
  assert.equal(schemas.ConfigPatch.properties.protocolConfig.additionalProperties.type, 'object');
  assert.equal(schemas.FileInfo.properties.title, undefined);
  assert.equal(schemas.FileInfo.properties.name.type, 'string');
  assert.deepEqual(variants(schemas.ResolveResult), ['CompleteResolveResult', 'LazyResolveResult']);
  assert.equal(schemas.CompleteResolveResult.properties.previewId.type, 'string');
  assert.ok(schemas.LazyResolveResult.required.includes('previewId'));
  assert.ok(schemas.LazyResource.required.includes('lazyFiles'));
  assert.equal(schemas.LazyResource.properties.initialLevel.minimum, 1);
  assert.deepEqual(variants(schemas.PreviewPage.properties.items.items), ['PreviewFolder', 'PreviewFile']);
  assert.equal(schemas.PreviewFile.properties.index.minimum, 0);
  assert.ok(schemas.PreviewFile.required.includes('req'));
  assert.deepEqual(variants(schemas.LoadSelectionInput), ['StartSelection', 'ContinueSelection']);
  assert.deepEqual(schemas.StartSelection.required, ['previewId', 'selection']);
  assert.deepEqual(schemas.ContinueSelection.required, ['previewId', 'cursor']);
  assert.equal(schemas.SelectedPage.properties.files.items.$ref, '#/components/schemas/PreviewFile');
  const flag = spec.paths['/api/v1/resolve'].post.parameters.find((p) => p.name === 'supportsLazyFiles');
  assert.equal(flag.in, 'query');
  assert.equal(flag.schema.default, false);
  assert.equal(schemas.CreateResolve.properties.supportsLazyFiles, undefined);
  for (const route of [
    'POST /api/v1/resolve',
    'POST /api/v1/resolve/files',
    'POST /api/v1/resolve/selection',
    'PATCH /api/v1/config',
    'PUT /api/v1/tasks/{id}/finish',
    'GET /api/v1/tasks/{id}/status',
    'DELETE /api/v1/resolve/{id}',
    'POST /api/v1/mirrors/{provider}/candidates',
    'POST /api/v1/webhook/test',
    'POST /api/v1/protocols/{protocol}/jobs/{name}/trigger',
  ])
    assert.ok(operations.includes(route), route);
});
