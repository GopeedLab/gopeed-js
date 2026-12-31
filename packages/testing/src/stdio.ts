import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { RestRequest, RestTransport } from '@gopeed/rest';

export function startStdio(
  binary: string,
  args: string[],
  temp: string,
  timeoutMs: number,
  signal?: AbortSignal,
) {
  const child = spawn(binary, ['host', ...args], {
    env: { ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp },
    windowsHide: true,
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
  let diagnostic = '';
  let failure: unknown;
  let timer: NodeJS.Timeout | undefined;
  child.stderr.setEncoding('utf8').on('data', (text) => {
    diagnostic = (diagnostic + text).slice(-8192);
  });
  const abort = () => stop(signal?.reason);
  signal?.addEventListener('abort', abort, { once: true });
  const closed = new Promise<void>((resolve) => {
    child.once('error', (error) => {
      failure ??= error;
    });
    // A startup failure can close stdin before Node observes the exit code.
    child.stdin.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EPIPE') stop(error);
    });
    child.once('close', (code, exitSignal) => {
      signal?.removeEventListener('abort', abort);
      clearTimeout(timer);
      failure ??= new Error(`Gopeed host exited (${exitSignal ?? code})\n${diagnostic.trimEnd()}`);
      resolve();
    });
  });
  function stop(reason: unknown) {
    if (failure != null) return;
    failure = reason ?? new Error('Host stopped');
    child.stdin.end();
    // A script stuck in an event handler may not return to read EOF.
    timer = setTimeout(() => child.kill('SIGKILL'), 500);
    timer.unref();
  }
  async function exchange(request: RestRequest) {
    if (failure != null) throw failure;
    // An interrupted reply must never be consumed by the next request.
    const deadline = setTimeout(
      () => stop(new DOMException('Gopeed request timed out', 'TimeoutError')),
      timeoutMs,
    );
    try {
      child.stdin.write(JSON.stringify(request) + '\n');
      const { done, value } = await lines.next();
      if (done) await closed;
      if (failure != null) throw failure;
      try {
        const reply = JSON.parse(value);
        if (typeof reply?.code !== 'number') throw new Error('Missing API response code');
        return reply;
      } catch (cause) {
        const error = new Error('Invalid Gopeed host response', { cause });
        stop(error);
        throw error;
      }
    } finally {
      clearTimeout(deadline);
    }
  }

  // JSON lines have no request IDs. Keep only one request in flight, even for Promise.all.
  let tail: Promise<unknown> = Promise.resolve();
  const transport: RestTransport = (request) => {
    const job = tail.then(() => exchange(request));
    tail = job.catch(() => {});
    return job;
  };
  return {
    transport,
    async dispose() {
      stop(new Error('Test host disposed'));
      await closed;
      await tail;
    },
  };
}
