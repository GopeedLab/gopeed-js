import { stat } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { Client } from '@gopeed/rest';
import type { FileInfo, ResolveResult, Task, TreeSelection } from '@gopeed/types';
import type { DownloadReceipt } from './index';

export async function downloadResource(
  client: Client,
  { id, previewId, res }: ResolveResult,
  output: string,
  selection: TreeSelection | undefined,
  deadline: AbortSignal,
) {
  let ids: string[];
  if (id) {
    ids = [await client.createTask({ rid: id, opts: { path: output, skipAutoCategorize: true } })];
  } else {
    const files: Partial<FileInfo>[] = [];
    if (res.lazyFiles) {
      if (!previewId) throw new Error('Missing lazy preview ID');
      let step = await client.loadSelection({ previewId, selection: selection ?? { root: true } });
      for (;;) {
        deadline.throwIfAborted();
        files.push(...step.files);
        if (!step.nextCursor) break;
        step = await client.loadSelection({ previewId, cursor: step.nextCursor });
      }
    } else {
      files.push(...res.files);
    }
    ids = await createTasks(client, res.name, files, output);
  }
  return waitForFiles(client, ids, output, deadline);
}

async function createTasks(
  client: Client,
  name: string | undefined,
  files: Partial<FileInfo>[],
  output: string,
) {
  if (!files.length) throw new Error('No files selected');
  const reqs = files.map((file) => {
    if (!file.req || !file.name || /[/\\]/.test(file.name) || file.name === '.' || file.name === '..')
      throw new Error('Invalid resolved file');
    const path = resolve(output, name || '.', file.path || '.');
    within(output, resolve(path, file.name));
    return { req: file.req, opts: { path, name: file.name, skipAutoCategorize: true } };
  });
  const { taskIds } = await client.createTaskBatch({ reqs });
  if (taskIds.length !== reqs.length)
    throw new Error(`Created ${taskIds.length} of ${reqs.length} download tasks`);
  return taskIds;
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
    for (const task of await client.getTasks([...pending])) {
      if (task.status === 'error') throw new Error(task.error?.detail || `Download failed: ${task.name}`);
      if (task.status === 'done') {
        pending.delete(task.id);
        done.set(task.id, task);
      }
    }
    if (pending.size) await delay(75);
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
