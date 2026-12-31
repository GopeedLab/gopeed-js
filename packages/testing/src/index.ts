import { constants } from 'node:fs';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve as absolute, join } from 'node:path';
import { Client } from '@gopeed/rest';
import type { Request, SettingValue, TreeSelection } from '@gopeed/types';
import metadata from '../package.json';
import { startWebviewRpc } from '../webview/server.cjs';
import { latestVersion, releaseBinary } from './binary';
import { bindResult, type TestResult } from './result';
import { startStdio } from './stdio';

export type { TestResult } from './result';

export interface WebviewRpcOptions {
  provider?: 'rpc';
  network?: 'tcp' | 'unix';
  address?: string;
  token?: string;
}
export interface TestHostOptions {
  extensionDir: string;
  version?: string;
  binaryPath?: string;
  cacheDir?: string;
  timeoutMs?: number;
  proxy?: string;
  webview?: WebviewRpcOptions | false;
  settings?: Record<string, SettingValue>;
  signal?: AbortSignal;
}
export interface DownloadOptions {
  /** For lazy results, download the entire tree unless a selection is provided. */
  selection?: TreeSelection;
  /** Keep files in this directory after dispose. Defaults to a fresh temporary directory. */
  outputDir?: string;
}
export interface DownloadReceipt {
  status: 'completed';
  taskIds: string[];
  files: { path: string; relativePath: string; size: number }[];
}
export interface TestHost {
  readonly version: string | undefined;
  /** Standard SDK client backed by one local Gopeed process. */
  readonly client: Client;
  /** Resolve a URL or request with lazy listings enabled and protocol fallback off by default. */
  resolve(input: string | Request): Promise<TestResult>;
  dispose(): Promise<void>;
}

export async function createTestHost(options: TestHostOptions): Promise<TestHost> {
  const dir = absolute(options.extensionDir);
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  for (const script of manifest.scripts ?? []) await access(join(dir, script.entry));
  let version: string | undefined;
  let binary: string;
  if (options.binaryPath) {
    binary = absolute(options.binaryPath);
    await access(binary, constants.X_OK);
  } else {
    version =
      options.version === 'latest'
        ? await latestVersion()
        : (options.version ?? (metadata as { hostVersion?: string }).hostVersion);
    if (!version)
      throw new Error('Development package has no release pin. Pass binaryPath or an exact version.');
    binary = await releaseBinary(version, options.cacheDir);
  }
  const timeout = options.timeoutMs ?? 60_000;
  if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 2_147_483_647)
    throw new RangeError('Invalid timeoutMs');
  const temp = await mkdtemp(join(tmpdir(), 'gopeed-testing-'));
  let service: Awaited<ReturnType<typeof startWebviewRpc>> | undefined;
  try {
    if (options.webview === undefined) service = await startWebviewRpc();
  } catch (error) {
    await rm(temp, { recursive: true, force: true });
    throw error;
  }

  const pages = service?.session();
  const rpc = options.webview ?? pages?.rpc;
  const args = ['--extension', dir, '-D', join(temp, 'downloads')];
  if (options.proxy) args.push('--proxy', options.proxy);
  for (const [name, value] of Object.entries(options.settings ?? {})) {
    args.push('--setting', `${name}=${Array.isArray(value) ? JSON.stringify(value) : value}`);
  }
  if (rpc) {
    args.push('--webview-provider', 'rpc');
    if (rpc.network) args.push('--webview-network', rpc.network);
    if (rpc.address) args.push('--webview-address', rpc.address);
    if (rpc.token) args.push('--webview-token', rpc.token);
  }

  let worker: ReturnType<typeof startStdio> | undefined;
  let disposal: Promise<void> | undefined;
  function checkActive() {
    if (disposal) throw new Error('Test host disposed');
    options.signal?.throwIfAborted();
  }
  const client = new Client({
    transport: async (request) => {
      checkActive();
      worker ??= startStdio(binary, args, temp, timeout, options.signal);
      return worker.transport(request);
    },
  });

  async function cleanup() {
    try {
      await worker?.dispose();
      await pages?.dispose();
    } finally {
      await Promise.all([service?.dispose(), rm(temp, { recursive: true, force: true })]);
    }
  }

  return {
    version,
    client,
    async resolve(input) {
      const request = typeof input === 'string' ? { url: input } : input;
      const req = { ...request, extension: { fallback: false, ...request.extension } };
      const result = await client.resolve({ req }, { supportsLazyFiles: true });
      return bindResult(client, result, temp, timeout, checkActive, options.signal);
    },
    dispose: () => (disposal ??= cleanup()),
  };
}
