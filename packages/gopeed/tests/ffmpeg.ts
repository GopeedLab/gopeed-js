import '../index';
import type {
  ConvertOptions,
  ConvertOutput,
  MediaChapter,
  MediaInputs,
  MediaSource,
  MergeOptions,
  MergeSource,
  RuntimeFFmpeg,
} from '../index';

const ffmpeg: RuntimeFFmpeg = gopeed.runtime.ffmpeg;
const video = { url: 'https://example.org/video' };
const audio: MediaSource = { url: 'https://example.org/audio', headers: { Referer: video.url } };
const subtitle = { url: 'https://example.org/captions.srt' };
const chapters: MediaChapter[] = [{ startMs: 0, endMs: 12000, title: 'Intro' }];
const signal = new AbortController().signal;

export function merge(format: MergeOptions['format'], captions?: MediaSource): void {
  // Both pre-existing input styles still work with any original format.
  const tracks: MediaInputs<MediaSource> = { video, audio };
  ffmpeg.merge({ ...tracks, format, args: ['-shortest'] });
  const inputs = (): MediaInputs<MergeSource> => ({ video, audio });
  ffmpeg.merge({ inputs, format, signal });

  if (ffmpeg.supportsChapters) ffmpeg.merge({ video, audio, chapters });
  if (!ffmpeg.supportsSubtitleInput) return;
  ffmpeg.merge({ video, audio, subtitle, format: 'matroska' });
  ffmpeg.merge({ video, audio, subtitle: captions });
  const stream: ReadableStream<Uint8Array> = ffmpeg.merge({
    format: 'mkv',
    chapters,
    withSubtitle: true,
    async inputs({ signal }) {
      const response = await fetch(subtitle.url, { signal });
      if (!response.body) throw new Error('Missing SRT');
      return { video, audio, subtitle: response.body };
    },
  });
  gopeed.logger.info(stream.locked);
}

export function convert(): void {
  if (typeof ffmpeg.convert !== 'function') return;
  const output: ConvertOutput = { format: 'mp3', audio: { codec: 'mp3' } };
  const options: ConvertOptions = { input: audio, output, signal };
  const stream: ReadableStream<Uint8Array> = ffmpeg.convert(options);
  gopeed.logger.info(stream.locked);
  ffmpeg.convert({ input: () => audio, output: { format: 'm4a', audio: { codec: 'copy' } } });
  ffmpeg.convert({
    input: async ({ signal }) => {
      const response = await fetch(video.url, { signal });
      if (!response.body) throw new Error('Missing media');
      return response.body;
    },
    output: { format: 'mp4', video: { codec: 'h264' }, audio: { codec: 'aac' } },
  });
  ffmpeg.convert({ input: video, output: { format: 'webm', video: { codec: 'vp9' } } });
  ffmpeg.convert({ input: audio, output: { format: 'mkv', audio: { codec: 'opus' } } });
}

export function invalid(stream: ReadableStream<Uint8Array>): void {
  const inputs = () => ({ video, audio, subtitle });
  // @ts-expect-error A factory must declare subtitle acquisition.
  ffmpeg.merge({ inputs });
  // @ts-expect-error A declared subtitle must be returned.
  ffmpeg.merge({ inputs: () => ({ video, audio }), withSubtitle: true });
  // @ts-expect-error Direct and callback sources cannot be mixed.
  ffmpeg.merge({ inputs, withSubtitle: true, subtitle });
  // @ts-expect-error Only a factory can supply a stream.
  ffmpeg.merge({ video, audio, subtitle: stream });
  // @ts-expect-error WebM cannot embed SRT.
  ffmpeg.merge({ video, audio, subtitle, format: 'webm' });
  // @ts-expect-error MPEG-TS cannot embed chapters.
  ffmpeg.merge({ video, audio, chapters, format: 'mpegts' });
  // @ts-expect-error Chapter times use integer milliseconds.
  ffmpeg.merge({ video, audio, chapters: [{ startMs: '0', endMs: 50, title: 'Intro' }] });

  const output: ConvertOutput = { format: 'mp3', audio: { codec: 'mp3' } };
  // @ts-expect-error A direct stream cannot be reopened on demand.
  ffmpeg.convert({ input: stream, output });
  // @ts-expect-error Conversion accepts typed output options only.
  ffmpeg.convert({ input: audio, output, args: ['-shortest'] });
  // @ts-expect-error At least one output track must be selected.
  ffmpeg.convert({ input: video, output: { format: 'mp4' } });
  // @ts-expect-error MP3 requires encoding even when copying would be possible.
  ffmpeg.convert({ input: audio, output: { format: 'mp3', audio: { codec: 'copy' } } });
  const withVideo = { format: 'm4a', audio: { codec: 'aac' }, video: { codec: 'copy' } } as const;
  // @ts-expect-error M4A only supports an audio track.
  ffmpeg.convert({ input: audio, output: withVideo });
  // @ts-expect-error H.264 is unavailable for WebM output.
  ffmpeg.convert({ input: video, output: { format: 'webm', video: { codec: 'h264' } } });
  // @ts-expect-error Opus cannot be selected for MP4 output.
  ffmpeg.convert({ input: audio, output: { format: 'mp4', audio: { codec: 'opus' } } });
}
