import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createTestHost } from '@gopeed/testing';
import { hostOptions } from './host-options.mjs';

test('resolves and downloads hello.txt', async (t) => {
  const host = await createTestHost(hostOptions);
  t.after(() => host.dispose());
  const url = 'https://example.com/blob';
  const result = await host.resolve(url);
  const { res } = result;
  assert.equal(res.name, 'example');
  assert.deepEqual(
    res.files.map((file) => file.name),
    ['hello.txt'],
  );
  const receipt = await result.download();
  assert.deepEqual(
    receipt.files.map((file) => file.relativePath),
    ['example/hello.txt'],
  );
  assert.equal(await readFile(receipt.files[0].path, 'utf8'), 'hello world');
});
