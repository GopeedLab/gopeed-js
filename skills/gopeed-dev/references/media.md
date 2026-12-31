# Media output in Gopeed extensions

Use the host's embedded `gopeed.runtime.ffmpeg` when a download needs a new container, different codecs or multiple tracks in one file. If the site already provides the requested file, return its request directly.

## Save the audio from one source

For a URL that points to actual media, this resolver produces one MP3. For a page URL, resolve the underlying media URL first. Supply any required HTTP headers in the input's `headers`.

```js
gopeed.events.onResolve((ctx) => {
  const { blob, ffmpeg } = gopeed.runtime;
  if (typeof ffmpeg?.convert !== 'function') throw new MessageError('Media conversion is unavailable.');
  const input = { url: ctx.req.url };
  const url = blob.createObjectURL(
    () => ffmpeg.convert({ input, output: { format: 'mp3', audio: { codec: 'mp3' } } }),
    { contentType: 'audio/mpeg' },
  );
  ctx.res = {
    name: '',
    range: false,
    size: 0,
    files: [{ name: 'audio.mp3', path: '', size: 0, req: { url } }],
  };
});
```

`convert({ input, output, signal? })` drops omitted tracks. Keep at least one. Choose codecs that the output container accepts. Use `copy` only if the source codec is already compatible. The host controls the output path and FFmpeg arguments.

| `output.format`     | `video.codec`                | `audio.codec`                        |
| ------------------- | ---------------------------- | ------------------------------------ |
| `mp3`               | omit                         | `mp3`                                |
| `m4a`               | omit                         | `copy`, `aac`, `alac`                |
| `mp4`               | `copy`, `h264`               | `copy`, `aac`, `mp3`, `alac`         |
| `webm`              | `copy`, `vp8`, `vp9`         | `copy`, `opus`                       |
| `mkv` or `matroska` | `copy`, `h264`, `vp8`, `vp9` | `copy`, `aac`, `mp3`, `opus`, `alac` |

## Combine separate tracks, one SRT subtitle and chapters

`merge` copies one video and one audio track. With HTTP descriptors, use `ffmpeg.merge({ video, audio, subtitle, chapters })`. MP4 is the default and encodes SRT as `mov_text`. Matroska preserves SubRip. Only these two containers accept subtitles or chapters. Check each capability you use.

When any input is a stream, supply all sources through `inputs`. The callback can mix HTTP descriptors with distinct, unlocked byte streams. Set `withSubtitle: true` so the host reads the returned subtitle. This example fetches the SRT lazily and accepts HTTP descriptors for the other tracks.

```js
function movieURL(video, audio, srtURL, chapters) {
  const { ffmpeg, blob } = gopeed.runtime;
  if (ffmpeg?.supportsSubtitleInput !== true || ffmpeg.supportsChapters !== true) {
    throw new MessageError('This download requires subtitle and chapter support.');
  }
  return blob.createObjectURL(
    () =>
      ffmpeg.merge({
        format: 'mp4',
        withSubtitle: true,
        chapters,
        async inputs({ signal }) {
          const response = await fetch(srtURL, { signal });
          if (!response.ok || !response.body) throw new Error('Cannot load subtitles');
          return { video, audio, subtitle: response.body };
        },
      }),
    { contentType: 'video/mp4' },
  );
}
```

Pass the URL as the MP4 file's `req.url`. A chapter looks like `{ startMs: 0, endMs: 12000, title: 'Intro' }`. Use ordered, non-overlapping integer millisecond intervals with a positive duration. The host accepts up to 512 chapters, an end time of at most 365 days, 4096 UTF-8 bytes per title and 256 KiB of encoded metadata.

## Streaming and verification

- Direct inputs are HTTP(S) descriptors. For a single lazy source use `input: ({ signal }) => openSource(signal)` with `convert`. Both kinds of factory accept synchronous or promised results. Forward the provided signal to long-running work. The top-level `signal` can cancel the whole operation.
- Create fresh streams on each Blob open and return the FFmpeg stream directly to retain progress reporting. Leave Blob `size` and `range` unset. Put any estimate in `files[].size`. Match the filename and content type to the output.
- Resolve once with `const result = await host.resolve(originalURL)` and use `await result.download()` on the same test host. Inspect the saved tracks, subtitle codec and chapter titles with a media probe. Exercise cancellation with an input still pending and verify a retry opens fresh sources.
