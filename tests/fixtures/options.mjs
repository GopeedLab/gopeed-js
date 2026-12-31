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
    const edited = await result.updateOptions({ batch, files: [{ index: 0, overrides: {} }] });
    assert.equal(edited.files[0].name, 'new-a.txt');
    assert.equal(result.res.files[0].name, 'new-a.txt');
    const { files, taskIds } = await result.download();
    assert.equal(files[0].relativePath, 'album/new-a.txt');
    assert.equal(await readFile(files[0].path, 'utf8'), 'a.txt');
    const task = await host.client.getTask(taskIds[0]);
    assert.equal(task.meta.req.extension.options.prefix, true);

    const other = await host.resolve('https://options.invalid/replace');
    const replaced = await other.updateOptions({ batch, files: [] });
    assert.equal(replaced.res.files[0].name, 'replacement.txt');
    assert.equal(other.res.files[0].name, 'replacement.txt');
    const saved = await other.download();
    assert.equal(saved.files[0].relativePath, 'replacement.txt');
    assert.equal(await readFile(saved.files[0].path, 'utf8'), 'replacement.txt');
  } finally {
    await host.dispose();
  }
  console.log('Verified option errors, edited file requests and resource replacement');
}
