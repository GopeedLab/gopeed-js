import '../index';
import type {
  BrowserAnchor,
  CreateResolve,
  DownloadSetting,
  ExtensionBrowser,
  ExtensionScript,
  ExtensionSetting,
  UpdateExtensionSettings,
} from '@gopeed/types';

export const script: ExtensionScript = {
  event: 'onResolve',
  entry: 'dist/index.js',
  match: { urls: ['https://example.org/watch/*'] },
};

// @ts-expect-error Anchors belong to the browser module.
script.anchors = [];

export const browser: ExtensionBrowser = {
  anchors: [
    {
      id: 'video',
      tooltip: 'Save this video',
      showIcon: false,
      style: 'height: 32px; border-radius: 8px; background-color: #00aeec;',
      urls: ['https://example.org/watch/*'],
      title: 'Download video',
      cookies: true,
      mounts: [
        { selector: '#actions', placement: 'left', showOn: 'hover' },
        { selector: '.legacy', placement: 'beforeend', offset: { x: 4, y: 0 } },
      ],
    },
    {
      id: 'card',
      urls: ['https://example.org/'],
      mounts: [{ selector: 'video-card >>> .actions', all: true }],
      source: { closest: '.card', selector: 'a', attribute: 'href' },
    },
    { id: 'album', urls: ['https://example.org/album/*'], mounts: [{ placement: 'bottom-right' }] },
  ],
};

export const request: CreateResolve = {
  req: {
    extension: { identity: 'demo@video', fallback: false },
    browser: { anchor: { id: 'video' } },
    url: 'https://example.org/watch/1',
    extra: { header: { Cookie: 'example=fixture', 'User-Agent': 'Fixture' } },
  },
};
export const directed: CreateResolve = {
  req: { extension: { identity: 'demo@video' }, url: request.req.url },
};

// @ts-expect-error Fallback belongs to the resolve call and must be a boolean.
export const invalidFallback: CreateResolve = { ...directed, fallback: 'false' };
// @ts-expect-error The browser action belongs to req.
export const misplacedAnchor: CreateResolve = { ...directed, anchor: { id: 'video' } };

gopeed.events.onResolve((ctx) => {
  const id: string | undefined = ctx.req.browser?.anchor?.id;
  // @ts-expect-error The listing page stays in the browser.
  void ctx.req.browser?.anchor?.pageUrl;
  // @ts-expect-error Browser action metadata is on the request.
  void ctx.anchor;
  // @ts-expect-error The transport field is not part of the event.
  void ctx.anchorId;
  const extra = ctx.req.extra;
  const userAgent: string | undefined = extra && 'header' in extra ? extra.header?.['User-Agent'] : undefined;
  const quality: DownloadSetting = {
    name: 'quality',
    title: 'Quality',
    type: 'number',
    value: 480,
    options: [{ label: '480p', value: 480 }],
  };
  ctx.res = {
    name: id === 'album' ? 'Album' : '',
    size: 0,
    range: false,
    options: [quality, { name: 'danmaku', title: 'Danmaku', type: 'boolean', value: false }],
    async onOptionsChange({ req, res, options }) {
      return {
        files: options.danmaku
          ? [...res.files, { key: 'dm', name: 'chat.xml', req, path: '', size: 0 }]
          : res.files,
      };
    },
    files: [
      {
        name: 'clip.480p.mp4',
        onOptionsChange: ({ file, options }) => ({
          name: options.audio ? 'clip.m4a' : file.name,
          size: 1200,
          sizeEstimated: true,
        }),
        size: 0,
        path: '',
        thumbnail: 'https://example.org/1.jpg',
        options: [
          quality,
          { name: 'audio', title: 'Include audio', type: 'boolean', value: false },
          {
            name: 'subs',
            title: 'Subtitles',
            type: 'string',
            multiple: true,

            options: [{ label: 'English', value: 'en' }],
          },
        ],
        req: {
          url: ctx.req.url,
          extra: userAgent ? { header: { 'User-Agent': userAgent } } : undefined,
          extension: { options: { quality: 480, subs: ['en'], audio: false } },
        },
      },
    ],
  };
});

gopeed.events.onStart(({ task }) => {
  const quality = task.meta.req.extension?.options?.quality;
  if (typeof quality === 'number') task.meta.req.setUrl(`https://example.org/${quality}.mp4`);
});

export const invalid: BrowserAnchor = {
  id: 'video',
  urls: ['https://example.org/watch/*'],
  mounts: [{ selector: '#actions' }],
  // @ts-expect-error Only title supplies visible button text.
  label: 'Download video',
};
// @ts-expect-error An anchor must have an ID.
export const missing: BrowserAnchor = { urls: ['https://example.org/*'], mounts: [{ selector: '#actions' }] };

export const invalidCookies: BrowserAnchor = {
  id: 'video',
  urls: ['https://example.org/*'],
  mounts: [{ selector: 'a' }],
  // @ts-expect-error The cookie permission must be a boolean.
  cookies: 'true',
};

// @ts-expect-error Each action needs a list of mount candidates.
export const noPosition: BrowserAnchor = { id: 'video', urls: ['https://example.org/*'] };
// @ts-expect-error No page patterns are inherited from a resolver.
export const noPages: BrowserAnchor = { id: 'video', mounts: [{ selector: '#actions' }] };

const subtitles: ExtensionSetting = {
  name: 'subs',
  title: 'Subtitles',
  type: 'string',
  multiple: true,
  options: [
    { label: 'English', value: 'en' },
    { label: '中文', value: 'zh' },
  ],
  value: ['en', 'zh'],
};
export const fileSubtitles: DownloadSetting = subtitles;
export const preferences: UpdateExtensionSettings = {
  settings: { subs: ['en'], tracks: [0, 2], empty: [], reset: null },
};
const selected = gopeed.settings.subs;
if (Array.isArray(selected)) {
  const copy: string[] | number[] = selected;
  void copy;
}
// @ts-expect-error Array elements must use one declared type.
export const mixed: ExtensionSetting = { ...subtitles, value: ['zh', 1] };
// @ts-expect-error Multi-select values cannot contain booleans.
export const switches: DownloadSetting = { ...subtitles, value: [true, false] };

type ExtractRule = import('@gopeed/types').AnchorExtract;
export const position: ExtractRule = { closest: '.list', selector: '.item', index: true };
// @ts-expect-error Row position requires a container.
export const missingContainer: ExtractRule = { selector: '.item', index: true };
// @ts-expect-error A position describes exactly one row.
export const manyPositions: ExtractRule = { ...position, all: true };
// @ts-expect-error A rule has one output.
export const mixedPosition: ExtractRule = { ...position, text: true };
