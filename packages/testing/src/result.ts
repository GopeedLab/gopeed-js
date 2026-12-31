import { mkdir, mkdtemp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Client } from '@gopeed/rest';
import type {
  ContinueSelection,
  DownloadSetting,
  DownloadValue,
  FileInfo,
  LoadFilesInput,
  PreviewInput,
  PreviewOutput,
  PreviewPage,
  ResolveResult,
  SelectedPage,
  StartSelection,
} from '@gopeed/types';
import { prepareDownload, runDownload } from './download';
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

// Complete previews carry visible options separately from the download request.
// Only the initial defaults use the batch and request as fallbacks. Subsequent
// callback responses are authoritative, including fields that were cleared.
function syncOptions(file: FileInfo, defaults?: DownloadSetting[]) {
  if (!file.req || !file.options) return;
  const options: Record<string, DownloadValue> = {};
  for (const field of file.options) {
    let value = field.value;
    if (defaults) {
      value ??= file.req.extension?.options?.[field.name];
      const shared = defaults.find(
        (other) =>
          other.name === field.name && other.type === field.type && !!other.multiple === !!field.multiple,
      );
      const proposed = shared?.value;
      if (
        proposed != null &&
        (!field.options?.length ||
          [proposed].flat().every((item) => field.options?.some((choice) => choice.value === item)))
      )
        value = proposed;
      field.value = value;
    }
    if (value != null && value !== '') options[field.name] = value;
  }
  file.req.extension = { ...file.req.extension, options };
}

export function bindResult(
  client: Client,
  result: ResolveResult,
  temp: string,
  timeout: number,
  checkActive: () => void,
  signal?: AbortSignal,
): TestResult {
  const { id, previewId } = result;
  const errors = new Map<number, string>();
  if (!id && result.res.files) {
    for (const file of result.res.files) {
      if (file.options?.length) syncOptions(file, result.res.options ?? []);
    }
  }
  let state: 'ready' | 'editing' | 'preparing' | 'consumed' = 'ready';

  function checkResult() {
    checkActive();
    if (state === 'consumed') throw new Error('Resolve result already consumed');
    if (state === 'preparing') throw new Error('Download already in progress');
    if (state === 'editing') throw new Error('Await updateOptions before using this result');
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
      state = 'editing';
      try {
        // A lazy batch-only edit must also revalidate previously failed rows.
        const files =
          result.res.lazyFiles && !input.files.length && errors.size
            ? Array.from(errors.keys(), (index) => ({ index, overrides: {} }))
            : input.files;
        const update = await client.updateResolveOptions({ ...input, files, previewId });
        if (update.res) {
          // A global option can replace the entire list and reassign indexes.
          for (const file of update.res.files) syncOptions(file);
          result.res = update.res;
          errors.clear();
        }
        for (const row of update.files) {
          if (row.error) errors.set(row.index, row.error);
          else errors.delete(row.index);
        }
        if (result.res.lazyFiles) {
          // The kernel owns lazy file requests, including updates to unread pages.
          if (!result.res.lazyFiles.items.some((item) => item.index != null && errors.has(item.index))) {
            result.res.lazyFiles = await client.loadFiles({ previewId });
          }
        } else {
          const res = result.res;
          for (const row of update.files) {
            if (row.error) continue;
            const file = res.files[row.index];
            res.size += row.size - file.size;
            file.name = row.name;
            file.size = row.size;
            file.sizeEstimated = row.sizeEstimated;
            file.thumbnail = row.thumbnail;
            file.options = row.options;
            syncOptions(file);
          }
        }
        return update;
      } finally {
        state = 'ready';
      }
    },
    async download({ selection, outputDir } = {}) {
      checkResult();
      if (selection && !result.res.lazyFiles)
        throw new Error('A tree selection requires a lazy resolve result');
      state = 'preparing';
      const timer = AbortSignal.timeout(timeout);
      const deadline = signal ? AbortSignal.any([timer, signal]) : timer;
      try {
        const output = outputDir ? resolve(outputDir) : await mkdtemp(join(temp, 'download-'));
        const plan = await prepareDownload(client, result, output, selection, errors, deadline);
        if (outputDir) await mkdir(output, { recursive: true });
        deadline.throwIfAborted();
        // A rejected selection can be fixed and retried. Once submitted, a
        // transport failure may hide created tasks, so never submit twice.
        state = 'consumed';
        return await runDownload(client, plan, output, deadline);
      } finally {
        if (state === 'preparing') {
          state = 'ready';
        } else {
          // A disconnected host also releases these handles on shutdown.
          // Cleanup must not hide an earlier task failure or a saved receipt.
          await Promise.allSettled([
            previewId && client.releasePreview(previewId),
            id && client.releaseResolve(id),
          ]);
        }
      }
    },
  };
}
