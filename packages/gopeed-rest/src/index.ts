import type {
  CompleteResolveResult,
  ConfigPatch,
  CreateResolve,
  CreateTaskBatch,
  CreateTaskBatchResult,
  CreateTaskWithRequest,
  CreateTaskWithResolveResult,
  DownloaderStoreConfig,
  Extension,
  InstallExtension,
  LoadFilesInput,
  LoadSelectionInput,
  MirrorCandidates,
  MirrorRequest,
  PatchTask,
  PreviewInput,
  PreviewOutput,
  PreviewPage,
  Protocol,
  ResolveResult,
  Result,
  SelectedPage,
  ServerInfo,
  SwitchExtension,
  Task,
  TaskRuntimeStatus,
  TaskStats,
  TaskStatus,
  TestWebhookRequest,
  UpdateCheckExtensionResp,
  UpdateExtensionSettings,
} from '@gopeed/types';

export interface ResolveOptions {
  /** Opt in only if the client handles both complete lists and lazy previews. */
  supportsLazyFiles?: boolean;
}

export interface RestRequest {
  method: string;
  path: string;
  data?: unknown;
}

export type RestTransport = (request: RestRequest) => Promise<Result<unknown>>;

export interface HttpOptions {
  host: string;
  token: string;
}

export type ClientOptions = HttpOptions | { transport: RestTransport };

class ApiError extends Error {
  readonly kind = 'api';
  code: number;
  msg: string;

  constructor(code: number, msg: string) {
    super(msg);
    this.code = code;
    this.msg = msg;
  }
}

class Client {
  private transport: RestTransport;

  constructor(options: ClientOptions = { host: 'http://127.0.0.1:9999', token: '' }) {
    this.transport = 'transport' in options ? options.transport : createHttpTransport(options);
  }

  // ========== Info ==========

  /**
   * Get server info
   * @returns
   */
  public async getInfo(): Promise<ServerInfo> {
    return this.request<ServerInfo>('GET', '/api/v1/info');
  }

  // ========== Resolve ==========

  /** Resolve normally, or specify identity to use only one extension. */
  public resolve(
    request: CreateResolve,
    options?: { supportsLazyFiles?: false },
  ): Promise<CompleteResolveResult>;
  public resolve(request: CreateResolve, options?: ResolveOptions): Promise<ResolveResult>;
  public async resolve(request: CreateResolve, options?: ResolveOptions): Promise<ResolveResult> {
    if (request.req.browser?.anchor && !request.req.extension?.identity)
      throw new TypeError('A browser anchor requires identity');
    if (!options?.supportsLazyFiles) return this.request('POST', '/api/v1/resolve', { data: request });
    const result = await this.request<ResolveResult>('POST', '/api/v1/resolve', {
      query: new URLSearchParams({ supportsLazyFiles: 'true' }),
      data: request,
    });
    const res = result?.res;
    if (res?.lazyFiles !== undefined) {
      if (!result.previewId || result.id !== '' || res.files != null || !Array.isArray(res.lazyFiles?.items))
        throw new ApiError(1000, 'Invalid lazy file preview');
    } else if (!Array.isArray(res?.files)) {
      throw new ApiError(1000, 'Missing resolved file list');
    }
    return result;
  }

  /** Read one folder page. The first root page is already in res.lazyFiles. */
  public loadFiles(input: LoadFilesInput): Promise<PreviewPage> {
    return this.request('POST', '/api/v1/resolve/files', { data: input });
  }

  /** Start a selection walk at download time or continue with its nextCursor. */
  public loadSelection(input: LoadSelectionInput): Promise<SelectedPage> {
    return this.request('POST', '/api/v1/resolve/selection', { data: input });
  }

  public updateResolveOptions(data: PreviewInput): Promise<PreviewOutput> {
    return this.request('POST', '/api/v1/resolve/options', { data });
  }

  public releasePreview(id: string): Promise<void> {
    return this.request('DELETE', '/api/v1/resolve/preview/' + encodeURIComponent(id));
  }

  public releaseResolve(id: string): Promise<void> {
    return this.request('DELETE', `/api/v1/resolve/${encodeURIComponent(id)}`);
  }

  public getTaskStatus(id: string): Promise<TaskRuntimeStatus> {
    return this.request('GET', `/api/v1/tasks/${encodeURIComponent(id)}/status`);
  }

  public triggerProtocolJob(protocol: Protocol, name: string): Promise<void> {
    return this.request(
      'POST',
      `/api/v1/protocols/${encodeURIComponent(protocol)}/jobs/${encodeURIComponent(name)}/trigger`,
    );
  }

  public getMirrorCandidates(provider: string, data: MirrorRequest): Promise<MirrorCandidates> {
    return this.request('POST', `/api/v1/mirrors/${encodeURIComponent(provider)}/candidates`, { data });
  }

  public testWebhook(data: TestWebhookRequest): Promise<void> {
    return this.request('POST', '/api/v1/webhook/test', { data });
  }

  // ========== Tasks ==========

  /**
   * Create a new download task
   * @param request - The request to create a new download task
   * @returns
   */
  public async createTask(request: CreateTaskWithResolveResult | CreateTaskWithRequest): Promise<string> {
    return this.request<string>('POST', '/api/v1/tasks', {
      data: request,
    });
  }

  /**
   * Create a batch of download tasks
   * @param request - The request to create a batch of download tasks
   * @returns
   */
  public async createTaskBatch(request: CreateTaskBatch): Promise<CreateTaskBatchResult> {
    return this.request<CreateTaskBatchResult>('POST', '/api/v1/tasks/batch', {
      data: request,
    });
  }

  /**
   * Patch an existing task (modify request or options).
   * For HTTP protocol, it can modify request info (URL, headers, etc.).
   * For BT protocol, it can modify selectFiles.
   * @param id - Task id
   * @param request - The patch request
   */
  public async patchTask(id: string, request: PatchTask): Promise<void> {
    await this.request('PATCH', `/api/v1/tasks/${id}`, {
      data: request,
    });
  }

  /**
   * Get task info
   * @param id - Task id
   * @returns
   */
  public async getTask(id: string): Promise<Task> {
    return this.request<Task>('GET', `/api/v1/tasks/${id}`);
  }

  /**
   * Get task list
   * @param id - Task id, can be multiple
   * @param status - Filter by task status, can be multiple
   * @param notStatus - Filter by excluding task status, can be multiple
   * @returns
   */
  public async getTasks(
    id: string[] = [],
    status: TaskStatus[] = [],
    notStatus: TaskStatus[] = [],
  ): Promise<Task[]> {
    return this.request<Task[]>('GET', '/api/v1/tasks', {
      query: this.parseFilterParams(id, status, notStatus),
    });
  }

  /**
   * Get task stats
   * @param id - Task id
   * @returns
   */
  public async getTaskStats(id: string): Promise<TaskStats | null> {
    return this.request<TaskStats | null>('GET', `/api/v1/tasks/${id}/stats`);
  }

  /**
   * Pause a task
   * @param id - Task id
   */
  public async pauseTask(id: string): Promise<void> {
    await this.request('PUT', `/api/v1/tasks/${id}/pause`);
  }

  /**
   * Pause a batch of tasks
   * @param id - Task id, can be multiple
   * @param status - Filter by task status, can be multiple
   * @param notStatus - Filter by excluding task status, can be multiple
   */
  public async pauseTasks(
    id: string[] = [],
    status: TaskStatus[] = [],
    notStatus: TaskStatus[] = [],
  ): Promise<void> {
    await this.request('PUT', '/api/v1/tasks/pause', {
      query: this.parseFilterParams(id, status, notStatus),
    });
  }

  /**
   * Continue a task
   * @param id - Task id
   */
  public async continueTask(id: string): Promise<void> {
    await this.request('PUT', `/api/v1/tasks/${id}/continue`);
  }

  /**
   * Continue a batch of tasks
   * @param id - Task id, can be multiple
   * @param status - Filter by task status, can be multiple
   * @param notStatus - Filter by excluding task status, can be multiple
   */
  public async continueTasks(
    id: string[] = [],
    status: TaskStatus[] = [],
    notStatus: TaskStatus[] = [],
  ): Promise<void> {
    await this.request('PUT', '/api/v1/tasks/continue', {
      query: this.parseFilterParams(id, status, notStatus),
    });
  }

  /** Stop seeding a completed task. Its files, counters and done state are preserved. */
  public finishTask(id: string): Promise<void> {
    return this.request('PUT', `/api/v1/tasks/${encodeURIComponent(id)}/finish`);
  }

  /**
   * Delete a task
   * @param id - Task id
   * @param force - Delete files
   */
  public async deleteTask(id: string, force = false): Promise<void> {
    await this.request('DELETE', `/api/v1/tasks/${id}?force=${force}`);
  }

  /**
   * Delete a batch of tasks
   * @param id - Task id, can be multiple
   * @param status - Filter by task status, can be multiple
   * @param notStatus - Filter by excluding task status, can be multiple
   * @param force - Delete files
   */
  public async deleteTasks(
    id: string[] = [],
    status: TaskStatus[] = [],
    notStatus: TaskStatus[] = [],
    force = false,
  ): Promise<void> {
    const params = this.parseFilterParams(id, status, notStatus);
    params.append('force', force.toString());
    await this.request('DELETE', '/api/v1/tasks', {
      query: params,
    });
  }

  // ========== Config ==========

  /**
   * Get downloader configuration
   * @returns
   */
  public async getConfig(): Promise<DownloaderStoreConfig> {
    return this.request<DownloaderStoreConfig>('GET', '/api/v1/config');
  }

  /**
   * Update downloader configuration
   * @param config - The new configuration
   */
  public async putConfig(config: DownloaderStoreConfig): Promise<void> {
    await this.request('PUT', '/api/v1/config', {
      data: config,
    });
  }

  /** Merge changed fields into the latest configuration, replacing supplied arrays in full. */
  public patchConfig(patch: ConfigPatch): Promise<void> {
    return this.request('PATCH', '/api/v1/config', { data: patch });
  }

  // ========== Extensions ==========

  /**
   * Install an extension from a Git URL or a local folder (dev mode)
   * @param request - Install request containing URL and optional devMode flag
   * @returns The identity of the installed extension
   */
  public async installExtension(request: InstallExtension): Promise<string> {
    return this.request<string>('POST', '/api/v1/extensions', {
      data: request,
    });
  }

  /**
   * Get all installed extensions
   * @returns
   */
  public async getExtensions(): Promise<Extension[]> {
    return this.request<Extension[]>('GET', '/api/v1/extensions');
  }

  /**
   * Get a single extension by identity
   * @param identity - Extension identity (e.g. "author@name")
   * @returns
   */
  public async getExtension(identity: string): Promise<Extension> {
    return this.request<Extension>('GET', `/api/v1/extensions/${encodeURIComponent(identity)}`);
  }

  /**
   * Update settings of an extension
   * @param identity - Extension identity
   * @param settings - Changed keys only. Resending the password mask preserves the current value.
   */
  public async updateExtensionSettings(identity: string, settings: UpdateExtensionSettings): Promise<void> {
    await this.request('PUT', `/api/v1/extensions/${encodeURIComponent(identity)}/settings`, {
      data: settings,
    });
  }

  /**
   * Enable or disable an extension
   * @param identity - Extension identity
   * @param status - true to enable, false to disable
   */
  public async switchExtension(identity: string, status: boolean): Promise<void> {
    const req: SwitchExtension = { status };
    await this.request('PUT', `/api/v1/extensions/${encodeURIComponent(identity)}/switch`, {
      data: req,
    });
  }

  /**
   * Delete an extension
   * @param identity - Extension identity
   */
  public async deleteExtension(identity: string): Promise<void> {
    await this.request('DELETE', `/api/v1/extensions/${encodeURIComponent(identity)}`);
  }

  /**
   * Check if a new version is available for an extension
   * @param identity - Extension identity
   * @returns Update check result containing newVersion (empty string if up-to-date)
   */
  public async updateCheckExtension(identity: string): Promise<UpdateCheckExtensionResp> {
    return this.request<UpdateCheckExtensionResp>(
      'GET',
      `/api/v1/extensions/${encodeURIComponent(identity)}/update`,
    );
  }

  /**
   * Upgrade an extension to the latest version
   * @param identity - Extension identity
   */
  public async updateExtension(identity: string): Promise<void> {
    await this.request('POST', `/api/v1/extensions/${encodeURIComponent(identity)}/update`);
  }

  // ========== Private ==========

  /** Call any core API endpoint, including routes without a named SDK method. */
  public async request<T>(
    method: string,
    path: string,
    { query, data }: { query?: URLSearchParams; data?: unknown } = {},
  ): Promise<T> {
    const search = query?.toString();
    if (search) path += (path.includes('?') ? '&' : '?') + search;
    const result = await this.transport({ method, path, data });
    if (result.code !== 0) throw new ApiError(result.code, result.msg);
    return result.data as T;
  }

  private parseFilterParams(
    id: string[] = [],
    status: TaskStatus[] = [],
    notStatus: TaskStatus[] = [],
  ): URLSearchParams {
    const params = new URLSearchParams();
    if (id.length > 0) {
      for (const taskId of id) {
        params.append('id', taskId);
      }
    }
    if (status.length > 0) {
      for (const taskStatus of status) {
        params.append('status', taskStatus.toString());
      }
    }
    if (notStatus.length > 0) {
      for (const taskStatus of notStatus) {
        params.append('notStatus', taskStatus.toString());
      }
    }
    return params;
  }
}

export function createHttpTransport({ host, token }: HttpOptions): RestTransport {
  return async ({ method, path, data }) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['X-Api-Token'] = token;
    let response: Response;
    let body: string;
    try {
      response = await fetch(host + path, { method, headers, body: JSON.stringify(data) });
      body = await response.text();
    } catch (error) {
      throw new ApiError(1000, (error as Error).message);
    }
    let result: Result<unknown>;
    try {
      result = JSON.parse(body);
    } catch {
      throw new ApiError(1000, body || response.statusText);
    }
    if (!result || typeof result.code !== 'number' || (!response.ok && result.code === 0)) {
      throw new ApiError(1000, response.statusText || 'Invalid API response');
    }
    return result;
  };
}

export { ApiError, Client };
export default Client;
