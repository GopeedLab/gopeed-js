import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createTestHost } from '../packages/testing/dist/index.js';
import { verifyWebviewProxy } from '../tests/fixtures/webview-proxy.mjs';

const dir = await mkdtemp(join(tmpdir(), 'gopeed-webview-test-'));
try {
  await writeFile(
    join(dir, 'manifest.json'),
    JSON.stringify({
      name: 'test',
      title: 'Test',
      version: '1.0.0',
      scripts: [],
    }),
  );
  await verifyWebviewProxy(createTestHost, { extensionDir: dir, binaryPath: resolve(process.argv[2]) });
} finally {
  await rm(dir, { recursive: true, force: true });
}
