import '../index';
import type { DownloadSetting, Request, Resource } from '@gopeed/types';
import type { FileEntry, FilePage, FolderEntry, LoadFiles, ResolveResource } from '../index';

const req: Request = { url: 'https://example.org/a.jpg' };
const folder: FolderEntry = { name: 'photos', folderId: 'p' };
const quality: DownloadSetting = { name: 'hd', type: 'boolean', title: 'HD', value: false };
const photo: FileEntry = {
  name: 'a.jpg',
  req,
  options: [quality],
  onOptionsChange({ file, options }) {
    return { name: options.hd ? 'a-hd.jpg' : file.name };
  },
};

gopeed.events.onResolve((ctx) => {
  ctx.res = {
    name: 'album',
    initialLevel: 2,
    options: [quality],
    async loadFiles({ folderId, cursor }) {
      if (folderId === undefined) return { items: [folder] };
      if (!cursor) return { items: [], nextCursor: 'next' };
      return { items: [photo] };
    },
  };
});

const loadFiles: LoadFiles = async ({ cursor }) => ({ items: cursor ? [] : [photo] });
export const flat: ResolveResource = { loadFiles };
export const tree: ResolveResource = {
  async loadFiles({ folderId }) {
    return { items: folderId ? [photo] : [folder] };
  },
};
declare const resource: Resource;
export const full: ResolveResource = {
  size: 0,
  range: false,
  initialLevel: 1,
  files: resource.files,
  onOptionsChange: ({ res }) => ({ files: res.files }),
};

// @ts-expect-error Only the root carries a loader.
export const nested: FolderEntry = { ...folder, loadFiles };
// @ts-expect-error A folder needs a reference.
export const empty: FilePage = { items: [{ name: 'missing' }] };
// @ts-expect-error A folder cannot carry a file request.
export const mixed: FilePage = { items: [{ ...folder, req }] };
// @ts-expect-error The host builds paths.
export const path: FileEntry = { ...photo, path: 'photos' };
// @ts-expect-error Initial depth belongs to the root.
export const level: FolderEntry = { ...folder, initialLevel: 3 };
// @ts-expect-error Return a page, not a bare array.
export const array: LoadFiles = async () => [photo];
// @ts-expect-error Only the host produces lazyFiles.
export const wire: ResolveResource = { loadFiles, lazyFiles: { items: [] } };
// @ts-expect-error The runtime ignores this callback on lazy resources.
export const replace: ResolveResource = { loadFiles, onOptionsChange: () => ({ files: [] }) };
// @ts-expect-error Only one source can be used.
export const both: ResolveResource = { ...resource, loadFiles };
// @ts-expect-error A handled request needs files or a loader.
export const neither: ResolveResource = { name: 'src', size: 0, range: false };
