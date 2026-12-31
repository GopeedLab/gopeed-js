import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export async function verifyOptions(createTestHost, binaryPath) {
  const host = await createTestHost({
    extensionDir: fileURLToPath(new URL('./options/', import.meta.url)),
    binaryPath,
    webview: false,
  });
  try {
    await assert.rejects(host.resolve('https://unmatched.invalid/'), /no extension returned/);
    const result = await host.resolve('https://options.invalid/file');
    assert.equal(result.res.files[0].name, 'a.txt');
    const invalid = await result.updateOptions({
      batch: {},
      files: [{ index: 0, overrides: { prefix: 'invalid' } }],
    });
    assert.ok(invalid.files[0].error);
    await assert.rejects(result.download(), /Invalid file options/);
    assert.deepEqual(await host.client.getTasks(), []);

    const batch = { prefix: true };
    assert.equal(result.res.files[0].thumbnail, 'https://images.invalid/cover.png');
    const edit = result.updateOptions({ batch, files: [{ index: 0, overrides: {} }] });
    await assert.rejects(result.updateOptions({ batch, files: [] }), /Await updateOptions/);
    const edited = await edit;
    assert.equal(result.res.files[0].thumbnail, undefined);
    assert.equal(edited.files[0].name, 'new-a.txt');
    assert.equal(result.res.files[0].name, 'new-a.txt');
    const { files, taskIds } = await result.download();
    assert.equal(files[0].relativePath, 'album/new-a.txt');
    assert.equal(await readFile(files[0].path, 'utf8'), 'a.txt');
    const task = await host.client.getTask(taskIds[0]);
    assert.equal(task.meta.req.extension.options.prefix, true);

    const single = await host.resolve('https://options.invalid/static');
    const staticReceipt = await single.download();
    const staticTask = await host.client.getTask(staticReceipt.taskIds[0]);
    assert.deepEqual(staticTask.meta.req.extension.options, { prefix: true, track: 0 });

    const other = await host.resolve('https://options.invalid/replace');
    const replaced = await other.updateOptions({ batch, files: [] });
    assert.equal(replaced.res.files[0].name, 'replacement.txt');
    assert.equal(other.res.files[0].name, 'replacement.txt');
    const saved = await other.download();
    const replacement = await host.client.getTask(saved.taskIds[0]);
    assert.deepEqual(replacement.meta.req.extension.options, { captions: false });
    assert.equal(saved.files[0].relativePath, 'replacement.txt');
    assert.equal(await readFile(saved.files[0].path, 'utf8'), 'replacement.txt');
  } finally {
    await host.dispose();
  }
  console.log('Verified option errors, edited file requests and resource replacement');
}
