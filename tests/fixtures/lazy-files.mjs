import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function verifyLazyFiles(createTestHost, binaryPath, workDir) {
  const host = await createTestHost({
    extensionDir: fileURLToPath(new URL('./lazy/', import.meta.url)),
    binaryPath,
    webview: false,
  });
  const { client } = host;
  const url = 'https://gallery.invalid/share';
  const outputDir = join(workDir, 'saved files');
  let temporaryFile;
  try {
    const result = await host.resolve(url);
    const another = await host.resolve(url);
    const { res } = result;
    assert.equal(res.initialLevel, 1);
    assert.deepEqual(
      res.lazyFiles.items.map((item) => item.name),
      ['photos', 'other'],
    );
    const { folderId } = res.lazyFiles.items[0];
    assert.ok(folderId);
    const [first, duplicate] = await Promise.all([
      result.loadFiles({ folderId }),
      result.loadFiles({ folderId }),
    ]);
    assert.deepEqual(duplicate, first);
    assert.equal(first.items[0].index, 0);
    assert.deepEqual(
      first.items.map((item) => item.name),
      ['a.txt', 'exclude.txt', 'trips'],
    );
    await assert.rejects(result.loadFiles({ folderId, cursor: res.lazyFiles.nextCursor }), {
      kind: 'api',
    });
    const updated = await result.updateOptions({
      batch: { prefix: true },
      files: [{ index: 0, overrides: {} }],
    });
    assert.equal(updated.files[0].name, 'new-a.txt');
    const second = await result.loadFiles({ folderId, cursor: first.nextCursor });
    assert.equal(second.items[0].name, 'new-b.txt');
    assert.ok(second.nextCursor);

    const selection = {
      folders: [{ folderId, selected: true }],
      files: [{ index: first.items[1].index, selected: false }],
    };
    const invalid = await result.updateOptions({
      batch: { prefix: true },
      files: [{ index: first.items[1].index, overrides: { prefix: 'invalid' } }],
    });
    assert.ok(invalid.files[0].error);
    await assert.rejects(result.download({ selection: {} }), /No files selected/);
    await assert.rejects(
      result.download({ selection: { folders: selection.folders } }),
      /Invalid file options/,
    );
    const start = await result.loadSelection({ selection });
    assert.deepEqual(
      start.files.map((file) => file.name),
      ['new-a.txt'],
    );
    assert.ok(start.nextCursor);
    const step = await result.loadSelection({ cursor: start.nextCursor });
    assert.ok(step.nextCursor);
    assert.deepEqual(await client.getTasks(), []);

    const { files, taskIds } = await result.download({ selection });
    assert.deepEqual(files.map((file) => file.relativePath).sort(), [
      'album/photos/new-a.txt',
      'album/photos/new-b.txt',
      'album/photos/new-c.txt',
      'album/photos/trips/new-nested.txt',
      'album/photos/trips/new-nested2.txt',
    ]);
    for (const file of files) {
      const content = basename(file.path).slice('new-'.length);
      assert.equal(await readFile(file.path, 'utf8'), content);
      assert.equal(file.size, Buffer.byteLength(content));
    }
    temporaryFile = files[0].path;
    assert.equal(taskIds.length, files.length);
    assert.equal((await client.getTasks(taskIds)).length, files.length);
    await assert.rejects(result.loadFiles({ folderId }), /consumed/);
    await assert.rejects(result.download(), /consumed/);

    const root = await another.loadFiles({
      cursor: another.res.lazyFiles.nextCursor,
    });
    const invalidRoot = await another.updateOptions({
      batch: {},
      files: [{ index: root.items[0].index, overrides: { prefix: 'invalid' } }],
    });
    assert.ok(invalidRoot.files[0].error);
    const recovered = await another.updateOptions({ batch: { prefix: false }, files: [] });
    assert.equal(recovered.files[0].name, 'root.txt');
    const selected = { files: [{ index: root.items[0].index, selected: true }] };
    await another.download({ selection: selected, outputDir });
    const complete = await host.resolve('https://gallery.invalid/whole');
    const all = await complete.download({ outputDir });
    assert.equal(all.files.length, 1);
    assert.notEqual(all.files[0].relativePath, 'album/root.txt');
    assert.equal(await readFile(all.files[0].path, 'utf8'), 'duplicate');
  } finally {
    await host.dispose();
  }
  await assert.rejects(access(temporaryFile), { code: 'ENOENT' });
  assert.equal(await readFile(join(outputDir, 'album/root.txt'), 'utf8'), 'root.txt');
  console.log('Verified lazy pages, file options, selection and saved Blob files');
}
