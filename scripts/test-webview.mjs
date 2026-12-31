import { resolve } from 'node:path';
import { createTestHost } from '../packages/testing/dist/index.js';
import { verifyWebviewProxy } from '../tests/fixtures/webview-proxy.mjs';

await verifyWebviewProxy(createTestHost, resolve(process.argv[2]));
