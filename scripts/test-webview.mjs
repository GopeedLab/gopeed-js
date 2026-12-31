import { resolve } from 'node:path';
import { createTestHost } from '../packages/testing/dist/index.js';
import { verifyDownloadLifecycle } from '../tests/fixtures/download-lifecycle.mjs';
import { verifyWebviewProxy } from '../tests/fixtures/webview-proxy.mjs';

const binary = resolve(process.argv[2]);
await verifyDownloadLifecycle(createTestHost, binary);
await verifyWebviewProxy(createTestHost, binary);
