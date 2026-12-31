import {
  BtReqExtra,
  DownloadSetting,
  DownloadValue,
  FileInfo,
  HttpMethod,
  HttpReqExtra,
  ReqExtra,
  Request,
  Resource,
  Task,
} from '@gopeed/types';

/** Request extra is read-only; use task.meta.req methods to modify it. */
export type ReadonlyExtra<T> = T extends object ? { readonly [K in keyof T]: ReadonlyExtra<T[K]> } : T;

/**
 * All request operations are available without a type assertion.
 * Protocol-specific operations are no-ops for other protocols.
 * Only methods are combined; extra retains its protocol data union by default.
 */
export type MutateRequest<E extends ReqExtra = ReqExtra> = Omit<
  MutateHttpRequest & MutateBtRequest,
  'extra'
> &
  Pick<MutateBaseRequest<E>, 'extra'>;

export interface MutateTask<E extends ReqExtra = ReqExtra> extends Omit<Task, 'meta'> {
  meta: Omit<Task['meta'], 'req'> & {
    readonly req: MutateRequest<E>;
  };
  /** @deprecated Use task.meta.req.setUrl(url) instead. */
  setUrl(url: string): void;
}

/** Task request operations. Read request data through task.meta.req. */
export interface MutateBaseRequest<E extends ReqExtra = ReqExtra>
  extends ReadonlyExtra<Omit<Request, 'extra'>> {
  /**
   * Replaces all request labels.
   * @example
   * ```ts
   * // Before: ctx.task.meta.req.labels = { source: 'old', tokenExpired: 'true' }
   * await ctx.task.meta.req.setLabels({ source: 'new' });
   * // After: ctx.task.meta.req.labels = { source: 'new' }
   * ```
   */
  setLabels(labels: Record<string, string>): void;
  /**
   * Adds or replaces one request label, preserving other labels.
   * @example
   * ```ts
   * // Before: ctx.task.meta.req.labels = { source: 'extension', retry: '1' }
   * await ctx.task.meta.req.putLabel('retry', '2');
   * // After: ctx.task.meta.req.labels = { source: 'extension', retry: '2' }
   * ```
   */
  putLabel(key: string, value: string): void;
  /**
   * Removes a request label. A missing key is a no-op.
   * @example
   * ```ts
   * // Before: ctx.task.meta.req.labels = { source: 'extension', retry: '2' }
   * await ctx.task.meta.req.delLabel('retry');
   * // After: ctx.task.meta.req.labels = { source: 'extension' }
   * ```
   */
  delLabel(key: string): void;

  /** Optional protocol data. Methods initialize it when needed. */
  readonly extra?: ReadonlyExtra<E> | null;
  /**
   * Replaces the task request URL.
   * @example
   * ```ts
   * // Before: ctx.task.meta.req.url = 'https://example.com/old.zip'
   * await ctx.task.meta.req.setUrl('https://example.com/new.zip');
   * // After: ctx.task.meta.req.url = 'https://example.com/new.zip'
   * ```
   */
  setUrl(url: string): void;
}

/** HTTP operations on the original task request. A type assertion does not change the protocol. */
export interface MutateHttpRequest extends MutateBaseRequest<HttpReqExtra> {
  /**
   * Sets the HTTP method, preserving the body and headers.
   * Has no effect on non-HTTP tasks.
   * @example
   * ```ts
   * const req = ctx.task.meta.req;
   * // Before: ctx.task.meta.req.extra = { method: 'GET', header: { Accept: 'application/json' } }
   * await req.setMethod('POST');
   * // After: ctx.task.meta.req.extra = { method: 'POST', header: { Accept: 'application/json' } }
   * ```
   */
  setMethod(method: HttpMethod): void;
  /**
   * Replaces the request body. An empty string clears it.
   * Has no effect on non-HTTP tasks.
   * @example
   * ```ts
   * const req = ctx.task.meta.req;
   * // Before: ctx.task.meta.req.extra = { method: 'POST', body: 'old' }
   * await req.setBody('new');
   * // After: ctx.task.meta.req.extra = { method: 'POST', body: 'new' }
   * ```
   */
  setBody(body: string): void;
  /**
   * Replaces all headers, preserving the method and body. An empty object clears headers.
   * Has no effect on non-HTTP tasks.
   * Header names are canonicalized; duplicate names ignoring case are rejected.
   * @example
   * ```ts
   * const req = ctx.task.meta.req;
   * // Before: ctx.task.meta.req.extra = { method: 'POST', header: { Referer: 'https://example.com' } }
   * await req.setHeaders({ Authorization: 'Bearer new' });
   * // After: ctx.task.meta.req.extra = { method: 'POST', header: { Authorization: 'Bearer new' } }
   * ```
   */
  setHeaders(headers: Record<string, string>): void;
  /**
   * Adds or replaces one header case-insensitively, preserving other fields.
   * Has no effect on non-HTTP tasks.
   * @example
   * ```ts
   * const req = ctx.task.meta.req;
   * // Before: ctx.task.meta.req.extra.header = { authorization: 'Bearer old', Accept: 'application/json' }
   * await req.putHeader('Authorization', 'Bearer new');
   * // After: ctx.task.meta.req.extra.header = { Authorization: 'Bearer new', Accept: 'application/json' }
   * ```
   */
  putHeader(name: string, value: string): void;
  /**
   * Removes a header case-insensitively. A missing name is a no-op.
   * Has no effect on non-HTTP tasks.
   * @example
   * ```ts
   * const req = ctx.task.meta.req;
   * // Before: ctx.task.meta.req.extra.header = { Authorization: 'Bearer token', Accept: 'application/json' }
   * await req.delHeader('authorization');
   * // After: ctx.task.meta.req.extra.header = { Accept: 'application/json' }
   * ```
   */
  delHeader(name: string): void;
}

/** BT operations on the original task request. A type assertion does not change the protocol. */
export interface MutateBtRequest extends MutateBaseRequest<BtReqExtra> {
  /**
   * Replaces the tracker list instead of appending to it.
   * Has no effect on non-BT tasks.
   * @example
   * ```ts
   * const req = ctx.task.meta.req;
   * // Before: ctx.task.meta.req.extra = { trackers: ['udp://old.example:80'] }
   * await req.setTrackers(['udp://new.example:80']);
   * // After: ctx.task.meta.req.extra = { trackers: ['udp://new.example:80'] }
   * ```
   */
  setTrackers(trackers: string[]): void;
}

export interface MutateOnErrorTask<E extends ReqExtra = ReqExtra> extends MutateTask<E> {
  /**
   * Continues the failed task.
   */
  continue(): void;
}

/** Request view injected into events that retain the legacy label methods. */
export interface LegacyRequest extends Request {
  /** @deprecated Assign request labels directly in onResolve/onDone. Use task.meta.req.setLabels in onStart/onError. */
  setLabels(labels: Record<string, string>): void;
  /** @deprecated Assign request labels directly in onResolve/onDone. Use task.meta.req.putLabel in onStart/onError. */
  putLabel(key: string, value: string): void;
  /** @deprecated Delete request labels directly in onResolve/onDone. Use task.meta.req.delLabel in onStart/onError. */
  delLabel(key: string): void;
}

/** @deprecated Use MutateTask for onStart or MutateOnErrorTask for onError. */
export type ExtensionTask = MutateOnErrorTask;

/** @deprecated Use LegacyRequest for legacy event requests or MutateRequest for task mutation. */
export type ExtensionRequest = LegacyRequest;

/** @deprecated Use MutateOnErrorTask instead. */
export type OnErrorExtensionTask = MutateOnErrorTask;

export interface OnResolveContext {
  req: LegacyRequest;
  res?: ResolveResource;
}

/** @deprecated Use the correctly spelled OnResolveContext instead. */
export type OnResovleContext = OnResolveContext;

export interface OnStartContext {
  task: MutateTask;
}

export interface OnErrorContext {
  task: MutateOnErrorTask;
  error: Error;
}

export interface OnDoneContext {
  task: Task & { meta: Task['meta'] & { req: LegacyRequest } };
}

export type EventOnResolve = (ctx: OnResolveContext) => Promise<void> | void;
export type EventOnStart = (ctx: OnStartContext) => Promise<void> | void;
export type EventOnError = (ctx: OnErrorContext) => Promise<void> | void;
export type EventOnDone = (ctx: OnDoneContext) => Promise<void> | void;

export interface Events {
  onResolve: (handler: EventOnResolve) => void;
  onStart: (handler: EventOnStart) => void;
  onError: (handler: EventOnError) => void;
  onDone: (handler: EventOnDone) => void;
}

export type OptionsChangeContext = {
  req: Request;
  file: FileInfo & { options: DownloadSetting[] };
  options: Record<string, DownloadValue | null>;
};

export type ResourceOptionsChangeContext = {
  /** Snapshot of the original resolve request. */
  req: Request;
  res: Resource;
  options: Record<string, DownloadValue | null>;
};

export type FilePreview = Partial<
  Pick<FileInfo, 'name' | 'options' | 'size' | 'sizeEstimated' | 'thumbnail'>
>;

export type ResolveFile = FileInfo & {
  onOptionsChange?: (ctx: OptionsChangeContext) => FilePreview | Promise<FilePreview>;
};

export type ResourcePreview = Partial<Omit<Resource, 'files' | 'size'>> & { files?: ResolveFile[] };

/** Gopeed calls the root loader with an empty object for the first page. */
export interface LoadFilesContext {
  /** The id returned by the extension for this directory. Omitted for the root. */
  folderId?: string;
  /** The previous nextCursor from this directory. Omitted for its first page. */
  cursor?: string;
}

interface Entry {
  /** A single path component. Gopeed constructs the relative path. */
  name: string;
  path?: never;
  initialLevel?: never;
  files?: never;
  loadFiles?: never;
}

export interface FolderEntry extends Entry {
  /** Nonempty id passed back to the root loader when this directory is read. */
  folderId: string;
  req?: never;
  options?: never;
  onOptionsChange?: never;
}

export type FileEntry = Entry &
  Omit<ResolveFile, 'path' | 'size' | 'req'> & {
    req: Request;
    size?: number;
    folderId?: never;
  };

export interface FilePage {
  /** Direct children only. A page may contain just folders, just files or both. */
  items: (FolderEntry | FileEntry)[];
  /** Omit at the end of this directory. An empty page may still have a next cursor. */
  nextCursor?: string;
}

export type LoadFiles = (ctx: LoadFilesContext) => Promise<FilePage>;

/** Supply all files or one root loader. Gopeed schedules expansion, paging and selected subtrees. */
export type ResolveResource = {
  /** Omit or leave empty to create independent tasks. */
  name?: string;
  /** Root is level zero. Lazy listings default to one visible level. */
  initialLevel?: number;
  /** Only the host produces the serialized first page. */
  lazyFiles?: never;
} & (
  | (Omit<Resource, 'name' | 'files' | 'initialLevel'> & {
      files: ResolveFile[];
      loadFiles?: never;
      /** Called once for a global edit. Return the complete new list when changing membership. */
      onOptionsChange?: (ctx: ResourceOptionsChangeContext) => ResourcePreview | Promise<ResourcePreview>;
    })
  | {
      loadFiles: LoadFiles;
      files?: never;
      /** Batch preferences also apply to files discovered later. */
      options?: DownloadSetting[];
      /** Plain JavaScript can supply both callbacks. Gopeed then ignores this resource callback. */
      onOptionsChange?: never;
    }
);
