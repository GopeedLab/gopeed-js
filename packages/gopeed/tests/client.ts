import type {
  ConfigPatch,
  CreateResolve,
  DownloadSetting,
  ExtensionSetting,
  LoadSelectionInput,
  PreviewFile,
  ResolveResult,
} from '@gopeed/types';
import type Client from '../../gopeed-rest/src/index';

export async function browse(client: Client, input: CreateResolve) {
  const complete = await client.resolve(input);
  complete.res.files.map((file) => file.name);
  const result = await client.resolve(input, { supportsLazyFiles: true });
  const { previewId, res } = result;
  if (!res.lazyFiles) return res.files;
  if (!previewId) throw new Error('Missing preview');
  for (const item of res.lazyFiles.items) {
    if (item.folderId !== undefined) await client.loadFiles({ previewId, folderId: item.folderId });
    else item.req.url.toString();
  }
  const page = await client.loadSelection({ previewId, selection: { root: true } });
  if (page.nextCursor) await client.loadSelection({ previewId, cursor: page.nextCursor });
  await client.releasePreview(previewId);
  return page.files;
}

// @ts-expect-error The capability flag is a query parameter.
export const wrongBody: CreateResolve = { req: { url: 'https://example.org' }, supportsLazyFiles: true };
// @ts-expect-error Lazy results require a preview id.
export const missing: ResolveResult = { id: '', res: { lazyFiles: { items: [] } } };
// @ts-expect-error A lazy resource cannot contain a second complete file list.
export const mixed: ResolveResult = { id: '', previewId: 'p', res: { lazyFiles: { items: [] }, files: [] } };
// @ts-expect-error Every selected file has a preview-wide index.
export const unindexed: PreviewFile = { name: 'a', req: { url: 'https://example.org' } };
// @ts-expect-error A walk must start with selection or continue with a cursor.
export const neither: LoadSelectionInput = { previewId: 'p' };
// @ts-expect-error A continuation cannot change the current selection.
export const both: LoadSelectionInput = { previewId: 'p', selection: { root: true }, cursor: 's1' };

export const patch: ConfigPatch = {
  proxy: { host: null },
  archive: { deleteAfterExtract: false },
  api: { mcpEnable: false },
  protocolConfig: { bt: { listenPort: 6881 } },
  extra: { nested: { obsolete: null } },
  httpHeaderRules: [{ pattern: '*.example.org', headers: { Referer: 'https://example.org/' } }],
};
export async function manage(client: Client, id: string) {
  await client.patchConfig(patch);
  const task = await client.getTask(id);
  if (task.status === 'done' && task.uploading) await client.finishTask(id);
  return task.error?.detail;
}
// @ts-expect-error Only nested null is allowed.
export const deleted: ConfigPatch = { api: null };
// @ts-expect-error Each protocol patch is an object.
export const protocol: ConfigPatch = { protocolConfig: { bt: null } };
// @ts-expect-error Array items are replaced in full.
export const headers: ConfigPatch = { httpHeaderRules: [{ pattern: 'example.org' }] };

export const password: ExtensionSetting = { type: 'password', name: 'key', title: 'Access key' };
// @ts-expect-error Passwords belong to persistent settings.
export const field: DownloadSetting = password;
// @ts-expect-error A password cannot be a multi-select.
export const multi: ExtensionSetting = { ...password, multiple: true };
