import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve as absolute, join } from 'node:path';
import type { CompleteResolveResult, SettingValue } from '@gopeed/types';
import metadata from '../package.json';
import { startWebviewRpc } from '../webview/server.cjs';
import { latestVersion, releaseBinary } from './binary';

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
}
export interface RunOptions {
  proxy?: string;
  webview?: WebviewRpcOptions | false;
  timeoutMs?: number;
  signal?: AbortSignal;
}
export interface RequestOptions extends RunOptions {
  labels?: Record<string, string>;
  settings?: Record<string, SettingValue>;
}
export interface DownloadOptions extends RequestOptions {
  outputDir?: string;
}
export interface DownloadReceipt {
  status: 'completed';
  files: { path: string; relativePath?: string; size: number }[];
}
export interface TestHost {
  readonly version: string | undefined;
  resolve(url: string, options?: RequestOptions): Promise<CompleteResolveResult>;
  download(url: string, options?: DownloadOptions): Promise<DownloadReceipt>;
  eval<T = unknown>(code: string, options?: RunOptions): Promise<T>;
  evalFile<T = unknown>(path: string, options?: RunOptions): Promise<T>;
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
  const temp = await mkdtemp(join(tmpdir(), 'gopeed-testing-'));
  const shutdown = new AbortController();
  const active = new Set<Promise<unknown>>();
  let service: Awaited<ReturnType<typeof startWebviewRpc>> | undefined;
  try {
    if (options.webview === undefined) service = await startWebviewRpc();
  } catch (error) {
    await rm(temp, { recursive: true, force: true });
    throw error;
  }
  function commonArgs(opts: RunOptions) {
    const args = ['--format', 'json'];
    const proxy = opts.proxy ?? options.proxy;
    if (proxy) args.push('--proxy', proxy);
    return args;
  }

  async function run<T>(args: string[], opts: RunOptions): Promise<T> {
    const timeout = opts.timeoutMs ?? options.timeoutMs ?? 60_000;
    const signals = [shutdown.signal, AbortSignal.timeout(timeout)];
    if (opts.signal) signals.push(opts.signal);
    const signal = AbortSignal.any(signals);
    signal.throwIfAborted();
    const external = opts.webview ?? options.webview;
    const session = external === undefined ? service?.session() : undefined;
    const rpc = external ?? session?.rpc;
    if (rpc) {
      const flags = ['--webview-provider', 'rpc'];
      if (rpc.network) flags.push('--webview-network', rpc.network);
      if (rpc.address) flags.push('--webview-address', rpc.address);
      if (rpc.token) flags.push('--webview-token', rpc.token);
      args.splice(args.indexOf('--format') + 2, 0, ...flags);
    }
    return new Promise<T>((ok, fail) => {
      const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      const abort = () => child.kill('SIGKILL');
      signal.addEventListener('abort', abort, { once: true });
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      child.stdout.on('data', (chunk) => stdout.push(chunk));
      child.stderr.on('data', (chunk) => stderr.push(chunk));
      child.once('error', fail);
      child.once('close', (code, exitSignal) => {
        signal.removeEventListener('abort', abort);
        if (signal.aborted) {
          fail(signal.reason);
          return;
        }
        const output = Buffer.concat(stdout).toString('utf8');
        const diagnostic = Buffer.concat(stderr).toString('utf8');
        if (code !== 0 && !output.trim()) {
          const reason = exitSignal ? `was killed by ${exitSignal}` : `exited ${code}`;
          fail(new Error(`Gopeed CLI ${reason}${diagnostic ? '\n' + diagnostic.trimEnd() : ''}`));
          return;
        }
        try {
          const value = JSON.parse(output);
          if (code !== 0)
            throw new Error(`Gopeed CLI exited ${code}: ${value?.error ?? output}\n${diagnostic}`);
          ok(value);
        } catch (error) {
          fail(
            error instanceof SyntaxError
              ? new Error(`Invalid Gopeed CLI JSON (exit ${code}): ${output}\n${diagnostic}`, {
                  cause: error,
                })
              : error,
          );
        }
      });
    }).finally(() => session?.dispose());
  }
  function tracked<T>(operation: () => Promise<T>) {
    if (shutdown.signal.aborted) return Promise.reject<T>(new Error('Test host disposed'));
    const job = operation().finally(() => active.delete(job));
    active.add(job);
    return job;
  }
  function requestArgs(opts: RequestOptions) {
    const args = [...commonArgs(opts), '--extension', dir];
    for (const [flag, values] of [
      ['--label', opts.labels],
      ['--setting', opts.settings],
    ] as const) {
      for (const [key, value] of Object.entries(values ?? {})) {
        args.push(flag, `${key}=${Array.isArray(value) ? JSON.stringify(value) : value}`);
      }
    }
    return args;
  }
  return {
    version,
    resolve: (url, opts = {}) => tracked(() => run(['resolve', ...requestArgs(opts), url], opts)),
    download: (url, opts = {}) =>
      tracked(async () => {
        const output = opts.outputDir ? absolute(opts.outputDir) : await mkdtemp(join(temp, 'download-'));
        await mkdir(output, { recursive: true });
        return run<DownloadReceipt>([...requestArgs(opts), '-D', output, url], opts);
      }),
    eval: <T>(code: string, opts: RunOptions = {}) =>
      tracked(() => run<T>(['ext', 'eval', ...commonArgs(opts), '-e', code], opts)),
    evalFile: <T>(path: string, opts: RunOptions = {}) =>
      tracked(() => run<T>(['ext', 'eval', ...commonArgs(opts), absolute(path)], opts)),
    async dispose() {
      shutdown.abort(new Error('Test host disposed'));
      await Promise.allSettled(active);
      await service?.dispose();
      await rm(temp, { recursive: true, force: true });
    },
  };
}
