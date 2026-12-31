import { stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { Client } from '@gopeed/rest';
import type {
  CreateTaskWithRequest,
  CreateTaskWithResolveResult,
  FileInfo,
  ResolveResult,
  Task,
  TreeSelection,
} from '@gopeed/types';
import type { DownloadReceipt } from './index';

type DownloadPlan = CreateTaskWithResolveResult | CreateTaskWithRequest[];

export async function prepareDownload(
  client: Client,
  { id, previewId, res }: ResolveResult,
  output: string,
  selection: TreeSelection | undefined,
  errors: ReadonlyMap<number, string>,
  deadline: AbortSignal,
): Promise<DownloadPlan> {
  if (id) return { rid: id, opts: { path: output, skipAutoCategorize: true } };
  const reqs: CreateTaskWithRequest[] = [];
  const add = (file: Partial<FileInfo>, index: number) => {
    if (errors.has(index)) throw new Error(`Invalid file options: ${errors.get(index)}`);
    if (!file.req || !file.name || /[/\\]/.test(file.name) || file.name === '.' || file.name === '..')
      throw new Error('Invalid resolved file');
    const path = resolve(output, res.name?.trim() ? res.name : '.', file.path || '.');
    within(output, resolve(path, file.name));
    const size = /^https?:/i.test(file.req.url) && file.size && file.size > 0 ? file.size : undefined;
    reqs.push({ req: file.req, opts: { path, name: file.name, size, skipAutoCategorize: true } });
  };
  if (res.lazyFiles) {
    if (!previewId) throw new Error('Missing lazy preview ID');
    let step = await client.loadSelection({ previewId, selection: selection ?? { root: true } });
    for (;;) {
      deadline.throwIfAborted();
      for (const file of step.files) add(file, file.index);
      if (!step.nextCursor) break;
      step = await client.loadSelection({ previewId, cursor: step.nextCursor });
    }
  } else {
    res.files.forEach(add);
  }
  if (!reqs.length) throw new Error('No files selected');
  return reqs;
}

export async function runDownload(client: Client, plan: DownloadPlan, output: string, deadline: AbortSignal) {
  const ids = Array.isArray(plan)
    ? (await client.createTaskBatch({ reqs: plan })).taskIds
    : [await client.createTask(plan)];
  try {
    if (Array.isArray(plan) && ids.length !== plan.length)
      throw new Error(`Created ${ids.length} of ${plan.length} download tasks`);
    return await waitForFiles(client, ids, output, deadline);
  } catch (error) {
    // An empty filter pauses every task. Only stop work owned by this call.
    if (ids.length) await client.pauseTasks(ids).catch(() => {});
    throw error;
  }
}

function within(output: string, path: string) {
  const rel = relative(output, path);
  if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) {
    throw new Error('Download path is outside the output directory');
  }
  return rel.split(sep).join('/');
}

async function waitForFiles(
  client: Client,
  ids: string[],
  output: string,
  deadline: AbortSignal,
): Promise<DownloadReceipt> {
  const pending = new Set(ids);
  const done = new Map<string, Task>();
  while (pending.size) {
    deadline.throwIfAborted();
    const tasks = await client.getTasks([...pending]);
    deadline.throwIfAborted();
    if (tasks.length !== pending.size) throw new Error('Download task disappeared');
    for (const task of tasks) {
      if (task.status === 'error') throw new Error(task.error?.detail || `Download failed: ${task.name}`);
      if (task.status === 'done') {
        pending.delete(task.id);
        done.set(task.id, task);
      }
    }
    if (pending.size) {
      try {
        await delay(75, undefined, { signal: deadline });
      } catch (error) {
        deadline.throwIfAborted();
        throw error;
      }
    }
  }

  // Use the finalized task metadata. Gopeed can rename a conflicting file.
  const files: DownloadReceipt['files'] = [];
  for (const id of ids) {
    const task = done.get(id);
    if (!task) throw new Error('Missing completed task');
    const { res, opts } = task.meta;
    if (!opts.path || !res.files.length) throw new Error('Missing saved file metadata');
    const indexes = opts.selectFiles?.length ? opts.selectFiles : res.files.map((_, i) => i);
    for (const i of indexes) {
      const file = res.files[i];
      const path = res.name
        ? resolve(opts.path, opts.name || res.name, file.path || '.', file.name)
        : resolve(opts.path, file.path || '.', opts.name || file.name);
      const relativePath = within(output, path);
      files.push({ path, relativePath, size: (await stat(path)).size });
    }
  }
  return { status: 'completed', taskIds: ids, files };
}
