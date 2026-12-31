export type HttpMethod =
  | 'GET'
  | 'POST'
  | 'PUT'
  | 'DELETE'
  | 'PATCH'
  | 'HEAD'
  | 'OPTIONS'
  | 'CONNECT'
  | 'TRACE';
export type HttpHeader = { [key: string]: string };

/**
 * Response code
 */
export const RespCode = {
  Ok: 0,
  Error: 1000,
  Unauthorized: 1001,
  InvalidParam: 1002,
  TaskNotFound: 2001,
} as const;

/**
 * REST API result
 */
export interface Result<T> {
  /**
   * The response code, `0` means success, other values means error.
   */
  code: number;
  /**
   * The response message, if `code` != `0`, this field will contain error message.
   */
  msg: string;
  /**
   * The response data, if `code` == `0`, this field will contain response data.
   */
  data: T;
}

/**
 * Server info
 */
export interface ServerInfo {
  /**
   * Application version
   */
  version: string;
  /**
   * Go version
   */
  runtime: string;
  /**
   * OS version
   */
  os: string;
  /**
   * CPU architecture
   */
  arch: string;
  /**
   * Is running in docker
   */
  inDocker?: boolean;
}

/**
 * Request proxy mode
 */
export type RequestProxyMode = 'follow' | 'none' | 'custom';

/**
 * Per-request proxy configuration
 */
export interface RequestProxy {
  /**
   * Proxy mode: follow global setting, none (no proxy), or custom
   */
  mode: RequestProxyMode;
  /**
   * Proxy scheme, e.g. "http", "socks5"
   */
  scheme?: string;
  /**
   * Proxy host, e.g. "127.0.0.1:1080"
   */
  host?: string;
  /**
   * Proxy username
   */
  usr?: string;
  /**
   * Proxy password
   */
  pwd?: string;
}

/**
 * HTTP request extra options
 * @example {
 *  "method": "GET",
 *  "header": {
 *    "Cookie": "xxx"
 *  }
 * }
 */
export interface HttpReqExtra {
  /**
   * HTTP request method
   */
  method?: HttpMethod;
  /**
   * HTTP request header
   */
  header?: HttpHeader;
  /**
   * HTTP request body
   */
  body?: string | undefined;
}

/**
 * Bt request extra options
 * @example {
 *  "trackers": ["udp://tracker.opentrackr.org:1337/announce"]
 * }
 */
export interface BtReqExtra {
  /**
   * Tracker url list
   */
  trackers?: string[];
}

export interface FtpReqExtra {
  tls?: 'implicit' | 'explicit' | 'none';
}
export type ReqExtra = HttpReqExtra | BtReqExtra | FtpReqExtra;

/**
 * HTTP download extra options
 * @example {
 *  "connections": 32
 * }
 */
export interface HttpOptsExtra {
  checksum?: { algorithm: 'md5' | 'sha1' | 'sha256'; expected: string };
  /**
   * Concurrent connections
   */
  connections?: number;
  /**
   * When task download complete, and it is a .torrent file, it will be auto create a new task for the torrent file.
   * null means use global config
   */
  autoTorrent?: boolean;
  /**
   * When true, deletes the .torrent file after creating BT task.
   * null means use global config
   */
  deleteTorrentAfterDownload?: boolean;
  /**
   * When task download complete, and it is an archive file, it will be auto extracted.
   * null means use global config
   */
  autoExtract?: boolean;
  /**
   * Password for extracting password-protected archives
   */
  archivePassword?: string;
  /**
   * When true, deletes the archive file after successful extraction
   */
  deleteAfterExtract?: boolean;
}

export type OptsExtra = HttpOptsExtra;

/**
 * Download request
 * @example {
 *  "url": "https://example.com/file.mp4"
 * }
 */
export interface Request {
  rawUrl?: string;
  browser?: { anchor?: AnchorRef };
  extension?: RequestExtension;
  /**
   * Request url, support http(s) and magnet and local torrent file
   */
  url: string;
  /**
   * Protocol options. A resolved file request can carry an explicit null when none are set.
   */
  extra?: ReqExtra | null;
  /**
   * Request labels
   */
  labels?: { [key: string]: string };
  /**
   * Per-request proxy configuration. If not set, uses global proxy settings
   */
  proxy?: RequestProxy;
  /**
   * Skip TLS certificate verification
   */
  skipVerifyCert?: boolean;
}

interface FileMetadata {
  /** Stable identity across resource replacements. Defaults to path + name. */
  key?: string;
  /** Show an approximate byte count. Never use it as an exact transfer length. */
  sizeEstimated?: boolean;
  /** Available choices and defaults for this file. Requires an independent req. */
  options?: DownloadSetting[];
  /** Optional HTTPS URL or base64 data URL for JPEG, PNG or WebP. No per-image or aggregate byte limit. Prefer URLs or omit covers for large lists. */
  thumbnail?: string;
  /**
   * File name
   */
  name: string;
  /**
   * File creation time
   */
  ctime?: string;
}

/**
 * File info
 * @example {
 *  "name": "file.mp4",
 *  "path": "",
 *  "size": 1024
 * }
 */
export interface FileInfo extends FileMetadata {
  /**
   * File path, relative to the resource, e.g. "path/to"
   */
  path: string;
  /**
   * File size(byte)
   */
  size: number;
  /**
   * Specify the request for this file
   */
  req?: Request;
}

/**
 * Resource info resolved from a request, can contain multiple files
 */
export interface Resource {
  /** Initial expansion depth. Direct children of the root are level one.
   * @isInt
   * @minimum 1
   */
  initialLevel?: number;
  /** @ignore */
  lazyFiles?: never;
  /** Preview-only global fields and batch preferences for compatible file fields. */
  options?: DownloadSetting[];
  /**
   * When name is not blank, it means that the resource is a folder resource, and the name is the folder name
   */
  name: string;
  /**
   * Resource total size(byte)
   */
  size: number;
  /**
   * Whether the resource supports breakpoint continuation
   */
  range: boolean;
  /**
   * Resolved files.
   */
  files: FileInfo[];
  hash?: string;
}

interface ResolveMetadata {
  /** Provider of resource options, for grouping controls across resolved links. */
  extensionIdentity?: string;
  extensionTitle?: string;
  suggestedDownloadDir?: string;
}

export interface CompleteResolveResult extends ResolveMetadata {
  /** Pass a nonempty ID as rid. For an empty ID, use each selected file's complete req. */
  id: string;
  /** Complete lists with dynamic options can also have a preview. */
  previewId?: string;
  res: Resource;
}

export interface PreviewFolder {
  name: string;
  /** Opaque directory reference scoped to this preview. */
  folderId: string;
  /** @ignore */
  index?: never;
  /** @ignore */
  req?: never;
}

export interface PreviewFile extends FileMetadata {
  /** Stable within the preview, including selection pages. Zero is a valid index.
   * @isInt
   * @minimum 0
   */
  index: number;
  req: Request;
  /** Relative to the resource root. May be omitted at the root. */
  path?: string;
  size?: number;
  /** @ignore */
  folderId?: never;
}

export interface PreviewPage {
  items: (PreviewFolder | PreviewFile)[];
  /** Pass back with the same preview and directory, even when items is empty. */
  nextCursor?: string;
}

export interface LazyResource {
  name?: string;
  options?: DownloadSetting[];
  /** Positive initial expansion depth. Defaults to one.
   * @isInt
   * @minimum 1
   */
  initialLevel?: number;
  /** Root page already loaded by resolve. */
  lazyFiles: PreviewPage;
  /** Some hosts serialize an absent list as null. */
  files?: null;
  /** Legacy resource metadata. The total of unloaded files is unknown. */
  size?: number;
  range?: boolean;
  hash?: string;
}

export interface LazyResolveResult extends ResolveMetadata {
  /** Lazy files have independent requests. Never use a resolve ID for them. */
  id: '';
  previewId: string;
  res: LazyResource;
}

/** Check res.lazyFiles to distinguish lazy listings from complete file lists. */
export type ResolveResult = CompleteResolveResult | LazyResolveResult;

export interface LoadFilesInput {
  previewId: string;
  /** Omit for the root. Use the host's folder reference, not a provider id. */
  folderId?: string;
  /** Omit for the first page of the requested folder. */
  cursor?: string;
}

/** Only send exceptions to the inherited selection. Omitted root defaults to false. */
export interface TreeSelection {
  root?: boolean;
  folders?: { folderId: string; selected: boolean }[];
  files?: { index: number; selected: boolean }[];
}

export interface StartSelection {
  previewId: string;
  selection: TreeSelection;
  /** @ignore */
  cursor?: never;
}

export interface ContinueSelection {
  previewId: string;
  /** Use the selection cursor, independent of directory pagination. */
  cursor: string;
  /** @ignore */
  selection?: never;
}

export type LoadSelectionInput = StartSelection | ContinueSelection;

export interface SelectedPage {
  files: PreviewFile[];
  /** Continue until omitted, including when this step returned no files. */
  nextCursor?: string;
}

/**
 * Download options
 */
export interface Options {
  asDefaultPath?: boolean;
  size?: number;
  skipAutoCategorize?: boolean;
  /**
   * Specify the file name, if not set, use the name from resource
   */
  name?: string;
  /**
   * Specify the path to save the file, if not set, use the current directory
   */
  path?: string;
  /**
   * Select the index of the specified file, if not set, download all files
   */
  selectFiles?: number[];
  /**
   * Download extra options
   */
  extra?: OptsExtra;
}

export type Protocol = 'http' | 'bt' | 'ftp' | 'ed2k' | 'hls';

export type TaskStatus = 'ready' | 'running' | 'pause' | 'wait' | 'error' | 'done';

/**
 * Archive extraction status
 */
export type ExtractStatus = '' | 'queued' | 'waitingParts' | 'extracting' | 'done' | 'error';

export interface TaskProgress {
  /**
   * Download used time(ns)
   */
  used: number;
  /**
   * Download speed(byte/s)
   */
  speed: number;
  /**
   * Downloaded size(byte)
   */
  downloaded: number;
  /**
   * Uploaded speed(bytes/s)
   */
  uploadSpeed: number;
  /**
   * Uploaded size(bytes)
   */
  uploaded: number;
  /**
   * Archive extraction status
   */
  extractStatus?: ExtractStatus;
  /**
   * Archive extraction progress (0-100)
   */
  extractProgress?: number;
  /**
   * For multi-part archives: the base name used to group related parts
   */
  multiPartBaseName?: string;
  /**
   * For multi-part archives: part number (1-indexed)
   */
  multiPartNumber?: number;
  /**
   * For multi-part archives: whether this is the first part
   */
  multiPartIsFirst?: boolean;
}

export interface TaskError {
  /** Stable error code. */
  code: string;
  /** Original error message from the host. */
  detail: string;
}

export interface Task {
  /** Persisted failure, when available. Read it with getTask. */
  error?: TaskError;
  group?: { id: string; name: string; path: string; createdAt: string };
  needsPreparation?: boolean;
  parentId?: string;
  doneAt: string | null;
  /**
   * Task id
   */
  id: string;
  /**
   * Protocol type
   */
  protocol: Protocol;
  /**
   * Task display name
   */
  name: string;
  /**
   * Task metadata
   */
  meta: {
    req: Request;
    res: Resource;
    opts: Options;
  };
  /**
   * Task status
   * @example "ready"
   * @example "running"
   */
  status: TaskStatus;
  /**
   * Task is uploading
   */
  uploading: boolean;
  /**
   * Task progress
   */
  progress: TaskProgress;
  /**
   * @deprecated Read the total from meta.res.size or the runtime status endpoint.
   */
  size?: number;
  /**
   * Task created time, ISO 8601 format
   * @example "2023-03-04T19:11:01.8468886+08:00"
   */
  createdAt: string;
  /**
   * Task updated time, ISO 8601 format
   * @example "2023-03-04T19:11:01.8468886+08:00"
   */
  updatedAt: string;
}

/**
 * Torrent task stats
 */
export interface TaskBtStats {
  /**
   * Total peers
   */
  totalPeers: number;
  /**
   * Active peers
   */
  activePeers: number;
  /**
   * Connected seeders
   */
  connectedSeeders: number;
  /**
   * Total seed bytes
   */
  seedBytes: number;
  /**
   * Seed ratio
   * @example 0.1
   */
  seedRatio: number;
  /**
   * Total seed time(s)
   */
  seedTime: number;
}

export interface PieceMap {
  encoding: string;
  pieceCount: number;
  pieceSize: number;
  completedPieces: number;
  data: string;
}
export interface PeerStats {
  address: string;
  client: string;
  downloadSpeed: number;
  uploadSpeed: number;
  pieceCount: number;
  completion?: number;
  relevance?: number;
  source: string;
  transport: string;
}
export interface BtSnapshot {
  seedBytes: number;
  seedRatio: number;
  seedTime: number;
  pieceMap: PieceMap | null;
}
export interface BtRuntime {
  totalPeers: number;
  activePeers: number;
  connectedSeeders: number;
  connectedLeechers: number;
  peers: PeerStats[] | null;
}
export interface Ed2kSnapshot {
  upload: number;
  totalDone: number;
  totalReceived: number;
  totalWanted: number;
  pieceMap: PieceMap | null;
}
export interface Ed2kRuntime {
  state: string;
  paused: boolean;
  activePeers: number;
  totalPeers: number;
  downloadRate: number;
  uploadRate: number;
  peers: PeerStats[] | null;
}
export interface HlsSnapshot {
  segmentsTotal: number;
  segmentsDone: number;
  segmentsFailed: number;
}
export interface TaskStats {
  snapshot: TaskHttpStats | BtSnapshot | Ed2kSnapshot | HlsSnapshot | null;
  runtime: BtRuntime | Ed2kRuntime | null;
}
export interface TaskRuntimeStatus {
  status: TaskStatus;
  used: number;
  speed: number;
  downloaded: number;
  total: number;
  uploadSpeed: number;
  uploaded: number;
  extractStatus: string;
  extractProgress: number;
  files: { index: number; size: number; downloaded: number }[];
}
export interface MirrorRequest {
  url: string;
}
export interface MirrorCandidates {
  urls: string[];
}
export interface TestWebhookRequest {
  url: string;
}

export interface AnchorRef {
  /** ID from the selected extension’s browser.anchors. */
  id: string;
}

export interface CreateResolve {
  /** Optional caller-provided resolve ID. */
  id?: string;
  req: Request;
}

export interface CreateTaskWithResolveResult {
  /**
   * Resolved id, from resolved result
   */
  rid: string;
  /**
   * Download options
   */
  opts?: Options;
}

export interface CreateTaskWithRequest {
  /**
   * Download request
   */
  req: Request;
  /**
   * Download options
   */
  opts?: Options;
}

export interface CreateTaskBatch {
  /**
   * Download request list
   */
  reqs: (CreateTaskWithRequest | CreateTaskWithResolveResult)[];
  group?: boolean;
  groupName?: string;
  /**
   * Download options
   */
  opts?: Options;
}

export interface CreateTaskBatchResult {
  taskIds: string[];
  parentId?: string;
}

// ===== HTTP Stats =====

/**
 * HTTP connection stats
 */
export interface HttpStatsConnection {
  total: number;
  downloaded: number;
  completed: boolean;
  failed: boolean;
  retryTimes: number;
}

/**
 * HTTP task stats
 */
export interface TaskHttpStats {
  connections: HttpStatsConnection[];
}

// ===== Patch Task =====

/**
 * Patch task request body (modify request or options of an existing task)
 */
export interface PatchTask {
  /**
   * New request info (HTTP protocol: modify URL/headers; BT: modify tracker etc.)
   */
  req?: Request;
  /**
   * New options (e.g. change selectFiles for BT task)
   */
  opts?: Options;
}

// ===== Config =====

/**
 * Proxy configuration for downloader
 */
export interface DownloaderProxyConfig {
  /**
   * Enable proxy
   */
  enable: boolean;
  /**
   * Use system proxy
   */
  system?: boolean;
  /**
   * Proxy scheme, e.g. "http", "socks5"
   */
  scheme?: string;
  /**
   * Proxy host, e.g. "127.0.0.1:1080"
   */
  host?: string;
  /**
   * Proxy username
   */
  usr?: string;
  /**
   * Proxy password
   */
  pwd?: string;
}

/**
 * Webhook configuration
 */
export interface WebhookConfig {
  /**
   * Enable webhooks
   */
  enable: boolean;
  /**
   * List of webhook URLs to call on download events
   */
  urls?: string[];
}

/**
 * Script execution configuration
 */
export interface ScriptConfig {
  /**
   * Enable script execution
   */
  enable: boolean;
  /**
   * List of script file paths to execute on download events
   */
  paths?: string[];
}

/**
 * Auto torrent task creation configuration
 */
export interface AutoTorrentConfig {
  /**
   * Enable automatic BT task creation when downloading .torrent files
   */
  enable: boolean;
  /**
   * Delete the .torrent file after BT task creation
   */
  deleteAfterDownload?: boolean;
}

/**
 * Archive extraction configuration
 */
export interface ArchiveConfig {
  /**
   * Enable automatic extraction of archives after download
   */
  autoExtract: boolean;
  /**
   * Delete the archive after successful extraction
   */
  deleteAfterExtract?: boolean;
}

export interface HttpHeaderRule {
  /** Host, origin or URL pattern, for example *.example.org or https://example.org/files/*. */
  pattern: string;
  /** Later matches override earlier ones by case-insensitive name. Explicit request headers win. */
  headers: HttpHeader;
}

export interface ApiServerConfig {
  enable: boolean;
  mcpEnable: boolean;
  network: string;
  address: string;
  token: string;
}

export interface GithubMirrorConfig {
  enabled: boolean;
  mirrors: { type: string; url: string; isBuiltIn?: boolean; isDeleted?: boolean }[];
}

interface ConfigValues {
  categories?: {
    name: string;
    path: string;
    nameKey?: string;
    isBuiltIn?: boolean;
    isDeleted?: boolean;
    extensions?: string[];
  }[];
  autoCategorize?: boolean;
  autoStartTasks?: boolean;
  autoDeleteMissingFileTasks?: boolean;
  extra?: { [key: string]: unknown };
  /**
   * Default directory to save downloaded files
   */
  downloadDir?: string;
  /**
   * Maximum number of concurrent downloads
   */
  maxRunning?: number;
}

/** Downloader configuration returned by GET and used for PUT. */
export interface DownloaderStoreConfig extends ConfigValues {
  api?: ApiServerConfig;
  githubMirror?: GithubMirrorConfig;
  httpHeaderRules?: HttpHeaderRule[] | null;
  /**
   * Protocol-specific configuration (keyed by protocol name, e.g. "http", "bt")
   */
  protocolConfig?: { [protocol: string]: unknown };
  /**
   * Global proxy configuration
   */
  proxy?: DownloaderProxyConfig;
  /**
   * Webhook configuration
   */
  webhook?: WebhookConfig;
  /**
   * Script execution configuration
   */
  script?: ScriptConfig;
  /**
   * Auto torrent creation configuration
   */
  autoTorrent?: AutoTorrentConfig;
  /**
   * Archive extraction configuration
   */
  archive?: ArchiveConfig;
}

/** PATCH merges objects into the latest config and replaces arrays. Only nested members may be deleted with null. */
export interface ConfigPatch extends ConfigValues {
  api?: {
    enable?: boolean | null;
    mcpEnable?: boolean | null;
    network?: string | null;
    address?: string | null;
    token?: string | null;
  };
  githubMirror?: { enabled?: boolean | null; mirrors?: GithubMirrorConfig['mirrors'] | null };
  /** Replaces all header rules. Use an empty array to clear them. */
  httpHeaderRules?: HttpHeaderRule[];
  /** Each protocol patch must be an object. */
  protocolConfig?: { [protocol: string]: { [key: string]: unknown } };
  proxy?: {
    enable?: boolean | null;
    system?: boolean | null;
    scheme?: string | null;
    host?: string | null;
    usr?: string | null;
    pwd?: string | null;
  };
  webhook?: { enable?: boolean | null; urls?: string[] | null };
  script?: { enable?: boolean | null; paths?: string[] | null };
  autoTorrent?: { enable?: boolean | null; deleteAfterDownload?: boolean | null };
  archive?: { autoExtract?: boolean | null; deleteAfterExtract?: boolean | null };
}

// ===== Extension =====

/**
 * Extension setting type
 */
export type SettingType = DownloadSettingType | 'password';
export type DownloadSettingType = 'string' | 'number' | 'boolean';
/** Multi-select values preserve the declared string or number type. */
export type SettingValue = string | number | boolean | string[] | number[];

/**
 * Extension setting option (for select-type settings)
 */
export interface ExtensionSettingOption {
  label: string;
  value: string | number | boolean;
}

/**
 * Extension setting definition
 */
interface SettingDefinition {
  name: string;
  title: string;
  description?: string;
  required?: boolean;
}

export interface DownloadSetting extends SettingDefinition {
  type: DownloadSettingType;
  /** Select any number of distinct declared string or number options. */
  multiple?: boolean;
  value?: SettingValue | null;
  options?: ExtensionSettingOption[];
}

/** Persistent extension setting. Only the extension runtime can read the original value. */
export interface PasswordSetting extends SettingDefinition {
  type: 'password';
  /** Extension reads over REST and MCP return ******** when set. Sending the mask preserves it. */
  value?: string | null;
  multiple?: false;
  options?: null;
}

export type ExtensionSetting = DownloadSetting | PasswordSetting;
export type DownloadValue = SettingValue;

export interface RequestExtension {
  identity?: string;
  /** Allow ordinary protocol resolution when no files are returned. Defaults to true. */
  fallback?: boolean;
  options?: { [name: string]: DownloadValue };
}

export interface PreviewInput {
  previewId: string;
  batch: { [name: string]: DownloadValue | null };
  files: { index: number; overrides: { [name: string]: DownloadValue | null } }[];
}

export interface PreviewOutput {
  /** A global edit may replace the resource, including its requests. */
  res?: Resource;
  /** Indexed by new row. -1 means the file is new. */
  previousIndexes?: number[];
  files: {
    index: number;
    name: string;
    size: number;
    sizeEstimated?: boolean;
    thumbnail?: string;
    options: DownloadSetting[];
    error?: string;
  }[];
}

export interface AnchorMount {
  /** Defaults to always. Hover requires a selector and includes keyboard focus. */
  showOn?: 'always' | 'hover';
  /** CSS selector. Omit only on a final viewport corner fallback. */
  selector?: string;
  /** Mount at every visible match of this rule. */
  all?: boolean;
  placement?:
    | 'beforebegin'
    | 'afterbegin'
    | 'beforeend'
    | 'afterend'
    | 'left'
    | 'right'
    | 'top'
    | 'bottom'
    | 'top-left'
    | 'top-right'
    | 'bottom-left'
    | 'bottom-right';
  offset?: { x: number; y: number };
}

export type AnchorExtract = {
  /** Defaults to target, relative to the current row for nested fields. */
  scope?: 'target' | 'document';
  closest?: string;
  selector?: string;
  all?: boolean;
  required?: boolean;
} & (
  | {
      /** Zero-based position of the target row among selector matches in closest. */
      index: true;
      closest: string;
      selector: string;
      scope?: 'target';
      all?: false;
      attribute?: never;
      text?: never;
      fields?: never;
    }
  | {
      index?: never;
      attribute: 'href' | 'src' | 'title' | 'id' | 'name' | 'aria-label' | `data-${string}`;
      text?: never;
      fields?: never;
    }
  | { index?: never; text: true; attribute?: never; fields?: never }
  | { index?: never; fields: Record<string, AnchorExtract>; text?: never; attribute?: never }
);

/** Browser button configuration declared in an extension manifest. */
export interface AnchorButton {
  /** Direct by default. Options opens a compact editor for a single file, otherwise a picker. */
  mode?: 'direct' | 'options' | 'picker';
  extract?: Record<string, AnchorExtract>;
  /** Templates for req.labels. Arrays and objects are encoded as JSON strings. */
  labels?: Record<string, string>;
  /** Unique in this extension’s browser.anchors. Available to the resolver as ctx.req.browser?.anchor?.id. */
  id: string;
  /** Plain text next to the Gopeed icon. Omit for an icon-only button. */
  title?: string;
  /** Plain hover/focus hint. Blank or omitted uses the localized provider name. */
  tooltip?: string;
  /** Defaults to true. A non-empty title is required to hide the icon. */
  showIcon?: boolean;
  /** Button CSS declarations, including --icon-color and --icon-size. Layout and placement stay under mounts. */
  style?: string;
  /** Request applicable same-origin cookies for this button. Off by default. */
  cookies?: boolean;
  /** Ordered positions. Only the first rule with usable matches is active. */
  mounts: AnchorMount[];
  /** Read a target URL relative to the matched element. Defaults to the page URL. */
  source?: {
    closest?: string;
    selector?: string;
    /**
     * Read href, src or a data-* attribute.
     * @pattern ^(href|src|data-.+)$
     */
    attribute: string;
  };
}

export interface BrowserAnchor extends AnchorButton {
  /**
   * Required page patterns independent of resolver scripts.
   * @minItems 1
   */
  urls: string[];
  excludeUrls?: string[];
}

/** Browser actions require an onResolve URL or label rule in this extension. */
export interface ExtensionBrowser {
  anchors?: BrowserAnchor[];
}

/**
 * Extension script match rules
 */
export interface ExtensionMatch {
  /**
   * URL match patterns (Chrome extension match pattern format)
   */
  urls?: string[];
  /**
   * Label keys to match on requests
   */
  labels?: string[];
}

/**
 * Extension script definition
 */
export interface ExtensionScript {
  /**
   * Activation event name, e.g. "onResolve", "onStart", "onError", "onDone"
   */
  event: string;
  /**
   * Match rules
   */
  match?: ExtensionMatch;
  /**
   * Entry JS file path (relative to extension directory)
   */
  entry: string;
}

/**
 * Extension git repository info
 */
export interface ExtensionRepository {
  /**
   * Git repository URL
   */
  url: string;
  /**
   * Sub-directory within the repository (if extension is not at root)
   */
  directory?: string;
}

/**
 * Extension info
 */
export interface Extension {
  /**
   * Global unique identity, format: "author@name"
   */
  identity: string;
  name: string;
  author?: string;
  title: string;
  description?: string;
  icon?: string;
  /**
   * Semantic version, e.g. "1.0.0"
   */
  version: string;
  homepage?: string;
  repository?: ExtensionRepository;
  browser?: ExtensionBrowser;
  scripts?: ExtensionScript[];
  settings?: ExtensionSetting[];
  /**
   * Whether the extension is disabled
   */
  disabled?: boolean;
  /**
   * Whether the extension is running in dev mode
   */
  devMode?: boolean;
  /**
   * Local path for dev mode extensions
   */
  devPath?: string;
  /**
   * Created time, ISO 8601 format
   */
  createdAt?: string;
  /**
   * Updated time, ISO 8601 format
   */
  updatedAt?: string;
}

/**
 * Request body for installing an extension
 */
export interface InstallExtension {
  /**
   * Git URL or local path (dev mode)
   */
  url: string;
  /**
   * Enable dev mode (load from local folder)
   */
  devMode?: boolean;
}

/**
 * Request body for updating extension settings
 */
export interface UpdateExtensionSettings {
  /**
   * Settings key-value pairs
   */
  settings: { [key: string]: SettingValue | null };
}

/**
 * Request body for switching extension enabled/disabled
 */
export interface SwitchExtension {
  /**
   * true to enable, false to disable
   */
  status: boolean;
}

/**
 * Response body for checking extension update
 */
export interface UpdateCheckExtensionResp {
  /**
   * New version string, empty if already up-to-date
   */
  newVersion: string;
}
