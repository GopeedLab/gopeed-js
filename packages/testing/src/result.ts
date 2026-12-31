import { mkdir, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Client } from '@gopeed/rest';
import type {
  ContinueSelection,
  LoadFilesInput,
  PreviewInput,
  PreviewOutput,
  PreviewPage,
  ResolveResult,
  SelectedPage,
  StartSelection,
} from '@gopeed/types';
import { downloadResource } from './download';
import type { DownloadOptions, DownloadReceipt } from './index';

export interface TestResult {
  /** Current complete resource or the lazy root page. */
  readonly res: ResolveResult['res'];
  loadFiles(input?: Omit<LoadFilesInput, 'previewId'>): Promise<PreviewPage>;
  loadSelection(
    input: Omit<StartSelection, 'previewId'> | Omit<ContinueSelection, 'previewId'>,
  ): Promise<SelectedPage>;
  updateOptions(input: Omit<PreviewInput, 'previewId'>): Promise<PreviewOutput>;
  /** Consume this result and wait for the selected files to be saved. */
  download(options?: DownloadOptions): Promise<DownloadReceipt>;
}

export function bindResult(
  client: Client,
  result: ResolveResult,
  temp: string,
  timeout: number,
  checkActive: () => void,
): TestResult {
  const { id, previewId } = result;
  const errors = new Map<number, string>();
  let consumed = false;
  let editing = false;

  function checkResult() {
    checkActive();
    if (consumed) throw new Error('Resolve result already consumed');
    if (editing) throw new Error('Await updateOptions before using this result');
  }

  function lazyPreview() {
    checkResult();
    if (!result.res.lazyFiles || !previewId) throw new Error('Expected a lazy resolve result');
    return previewId;
  }

  return {
    get res() {
      return result.res;
    },
    async loadFiles(input = {}) {
      return client.loadFiles({ ...input, previewId: lazyPreview() });
    },
    async loadSelection(input) {
      return client.loadSelection({ ...input, previewId: lazyPreview() });
    },
    async updateOptions(input) {
      checkResult();
      if (!previewId) throw new Error('This result has no dynamic options');
      editing = true;
      try {
        const update = await client.updateResolveOptions({ ...input, previewId });
        if (update.res) {
          // A global option can replace the entire list and reassign indexes.
          result.res = update.res;
          errors.clear();
        }
        for (const row of update.files) {
          if (row.error) errors.set(row.index, row.error);
          else errors.delete(row.index);
        }
        if (result.res.lazyFiles) {
          // The kernel owns lazy file requests, including updates to unread pages.
          if (!errors.size) result.res.lazyFiles = await client.loadFiles({ previewId });
        } else {
          const res = result.res;
          for (const row of update.files) {
            if (row.error) continue;
            const file = res.files[row.index];
            res.size += row.size - file.size;
            file.name = row.name;
            file.size = row.size;
            file.sizeEstimated = row.sizeEstimated;
            file.thumbnail = row.thumbnail ?? file.thumbnail;
            file.options = row.options;
            if (file.req) {
              const options = Object.fromEntries(
                (row.options ?? []).flatMap(({ name, value }) => (value == null ? [] : [[name, value]])),
              );
              file.req.extension = { ...file.req.extension, options };
            }
          }
        }
        return update;
      } finally {
        editing = false;
      }
    },
    async download({ selection, outputDir } = {}) {
      checkResult();
      if (selection && !result.res.lazyFiles)
        throw new Error('A tree selection requires a lazy resolve result');
      if (errors.size) throw new Error('Invalid file options: ' + [...errors.values()].join(', '));
      consumed = true;
      try {
        const output = outputDir ? resolve(outputDir) : await mkdtemp(join(temp, 'download-'));
        if (outputDir) await mkdir(output, { recursive: true });
        return await downloadResource(client, result, output, selection, AbortSignal.timeout(timeout));
      } finally {
        if (previewId) await client.releasePreview(previewId);
        if (id) await client.releaseResolve(id);
      }
    },
  };
}
